import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Textarea } from '@scace/ui/textarea';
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
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import {
  createCatalogEntry,
  fetchCatalogReferenceData,
  generateCatalogSku,
  getApiErrorMessage,
  isValidCatalogSku,
} from '@/lib/catalog-api';
import { getCategoryOptionNames } from '@/lib/categories-api';
import {
  calculateItemMarginPct,
  formatCurrency,
  formatCurrencyCodeLabel,
  getItemStock,
} from '@/lib/erp-logic';
import { KRA_ITEM_TYPE_OPTIONS, KRA_TAX_CODE_OPTIONS, type KraTaxCode } from '@/lib/kra-api';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { Branch, CatalogItem, ItemType, Supplier } from '@/types/erp';

export const Route = createFileRoute('/items/new')({
  component: CreateItemPage,
});

function makeSkuSeed(): string {
  return Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, '0');
}

function RequiredMark() {
  return (
    <span className="text-destructive font-semibold ml-0.5" aria-hidden="true">
      *
    </span>
  );
}

function AutoTag({ label = 'Auto-generated' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-[4px] border border-primary/25 bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.03em] text-primary">
      <Sparkles className="size-2.5" />
      {label}
    </span>
  );
}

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
  const [attemptedSubmit, setAttemptedSubmit] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const [itemType, setItemType] = React.useState<ItemType>('physical');
  const [physicalUsage, setPhysicalUsage] = React.useState<'sellable' | 'raw-material'>('sellable');

  const [name, setName] = React.useState('');
  const [skuSeed, setSkuSeed] = React.useState<string>(() => makeSkuSeed());
  const [manualSku, setManualSku] = React.useState('');
  const [isCustomSku, setIsCustomSku] = React.useState(false);
  const [barcode, setBarcode] = React.useState('');
  const [brand, setBrand] = React.useState(() => organization?.name || '');
  const [category, setCategory] = React.useState('Apparel');
  const [customCategory, setCustomCategory] = React.useState(false);
  const [unit, setUnit] = React.useState('unit');
  const [costBasis, setCostBasis] = React.useState('48');
  const [unitPrice, setUnitPrice] = React.useState('120');
  const [wholesalePrice, setWholesalePrice] = React.useState('92');
  const [taxClass, setTaxClass] = React.useState('Standard Tax');
  const [kraTaxCode, setKraTaxCode] = React.useState<KraTaxCode>('B');
  const [kraItemClassCode, setKraItemClassCode] = React.useState('99000000');
  const [kraItemTypeCode, setKraItemTypeCode] = React.useState('2');
  const [kraPackagingUnitCode, setKraPackagingUnitCode] = React.useState('NT');
  const [kraQuantityUnitCode, setKraQuantityUnitCode] = React.useState('U');
  const [kraOriginNationCode, setKraOriginNationCode] = React.useState('KE');
  const [glAccount, setGlAccount] = React.useState('4010 · Merchandise Revenue');
  const [glCogsAccount, setGlCogsAccount] = React.useState('5010 · Cost of Goods');
  const [billingModel, setBillingModel] = React.useState('Per Unit');
  const [reorderPoint, setReorderPoint] = React.useState('30');
  const [targetStockQty, setTargetStockQty] = React.useState('');
  const [trackExpiry, setTrackExpiry] = React.useState(false);
  const [shelfLifeDays, setShelfLifeDays] = React.useState('');
  const [expiryWarningDays, setExpiryWarningDays] = React.useState('');
  const [expiryCriticalDays, setExpiryCriticalDays] = React.useState('');
  const [lotAllocationStrategy, setLotAllocationStrategy] = React.useState<'FEFO' | 'FIFO'>('FEFO');
  const [leadTimeDays, setLeadTimeDays] = React.useState('10');
  const [supplierId, setSupplierId] = React.useState('');
  const [initialBranch, setInitialBranch] = React.useState('');
  const [initialQty, setInitialQty] = React.useState('100');
  const [description, setDescription] = React.useState('');

  // Service fields
  const [durationMins, setDurationMins] = React.useState('45');
  const [slaTier, setSlaTier] = React.useState('Same-Day Flagship SLA');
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

  const nameInputRef = React.useRef<HTMLInputElement>(null);
  const skuInputRef = React.useRef<HTMLInputElement>(null);
  const priceInputRef = React.useRef<HTMLInputElement>(null);
  const unitInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (organization?.name && !brand) {
      setBrand(organization.name);
    }
  }, [organization?.name, brand]);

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

  const categoryOptions = React.useMemo(() => {
    const names = getCategoryOptionNames(organization?.id, existingItems, effectiveType);
    if (category.trim() && !names.some((n) => n.toLowerCase() === category.trim().toLowerCase())) {
      return [category.trim(), ...names];
    }
    return names;
  }, [organization?.id, existingItems, effectiveType, category]);

  const autoGeneratedSku = React.useMemo(
    () => generateCatalogSku(effectiveType, name, skuSeed),
    [effectiveType, name, skuSeed],
  );

  const displayedSku = isCustomSku ? manualSku : autoGeneratedSku;
  const effectiveSku = (displayedSku.trim() || autoGeneratedSku).toUpperCase();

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
    effectiveType === 'bundle' ? bundleComputed.combinedCost : Number.parseFloat(costBasis);
  const priceNum = Number.parseFloat(unitPrice);
  const wholesaleNum = Number.parseFloat(wholesalePrice) || 0;
  const safeCost = Number.isFinite(costNum) && costNum >= 0 ? costNum : 0;
  const safePrice = Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0;
  const liveMargin = calculateItemMarginPct(safeCost, safePrice);
  const bundleSavings = Math.max(0, bundleComputed.standaloneTotal - safePrice);
  const openingQtyNum =
    effectiveType === 'service' || effectiveType === 'bundle'
      ? 0
      : Number.parseInt(initialQty, 10) || 0;

  const effectiveUnit = effectiveType === 'service' ? 'service' : unit.trim();
  const usageLabel =
    effectiveType === 'service'
      ? 'Non-Stocked'
      : effectiveType === 'raw_material'
        ? 'Raw Material'
        : 'Sellable';
  const trackingLabel =
    effectiveType === 'service'
      ? 'Non-Tracked'
      : effectiveType === 'bundle' && bundleAssembly === 'virtual'
        ? 'Explode on Pick'
        : 'Tracked';

  const fieldErrors = React.useMemo(() => {
    const errors: {
      name?: string;
      sku?: string;
      unitPrice?: string;
      costBasis?: string;
      unit?: string;
      branch?: string;
    } = {};

    if (!name.trim()) {
      errors.name =
        effectiveType === 'service'
          ? 'Service name is required.'
          : 'Catalog item name is required.';
    }
    if (!isValidCatalogSku(effectiveSku)) {
      errors.sku = 'Use 1–64 letters, numbers, dots, underscores, or hyphens.';
    }
    if (unitPrice.trim() === '' || !Number.isFinite(priceNum) || priceNum < 0) {
      errors.unitPrice = 'Enter a valid non-negative price.';
    }
    if (
      effectiveType !== 'bundle' &&
      costBasis.trim() !== '' &&
      (!Number.isFinite(costNum) || costNum < 0)
    ) {
      errors.costBasis = 'Enter a valid non-negative cost.';
    }
    if (effectiveType !== 'service' && !effectiveUnit) {
      errors.unit = 'Unit of measure is required.';
    }
    if (
      effectiveType !== 'service' &&
      effectiveType !== 'bundle' &&
      openingQtyNum > 0 &&
      branches.length > 0 &&
      !initialBranch
    ) {
      errors.branch = 'Select a primary branch for opening stock.';
    }
    return errors;
  }, [
    name,
    effectiveType,
    effectiveSku,
    unitPrice,
    priceNum,
    costBasis,
    costNum,
    effectiveUnit,
    openingQtyNum,
    branches.length,
    initialBranch,
  ]);

  const requiredChecks = [
    {
      label: effectiveType === 'service' ? 'Service name' : 'Catalog item name',
      ok: !fieldErrors.name,
    },
    { label: `SKU (${effectiveSku || 'invalid'})`, ok: !fieldErrors.sku },
    {
      label: effectiveType === 'service' ? 'Service rate' : 'Retail unit price',
      ok: !fieldErrors.unitPrice,
    },
    { label: `Unit (${effectiveUnit || 'missing'})`, ok: !fieldErrors.unit },
    ...(openingQtyNum > 0 &&
    effectiveType !== 'service' &&
    effectiveType !== 'bundle' &&
    branches.length > 0
      ? [{ label: 'Primary branch for opening stock', ok: !fieldErrors.branch }]
      : []),
  ];

  const missingRequiredCount = requiredChecks.filter((c) => !c.ok).length;

  const handleTypeSelect = (next: ItemType) => {
    setItemType(next);
    setCustomCategory(false);
    if (next === 'raw_material') {
      setPhysicalUsage('raw-material');
      setPosCheckout(false);
      setHideFromPos(true);
      setCategory('Textiles & Raw Materials');
      setUnit('bolt');
      setKraItemTypeCode('1');
      setGlAccount('4010 · Merchandise Revenue');
      setGlCogsAccount('5010 · Cost of Goods');
    } else if (next === 'service') {
      setPosCheckout(true);
      setHideFromPos(false);
      setCategory('Fulfillment Services');
      setUnit('service');
      setTaxClass('Services Tax');
      setKraItemTypeCode('3');
      setGlAccount('4050 · Value-Add Services Revenue');
      setGlCogsAccount('5120 · Branch Service Labor');
      setBillingModel('Per Job');
    } else if (next === 'bundle') {
      setPosCheckout(true);
      setHideFromPos(false);
      setCategory('Bundles & Kits');
      setUnit('kit');
      setKraItemTypeCode('2');
      setGlAccount('4010 · Merchandise Revenue');
      setGlCogsAccount('5010 · Cost of Goods');
      if (bundleComputed.standaloneTotal > 0) {
        setUnitPrice(String(Math.max(100, Math.round(bundleComputed.standaloneTotal * 0.85))));
      }
    } else {
      setPhysicalUsage('sellable');
      setPosCheckout(true);
      setHideFromPos(false);
      setCategory('Apparel');
      setUnit('unit');
      setTaxClass('Standard Tax');
      setKraItemTypeCode('2');
      setGlAccount('4010 · Merchandise Revenue');
      setGlCogsAccount('5010 · Cost of Goods');
    }
  };

  const handleSkuChange = (nextVal: string) => {
    setManualSku(nextVal);
    setIsCustomSku(true);
  };

  const handleResetToAutoSku = () => {
    setManualSku('');
    setIsCustomSku(false);
  };

  const handleRegenerateSku = () => {
    setSkuSeed(makeSkuSeed());
    setManualSku('');
    setIsCustomSku(false);
  };

  const commitItem = async (status: 'Active' | 'Draft') => {
    if (submitting) return;
    setAttemptedSubmit(true);
    setSubmitError(null);

    if (Object.keys(fieldErrors).length > 0) {
      const firstError =
        fieldErrors.name ??
        fieldErrors.sku ??
        fieldErrors.unitPrice ??
        fieldErrors.unit ??
        fieldErrors.costBasis ??
        fieldErrors.branch ??
        'Please complete all required fields.';
      setSubmitError(firstError);
      toast.error(firstError);
      if (fieldErrors.name) nameInputRef.current?.focus();
      else if (fieldErrors.sku) skuInputRef.current?.focus();
      else if (fieldErrors.unitPrice) priceInputRef.current?.focus();
      else if (fieldErrors.unit) unitInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const created = await createCatalogEntry(session, {
        name: name.trim(),
        sku: effectiveSku,
        barcode: barcode.trim() || undefined,
        brand: brand.trim() || undefined,
        type: effectiveType,
        category: category.trim() || 'Apparel',
        unit: effectiveUnit,
        costBasis: safeCost,
        unitPrice: safePrice,
        wholesalePrice: wholesaleNum > 0 ? wholesaleNum : undefined,
        reorderPoint: effectiveType === 'service' ? 0 : Number.parseInt(reorderPoint, 10) || 20,
        targetStockQty:
          effectiveType === 'service' || !targetStockQty.trim()
            ? null
            : Math.max(0, Number.parseInt(targetStockQty, 10) || 0),
        trackExpiry: effectiveType === 'service' ? false : trackExpiry,
        shelfLifeDays:
          trackExpiry && shelfLifeDays.trim()
            ? Math.max(1, Number.parseInt(shelfLifeDays, 10) || 1)
            : null,
        expiryWarningDays:
          trackExpiry && expiryWarningDays.trim()
            ? Math.max(0, Number.parseInt(expiryWarningDays, 10) || 0)
            : null,
        expiryCriticalDays:
          trackExpiry && expiryCriticalDays.trim()
            ? Math.max(0, Number.parseInt(expiryCriticalDays, 10) || 0)
            : null,
        lotAllocationStrategy,
        leadTimeDays: Number.parseInt(leadTimeDays, 10) || 10,
        supplierId: supplierId || undefined,
        status,
        taxClass,
        kraTaxCode,
        kraItemClassCode: kraItemClassCode.trim() || null,
        kraItemTypeCode: kraItemTypeCode.trim() || null,
        kraPackagingUnitCode: kraPackagingUnitCode.trim().toUpperCase() || null,
        kraQuantityUnitCode: kraQuantityUnitCode.trim().toUpperCase() || null,
        kraOriginNationCode: kraOriginNationCode.trim().toUpperCase() || null,
        glRevenueAccount: glAccount.trim() || undefined,
        glCogsAccount: glCogsAccount.trim() || undefined,
        billingModel,
        description: description.trim() || undefined,
        initialBranchId: initialBranch || undefined,
        initialQty: openingQtyNum,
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
        slaTier:
          effectiveType === 'service' ? slaTier.trim() || 'Same-Day Flagship SLA' : undefined,
        serviceConfig:
          effectiveType === 'service'
            ? {
                requiredRole: requiredRole.trim() || 'Fulfillment Lead',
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
                Items &amp; Services
              </Link>
              <span>/</span>
              <span className="font-mono text-primary font-semibold">{effectiveSku}</span>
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
            disabled={submitting}
            onClick={() => void commitItem('Draft')}
          >
            {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
            <span>Save Draft</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-[4px] h-8 text-xs gap-1.5"
            disabled={submitting}
            onClick={() => void commitItem('Active')}
          >
            {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
            <span>{publishLabel}</span>
          </Button>
        </div>
      </div>

      {/* Required & Auto-Generated Field Legend */}
      <div className="rounded-[6px] border border-border bg-surface-subtle px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
          <span>
            Fields marked with <RequiredMark /> are{' '}
            <strong className="text-foreground">required</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AutoTag label="Auto-generated" />
            <span>Pre-filled system values you can inspect or customize</span>
          </span>
        </div>
        {missingRequiredCount > 0 ? (
          <span className="text-[11px] font-medium text-status-warning-fg tabular-nums">
            {missingRequiredCount} required {missingRequiredCount === 1 ? 'field' : 'fields'}{' '}
            remaining
          </span>
        ) : (
          <span className="text-[11px] font-medium text-status-success-fg inline-flex items-center gap-1">
            <CheckCircle2 className="size-3.5" />
            Ready to save
          </span>
        )}
      </div>

      {submitError ? (
        <div
          role="alert"
          className="px-4 py-3 rounded-[6px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs flex items-center gap-2"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      ) : null}

      {/* Entry Type Switcher */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            { id: 'physical', title: 'Physical Item', desc: 'Tracked SKU & inventory', icon: Box },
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
                onClick={() => {
                  setPhysicalUsage(opt.id);
                  if (opt.id === 'raw-material') {
                    setPosCheckout(false);
                    setHideFromPos(true);
                  } else {
                    setPosCheckout(true);
                    setHideFromPos(false);
                  }
                }}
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
          noValidate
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
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="item-name-input" className="text-xs font-medium">
                    {effectiveType === 'service' ? 'Service Name' : 'Catalog Item Name'}
                    <RequiredMark />
                  </Label>
                  <span className="text-[10px] font-medium uppercase tracking-wide text-destructive">
                    Required
                  </span>
                </div>
                <Input
                  ref={nameInputRef}
                  id="item-name-input"
                  required
                  aria-required="true"
                  aria-invalid={attemptedSubmit && Boolean(fieldErrors.name)}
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
                  className={cn(
                    'h-9 rounded-[4px] text-xs',
                    attemptedSubmit && fieldErrors.name
                      ? 'border-destructive focus-visible:ring-destructive/30'
                      : !name.trim()
                        ? 'border-status-warning/60 bg-status-warning-bg/20'
                        : '',
                  )}
                />
                {attemptedSubmit && fieldErrors.name ? (
                  <p className="text-[11px] text-destructive">{fieldErrors.name}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="item-sku-input" className="text-xs font-medium">
                    SKU / Internal Code
                    <RequiredMark />
                  </Label>
                  <AutoTag label={isCustomSku ? 'Custom SKU' : 'Auto-generated'} />
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    ref={skuInputRef}
                    id="item-sku-input"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.sku)}
                    value={displayedSku}
                    onChange={(e) => handleSkuChange(e.target.value)}
                    placeholder="e.g. CSH-BNE-CHR"
                    className={cn(
                      'h-9 rounded-[4px] font-mono text-xs uppercase',
                      !isCustomSku && 'bg-surface-subtle',
                      fieldErrors.sku && 'border-destructive focus-visible:ring-destructive/30',
                    )}
                  />
                  {isCustomSku ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      title="Reset to auto-generated SKU"
                      aria-label="Reset to auto-generated SKU"
                      className="h-9 w-9 shrink-0 rounded-[4px]"
                      onClick={handleResetToAutoSku}
                    >
                      <RotateCcw className="size-3.5" />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    title="Regenerate SKU"
                    aria-label="Regenerate SKU"
                    className="h-9 w-9 shrink-0 rounded-[4px]"
                    onClick={handleRegenerateSku}
                  >
                    <RefreshCw className="size-3.5" />
                  </Button>
                </div>
                {fieldErrors.sku ? (
                  <p className="text-[11px] text-destructive">{fieldErrors.sku}</p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    {isCustomSku
                      ? 'Using custom SKU. Reset anytime to return to auto-generated code.'
                      : 'Updates automatically from type & name. Edit directly to override.'}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="item-barcode-input" className="text-xs">
                  {effectiveType === 'raw_material' ? 'Vendor Part Number' : 'UPC-A / Barcode'}
                </Label>
                <Input
                  id="item-barcode-input"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="Optional barcode or vendor part code"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="item-category-input" className="text-xs">
                    Category
                  </Label>
                  <div className="flex items-center gap-2.5">
                    <Link
                      to="/categories"
                      className="text-[11px] font-medium text-muted-foreground hover:text-primary hover:underline"
                    >
                      Manage
                    </Link>
                    <button
                      type="button"
                      onClick={() => setCustomCategory((prev) => !prev)}
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      {customCategory ? 'Use list' : 'Custom'}
                    </button>
                  </div>
                </div>
                {customCategory ? (
                  <Input
                    id="item-category-input"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Enter custom category"
                    className="h-9 rounded-[4px] text-xs"
                  />
                ) : (
                  <Select value={category} onValueChange={(v) => v && setCategory(v)}>
                    <SelectTrigger
                      id="item-category-input"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categoryOptions.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="item-brand-input" className="text-xs">
                  Brand / Label
                </Label>
                <Input
                  id="item-brand-input"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Optional brand name"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">
                  {effectiveType === 'raw_material'
                    ? 'Primary Mill / Supplier'
                    : 'Primary Supplier'}
                </Label>
                <Select
                  value={supplierId || 'NONE'}
                  onValueChange={(v) => setSupplierId(!v || v === 'NONE' ? '' : v)}
                  disabled={refLoading}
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
                    >
                      {(() => {
                        if (!supplierId || supplierId === 'NONE') return 'No Primary Supplier';
                        const sup = suppliers.find((s) => s.id === supplierId);
                        return sup
                          ? sup.code
                            ? `${sup.code} — ${sup.name}`
                            : sup.name
                          : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No Primary Supplier</SelectItem>
                    {suppliers.map((sup) => (
                      <SelectItem key={sup.id} value={sup.id}>
                        {sup.code ? `${sup.code} — ${sup.name}` : sup.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="item-desc-input" className="text-xs">
                  Invoice &amp; Specification Description
                </Label>
                <Textarea
                  id="item-desc-input"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Material composition, handling specs, or customer invoice description..."
                  className="rounded-[4px] text-xs"
                />
              </div>
            </div>

            {/* Auto-Generated System Fields Readout */}
            <div className="rounded-[4px] border border-border bg-surface-subtle p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Auto-Generated System Fields
                </span>
                <AutoTag label="System Defaults" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div>
                  <span className="block text-[10px] text-muted-foreground">Assigned SKU</span>
                  <span className="font-mono font-semibold text-primary break-all">
                    {effectiveSku}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-muted-foreground">Usage Mode</span>
                  <span className="font-medium">{usageLabel}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-muted-foreground">Tracking</span>
                  <span className="font-medium">{trackingLabel}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-muted-foreground">Currency</span>
                  <span className="font-mono font-medium">
                    {formatCurrencyCodeLabel(state.settings.currency)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-muted-foreground">Initial Rev</span>
                  <span className="font-mono font-medium">v1</span>
                </div>
              </div>
            </div>
          </section>

          {/* Bundle Included SKUs Section */}
          {effectiveType === 'bundle' ? (
            <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2.5">
                <div>
                  <h3 className="text-sm font-semibold">Included SKUs &amp; Services</h3>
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
                      <SelectValue placeholder="Select component SKU...">
                        {(() => {
                          const selected = existingItems.find((i) => i.id === addCompId);
                          return selected ? `${selected.sku} — ${selected.name}` : undefined;
                        })()}
                      </SelectValue>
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
                <Label htmlFor="item-price-input" className="text-xs font-medium">
                  {effectiveType === 'service'
                    ? 'Standard Service Rate'
                    : effectiveType === 'bundle'
                      ? 'Bundle Retail Price'
                      : 'Retail Unit Price'}
                  <RequiredMark />
                </Label>
                <Input
                  ref={priceInputRef}
                  id="item-price-input"
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors.unitPrice)}
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  className={cn(
                    'h-9 rounded-[4px] font-mono text-xs tabular-nums',
                    fieldErrors.unitPrice && 'border-destructive focus-visible:ring-destructive/30',
                  )}
                />
                {fieldErrors.unitPrice ? (
                  <p className="text-[11px] text-destructive">{fieldErrors.unitPrice}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="item-wholesale-input" className="text-xs">
                  {effectiveType === 'service' ? 'B2B Partner Rate' : 'Wholesale / B2B Price'}
                </Label>
                <Input
                  id="item-wholesale-input"
                  type="number"
                  min={0}
                  step="0.01"
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <Label htmlFor="item-cost-input" className="text-xs">
                    {effectiveType === 'service'
                      ? 'Est. Labor Cost'
                      : effectiveType === 'bundle'
                        ? 'Combined Cost'
                        : 'Landed Unit Cost'}
                  </Label>
                  {effectiveType === 'bundle' ? <AutoTag label="Computed" /> : null}
                </div>
                <Input
                  id="item-cost-input"
                  type="number"
                  min={0}
                  step="0.01"
                  readOnly={effectiveType === 'bundle'}
                  value={
                    effectiveType === 'bundle' ? String(bundleComputed.combinedCost) : costBasis
                  }
                  onChange={(e) => setCostBasis(e.target.value)}
                  className={cn(
                    'h-9 rounded-[4px] font-mono text-xs tabular-nums',
                    effectiveType === 'bundle' && 'bg-surface-subtle text-muted-foreground',
                    fieldErrors.costBasis && 'border-destructive focus-visible:ring-destructive/30',
                  )}
                />
                {fieldErrors.costBasis ? (
                  <p className="text-[11px] text-destructive">{fieldErrors.costBasis}</p>
                ) : null}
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
                <Label htmlFor="item-gl-rev-input" className="text-xs">
                  GL Revenue / Asset Account
                </Label>
                <Input
                  id="item-gl-rev-input"
                  value={glAccount}
                  onChange={(e) => setGlAccount(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="item-gl-cogs-input" className="text-xs">
                  {effectiveType === 'service' ? 'Labor Cost GL Account' : 'GL COGS Account'}
                </Label>
                <Input
                  id="item-gl-cogs-input"
                  value={glCogsAccount}
                  onChange={(e) => setGlCogsAccount(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-3">
                <div className="flex items-center justify-between gap-2 max-w-xs">
                  <Label htmlFor="item-unit-input" className="text-xs font-medium">
                    {effectiveType === 'service' ? 'Billing Model' : 'Unit of Measure'}
                    {effectiveType !== 'service' ? <RequiredMark /> : null}
                  </Label>
                  {effectiveType === 'service' ? <AutoTag label="Unit: service" /> : null}
                </div>
                <Input
                  ref={unitInputRef}
                  id="item-unit-input"
                  required={effectiveType !== 'service'}
                  value={effectiveType === 'service' ? billingModel : unit}
                  onChange={(e) =>
                    effectiveType === 'service'
                      ? setBillingModel(e.target.value)
                      : setUnit(e.target.value)
                  }
                  placeholder={effectiveType === 'service' ? 'Per Job / Hourly' : 'unit, bolt, kit'}
                  className={cn(
                    'h-9 rounded-[4px] text-xs max-w-xs',
                    effectiveType !== 'service' &&
                      fieldErrors.unit &&
                      'border-destructive focus-visible:ring-destructive/30',
                  )}
                />
                {effectiveType !== 'service' && fieldErrors.unit ? (
                  <p className="text-[11px] text-destructive">{fieldErrors.unit}</p>
                ) : null}
              </div>

              <div className="sm:col-span-3 pt-3 border-t border-border space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold">KRA eTIMS Tax Classification</span>
                  <span className="text-[11px] text-muted-foreground">
                    Used when KRA eTIMS compliance is active for this organization
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="item-kra-tax-code" className="text-xs">
                      KRA Tax Code
                    </Label>
                    <Select
                      value={kraTaxCode}
                      onValueChange={(v) => v && setKraTaxCode(v as KraTaxCode)}
                    >
                      <SelectTrigger
                        id="item-kra-tax-code"
                        className="h-9 rounded-[4px] text-xs w-full"
                      >
                        <SelectValue>
                          {KRA_TAX_CODE_OPTIONS.find((opt) => opt.value === kraTaxCode)?.label ??
                            kraTaxCode}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {KRA_TAX_CODE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="item-kra-item-type" className="text-xs">
                      KRA Item Type
                    </Label>
                    <Select
                      value={kraItemTypeCode}
                      onValueChange={(v) => v && setKraItemTypeCode(v)}
                    >
                      <SelectTrigger
                        id="item-kra-item-type"
                        className="h-9 rounded-[4px] text-xs w-full"
                      >
                        <SelectValue>
                          {KRA_ITEM_TYPE_OPTIONS.find((opt) => opt.value === kraItemTypeCode)
                            ?.label ?? kraItemTypeCode}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {KRA_ITEM_TYPE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="item-kra-class-code" className="text-xs">
                      Item Classification Code
                    </Label>
                    <Input
                      id="item-kra-class-code"
                      value={kraItemClassCode}
                      onChange={(e) => setKraItemClassCode(e.target.value)}
                      placeholder="99000000"
                      className="h-9 rounded-[4px] font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="item-kra-pkg-unit" className="text-xs">
                      Packaging Unit Code
                    </Label>
                    <Input
                      id="item-kra-pkg-unit"
                      value={kraPackagingUnitCode}
                      onChange={(e) => setKraPackagingUnitCode(e.target.value.toUpperCase())}
                      placeholder="NT"
                      className="h-9 rounded-[4px] font-mono text-xs uppercase"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="item-kra-qty-unit" className="text-xs">
                      Quantity Unit Code
                    </Label>
                    <Input
                      id="item-kra-qty-unit"
                      value={kraQuantityUnitCode}
                      onChange={(e) => setKraQuantityUnitCode(e.target.value.toUpperCase())}
                      placeholder="U"
                      className="h-9 rounded-[4px] font-mono text-xs uppercase"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="item-kra-origin" className="text-xs">
                      Origin Nation (ISO-2)
                    </Label>
                    <Input
                      id="item-kra-origin"
                      maxLength={4}
                      value={kraOriginNationCode}
                      onChange={(e) => setKraOriginNationCode(e.target.value.toUpperCase())}
                      placeholder="KE"
                      className="h-9 rounded-[4px] font-mono text-xs uppercase"
                    />
                  </div>
                </div>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                      >
                        {branches.find((b) => b.id === initialBranch)?.name}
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
                <div className="space-y-1.5">
                  <Label htmlFor="srv-sla-tier" className="text-xs">
                    SLA Tier
                  </Label>
                  <Input
                    id="srv-sla-tier"
                    value={slaTier}
                    onChange={(e) => setSlaTier(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="srv-duration" className="text-xs">
                    Turnaround SLA (mins)
                  </Label>
                  <Input
                    id="srv-duration"
                    type="number"
                    min={1}
                    value={durationMins}
                    onChange={(e) => setDurationMins(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="srv-role" className="text-xs">
                    Required Staff Role
                  </Label>
                  <Input
                    id="srv-role"
                    value={requiredRole}
                    onChange={(e) => setRequiredRole(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    Primary Branch
                    {effectiveType !== 'bundle' && openingQtyNum > 0 && branches.length > 0 ? (
                      <RequiredMark />
                    ) : null}
                  </Label>
                  <Select
                    value={initialBranch}
                    onValueChange={(v) => v && setInitialBranch(v)}
                    disabled={refLoading || branches.length === 0}
                  >
                    <SelectTrigger
                      className={cn(
                        'h-9 rounded-[4px] text-xs w-full',
                        attemptedSubmit && fieldErrors.branch && 'border-destructive',
                      )}
                    >
                      <SelectValue
                        placeholder={refLoading ? 'Loading locations...' : 'Select branch'}
                      >
                        {branches.find((b) => b.id === initialBranch)?.name}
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
                  {attemptedSubmit && fieldErrors.branch ? (
                    <p className="text-[11px] text-destructive">{fieldErrors.branch}</p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <Label htmlFor="item-opening-qty" className="text-xs">
                      Opening Stock
                    </Label>
                    {effectiveType === 'bundle' ? <AutoTag label="Computed" /> : null}
                  </div>
                  <Input
                    id="item-opening-qty"
                    type="number"
                    min={0}
                    readOnly={effectiveType === 'bundle'}
                    value={
                      effectiveType === 'bundle' ? String(bundleComputed.limitingStock) : initialQty
                    }
                    onChange={(e) => setInitialQty(e.target.value)}
                    className={cn(
                      'h-9 rounded-[4px] font-mono text-xs tabular-nums',
                      effectiveType === 'bundle' && 'bg-surface-subtle text-muted-foreground',
                    )}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="item-reorder" className="text-xs">
                    Reorder Point
                  </Label>
                  <Input
                    id="item-reorder"
                    type="number"
                    min={0}
                    value={reorderPoint}
                    onChange={(e) => setReorderPoint(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="item-lead-time" className="text-xs">
                    Lead Time (days)
                  </Label>
                  <Input
                    id="item-lead-time"
                    type="number"
                    min={0}
                    value={leadTimeDays}
                    onChange={(e) => setLeadTimeDays(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="item-target-stock" className="text-xs">
                    Target Stock Qty
                  </Label>
                  <Input
                    id="item-target-stock"
                    type="number"
                    min={0}
                    placeholder="Optional par level"
                    value={targetStockQty}
                    onChange={(e) => setTargetStockQty(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                  />
                </div>
              </div>
            )}

            {effectiveType !== 'service' && (
              <div className="pt-3 border-t border-border space-y-3">
                <Label
                  htmlFor="flag-track-expiry"
                  className="flex items-center gap-2.5 p-2.5 rounded-[4px] bg-surface-subtle border border-border cursor-pointer"
                >
                  <Checkbox
                    id="flag-track-expiry"
                    checked={trackExpiry}
                    onCheckedChange={(v) => setTrackExpiry(v === true)}
                  />
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      Track Product Expiry &amp; Near-Expiry Alerts
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Works for raw materials, produced batches, and sellable items
                    </p>
                  </div>
                </Label>
                {trackExpiry && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="item-shelf-life" className="text-xs">
                        Shelf Life (days)
                      </Label>
                      <Input
                        id="item-shelf-life"
                        type="number"
                        min={1}
                        placeholder="e.g. 14"
                        value={shelfLifeDays}
                        onChange={(e) => setShelfLifeDays(e.target.value)}
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="item-expiry-warn" className="text-xs">
                        Warn (days before)
                      </Label>
                      <Input
                        id="item-expiry-warn"
                        type="number"
                        min={0}
                        placeholder="Org default"
                        value={expiryWarningDays}
                        onChange={(e) => setExpiryWarningDays(e.target.value)}
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="item-expiry-crit" className="text-xs">
                        Critical (days before)
                      </Label>
                      <Input
                        id="item-expiry-crit"
                        type="number"
                        min={0}
                        placeholder="Org default"
                        value={expiryCriticalDays}
                        onChange={(e) => setExpiryCriticalDays(e.target.value)}
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="item-lot-strategy" className="text-xs">
                        Allocation
                      </Label>
                      <select
                        id="item-lot-strategy"
                        value={lotAllocationStrategy}
                        onChange={(e) =>
                          setLotAllocationStrategy(e.target.value as 'FEFO' | 'FIFO')
                        }
                        className="w-full h-9 px-2.5 rounded-[4px] border border-border bg-surface-base text-xs"
                      >
                        <option value="FEFO">FEFO (First Expired)</option>
                        <option value="FIFO">FIFO (First In)</option>
                      </select>
                    </div>
                  </div>
                )}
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
                  onCheckedChange={(v) => {
                    const checked = Boolean(v);
                    setPosCheckout(checked);
                    if (effectiveType === 'raw_material') {
                      setHideFromPos(!checked);
                    }
                  }}
                />
                <span className="text-xs">
                  {effectiveType === 'raw_material'
                    ? 'Sellable (allow on Retail POS & Storefront)'
                    : 'Enable on Retail POS & Storefront'}
                </span>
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
                      onCheckedChange={(v) => {
                        const checked = Boolean(v);
                        setHideFromPos(checked);
                        setPosCheckout(!checked);
                      }}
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
          <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono text-[11px] text-primary font-semibold break-all">
                  {effectiveSku}
                </span>
                {!isCustomSku ? (
                  <span className="text-[10px] text-muted-foreground">(auto)</span>
                ) : null}
              </div>
              <h3 className="text-sm font-semibold mt-0.5 truncate">
                {name.trim() || 'Untitled Catalog Entry'}
              </h3>
              <p className="text-[11px] text-muted-foreground truncate">
                {category}
                {brand.trim() ? ` · ${brand.trim()}` : ''}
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
                {formatCurrency(safePrice, state.settings.currency)}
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
                {formatCurrency(safeCost, state.settings.currency)}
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
            <p className="font-semibold text-foreground uppercase tracking-wide text-[10px] mb-1">
              Required Field Checklist
            </p>
            {requiredChecks.map((check) => (
              <div key={check.label} className="flex items-center gap-1.5 font-medium">
                {check.ok ? (
                  <CheckCircle2 className="size-3.5 text-status-success shrink-0" />
                ) : (
                  <AlertCircle className="size-3.5 text-status-warning shrink-0" />
                )}
                <span className={check.ok ? 'text-foreground' : 'text-status-warning-fg'}>
                  {check.label}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              className="w-full rounded-[4px] gap-1.5"
              disabled={submitting}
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
              disabled={submitting}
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
