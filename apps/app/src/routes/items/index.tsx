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
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  AlertCircle,
  Box,
  FolderTree,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Upload,
  Wrench,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import {
  batchImportCatalogEntries,
  fetchCatalogListData,
  getApiErrorMessage,
} from '@/lib/catalog-api';
import { getCategoryOptionNames } from '@/lib/categories-api';
import { calculateItemMarginPct, formatCurrency, getItemStock } from '@/lib/erp-logic';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import type { Branch, CatalogItem, ItemType, Supplier } from '@/types/erp';

export const Route = createFileRoute('/items/')({
  component: ItemsServicesPage,
});

const TYPE_META: Record<
  ItemType,
  { label: string; usage: string; icon: React.ComponentType<{ className?: string }> }
> = {
  physical: { label: 'Physical Item', usage: 'Sellable', icon: Box },
  service: { label: 'Service', usage: 'Non-Stocked', icon: Wrench },
  bundle: { label: 'Bundle / Kit', usage: 'Sellable', icon: Layers },
  raw_material: { label: 'Raw Material', usage: 'Raw Material', icon: Box },
};

const SAMPLE_IMPORT_CSV = `SKU,Name,Type,Category,Cost,Price
CSH-BNE-CHR,Cashmere Ribbed Beanie,physical,Apparel,32,95
LTH-BLT-TAN,Bridle Leather Garrison Belt,physical,Footwear,44,125
SRV-EXP-ALT,Express Garment Tailoring,service,Fulfillment Services,12,45`;

function ItemsServicesPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();
  const navigate = useNavigate();

  const canCreateItem = hasErpPermission(session, { item: ['create'] });

  const [items, setItems] = React.useState<CatalogItem[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [tabFilter, setTabFilter] = React.useState<
    'all' | 'physical' | 'service' | 'bundle' | 'raw_material' | 'archived'
  >('all');
  const [usageFilter, setUsageFilter] = React.useState<
    'All' | 'Sellable' | 'Raw Material' | 'Non-Stocked'
  >('All');
  const [categoryFilter, setCategoryFilter] = React.useState('All');
  const [taxFilter, setTaxFilter] = React.useState('All');
  const [query, setQuery] = React.useState('');

  const [importOpen, setImportOpen] = React.useState(false);
  const [csvText, setCsvText] = React.useState(SAMPLE_IMPORT_CSV);
  const [importing, setImporting] = React.useState(false);
  const [importMessage, setImportMessage] = React.useState<string | null>(null);

  const loadCatalog = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchCatalogListData(session);
      setItems(data.items);
      setBranches(data.branches);
      setSuppliers(data.suppliers);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load catalog from Scace API.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id]);

  React.useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const effectiveBranchId = React.useMemo(() => {
    if (state.activeBranchId !== 'ALL' && branches.some((b) => b.id === state.activeBranchId)) {
      return state.activeBranchId;
    }
    return 'ALL';
  }, [branches, state.activeBranchId]);

  const categories = React.useMemo(
    () => ['All', ...getCategoryOptionNames(organization?.id, items)],
    [organization?.id, items],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (tabFilter === 'archived') {
        if (item.status !== 'Archived') return false;
      } else if (tabFilter !== 'all' && item.type !== tabFilter) {
        return false;
      }
      const usage =
        item.itemUsage === 'raw-material' || item.type === 'raw_material'
          ? 'Raw Material'
          : item.itemUsage === 'non-stocked' || item.type === 'service'
            ? 'Non-Stocked'
            : 'Sellable';
      if (usageFilter !== 'All' && usage !== usageFilter) return false;
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      const itemTax = item.taxClass ?? (item.type === 'service' ? 'Services Tax' : 'Standard Tax');
      if (taxFilter !== 'All' && itemTax !== taxFilter) return false;
      if (!q) return true;
      return `${item.id} ${item.sku} ${item.barcode ?? ''} ${item.name} ${item.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, tabFilter, usageFilter, categoryFilter, taxFilter, query]);

  const physicalCount = items.filter((i) => i.type === 'physical' || i.type === 'bundle').length;
  const bundleCount = items.filter((i) => i.type === 'bundle').length;
  const serviceCount = items.filter((i) => i.type === 'service').length;
  const avgMargin = React.useMemo(() => {
    if (items.length === 0) return 0;
    const sum = items.reduce((acc, i) => acc + calculateItemMarginPct(i.costBasis, i.unitPrice), 0);
    return Number((sum / items.length).toFixed(1));
  }, [items]);

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (importing) return;

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines[0]?.toLowerCase().startsWith('sku,') ? lines.slice(1) : lines;
    const parsedRows: Array<{
      sku: string;
      name: string;
      type: ItemType;
      category: string;
      costBasis: number;
      unitPrice: number;
    }> = [];

    for (const line of dataLines) {
      const [skuRaw, nameRaw, typeRaw, catRaw, costRaw, priceRaw] = line
        .split(',')
        .map((c) => c.trim());
      if (!skuRaw || !nameRaw) continue;
      const validType: ItemType =
        typeRaw === 'service' || typeRaw === 'bundle' || typeRaw === 'raw_material'
          ? typeRaw
          : 'physical';
      const costBasis = Number.parseFloat(costRaw ?? '25') || 25;
      const unitPrice = Number.parseFloat(priceRaw ?? '75') || 75;
      parsedRows.push({
        sku: skuRaw.toUpperCase(),
        name: nameRaw,
        type: validType,
        category: catRaw || 'Apparel',
        costBasis,
        unitPrice,
      });
    }

    if (parsedRows.length === 0) {
      toast.error('No valid CSV rows found to import.');
      return;
    }

    setImporting(true);
    try {
      const result = await batchImportCatalogEntries(session, parsedRows, {
        supplierId: suppliers[0]?.id,
        initialBranchId: branches[0]?.id,
      });

      if (result.created.length > 0) {
        toast.success(`Imported ${result.created.length} catalog entries.`);
        setImportMessage(
          result.errors.length > 0
            ? `Imported ${result.created.length} entries (${result.errors.length} failed: ${result.errors[0]?.sku} — ${result.errors[0]?.message}).`
            : `Imported ${result.created.length} entries to ${organization?.name ?? 'organization'} catalog.`,
        );
        setImportOpen(false);
        await loadCatalog();
      } else if (result.errors.length > 0) {
        toast.error(result.errors[0]?.message ?? 'CSV import failed.');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to import catalog entries.'));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Items & Services Catalog
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Physical SKUs, billable fulfillment services, bundled kits, and raw materials
            {organization?.name ? ` · ${organization.name}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={loading}
            onClick={() => void loadCatalog()}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/categories" />}
          >
            <FolderTree className="size-3.5" />
            <span>Categories</span>
          </Button>
          {canCreateItem && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs"
                onClick={() => setImportOpen(true)}
              >
                <Upload className="size-3.5" />
                <span>Import Catalog</span>
              </Button>
              <Button
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs"
                render={<Link to="/items/new" />}
              >
                <Plus className="size-3.5" />
                <span>Create Item / Service</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {loadError ? (
        <div className="px-4 py-3 rounded-[6px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button variant="outline" size="xs" onClick={() => void loadCatalog()}>
            Retry
          </Button>
        </div>
      ) : null}

      {importMessage ? (
        <div className="px-3.5 py-2 rounded-[4px] bg-status-success-bg border border-status-success/30 text-status-success-fg text-xs font-medium flex items-center justify-between">
          <span>{importMessage}</span>
          <button
            type="button"
            className="text-[11px] underline"
            onClick={() => setImportMessage(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Total Catalog Entries</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{items.length}</span>
          <span className="text-[11px] text-muted-foreground">
            {items.filter((i) => i.status === 'Active').length} active across workspace
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Physical Items & Kits</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{physicalCount}</span>
          <span className="text-[11px] text-muted-foreground">
            Includes {bundleCount} bundled merchandising kits
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Billable Services</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{serviceCount}</span>
          <span className="text-[11px] text-muted-foreground">Non-stocked SLA fulfillment</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Avg. Catalog Margin</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {avgMargin}%
          </span>
          <span className="text-[11px] text-muted-foreground">Weighted by active pricing</span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs
          value={tabFilter}
          onValueChange={(v) =>
            setTabFilter(
              v as 'all' | 'physical' | 'service' | 'bundle' | 'raw_material' | 'archived',
            )
          }
          className="w-full gap-0"
        >
          <TabsList variant="line" className="px-4 bg-card">
            {(
              [
                { id: 'all', label: 'All Catalog', count: items.length },
                {
                  id: 'physical',
                  label: 'Physical Items',
                  count: items.filter((i) => i.type === 'physical').length,
                },
                {
                  id: 'service',
                  label: 'Services',
                  count: items.filter((i) => i.type === 'service').length,
                },
                {
                  id: 'bundle',
                  label: 'Bundles & Kits',
                  count: items.filter((i) => i.type === 'bundle').length,
                },
                {
                  id: 'raw_material',
                  label: 'Raw Materials',
                  count: items.filter((i) => i.type === 'raw_material').length,
                },
                {
                  id: 'archived',
                  label: 'Archived',
                  count: items.filter((i) => i.status === 'Archived').length,
                },
              ] as const
            ).map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id}>
                <span>{tab.label}</span>
                <TabBadge>{tab.count}</TabBadge>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="p-3.5 border-b border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="relative w-full sm:w-72">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search SKU, name, or barcode..."
                className="pl-8 h-8 text-xs rounded-[4px] bg-card"
              />
            </div>

            <Select
              value={usageFilter}
              onValueChange={(v) =>
                v && setUsageFilter(v as 'All' | 'Sellable' | 'Raw Material' | 'Non-Stocked')
              }
            >
              <SelectTrigger className="h-8 w-32 rounded-[4px] text-xs bg-card">
                <SelectValue placeholder="Usage" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Usage</SelectItem>
                <SelectItem value="Sellable">Sellable</SelectItem>
                <SelectItem value="Raw Material">Raw Material</SelectItem>
                <SelectItem value="Non-Stocked">Non-Stocked</SelectItem>
              </SelectContent>
            </Select>

            <Select value={categoryFilter} onValueChange={(v) => v && setCategoryFilter(v)}>
              <SelectTrigger className="h-8 w-40 rounded-[4px] text-xs bg-card">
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

            <Select value={taxFilter} onValueChange={(v) => v && setTaxFilter(v)}>
              <SelectTrigger className="h-8 w-36 rounded-[4px] text-xs bg-card">
                <SelectValue placeholder="Tax Class" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Tax Classes</SelectItem>
                <SelectItem value="Standard Tax">Standard Tax</SelectItem>
                <SelectItem value="Services Tax">Services Tax</SelectItem>
                <SelectItem value="Tax Exempt">Tax Exempt</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {filtered.length} entries shown
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase tracking-wider">SKU</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Name</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Type</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Usage</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Category</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                Base Price
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                Unit Cost
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                Margin %
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                Availability / Unit
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="py-12 text-center text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    Loading organization catalog...
                  </span>
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="py-10 text-center text-xs text-muted-foreground">
                  No catalog entries match the active filters.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((item) => {
                const meta = TYPE_META[item.type];
                const Icon = meta.icon;
                const stock = getItemStock(item, effectiveBranchId);
                const margin = calculateItemMarginPct(item.costBasis, item.unitPrice);
                const targetTo =
                  item.type === 'service' ? `/services/${item.id}` : `/items/${item.id}`;
                return (
                  <TableRow
                    key={item.id}
                    onClick={() => void navigate({ to: targetTo })}
                    className="cursor-pointer"
                  >
                    <TableCell className="font-mono text-xs">
                      <span className="text-primary font-semibold">{item.sku}</span>
                      <div className="text-[10px] text-muted-foreground truncate max-w-[140px]">
                        {item.id}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-semibold text-foreground hover:text-primary">
                        {item.name}
                      </span>
                      {item.brand ? (
                        <div className="text-[11px] text-muted-foreground">{item.brand}</div>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Icon className="size-3.5" />
                        {meta.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{meta.usage}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{item.category}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatCurrency(
                        item.unitPrice,
                        (item.currency as 'USD' | 'EUR' | 'GBP') || state.settings.currency,
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {formatCurrency(
                        item.costBasis,
                        (item.currency as 'USD' | 'EUR' | 'GBP') || state.settings.currency,
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-status-success-fg">
                      {margin}%
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {item.type === 'service'
                        ? `${item.serviceDurationMins ?? 45}m SLA`
                        : `${stock.toLocaleString()} ${item.unit}`}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={item.status} />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </section>

      <Sheet open={importOpen} onOpenChange={setImportOpen}>
        <SheetContent className="sm:max-w-lg">
          <SheetHeader>
            <SheetTitle className="font-headline">Import Catalog CSV</SheetTitle>
            <SheetDescription>
              Paste comma-separated catalog entries (`SKU,Name,Type,Category,Cost,Price`) to batch
              publish into {organization?.name ?? 'Scace'}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleImportSubmit} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="import-csv-area" className="text-xs">
                CSV Payload
              </Label>
              <Textarea
                id="import-csv-area"
                rows={8}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="font-mono text-xs rounded-[4px]"
              />
            </div>
            <SheetFooter className="px-0">
              <Button
                type="button"
                variant="outline"
                disabled={importing}
                onClick={() => setImportOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={importing} className="gap-1.5">
                {importing ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>{importing ? 'Importing...' : 'Import Entries'}</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
