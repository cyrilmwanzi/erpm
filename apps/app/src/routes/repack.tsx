import { Button } from '@scace/ui/button';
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
  ArrowRight,
  Boxes,
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { fetchCatalogListData } from '@/lib/catalog-api';
import { formatCurrency } from '@/lib/erp-logic';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import {
  createRepackOrder,
  formatDecimalQty,
  getApiErrorMessage,
  getItemUnits,
  type ItemUnitsDetail,
  listRepackOrders,
  listUnits,
  type RepackOrderRecord,
  type RepackOrderStatus,
  type UnitRecord,
} from '@/lib/units-api';
import { cn } from '@/lib/utils';
import type { Branch, CatalogItem } from '@/types/erp';

export const Route = createFileRoute('/repack')({
  component: RepackOrdersPage,
});

const NO_SELECTION = '__none__';

interface DraftRepackLine {
  key: string;
  targetItemId: string;
  targetUnitId: string;
  targetPackId: string;
  actualQty: string;
  targetLotNumber: string;
}

function makeLineKey(): string {
  return `rl_${Math.random().toString(36).slice(2, 9)}`;
}

function statusToLabel(status: RepackOrderStatus): string {
  if (status === 'POSTED') return 'Confirmed';
  if (status === 'CANCELLED') return 'Cancelled';
  return 'Draft';
}

function RepackOrdersPage() {
  const { session } = useAuth();
  const { state } = useWorkspace();
  const currency = state.settings.currency || 'USD';

  const canRead = hasErpPermission(session, { item: ['read'] });
  const canUpdate = hasErpPermission(session, { item: ['update'] });

  const [orders, setOrders] = React.useState<RepackOrderRecord[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [items, setItems] = React.useState<CatalogItem[]>([]);
  const [units, setUnits] = React.useState<UnitRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [search, setSearch] = React.useState('');
  const [locationFilter, setLocationFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | RepackOrderStatus>('ALL');
  const [expandedId, setExpandedId] = React.useState<string | null>(null);

  // Create repack sheet state
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [locationId, setLocationId] = React.useState('');
  const [sourceItemId, setSourceItemId] = React.useState('');
  const [sourceUnitId, setSourceUnitId] = React.useState(NO_SELECTION);
  const [sourcePackId, setSourcePackId] = React.useState(NO_SELECTION);
  const [sourceQty, setSourceQty] = React.useState('1');
  const [lossBaseQty, setLossBaseQty] = React.useState('0');
  const [lossReasonCode, setLossReasonCode] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [lines, setLines] = React.useState<DraftRepackLine[]>([]);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [itemUnitsCache, setItemUnitsCache] = React.useState<Record<string, ItemUnitsDetail>>({});

  const physicalItems = React.useMemo(() => items.filter((i) => i.type !== 'service'), [items]);

  const loadData = React.useCallback(async () => {
    if (!session || !canRead) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [orderList, catalogData, unitList] = await Promise.all([
        listRepackOrders(session),
        fetchCatalogListData(session),
        listUnits(session),
      ]);
      setOrders(orderList);
      setBranches(catalogData.branches);
      setItems(catalogData.items);
      setUnits(unitList);
      setLocationId((prev) => prev || catalogData.branches[0]?.id || '');
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load repack orders.'));
    } finally {
      setLoading(false);
    }
  }, [session, canRead]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const ensureItemUnits = React.useCallback(
    async (itemId: string) => {
      if (!session || !itemId || itemUnitsCache[itemId]) return;
      try {
        const detail = await getItemUnits(session, itemId);
        setItemUnitsCache((prev) => ({ ...prev, [itemId]: detail }));
      } catch {
        // Fallback silently; user can still submit with base unit
      }
    },
    [session, itemUnitsCache],
  );

  const openNewRepack = () => {
    const defaultLoc =
      locationFilter !== 'ALL' ? locationFilter : branches[0]?.id || locationId || '';
    const defaultItem = physicalItems[0]?.id || '';
    setLocationId(defaultLoc);
    setSourceItemId(defaultItem);
    setSourceUnitId(NO_SELECTION);
    setSourcePackId(NO_SELECTION);
    setSourceQty('1');
    setLossBaseQty('0');
    setLossReasonCode('');
    setNotes('');
    setLines([
      {
        key: makeLineKey(),
        targetItemId: defaultItem,
        targetUnitId: NO_SELECTION,
        targetPackId: NO_SELECTION,
        actualQty: '1',
        targetLotNumber: '',
      },
    ]);
    setFormError(null);
    setSheetOpen(true);
    if (defaultItem) void ensureItemUnits(defaultItem);
  };

  const handleSourceItemChange = (nextId: string) => {
    setSourceItemId(nextId);
    setSourceUnitId(NO_SELECTION);
    setSourcePackId(NO_SELECTION);
    void ensureItemUnits(nextId);
  };

  const updateLine = (key: string, patch: Partial<DraftRepackLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    if (patch.targetItemId) {
      void ensureItemUnits(patch.targetItemId);
    }
  };

  const addLine = () => {
    const fallbackItem = sourceItemId || physicalItems[0]?.id || '';
    setLines((prev) => [
      ...prev,
      {
        key: makeLineKey(),
        targetItemId: fallbackItem,
        targetUnitId: NO_SELECTION,
        targetPackId: NO_SELECTION,
        actualQty: '1',
        targetLotNumber: '',
      },
    ]);
    if (fallbackItem) void ensureItemUnits(fallbackItem);
  };

  const removeLine = (key: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || submitting) return;
    setFormError(null);

    if (!locationId) {
      setFormError('Select a branch/location.');
      return;
    }
    if (!sourceItemId) {
      setFormError('Select a source SKU to break down or repack.');
      return;
    }
    const parsedSourceQty = Number(sourceQty);
    if (!sourceQty.trim() || !Number.isFinite(parsedSourceQty) || parsedSourceQty <= 0) {
      setFormError('Source quantity must be greater than 0.');
      return;
    }
    const validLines = lines.filter((l) => l.targetItemId);
    if (validLines.length === 0) {
      setFormError('Add at least one target output line.');
      return;
    }
    for (const line of validLines) {
      const q = Number(line.actualQty);
      if (!line.actualQty.trim() || !Number.isFinite(q) || q <= 0) {
        setFormError('Each output line must have a positive quantity.');
        return;
      }
    }

    const parsedLoss = Number(lossBaseQty || '0');
    if (!Number.isFinite(parsedLoss) || parsedLoss < 0) {
      setFormError('Loss quantity must be 0 or greater.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createRepackOrder(session, {
        locationId,
        sourceItemId,
        sourcePackId: sourcePackId !== NO_SELECTION ? sourcePackId : null,
        sourceUnitId: sourceUnitId !== NO_SELECTION ? sourceUnitId : null,
        sourceQty: sourceQty.trim(),
        ...(parsedLoss > 0 ? { lossBaseQty: lossBaseQty.trim() } : {}),
        lossReasonCode: lossReasonCode.trim() || null,
        notes: notes.trim() || null,
        lines: validLines.map((l) => ({
          targetItemId: l.targetItemId,
          targetPackId: l.targetPackId !== NO_SELECTION ? l.targetPackId : null,
          targetUnitId: l.targetUnitId !== NO_SELECTION ? l.targetUnitId : null,
          targetLotNumber: l.targetLotNumber.trim() || null,
          actualQty: l.actualQty.trim(),
        })),
      });
      toast.success(`Posted repack order ${created.repackNumber}.`);
      setSheetOpen(false);
      await loadData();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Failed to post repack order.'));
    } finally {
      setSubmitting(false);
    }
  };

  const filteredOrders = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (locationFilter !== 'ALL' && order.locationId !== locationFilter) return false;
      if (statusFilter !== 'ALL' && order.status !== statusFilter) return false;
      if (
        q &&
        !order.repackNumber.toLowerCase().includes(q) &&
        !order.sourceItem.sku.toLowerCase().includes(q) &&
        !order.sourceItem.name.toLowerCase().includes(q) &&
        !order.location.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, search, locationFilter, statusFilter]);

  const totalLossCostCents = React.useMemo(
    () => filteredOrders.reduce((sum, o) => sum + (o.lossCostCents || 0), 0),
    [filteredOrders],
  );

  const sourceDetail = itemUnitsCache[sourceItemId];

  if (!canRead) {
    return (
      <AccessDeniedState
        title="Repack Orders Restricted"
        description="Your role does not have permission to view repack and break-bulk inventory orders."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-2xl font-bold tracking-tight">Repack & Break-Bulk</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Convert bulk packs into retail units, split weight/volume lots, and track conversion
            loss.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px] gap-1.5 text-xs"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          {canUpdate ? (
            <Button size="sm" className="h-8 rounded-[4px] gap-1.5 text-xs" onClick={openNewRepack}>
              <Plus className="size-3.5" />
              <span>New Repack Order</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Compact Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <article className="bg-card border border-border rounded-[6px] p-3.5">
          <span className="text-[11px] text-muted-foreground">Total Repack Orders</span>
          <p className="font-headline text-xl font-bold tabular-nums mt-0.5">
            {filteredOrders.length}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-3.5">
          <span className="text-[11px] text-muted-foreground">Posted</span>
          <p className="font-headline text-xl font-bold tabular-nums mt-0.5">
            {filteredOrders.filter((o) => o.status === 'POSTED').length}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-3.5">
          <span className="text-[11px] text-muted-foreground">Output Lines</span>
          <p className="font-headline text-xl font-bold tabular-nums mt-0.5">
            {filteredOrders.reduce((s, o) => s + o.lines.length, 0)}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-3.5">
          <span className="text-[11px] text-muted-foreground">Conversion Loss Value</span>
          <p className="font-headline text-xl font-bold tabular-nums mt-0.5">
            {formatCurrency(totalLossCostCents / 100, currency)}
          </p>
        </article>
      </section>

      {loadError ? (
        <div
          role="alert"
          className="px-4 py-3 rounded-[6px] bg-status-error-bg border border-destructive/30 text-status-error-fg text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button variant="outline" size="xs" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* Filter Bar */}
      <div className="bg-card border border-border rounded-[6px] px-4 py-2.5 flex flex-wrap items-center gap-2.5">
        <div className="relative w-60">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search repack #, SKU, branch..."
            className="h-8 pl-8 rounded-[4px] text-xs"
          />
        </div>
        <Select value={locationFilter} onValueChange={(v) => v && setLocationFilter(v)}>
          <SelectTrigger className="h-8 w-44 rounded-[4px] text-xs">
            <SelectValue placeholder="All Branches">
              {locationFilter === 'ALL'
                ? 'All Branches'
                : (branches.find((b) => b.id === locationFilter)?.name ?? 'All Branches')}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Branches</SelectItem>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.code} — {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={statusFilter}
          onValueChange={(v) => v && setStatusFilter(v as 'ALL' | RepackOrderStatus)}
        >
          <SelectTrigger className="h-8 w-36 rounded-[4px] text-xs">
            <SelectValue placeholder="All Status">
              {
                (
                  {
                    ALL: 'All Status',
                    POSTED: 'Posted',
                    DRAFT: 'Draft',
                    CANCELLED: 'Cancelled',
                  } as Record<string, string>
                )[statusFilter]
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Status</SelectItem>
            <SelectItem value="POSTED">Posted</SelectItem>
            <SelectItem value="DRAFT">Draft</SelectItem>
            <SelectItem value="CANCELLED">Cancelled</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 text-xs ml-auto gap-1"
          render={<Link to="/units" />}
        >
          <Boxes className="size-3.5" />
          <span>Manage Units</span>
        </Button>
      </div>

      {/* Dense Operational Table */}
      <div className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="w-8" />
              <TableHead className="text-[11px] uppercase w-32">Repack #</TableHead>
              <TableHead className="text-[11px] uppercase w-36">Location</TableHead>
              <TableHead className="text-[11px] uppercase">Source Consumed</TableHead>
              <TableHead className="text-[11px] uppercase">Outputs</TableHead>
              <TableHead className="text-[11px] uppercase text-right w-24">Loss</TableHead>
              <TableHead className="text-[11px] uppercase text-right w-28">Source Cost</TableHead>
              <TableHead className="text-[11px] uppercase w-24">Status</TableHead>
              <TableHead className="text-[11px] uppercase text-right w-28">Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-xs text-muted-foreground">
                  Loading repack orders...
                </TableCell>
              </TableRow>
            ) : filteredOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-xs text-muted-foreground">
                  No repack or break-bulk orders recorded yet.
                </TableCell>
              </TableRow>
            ) : (
              filteredOrders.map((order) => {
                const isExpanded = expandedId === order.id;
                const sourceUnitLabel =
                  order.sourcePack?.name ??
                  order.sourceUnit?.symbol ??
                  order.sourceItem.unitOfMeasure;
                const hasLoss = Number(order.lossBaseQtyDecimal) > 0;
                return (
                  <React.Fragment key={order.id}>
                    <TableRow
                      className="cursor-pointer hover:bg-surface-subtle/60"
                      onClick={() => setExpandedId(isExpanded ? null : order.id)}
                    >
                      <TableCell className="text-muted-foreground">
                        {isExpanded ? (
                          <ChevronDown className="size-3.5" />
                        ) : (
                          <ChevronRight className="size-3.5" />
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold">
                        {order.repackNumber}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-mono text-[11px] text-muted-foreground mr-1">
                          {order.location.code}
                        </span>
                        {order.location.name}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{order.sourceItem.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {formatDecimalQty(order.sourceQtyDecimal)} {sourceUnitLabel} (
                          {formatDecimalQty(order.sourceBaseQtyDecimal)}{' '}
                          {order.sourceItem.unitOfMeasure} base)
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {order.lines.length} line{order.lines.length === 1 ? '' : 's'}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-right tabular-nums">
                        {hasLoss
                          ? `${formatDecimalQty(order.lossBaseQtyDecimal)} ${order.sourceItem.unitOfMeasure}`
                          : '—'}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-right tabular-nums">
                        {formatCurrency(order.sourceTotalCostCents / 100, currency)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={statusToLabel(order.status)} />
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-muted-foreground text-right">
                        {new Date(order.postedAt ?? order.createdAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                    {isExpanded ? (
                      <TableRow className="bg-surface-subtle/40">
                        <TableCell colSpan={9} className="p-4">
                          <div className="space-y-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 font-semibold">
                                <span>{order.sourceItem.sku}</span>
                                <ArrowRight className="size-3.5 text-muted-foreground" />
                                <span>Output Lines</span>
                              </div>
                              {order.lossReasonCode ? (
                                <span className="text-muted-foreground">
                                  Loss Reason: {order.lossReasonCode}
                                </span>
                              ) : null}
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                              {order.lines.map((line) => (
                                <div
                                  key={line.id}
                                  className="rounded-[4px] border border-border bg-card p-2.5 flex items-center justify-between gap-2"
                                >
                                  <div>
                                    <div className="font-medium">{line.targetItem.name}</div>
                                    <div className="font-mono text-[11px] text-muted-foreground">
                                      {line.targetItem.sku}
                                      {line.targetLotNumber ? ` · Lot ${line.targetLotNumber}` : ''}
                                    </div>
                                  </div>
                                  <div className="text-right font-mono">
                                    <div className="font-semibold">
                                      {formatDecimalQty(line.actualQtyDecimal)}{' '}
                                      {line.targetPack?.name ??
                                        line.targetUnit?.symbol ??
                                        line.targetItem.unitOfMeasure}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">
                                      {formatCurrency(line.allocatedCostCents / 100, currency)}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                            {order.notes ? (
                              <p className="text-muted-foreground pt-1">Notes: {order.notes}</p>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </React.Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create & Post Repack Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">New Repack / Break-Bulk Order</SheetTitle>
            <SheetDescription>
              Deduct bulk stock from a branch and post converted output units or packs immediately.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-4 py-2">
            {formError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {formError}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Branch / Location</Label>
                <Select value={locationId} onValueChange={(v) => v && setLocationId(v)}>
                  <SelectTrigger className="h-8 rounded-[4px] text-xs">
                    <SelectValue placeholder="Select branch">
                      {branches.find((b) => b.id === locationId)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="repack-source-qty" className="text-xs">
                  Source Quantity
                </Label>
                <Input
                  id="repack-source-qty"
                  type="number"
                  step="any"
                  min="0"
                  value={sourceQty}
                  onChange={(e) => setSourceQty(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Source Item (Bulk)</Label>
              <Select value={sourceItemId} onValueChange={(v) => v && handleSourceItemChange(v)}>
                <SelectTrigger className="h-8 rounded-[4px] text-xs">
                  <SelectValue placeholder="Select source SKU">
                    {(() => {
                      const it = physicalItems.find((item) => item.id === sourceItemId);
                      return it ? `${it.sku} — ${it.name} (${it.unit})` : undefined;
                    })()}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {physicalItems.map((it) => (
                    <SelectItem key={it.id} value={it.id}>
                      {it.sku} — {it.name} ({it.unit})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Source Unit (Optional)</Label>
                <Select value={sourceUnitId} onValueChange={(v) => v && setSourceUnitId(v)}>
                  <SelectTrigger className="h-8 rounded-[4px] text-xs">
                    <SelectValue placeholder="Base unit">
                      {sourceUnitId === NO_SELECTION
                        ? 'Item base unit'
                        : (() => {
                            const u = units.find((unit) => unit.id === sourceUnitId);
                            return u ? `${u.code} (${u.symbol})` : undefined;
                          })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_SELECTION}>Item base unit</SelectItem>
                    {units.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.code} ({u.symbol})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Source Pack (Optional)</Label>
                <Select value={sourcePackId} onValueChange={(v) => v && setSourcePackId(v)}>
                  <SelectTrigger className="h-8 rounded-[4px] text-xs">
                    <SelectValue placeholder="No pack">
                      {sourcePackId === NO_SELECTION
                        ? 'None / loose'
                        : (() => {
                            const p = (sourceDetail?.packs ?? []).find(
                              (pack) => pack.id === sourcePackId,
                            );
                            return p
                              ? `${p.name} (×${formatDecimalQty(p.conversionFactorDecimal)})`
                              : undefined;
                          })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_SELECTION}>None / loose</SelectItem>
                    {(sourceDetail?.packs ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} (×{formatDecimalQty(p.conversionFactorDecimal)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Output Lines */}
            <div className="space-y-2 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Output Lines</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="gap-1"
                  onClick={addLine}
                >
                  <Plus className="size-3" />
                  <span>Add Output</span>
                </Button>
              </div>
              <div className="space-y-2.5">
                {lines.map((line) => {
                  const targetDetail = itemUnitsCache[line.targetItemId];
                  return (
                    <div
                      key={line.key}
                      className="rounded-[4px] border border-border bg-surface-subtle p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <Select
                            value={line.targetItemId}
                            onValueChange={(v) => v && updateLine(line.key, { targetItemId: v })}
                          >
                            <SelectTrigger className="h-8 rounded-[4px] text-xs bg-card">
                              <SelectValue placeholder="Target SKU">
                                {(() => {
                                  const it = physicalItems.find(
                                    (item) => item.id === line.targetItemId,
                                  );
                                  return it ? `${it.sku} — ${it.name}` : undefined;
                                })()}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {physicalItems.map((it) => (
                                <SelectItem key={it.id} value={it.id}>
                                  {it.sku} — {it.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <Input
                          type="number"
                          step="any"
                          min="0"
                          value={line.actualQty}
                          onChange={(e) => updateLine(line.key, { actualQty: e.target.value })}
                          placeholder="Qty"
                          className="h-8 w-24 rounded-[4px] font-mono text-xs bg-card"
                        />
                        {lines.length > 1 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Remove output line"
                            onClick={() => removeLine(line.key)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <Select
                          value={line.targetUnitId}
                          onValueChange={(v) => v && updateLine(line.key, { targetUnitId: v })}
                        >
                          <SelectTrigger className="h-7 rounded-[4px] text-[11px] bg-card">
                            <SelectValue placeholder="Unit">
                              {line.targetUnitId === NO_SELECTION
                                ? 'Base unit'
                                : (() => {
                                    const u = units.find((unit) => unit.id === line.targetUnitId);
                                    return u ? `${u.code} (${u.symbol})` : undefined;
                                  })()}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NO_SELECTION}>Base unit</SelectItem>
                            {units.map((u) => (
                              <SelectItem key={u.id} value={u.id}>
                                {u.code} ({u.symbol})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select
                          value={line.targetPackId}
                          onValueChange={(v) => v && updateLine(line.key, { targetPackId: v })}
                        >
                          <SelectTrigger className="h-7 rounded-[4px] text-[11px] bg-card">
                            <SelectValue placeholder="Pack">
                              {line.targetPackId === NO_SELECTION
                                ? 'No pack'
                                : (() => {
                                    const p = (targetDetail?.packs ?? []).find(
                                      (pack) => pack.id === line.targetPackId,
                                    );
                                    return p
                                      ? `${p.name} (×${formatDecimalQty(p.conversionFactorDecimal)})`
                                      : undefined;
                                  })()}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NO_SELECTION}>No pack</SelectItem>
                            {(targetDetail?.packs ?? []).map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name} (×{formatDecimalQty(p.conversionFactorDecimal)})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          value={line.targetLotNumber}
                          onChange={(e) =>
                            updateLine(line.key, { targetLotNumber: e.target.value })
                          }
                          placeholder="Lot # (optional)"
                          className="h-7 rounded-[4px] font-mono text-[11px] bg-card"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
              <div className="space-y-1">
                <Label htmlFor="repack-loss-qty" className="text-xs">
                  Shrinkage / Loss (Base Qty)
                </Label>
                <Input
                  id="repack-loss-qty"
                  type="number"
                  step="any"
                  min="0"
                  value={lossBaseQty}
                  onChange={(e) => setLossBaseQty(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="repack-loss-reason" className="text-xs">
                  Loss Reason Code
                </Label>
                <Input
                  id="repack-loss-reason"
                  value={lossReasonCode}
                  onChange={(e) => setLossReasonCode(e.target.value)}
                  placeholder="SPILLAGE, TRIM..."
                  className="h-8 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="repack-notes" className="text-xs">
                Notes
              </Label>
              <Textarea
                id="repack-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional warehouse repack instructions"
                className="rounded-[4px] text-xs"
              />
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => setSheetOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting} className="gap-1.5">
                {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Post Repack Order</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
