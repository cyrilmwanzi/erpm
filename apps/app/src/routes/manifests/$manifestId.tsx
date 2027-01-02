import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Loader2,
  Printer,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import {
  type ApiTransferDetail,
  type ApiTransferPackingList,
  type ApiTransferVarianceReason,
  cancelStockTransfer,
  dispatchStockTransfer,
  downloadTransferPackingListFile,
  fetchTransferManifestData,
  formatTransferPriorityLabel,
  formatTransferStatusLabel,
  getApiErrorMessage,
  receiveStockTransfer,
} from '@/lib/inventory-api';

export const Route = createFileRoute('/manifests/$manifestId')({
  component: StockManifestPage,
});

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Pending';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 16);
}

export function StockManifestPage() {
  const { manifestId } = Route.useParams();
  const { session, organization } = useAuth();

  const [transfer, setTransfer] = React.useState<ApiTransferDetail | null>(null);
  const [packingList, setPackingList] = React.useState<ApiTransferPackingList | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [notFound, setNotFound] = React.useState(false);

  // Dispatch Sheet state
  const [dispatchOpen, setDispatchOpen] = React.useState(false);
  const [carrierName, setCarrierName] = React.useState('');
  const [vehicleNumber, setVehicleNumber] = React.useState('');
  const [trackingNumber, setTrackingNumber] = React.useState('');
  const [sealNumber, setSealNumber] = React.useState('');
  const [packageCount, setPackageCount] = React.useState('');
  const [totalWeightKg, setTotalWeightKg] = React.useState('');
  const [dispatchNotes, setDispatchNotes] = React.useState('');
  const [dispatchSubmitting, setDispatchSubmitting] = React.useState(false);

  // Receive Sheet state
  const [receiveOpen, setReceiveOpen] = React.useState(false);
  const [receiveQtyByItem, setReceiveQtyByItem] = React.useState<Record<string, string>>({});
  const [damagedQtyByItem, setDamagedQtyByItem] = React.useState<Record<string, string>>({});
  const [varianceByItem, setVarianceByItem] = React.useState<
    Record<string, ApiTransferVarianceReason>
  >({});
  const [receiveNotes, setReceiveNotes] = React.useState('');
  const [closeWithVariance, setCloseWithVariance] = React.useState(false);
  const [receiveSubmitting, setReceiveSubmitting] = React.useState(false);

  const [busyAction, setBusyAction] = React.useState(false);

  const loadManifest = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const data = await fetchTransferManifestData(session, manifestId);
      if (!data) {
        setNotFound(true);
        setTransfer(null);
        setPackingList(null);
      } else {
        setTransfer(data.transfer);
        setPackingList(data.packingList);
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load stock manifest from Scace API.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, manifestId]);

  React.useEffect(() => {
    void loadManifest();
  }, [loadManifest]);

  const openDispatchSheet = () => {
    if (!transfer) return;
    setCarrierName(transfer.carrierName ?? '');
    setVehicleNumber(transfer.vehicleNumber ?? '');
    setTrackingNumber(transfer.trackingNumber ?? '');
    setSealNumber(transfer.sealNumber ?? '');
    setPackageCount(transfer.packageCount ? String(transfer.packageCount) : '');
    setTotalWeightKg(transfer.totalWeightKg ? String(transfer.totalWeightKg) : '');
    setDispatchNotes('');
    setDispatchOpen(true);
  };

  const openReceiveSheet = () => {
    if (!transfer) return;
    const good: Record<string, string> = {};
    const dmg: Record<string, string> = {};
    const reasons: Record<string, ApiTransferVarianceReason> = {};
    for (const line of transfer.lines) {
      const remaining = Math.max(0, line.dispatchedQty - line.receivedQty - line.damagedOrLostQty);
      good[line.itemId] = String(remaining);
      dmg[line.itemId] = '0';
      reasons[line.itemId] = 'NONE';
    }
    setReceiveQtyByItem(good);
    setDamagedQtyByItem(dmg);
    setVarianceByItem(reasons);
    setReceiveNotes('');
    setCloseWithVariance(false);
    setReceiveOpen(true);
  };

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transfer || dispatchSubmitting) return;
    setDispatchSubmitting(true);
    try {
      const parsedPkg = packageCount.trim() ? Number.parseInt(packageCount, 10) : null;
      const parsedWeight = totalWeightKg.trim() ? Number.parseFloat(totalWeightKg) : null;
      const updated = await dispatchStockTransfer(session, transfer.id, {
        carrierName: carrierName.trim() || null,
        vehicleNumber: vehicleNumber.trim() || null,
        trackingNumber: trackingNumber.trim() || null,
        sealNumber: sealNumber.trim() || null,
        packageCount: parsedPkg && Number.isFinite(parsedPkg) ? parsedPkg : null,
        totalWeightKg: parsedWeight && Number.isFinite(parsedWeight) ? parsedWeight : null,
        notes: dispatchNotes.trim() || null,
      });
      toast.success(`Dispatched ${updated.transferNumber}`, {
        description: `En route to ${updated.toLocation.code} · ${updated.toLocation.name}.`,
      });
      setDispatchOpen(false);
      await loadManifest();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to dispatch transfer.'));
    } finally {
      setDispatchSubmitting(false);
    }
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transfer || receiveSubmitting) return;
    setReceiveSubmitting(true);
    try {
      const payloadLines = transfer.lines
        .filter((l) => Math.max(0, l.dispatchedQty - l.receivedQty - l.damagedOrLostQty) > 0)
        .map((l) => {
          const good = Math.max(0, Number.parseInt(receiveQtyByItem[l.itemId] ?? '0', 10) || 0);
          const dmg = Math.max(0, Number.parseInt(damagedQtyByItem[l.itemId] ?? '0', 10) || 0);
          const reason = varianceByItem[l.itemId] ?? 'NONE';
          return {
            itemId: l.itemId,
            receivedGoodQty: good,
            damagedQty: dmg,
            ...(dmg > 0 || reason !== 'NONE' ? { varianceReason: reason } : {}),
          };
        });

      const updated = await receiveStockTransfer(session, transfer.id, {
        lines: payloadLines.length > 0 ? payloadLines : undefined,
        closeWithVariance,
        notes: receiveNotes.trim() || null,
      });
      toast.success(`Updated receipt for ${updated.transferNumber}`, {
        description: `Status: ${formatTransferStatusLabel(updated.status)}.`,
      });
      setReceiveOpen(false);
      await loadManifest();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to confirm receipt.'));
    } finally {
      setReceiveSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!transfer || busyAction) return;
    setBusyAction(true);
    try {
      const cancelled = await cancelStockTransfer(session, transfer.id, 'Cancelled from manifest');
      toast.info(`Cancelled ${cancelled.transferNumber}`);
      await loadManifest();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to cancel transfer.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleDownload = async (format: 'pdf' | 'csv') => {
    if (!transfer) return;
    try {
      const filename = await downloadTransferPackingListFile(
        session,
        transfer.id,
        format,
        transfer.transferNumber,
      );
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(
        getApiErrorMessage(err, `Failed to download ${format.toUpperCase()} packing list.`),
      );
    }
  };

  if (loading && !transfer) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-10 text-center text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" />
          Loading stock transfer manifest...
        </span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 space-y-3 text-center max-w-lg mx-auto">
        <AlertCircle className="size-6 text-status-error-fg mx-auto" />
        <p className="text-sm font-semibold">{loadError}</p>
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadManifest()}>
            Retry
          </Button>
          <Button variant="ghost" size="sm" render={<Link to="/transfers" />}>
            Back to Transfers
          </Button>
        </div>
      </div>
    );
  }

  if (notFound || !transfer || !packingList) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Manifest {manifestId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/transfers" />}>
          Back to Transfers
        </Button>
      </div>
    );
  }

  const canDispatch = transfer.status === 'DRAFT' || transfer.status === 'PARTIALLY_DISPATCHED';
  const canReceive =
    transfer.status === 'IN_TRANSIT' ||
    transfer.status === 'PARTIALLY_DISPATCHED' ||
    transfer.status === 'PARTIALLY_RECEIVED';

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon-sm"
            nativeButton={false}
            render={<Link to="/transfers" />}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">
                {transfer.transferNumber}
              </span>
              <span className="font-mono text-xs text-muted-foreground">· {transfer.id}</span>
              <StatusBadge label={formatTransferStatusLabel(transfer.status)} />
              <StatusBadge label={formatTransferPriorityLabel(transfer.priority)} />
            </div>
            <h2 className="font-headline text-2xl font-bold tracking-tight">
              Stock Transfer Manifest
            </h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => window.print()}
          >
            <Printer className="size-3.5" /> Print
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void handleDownload('csv')}
          >
            <Download className="size-3.5" /> CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void handleDownload('pdf')}
          >
            <Download className="size-3.5" /> Packing List PDF
          </Button>
          {transfer.status === 'DRAFT' ? (
            <Button
              variant="outline"
              size="sm"
              disabled={busyAction}
              className="rounded-[4px] h-8 gap-1.5 text-xs text-status-error-fg"
              onClick={() => void handleCancel()}
            >
              <XCircle className="size-3.5" /> Cancel
            </Button>
          ) : null}
          {canDispatch ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={openDispatchSheet}
            >
              <Truck className="size-3.5" /> Dispatch Transfer
            </Button>
          ) : null}
          {canReceive ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={openReceiveSheet}
            >
              <CheckCircle2 className="size-3.5" /> Receive Stock
            </Button>
          ) : null}
        </div>
      </div>

      {/* 3-Column Route, Logistics & Totals */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <section className="bg-card border border-border rounded-[6px] p-4 space-y-2 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
            Route Corridor
          </span>
          <div className="flex items-center gap-2 font-mono text-sm font-bold pt-1">
            <span>{packingList.fromLocation.code}</span>
            <ArrowRight className="size-3.5 text-muted-foreground" />
            <span>{packingList.toLocation.code}</span>
          </div>
          <p className="text-muted-foreground">
            {packingList.fromLocation.name} → {packingList.toLocation.name}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            Created: {formatTimestamp(transfer.createdAt)}
          </p>
        </section>

        <section className="bg-card border border-border rounded-[6px] p-4 space-y-2 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
            Dispatch & Packaging
          </span>
          <p className="font-semibold pt-1">{transfer.carrierName ?? 'Carrier not assigned yet'}</p>
          <div className="grid grid-cols-2 gap-y-1 text-[11px] text-muted-foreground font-mono">
            <span>Seal #: {transfer.sealNumber ?? '—'}</span>
            <span>Weight: {transfer.totalWeightKg ?? 0} kg</span>
            <span>Packages: {transfer.packageCount ?? 0}</span>
            <span>Tracking: {transfer.trackingNumber ?? '—'}</span>
          </div>
        </section>

        <section className="bg-card border border-border rounded-[6px] p-4 space-y-2 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1">
            <ShieldCheck className="size-3.5 text-primary" /> Manifest Totals & Custody
          </span>
          <div className="space-y-1 text-[11px] pt-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Dispatched / Approved:</span>
              <span className="font-mono font-medium">
                {packingList.totals.totalDispatchedQty} / {packingList.totals.totalApprovedQty}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Received / In Transit:</span>
              <span className="font-mono font-medium">
                {packingList.totals.totalReceivedQty} / {packingList.totals.totalInTransitQty}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Dispatched At:</span>
              <span className="font-mono font-medium">
                {formatTimestamp(transfer.dispatchedAt)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Received At:</span>
              <span className="font-mono font-medium">{formatTimestamp(transfer.receivedAt)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Line Items Table */}
      <div className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="p-3.5 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold">Manifest Line Items & Lot Allocations</h3>
          <span className="font-mono text-[11px] text-muted-foreground">
            {packingList.lines.length} line{packingList.lines.length === 1 ? '' : 's'}
          </span>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">SKU / Description</TableHead>
              <TableHead className="text-[11px] uppercase">Lot Allocations</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Approved</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Reserved</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Dispatched</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Received</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Damaged</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {packingList.lines.map((line) => (
              <TableRow key={line.lineId}>
                <TableCell>
                  <Link
                    to="/items/$itemId"
                    params={{ itemId: line.itemId }}
                    className="text-xs font-semibold hover:text-primary"
                  >
                    {line.name}
                  </Link>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {line.sku} · {line.unitOfMeasure}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {line.lots.length === 0 ? (
                    <span>Unassigned</span>
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      {line.lots.map((lot) => (
                        <span key={`${line.lineId}-${lot.stockLotId}`} className="text-[11px]">
                          {lot.lotNumber} ({lot.quantity} · {lot.source.toLowerCase()})
                        </span>
                      ))}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {line.approvedQty}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {line.reservedQty}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {line.dispatchedQty}
                </TableCell>
                <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                  {line.receivedQty}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums text-status-error-fg">
                  {line.damagedOrLostQty > 0 ? line.damagedOrLostQty : '0'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Notes Card */}
      <div className="bg-card border border-border rounded-[6px] p-4 text-xs space-y-2">
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold block">
          Operational & Packing Notes
        </span>
        <p className="text-foreground">{transfer.notes || 'No operational notes recorded.'}</p>
        {transfer.packingNotes ? (
          <p className="text-muted-foreground">Packing: {transfer.packingNotes}</p>
        ) : null}
        {transfer.cancellationReason ? (
          <p className="text-status-error-fg">Cancellation Reason: {transfer.cancellationReason}</p>
        ) : null}
      </div>

      {/* Dispatch Sheet */}
      <Sheet open={dispatchOpen} onOpenChange={setDispatchOpen}>
        <SheetContent className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Dispatch Stock Transfer</SheetTitle>
            <SheetDescription>
              Assign carrier and seal metadata to move {transfer.transferNumber} to In Transit.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleDispatchSubmit} className="flex flex-col gap-3.5 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Carrier Name</Label>
              <Input
                value={carrierName}
                onChange={(e) => setCarrierName(e.target.value)}
                placeholder="Scace Fleet Van #02"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Vehicle #</Label>
                <Input
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="VAN-042"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Seal #</Label>
                <Input
                  value={sealNumber}
                  onChange={(e) => setSealNumber(e.target.value)}
                  placeholder="SL-88412"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Tracking Number</Label>
              <Input
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="TRK-..."
                className="h-9 rounded-[4px] font-mono text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Package Count</Label>
                <Input
                  type="number"
                  min={1}
                  value={packageCount}
                  onChange={(e) => setPackageCount(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Total Weight (kg)</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.1"
                  value={totalWeightKg}
                  onChange={(e) => setTotalWeightKg(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Dispatch Notes</Label>
              <Textarea
                rows={2}
                value={dispatchNotes}
                onChange={(e) => setDispatchNotes(e.target.value)}
                className="text-xs rounded-[4px]"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={dispatchSubmitting}
                onClick={() => setDispatchOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={dispatchSubmitting}>
                {dispatchSubmitting ? 'Dispatching...' : 'Confirm Dispatch'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Receive Sheet */}
      <Sheet open={receiveOpen} onOpenChange={setReceiveOpen}>
        <SheetContent className="sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Receive Manifest Stock</SheetTitle>
            <SheetDescription>
              Log good and damaged quantities arriving at {transfer.toLocation.code}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleReceiveSubmit} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {transfer.lines.map((l) => {
                const remaining = Math.max(0, l.dispatchedQty - l.receivedQty - l.damagedOrLostQty);
                if (remaining === 0) return null;
                return (
                  <div
                    key={l.id}
                    className="p-3 rounded-[5px] border border-border bg-surface-subtle/50 space-y-2"
                  >
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">{l.item.name}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {l.item.sku} · {remaining} remaining
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Good Qty</Label>
                        <Input
                          type="number"
                          min={0}
                          max={remaining}
                          value={receiveQtyByItem[l.itemId] ?? '0'}
                          onChange={(e) =>
                            setReceiveQtyByItem((prev) => ({
                              ...prev,
                              [l.itemId]: e.target.value,
                            }))
                          }
                          className="h-8 rounded-[4px] font-mono text-xs bg-card"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Damaged Qty</Label>
                        <Input
                          type="number"
                          min={0}
                          max={remaining}
                          value={damagedQtyByItem[l.itemId] ?? '0'}
                          onChange={(e) =>
                            setDamagedQtyByItem((prev) => ({
                              ...prev,
                              [l.itemId]: e.target.value,
                            }))
                          }
                          className="h-8 rounded-[4px] font-mono text-xs bg-card"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Variance Reason</Label>
                        <Select
                          value={varianceByItem[l.itemId] ?? 'NONE'}
                          onValueChange={(v) =>
                            v &&
                            setVarianceByItem((prev) => ({
                              ...prev,
                              [l.itemId]: v as ApiTransferVarianceReason,
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 rounded-[4px] text-xs bg-card w-full">
                            <SelectValue>
                              {
                                (
                                  {
                                    NONE: 'None',
                                    SHORT_SHIPPED: 'Short Shipped',
                                    DAMAGED_IN_TRANSIT: 'Damaged in Transit',
                                    EXPIRED_ON_ARRIVAL: 'Expired on Arrival',
                                    MISPICKED: 'Mispicked',
                                    OTHER: 'Other',
                                  } as Record<string, string>
                                )[varianceByItem[l.itemId] ?? 'NONE']
                              }
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="NONE">None</SelectItem>
                            <SelectItem value="SHORT_SHIPPED">Short Shipped</SelectItem>
                            <SelectItem value="DAMAGED_IN_TRANSIT">Damaged in Transit</SelectItem>
                            <SelectItem value="EXPIRED_ON_ARRIVAL">Expired on Arrival</SelectItem>
                            <SelectItem value="MISPICKED">Mispicked</SelectItem>
                            <SelectItem value="OTHER">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Receiving Notes</Label>
              <Textarea
                rows={2}
                value={receiveNotes}
                onChange={(e) => setReceiveNotes(e.target.value)}
                className="text-xs rounded-[4px]"
              />
            </div>
            <div className="flex items-start gap-2.5 rounded-[4px] border border-border bg-surface-subtle/50 p-3">
              <Checkbox
                id="manifest-close-variance"
                checked={closeWithVariance}
                onCheckedChange={(c) => setCloseWithVariance(Boolean(c))}
              />
              <label
                htmlFor="manifest-close-variance"
                className="text-xs font-medium cursor-pointer"
              >
                Close transfer with variance
              </label>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={receiveSubmitting}
                onClick={() => setReceiveOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={receiveSubmitting}>
                {receiveSubmitting ? 'Saving...' : 'Confirm Receipt'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
