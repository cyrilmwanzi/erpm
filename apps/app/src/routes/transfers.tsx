import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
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
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { downloadCsv } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import type { TransferLineItem, TransferStatus } from '@/types/erp';

export const Route = createFileRoute('/transfers')({
  component: StockTransfersPage,
});

interface DraftTransferLine {
  key: string;
  itemId: string;
  requestedQty: string;
  binLocation: string;
  lotNumber: string;
}

export function StockTransfersPage() {
  const { state, dispatch } = useWorkspace();
  const [statusFilter, setStatusFilter] = React.useState<'All' | TransferStatus>('All');
  const [query, setQuery] = React.useState('');
  const [sheetOpen, setSheetOpen] = React.useState(false);

  const physicalItems = React.useMemo(
    () => state.items.filter((i) => i.type !== 'service' && i.status !== 'Archived'),
    [state.items],
  );

  const createLine = React.useCallback(
    (itemId: string, idx: number, qty = '25'): DraftTransferLine => ({
      key: `trf-line-${Date.now()}-${idx}`,
      itemId,
      requestedQty: qty,
      binLocation: `ZONE-A${(idx % 4) + 1}`,
      lotNumber: 'LOT-2026-STD',
    }),
    [],
  );

  const [fromBranch, setFromBranch] = React.useState(state.branches[0]?.id ?? 'BR-EWR-01');
  const [toBranch, setToBranch] = React.useState(
    state.branches[1]?.id ?? state.branches[0]?.id ?? 'BR-NYC-01',
  );
  const [lines, setLines] = React.useState<DraftTransferLine[]>(() => [
    {
      key: 'trf-line-initial',
      itemId: physicalItems[0]?.id ?? 'ITM-4082',
      requestedQty: '25',
      binLocation: 'ZONE-A1',
      lotNumber: 'LOT-2026-STD',
    },
  ]);
  const [priority, setPriority] = React.useState<'Standard' | 'Urgent'>('Standard');
  const [scheduledDate, setScheduledDate] = React.useState('2026-12-15');
  const [carrier, setCarrier] = React.useState('Scace Fleet Van #02');
  const [notes, setNotes] = React.useState('');
  const [dispatchImmediately, setDispatchImmediately] = React.useState(false);

  const openCreateSheet = () => {
    const defaultFrom =
      state.activeBranchId !== 'ALL'
        ? state.activeBranchId
        : (state.branches[0]?.id ?? 'BR-EWR-01');
    const defaultTo =
      state.branches.find((b) => b.id !== defaultFrom)?.id ?? state.branches[1]?.id ?? defaultFrom;
    setFromBranch(defaultFrom);
    setToBranch(defaultTo);
    setLines([createLine(physicalItems[0]?.id ?? 'ITM-4082', 0, '25')]);
    setPriority('Standard');
    setScheduledDate('2026-12-15');
    setCarrier('Scace Fleet Van #02');
    setNotes('');
    setDispatchImmediately(false);
    setSheetOpen(true);
  };

  const scopedTransfers = React.useMemo(
    () =>
      state.transfers.filter(
        (t) =>
          state.activeBranchId === 'ALL' ||
          t.fromBranchId === state.activeBranchId ||
          t.toBranchId === state.activeBranchId,
      ),
    [state.transfers, state.activeBranchId],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedTransfers.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (!q) return true;
      const itemsText = t.items.map((l) => `${l.itemId} ${l.sku} ${l.name}`).join(' ');
      return `${t.id} ${t.manifestId} ${t.fromBranchId} ${t.toBranchId} ${t.carrier} ${itemsText}`
        .toLowerCase()
        .includes(q);
    });
  }, [scopedTransfers, statusFilter, query]);

  const inTransitCount = scopedTransfers.filter((t) => t.status === 'In Transit').length;
  const inTransitUnits = scopedTransfers
    .filter((t) => t.status === 'In Transit')
    .reduce((sum, t) => sum + t.items.reduce((s, l) => s + l.requestedQty, 0), 0);
  const discrepancyCount = scopedTransfers.filter((t) => t.status === 'Discrepancy').length;
  const completedCount = scopedTransfers.filter((t) => t.status === 'Completed').length;

  const handleAddLine = () => {
    if (physicalItems.length === 0) return;
    const unused =
      physicalItems.find((i) => !lines.some((l) => l.itemId === i.id)) ??
      physicalItems[lines.length % physicalItems.length];
    if (!unused) return;
    setLines((prev) => [...prev, createLine(unused.id, prev.length, '15')]);
  };

  const handleSwapBranches = () => {
    setFromBranch(toBranch);
    setToBranch(fromBranch);
  };

  const lineDiagnostics = React.useMemo(() => {
    const qtyByItem: Record<string, number> = {};
    let totalUnits = 0;
    let hasInvalidQty = false;

    for (const line of lines) {
      const parsed = Number.parseInt(line.requestedQty, 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        hasInvalidQty = true;
      } else {
        totalUnits += parsed;
        qtyByItem[line.itemId] = (qtyByItem[line.itemId] ?? 0) + parsed;
      }
    }

    const overStockItemIds = Object.entries(qtyByItem)
      .filter(([id, requested]) => {
        const item = physicalItems.find((i) => i.id === id);
        const avail = item?.stockByBranch[fromBranch] ?? 0;
        return requested > avail;
      })
      .map(([id]) => id);

    const uniqueSkuCount = new Set(lines.map((l) => l.itemId)).size;
    const estimatedCartons = Math.max(1, Math.ceil(totalUnits / 8));
    const estimatedWeightKg = Number((Math.max(1, totalUnits) * 1.6).toFixed(1));

    return {
      totalUnits,
      hasInvalidQty,
      overStockItemIds,
      uniqueSkuCount,
      estimatedCartons,
      estimatedWeightKg,
    };
  }, [lines, physicalItems, fromBranch]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (fromBranch === toBranch) {
      toast.error('Origin and destination branches must be different.');
      return;
    }
    if (lines.length === 0 || lineDiagnostics.hasInvalidQty) {
      toast.error('Enter a quantity of at least 1 unit for every item line.');
      return;
    }

    const mergedItems: TransferLineItem[] = [];
    for (const line of lines) {
      const picked = physicalItems.find((i) => i.id === line.itemId);
      if (!picked) continue;
      const requestedQty = Number.parseInt(line.requestedQty, 10) || 1;
      const existing = mergedItems.find((m) => m.itemId === picked.id);
      if (existing) {
        existing.requestedQty += requestedQty;
      } else {
        mergedItems.push({
          itemId: picked.id,
          sku: picked.sku,
          name: picked.name,
          requestedQty,
          shippedQty: 0,
          receivedQty: 0,
          lotNumber: line.lotNumber.trim() || 'LOT-2026-STD',
          binLocation: line.binLocation.trim() || 'ZONE-A1',
          verified: false,
        });
      }
    }

    if (mergedItems.length === 0) {
      toast.error('Add at least one valid catalog item to transfer.');
      return;
    }

    const prefix = state.settings.prefixes?.transfer ?? 'TRF-';
    const trfNum = Math.floor(2050 + Math.random() * 900);
    const transferId = `${prefix}${trfNum}`;
    const manifestId = `MAN-2026-0${trfNum.toString().slice(-2)}`;
    const totalUnits = mergedItems.reduce((sum, item) => sum + item.requestedQty, 0);

    dispatch({
      type: 'CREATE_TRANSFER',
      transfer: {
        id: transferId,
        manifestId,
        fromBranchId: fromBranch,
        toBranchId: toBranch,
        status: 'Draft',
        priority,
        carrier: carrier.trim() || 'Scace Fleet Van #02',
        scheduledDate,
        createdBy: 'Alex Morgan',
        sealNumber: `SL-${Math.floor(10000 + Math.random() * 89999)}`,
        cartons: lineDiagnostics.estimatedCartons,
        pallets: Math.max(1, Math.ceil(lineDiagnostics.estimatedCartons / 12)),
        weightKg: lineDiagnostics.estimatedWeightKg,
        pickedBy: 'Pending Pick',
        qaVerifiedBy: 'Pending QA',
        carrierHandoverBy: carrier.trim() || 'Scace Fleet Van #02',
        notes: notes.trim() || 'Inter-branch multi-SKU stock rebalance.',
        items: mergedItems,
      },
    });

    if (dispatchImmediately) {
      if (state.settings.stockMovementsFrozen) {
        toast.warning(`Created ${transferId} as Draft`, {
          description: `Stock freeze is active — immediate dispatch to ${toBranch} was blocked.`,
        });
      } else {
        dispatch({
          type: 'ADVANCE_TRANSFER',
          transferId,
          nextStatus: 'In Transit',
        });
        toast.success(`Created & dispatched ${transferId}`, {
          description: `${mergedItems.length} SKU${mergedItems.length > 1 ? 's' : ''} (${totalUnits.toLocaleString()} units) en route ${fromBranch} → ${toBranch}.`,
        });
      }
    } else {
      toast.success(`Created transfer ${transferId} (${manifestId})`, {
        description: `${mergedItems.length} SKU${mergedItems.length > 1 ? 's' : ''} · ${totalUnits.toLocaleString()} units · ${fromBranch} → ${toBranch}`,
      });
    }

    setSheetOpen(false);
    setNotes('');
  };

  const handleAdvanceTransfer = (
    trfId: string,
    toBranchId: string,
    itemCount: number,
    totalQty: number,
    nextStatus: 'In Transit' | 'Completed',
  ) => {
    dispatch({
      type: 'ADVANCE_TRANSFER',
      transferId: trfId,
      nextStatus,
    });
    if (state.settings.stockMovementsFrozen) {
      toast.error(`Blocked ${trfId}: stock freeze is active`, {
        description: 'Disable Global Stock Freeze in Workspace Settings to move inventory.',
      });
      return;
    }
    if (nextStatus === 'In Transit') {
      toast.success(`Dispatched transfer ${trfId}`, {
        description: `${itemCount} SKU${itemCount > 1 ? 's' : ''} (${totalQty.toLocaleString()} units) now In Transit to ${toBranchId}.`,
      });
    } else {
      toast.success(`Completed transfer ${trfId}`, {
        description: `Received ${totalQty.toLocaleString()} units across ${itemCount} SKU${itemCount > 1 ? 's' : ''} at ${toBranchId}.`,
      });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Stock Transfers</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Inter-branch inventory movements, carrier manifests, and dock reconciliation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => {
              downloadCsv(
                'scace-stock-transfers.csv',
                [
                  'Transfer ID',
                  'Manifest',
                  'From',
                  'To',
                  'Priority',
                  'Carrier',
                  'SKUs',
                  'Units',
                  'Status',
                ],
                filtered.map((t) => [
                  t.id,
                  t.manifestId,
                  t.fromBranchId,
                  t.toBranchId,
                  t.priority,
                  t.carrier,
                  t.items.length,
                  t.items.reduce((s, l) => s + l.requestedQty, 0),
                  t.status,
                ]),
              );
              toast.success(`Exported ${filtered.length} stock transfers to CSV`);
            }}
          >
            <Download className="size-3.5" />
            <span>Export CSV</span>
          </Button>
          <Button size="sm" className="rounded-[4px] h-8 gap-1.5 text-xs" onClick={openCreateSheet}>
            <Plus className="size-3.5" />
            <span>New Transfer</span>
          </Button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Active Dispatches</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{inTransitCount}</span>
          <span className="text-[11px] text-muted-foreground">Currently en route between hubs</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">In-Transit Units</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {inTransitUnits.toLocaleString()}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Allocated across fleet corridors
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Discrepancy Alerts</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-error-fg">
            {discrepancyCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Requires dock count resolution</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Completed Transfers</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {completedCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Signed & reconciled</span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as 'All' | TransferStatus)}
          className="w-full gap-0"
        >
          <TabsList variant="line" aria-label="Transfer stage filter" className="px-4 bg-card">
            {(['All', 'Draft', 'In Transit', 'Discrepancy', 'Completed'] as const).map((tab) => {
              const count =
                tab === 'All'
                  ? scopedTransfers.length
                  : scopedTransfers.filter((t) => t.status === tab).length;
              return (
                <TabsTrigger key={tab} value={tab}>
                  <span>{tab}</span>
                  <TabBadge>{count}</TabBadge>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <div className="p-3.5 border-b border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search transfer ID, manifest, SKU, branch..."
              className="pl-8 h-8 text-xs rounded-[4px] bg-card"
            />
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {filtered.length} transfers shown
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Transfer / Manifest</TableHead>
              <TableHead className="text-[11px] uppercase">Corridor</TableHead>
              <TableHead className="text-[11px] uppercase">Priority</TableHead>
              <TableHead className="text-[11px] uppercase">Carrier</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Items & Units</TableHead>
              <TableHead className="text-[11px] uppercase">Scheduled</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                  No stock transfers match the active filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((trf) => {
                const totalQty = trf.items.reduce((s, l) => s + l.requestedQty, 0);
                const skuPreview = trf.items
                  .slice(0, 2)
                  .map((l) => l.sku)
                  .join(', ');
                const extraSkus = trf.items.length > 2 ? ` +${trf.items.length - 2}` : '';
                return (
                  <TableRow key={trf.id}>
                    <TableCell className="font-mono text-xs">
                      <div className="font-semibold">{trf.id}</div>
                      <Link
                        to="/manifests/$manifestId"
                        params={{ manifestId: trf.manifestId }}
                        className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <FileText className="size-3" /> {trf.manifestId}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <Link
                          to="/branches/$branchId"
                          params={{ branchId: trf.fromBranchId }}
                          className="hover:text-primary hover:underline"
                        >
                          {trf.fromBranchId}
                        </Link>
                        <ArrowRight className="size-3 text-muted-foreground" />
                        <Link
                          to="/branches/$branchId"
                          params={{ branchId: trf.toBranchId }}
                          className="hover:text-primary hover:underline"
                        >
                          {trf.toBranchId}
                        </Link>
                      </span>
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={trf.priority} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{trf.carrier}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      <div className="font-semibold">{totalQty.toLocaleString()} units</div>
                      <div className="text-[11px] text-muted-foreground">
                        {trf.items.length} SKU{trf.items.length !== 1 ? 's' : ''} · {skuPreview}
                        {extraSkus}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                      {trf.scheduledDate}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={trf.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {trf.status === 'Draft' ? (
                          <Button
                            size="xs"
                            variant="outline"
                            className="rounded-[4px] gap-1 text-[11px]"
                            onClick={() =>
                              handleAdvanceTransfer(
                                trf.id,
                                trf.toBranchId,
                                trf.items.length,
                                totalQty,
                                'In Transit',
                              )
                            }
                          >
                            <Truck className="size-3" /> Dispatch
                          </Button>
                        ) : trf.status === 'In Transit' || trf.status === 'Discrepancy' ? (
                          <Button
                            size="xs"
                            className="rounded-[4px] gap-1 text-[11px]"
                            onClick={() =>
                              handleAdvanceTransfer(
                                trf.id,
                                trf.toBranchId,
                                trf.items.length,
                                totalQty,
                                'Completed',
                              )
                            }
                          >
                            <CheckCircle2 className="size-3" /> Complete
                          </Button>
                        ) : null}
                        <Button
                          size="xs"
                          variant="ghost"
                          nativeButton={false}
                          render={
                            <Link
                              to="/manifests/$manifestId"
                              params={{ manifestId: trf.manifestId }}
                            />
                          }
                        >
                          Manifest
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </section>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Create Transfer Sheet</SheetTitle>
            <SheetDescription>
              Schedule a single or multi-SKU inter-branch inventory movement and auto-generate a
              manifest.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCreate} className="flex flex-col gap-4 px-4 py-2">
            {/* Corridor Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
              <div className="space-y-1.5">
                <Label className="text-xs">Origin Branch</Label>
                <Select value={fromBranch} onValueChange={(v) => v && setFromBranch(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {state.branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.id} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="h-9 w-9 rounded-[4px] shrink-0"
                aria-label="Swap origin and destination branches"
                onClick={handleSwapBranches}
              >
                <ArrowLeftRight className="size-3.5" />
              </Button>
              <div className="space-y-1.5">
                <Label className="text-xs">Destination Branch</Label>
                <Select value={toBranch} onValueChange={(v) => v && setToBranch(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {state.branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.id} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {fromBranch === toBranch ? (
              <div className="rounded-[4px] border border-status-error bg-status-error-bg px-3 py-2 text-xs text-status-error-fg flex items-center gap-2">
                <AlertTriangle className="size-3.5 shrink-0" />
                <span>Origin and destination branches must be different.</span>
              </div>
            ) : null}

            {/* Multi-SKU Line Items */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Label className="text-xs font-semibold">Transfer Line Items</Label>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] bg-muted text-muted-foreground tabular-nums">
                    {lines.length} {lines.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-[4px] gap-1 text-xs"
                  onClick={handleAddLine}
                >
                  <PackagePlus className="size-3.5" />
                  <span>Add Item</span>
                </Button>
              </div>

              <div className="space-y-2.5">
                {lines.map((line, index) => {
                  const selectedItem = physicalItems.find((i) => i.id === line.itemId);
                  const availStock = selectedItem?.stockByBranch[fromBranch] ?? 0;
                  const parsedQty = Number.parseInt(line.requestedQty, 10) || 0;
                  const exceedsOriginStock = parsedQty > availStock;

                  return (
                    <div
                      key={line.key}
                      data-testid={`transfer-line-${index}`}
                      className="rounded-[6px] border border-border bg-surface-subtle/60 p-3 space-y-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center justify-between">
                            <Label className="text-[11px] text-muted-foreground">
                              SKU #{index + 1}
                            </Label>
                            <span
                              className={`font-mono text-[11px] tabular-nums ${
                                exceedsOriginStock
                                  ? 'text-status-warning-fg font-semibold'
                                  : 'text-muted-foreground'
                              }`}
                            >
                              Avail at {fromBranch}: {availStock.toLocaleString()}{' '}
                              {selectedItem?.unit ?? 'units'}
                            </span>
                          </div>
                          <Select
                            value={line.itemId}
                            onValueChange={(v) => {
                              if (!v) return;
                              setLines((prev) =>
                                prev.map((l) => (l.key === line.key ? { ...l, itemId: v } : l)),
                              );
                            }}
                          >
                            <SelectTrigger
                              aria-label={`Select SKU for line ${index + 1}`}
                              className="h-8 rounded-[4px] text-xs w-full bg-card"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {physicalItems.map((item) => {
                                const branchQty = item.stockByBranch[fromBranch] ?? 0;
                                return (
                                  <SelectItem key={item.id} value={item.id}>
                                    {item.id} — {item.name} ({branchQty} avail)
                                  </SelectItem>
                                );
                              })}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="w-24 space-y-1">
                          <Label
                            htmlFor={`trf-qty-${line.key}`}
                            className="text-[11px] text-muted-foreground"
                          >
                            Quantity
                          </Label>
                          <Input
                            id={`trf-qty-${line.key}`}
                            type="number"
                            min={1}
                            value={line.requestedQty}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, requestedQty: e.target.value } : l,
                                ),
                              )
                            }
                            className="h-8 rounded-[4px] font-mono text-xs text-right bg-card tabular-nums"
                          />
                        </div>

                        <div className="pt-5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            aria-label={`Remove item line ${index + 1}`}
                            disabled={lines.length <= 1}
                            onClick={() =>
                              setLines((prev) => prev.filter((l) => l.key !== line.key))
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label
                            htmlFor={`trf-bin-${line.key}`}
                            className="text-[11px] text-muted-foreground"
                          >
                            Origin Bin
                          </Label>
                          <Input
                            id={`trf-bin-${line.key}`}
                            value={line.binLocation}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, binLocation: e.target.value } : l,
                                ),
                              )
                            }
                            placeholder="ZONE-A1"
                            className="h-7 rounded-[4px] font-mono text-[11px] bg-card"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label
                            htmlFor={`trf-lot-${line.key}`}
                            className="text-[11px] text-muted-foreground"
                          >
                            Lot / Batch
                          </Label>
                          <Input
                            id={`trf-lot-${line.key}`}
                            value={line.lotNumber}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, lotNumber: e.target.value } : l,
                                ),
                              )
                            }
                            placeholder="LOT-2026-STD"
                            className="h-7 rounded-[4px] font-mono text-[11px] bg-card"
                          />
                        </div>
                      </div>

                      {exceedsOriginStock ? (
                        <p className="text-[11px] text-status-warning-fg flex items-center gap-1.5">
                          <AlertTriangle className="size-3 shrink-0" />
                          <span>
                            Requested {parsedQty} exceeds {fromBranch} stock ({availStock}).
                          </span>
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Manifest Scheduling & Carrier */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Priority</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => v && setPriority(v as 'Standard' | 'Urgent')}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Standard">Standard</SelectItem>
                    <SelectItem value="Urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Scheduled Date</Label>
                <DatePicker
                  value={scheduledDate}
                  onChange={setScheduledDate}
                  ariaLabel="Scheduled Date"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Carrier</Label>
                <Input
                  value={carrier}
                  onChange={(e) => setCarrier(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Dispatch Notes</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional packing instructions"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <Checkbox
                id="dispatch-immediately"
                checked={dispatchImmediately}
                onCheckedChange={(v) => setDispatchImmediately(Boolean(v))}
              />
              <Label htmlFor="dispatch-immediately" className="text-xs font-normal cursor-pointer">
                Dispatch immediately (In Transit) & deduct origin branch stock
              </Label>
            </div>

            {/* Live Manifest Summary Strip */}
            <div className="rounded-[6px] border border-border bg-surface-subtle px-3.5 py-2.5 grid grid-cols-4 gap-2 text-center">
              <div>
                <div className="text-[10px] uppercase text-muted-foreground">SKUs</div>
                <div className="font-mono text-xs font-semibold tabular-nums">
                  {lineDiagnostics.uniqueSkuCount}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-muted-foreground">Total Units</div>
                <div className="font-mono text-xs font-semibold tabular-nums">
                  {lineDiagnostics.totalUnits.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-muted-foreground">Est. Cartons</div>
                <div className="font-mono text-xs font-semibold tabular-nums">
                  {lineDiagnostics.estimatedCartons}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-muted-foreground">Est. Weight</div>
                <div className="font-mono text-xs font-semibold tabular-nums">
                  {lineDiagnostics.estimatedWeightKg} kg
                </div>
              </div>
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={fromBranch === toBranch}>
                {dispatchImmediately ? 'Create & Dispatch' : 'Create Transfer'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
