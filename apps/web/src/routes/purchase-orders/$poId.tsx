import { createFileRoute, Link } from '@tanstack/react-router';
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, Flag, PackageCheck } from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { downloadCsv, formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';

export const Route = createFileRoute('/purchase-orders/$poId')({
  component: PurchaseOrderDetailPage,
});

const PUTAWAY_ZONES = [
  'ZONE-A1 (Primary Racks)',
  'ZONE-B2 (Bulk Pallet)',
  'ZONE-C1 (QC Quarantine)',
  'ZONE-M1 (Midwest Cross-Dock)',
  'ZONE-M2 (Homeware)',
];

function PurchaseOrderDetailPage() {
  const { poId } = Route.useParams();
  const { state, dispatch } = useWorkspace();
  const po = state.purchaseOrders.find((p) => p.id === poId);

  const [receiveInputs, setReceiveInputs] = React.useState<Record<string, string>>({});
  const [putawayZone, setPutawayZone] = React.useState(PUTAWAY_ZONES[0]);
  const [discrepancyNotes, setDiscrepancyNotes] = React.useState('');
  const [flagSheetOpen, setFlagSheetOpen] = React.useState(false);
  const [flagReason, setFlagReason] = React.useState('');

  React.useEffect(() => {
    if (!po) return;
    const init: Record<string, string> = {};
    for (const line of po.items) {
      init[line.itemId] = String(Math.max(0, line.orderedQty - line.receivedQty));
    }
    setReceiveInputs(init);
  }, [po]);

  if (!po) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Purchase Order {poId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/reception" />}>
          Back to Reception
        </Button>
      </div>
    );
  }

  const supplier = state.suppliers.find((s) => s.id === po.supplierId);
  const branch = state.branches.find((b) => b.id === po.branchId);
  const frozen = Boolean(state.settings.stockMovementsFrozen);

  const merchandiseSubtotal = po.items.reduce(
    (sum, line) => sum + line.orderedQty * line.unitCost,
    0,
  );
  const freightCost = po.freightCost ?? 0;
  const importDuties = po.importDuties ?? 0;
  const totalLanded = merchandiseSubtotal + freightCost + importDuties;

  const totalOrdered = po.items.reduce((sum, l) => sum + l.orderedQty, 0);
  const totalReceived = po.items.reduce((sum, l) => sum + l.receivedQty, 0);
  const receiptProgressPct =
    totalOrdered > 0 ? Math.round((totalReceived / totalOrdered) * 100) : 0;

  const handleReceive = () => {
    if (frozen) return;
    const quantities: Record<string, number> = {};
    for (const line of po.items) {
      const val = Number.parseInt(receiveInputs[line.itemId] ?? '0', 10);
      if (!Number.isNaN(val) && val > 0) {
        quantities[line.itemId] = val;
      }
    }
    if (Object.keys(quantities).length === 0) return;
    dispatch({
      type: 'RECEIVE_PO',
      poId: po.id,
      quantities,
      putawayZone,
      discrepancyNotes: discrepancyNotes.trim() || undefined,
    });
    setDiscrepancyNotes('');
  };

  const handleFlagSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!flagReason.trim()) return;
    dispatch({
      type: 'FLAG_PO_DISCREPANCY',
      poId: po.id,
      reason: flagReason.trim(),
    });
    setFlagSheetOpen(false);
    setFlagReason('');
  };

  const handleReleaseHold = () => {
    const anyReceived = po.items.some((l) => l.receivedQty > 0);
    dispatch({
      type: 'UPDATE_PO',
      poId: po.id,
      patch: {
        status: anyReceived ? 'Partial' : 'Ordered',
        discrepancyReason: undefined,
      },
    });
  };

  const handleConfirmDraftOrder = () => {
    dispatch({
      type: 'UPDATE_PO',
      poId: po.id,
      patch: { status: 'Ordered' },
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon-sm" render={<Link to="/reception" />}>
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{po.id}</span>
              <StatusBadge label={po.status} />
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {totalReceived} / {totalOrdered} units ({receiptProgressPct}%)
              </span>
            </div>
            <h2 className="font-headline text-2xl font-bold tracking-tight">
              {supplier?.name ?? po.supplierId} → {branch?.name ?? po.branchId}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() =>
              downloadCsv(
                `${po.id}-receiving-sheet.csv`,
                ['Item ID', 'SKU', 'Name', 'Ordered', 'Received', 'Unit Cost', 'Line Total'],
                po.items.map((l) => [
                  l.itemId,
                  l.sku,
                  l.name,
                  l.orderedQty,
                  l.receivedQty,
                  l.unitCost,
                  l.orderedQty * l.unitCost,
                ]),
              )
            }
          >
            <Download className="size-3.5" />
            <span>Export CSV</span>
          </Button>

          {po.status === 'Draft' ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 text-xs"
              onClick={handleConfirmDraftOrder}
            >
              Issue Purchase Order
            </Button>
          ) : null}

          {po.status !== 'Received' && po.status !== 'QA Hold' ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs text-status-warning-fg border-status-warning/40 hover:bg-status-warning-bg"
              onClick={() => setFlagSheetOpen(true)}
            >
              <Flag className="size-3.5" />
              <span>Flag Discrepancy</span>
            </Button>
          ) : null}

          {po.status !== 'Received' && po.status !== 'Draft' ? (
            <Button
              size="sm"
              disabled={frozen}
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={handleReceive}
            >
              <PackageCheck className="size-3.5" />
              <span>Log Dock Check-In</span>
            </Button>
          ) : null}
        </div>
      </div>

      {frozen ? (
        <div className="px-4 py-2.5 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs font-medium flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            Stock movements are currently frozen. Dock putaways are blocked until the freeze is
            lifted.
          </span>
          <Link to="/settings" className="underline font-semibold shrink-0">
            Settings
          </Link>
        </div>
      ) : null}

      {po.status === 'QA Hold' ? (
        <div className="px-4 py-3 rounded-[6px] bg-status-warning-bg border border-status-warning/40 text-status-warning-fg flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Purchase Order Placed on QA Hold</p>
              <p className="opacity-90 mt-0.5">
                {po.discrepancyReason ?? 'Quarantined pending supplier quality inspection.'}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="xs"
            className="rounded-[4px] bg-card text-foreground gap-1"
            onClick={handleReleaseHold}
          >
            <CheckCircle2 className="size-3.5" />
            <span>Clear QA Hold</span>
          </Button>
        </div>
      ) : null}

      {/* 4-Card Metadata Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            Supplier & Terms
          </span>
          <div>
            {supplier ? (
              <Link
                to="/suppliers/$supplierId"
                params={{ supplierId: supplier.id }}
                className="font-semibold text-primary hover:underline"
              >
                {supplier.name}
              </Link>
            ) : (
              <span className="font-semibold">{po.supplierId}</span>
            )}
          </div>
          <div className="text-muted-foreground font-mono text-[11px]">
            {po.paymentTerms ?? supplier?.paymentTerms ?? 'Net 30'} ·{' '}
            {po.incoterms ?? supplier?.incoterms ?? 'DDP'}
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            Destination & Dock Bay
          </span>
          <div>
            <Link
              to="/branches/$branchId"
              params={{ branchId: po.branchId }}
              className="font-mono font-semibold text-primary hover:underline"
            >
              {po.branchId}
            </Link>
            <span className="text-muted-foreground"> · {branch?.city ?? ''}</span>
          </div>
          <div className="text-muted-foreground text-[11px]">{po.dockBay}</div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            Freight & Import Duties
          </span>
          <div className="font-mono font-semibold tabular-nums">
            {formatCurrency(freightCost + importDuties, state.settings.currency)}
          </div>
          <div className="text-muted-foreground font-mono text-[11px] tabular-nums">
            Freight {formatCurrency(freightCost, state.settings.currency)} · Duties{' '}
            {formatCurrency(importDuties, state.settings.currency)}
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            Expected Arrival & Approver
          </span>
          <div className="font-mono font-semibold tabular-nums">{po.expectedDate}</div>
          <div className="text-muted-foreground text-[11px]">
            Approved by {po.approvedBy ?? 'Alex Morgan'} · Created {po.createdAt}
          </div>
        </article>
      </section>

      {/* Dock Putaway Controls */}
      {po.status !== 'Received' && po.status !== 'Draft' ? (
        <section className="bg-card border border-border rounded-[6px] p-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="space-y-1.5">
            <Label className="text-xs">Target Putaway Zone</Label>
            <Select value={putawayZone} onValueChange={(v) => v && setPutawayZone(v)}>
              <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PUTAWAY_ZONES.map((z) => (
                  <SelectItem key={z} value={z}>
                    {z}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label className="text-xs">Dock Inspection / Receipt Notes (Optional)</Label>
            <Input
              value={discrepancyNotes}
              onChange={(e) => setDiscrepancyNotes(e.target.value)}
              placeholder="e.g. Verified pallet seal, lot #2026-W4 racked cleanly..."
              className="h-9 rounded-[4px] text-xs"
            />
          </div>
        </section>
      ) : null}

      {/* Line Items & Financial Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <section className="lg:col-span-2 bg-card border border-border rounded-[6px] overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h3 className="text-sm font-semibold">Line Items & Dock Check-In</h3>
            <span className="font-mono text-[11px] text-muted-foreground">
              {po.items.length} SKU lines
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                <TableHead className="text-[11px] uppercase">SKU / Item</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Ordered</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Received</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Unit Cost</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Line Total</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Check-In Qty</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {po.items.map((line) => {
                const remaining = Math.max(0, line.orderedQty - line.receivedQty);
                return (
                  <TableRow key={line.itemId}>
                    <TableCell>
                      <Link
                        to="/items/$itemId"
                        params={{ itemId: line.itemId }}
                        className="text-xs font-semibold text-foreground hover:text-primary hover:underline block"
                      >
                        {line.name}
                      </Link>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {line.itemId} · {line.sku}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {line.orderedQty}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {line.receivedQty}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatCurrency(line.unitCost, state.settings.currency)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatCurrency(line.orderedQty * line.unitCost, state.settings.currency)}
                    </TableCell>
                    <TableCell className="text-right">
                      {remaining > 0 ? (
                        <Input
                          type="number"
                          min={0}
                          max={remaining}
                          value={receiveInputs[line.itemId] ?? '0'}
                          onChange={(e) =>
                            setReceiveInputs((prev) => ({ ...prev, [line.itemId]: e.target.value }))
                          }
                          className="w-20 ml-auto h-8 rounded-[4px] font-mono text-xs text-right"
                        />
                      ) : (
                        <span className="text-xs text-status-success-fg font-medium">Complete</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </section>

        {/* Financial Breakdown */}
        <aside className="bg-card border border-border rounded-[6px] p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold">Landed Cost Breakdown</h3>
          <div className="space-y-2 pt-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Merchandise Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(merchandiseSubtotal, state.settings.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Inbound Freight</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(freightCost, state.settings.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Customs & Import Duties</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(importDuties, state.settings.currency)}
              </span>
            </div>
            <div className="pt-2 border-t border-border flex justify-between items-center">
              <span className="font-semibold">Total Landed Cost</span>
              <span className="font-mono text-base font-bold tabular-nums">
                {formatCurrency(totalLanded, state.settings.currency)}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-border space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium block">
              Receiving Instructions
            </span>
            <p className="text-xs text-muted-foreground leading-relaxed">{po.notes}</p>
          </div>
        </aside>
      </div>

      {/* Linked Goods Receipts (GRN) */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold">Linked Goods Receipts (GRN)</h3>
          <span className="font-mono text-[11px] text-muted-foreground">
            {(po.linkedReceipts ?? []).length} receipts logged
          </span>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">GRN Reference</TableHead>
              <TableHead className="text-[11px] uppercase">Received At</TableHead>
              <TableHead className="text-[11px] uppercase">Inspector</TableHead>
              <TableHead className="text-[11px] uppercase">Putaway Zone</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Units Accepted</TableHead>
              <TableHead className="text-[11px] uppercase">Inspection Notes</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(po.linkedReceipts ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                  No goods receipt notes logged yet. Enter quantities above and log dock check-in.
                </TableCell>
              </TableRow>
            ) : (
              (po.linkedReceipts ?? []).map((grn) => (
                <TableRow key={grn.id}>
                  <TableCell className="font-mono text-xs font-semibold text-primary">
                    {grn.id}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                    {grn.receivedAt}
                  </TableCell>
                  <TableCell className="text-xs font-medium">{grn.inspector}</TableCell>
                  <TableCell className="font-mono text-xs">{grn.putawayZone}</TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-status-success-fg">
                    +{grn.unitsAccepted}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {grn.discrepancyNotes || 'Passed dock QA cleanly'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>

      <Sheet open={flagSheetOpen} onOpenChange={setFlagSheetOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Flag Receiving Discrepancy</SheetTitle>
            <SheetDescription>
              Places {po.id} into QA Hold and logs an operational alert in the audit ledger.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleFlagSubmit} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Discrepancy / Quarantine Reason *</Label>
              <Textarea
                required
                rows={4}
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                placeholder="e.g. 6 outer cartons water-damaged on Pallet 2; holding lot pending supplier RMA..."
                className="text-xs rounded-[4px]"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setFlagSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Place on QA Hold
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
