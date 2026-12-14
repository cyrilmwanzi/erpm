import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeftRight,
  Download,
  Package,
  PackageCheck,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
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
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  calculateValuationSummary,
  downloadCsv,
  formatCurrency,
  getItemStock,
  getStockHealth,
} from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';

export const Route = createFileRoute('/inventory')({
  component: InventoryOverviewPage,
});

function InventoryOverviewPage() {
  const { state, dispatch } = useWorkspace();
  const [query, setQuery] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState('All');
  const [healthFilter, setHealthFilter] = React.useState<
    'All' | 'In Stock' | 'Low Stock' | 'Out of Stock'
  >('All');
  const [adjustItemId, setAdjustItemId] = React.useState<string | null>(null);
  const [adjustBranchId, setAdjustBranchId] = React.useState('BR-EWR-01');
  const [adjustDelta, setAdjustDelta] = React.useState('10');
  const [adjustReason, setAdjustReason] = React.useState('Cycle count reconciliation');

  const valuation = React.useMemo(
    () => calculateValuationSummary(state, state.activeBranchId),
    [state],
  );

  const allPhysical = React.useMemo(
    () =>
      state.items
        .filter((item) => item.type !== 'service')
        .map((item) => {
          const qty = getItemStock(item, state.activeBranchId);
          const threshold =
            state.activeBranchId === 'ALL' ? item.reorderPoint * 2 : item.reorderPoint;
          const health = getStockHealth(qty, threshold);
          return { item, qty, threshold, health };
        }),
    [state.items, state.activeBranchId],
  );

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

  const selectedItem = state.items.find((i) => i.id === adjustItemId);
  const frozen = Boolean(state.settings.stockMovementsFrozen);

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItemId || frozen) return;
    const delta = Number.parseInt(adjustDelta, 10);
    if (Number.isNaN(delta) || delta === 0) return;
    dispatch({
      type: 'ADJUST_STOCK',
      itemId: adjustItemId,
      branchId: adjustBranchId,
      delta,
      reason: adjustReason || 'Manual adjustment',
    });
    setAdjustItemId(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Inventory & Stock Overview
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time stock on hand, safety thresholds, and {state.settings.valuationMethod}{' '}
            valuation across{' '}
            {state.activeBranchId === 'ALL' ? 'all 8 branches' : state.activeBranchId}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            onClick={() =>
              downloadCsv(
                'scace-inventory.csv',
                ['ID', 'SKU', 'Name', 'Category', 'Qty', 'Reorder Point', 'Health', 'Cost Value'],
                physicalItems.map(({ item, qty, threshold, health }) => [
                  item.id,
                  item.sku,
                  item.name,
                  item.category,
                  qty,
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
            Stock movements are currently frozen for year-end physical inventory audit. Adjustments
            and dock putaways are disabled.
          </span>
          <Link to="/settings" className="underline font-semibold shrink-0">
            Manage in Settings
          </Link>
        </div>
      ) : null}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">Total Stocked Units</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {valuation.totalUnits.toLocaleString()}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Across {allPhysical.length} physical SKUs
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">
            {state.settings.valuationMethod} Cost Valuation
          </span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {formatCurrency(valuation.totalCostValue, state.settings.currency)}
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
            <div className="relative w-full sm:w-72">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter SKU, name, or category..."
                className="pl-8 h-8 text-xs rounded-[4px] bg-card"
              />
            </div>

            <Select value={categoryFilter} onValueChange={(v) => v && setCategoryFilter(v)}>
              <SelectTrigger className="h-8 w-44 rounded-[4px] text-xs bg-card">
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
            {physicalItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-xs text-muted-foreground">
                  No matching inventory records for the current filter.
                </TableCell>
              </TableRow>
            ) : (
              physicalItems.map(({ item, qty, threshold, health }) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs">
                    <Link
                      to="/items/$itemId"
                      params={{ itemId: item.id }}
                      className="text-primary hover:underline font-medium"
                    >
                      {item.id}
                    </Link>
                    <div className="text-[11px] text-muted-foreground">{item.sku}</div>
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
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                    {qty.toLocaleString()} {item.unit}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                    {threshold}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                    {formatCurrency(item.costBasis, state.settings.currency)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                    {formatCurrency(qty * item.costBasis, state.settings.currency)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge label={health} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={frozen}
                      className="rounded-[4px] gap-1 text-[11px]"
                      onClick={() => {
                        setAdjustItemId(item.id);
                        setAdjustBranchId(
                          state.activeBranchId === 'ALL' ? 'BR-EWR-01' : state.activeBranchId,
                        );
                        setAdjustDelta('10');
                      }}
                    >
                      <SlidersHorizontal className="size-3" />
                      <span>Adjust</span>
                    </Button>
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
              {selectedItem ? `${selectedItem.id} · ${selectedItem.name}` : 'Update stock balance'}
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAdjustSubmit} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Target Branch</Label>
              <Select value={adjustBranchId} onValueChange={(v) => v && setAdjustBranchId(v)}>
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {state.branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.id} — {b.name} ({selectedItem?.stockByBranch[b.id] ?? 0} on hand)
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
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setAdjustItemId(null)}>
                Cancel
              </Button>
              <Button type="submit">Commit Adjustment</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
