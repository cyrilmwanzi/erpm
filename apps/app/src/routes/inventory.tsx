import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Download,
  Loader2,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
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
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/lib/auth-context';
import { downloadCsv, formatCurrency, getItemStock, getStockHealth } from '@/lib/erp-logic';
import {
  adjustInventoryStock,
  fetchInventoryOverviewData,
  getApiErrorMessage,
  type InventoryBalanceSnapshot,
} from '@/lib/inventory-api';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import type { Branch, CatalogItem } from '@/types/erp';

export const Route = createFileRoute('/inventory')({
  component: InventoryOverviewPage,
});

export function InventoryOverviewPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();

  const canAdjustInventory = hasErpPermission(session, { inventory: ['adjust'] });

  const [items, setItems] = React.useState<CatalogItem[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [balances, setBalances] = React.useState<InventoryBalanceSnapshot[]>([]);
  const [currency, setCurrency] = React.useState<string>(state.settings.currency || 'USD');
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [branchFilter, setBranchFilter] = React.useState<string>('ALL');
  const [query, setQuery] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState('All');
  const [healthFilter, setHealthFilter] = React.useState<
    'All' | 'In Stock' | 'Low Stock' | 'Out of Stock'
  >('All');

  const [adjustItemId, setAdjustItemId] = React.useState<string | null>(null);
  const [adjustBranchId, setAdjustBranchId] = React.useState('');
  const [adjustDelta, setAdjustDelta] = React.useState('10');
  const [adjustReason, setAdjustReason] = React.useState('Cycle count reconciliation');
  const [adjustError, setAdjustError] = React.useState<string | null>(null);
  const [adjustSubmitting, setAdjustSubmitting] = React.useState(false);

  const loadInventory = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchInventoryOverviewData(session);
      setItems(data.items);
      setBranches(data.branches);
      setBalances(data.balances);
      setCurrency(data.currency || 'USD');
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
      setLoadError(getApiErrorMessage(err, 'Failed to load inventory balances from Scace API.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, state.activeBranchId]);

  React.useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const reservedByItemBranch = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const bal of balances) {
      if (branchFilter === 'ALL') {
        map.set(bal.itemId, (map.get(bal.itemId) ?? 0) + bal.reservedQty);
      } else if (bal.locationId === branchFilter) {
        map.set(bal.itemId, bal.reservedQty);
      }
    }
    return map;
  }, [balances, branchFilter]);

  const allPhysical = React.useMemo(
    () =>
      items
        .filter((item) => item.type !== 'service')
        .map((item) => {
          const qty = getItemStock(item, branchFilter);
          const reservedQty = reservedByItemBranch.get(item.id) ?? 0;
          const threshold =
            branchFilter === 'ALL' && branches.length > 1
              ? item.reorderPoint * Math.min(2, branches.length)
              : item.reorderPoint;
          const health = getStockHealth(qty, threshold);
          return { item, qty, reservedQty, threshold, health };
        }),
    [items, branchFilter, branches.length, reservedByItemBranch],
  );

  const valuation = React.useMemo(() => {
    let totalUnits = 0;
    let totalCostValue = 0;
    let totalRetailValue = 0;
    let lowStockCount = 0;
    let stockoutCount = 0;

    for (const row of allPhysical) {
      totalUnits += row.qty;
      totalCostValue += row.qty * row.item.costBasis;
      totalRetailValue += row.qty * row.item.unitPrice;
      if (row.health === 'Out of Stock') stockoutCount += 1;
      else if (row.health === 'Low Stock') lowStockCount += 1;
    }

    const weightedMarginPct =
      totalRetailValue > 0
        ? Math.round(((totalRetailValue - totalCostValue) / totalRetailValue) * 1000) / 10
        : 0;

    return {
      totalUnits,
      totalCostValue,
      totalRetailValue,
      weightedMarginPct,
      lowStockCount,
      stockoutCount,
    };
  }, [allPhysical]);

  const categories = React.useMemo(
    () => ['All', ...Array.from(new Set(allPhysical.map((p) => p.item.category)))],
    [allPhysical],
  );

  const physicalItems = React.useMemo(
    () =>
      allPhysical.filter(({ item, health }) => {
        if (healthFilter !== 'All' && health !== healthFilter) return false;
        if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return `${item.id} ${item.sku} ${item.name} ${item.category}`.toLowerCase().includes(q);
      }),
    [allPhysical, healthFilter, categoryFilter, query],
  );

  const selectedItem = items.find((i) => i.id === adjustItemId);
  const activeBranchObj = branches.find((b) => b.id === branchFilter);
  const frozen = Boolean(state.settings.stockMovementsFrozen);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAdjustInventory) {
      setAdjustError('Insufficient permissions to adjust stock.');
      return;
    }
    if (!adjustItemId || frozen || adjustSubmitting) return;
    const delta = Number.parseInt(adjustDelta, 10);
    if (Number.isNaN(delta) || delta === 0) {
      setAdjustError('Enter a non-zero integer quantity delta.');
      return;
    }
    if (!adjustBranchId) {
      setAdjustError('Select a target branch location.');
      return;
    }
    setAdjustSubmitting(true);
    setAdjustError(null);
    try {
      const res = await adjustInventoryStock(session, {
        itemId: adjustItemId,
        locationId: adjustBranchId,
        quantityDelta: delta,
        reason: adjustReason || 'Manual adjustment',
      });
      const branchLabel = branches.find((b) => b.id === adjustBranchId)?.name ?? adjustBranchId;
      toast.success(`Adjusted stock for ${selectedItem?.sku ?? adjustItemId}`, {
        description: `${branchLabel}: ${delta > 0 ? `+${delta}` : delta} units (${res.balance.onHandQty} on hand)`,
      });
      setAdjustItemId(null);
      await loadInventory();
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to commit stock adjustment.');
      setAdjustError(msg);
      toast.error(msg);
    } finally {
      setAdjustSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Inventory & Stock Overview
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live stock on hand, safety thresholds, and valuation across{' '}
            {activeBranchObj
              ? `${activeBranchObj.code ?? activeBranchObj.id} · ${activeBranchObj.name}`
              : `all ${branches.length} active branches`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadInventory()}
            disabled={loading}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/reception" />}
          >
            <PackageCheck className="size-3.5" />
            <span>Receive Goods</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/transfers" />}
          >
            <ArrowLeftRight className="size-3.5" />
            <span>Transfers</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={physicalItems.length === 0}
            onClick={() =>
              downloadCsv(
                'scace-inventory.csv',
                [
                  'ID',
                  'SKU',
                  'Name',
                  'Category',
                  'On Hand',
                  'Reserved',
                  'Reorder Point',
                  'Health',
                  'Cost Value',
                ],
                physicalItems.map(({ item, qty, reservedQty, threshold, health }) => [
                  item.id,
                  item.sku,
                  item.name,
                  item.category,
                  qty,
                  reservedQty,
                  threshold,
                  health,
                  qty * item.costBasis,
                ]),
              )
            }
          >
            <Download className="size-3.5" />
            <span>Export CSV</span>
          </Button>
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/items/new" />}
          >
            <Plus className="size-3.5" />
            <span>Add SKU</span>
          </Button>
        </div>
      </div>

      {frozen ? (
        <div className="px-4 py-2.5 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs font-medium flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            Stock movements are currently frozen in workspace settings. Adjustments and dock
            putaways are disabled.
          </span>
          <Link to="/settings" className="underline font-semibold shrink-0">
            Manage in Settings
          </Link>
        </div>
      ) : null}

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
            onClick={() => void loadInventory()}
          >
            Retry
          </Button>
        </div>
      ) : null}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">Total Stocked Units</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {valuation.totalUnits.toLocaleString()}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Across {allPhysical.length} tracked SKUs
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">Inventory Cost Valuation</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {formatCurrency(valuation.totalCostValue, currency)}
          </span>
          <span className="text-[11px] text-status-success-fg">
            {valuation.weightedMarginPct}% weighted retail margin
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">Low Stock Alerts</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-warning-fg">
            {valuation.lowStockCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Below safety buffer</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">Stockout SKUs</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-error-fg">
            {valuation.stockoutCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Requires transfer or PO</span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs
          value={healthFilter}
          onValueChange={(v) =>
            setHealthFilter(v as 'All' | 'In Stock' | 'Low Stock' | 'Out of Stock')
          }
          className="w-full gap-0"
        >
          <TabsList variant="line" aria-label="Stock status filter" className="px-4 bg-card">
            {(['All', 'In Stock', 'Low Stock', 'Out of Stock'] as const).map((tab) => {
              const count =
                tab === 'All'
                  ? allPhysical.length
                  : allPhysical.filter((p) => p.health === tab).length;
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
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter SKU, name, or category..."
                className="pl-8 h-8 text-xs rounded-[4px] bg-card"
              />
            </div>

            <Select value={branchFilter} onValueChange={(v) => v && setBranchFilter(v)}>
              <SelectTrigger
                aria-label="Branch scope"
                className="h-8 w-52 rounded-[4px] text-xs bg-card"
              >
                <Building2 className="size-3.5 text-muted-foreground mr-1.5 shrink-0" />
                <SelectValue placeholder="All Branches" />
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

            <Select value={categoryFilter} onValueChange={(v) => v && setCategoryFilter(v)}>
              <SelectTrigger
                aria-label="Category filter"
                className="h-8 w-44 rounded-[4px] text-xs bg-card"
              >
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c === 'All' ? 'All Categories' : c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {physicalItems.length} SKUs shown
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase tracking-wider">SKU / ID</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Item</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Category</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                On Hand
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                Reorder Pt
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                Unit Cost
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                Cost Value
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Status</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                Action
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-12 text-center text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Loading live inventory balances from Scace API...
                  </span>
                </TableCell>
              </TableRow>
            ) : physicalItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-xs text-muted-foreground">
                  No matching inventory records for the current filter.
                </TableCell>
              </TableRow>
            ) : (
              physicalItems.map(({ item, qty, reservedQty, threshold, health }) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs">
                    <Link
                      to="/items/$itemId"
                      params={{ itemId: item.id }}
                      className="text-primary hover:underline font-medium"
                    >
                      {item.sku}
                    </Link>
                    <div className="text-[11px] text-muted-foreground truncate max-w-[140px]">
                      {item.id}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Link
                      to="/items/$itemId"
                      params={{ itemId: item.id }}
                      className="text-xs font-medium text-foreground hover:text-primary flex items-center gap-1.5"
                    >
                      <Package className="size-3.5 text-muted-foreground shrink-0" />
                      <span>{item.name}</span>
                    </Link>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{item.category}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    <div className="font-semibold">
                      {qty.toLocaleString()} {item.unit}
                    </div>
                    {reservedQty > 0 ? (
                      <div className="text-[10px] text-muted-foreground">
                        {reservedQty.toLocaleString()} reserved
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                    {threshold}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                    {formatCurrency(item.costBasis, item.currency || currency)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                    {formatCurrency(qty * item.costBasis, item.currency || currency)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge label={health} />
                  </TableCell>
                  <TableCell className="text-right">
                    {canAdjustInventory && (
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={frozen || branches.length === 0}
                        className="rounded-[4px] gap-1 text-[11px]"
                        onClick={() => {
                          setAdjustItemId(item.id);
                          setAdjustBranchId(
                            branchFilter !== 'ALL' ? branchFilter : (branches[0]?.id ?? ''),
                          );
                          setAdjustDelta('10');
                          setAdjustError(null);
                        }}
                      >
                        <SlidersHorizontal className="size-3" />
                        <span>Adjust</span>
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>

      <Sheet open={Boolean(adjustItemId)} onOpenChange={(open) => !open && setAdjustItemId(null)}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Adjust Branch Stock</SheetTitle>
            <SheetDescription>
              {selectedItem ? `${selectedItem.sku} · ${selectedItem.name}` : 'Update stock balance'}
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAdjustSubmit} className="flex flex-col gap-4 px-4 py-2">
            {adjustError ? (
              <div className="px-3 py-2 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs">
                {adjustError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label className="text-xs">Target Branch</Label>
              <Select value={adjustBranchId} onValueChange={(v) => v && setAdjustBranchId(v)}>
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue placeholder="Select branch location" />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.code ? `${b.code} — ${b.name}` : b.name} (
                      {selectedItem?.stockByBranch[b.id] ?? 0} on hand)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">
                Quantity Delta (positive to add, negative to deduct)
              </Label>
              <Input
                type="number"
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                className="h-9 rounded-[4px] font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Audit Reason</Label>
              <Input
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
                required
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={adjustSubmitting}
                onClick={() => setAdjustItemId(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={adjustSubmitting}>
                {adjustSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" />
                    Saving...
                  </>
                ) : (
                  'Commit Adjustment'
                )}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
