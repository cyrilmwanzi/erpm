import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  BadgeDollarSign,
  Copy,
  Edit3,
  History,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Warehouse,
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
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/auth-context';
import {
  addCatalogPricingTier,
  addCatalogVariant,
  adjustCatalogBranchStock,
  duplicateCatalogEntry,
  fetchCatalogItemDetail,
  getApiErrorMessage,
  updateCatalogEntry,
} from '@/lib/catalog-api';
import {
  calculateItemMarginPct,
  formatCurrency,
  getItemStock,
  getStockHealth,
} from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import type { Branch, CatalogItem, ItemStatus, Supplier } from '@/types/erp';

export const Route = createFileRoute('/items/$itemId')({
  component: ItemDetailPage,
});

function ItemDetailPage() {
  const { itemId } = Route.useParams();
  const { state } = useWorkspace();
  const { session, organization } = useAuth();
  const navigate = useNavigate();

  const [item, setItem] = React.useState<CatalogItem | null>(null);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [relatedItems, setRelatedItems] = React.useState<CatalogItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [notFound, setNotFound] = React.useState(false);

  const [mutating, setMutating] = React.useState(false);
  const [adjustingBranchId, setAdjustingBranchId] = React.useState<string | null>(null);

  const [editOpen, setEditOpen] = React.useState(false);
  const [tierOpen, setTierOpen] = React.useState(false);
  const [variantOpen, setVariantOpen] = React.useState(false);

  const [editName, setEditName] = React.useState('');
  const [editCategory, setEditCategory] = React.useState('');
  const [editBarcode, setEditBarcode] = React.useState('');
  const [editPrice, setEditPrice] = React.useState('0');
  const [editCost, setEditCost] = React.useState('0');
  const [editReorder, setEditReorder] = React.useState('20');
  const [editStatus, setEditStatus] = React.useState<ItemStatus>('Active');
  const [editDesc, setEditDesc] = React.useState('');

  const [tierName, setTierName] = React.useState('');
  const [tierMinQty, setTierMinQty] = React.useState('50');
  const [tierPrice, setTierPrice] = React.useState('');

  const [varName, setVarName] = React.useState('');
  const [varSuffix, setVarSuffix] = React.useState('');
  const [varSize, setVarSize] = React.useState('M');
  const [varColor, setVarColor] = React.useState('Slate');
  const [varQty, setVarQty] = React.useState('40');

  const applyDetail = React.useCallback(
    (detail: {
      item: CatalogItem;
      branches: Branch[];
      suppliers: Supplier[];
      relatedItems: CatalogItem[];
    }) => {
      setItem(detail.item);
      setBranches(detail.branches);
      setSuppliers(detail.suppliers);
      setRelatedItems(detail.relatedItems);
    },
    [],
  );

  const loadDetail = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const detail = await fetchCatalogItemDetail(session, itemId);
      if (!detail) {
        setItem(null);
        setNotFound(true);
      } else {
        applyDetail(detail);
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load catalog item.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, itemId, applyDetail]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  React.useEffect(() => {
    if (!item) return;
    setEditName(item.name);
    setEditCategory(item.category);
    setEditBarcode(item.barcode ?? '');
    setEditPrice(String(item.unitPrice));
    setEditCost(String(item.costBasis));
    setEditReorder(String(item.reorderPoint));
    setEditStatus(item.status);
    setEditDesc(item.description);
    setTierPrice(String(Math.round(item.unitPrice * 0.85 * 100) / 100));
  }, [item]);

  if (loading && !item) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" />
        <span>Loading item {itemId}...</span>
      </div>
    );
  }

  if (loadError && !item) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center space-y-3">
        <AlertCircle className="size-6 text-status-error mx-auto" />
        <p className="text-sm font-semibold">Unable to load item</p>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">{loadError}</p>
        <div className="flex justify-center gap-2 pt-1">
          <Button variant="outline" size="sm" onClick={() => void loadDetail()}>
            Retry
          </Button>
          <Button variant="outline" size="sm" render={<Link to="/items" />}>
            Back to Catalog
          </Button>
        </div>
      </div>
    );
  }

  if (notFound || !item) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Item {itemId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/items" />}>
          Back to Catalog
        </Button>
      </div>
    );
  }

  const currency = (item.currency as 'USD' | 'EUR' | 'GBP') || state.settings.currency;
  const supplier = suppliers.find((s) => s.id === item.supplierId);
  const totalStock = getItemStock(item, 'ALL');
  const margin = calculateItemMarginPct(item.costBasis, item.unitPrice);
  const activeBranchCount = branches.filter((b) => (item.stockByBranch[b.id] ?? 0) > 0).length;
  const wholesalePrice =
    item.wholesalePrice ?? item.pricingTiers[1]?.unitPrice ?? Math.round(item.unitPrice * 0.78);
  const services = relatedItems.filter((i) => i.type === 'service');
  const flags = item.channelFlags ?? {
    posCheckout: true,
    b2bPortal: true,
    trackSerialLot: false,
    allowBackorder: false,
  };

  const handleDuplicate = async () => {
    if (mutating) return;
    setMutating(true);
    try {
      const created = await duplicateCatalogEntry(session, item);
      toast.success(`Duplicated item as ${created.sku} (Draft).`);
      void navigate({ to: '/items/$itemId', params: { itemId: created.id } });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to duplicate catalog item.'));
    } finally {
      setMutating(false);
    }
  };

  const handleToggleArchive = async () => {
    if (mutating) return;
    setMutating(true);
    try {
      const targetStatus: ItemStatus = item.status === 'Archived' ? 'Active' : 'Archived';
      const updated = await updateCatalogEntry(session, item, {
        status: targetStatus,
        reason:
          targetStatus === 'Archived' ? 'Archived from item detail' : 'Restored from item detail',
      });
      setItem(updated);
      toast.success(
        targetStatus === 'Archived' ? `Archived ${item.sku}.` : `Restored ${item.sku}.`,
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update archive status.'));
    } finally {
      setMutating(false);
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mutating) return;
    setMutating(true);
    try {
      const updated = await updateCatalogEntry(session, item, {
        name: editName.trim() || item.name,
        category: editCategory.trim() || item.category,
        barcode: editBarcode.trim() || undefined,
        unitPrice: Number.parseFloat(editPrice) || 0,
        costBasis: Number.parseFloat(editCost) || 0,
        reorderPoint: Number.parseInt(editReorder, 10) || 0,
        status: editStatus,
        description: editDesc,
      });
      setItem(updated);
      setEditOpen(false);
      toast.success(`Saved changes to ${updated.sku}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update catalog item.'));
    } finally {
      setMutating(false);
    }
  };

  const handleAddTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mutating) return;
    setMutating(true);
    try {
      const unitPrice = Number.parseFloat(tierPrice) || item.unitPrice;
      const minQty = Math.max(1, Number.parseInt(tierMinQty, 10) || 10);
      const detail = await addCatalogPricingTier(session, item, {
        tierName: tierName.trim() || `Volume ${minQty}+`,
        minQty,
        unitPrice,
      });
      applyDetail(detail);
      setTierOpen(false);
      setTierName('');
      toast.success(`Added pricing tier for ${item.sku}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to add pricing tier.'));
    } finally {
      setMutating(false);
    }
  };

  const handleAddVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!varName.trim() || mutating) return;
    setMutating(true);
    try {
      const detail = await addCatalogVariant(session, item, {
        name: varName.trim(),
        size: varSize.trim() || 'M',
        color: varColor.trim() || 'Slate',
        skuSuffix: varSuffix.trim() || undefined,
        initialQty: Number.parseInt(varQty, 10) || 0,
        locationId: branches[0]?.id,
      });
      applyDetail(detail);
      setVariantOpen(false);
      setVarName('');
      setVarSuffix('');
      toast.success(`Added SKU variant to ${item.sku}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to add SKU variant.'));
    } finally {
      setMutating(false);
    }
  };

  const toggleFlag = async (key: keyof typeof flags, value: boolean) => {
    if (mutating) return;
    setMutating(true);
    try {
      const updated = await updateCatalogEntry(session, item, {
        channelFlags: {
          ...flags,
          [key]: value,
        },
        reason: `Toggled ${key} channel rule`,
      });
      setItem(updated);
      toast.success('Updated channel rules.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update channel rules.'));
    } finally {
      setMutating(false);
    }
  };

  const handleQuickAdjustStock = async (branchId: string, delta: number, reason: string) => {
    if (adjustingBranchId) return;
    setAdjustingBranchId(branchId);
    try {
      await adjustCatalogBranchStock(session, {
        itemId: item.id,
        locationId: branchId,
        quantityDelta: delta,
        reason,
      });
      toast.success(`Adjusted stock (${delta > 0 ? `+${delta}` : delta}) for ${item.sku}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to adjust branch stock.'));
    } finally {
      setAdjustingBranchId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon-sm" render={<Link to="/items" />}>
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{item.id}</span>
              <span className="font-mono text-xs text-muted-foreground">· {item.sku}</span>
              <StatusBadge label={item.status} />
            </div>
            <h2 className="font-headline text-2xl font-bold tracking-tight mt-0.5">{item.name}</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={loading || mutating}
            onClick={() => void loadDetail()}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={mutating}
            onClick={() => void handleDuplicate()}
          >
            <Copy className="size-3.5" />
            <span>Duplicate</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={mutating}
            onClick={() => void handleToggleArchive()}
          >
            <Archive className="size-3.5" />
            <span>{item.status === 'Archived' ? 'Restore' : 'Archive'}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={mutating}
            onClick={() => setEditOpen(true)}
          >
            <Edit3 className="size-3.5" />
            <span>Edit Item</span>
          </Button>
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/transfers" />}
          >
            <ArrowLeftRight className="size-3.5" />
            <span>Transfer Stock</span>
          </Button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Base Retail Price</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(item.unitPrice, currency)}
          </p>
          <span className="text-[11px] text-muted-foreground font-mono">
            Wholesale {formatCurrency(wholesalePrice, currency)}
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Landed Unit Cost</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(item.costBasis, currency)}
          </p>
          <span className="text-[11px] text-status-success-fg font-mono">
            {margin}% gross margin
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Total On Hand</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {totalStock.toLocaleString()} {item.unit}
          </p>
          <span className="text-[11px] text-muted-foreground">
            Stocked across {activeBranchCount} branches
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Catalog Revision</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">v{item.version ?? 1}</p>
          <span className="text-[11px] text-muted-foreground">
            {item.variantKind ?? 'STANDARD'} · {item.type.replace('_', ' ')}
          </span>
        </article>
      </section>

      <Tabs defaultValue="overview" className="w-full gap-4">
        <div className="bg-card border border-border rounded-[6px] px-4">
          <TabsList variant="line" className="border-b-0">
            <TabsTrigger value="overview">
              <Info />
              <span>Overview</span>
            </TabsTrigger>
            <TabsTrigger value="pricing">
              <BadgeDollarSign />
              <span>Pricing & Tiers</span>
              <TabBadge>{item.pricingTiers.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="variants">
              <SlidersHorizontal />
              <span>Configurations & Variants</span>
              <TabBadge>{item.variants.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="stock">
              <Warehouse />
              <span>Stock & Suppliers</span>
              <TabBadge>{branches.length}</TabBadge>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 flex flex-col gap-5">
              <div className="bg-card border border-border rounded-[6px] p-5 space-y-4">
                <h3 className="text-sm font-semibold">Technical Specifications</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {item.description || 'No catalog specification provided.'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-1">
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Category</span>
                    <span className="font-medium">{item.category}</span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Barcode / UPC</span>
                    <span className="font-mono font-medium">{item.barcode || 'Not assigned'}</span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Safety Buffer</span>
                    <span className="font-mono font-medium">{item.reorderPoint} / branch</span>
                  </div>
                </div>
              </div>

              {item.bundleComponents && item.bundleComponents.length > 0 ? (
                <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                  <h3 className="text-sm font-semibold">Included Bundle Components</h3>
                  <div className="divide-y divide-border">
                    {item.bundleComponents.map((c) => {
                      const comp = relatedItems.find((x) => x.id === c.itemId);
                      if (!comp) return null;
                      return (
                        <div
                          key={c.itemId}
                          className="py-2 flex items-center justify-between text-xs"
                        >
                          <div>
                            <Link
                              to="/items/$itemId"
                              params={{ itemId: comp.id }}
                              className="font-semibold text-primary hover:underline"
                            >
                              {comp.name}
                            </Link>
                            <span className="font-mono text-[11px] text-muted-foreground ml-2">
                              {comp.sku}
                            </span>
                          </div>
                          <span className="font-mono font-semibold">Qty {c.quantity}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                <h3 className="text-sm font-semibold">Accounting & GL Mapping</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Revenue Account</span>
                    <span className="font-mono font-medium">
                      {item.glRevenueAccount ?? '4010 · Merchandise Sales'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">COGS Account</span>
                    <span className="font-mono font-medium">
                      {item.glCogsAccount ?? '5010 · Cost of Goods'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Tax Class</span>
                    <span className="font-medium">{item.taxClass ?? 'Standard Tax'}</span>
                  </div>
                </div>
              </div>

              {item.recentUpdates && item.recentUpdates.length > 0 ? (
                <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <History className="size-4 text-muted-foreground" />
                    <span>Revision History</span>
                  </h3>
                  <div className="divide-y divide-border">
                    {item.recentUpdates.slice(0, 5).map((rev) => (
                      <div
                        key={rev.id}
                        className="py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="text-foreground">{rev.summary}</span>
                        <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                          {new Date(rev.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="lg:col-span-4 flex flex-col gap-5">
              <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                <h3 className="text-sm font-semibold">Channel Availability</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between p-2 rounded-[4px] bg-surface-subtle border border-border">
                    <span>Retail POS Checkout</span>
                    <StatusBadge label={flags.posCheckout ? 'Active' : 'Archived'} />
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-[4px] bg-surface-subtle border border-border">
                    <span>Wholesale B2B Portal</span>
                    <StatusBadge label={flags.b2bPortal ? 'Active' : 'Archived'} />
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-[4px] bg-surface-subtle border border-border">
                    <span>Batch / Lot Tracking</span>
                    <StatusBadge label={flags.trackSerialLot ? 'Confirmed' : 'Pending'} />
                  </div>
                </div>
              </div>

              <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                <h3 className="text-sm font-semibold">Primary Vendor</h3>
                {supplier ? (
                  <div className="p-3.5 rounded-[4px] bg-surface-subtle border border-border space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <Link
                        to="/suppliers/$supplierId"
                        params={{ supplierId: supplier.id }}
                        className="font-semibold text-primary hover:underline"
                      >
                        {supplier.name}
                      </Link>
                      <StatusBadge label={supplier.status} />
                    </div>
                    <p className="text-muted-foreground">
                      Lead Time: {supplier.leadTimeDays}d · On-time: {supplier.onTimeRate}%
                    </p>
                    <p className="text-muted-foreground">{supplier.email || 'No vendor email'}</p>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No primary supplier assigned to this item.
                  </p>
                )}
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="pricing">
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Retail Channel</span>
                <p className="font-mono text-lg font-bold tabular-nums mt-1">
                  {formatCurrency(item.unitPrice, currency)}
                </p>
              </div>
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Wholesale B2B</span>
                <p className="font-mono text-lg font-bold tabular-nums mt-1">
                  {formatCurrency(wholesalePrice, currency)}
                </p>
              </div>
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Gross Margin</span>
                <p className="font-mono text-lg font-bold tabular-nums mt-1 text-status-success-fg">
                  {margin}%
                </p>
              </div>
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Assigned Tax Class</span>
                <p className="text-sm font-semibold mt-1">{item.taxClass ?? 'Standard Tax'}</p>
              </div>
            </div>

            <div className="bg-card border border-border rounded-[6px] overflow-hidden">
              <div className="p-3.5 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-semibold">B2B Volume Break Tiers</h3>
                <Button
                  size="xs"
                  className="rounded-[4px] gap-1"
                  disabled={mutating}
                  onClick={() => setTierOpen(true)}
                >
                  <Plus className="size-3" /> Add Tier
                </Button>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Tier Name</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">
                      Min Order Qty
                    </TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Unit Price</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Net Margin</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {item.pricingTiers.map((tier) => (
                    <TableRow key={tier.id}>
                      <TableCell className="text-xs font-medium">{tier.tierName}</TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {tier.minQty}+
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(tier.unitPrice, currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums text-status-success-fg">
                        {tier.marginPct}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="variants">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 bg-card border border-border rounded-[6px] overflow-hidden">
              <div className="p-3.5 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-semibold">Variant Matrix</h3>
                <Button
                  size="xs"
                  className="rounded-[4px] gap-1"
                  disabled={mutating}
                  onClick={() => setVariantOpen(true)}
                >
                  <Plus className="size-3" /> Add Variant
                </Button>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Variant SKU</TableHead>
                    <TableHead className="text-[11px] uppercase">Configuration</TableHead>
                    <TableHead className="text-[11px] uppercase">Size</TableHead>
                    <TableHead className="text-[11px] uppercase">Color</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Qty</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {item.variants.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="py-8 text-center text-xs text-muted-foreground"
                      >
                        Single standard configuration without size/color matrix.
                      </TableCell>
                    </TableRow>
                  ) : (
                    item.variants.map((v) => (
                      <TableRow key={v.id}>
                        <TableCell className="font-mono text-xs">
                          {item.sku}-{v.skuSuffix}
                        </TableCell>
                        <TableCell className="text-xs font-medium">{v.name}</TableCell>
                        <TableCell className="text-xs">{v.size}</TableCell>
                        <TableCell className="text-xs">{v.color}</TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {v.stockQty}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-5">
              <div className="bg-card border border-border rounded-[6px] p-5 space-y-3 text-xs">
                <h3 className="text-sm font-semibold">Operational Rules</h3>
                <div className="flex items-center justify-between">
                  <span>Retail POS Checkout</span>
                  <Switch
                    checked={flags.posCheckout}
                    disabled={mutating}
                    onCheckedChange={(v) => void toggleFlag('posCheckout', v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>B2B Portal Ordering</span>
                  <Switch
                    checked={flags.b2bPortal}
                    disabled={mutating}
                    onCheckedChange={(v) => void toggleFlag('b2bPortal', v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Serial / Dye-Lot Tracking</span>
                  <Switch
                    checked={flags.trackSerialLot}
                    disabled={mutating}
                    onCheckedChange={(v) => void toggleFlag('trackSerialLot', v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Allow Backorder Reservations</span>
                  <Switch
                    checked={flags.allowBackorder}
                    disabled={mutating}
                    onCheckedChange={(v) => void toggleFlag('allowBackorder', v)}
                  />
                </div>
              </div>

              <div className="bg-card border border-border rounded-[6px] p-5 space-y-2.5 text-xs">
                <h3 className="text-sm font-semibold">Linked Add-On Services</h3>
                {services.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No active add-on services registered in this organization yet.
                  </p>
                ) : (
                  services.map((srv) => (
                    <Link
                      key={srv.id}
                      to="/services/$serviceId"
                      params={{ serviceId: srv.id }}
                      className="flex items-center justify-between p-2.5 rounded-[4px] bg-surface-subtle border border-border hover:border-border-strong"
                    >
                      <div>
                        <p className="font-semibold text-primary">{srv.name}</p>
                        <p className="font-mono text-[10px] text-muted-foreground">{srv.sku}</p>
                      </div>
                      <span className="font-mono font-semibold">
                        {formatCurrency(srv.unitPrice, currency)}
                      </span>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="stock">
          <div className="bg-card border border-border rounded-[6px] overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Branch</TableHead>
                  <TableHead className="text-[11px] uppercase">Location Name</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">On Hand</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Reorder Pt</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Cost Valuation</TableHead>
                  <TableHead className="text-[11px] uppercase">Health</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Quick Adjust</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No active branch locations configured for this organization.
                    </TableCell>
                  </TableRow>
                ) : (
                  branches.map((b) => {
                    const qty = item.stockByBranch[b.id] ?? 0;
                    const busy = adjustingBranchId === b.id;
                    return (
                      <TableRow key={b.id}>
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/branches/$branchId"
                            params={{ branchId: b.id }}
                            className="text-primary hover:underline"
                          >
                            {b.code ?? b.id}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs">{b.name}</TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                          {qty}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                          {item.reorderPoint}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {formatCurrency(qty * item.costBasis, currency)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={getStockHealth(qty, item.reorderPoint)} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={busy || mutating}
                              className="h-6 px-2 font-mono text-[11px]"
                              onClick={() =>
                                void handleQuickAdjustStock(b.id, -5, 'Branch quick deduction')
                              }
                            >
                              -5
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={busy || mutating}
                              className="h-6 px-2 font-mono text-[11px]"
                              onClick={() =>
                                void handleQuickAdjustStock(b.id, 25, 'Branch quick restock')
                              }
                            >
                              +25
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit Item Sheet */}
      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Edit Catalog Item</SheetTitle>
            <SheetDescription>
              Update retail pricing, safety thresholds, and catalog status for {item.sku}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleEditSave} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Item Name</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Category</Label>
                <Input
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Barcode / UPC</Label>
                <Input
                  value={editBarcode}
                  onChange={(e) => setEditBarcode(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Retail Price</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Unit Cost</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editCost}
                  onChange={(e) => setEditCost(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Reorder Point</Label>
                <Input
                  type="number"
                  value={editReorder}
                  onChange={(e) => setEditReorder(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={editStatus}
                  onValueChange={(v) => v && setEditStatus(v as ItemStatus)}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Draft">Draft</SelectItem>
                    <SelectItem value="Archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Description</Label>
              <Textarea
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="rounded-[4px] text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setEditOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating} className="gap-1.5">
                {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Save Changes</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Add Pricing Tier Sheet */}
      <Sheet open={tierOpen} onOpenChange={setTierOpen}>
        <SheetContent className="sm:max-w-sm">
          <SheetHeader>
            <SheetTitle className="font-headline">Add Volume Pricing Tier</SheetTitle>
            <SheetDescription>Configure quantity break pricing for {item.sku}.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAddTier} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Tier Label</Label>
              <Input
                value={tierName}
                onChange={(e) => setTierName(e.target.value)}
                placeholder="e.g. Regional Distributor 50+"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Min Quantity</Label>
                <Input
                  type="number"
                  min={1}
                  value={tierMinQty}
                  onChange={(e) => setTierMinQty(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tier Unit Price</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={tierPrice}
                  onChange={(e) => setTierPrice(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setTierOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating} className="gap-1.5">
                {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Add Tier</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Add Variant Sheet */}
      <Sheet open={variantOpen} onOpenChange={setVariantOpen}>
        <SheetContent className="sm:max-w-sm">
          <SheetHeader>
            <SheetTitle className="font-headline">Add SKU Variant</SheetTitle>
            <SheetDescription>Register a new size or colorway matrix option.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAddVariant} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Configuration Name *</Label>
              <Input
                required
                value={varName}
                onChange={(e) => setVarName(e.target.value)}
                placeholder="e.g. Slate / XL"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Size</Label>
                <Input
                  value={varSize}
                  onChange={(e) => setVarSize(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Color</Label>
                <Input
                  value={varColor}
                  onChange={(e) => setVarColor(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Initial Qty</Label>
                <Input
                  type="number"
                  value={varQty}
                  onChange={(e) => setVarQty(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">SKU Suffix</Label>
              <Input
                value={varSuffix}
                onChange={(e) => setVarSuffix(e.target.value)}
                placeholder="SLT-XL"
                className="h-9 rounded-[4px] font-mono text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setVariantOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating} className="gap-1.5">
                {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Add Variant</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
