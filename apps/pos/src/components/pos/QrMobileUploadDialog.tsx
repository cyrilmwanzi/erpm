import { useEffect, useState } from 'react';
import { Check, Copy, Loader2, QrCode, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { Button } from '@scace/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { isTauriRuntime } from '@/src/lib/utils';
import { posBackend } from '@/src/services/posBackend';
import { scaceBridge } from '@/src/services/scaceBridge';
import type { DeliveryAttachment, MobileUploadSession } from '@/src/types/pos';

interface QrMobileUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deliveryId: string;
  poNumber: string;
  supplierName?: string;
  onAttachmentReceived: (attachment: DeliveryAttachment, alreadyPersisted: boolean) => Promise<void>;
}

export function QrMobileUploadDialog({
  open,
  onOpenChange,
  deliveryId,
  poNumber,
  supplierName,
  onAttachmentReceived,
}: QrMobileUploadDialogProps) {
  const [session, setSession] = useState<MobileUploadSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [receivedFiles, setReceivedFiles] = useState<DeliveryAttachment[]>([]);

  useEffect(() => {
    if (!open) {
      setSession(null);
      setError(null);
      setCopied(false);
      return;
    }

    let cancelled = false;
    let activeToken = '';
    let unlistenTauri: (() => void) | null = null;

    setLoading(true);
    setError(null);
    setReceivedFiles([]);

    if (!isTauriRuntime()) {
      setLoading(false);
      setError(
        'QR phone upload relay runs via the Scace POS desktop app (Rust LAN server). Use Attach Document to upload files directly in the browser.',
      );
      return;
    }

    scaceBridge
      .startDeliveryMobileUploadSession({
        deliveryId,
        poNumber,
        supplierName: supplierName || 'Supplier',
      })
      .then(async (created) => {
        if (cancelled) {
          void posBackend.stopMobileUploadSession(created.token);
          return;
        }
        activeToken = created.token;
        setSession(created);
        setLoading(false);

        const { listen } = await import('@tauri-apps/api/event');
        if (cancelled) return;
        const unlisten = await listen<{ token: string; attachment: DeliveryAttachment }>(
          'mobile-upload-received',
          (event) => {
            if (event.payload.token !== created.token) return;
            const att = event.payload.attachment;
            setReceivedFiles((prev) => [att, ...prev]);
            void onAttachmentReceived(att, true);
          },
        );
        if (cancelled) {
          unlisten();
        } else {
          unlistenTauri = unlisten;
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(err instanceof Error ? err.message : 'Unable to initialize QR upload session.');
      });

    return () => {
      cancelled = true;
      if (unlistenTauri) {
        unlistenTauri();
      }
      if (activeToken) {
        void posBackend.stopMobileUploadSession(activeToken);
      }
    };
  }, [open, deliveryId, poNumber, supplierName, onAttachmentReceived]);

  const handleCopyUrl = async () => {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(session.uploadUrl);
      setCopied(true);
      toast.success('Upload link copied');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Clipboard permission unavailable');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] p-4 gap-3">
        <DialogHeader className="gap-1">
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Upload from Android Phone</span>
          </DialogTitle>
          <DialogDescription>
            Scan this QR code on your Android device to attach delivery notes, invoices, or damage
            photos to <span className="font-mono-tabular font-medium text-foreground">{poNumber}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-3 py-1">
          {loading ? (
            <div className="w-[216px] h-[216px] rounded-md border border-border bg-surface-low flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin text-primary" aria-hidden="true" />
              <span>Starting upload link...</span>
            </div>
          ) : error ? (
            <div className="w-full rounded-md border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive">
              {error}
            </div>
          ) : session ? (
            <>
              <div className="p-4 rounded-md border border-border bg-white">
                <QRCodeSVG value={session.uploadUrl} size={184} level="M" />
              </div>

              <div className="w-full flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={session.uploadUrl}
                  aria-label="Mobile upload URL"
                  className="flex-1 h-8 rounded border border-input bg-surface-low px-2.5 text-[11px] font-mono-tabular text-foreground focus:outline-none"
                />
                <Button type="button" variant="outline" size="sm" onClick={handleCopyUrl}>
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </Button>
              </div>

              <div className="w-full rounded-md border border-border bg-surface-low p-3 flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <Smartphone className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <span>
                    {receivedFiles.length === 0
                      ? 'Waiting for file from phone...'
                      : `Received ${receivedFiles.length} ${receivedFiles.length === 1 ? 'file' : 'files'}`}
                  </span>
                </div>
                {receivedFiles.length > 0 ? (
                  <ul className="text-[11px] text-muted-foreground space-y-1 pl-5 list-disc">
                    {receivedFiles.map((file) => (
                      <li key={file.id} className="text-foreground">
                        {file.fileName}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    {isTauriRuntime()
                      ? 'Ensure your Android phone is on the same Wi-Fi / LAN as this terminal.'
                      : 'Keep this dialog open while uploading from your Android browser.'}
                  </p>
                )}
              </div>
            </>
          ) : null}
        </div>

        <DialogFooter className="p-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
