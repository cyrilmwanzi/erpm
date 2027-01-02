import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  Download,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth-context';
import {
  calculateItemMarginPct,
  downloadCsv,
  formatCurrency,
  formatCurrencyCodeLabel,
  getItemStock,
} from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import {
  fetchStockValuationData,
  getApiErrorMessage,
  type StockValuationData,
  saveOrgOperationalPrefs,
} from '@/lib/workspace-api';

export const Route = createFileRoute('/valuation')({
  component: StockValuationPage,
});

export function StockValuationPage() {
  const { state, dispatch } = useWorkspace();
  const { session, organization } = useAuth();

  const [data, setData] = React.useState<StockValuationData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [catFilter, setCatFilter] = React.useState('All');
  const [query, setQuery] = React.useState('');

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStockValuationData(session, state.activeBranchId, organization?.id);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load inventory valuation data.'));
    } finally {
      setLoading(false);
    }
  }, [session, state.activeBranchId, organization?.id]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const items = data?.items ?? [];
  const branches = data?.branches ?? [];
  const allPhysical = React.useMemo(() => items.filter((i) => i.type !== 'service'), [items]);

  const categories = React.useMemo(
    () => ['All', ...Array.from(new Set(allPhysical.map((i) => i.category)))],
    [allPhysical],
  );

  const physicalItems = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return allPhysical.filter((i) => {
      if (catFilter !== 'All' && i.category !== catFilter) return false;
      if (!q) return true;
      return `${i.id} ${i.sku} ${i.name} ${i.category}`.toLowerCase().includes(q);
    });
  }, [allPhysical, catFilter, query]);

  const currency = data?.currency ?? state.settings.currency;
  const valuationMethod = data?.prefs.valuationMethod ?? state.settings.valuationMethod;
  const frozen = Boolean(data?.prefs.stockMovementsFrozen ?? state.settings.stockMovementsFrozen);
  const lastSnapshot =
    data?.prefs.lastValuationSnapshotAt ?? state.settings.lastValuationSnapshotAt;

  const totalCostValue = data?.totalCostValue ?? 0;
  const totalRetailValue = data?.totalRetailValue ?? 0;
  const totalUnits = data?.totalUnits ?? 0;
  const weightedMarginPct = data?.weightedMarginPct ?? 0;
  const branchBreakdown = data?.branchSummary ?? [];
  const potentialProfit = totalRetailValue - totalCostValue;

  const activeBranchLabel = React.useMemo(() => {
    if (state.activeBranchId === 'ALL') {
      return `all ${branches.length} branches`;
    }
    const found = branches.find((b) => b.id === state.activeBranchId);
    return found ? `${found.code} (${found.name})` : state.activeBranchId;
  }, [state.activeBranchId, branches]);

  const handleMethodChange = (method: 'FIFO' | 'LIFO' | 'Weighted Average') => {
    if (organization?.id) {
      saveOrgOperationalPrefs(organization.id, { valuationMethod: method });
    }
    dispatch({ type: 'UPDATE_SETTINGS', settings: { valuationMethod: method } });
    setData((prev) =>
      prev ? { ...prev, prefs: { ...prev.prefs, valuationMethod: method } } : prev,
    );
    toast.success(`Valuation method set to ${method}`);
  };

  const handleRunSnapshot = () => {
    const now = new Date();
    const formatted = `${now.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    })} at ${now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })}`;
    if (organization?.id) {
      saveOrgOperationalPrefs(organization.id, { lastValuationSnapshotAt: formatted });
    }
    dispatch({ type: 'RUN_VALUATION_SNAPSHOT', timestamp: formatted });
    setData((prev) =>
      prev ? { ...prev, prefs: { ...prev.prefs, lastValuationSnapshotAt: formatted } } : prev,
    );
    toast.success('Valuation snapshot captured');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Stock Valuation</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {valuationMethod} inventory cost basis, retail valuation, and capital allocation across{' '}
            {activeBranchLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          <Select
            value={valuationMethod}
            onValueChange={(v) =>
              v && handleMethodChange(v as 'FIFO' | 'LIFO' | 'Weighted Average')
            }
          >
            <SelectTrigger className="h-8 w-44 rounded-[4px] text-xs bg-card">
              <SelectValue>
                {
                  (
                    {
                      FIFO: 'Method: FIFO',
                      LIFO: 'Method: LIFO',
                      'Weighted Average': 'Method: Weighted Avg',
                    } as Record<string, string>
                  )[valuationMethod]
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="FIFO">Method: FIFO</SelectItem>
              <SelectItem value="LIFO">Method: LIFO</SelectItem>
              <SelectItem value="Weighted Average">Method: Weighted Avg</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={physicalItems.length === 0}
            onClick={() =>
              downloadCsv(
                'scace-stock-valuation.csv',
                [
                  'ID',
                  'SKU',
                  'Name',
                  'Category',
                  'On Hand',
                  'Unit Cost',
                  'Cost Value',
                  'Retail Value',
                  'Potential Profit',
                  'Margin %',
                ],
                physicalItems.map((item) => {
                  const qty = getItemStock(item, state.activeBranchId);
                  const costVal = qty * item.costBasis;
                  const retailVal = qty * item.unitPrice;
                  return [
                    item.id,
                    item.sku,
                    item.name,
                    item.category,
                    qty,
                    item.costBasis,
                    costVal,
                    retailVal,
                    retailVal - costVal,
                    `${calculateItemMarginPct(item.costBasis, item.unitPrice)}%`,
                  ];
                }),
              )
            }
          >
            <Download className="size-3.5" />
            <span>Export Valuation CSV</span>
          </Button>
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={handleRunSnapshot}
            disabled={loading}
          >
            <Calculator className="size-3.5" />
            <span>Run Snapshot</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </span>
          <Button size="xs" variant="outline" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      )}

      {frozen ? (
        <div className="px-4 py-2.5 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs font-medium flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            Stock movements are frozen for physical audit reconciliation. Cost balances are locked.
          </span>
          <Link to="/settings" className="underline font-semibold shrink-0">
            Settings
          </Link>
        </div>
      ) : null}

      {lastSnapshot ? (
        <div className="px-3.5 py-2 rounded-[4px] bg-status-success-bg border border-status-success/30 text-status-success-fg text-xs font-medium flex items-center justify-between gap-3">
          <span>
            {valuationMethod} valuation snapshot captured on {lastSnapshot}.
          </span>
          <span className="font-mono text-[11px]">{formatCurrencyCodeLabel(currency)} Ledger</span>
        </div>
      ) : null}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Total Cost Basis</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {formatCurrency(totalCostValue, currency)}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {valuationMethod} landed asset cost
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Total Retail Value</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {formatCurrency(totalRetailValue, currency)}
          </span>
          <span className="text-[11px] text-muted-foreground">Projected sell-through revenue</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Potential Gross Profit</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {formatCurrency(potentialProfit, currency)}
          </span>
          <span className="text-[11px] text-status-success-fg">
            {weightedMarginPct}% weighted margin
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Capitalized Units</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {totalUnits.toLocaleString()}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Across {allPhysical.length} physical SKUs
          </span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Capital Share by Branch</h3>
          <span className="font-mono text-[11px] text-muted-foreground">
            {branchBreakdown.length} locations
          </span>
        </div>
        {branchBreakdown.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2">
            No branch inventory balances recorded yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {branchBreakdown.map(({ branch, value, sharePct }) => (
              <div key={branch.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <Link
                    to="/branches/$branchId"
                    params={{ branchId: branch.id }}
                    className="font-medium hover:text-primary hover:underline"
                  >
                    {branch.code} — {branch.name}
                  </Link>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(value, currency)} ({sharePct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-[2px] bg-surface-elevated overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-[2px]"
                    style={{ width: `${sharePct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs value={catFilter} onValueChange={setCatFilter} className="w-full gap-0">
          <TabsList variant="line" aria-label="Category filter" className="px-4 bg-card">
            {categories.map((cat) => {
              const count =
                cat === 'All'
                  ? allPhysical.length
                  : allPhysical.filter((i) => i.category === cat).length;
              return (
                <TabsTrigger key={cat} value={cat}>
                  <span>{cat}</span>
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
              placeholder="Search SKU, item name..."
              className="pl-8 h-8 text-xs rounded-[4px] bg-card"
            />
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {physicalItems.length} valued SKUs
          </span>
        </div>

        {loading && !data ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>Calculating live inventory valuation...</span>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                <TableHead className="text-[11px] uppercase">SKU / Item</TableHead>
                <TableHead className="text-[11px] uppercase">Category</TableHead>
                <TableHead className="text-[11px] uppercase text-right">On Hand</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Unit Cost</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Cost Value</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Retail Value</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Potential Profit</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Margin</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {physicalItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    No inventory SKUs match this valuation filter.
                  </TableCell>
                </TableRow>
              ) : (
                physicalItems.map((item) => {
                  const qty = getItemStock(item, state.activeBranchId);
                  const costVal = qty * item.costBasis;
                  const retailVal = qty * item.unitPrice;
                  const profit = retailVal - costVal;
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Link
                          to="/items/$itemId"
                          params={{ itemId: item.id }}
                          className="text-xs font-semibold hover:text-primary hover:underline block"
                        >
                          {item.name}
                        </Link>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {item.sku}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {item.category}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {qty.toLocaleString()} {item.unit}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {formatCurrency(item.costBasis, currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(costVal, currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {formatCurrency(retailVal, currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-status-success-fg">
                        {formatCurrency(profit, currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums text-status-success-fg">
                        {calculateItemMarginPct(item.costBasis, item.unitPrice)}%
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
