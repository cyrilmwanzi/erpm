import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  Image as ImageIcon,
  QrCode,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Checkbox } from '@/src/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';
import { cn, formatKsh, isTauriRuntime } from '@/src/lib/utils';
import type {
  DeliveryAttachment,
  DeliveryOrder,
  DeliveryQcLine,
  NewDeliveryAttachmentRequest,
  ShiftSession,
} from '@/src/types/pos';
import { QrMobileUploadDialog } from './QrMobileUploadDialog';

interface StockReceivingViewProps {
  shift: ShiftSession;
  deliveryOrder: DeliveryOrder;
  attachments: DeliveryAttachment[];
  onBackToDeliveries: () => void;
  onAcceptAndPost: (order: DeliveryOrder) => Promise<void>;
  onFlagDiscrepancy: (order: DeliveryOrder) => Promise<void>;
  onAddAttachment: (req: NewDeliveryAttachmentRequest) => Promise<void>;
  onDeleteAttachment: (attachmentId: string) => Promise<void>;
  onMobileAttachmentReceived: (
    attachment: DeliveryAttachment,
    alreadyPersisted: boolean,
  ) => Promise<void>;
  onLoadAttachmentPreview?: (attachment: DeliveryAttachment) => Promise<string>;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function StockReceivingView({
  shift,
  deliveryOrder,
  attachments,
  onBackToDeliveries,
  onAcceptAndPost,
  onFlagDiscrepancy,
  onAddAttachment,
  onDeleteAttachment,
  onMobileAttachmentReceived,
  onLoadAttachmentPreview,
}: StockReceivingViewProps) {
  const [draft, setDraft] = useState<DeliveryOrder>(deliveryOrder);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<DeliveryAttachment | null>(null);
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(deliveryOrder);
  }, [deliveryOrder]);

  useEffect(() => {
    if (!onLoadAttachmentPreview) return;
    let cancelled = false;
    const pendingImages = attachments.filter(
      (att) =>
        !att.dataUrl &&
        Boolean(att.objectId) &&
        att.mimeType.startsWith('image/') &&
        !resolvedUrls[att.id],
    );
    for (const att of pendingImages) {
      void onLoadAttachmentPreview(att)
        .then((url) => {
          if (cancelled || !url) return;
          setResolvedUrls((prev) => ({ ...prev, [att.id]: url }));
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, [attachments, onLoadAttachmentPreview, resolvedUrls]);

  const isPosted = draft.status === 'Posted to Branch';

  const summary = useMemo(() => {
    let totalDelivered = 0;
    let totalPassed = 0;
    let totalDamaged = 0;
    let acceptedValue = 0;
    for (const line of draft.lines) {
      totalDelivered += line.deliveredQty;
      totalPassed += line.passedQty;
      totalDamaged += line.damagedQty;
      acceptedValue += line.passedQty * line.unitPrice;
    }
    const checklistScore = [
      draft.checklistPackaging,
      draft.checklistBatch,
      draft.checklistQuantities,
      draft.checklistNoDamage,
    ].filter(Boolean).length;
    return { totalDelivered, totalPassed, totalDamaged, acceptedValue, checklistScore };
  }, [draft]);

  const updateLineQty = (
    productId: string,
    field: 'passedQty' | 'damagedQty',
    raw: string,
  ) => {
    const val = Math.max(0, Number.parseInt(raw, 10) || 0);
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((line: DeliveryQcLine) => {
        if (line.productId !== productId) return line;
        const clamped = Math.min(val, line.deliveredQty);
        if (field === 'passedQty') {
          return {
            ...line,
            passedQty: clamped,
            damagedQty: Math.max(0, line.deliveredQty - clamped),
          };
        }
        return {
          ...line,
          damagedQty: clamped,
          passedQty: Math.max(0, line.deliveredQty - clamped),
        };
      }),
    }));
  };

  const handleFilesSelected = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      const files = Array.from(fileList);
      for (const file of files) {
        const mime = (file.type || '').toLowerCase();
        if (!ALLOWED_MIME_TYPES.has(mime)) {
          toast.error(`${file.name}: Only PDF, PNG, JPG, or WebP files are allowed.`);
          continue;
        }
        if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
          toast.error(`${file.name}: File must be between 1 byte and 10 MB.`);
          continue;
        }
        const dataUrl = await readFileAsDataUrl(file);
        await onAddAttachment({
          deliveryId: draft.id,
          fileName: file.name,
          mimeType: mime,
          sizeBytes: file.size,
          dataUrl,
          file,
          source: isTauriRuntime() ? 'desktop' : 'web',
        });
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleOpenPreview = async (att: DeliveryAttachment) => {
    if (!att.dataUrl && !resolvedUrls[att.id] && att.objectId && onLoadAttachmentPreview) {
      try {
        const url = await onLoadAttachmentPreview(att);
        if (url) {
          setResolvedUrls((prev) => ({ ...prev, [att.id]: url }));
          setPreviewAttachment({ ...att, dataUrl: url });
          return;
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load file preview');
        return;
      }
    }
    setPreviewAttachment(att.dataUrl ? att : { ...att, dataUrl: resolvedUrls[att.id] ?? '' });
  };

  const handleAccept = async () => {
    setSaving(true);
    try {
      await onAcceptAndPost(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleFlag = async () => {
    setSaving(true);
    try {
      await onFlagDiscrepancy(draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-foreground">Supplier Delivery &amp; QC</h1>
          <span className="font-mono-tabular text-xs px-2 py-0.5 rounded bg-surface-container text-muted-foreground">
            {shift.branchName} · {shift.registerName.replace('Register ', 'Reg ')}
          </span>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onBackToDeliveries}>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Deliveries</span>
        </Button>
      </header>

      <main className="flex-1 p-6 flex flex-col gap-5 overflow-y-auto">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-2xl font-semibold text-foreground">
                Receive Delivery: {draft.poNumber}
              </h2>
              <span
                className={cn(
                  'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                  draft.status === 'Posted to Branch'
                    ? 'bg-success-container text-on-success-container'
                    : draft.status === 'Discrepancy Flagged'
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-info-container text-on-info-container',
                )}
              >
                {draft.status}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {draft.supplierName} · Delivered {draft.deliveredAt} · {summary.totalDelivered} units across{' '}
              {draft.lines.length} SKUs
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving || isPosted}
              onClick={handleFlag}
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Flag Discrepancy</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving || isPosted}
              onClick={handleAccept}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isPosted ? 'Posted to Branch' : 'Accept & Post to Branch'}</span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 cols: Delivered Line Items, Summary Bar & Documents */}
          <section className="lg:col-span-8 flex flex-col gap-4">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>SKU &amp; ITEM</TableHead>
                  <TableHead className="text-right">ORDERED</TableHead>
                  <TableHead className="text-right">DELIVERED</TableHead>
                  <TableHead className="text-right">PASSED QC</TableHead>
                  <TableHead className="text-right">DAMAGED</TableHead>
                  <TableHead>QC STATUS</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {draft.lines.map((line) => (
                  <TableRow key={line.productId}>
                    <TableCell>
                      <p className="text-[13px] text-foreground">{line.name}</p>
                      <p className="font-mono-tabular text-xs text-muted-foreground">{line.sku}</p>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="font-mono-tabular text-xs text-muted-foreground tabular-nums">
                        {line.orderedQty}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="font-mono-tabular text-xs text-foreground tabular-nums">
                        {line.deliveredQty}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min={0}
                        max={line.deliveredQty}
                        disabled={isPosted}
                        value={line.passedQty}
                        onChange={(e) => updateLineQty(line.productId, 'passedQty', e.target.value)}
                        aria-label={`Passed QC quantity for ${line.sku}`}
                        className="w-16 h-7 ml-auto text-right px-2 text-xs font-mono-tabular tabular-nums"
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min={0}
                        max={line.deliveredQty}
                        disabled={isPosted}
                        value={line.damagedQty}
                        onChange={(e) => updateLineQty(line.productId, 'damagedQty', e.target.value)}
                        aria-label={`Damaged quantity for ${line.sku}`}
                        className={cn(
                          'w-14 h-7 ml-auto text-right px-2 text-xs font-mono-tabular tabular-nums',
                          line.damagedQty > 0 && 'border-warning bg-warning-container/30 text-warning',
                        )}
                      />
                    </TableCell>
                    <TableCell>
                      {line.damagedQty > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-warning-container text-on-warning-container text-[11px] font-medium whitespace-nowrap">
                          {line.damagedQty} Damaged
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-success-container text-on-success-container text-[11px] font-medium whitespace-nowrap">
                          Passed
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {/* Summary Bar */}
            <div className="p-4 rounded-md border border-border bg-card flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-6 flex-wrap">
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Accepted to {shift.branchName.split(' ')[0]}
                  </p>
                  <p className="font-display text-lg font-semibold text-success tabular-nums">
                    {summary.totalPassed} units
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Quarantined / Damaged
                  </p>
                  <p className="font-display text-lg font-semibold text-warning tabular-nums">
                    {summary.totalDamaged} {summary.totalDamaged === 1 ? 'unit' : 'units'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">Accepted Value</p>
                  <p className="font-display text-lg font-semibold text-foreground tabular-nums">
                    {formatKsh(summary.acceptedValue)}
                  </p>
                </div>
              </div>
              <span className="font-mono-tabular text-xs text-muted-foreground">
                {draft.grnNumber}
              </span>
            </div>

            {/* Delivery Documents & Photos */}
            <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3 flex-wrap border-b border-border pb-3">
                <div>
                  <h3 className="font-display text-[15px] font-semibold text-foreground">
                    Delivery Documents &amp; Photos ({attachments.length})
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Attach delivery notes, supplier invoices, or damage photos (PDF, PNG, JPG, WebP
                    up to 10 MB)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setQrDialogOpen(true)}
                  >
                    <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upload from Phone (QR)</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{uploading ? 'Uploading...' : 'Select Files'}</span>
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    aria-label="Upload delivery documents"
                    onChange={(e) => void handleFilesSelected(e.target.files)}
                    className="hidden"
                  />
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  void handleFilesSelected(e.dataTransfer.files);
                }}
                className={cn(
                  'rounded-md border border-dashed p-4 text-center transition-colors',
                  dragOver
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-surface-low',
                )}
              >
                <p className="text-xs text-muted-foreground">
                  Drag and drop PDFs or photos here, use <span className="font-medium text-foreground">Select Files</span>, or scan a QR code from an Android phone.
                </p>
              </div>

              {attachments.length > 0 && (
                <div className="divide-y divide-border border border-border rounded-md">
                  {attachments.map((att) => {
                    const isPdf = att.mimeType === 'application/pdf';
                    const sourceLabel =
                      att.source === 'android-qr'
                        ? 'Android QR'
                        : att.source === 'desktop'
                          ? 'Desktop'
                          : 'Web';
                    return (
                      <div
                        key={att.id}
                        className="px-3 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {isPdf ? (
                            <div className="w-9 h-9 rounded border border-border bg-surface-low flex items-center justify-center shrink-0 text-primary">
                              <FileText className="w-4 h-4" aria-hidden="true" />
                            </div>
                          ) : att.dataUrl || resolvedUrls[att.id] ? (
                            <img
                              src={att.dataUrl || resolvedUrls[att.id]}
                              alt={att.fileName}
                              className="w-9 h-9 rounded border border-border object-cover shrink-0 bg-surface-low"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded border border-border bg-surface-low flex items-center justify-center shrink-0 text-muted-foreground">
                              <ImageIcon className="w-4 h-4" aria-hidden="true" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground truncate">
                              {att.fileName}
                            </p>
                            <p className="font-mono-tabular text-[11px] text-muted-foreground">
                              {formatBytes(att.sizeBytes)} · {sourceLabel}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleOpenPreview(att)}
                            className="h-7 px-2 text-[11px]"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Preview</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            aria-label={`Delete ${att.fileName}`}
                            onClick={() => void onDeleteAttachment(att.id)}
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </section>

          {/* Right 4 cols: QC Checklist & Inspector Sign-Off */}
          <aside className="lg:col-span-4 flex flex-col gap-4">
            <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <h3 className="font-display text-[15px] font-semibold text-foreground">
                  Quality Control (QC)
                </h3>
                <span
                  className={cn(
                    'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium',
                    summary.checklistScore === 4
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container',
                  )}
                >
                  {summary.checklistScore}/4 Passed
                </span>
              </div>

              <div className="flex flex-col gap-3">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs text-foreground">Outer packaging &amp; seals intact</span>
                  <Checkbox
                    disabled={isPosted}
                    checked={draft.checklistPackaging}
                    onCheckedChange={(v) =>
                      setDraft((prev) => ({ ...prev, checklistPackaging: Boolean(v) }))
                    }
                  />
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs text-foreground">Batch &amp; serial numbers verified</span>
                  <Checkbox
                    disabled={isPosted}
                    checked={draft.checklistBatch}
                    onCheckedChange={(v) =>
                      setDraft((prev) => ({ ...prev, checklistBatch: Boolean(v) }))
                    }
                  />
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs text-foreground">Quantities match delivery note</span>
                  <Checkbox
                    disabled={isPosted}
                    checked={draft.checklistQuantities}
                    onCheckedChange={(v) =>
                      setDraft((prev) => ({ ...prev, checklistQuantities: Boolean(v) }))
                    }
                  />
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs text-foreground">Zero transit damage observed</span>
                  <Checkbox
                    disabled={isPosted}
                    checked={draft.checklistNoDamage}
                    onCheckedChange={(v) =>
                      setDraft((prev) => ({ ...prev, checklistNoDamage: Boolean(v) }))
                    }
                  />
                </label>
              </div>
            </article>

            <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
              <h3 className="font-display text-[15px] font-semibold text-foreground">
                Inspector Sign-Off
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="qc-inspector" className="text-[11px] text-muted-foreground">
                    Inspector
                  </Label>
                  <Input
                    id="qc-inspector"
                    disabled={isPosted}
                    value={draft.inspectorName}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, inspectorName: e.target.value }))
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="qc-batch" className="text-[11px] text-muted-foreground">
                    Batch / Lot Ref
                  </Label>
                  <Input
                    id="qc-batch"
                    disabled={isPosted}
                    value={draft.batchRef}
                    onChange={(e) => setDraft((prev) => ({ ...prev, batchRef: e.target.value }))}
                    className="h-8 text-xs font-mono-tabular"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="qc-notes" className="text-[11px] text-muted-foreground">
                  QC Inspection Notes
                </Label>
                <textarea
                  id="qc-notes"
                  rows={3}
                  disabled={isPosted}
                  value={draft.qcNotes}
                  onChange={(e) => setDraft((prev) => ({ ...prev, qcNotes: e.target.value }))}
                  className="w-full rounded border border-input bg-card text-xs text-foreground py-2 px-2.5 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                />
              </div>
            </article>
          </aside>
        </div>
      </main>

      <QrMobileUploadDialog
        open={qrDialogOpen}
        onOpenChange={setQrDialogOpen}
        deliveryId={draft.id}
        poNumber={draft.poNumber}
        supplierName={draft.supplierName}
        onAttachmentReceived={onMobileAttachmentReceived}
      />

      <Dialog
        open={previewAttachment !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewAttachment(null);
        }}
      >
        <DialogContent className="sm:max-w-[720px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm">
              {previewAttachment?.mimeType === 'application/pdf' ? (
                <FileText className="w-4 h-4 text-primary" aria-hidden="true" />
              ) : (
                <ImageIcon className="w-4 h-4 text-primary" aria-hidden="true" />
              )}
              <span className="truncate">{previewAttachment?.fileName}</span>
            </DialogTitle>
            <DialogDescription>
              {previewAttachment ? `${formatBytes(previewAttachment.sizeBytes)} · ${previewAttachment.mimeType}` : ''}
            </DialogDescription>
          </DialogHeader>
          {previewAttachment && (
            <div className="rounded-md border border-border bg-surface-low overflow-hidden max-h-[70vh] flex items-center justify-center">
              {previewAttachment.mimeType === 'application/pdf' ? (
                <iframe
                  title={previewAttachment.fileName}
                  src={previewAttachment.dataUrl || resolvedUrls[previewAttachment.id] || ''}
                  className="w-full h-[65vh] border-0 bg-white"
                />
              ) : (
                <img
                  src={previewAttachment.dataUrl || resolvedUrls[previewAttachment.id] || ''}
                  alt={previewAttachment.fileName}
                  className="max-w-full max-h-[65vh] object-contain"
                />
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
