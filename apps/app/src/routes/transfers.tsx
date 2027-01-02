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
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { downloadCsv } from '@/lib/erp-logic';
import {
  type ApiTransferPriority,
  type ApiTransferRecord,
  type ApiTransferVarianceReason,
  cancelStockTransfer,
  createStockTransfer,
  dispatchStockTransfer,
  downloadTransferPackingListFile,
  fetchTransfersHubData,
  formatTransferPriorityLabel,
  formatTransferStatusLabel,
  getApiErrorMessage,
  type InventoryBalanceSnapshot,
  receiveStockTransfer,
} from '@/lib/inventory-api';
import { useWorkspace } from '@/lib/store';
import type { Branch, CatalogItem } from '@/types/erp';

export const Route = createFileRoute('/transfers')({
  component: StockTransfersPage,
});

type TransferTabKey = 'All' | 'Draft' | 'In Transit' | 'Discrepancy' | 'Received' | 'Cancelled';

interface DraftTransferLine {
  key: string;
  itemId: string;
  quantity: string;
}

interface ReceiveLineForm {
  itemId: string;
  sku: string;
  name: string;
  remainingInTransit: number;
  receivedGoodQty: string;
  damagedQty: string;
  varianceReason: ApiTransferVarianceReason;
  varianceNotes: string;
}

function getTabForTransfer(status: ApiTransferRecord['status']): TransferTabKey {
  switch (status) {
    case 'DRAFT':
      return 'Draft';
    case 'IN_TRANSIT':
    case 'PARTIALLY_DISPATCHED':
      return 'In Transit';
    case 'PARTIALLY_RECEIVED':
    case 'RECEIVED_WITH_VARIANCE':
      return 'Discrepancy';
    case 'RECEIVED':
      return 'Received';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return 'All';
  }
}

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

export function StockTransfersPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();

  const [transfers, setTransfers] = React.useState<ApiTransferRecord[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [items, setItems] = React.useState<CatalogItem[]>([]);
  const [balances, setBalances] = React.useState<InventoryBalanceSnapshot[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = React.useState<string | null>(null);

  const [branchFilter, setBranchFilter] = React.useState<string>('ALL');
  const [statusFilter, setStatusFilter] = React.useState<TransferTabKey>('All');
  const [query, setQuery] = React.useState('');

  // Create Transfer Sheet state
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [fromBranch, setFromBranch] = React.useState('');
  const [toBranch, setToBranch] = React.useState('');
  const [lines, setLines] = React.useState<DraftTransferLine[]>([]);
  const [priority, setPriority] = React.useState<ApiTransferPriority>('NORMAL');
  const [carrierName, setCarrierName] = React.useState('');
  const [packingNotes, setPackingNotes] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [reserveStock, setReserveStock] = React.useState(true);
  const [dispatchImmediately, setDispatchImmediately] = React.useState(false);
  const [createSubmitting, setCreateSubmitting] = React.useState(false);

  // Receive Transfer Sheet state
  const [receiveTarget, setReceiveTarget] = React.useState<ApiTransferRecord | null>(null);
  const [receiveLines, setReceiveLines] = React.useState<ReceiveLineForm[]>([]);
  const [receiveNotes, setReceiveNotes] = React.useState('');
  const [closeWithVariance, setCloseWithVariance] = React.useState(false);
  const [receiveSubmitting, setReceiveSubmitting] = React.useState(false);

  const loadTransfers = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchTransfersHubData(session);
      setTransfers(data.transfers);
      setBranches(data.branches);
      setItems(data.items);
      setBalances(data.balances);
      setBranchFilter((prev) => {
        if (prev !== 'ALL' && data.branches.some((b) => b.id === prev)) {
          return prev;
        }
        if (
          state.activeBranchId !== 'ALL' &&
          data.branches.some((b) => b.id === state.activeBranchId)
        ) {
          return state.activeBranchId;
        }
        return 'ALL';
      });
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load stock transfers from Scace API.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, state.activeBranchId]);

  React.useEffect(() => {
    void loadTransfers();
  }, [loadTransfers]);

  const balanceMap = React.useMemo(() => {
    const map = new Map<string, InventoryBalanceSnapshot>();
    for (const b of balances) {
      map.set(`${b.itemId}:${b.locationId}`, b);
    }
    return map;
  }, [balances]);

  const getAvailableAtBranch = React.useCallback(
    (itemId: string, locationId: string) => {
      const snap = balanceMap.get(`${itemId}:${locationId}`);
      if (snap) return snap.availableQty;
      const item = items.find((i) => i.id === itemId);
      return item?.stockByBranch[locationId] ?? 0;
    },
    [balanceMap, items],
  );

  const createLine = React.useCallback(
    (itemId: string, idx: number, qty = '10'): DraftTransferLine => ({
      key: `trf-line-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      itemId,
      quantity: qty,
    }),
    [],
  );

  const openCreateSheet = () => {
    const defaultFrom = branchFilter !== 'ALL' ? branchFilter : (branches[0]?.id ?? '');
    const defaultTo =
      branches.find((b) => b.id !== defaultFrom)?.id ?? branches[1]?.id ?? defaultFrom;
    setFromBranch(defaultFrom);
    setToBranch(defaultTo);
    setLines(items[0] ? [createLine(items[0].id, 0, '10')] : []);
    setPriority('NORMAL');
    setCarrierName('');
    setPackingNotes('');
    setNotes('');
    setReserveStock(true);
    setDispatchImmediately(false);
    setSheetOpen(true);
  };

  const openReceiveSheet = (trf: ApiTransferRecord) => {
    setReceiveTarget(trf);
    setReceiveNotes('');
    setCloseWithVariance(false);
    setReceiveLines(
      trf.lines.map((l) => {
        const remaining = Math.max(0, l.dispatchedQty - l.receivedQty - l.damagedOrLostQty);
        return {
          itemId: l.itemId,
          sku: l.item.sku,
          name: l.item.name,
          remainingInTransit: remaining,
          receivedGoodQty: String(remaining),
          damagedQty: '0',
          varianceReason: 'NONE',
          varianceNotes: '',
        };
      }),
    );
  };

  const scopedTransfers = React.useMemo(
    () =>
      transfers.filter(
        (t) =>
          branchFilter === 'ALL' ||
          t.fromLocationId === branchFilter ||
          t.toLocationId === branchFilter,
      ),
    [transfers, branchFilter],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedTransfers.filter((t) => {
      if (statusFilter !== 'All' && getTabForTransfer(t.status) !== statusFilter) return false;
      if (!q) return true;
      const itemsText = t.lines.map((l) => `${l.itemId} ${l.item.sku} ${l.item.name}`).join(' ');
      return `${t.id} ${t.transferNumber} ${t.fromLocation.code} ${t.fromLocation.name} ${t.toLocation.code} ${t.toLocation.name} ${t.carrierName ?? ''} ${t.trackingNumber ?? ''} ${itemsText}`
        .toLowerCase()
        .includes(q);
    });
  }, [scopedTransfers, statusFilter, query]);

  const inTransitTransfers = scopedTransfers.filter(
    (t) => t.status === 'IN_TRANSIT' || t.status === 'PARTIALLY_DISPATCHED',
  );
  const inTransitCount = inTransitTransfers.length;
  const inTransitUnits = inTransitTransfers.reduce(
    (sum, t) =>
      sum +
      t.lines.reduce(
        (s, l) => s + Math.max(0, l.dispatchedQty - l.receivedQty - l.damagedOrLostQty),
        0,
      ),
    0,
  );
  const discrepancyCount = scopedTransfers.filter(
    (t) => t.status === 'RECEIVED_WITH_VARIANCE' || t.status === 'PARTIALLY_RECEIVED',
  ).length;
  const completedCount = scopedTransfers.filter((t) => t.status === 'RECEIVED').length;

  const handleAddLine = () => {
    if (items.length === 0) return;
    const unused =
      items.find((i) => !lines.some((l) => l.itemId === i.id)) ??
      items[lines.length % items.length];
    if (!unused) return;
    setLines((prev) => [...prev, createLine(unused.id, prev.length, '10')]);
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
      const parsed = Number.parseInt(line.quantity, 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        hasInvalidQty = true;
      } else {
        totalUnits += parsed;
        qtyByItem[line.itemId] = (qtyByItem[line.itemId] ?? 0) + parsed;
      }
    }

    const overStockItemIds = Object.entries(qtyByItem)
      .filter(([id, requested]) => {
        if (!fromBranch) return false;
        const avail = getAvailableAtBranch(id, fromBranch);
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
  }, [lines, fromBranch, getAvailableAtBranch]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createSubmitting) return;
    if (!fromBranch || !toBranch || fromBranch === toBranch) {
      toast.error('Origin and destination branches must be different.');
      return;
    }
    if (lines.length === 0 || lineDiagnostics.hasInvalidQty) {
      toast.error('Enter a quantity of at least 1 unit for every item line.');
      return;
    }

    const mergedLines = new Map<string, number>();
    for (const line of lines) {
      const qty = Number.parseInt(line.quantity, 10) || 1;
      mergedLines.set(line.itemId, (mergedLines.get(line.itemId) ?? 0) + qty);
    }
    const payloadLines = Array.from(mergedLines.entries()).map(([itemId, quantity]) => ({
      itemId,
      quantity,
    }));

    if (payloadLines.length === 0) {
      toast.error('Add at least one valid catalog item to transfer.');
      return;
    }

    setCreateSubmitting(true);
    try {
      const created = await createStockTransfer(session, {
        fromLocationId: fromBranch,
        toLocationId: toBranch,
        priority,
        notes: notes.trim() || undefined,
        packingNotes: packingNotes.trim() || undefined,
        reserveStock,
        lines: payloadLines,
        dispatchImmediately,
        dispatchMeta: dispatchImmediately
          ? {
              carrierName: carrierName.trim() || undefined,
              packageCount: lineDiagnostics.estimatedCartons,
              totalWeightKg: lineDiagnostics.estimatedWeightKg,
              packingNotes: packingNotes.trim() || undefined,
            }
          : undefined,
      });

      const totalUnits = payloadLines.reduce((sum, l) => sum + l.quantity, 0);
      if (dispatchImmediately) {
        toast.success(`Created & dispatched ${created.transferNumber}`, {
          description: `${payloadLines.length} SKU${payloadLines.length > 1 ? 's' : ''} (${totalUnits.toLocaleString()} units) en route ${created.fromLocation.code} → ${created.toLocation.code}.`,
        });
      } else {
        toast.success(`Created transfer ${created.transferNumber}`, {
          description: `${payloadLines.length} SKU${payloadLines.length > 1 ? 's' : ''} · ${totalUnits.toLocaleString()} units · ${created.fromLocation.code} → ${created.toLocation.code}`,
        });
      }
      setSheetOpen(false);
      await loadTransfers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to create stock transfer.'));
    } finally {
      setCreateSubmitting(false);
    }
  };

  const handleDispatch = async (trf: ApiTransferRecord) => {
    setActionBusyId(trf.id);
    try {
      const updated = await dispatchStockTransfer(session, trf.id, {
        carrierName: trf.carrierName ?? undefined,
      });
      const totalQty = trf.lines.reduce((s, l) => s + l.approvedQty, 0);
      toast.success(`Dispatched transfer ${updated.transferNumber}`, {
        description: `${trf.lines.length} SKU${trf.lines.length > 1 ? 's' : ''} (${totalQty.toLocaleString()} units) now In Transit to ${updated.toLocation.code}.`,
      });
      await loadTransfers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to dispatch ${trf.transferNumber}.`));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget || receiveSubmitting) return;
    setReceiveSubmitting(true);
    try {
      const payloadLines = receiveLines
        .filter((l) => l.remainingInTransit > 0)
        .map((l) => {
          const good = Math.max(0, Number.parseInt(l.receivedGoodQty, 10) || 0);
          const damaged = Math.max(0, Number.parseInt(l.damagedQty, 10) || 0);
          return {
            itemId: l.itemId,
            receivedGoodQty: good,
            damagedQty: damaged,
            ...(damaged > 0 || l.varianceReason !== 'NONE'
              ? { varianceReason: l.varianceReason }
              : {}),
            ...(l.varianceNotes.trim() ? { varianceNotes: l.varianceNotes.trim() } : {}),
          };
        });

      const updated = await receiveStockTransfer(session, receiveTarget.id, {
        lines: payloadLines.length > 0 ? payloadLines : undefined,
        closeWithVariance,
        notes: receiveNotes.trim() || undefined,
      });

      toast.success(`Received transfer ${updated.transferNumber}`, {
        description: `Status updated to ${formatTransferStatusLabel(updated.status)} at ${updated.toLocation.code}.`,
      });
      setReceiveTarget(null);
      await loadTransfers();
    } catch (err) {
      toast.error(
        getApiErrorMessage(err, `Failed to receive transfer ${receiveTarget.transferNumber}.`),
      );
    } finally {
      setReceiveSubmitting(false);
    }
  };

  const handleCancelTransfer = async (trf: ApiTransferRecord) => {
    setActionBusyId(trf.id);
    try {
      const cancelled = await cancelStockTransfer(
        session,
        trf.id,
        'Cancelled in ERP transfers hub',
      );
      toast.info(`Cancelled transfer ${cancelled.transferNumber}`);
      await loadTransfers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to cancel ${trf.transferNumber}.`));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDownloadPackingList = async (trf: ApiTransferRecord, format: 'pdf' | 'csv') => {
    try {
      const filename = await downloadTransferPackingListFile(
        session,
        trf.id,
        format,
        trf.transferNumber,
      );
      toast.success(`Downloaded packing list (${filename})`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to download packing list.'));
    }
  };

  const fromBranchObj = branches.find((b) => b.id === fromBranch);
  const toBranchObj = branches.find((b) => b.id === toBranch);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Stock Transfers</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Inter-branch inventory movements, carrier manifests, and dock reconciliation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadTransfers()}
            disabled={loading}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={filtered.length === 0}
            onClick={() => {
              downloadCsv(
                'scace-stock-transfers.csv',
                [
                  'Transfer Number',
                  'Transfer ID',
                  'From',
                  'To',
                  'Priority',
                  'Carrier',
                  'SKUs',
                  'Units',
                  'Status',
                ],
                filtered.map((t) => [
                  t.transferNumber,
                  t.id,
                  `${t.fromLocation.code} (${t.fromLocation.name})`,
                  `${t.toLocation.code} (${t.toLocation.name})`,
                  formatTransferPriorityLabel(t.priority),
                  t.carrierName ?? 'Unassigned',
                  t.lines.length,
                  t.lines.reduce((s, l) => s + l.approvedQty, 0),
                  formatTransferStatusLabel(t.status),
                ]),
              );
              toast.success(`Exported ${filtered.length} stock transfers to CSV`);
            }}
          >
            <Download className="size-3.5" />
            <span>Export CSV</span>
          </Button>
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={branches.length < 2 || items.length === 0}
            onClick={openCreateSheet}
          >
            <Plus className="size-3.5" />
            <span>New Transfer</span>
          </Button>
        </div>
      </div>

      {loadError ? (
        <div className="bg-status-error-bg border border-status-error/30 text-status-error-fg rounded-[6px] p-4 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button
            variant="outline"
            size="xs"
            className="rounded-[4px] bg-card text-foreground"
            onClick={() => void loadTransfers()}
          >
            Retry
          </Button>
        </div>
      ) : null}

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
          <span className="text-xs text-muted-foreground">Partial / Variance</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-error-fg">
            {discrepancyCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Requires dock reconciliation</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Received Transfers</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {completedCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Signed & reconciled</span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as TransferTabKey)}
          className="w-full gap-0"
        >
          <TabsList variant="line" aria-label="Transfer stage filter" className="px-4 bg-card">
            {(['All', 'Draft', 'In Transit', 'Discrepancy', 'Received', 'Cancelled'] as const).map(
              (tab) => {
                const count =
                  tab === 'All'
                    ? scopedTransfers.length
                    : scopedTransfers.filter((t) => getTabForTransfer(t.status) === tab).length;
                return (
                  <TabsTrigger key={tab} value={tab}>
                    <span>{tab}</span>
                    <TabBadge>{count}</TabBadge>
                  </TabsTrigger>
                );
              },
            )}
          </TabsList>
        </Tabs>

        <div className="p-3.5 border-b border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search transfer #, SKU, branch, carrier..."
                className="pl-8 h-8 text-xs rounded-[4px] bg-card"
              />
            </div>

            <Select value={branchFilter} onValueChange={(v) => v && setBranchFilter(v)}>
              <SelectTrigger
                aria-label="Branch scope"
                className="h-8 w-52 rounded-[4px] text-xs bg-card"
              >
                <Building2 className="size-3.5 text-muted-foreground mr-1.5 shrink-0" />
                <SelectValue placeholder="All Branches">
                  {branchFilter === 'ALL'
                    ? `All Branches (${branches.length})`
                    : (branches.find((b) => b.id === branchFilter)?.name ?? 'All Branches')}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Branches ({branches.length})</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.code ? `${b.code} — ${b.name}` : b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
              <TableHead className="text-[11px] uppercase">Created</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && transfers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-12 text-center text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Loading live stock transfers from Scace API...
                  </span>
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                  No stock transfers match the active filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((trf) => {
                const totalQty = trf.lines.reduce((s, l) => s + l.approvedQty, 0);
                const skuPreview = trf.lines
                  .slice(0, 2)
                  .map((l) => l.item.sku)
                  .join(', ');
                const extraSkus = trf.lines.length > 2 ? ` +${trf.lines.length - 2}` : '';
                const canDispatch = trf.status === 'DRAFT' || trf.status === 'PARTIALLY_DISPATCHED';
                const canReceive =
                  trf.status === 'IN_TRANSIT' ||
                  trf.status === 'PARTIALLY_DISPATCHED' ||
                  trf.status === 'PARTIALLY_RECEIVED';
                const canCancel = trf.status === 'DRAFT';
                const busy = actionBusyId === trf.id;

                return (
                  <TableRow key={trf.id}>
                    <TableCell className="font-mono text-xs">
                      <Link
                        to="/manifests/$manifestId"
                        params={{ manifestId: trf.id }}
                        className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <FileText className="size-3" />
                        {trf.transferNumber}
                      </Link>
                      <div className="text-[11px] text-muted-foreground truncate max-w-[140px]">
                        {trf.id}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <Link
                          to="/branches/$branchId"
                          params={{ branchId: trf.fromLocationId }}
                          className="hover:text-primary hover:underline"
                        >
                          {trf.fromLocation.code}
                        </Link>
                        <ArrowRight className="size-3 text-muted-foreground" />
                        <Link
                          to="/branches/$branchId"
                          params={{ branchId: trf.toLocationId }}
                          className="hover:text-primary hover:underline"
                        >
                          {trf.toLocation.code}
                        </Link>
                      </span>
                      <div className="text-[11px] text-muted-foreground font-sans truncate max-w-[200px]">
                        {trf.fromLocation.name} → {trf.toLocation.name}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={formatTransferPriorityLabel(trf.priority)} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <div>{trf.carrierName ?? 'Pending Carrier'}</div>
                      {trf.trackingNumber ? (
                        <div className="font-mono text-[10px]">{trf.trackingNumber}</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      <div className="font-semibold">{totalQty.toLocaleString()} units</div>
                      <div className="text-[11px] text-muted-foreground">
                        {trf.lines.length} SKU{trf.lines.length !== 1 ? 's' : ''} · {skuPreview}
                        {extraSkus}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                      {formatDateShort(trf.createdAt)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={formatTransferStatusLabel(trf.status)} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {canDispatch ? (
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={busy}
                            className="rounded-[4px] gap-1 text-[11px]"
                            onClick={() => void handleDispatch(trf)}
                          >
                            <Truck className="size-3" /> Dispatch
                          </Button>
                        ) : null}
                        {canReceive ? (
                          <Button
                            size="xs"
                            disabled={busy}
                            className="rounded-[4px] gap-1 text-[11px]"
                            onClick={() => openReceiveSheet(trf)}
                          >
                            <CheckCircle2 className="size-3" /> Receive
                          </Button>
                        ) : null}
                        {canCancel ? (
                          <Button
                            size="xs"
                            variant="ghost"
                            disabled={busy}
                            aria-label={`Cancel ${trf.transferNumber}`}
                            className="rounded-[4px] text-muted-foreground hover:text-status-error-fg"
                            onClick={() => void handleCancelTransfer(trf)}
                          >
                            <XCircle className="size-3.5" />
                          </Button>
                        ) : null}
                        <Button
                          size="xs"
                          variant="ghost"
                          aria-label={`Download packing list PDF for ${trf.transferNumber}`}
                          className="rounded-[4px]"
                          onClick={() => void handleDownloadPackingList(trf, 'pdf')}
                        >
                          <Download className="size-3" />
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          nativeButton={false}
                          render={
                            <Link to="/manifests/$manifestId" params={{ manifestId: trf.id }} />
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

      {/* Create Transfer Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Create Transfer Sheet</SheetTitle>
            <SheetDescription>
              Schedule a single or multi-SKU inter-branch inventory movement and generate a live
              packing manifest.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCreate} className="flex flex-col gap-4 px-4 py-2">
            {/* Corridor Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
              <div className="space-y-1.5">
                <Label className="text-xs">Origin Branch</Label>
                <Select value={fromBranch} onValueChange={(v) => v && setFromBranch(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue placeholder="Select origin">
                      {branches.find((b) => b.id === fromBranch)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code ? `${b.code} — ${b.name}` : b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 rounded-[4px]"
                onClick={handleSwapBranches}
                aria-label="Swap origin and destination branches"
              >
                <ArrowLeftRight className="size-3.5" />
              </Button>
              <div className="space-y-1.5">
                <Label className="text-xs">Destination Branch</Label>
                <Select value={toBranch} onValueChange={(v) => v && setToBranch(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue placeholder="Select destination">
                      {branches.find((b) => b.id === toBranch)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code ? `${b.code} — ${b.name}` : b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {fromBranch && toBranch && fromBranch === toBranch && (
              <div className="px-3 py-2 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs">
                Origin and destination branches cannot be the same. Pick a different hub or store.
              </div>
            )}

            {/* Multi-item SKU Transfer Lines */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs">Transfer Items</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Add one or more tracked catalog SKUs to this transfer
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-[4px] gap-1 text-xs"
                  onClick={handleAddLine}
                  disabled={items.length === 0}
                >
                  <PackagePlus className="size-3.5" />
                  <span>Add Item</span>
                </Button>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {lines.map((line, index) => {
                  const selected = items.find((i) => i.id === line.itemId);
                  const availQty = fromBranch ? getAvailableAtBranch(line.itemId, fromBranch) : 0;
                  const parsedQty = Number.parseInt(line.quantity, 10) || 0;
                  const exceedsStock = parsedQty > availQty;

                  return (
                    <div
                      key={line.key}
                      className="p-2.5 rounded-[5px] border border-border bg-surface-subtle/50 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_92px_auto] gap-2 items-start">
                        <div className="space-y-1">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground block">
                            Item #{index + 1}
                          </span>
                          <Select
                            value={line.itemId}
                            onValueChange={(nextId) => {
                              if (!nextId) return;
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, itemId: nextId } : l,
                                ),
                              );
                            }}
                          >
                            <SelectTrigger className="h-8 rounded-[4px] text-xs w-full bg-card">
                              <SelectValue placeholder="Select catalog SKU">
                                {(() => {
                                  const selected = items.find((item) => item.id === line.itemId);
                                  return selected
                                    ? `${selected.sku} · ${selected.name}`
                                    : undefined;
                                })()}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {items.map((item) => (
                                <SelectItem key={item.id} value={item.id}>
                                  {item.sku} · {item.name} (
                                  {fromBranch ? getAvailableAtBranch(item.id, fromBranch) : 0}{' '}
                                  avail)
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor={`trf-qty-${line.key}`}
                            className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground block"
                          >
                            Quantity
                          </Label>
                          <Input
                            id={`trf-qty-${line.key}`}
                            type="number"
                            min={1}
                            value={line.quantity}
                            onChange={(e) => {
                              const val = e.target.value;
                              setLines((prev) =>
                                prev.map((l) => (l.key === line.key ? { ...l, quantity: val } : l)),
                              );
                            }}
                            className="h-8 rounded-[4px] font-mono text-xs bg-card"
                          />
                        </div>

                        <div className="pt-5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="h-8 w-8 text-muted-foreground hover:text-status-error-fg"
                            disabled={lines.length <= 1}
                            onClick={() =>
                              setLines((prev) => prev.filter((l) => l.key !== line.key))
                            }
                            aria-label={`Remove item line ${index + 1}`}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-muted-foreground font-mono">
                          {selected
                            ? `Available at ${fromBranchObj?.code ?? 'origin'}: ${availQty} ${selected.unit}`
                            : 'Select a SKU'}
                        </span>
                        {exceedsStock && (
                          <span className="text-status-warning-fg font-medium">
                            Exceeds available origin stock ({availQty})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {lineDiagnostics.overStockItemIds.length > 0 && (
                <div className="px-3 py-2 rounded-[4px] bg-status-warning-bg border border-status-warning/30 text-status-warning-fg text-[11px] flex items-center gap-2">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  <span>
                    {lineDiagnostics.overStockItemIds.length} SKU
                    {lineDiagnostics.overStockItemIds.length > 1 ? 's exceed' : ' exceeds'}{' '}
                    available stock at {fromBranchObj?.code ?? 'origin'}. Consider unchecking
                    Reserve Stock or lowering quantities.
                  </span>
                </div>
              )}

              {/* Live Transfer Totals Summary */}
              <div className="grid grid-cols-3 gap-2 p-2.5 rounded-[4px] bg-surface-subtle border border-border text-xs">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                    Line Items
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {lines.length} {lines.length === 1 ? 'item' : 'items'}
                    {lineDiagnostics.uniqueSkuCount !== lines.length
                      ? ` (${lineDiagnostics.uniqueSkuCount} SKUs)`
                      : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                    Total Units
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {lineDiagnostics.totalUnits.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                    Est. Load
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    ~{lineDiagnostics.estimatedCartons} ctns · {lineDiagnostics.estimatedWeightKg}{' '}
                    kg
                  </span>
                </div>
              </div>
            </div>

            {/* Logistics & Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Priority</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => v && setPriority(v as ApiTransferPriority)}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>
                      {
                        (
                          {
                            LOW: 'Low',
                            NORMAL: 'Standard',
                            HIGH: 'High',
                            URGENT: 'Urgent',
                          } as Record<string, string>
                        )[priority]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOW">Low</SelectItem>
                    <SelectItem value="NORMAL">Standard</SelectItem>
                    <SelectItem value="HIGH">High</SelectItem>
                    <SelectItem value="URGENT">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Carrier / Fleet Unit (for dispatch)</Label>
                <Input
                  value={carrierName}
                  onChange={(e) => setCarrierName(e.target.value)}
                  placeholder="e.g. Scace Fleet Van #02"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Packing & Operational Notes</Label>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason for rebalance, dock staging instructions, or seal notes..."
                className="text-xs rounded-[4px]"
              />
            </div>

            <div className="space-y-2 rounded-[4px] border border-border bg-surface-subtle/50 p-3">
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="trf-reserve-stock"
                  checked={reserveStock}
                  onCheckedChange={(checked) => setReserveStock(Boolean(checked))}
                />
                <label htmlFor="trf-reserve-stock" className="space-y-0.5 text-xs cursor-pointer">
                  <span className="font-medium text-foreground block">
                    Reserve origin stock on creation
                  </span>
                  <span className="text-[11px] text-muted-foreground block">
                    Locks inventory at {fromBranchObj?.code ?? 'origin'} until dispatched.
                  </span>
                </label>
              </div>

              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="trf-dispatch-immediately"
                  checked={dispatchImmediately}
                  onCheckedChange={(checked) => setDispatchImmediately(Boolean(checked))}
                />
                <label
                  htmlFor="trf-dispatch-immediately"
                  className="space-y-0.5 text-xs cursor-pointer"
                >
                  <span className="font-medium text-foreground block">
                    Dispatch immediately upon creation
                  </span>
                  <span className="text-[11px] text-muted-foreground block">
                    Allocates lots and moves status directly to In Transit toward{' '}
                    {toBranchObj?.code ?? 'destination'}.
                  </span>
                </label>
              </div>
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={createSubmitting}
                onClick={() => setSheetOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  createSubmitting ||
                  !fromBranch ||
                  !toBranch ||
                  fromBranch === toBranch ||
                  lines.length === 0 ||
                  lineDiagnostics.hasInvalidQty
                }
              >
                {createSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" />
                    Creating...
                  </>
                ) : dispatchImmediately ? (
                  'Create & Dispatch'
                ) : (
                  'Create Transfer'
                )}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Receive Transfer Sheet */}
      <Sheet open={Boolean(receiveTarget)} onOpenChange={(open) => !open && setReceiveTarget(null)}>
        <SheetContent className="sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Receive Transfer Stock</SheetTitle>
            <SheetDescription>
              {receiveTarget
                ? `${receiveTarget.transferNumber} · ${receiveTarget.fromLocation.code} → ${receiveTarget.toLocation.code}`
                : 'Confirm arrival quantities and record any transit variance'}
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleReceiveSubmit} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {receiveLines.map((line) => (
                <div
                  key={line.itemId}
                  className="p-3 rounded-[5px] border border-border bg-surface-subtle/50 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{line.name}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {line.sku} · {line.remainingInTransit} in transit
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Good Qty</Label>
                      <Input
                        type="number"
                        min={0}
                        max={line.remainingInTransit}
                        value={line.receivedGoodQty}
                        onChange={(e) =>
                          setReceiveLines((prev) =>
                            prev.map((r) =>
                              r.itemId === line.itemId
                                ? { ...r, receivedGoodQty: e.target.value }
                                : r,
                            ),
                          )
                        }
                        className="h-8 rounded-[4px] font-mono text-xs bg-card"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Damaged / Lost</Label>
                      <Input
                        type="number"
                        min={0}
                        max={line.remainingInTransit}
                        value={line.damagedQty}
                        onChange={(e) =>
                          setReceiveLines((prev) =>
                            prev.map((r) =>
                              r.itemId === line.itemId ? { ...r, damagedQty: e.target.value } : r,
                            ),
                          )
                        }
                        className="h-8 rounded-[4px] font-mono text-xs bg-card"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Variance Reason</Label>
                      <Select
                        value={line.varianceReason}
                        onValueChange={(v) =>
                          v &&
                          setReceiveLines((prev) =>
                            prev.map((r) =>
                              r.itemId === line.itemId
                                ? { ...r, varianceReason: v as ApiTransferVarianceReason }
                                : r,
                            ),
                          )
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
                              )[line.varianceReason]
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
              ))}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Receiving Notes</Label>
              <Textarea
                rows={2}
                value={receiveNotes}
                onChange={(e) => setReceiveNotes(e.target.value)}
                placeholder="Dock check-in notes or variance explanation..."
                className="text-xs rounded-[4px]"
              />
            </div>

            <div className="flex items-start gap-2.5 rounded-[4px] border border-border bg-surface-subtle/50 p-3">
              <Checkbox
                id="trf-close-variance"
                checked={closeWithVariance}
                onCheckedChange={(c) => setCloseWithVariance(Boolean(c))}
              />
              <label htmlFor="trf-close-variance" className="text-xs space-y-0.5 cursor-pointer">
                <span className="font-medium block">Close transfer with variance</span>
                <span className="text-[11px] text-muted-foreground block">
                  Marks transfer closed immediately if received units are less than dispatched.
                </span>
              </label>
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={receiveSubmitting}
                onClick={() => setReceiveTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={receiveSubmitting}>
                {receiveSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" />
                    Recording...
                  </>
                ) : (
                  'Confirm Receipt'
                )}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
