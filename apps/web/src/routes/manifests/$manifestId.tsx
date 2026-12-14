import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Printer,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { downloadCsv } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';

export const Route = createFileRoute('/manifests/$manifestId')({
  component: StockManifestPage,
});

function StockManifestPage() {
  const { manifestId } = Route.useParams();
  const { state, dispatch } = useWorkspace();
  const transfer = state.transfers.find((t) => t.manifestId === manifestId);

  if (!transfer) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Manifest {manifestId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/transfers" />}>
          Back to Transfers
        </Button>
      </div>
    );
  }

  const fromBranch = state.branches.find((b) => b.id === transfer.fromBranchId);
  const toBranch = state.branches.find((b) => b.id === transfer.toBranchId);

  const toggleLineVerify = (itemId: string, verified: boolean) => {
    const line = transfer.items.find((l) => l.itemId === itemId);
    dispatch({
      type: 'UPDATE_TRANSFER',
      transferId: transfer.id,
      patch: {
        items: transfer.items.map((l) => (l.itemId === itemId ? { ...l, verified } : l)),
      },
      auditSummary: `${verified ? 'Verified' : 'Unverified'} manifest line ${itemId} on ${transfer.manifestId}.`,
    });
    toast.info(
      verified
        ? `QA verified ${line?.sku ?? itemId}`
        : `Cleared QA verification for ${line?.sku ?? itemId}`,
    );
  };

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
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{transfer.manifestId}</span>
              <span className="font-mono text-xs text-muted-foreground">· {transfer.id}</span>
              <StatusBadge label={transfer.status} />
              <StatusBadge label={transfer.priority} />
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
            <Printer className="size-3.5" /> Print Manifest
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => {
              downloadCsv(
                `${transfer.manifestId}.csv`,
                ['Item ID', 'SKU', 'Name', 'Lot', 'Bin', 'Requested', 'Shipped', 'Received'],
                transfer.items.map((l) => [
                  l.itemId,
                  l.sku,
                  l.name,
                  l.lotNumber ?? 'LOT-STD',
                  l.binLocation ?? 'ZONE-A1',
                  l.requestedQty,
                  l.shippedQty,
                  l.receivedQty,
                ]),
              );
              toast.success(`Exported manifest ${transfer.manifestId} to CSV`);
            }}
          >
            <Download className="size-3.5" /> Export CSV
          </Button>
          {transfer.status === 'Draft' ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() => {
                dispatch({
                  type: 'ADVANCE_TRANSFER',
                  transferId: transfer.id,
                  nextStatus: 'In Transit',
                });
                if (state.settings.stockMovementsFrozen) {
                  toast.error(`Blocked dispatch for ${transfer.id}: stock freeze is active`);
                } else {
                  toast.success(`Dispatched ${transfer.id} (${transfer.manifestId})`, {
                    description: `${transfer.items.length} SKU${transfer.items.length > 1 ? 's' : ''} en route to ${transfer.toBranchId}.`,
                  });
                }
              }}
            >
              <Truck className="size-3.5" /> Dispatch Transfer
            </Button>
          ) : transfer.status === 'In Transit' || transfer.status === 'Discrepancy' ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() => {
                dispatch({
                  type: 'ADVANCE_TRANSFER',
                  transferId: transfer.id,
                  nextStatus: 'Completed',
                });
                if (state.settings.stockMovementsFrozen) {
                  toast.error(`Blocked completion for ${transfer.id}: stock freeze is active`);
                } else {
                  toast.success(`Completed receipt for ${transfer.id}`, {
                    description: `Stock reconciled at ${transfer.toBranchId}.`,
                  });
                }
              }}
            >
              <CheckCircle2 className="size-3.5" /> Confirm Receipt & Complete
            </Button>
          ) : null}
        </div>
      </div>

      {/* 3-Column Route, Logistics & Chain of Custody */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <section className="bg-card border border-border rounded-[6px] p-4 space-y-2 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
            Route Corridor
          </span>
          <div className="flex items-center gap-2 font-mono text-sm font-bold pt-1">
            <span>{transfer.fromBranchId}</span>
            <ArrowRight className="size-3.5 text-muted-foreground" />
            <span>{transfer.toBranchId}</span>
          </div>
          <p className="text-muted-foreground">
            {fromBranch?.name ?? transfer.fromBranchId} → {toBranch?.name ?? transfer.toBranchId}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            Scheduled: {transfer.scheduledDate}
          </p>
        </section>

        <section className="bg-card border border-border rounded-[6px] p-4 space-y-2 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
            Dispatch & Packaging
          </span>
          <p className="font-semibold pt-1">{transfer.carrier}</p>
          <div className="grid grid-cols-2 gap-y-1 text-[11px] text-muted-foreground font-mono">
            <span>Seal #: {transfer.sealNumber ?? 'SL-88412'}</span>
            <span>Weight: {transfer.weightKg ?? 92} kg</span>
            <span>Cartons: {transfer.cartons ?? 6}</span>
            <span>Pallets: {transfer.pallets ?? 1}</span>
          </div>
        </section>

        <section className="bg-card border border-border rounded-[6px] p-4 space-y-2 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1">
            <ShieldCheck className="size-3.5 text-primary" /> Chain of Custody
          </span>
          <div className="space-y-1 text-[11px] pt-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Picked By:</span>
              <span className="font-medium">{transfer.pickedBy ?? transfer.createdBy}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">QA Verified:</span>
              <span className="font-medium">{transfer.qaVerifiedBy ?? 'Alex Morgan'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Carrier Handover:</span>
              <span className="font-medium">{transfer.carrierHandoverBy ?? transfer.carrier}</span>
            </div>
          </div>
        </section>
      </div>

      {/* 6-Col Line Items Table */}
      <div className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="p-3.5 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold">Manifest Line Items & QA Verification</h3>
          <span className="font-mono text-[11px] text-muted-foreground">
            {transfer.items.filter((i) => i.verified).length} / {transfer.items.length} lines
            verified
          </span>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">SKU / Description</TableHead>
              <TableHead className="text-[11px] uppercase">Lot / Batch</TableHead>
              <TableHead className="text-[11px] uppercase">Origin Bin</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Requested</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Shipped</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Received</TableHead>
              <TableHead className="text-[11px] uppercase text-right">QA Verified</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transfer.items.map((line) => (
              <TableRow key={line.itemId}>
                <TableCell>
                  <Link
                    to="/items/$itemId"
                    params={{ itemId: line.itemId }}
                    className="text-xs font-semibold hover:text-primary"
                  >
                    {line.name}
                  </Link>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {line.itemId} · {line.sku}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {line.lotNumber ?? 'LOT-2026-W4'}
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {line.binLocation ?? 'ZONE-A1'}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {line.requestedQty}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {line.shippedQty}
                </TableCell>
                <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                  {line.receivedQty}
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center justify-end">
                    <Checkbox
                      checked={Boolean(line.verified)}
                      onCheckedChange={(v) => toggleLineVerify(line.itemId, Boolean(v))}
                      aria-label={`Verify ${line.sku}`}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Notes Card */}
      <div className="bg-card border border-border rounded-[6px] p-4 text-xs space-y-1.5">
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
          Operational & Discrepancy Notes
        </span>
        <p className="text-foreground">{transfer.notes}</p>
      </div>
    </div>
  );
}
