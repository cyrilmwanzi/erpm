import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  AlertCircle,
  ArrowLeft,
  Box,
  CheckCircle2,
  Layers,
  Loader2,
  PackagePlus,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/auth-context';
import {
  createCatalogEntry,
  fetchCatalogReferenceData,
  getApiErrorMessage,
} from '@/lib/catalog-api';
import { calculateItemMarginPct, formatCurrency, getItemStock } from '@/lib/erp-logic';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { Branch, CatalogItem, ItemType, Supplier } from '@/types/erp';

export const Route = createFileRoute('/items/new')({
  component: CreateItemPage,
});

function CreateItemPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();
  const navigate = useNavigate();

  const canCreateItem = hasErpPermission(session, { item: ['create'] });

  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [existingItems, setExistingItems] = React.useState<CatalogItem[]>([]);
  const [refLoading, setRefLoading] = React.useState(true);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [itemType, setItemType] = React.useState<ItemType>('physical');
  const [physicalUsage, setPhysicalUsage] = React.useState<'sellable' | 'raw-material'>('sellable');

  const [name, setName] = React.useState('');
  const [sku, setSku] = React.useState('');
  const [barcode, setBarcode] = React.useState('');
  const brand = organization?.name || 'Scace Atelier';
  const [category, setCategory] = React.useState('Apparel');
  const [unit, setUnit] = React.useState('unit');
  const [costBasis, setCostBasis] = React.useState('48');
  const [unitPrice, setUnitPrice] = React.useState('120');
  const [wholesalePrice, setWholesalePrice] = React.useState('92');
  const [taxClass, setTaxClass] = React.useState('Standard Tax');
  const [glAccount, setGlAccount] = React.useState('4010 · Merchandise Revenue');
  const [billingModel, setBillingModel] = React.useState('Per Unit');
  const [reorderPoint, setReorderPoint] = React.useState('30');
  const [leadTimeDays, setLeadTimeDays] = React.useState('10');
  const [supplierId, setSupplierId] = React.useState('');
  const [initialBranch, setInitialBranch] = React.useState('');
  const [initialQty, setInitialQty] = React.useState('100');
  const [description, setDescription] = React.useState('');

  // Service fields
  const [durationMins, setDurationMins] = React.useState('45');
  const slaTier = 'Same-Day Flagship SLA';
  const [requiredRole, setRequiredRole] = React.useState('Fulfillment Lead');
  const [requireWorkOrderNotes, setRequireWorkOrderNotes] = React.useState(true);
  const [allowBundleInclusion, setAllowBundleInclusion] = React.useState(true);

  // Channel & warehouse checkboxes
  const [posCheckout, setPosCheckout] = React.useState(true);
  const [b2bPortal, setB2bPortal] = React.useState(true);
  const [trackSerialLot, setTrackSerialLot] = React.useState(false);
  const [allowBackorder, setAllowBackorder] = React.useState(false);
  const [autoDeductBom, setAutoDeductBom] = React.useState(true);
  const [hideFromPos, setHideFromPos] = React.useState(true);
  const lowStockPoAlert = true;

  // Bundle builder
  const [bundleAssembly, setBundleAssembly] = React.useState<'virtual' | 'physical'>('virtual');
  const [bundleRows, setBundleRows] = React.useState<{ itemId: string; quantity: number }[]>([]);
  const [addCompId, setAddCompId] = React.useState('');

  React.useEffect(() => {
    let active = true;
    async function loadRefs() {
      if (!canCreateItem || !session || !organization?.id) {
        if (active) setRefLoading(false);
        return;
      }
      setRefLoading(true);
      try {
        const refData = await fetchCatalogReferenceData(session);
        if (!active) return;
        setBranches(refData.branches);
        setSuppliers(refData.suppliers);
        setExistingItems(refData.items);

        setInitialBranch((prev) => prev || refData.branches[0]?.id || '');
        setSupplierId((prev) => prev || refData.suppliers[0]?.id || '');

        const eligibleComponents = refData.items.filter((i) => i.type !== 'bundle');
        if (eligibleComponents.length > 0) {
          setAddCompId((prev) => prev || eligibleComponents[0]?.id || '');
        }
      } catch (err) {
        if (active) {
          toast.error(
            getApiErrorMessage(err, 'Failed to load organization locations and suppliers.'),
          );
        }
      } finally {
        if (active) setRefLoading(false);
      }
    }

    void loadRefs();
    return () => {
      active = false;
    };
  }, [canCreateItem, session, organization?.id]);

  const effectiveType: ItemType =
    itemType === 'physical' && physicalUsage === 'raw-material' ? 'raw_material' : itemType;

  const bundleComputed = React.useMemo(() => {
    let standaloneTotal = 0;
    let combinedCost = 0;
    let limitingStock = Number.POSITIVE_INFINITY;
    for (const row of bundleRows) {
      const ref = existingItems.find((i) => i.id === row.itemId);
      if (!ref) continue;
      standaloneTotal += ref.unitPrice * row.quantity;
      combinedCost += ref.costBasis * row.quantity;
      if (ref.type !== 'service') {
        const avail = getItemStock(ref, 'ALL');
        limitingStock = Math.min(limitingStock, Math.floor(avail / Math.max(1, row.quantity)));
      }
    }
    return {
      standaloneTotal,
      combinedCost,
      limitingStock: Number.isFinite(limitingStock) ? limitingStock : 0,
    };
  }, [bundleRows, existingItems]);

  const costNum =
    effectiveType === 'bundle' ? bundleComputed.combinedCost : Number.parseFloat(costBasis) || 0;
  const priceNum = Number.parseFloat(unitPrice) || 0;
  const wholesaleNum = Number.parseFloat(wholesalePrice) || 0;
  const liveMargin = calculateItemMarginPct(costNum, priceNum);
  const bundleSavings = Math.max(0, bundleComputed.standaloneTotal - priceNum);

  const handleTypeSelect = (next: ItemType) => {
    setItemType(next);
    if (next === 'raw_material') {
      setPhysicalUsage('raw-material');
      setCategory('Textiles & Raw Materials');
      setUnit('bolt');
    } else if (next === 'service') {
      setCategory('Fulfillment Services');
      setUnit('service');
      setTaxClass('Services Tax');
      setGlAccount('4050 · Value-Add Services Revenue');
    } else if (next === 'bundle') {
      setCategory('Bundles & Kits');
      setUnit('kit');
      if (bundleComputed.standaloneTotal > 0) {
        setUnitPrice(String(Math.max(100, Math.round(bundleComputed.standaloneTotal * 0.85))));
      }
    } else {
      setPhysicalUsage('sellable');
      setUnit('unit');
      setTaxClass('Standard Tax');
    }
  };

  const commitItem = async (status: 'Active' | 'Draft') => {
    if (!name.trim() || submitting) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const created = await createCatalogEntry(session, {
        name: name.trim(),
        sku: sku.trim() || undefined,
        barcode: barcode.trim() || undefined,
        brand: brand.trim() || undefined,
        type: effectiveType,
        category,
        unit: effectiveType === 'service' ? 'service' : unit,
        costBasis: costNum,
        unitPrice: priceNum,
        wholesalePrice: wholesaleNum > 0 ? wholesaleNum : undefined,
        reorderPoint: effectiveType === 'service' ? 0 : Number.parseInt(reorderPoint, 10) || 20,
        leadTimeDays: Number.parseInt(leadTimeDays, 10) || 10,
        supplierId: supplierId || undefined,
        status,
        taxClass,
        glRevenueAccount: glAccount,
        billingModel,
        description: description.trim() || undefined,
        initialBranchId: initialBranch || undefined,
        initialQty:
          effectiveType === 'service' || effectiveType === 'bundle'
            ? 0
            : Number.parseInt(initialQty, 10) || 0,
        channelFlags: {
          posCheckout,
          b2bPortal,
          trackSerialLot,
          allowBackorder,
        },
        fulfillmentRules: {
          requireWorkOrderNotes,
          allowBundleInclusion,
          autoDeductBom,
          hideFromPos,
          lowStockPoAlert,
        },
        serviceDurationMins:
          effectiveType === 'service' ? Number.parseInt(durationMins, 10) || 30 : undefined,
        slaTier: effectiveType === 'service' ? slaTier : undefined,
        serviceConfig:
          effectiveType === 'service'
            ? {
                requiredRole,
                hubBranchId: initialBranch,
              }
            : undefined,
        bundleComponents: effectiveType === 'bundle' ? bundleRows : undefined,
        bundleAssembly: effectiveType === 'bundle' ? bundleAssembly : undefined,
        currency: state.settings.currency,
      });

      toast.success(
        status === 'Draft'
          ? `Saved ${created.sku} as draft.`
          : `Published ${created.sku} to ${organization?.name ?? 'organization'} catalog.`,
      );
      void navigate({
        to: effectiveType === 'service' ? '/services/$serviceId' : '/items/$itemId',
        params: effectiveType === 'service' ? { serviceId: created.id } : { itemId: created.id },
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to save catalog entry.');
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const publishLabel =
    effectiveType === 'service'
      ? 'Publish Service'
      : effectiveType === 'bundle'
        ? 'Publish Bundle'
        : effectiveType === 'raw_material'
          ? 'Register Material'
          : 'Publish to Catalog';

  if (!canCreateItem) {
    return (
      <AccessDeniedState
        title="Create Item Restricted"
        description="You do not have permission to register new catalog items, raw materials, services, or bundles. Please contact an organization administrator."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon-sm" render={<Link to="/items" />}>
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Link to="/items" className="hover:text-foreground">
                Items & Services
              </Link>
              <span>/</span>
              <span className="font-mono text-foreground">{sku.trim() || 'NEW-ENTRY'}</span>
            </div>
            <h2 className="font-headline text-2xl font-bold tracking-tight">
              Create Catalog Entry
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 text-xs gap-1.5"
            disabled={!name.trim() || submitting}
            onClick={() => void commitItem('Draft')}
          >
            {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
            <span>Save Draft</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-[4px] h-8 text-xs gap-1.5"
            disabled={!name.trim() || submitting}
            onClick={() => void commitItem('Active')}
          >
            {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
            <span>{publishLabel}</span>
          </Button>
        </div>
      </div>

      {submitError ? (
        <div className="px-4 py-3 rounded-[6px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs flex items-center gap-2">
          <AlertCircle className="size-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      ) : null}

      {/* Entry Type Switcher */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            { id: 'physical', title: 'Physical Item', desc: 'Tracked SKU & variants', icon: Box },
            { id: 'service', title: 'Service', desc: 'SLA & fulfillment labor', icon: Wrench },
            { id: 'bundle', title: 'Bundle / Kit', desc: 'Multi-SKU assembly', icon: Layers },
            {
              id: 'raw_material',
              title: 'Raw Material',
              desc: 'Fabric bolts & BOM trim',
              icon: PackagePlus,
            },
          ] as const
        ).map((card) => {
          const Icon = card.icon;
          const active = itemType === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleTypeSelect(card.id)}
              className={cn(
                'p-3.5 rounded-[6px] border text-left transition-colors',
                active
                  ? 'bg-secondary border-primary text-foreground'
                  : 'bg-card border-border text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className={cn('size-4 mb-2', active && 'text-primary')} />
              <div className="text-xs font-semibold text-foreground">{card.title}</div>
              <div className="text-[11px] text-muted-foreground">{card.desc}</div>
            </button>
          );
        })}
      </div>

      {itemType === 'physical' ? (
        <div className="bg-card border border-border rounded-[6px] p-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-muted-foreground">
            Physical Item Usage Mode:
          </span>
          <div className="flex items-center gap-2">
            {(
              [
                { id: 'sellable', label: 'Sellable Finished Good' },
                { id: 'raw-material', label: 'Raw Material / Component' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPhysicalUsage(opt.id)}
                className={cn(
                  'px-3 py-1.5 rounded-[4px] border text-xs font-medium transition-colors',
                  physicalUsage === opt.id
                    ? 'bg-secondary border-primary text-foreground'
                    : 'bg-surface-subtle border-border text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Form Column */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void commitItem('Active');
          }}
          className="lg:col-span-8 flex flex-col gap-5"
        >
          {/* Section 1: Identity */}
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <h3 className="text-sm font-semibold border-b border-border pb-2.5">
              {effectiveType === 'service'
                ? 'Service Identity & Scope'
                : effectiveType === 'bundle'
                  ? 'Bundle Identity & Merchandising'
                  : effectiveType === 'raw_material'
                    ? 'Material Identity & Sourcing'
                    : 'Core Identity & Classification'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">
                  {effectiveType === 'service' ? 'Service Name *' : 'Catalog Item Name *'}
                </Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    effectiveType === 'service'
                      ? 'e.g. Bespoke Garment Pressing & Cedar Finish'
                      : effectiveType === 'bundle'
                        ? 'e.g. Executive Travel Capsule Kit'
                        : effectiveType === 'raw_material'
                          ? 'e.g. 16oz Organic Waxed Canvas Bolt'
                          : 'e.g. Cashmere Ribbed Beanie'
                  }
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">SKU / Internal Code</Label>
                <Input
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="e.g. CSH-BNE-CHR"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {effectiveType === 'raw_material' ? 'Vendor Part Number' : 'UPC-A / Barcode'}
                </Label>
                <Input
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Category</Label>
                <Select value={category} onValueChange={(v) => v && setCategory(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Apparel">Apparel</SelectItem>
                    <SelectItem value="Textiles & Bags">Textiles & Bags</SelectItem>
                    <SelectItem value="Textiles & Raw Materials">
                      Textiles & Raw Materials
                    </SelectItem>
                    <SelectItem value="Homeware & Lighting">Homeware & Lighting</SelectItem>
                    <SelectItem value="Footwear">Footwear</SelectItem>
                    <SelectItem value="Fulfillment Services">Fulfillment Services</SelectItem>
                    <SelectItem value="Bundles & Kits">Bundles & Kits</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {effectiveType === 'raw_material'
                    ? 'Primary Mill / Supplier'
                    : 'Brand / Primary Supplier'}
                </Label>
                <Select
                  value={supplierId}
                  onValueChange={(v) => v && setSupplierId(v)}
                  disabled={refLoading || suppliers.length === 0}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue
                      placeholder={
                        refLoading
                          ? 'Loading suppliers...'
                          : suppliers.length === 0
                            ? 'No suppliers available'
                            : 'Select supplier'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((sup) => (
                      <SelectItem key={sup.id} value={sup.id}>
                        {sup.code ? `${sup.code} — ${sup.name}` : sup.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Invoice & Specification Description</Label>
                <Textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Material composition, handling specs, or customer invoice description..."
                  className="rounded-[4px] text-xs"
                />
              </div>
            </div>
          </section>

          {/* Bundle Included SKUs Section */}
          {effectiveType === 'bundle' ? (
            <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2.5">
                <div>
                  <h3 className="text-sm font-semibold">Included SKUs & Services</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Components automatically compute bundle cost and limiting branch stock
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Select
                    value={addCompId}
                    onValueChange={(v) => v && setAddCompId(v)}
                    disabled={existingItems.filter((i) => i.type !== 'bundle').length === 0}
                  >
                    <SelectTrigger className="h-8 w-52 rounded-[4px] text-xs">
                      <SelectValue placeholder="Select component SKU..." />
                    </SelectTrigger>
                    <SelectContent>
                      {existingItems
                        .filter((i) => i.type !== 'bundle')
                        .map((i) => (
                          <SelectItem key={i.id} value={i.id}>
                            {i.sku} — {i.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!addCompId}
                    className="h-8 rounded-[4px] text-xs gap-1"
                    onClick={() => {
                      if (!addCompId) return;
                      if (bundleRows.some((r) => r.itemId === addCompId)) {
                        setBundleRows((prev) =>
                          prev.map((r) =>
                            r.itemId === addCompId ? { ...r, quantity: r.quantity + 1 } : r,
                          ),
                        );
                      } else {
                        setBundleRows((prev) => [...prev, { itemId: addCompId, quantity: 1 }]);
                      }
                    }}
                  >
                    <Plus className="size-3.5" /> Add Component
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                {bundleRows.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">
                    Select one or more catalog SKUs above to compose this bundle.
                  </p>
                ) : null}
                {bundleRows.map((row) => {
                  const comp = existingItems.find((i) => i.id === row.itemId);
                  if (!comp) return null;
                  return (
                    <div
                      key={row.itemId}
                      className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-[4px] bg-surface-subtle border border-border text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{comp.name}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {comp.sku} · Cost{' '}
                          {formatCurrency(comp.costBasis, state.settings.currency)} · Retail{' '}
                          {formatCurrency(comp.unitPrice, state.settings.currency)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={(e) => {
                            const val = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                            setBundleRows((prev) =>
                              prev.map((r) =>
                                r.itemId === row.itemId ? { ...r, quantity: val } : r,
                              ),
                            );
                          }}
                          className="w-16 h-7 rounded-[4px] font-mono text-xs text-right"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() =>
                            setBundleRows((prev) => prev.filter((r) => r.itemId !== row.itemId))
                          }
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                {(
                  [
                    {
                      id: 'virtual',
                      title: 'Virtual Kit (Explode on Pick)',
                      desc: 'Deduct component SKUs individually upon order pack',
                    },
                    {
                      id: 'physical',
                      title: 'Pre-Assembled Physical Kit',
                      desc: 'Track kit bin inventory separately at branch level',
                    },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setBundleAssembly(mode.id)}
                    className={cn(
                      'p-3 rounded-[4px] border text-left text-xs transition-colors',
                      bundleAssembly === mode.id
                        ? 'bg-secondary border-primary text-foreground'
                        : 'bg-surface-subtle border-border text-muted-foreground',
                    )}
                  >
                    <div className="font-semibold text-foreground">{mode.title}</div>
                    <div className="text-[11px] mt-0.5">{mode.desc}</div>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {/* Section 2: Pricing & GL */}
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <h3 className="text-sm font-semibold border-b border-border pb-2.5">
              {effectiveType === 'service'
                ? 'Billing, Rate & Tax Configuration'
                : effectiveType === 'raw_material'
                  ? 'Procurement Cost & GL Asset Mapping'
                  : 'Pricing, Tax & GL Account Mapping'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {effectiveType === 'service'
                    ? 'Standard Service Rate'
                    : effectiveType === 'bundle'
                      ? 'Bundle Retail Price'
                      : 'Retail Unit Price'}
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {effectiveType === 'service' ? 'B2B Partner Rate' : 'Wholesale / B2B Price'}
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {effectiveType === 'service'
                    ? 'Est. Labor Cost'
                    : effectiveType === 'bundle'
                      ? 'Combined Component Cost'
                      : 'Landed Unit Cost'}
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  readOnly={effectiveType === 'bundle'}
                  value={
                    effectiveType === 'bundle' ? String(bundleComputed.combinedCost) : costBasis
                  }
                  onChange={(e) => setCostBasis(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tax Class</Label>
                <Select value={taxClass} onValueChange={(v) => v && setTaxClass(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Standard Tax">Standard Tax</SelectItem>
                    <SelectItem value="Services Tax">Services Tax</SelectItem>
                    <SelectItem value="Tax Exempt">Tax Exempt</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">GL Revenue / Asset Account</Label>
                <Input
                  value={glAccount}
                  onChange={(e) => setGlAccount(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Billing / Unit Model</Label>
                <Input
                  value={effectiveType === 'service' ? billingModel : unit}
                  onChange={(e) =>
                    effectiveType === 'service'
                      ? setBillingModel(e.target.value)
                      : setUnit(e.target.value)
                  }
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>
          </section>

          {/* Section 3: Fulfillment / Inventory Rules */}
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <h3 className="text-sm font-semibold border-b border-border pb-2.5">
              {effectiveType === 'service'
                ? 'Fulfillment SLA & Channel Controls'
                : effectiveType === 'raw_material'
                  ? 'Warehouse & BOM Controls'
                  : 'Inventory Thresholds & Channel Controls'}
            </h3>

            {effectiveType === 'service' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Primary Service Hub</Label>
                  <Select
                    value={initialBranch}
                    onValueChange={(v) => v && setInitialBranch(v)}
                    disabled={refLoading || branches.length === 0}
                  >
                    <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                      <SelectValue
                        placeholder={refLoading ? 'Loading locations...' : 'Select branch'}
                      />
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
                <div className="space-y-1.5">
                  <Label className="text-xs">Turnaround SLA (mins)</Label>
                  <Input
                    type="number"
                    value={durationMins}
                    onChange={(e) => setDurationMins(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Required Staff Role</Label>
                  <Input
                    value={requiredRole}
                    onChange={(e) => setRequiredRole(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Primary Branch</Label>
                  <Select
                    value={initialBranch}
                    onValueChange={(v) => v && setInitialBranch(v)}
                    disabled={refLoading || branches.length === 0}
                  >
                    <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                      <SelectValue
                        placeholder={refLoading ? 'Loading locations...' : 'Select branch'}
                      />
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
                <div className="space-y-1.5">
                  <Label className="text-xs">Opening Stock</Label>
                  <Input
                    type="number"
                    readOnly={effectiveType === 'bundle'}
                    value={
                      effectiveType === 'bundle' ? String(bundleComputed.limitingStock) : initialQty
                    }
                    onChange={(e) => setInitialQty(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Reorder Point</Label>
                  <Input
                    type="number"
                    value={reorderPoint}
                    onChange={(e) => setReorderPoint(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Lead Time (days)</Label>
                  <Input
                    type="number"
                    value={leadTimeDays}
                    onChange={(e) => setLeadTimeDays(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
              <Label
                htmlFor="flag-pos"
                className="flex items-center gap-2.5 p-2.5 rounded-[4px] bg-surface-subtle border border-border cursor-pointer"
              >
                <Checkbox
                  id="flag-pos"
                  checked={posCheckout}
                  onCheckedChange={(v) => setPosCheckout(Boolean(v))}
                />
                <span className="text-xs">Enable on Retail POS & Storefront</span>
              </Label>
              <Label
                htmlFor="flag-b2b"
                className="flex items-center gap-2.5 p-2.5 rounded-[4px] bg-surface-subtle border border-border cursor-pointer"
              >
                <Checkbox
                  id="flag-b2b"
                  checked={b2bPortal}
                  onCheckedChange={(v) => setB2bPortal(Boolean(v))}
                />
                <span className="text-xs">Publish to Wholesale B2B Portal</span>
              </Label>
              {effectiveType === 'raw_material' ? (
                <>
                  <Label
                    htmlFor="flag-bom"
                    className="flex items-center gap-2.5 p-2.5 rounded-[4px] bg-surface-subtle border border-border cursor-pointer"
                  >
                    <Checkbox
                      id="flag-bom"
                      checked={autoDeductBom}
                      onCheckedChange={(v) => setAutoDeductBom(Boolean(v))}
                    />
                    <span className="text-xs">Auto-deduct on BOM assembly</span>
                  </Label>
                  <Label
                    htmlFor="flag-hide-pos"
                    className="flex items-center gap-2.5 p-2.5 rounded-[4px] bg-surface-subtle border border-border cursor-pointer"
                  >
                    <Checkbox
                      id="flag-hide-pos"
                      checked={hideFromPos}
                      onCheckedChange={(v) => setHideFromPos(Boolean(v))}
                    />
                    <span className="text-xs">Hide internal raw material from POS</span>
                  </Label>
                </>
              ) : (
                <>
                  <Label
                    htmlFor="flag-serial"
                    className="flex items-center gap-2.5 p-2.5 rounded-[4px] bg-surface-subtle border border-border cursor-pointer"
                  >
                    <Checkbox
                      id="flag-serial"
                      checked={effectiveType === 'service' ? requireWorkOrderNotes : trackSerialLot}
                      onCheckedChange={(v) =>
                        effectiveType === 'service'
                          ? setRequireWorkOrderNotes(Boolean(v))
                          : setTrackSerialLot(Boolean(v))
                      }
                    />
                    <span className="text-xs">
                      {effectiveType === 'service'
                        ? 'Require work-order notes at checkout'
                        : 'Track batch / dye-lot numbers'}
                    </span>
                  </Label>
                  <Label
                    htmlFor="flag-backorder"
                    className="flex items-center gap-2.5 p-2.5 rounded-[4px] bg-surface-subtle border border-border cursor-pointer"
                  >
                    <Checkbox
                      id="flag-backorder"
                      checked={effectiveType === 'service' ? allowBundleInclusion : allowBackorder}
                      onCheckedChange={(v) =>
                        effectiveType === 'service'
                          ? setAllowBundleInclusion(Boolean(v))
                          : setAllowBackorder(Boolean(v))
                      }
                    />
                    <span className="text-xs">
                      {effectiveType === 'service'
                        ? 'Allow inclusion in merchandising bundles'
                        : 'Allow B2B backorders when depleted'}
                    </span>
                  </Label>
                </>
              )}
            </div>
          </section>
        </form>

        {/* Sticky Live Summary Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 bg-card border border-border rounded-[6px] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <span className="font-mono text-[11px] text-primary font-semibold">
                {sku.trim() || 'AUTO-SKU'}
              </span>
              <h3 className="text-sm font-semibold mt-0.5 truncate">
                {name.trim() || 'Untitled Catalog Entry'}
              </h3>
              <p className="text-[11px] text-muted-foreground">
                {category} · {brand}
              </p>
            </div>
            <StatusBadge label="Draft" />
          </div>

          <div className="space-y-2 text-xs">
            {effectiveType === 'bundle' ? (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Standalone Sum</span>
                <span className="font-mono line-through text-muted-foreground tabular-nums">
                  {formatCurrency(bundleComputed.standaloneTotal, state.settings.currency)}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {effectiveType === 'service' ? 'Standard Fee' : 'Retail Price'}
              </span>
              <span className="font-mono font-bold tabular-nums">
                {formatCurrency(priceNum, state.settings.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Wholesale / B2B</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(wholesaleNum, state.settings.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Unit Cost Basis</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(costNum, state.settings.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="font-medium">Gross Margin</span>
              <span className="font-mono font-bold text-status-success-fg tabular-nums">
                {liveMargin}%
              </span>
            </div>
            {effectiveType === 'bundle' ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Customer Savings</span>
                  <span className="font-mono font-semibold text-primary tabular-nums">
                    {formatCurrency(bundleSavings, state.settings.currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Build Limit (All Branches)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {bundleComputed.limitingStock} kits
                  </span>
                </div>
              </>
            ) : null}
          </div>

          <div className="p-3 rounded-[4px] bg-surface-subtle border border-border space-y-1.5 text-[11px]">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <CheckCircle2
                className={cn(
                  'size-3.5',
                  name.trim() ? 'text-status-success' : 'text-muted-foreground',
                )}
              />
              <span>Catalog name {name.trim() ? 'verified' : 'required'}</span>
            </div>
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <CheckCircle2 className="size-3.5 text-status-success" />
              <span>Tax & GL mapped ({taxClass})</span>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              className="w-full rounded-[4px] gap-1.5"
              disabled={!name.trim() || submitting}
              onClick={() => void commitItem('Active')}
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>{publishLabel}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full rounded-[4px]"
              disabled={!name.trim() || submitting}
              onClick={() => void commitItem('Draft')}
            >
              Save as Draft
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
