import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  ArrowLeftRight,
  BadgeDollarSign,
  Copy,
  Edit3,
  Info,
  Plus,
  SlidersHorizontal,
  Warehouse,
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
import {
  calculateItemMarginPct,
  formatCurrency,
  getItemStock,
  getStockHealth,
} from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import type { ItemStatus } from '@/types/erp';

export const Route = createFileRoute('/items/$itemId')({
  component: ItemDetailPage,
});

function ItemDetailPage() {
  const { itemId } = Route.useParams();
  const { state, dispatch } = useWorkspace();
  const navigate = useNavigate();
  const item = state.items.find((i) => i.id === itemId);

  const [editOpen, setEditOpen] = React.useState(false);
  const [tierOpen, setTierOpen] = React.useState(false);
  const [variantOpen, setVariantOpen] = React.useState(false);

  const [editName, setEditName] = React.useState(item?.name ?? '');
  const [editPrice, setEditPrice] = React.useState(String(item?.unitPrice ?? 0));
  const [editCost, setEditCost] = React.useState(String(item?.costBasis ?? 0));
  const [editReorder, setEditReorder] = React.useState(String(item?.reorderPoint ?? 20));
  const [editStatus, setEditStatus] = React.useState<ItemStatus>(item?.status ?? 'Active');
  const [editDesc, setEditDesc] = React.useState(item?.description ?? '');

  const [tierName, setTierName] = React.useState('');
  const [tierMinQty, setTierMinQty] = React.useState('50');
  const [tierPrice, setTierPrice] = React.useState('');

  const [varName, setVarName] = React.useState('');
  const [varSuffix, setVarSuffix] = React.useState('');
  const [varSize, setVarSize] = React.useState('M');
  const [varColor, setVarColor] = React.useState('Slate');
  const [varQty, setVarQty] = React.useState('40');

  React.useEffect(() => {
    if (!item) return;
    setEditName(item.name);
    setEditPrice(String(item.unitPrice));
    setEditCost(String(item.costBasis));
    setEditReorder(String(item.reorderPoint));
    setEditStatus(item.status);
    setEditDesc(item.description);
    setTierPrice(String(Math.round(item.unitPrice * 0.85)));
  }, [item]);

  if (!item) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Item {itemId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/items" />}>
          Back to Catalog
        </Button>
      </div>
    );
  }

  const supplier = state.suppliers.find((s) => s.id === item.supplierId);
  const totalStock = getItemStock(item, 'ALL');
  const margin = calculateItemMarginPct(item.costBasis, item.unitPrice);
  const activeBranchCount = state.branches.filter(
    (b) => (item.stockByBranch[b.id] ?? 0) > 0,
  ).length;
  const wholesalePrice =
    item.wholesalePrice ?? item.pricingTiers[1]?.unitPrice ?? Math.round(item.unitPrice * 0.78);
  const services = state.items.filter((i) => i.type === 'service');
  const flags = item.channelFlags ?? {
    posCheckout: true,
    b2bPortal: true,
    trackSerialLot: false,
    allowBackorder: false,
  };

  const handleDuplicate = () => {
    const newId = `ITM-${Math.floor(4300 + Math.random() * 5000)}`;
    dispatch({
      type: 'CREATE_ITEM',
      item: {
        ...item,
        id: newId,
        sku: `${item.sku}-COPY`,
        name: `${item.name} (Copy)`,
        status: 'Draft',
      },
    });
    void navigate({ to: '/items/$itemId', params: { itemId: newId } });
  };

  const handleEditSave = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({
      type: 'UPDATE_ITEM',
      itemId: item.id,
      patch: {
        name: editName.trim() || item.name,
        unitPrice: Number.parseFloat(editPrice) || item.unitPrice,
        costBasis: Number.parseFloat(editCost) || item.costBasis,
        reorderPoint: Number.parseInt(editReorder, 10) || item.reorderPoint,
        status: editStatus,
        description: editDesc,
      },
    });
    setEditOpen(false);
  };

  const handleAddTier = (e: React.FormEvent) => {
    e.preventDefault();
    const unitPrice = Number.parseFloat(tierPrice) || item.unitPrice;
    const minQty = Number.parseInt(tierMinQty, 10) || 10;
    dispatch({
      type: 'UPDATE_ITEM',
      itemId: item.id,
      patch: {
        pricingTiers: [
          ...item.pricingTiers,
          {
            id: `PT-${Date.now()}`,
            tierName: tierName.trim() || `Volume ${minQty}+`,
            minQty,
            unitPrice,
            marginPct: calculateItemMarginPct(item.costBasis, unitPrice),
          },
        ],
      },
    });
    setTierOpen(false);
    setTierName('');
  };

  const handleAddVariant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!varName.trim()) return;
    dispatch({
      type: 'UPDATE_ITEM',
      itemId: item.id,
      patch: {
        variants: [
          ...item.variants,
          {
            id: `VAR-${Date.now()}`,
            skuSuffix: (varSuffix.trim() || `${varColor.slice(0, 3)}-${varSize}`).toUpperCase(),
            name: varName.trim(),
            size: varSize,
            color: varColor,
            stockQty: Number.parseInt(varQty, 10) || 0,
            priceDelta: 0,
          },
        ],
      },
    });
    setVariantOpen(false);
    setVarName('');
    setVarSuffix('');
  };

  const toggleFlag = (key: keyof typeof flags, value: boolean) => {
    dispatch({
      type: 'UPDATE_ITEM',
      itemId: item.id,
      patch: {
        channelFlags: {
          ...flags,
          [key]: value,
        },
      },
    });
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
            onClick={handleDuplicate}
          >
            <Copy className="size-3.5" />
            <span>Duplicate</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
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
            {formatCurrency(item.unitPrice, state.settings.currency)}
          </p>
          <span className="text-[11px] text-muted-foreground font-mono">
            Wholesale {formatCurrency(wholesalePrice, state.settings.currency)}
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Landed Unit Cost</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(item.costBasis, state.settings.currency)}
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
          <span className="text-xs text-muted-foreground">30-Day Velocity</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">142 {item.unit}s</p>
          <span className="text-[11px] text-status-success-fg">+12.4% vs prior 30d</span>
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
              <TabBadge>{state.branches.length}</TabBadge>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 flex flex-col gap-5">
              <div className="bg-card border border-border rounded-[6px] p-5 space-y-4">
                <h3 className="text-sm font-semibold">Technical Specifications</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-1">
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Category</span>
                    <span className="font-medium">{item.category}</span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Barcode / UPC</span>
                    <span className="font-mono font-medium">{item.barcode ?? '840192004812'}</span>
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
                      const comp = state.items.find((x) => x.id === c.itemId);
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
                    <p className="text-muted-foreground">{supplier.email}</p>
                  </div>
                ) : null}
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
                  {formatCurrency(item.unitPrice, state.settings.currency)}
                </p>
              </div>
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Wholesale B2B</span>
                <p className="font-mono text-lg font-bold tabular-nums mt-1">
                  {formatCurrency(wholesalePrice, state.settings.currency)}
                </p>
              </div>
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Min Margin Floor</span>
                <p className="font-mono text-lg font-bold tabular-nums mt-1 text-status-success-fg">
                  35.0%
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
                <Button size="xs" className="rounded-[4px] gap-1" onClick={() => setTierOpen(true)}>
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
                        {formatCurrency(tier.unitPrice, state.settings.currency)}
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
                    onCheckedChange={(v) => toggleFlag('posCheckout', v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>B2B Portal Ordering</span>
                  <Switch
                    checked={flags.b2bPortal}
                    onCheckedChange={(v) => toggleFlag('b2bPortal', v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Serial / Dye-Lot Tracking</span>
                  <Switch
                    checked={flags.trackSerialLot}
                    onCheckedChange={(v) => toggleFlag('trackSerialLot', v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Allow Backorder Reservations</span>
                  <Switch
                    checked={flags.allowBackorder}
                    onCheckedChange={(v) => toggleFlag('allowBackorder', v)}
                  />
                </div>
              </div>

              <div className="bg-card border border-border rounded-[6px] p-5 space-y-2.5 text-xs">
                <h3 className="text-sm font-semibold">Linked Add-On Services</h3>
                {services.map((srv) => (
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
                      {formatCurrency(srv.unitPrice, state.settings.currency)}
                    </span>
                  </Link>
                ))}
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
                {state.branches.map((b) => {
                  const qty = item.stockByBranch[b.id] ?? 0;
                  return (
                    <TableRow key={b.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/branches/$branchId"
                          params={{ branchId: b.id }}
                          className="text-primary hover:underline"
                        >
                          {b.id}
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
                        {formatCurrency(qty * item.costBasis, state.settings.currency)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={getStockHealth(qty, item.reorderPoint)} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="xs"
                            variant="outline"
                            className="h-6 px-2 font-mono text-[11px]"
                            onClick={() =>
                              dispatch({
                                type: 'ADJUST_STOCK',
                                itemId: item.id,
                                branchId: b.id,
                                delta: -5,
                                reason: 'Branch quick deduction',
                              })
                            }
                          >
                            -5
                          </Button>
                          <Button
                            size="xs"
                            variant="outline"
                            className="h-6 px-2 font-mono text-[11px]"
                            onClick={() =>
                              dispatch({
                                type: 'ADJUST_STOCK',
                                itemId: item.id,
                                branchId: b.id,
                                delta: 25,
                                reason: 'Branch quick restock',
                              })
                            }
                          >
                            +25
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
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
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Changes</Button>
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
              <Button type="button" variant="outline" onClick={() => setTierOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Tier</Button>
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
              <Button type="button" variant="outline" onClick={() => setVariantOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Variant</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
