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
import { Switch } from '@scace/ui/switch';
import { AlertCircle, ImageOff, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import type { AuthSession } from '@/lib/auth';
import { formatCurrency, formatCurrencyCodeLabel } from '@/lib/erp-logic';
import { uploadPublicImageAsset } from '@/lib/storage-api';
import {
  createVariantPriceBookRule,
  deleteVariantPriceBookRule,
  type EnrichedVariantRecord,
  formatDeltaSummary,
  formatPriceSourceLabel,
  getApiErrorMessage,
  getDisplayImageUrl,
  listOrgPriceBooks,
  type PriceBookOptionRecord,
  updateVariantItem,
  type VariantPriceBookRuleSummary,
} from '@/lib/variants-api';

interface VariantInspectorDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  variant: EnrichedVariantRecord | null;
  templatePriceBookRules: VariantPriceBookRuleSummary[];
  currency: string;
  session: AuthSession | null;
  canEdit: boolean;
  onSaved: () => Promise<void>;
}

function centsToMajorString(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  return (cents / 100).toFixed(2).replace(/\.00$/, '');
}

function parseOptionalCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

export function VariantInspectorDrawer({
  open,
  onOpenChange,
  variant,
  templatePriceBookRules,
  currency,
  session,
  canEdit,
  onSaved,
}: VariantInspectorDrawerProps) {
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [imageError, setImageError] = React.useState(false);
  const [uploadingImage, setUploadingImage] = React.useState(false);
  const imageInputRef = React.useRef<HTMLInputElement | null>(null);

  const [sku, setSku] = React.useState('');
  const [name, setName] = React.useState('');
  const [status, setStatus] = React.useState<'DRAFT' | 'ACTIVE'>('ACTIVE');
  const [barcode, setBarcode] = React.useState('');
  const [imageUrl, setImageUrl] = React.useState('');

  const [inheritParentPricing, setInheritParentPricing] = React.useState(true);
  const [saleOverrideMajor, setSaleOverrideMajor] = React.useState('');
  const [costOverrideMajor, setCostOverrideMajor] = React.useState('');

  const [weightGrams, setWeightGrams] = React.useState('');
  const [lengthMm, setLengthMm] = React.useState('');
  const [widthMm, setWidthMm] = React.useState('');
  const [heightMm, setHeightMm] = React.useState('');
  const [shippingClass, setShippingClass] = React.useState('');

  const [trackInventory, setTrackInventory] = React.useState(true);
  const [allowNegativeStock, setAllowNegativeStock] = React.useState(false);
  const [reorderPoint, setReorderPoint] = React.useState('');

  const [visibleInPos, setVisibleInPos] = React.useState(true);
  const [visibleInB2b, setVisibleInB2b] = React.useState(true);
  const [visibleOnline, setVisibleOnline] = React.useState(true);

  // Price book rule inline form
  const [priceBooks, setPriceBooks] = React.useState<PriceBookOptionRecord[]>([]);
  const [loadingPriceBooks, setLoadingPriceBooks] = React.useState(false);
  const [addingRule, setAddingRule] = React.useState(false);
  const [newRuleBookId, setNewRuleBookId] = React.useState('');
  const [newRuleName, setNewRuleName] = React.useState('');
  const [newRulePriceMajor, setNewRulePriceMajor] = React.useState('');
  const [newRuleMinQty, setNewRuleMinQty] = React.useState('1');
  const [ruleBusy, setRuleBusy] = React.useState(false);

  React.useEffect(() => {
    if (!variant || !open) return;
    setSku(variant.sku);
    setName(variant.name);
    setStatus(variant.status === 'DRAFT' ? 'DRAFT' : 'ACTIVE');
    setBarcode(variant.barcode ?? '');
    setImageUrl(variant.imageUrl ?? '');
    setImageError(false);

    setInheritParentPricing(variant.inheritParentPricing);
    setSaleOverrideMajor(centsToMajorString(variant.salePriceOverrideCents));
    setCostOverrideMajor(centsToMajorString(variant.costPriceOverrideCents));

    setWeightGrams(variant.weightGrams !== null ? String(variant.weightGrams) : '');
    setLengthMm(variant.lengthMm !== null ? String(variant.lengthMm) : '');
    setWidthMm(variant.widthMm !== null ? String(variant.widthMm) : '');
    setHeightMm(variant.heightMm !== null ? String(variant.heightMm) : '');
    setShippingClass(variant.shippingClass ?? '');

    setTrackInventory(variant.trackInventory);
    setAllowNegativeStock(variant.allowNegativeStock);
    setReorderPoint(variant.reorderPoint !== null ? String(variant.reorderPoint) : '');

    setVisibleInPos(variant.visibleInPos);
    setVisibleInB2b(variant.visibleInB2b);
    setVisibleOnline(variant.visibleOnline);

    setFormError(null);
    setAddingRule(false);
    setNewRuleName('');
    setNewRulePriceMajor('');
    setNewRuleMinQty('1');
  }, [variant, open]);

  React.useEffect(() => {
    if (!open || !session) return;
    let cancelled = false;
    setLoadingPriceBooks(true);
    listOrgPriceBooks(session)
      .then((books) => {
        if (cancelled) return;
        setPriceBooks(books);
        setNewRuleBookId((prev) => prev || books[0]?.id || '');
      })
      .catch(() => {
        if (!cancelled) setPriceBooks([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingPriceBooks(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, session]);

  if (!variant) return null;

  const safePreviewUrl = getDisplayImageUrl(imageUrl);
  const pricing = variant.effectivePricing;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !canEdit) return;
    if (!sku.trim() || !name.trim()) {
      setFormError('SKU and variant name are required.');
      return;
    }
    if (imageUrl.trim() && !getDisplayImageUrl(imageUrl)) {
      setFormError('Variant image must be uploaded via storage.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await updateVariantItem(session, variant.id, {
        sku: sku.trim().toUpperCase(),
        name: name.trim(),
        status,
        barcode: barcode.trim() ? barcode.trim() : null,
        imageUrl: imageUrl.trim() ? imageUrl.trim() : null,
        inheritParentPricing,
        salePriceOverrideCents: parseOptionalCents(saleOverrideMajor),
        costPriceOverrideCents: parseOptionalCents(costOverrideMajor),
        weightGrams: parseOptionalInt(weightGrams),
        lengthMm: parseOptionalInt(lengthMm),
        widthMm: parseOptionalInt(widthMm),
        heightMm: parseOptionalInt(heightMm),
        shippingClass: shippingClass.trim() ? shippingClass.trim() : null,
        trackInventory,
        allowNegativeStock,
        reorderPoint: parseOptionalInt(reorderPoint),
        visibleInPos,
        visibleInB2b,
        visibleOnline,
        expectedVersion: variant.version,
        reason: 'Variant inspector update',
      });
      await onSaved();
      toast.success(`Saved variant ${sku.trim().toUpperCase()}.`);
      onOpenChange(false);
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Failed to save variant changes.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRule = async () => {
    if (!session || !newRuleBookId || !newRuleName.trim()) {
      toast.error('Select a price book and enter a rule name.');
      return;
    }
    const priceCents = parseOptionalCents(newRulePriceMajor);
    if (priceCents === null) {
      toast.error('Enter a valid non-negative price.');
      return;
    }
    setRuleBusy(true);
    try {
      await createVariantPriceBookRule(session, newRuleBookId, {
        itemId: variant.id,
        name: newRuleName.trim(),
        pricingModel: 'FLAT',
        baseUnitPriceCents: priceCents,
        minQuantity: Math.max(1, parseOptionalInt(newRuleMinQty) ?? 1),
        isActive: true,
      });
      setAddingRule(false);
      setNewRuleName('');
      setNewRulePriceMajor('');
      setNewRuleMinQty('1');
      await onSaved();
      toast.success('Added price book rule for this variant.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to create price book rule.'));
    } finally {
      setRuleBusy(false);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!session) return;
    setRuleBusy(true);
    try {
      await deleteVariantPriceBookRule(session, ruleId);
      await onSaved();
      toast.success('Removed price book rule.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove price book rule.'));
    } finally {
      setRuleBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-headline">{variant.name}</SheetTitle>
          <SheetDescription className="font-mono text-xs">
            {variant.sku} · v{variant.version} · {formatPriceSourceLabel(pricing.salePriceSource)}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSave} className="flex flex-col gap-5 px-4 py-3 pb-6">
          {formError && (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg flex items-start gap-2"
            >
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Attribute summary */}
          {variant.variantAttributes.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs border-b border-border pb-3">
              {variant.variantAttributes.map((attr) => (
                <span
                  key={`${attr.optionId}-${attr.optionValueId}`}
                  className="inline-flex items-center gap-1.5"
                >
                  <span className="text-muted-foreground">{attr.option.name}:</span>
                  {attr.optionValue.swatchHex && (
                    <span
                      className="size-3 rounded-full border border-border inline-block"
                      style={{ backgroundColor: attr.optionValue.swatchHex }}
                    />
                  )}
                  <span className="font-medium text-foreground">{attr.optionValue.label}</span>
                </span>
              ))}
            </div>
          )}

          {/* Identity & Image */}
          <section className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Identity &amp; Media
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="var-sku" className="text-xs">
                  SKU
                </Label>
                <Input
                  id="var-sku"
                  value={sku}
                  disabled={!canEdit}
                  onChange={(e) => setSku(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="var-barcode" className="text-xs">
                  Barcode (EAN / UPC / Code128)
                </Label>
                <Input
                  id="var-barcode"
                  value={barcode}
                  disabled={!canEdit}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="Optional unique barcode"
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="var-name" className="text-xs">
                  Display Name
                </Label>
                <Input
                  id="var-name"
                  value={name}
                  disabled={!canEdit}
                  onChange={(e) => setName(e.target.value)}
                  className="h-8 text-xs rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={status}
                  disabled={!canEdit}
                  onValueChange={(v) => setStatus(v as 'DRAFT' | 'ACTIVE')}
                >
                  <SelectTrigger className="h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {({ ACTIVE: 'Active', DRAFT: 'Draft' } as Record<string, string>)[status]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="DRAFT">Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Variant Image</Label>
                <div className="flex items-center gap-3 pt-0.5">
                  <div className="size-14 rounded-[4px] border border-border bg-surface-subtle flex items-center justify-center overflow-hidden shrink-0">
                    {safePreviewUrl && !imageError ? (
                      <img
                        src={safePreviewUrl}
                        alt={name || variant.name}
                        referrerPolicy="no-referrer"
                        onError={() => setImageError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageOff className="size-4 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file || !session || !canEdit) return;
                          setUploadingImage(true);
                          setFormError(null);
                          void uploadPublicImageAsset(session, file, {
                            entityType: 'ITEM',
                            entityId: variant.id,
                            purpose: 'variant-image',
                          })
                            .then((uploaded) => {
                              setImageUrl(uploaded.assetUrl);
                              setImageError(false);
                              toast.success(
                                'Image uploaded to storage. Click Save Variant to apply.',
                              );
                            })
                            .catch((err) => {
                              setFormError(
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to upload variant image.',
                              );
                            })
                            .finally(() => setUploadingImage(false));
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!canEdit || uploadingImage || !session}
                        className="h-8 rounded-[4px] gap-1.5 text-xs"
                        onClick={() => imageInputRef.current?.click()}
                      >
                        {uploadingImage ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Upload className="size-3.5" />
                        )}
                        <span>
                          {uploadingImage
                            ? 'Uploading...'
                            : safePreviewUrl
                              ? 'Replace Image'
                              : 'Upload Image'}
                        </span>
                      </Button>
                      {safePreviewUrl && canEdit ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={uploadingImage}
                          className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                          onClick={() => {
                            setImageUrl('');
                            setImageError(false);
                          }}
                        >
                          <X className="size-3.5" />
                          <span>Remove</span>
                        </Button>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Stored in RustFS (PNG, JPEG, WEBP, GIF up to 5 MB). Shown in the ERP matrix
                      and POS picker.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Pricing Waterfall */}
          <section className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Pricing Breakdown
              </h4>
              <span className="text-[11px] font-medium text-muted-foreground">
                Source: {formatPriceSourceLabel(pricing.salePriceSource)}
              </span>
            </div>

            <div className="rounded-[4px] border border-border bg-surface-subtle divide-y divide-border text-xs">
              <div className="px-3 py-2 flex items-center justify-between">
                <span className="text-muted-foreground">Template base sale / cost</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(pricing.templateBaseSaleCents / 100, currency)} /{' '}
                  {formatCurrency(pricing.templateBaseCostCents / 100, currency)}
                </span>
              </div>
              {pricing.attributeDeltas.map((d) => (
                <div
                  key={`${d.optionId}-${d.optionValueId}`}
                  className="px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-muted-foreground truncate">
                    {d.optionName ?? 'Option'}: {d.valueLabel ?? d.valueCode ?? ''}
                    {d.source === 'TEMPLATE_OVERRIDE' ? ' (template delta)' : ''}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatDeltaSummary(d.priceDeltaCents, d.priceDeltaBps, currency)}
                  </span>
                </div>
              ))}
              <div className="px-3 py-2 flex items-center justify-between font-medium">
                <span>Calculated SKU sale / cost</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(pricing.calculatedSalePriceCents / 100, currency)} /{' '}
                  {formatCurrency(pricing.calculatedCostPriceCents / 100, currency)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <p className="text-xs font-medium">Inherit template pricing + deltas</p>
                <p className="text-[11px] text-muted-foreground">
                  Disable to manage this SKU price independently from the parent template.
                </p>
              </div>
              <Switch
                checked={inheritParentPricing}
                disabled={!canEdit}
                onCheckedChange={setInheritParentPricing}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="var-sale-ovr" className="text-xs">
                  Fixed Sale Override ({formatCurrencyCodeLabel(currency)})
                </Label>
                <Input
                  id="var-sale-ovr"
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!canEdit}
                  value={saleOverrideMajor}
                  onChange={(e) => setSaleOverrideMajor(e.target.value)}
                  placeholder={`Leave blank (${(pricing.calculatedSalePriceCents / 100).toFixed(2)})`}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="var-cost-ovr" className="text-xs">
                  Fixed Cost Override ({formatCurrencyCodeLabel(currency)})
                </Label>
                <Input
                  id="var-cost-ovr"
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!canEdit}
                  value={costOverrideMajor}
                  onChange={(e) => setCostOverrideMajor(e.target.value)}
                  placeholder={`Leave blank (${(pricing.calculatedCostPriceCents / 100).toFixed(2)})`}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
            </div>
          </section>

          {/* Price Books */}
          <section className="space-y-2.5 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Price Book Rules ({variant.priceBookRules.length})
              </h4>
              {canEdit && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-[4px] gap-1"
                  onClick={() => setAddingRule((prev) => !prev)}
                >
                  <Plus className="size-3" /> Add Rule
                </Button>
              )}
            </div>

            {addingRule && (
              <div className="p-3 rounded-[4px] border border-border bg-surface-subtle space-y-2.5">
                {loadingPriceBooks ? (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Loader2 className="size-3 animate-spin" /> Loading price books...
                  </p>
                ) : priceBooks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No active price books found for this organization.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Select
                        value={newRuleBookId}
                        onValueChange={(v) => setNewRuleBookId(v ?? '')}
                      >
                        <SelectTrigger className="h-8 text-xs rounded-[4px] bg-background">
                          <SelectValue placeholder="Select price book">
                            {(() => {
                              const pb = priceBooks.find((item) => item.id === newRuleBookId);
                              return pb ? `${pb.name} (${pb.currency})` : undefined;
                            })()}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {priceBooks.map((pb) => (
                            <SelectItem key={pb.id} value={pb.id}>
                              {pb.name} ({pb.currency})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        value={newRuleName}
                        onChange={(e) => setNewRuleName(e.target.value)}
                        placeholder="Rule name (e.g. Wholesale Q1)"
                        className="h-8 text-xs rounded-[4px] bg-background"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={newRulePriceMajor}
                        onChange={(e) => setNewRulePriceMajor(e.target.value)}
                        placeholder={`Unit price (${formatCurrencyCodeLabel(currency)})`}
                        className="h-8 text-xs font-mono rounded-[4px] bg-background"
                      />
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        value={newRuleMinQty}
                        onChange={(e) => setNewRuleMinQty(e.target.value)}
                        placeholder="Min qty"
                        className="h-8 text-xs font-mono rounded-[4px] bg-background"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setAddingRule(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        disabled={ruleBusy}
                        onClick={() => void handleCreateRule()}
                      >
                        {ruleBusy ? 'Saving...' : 'Save Rule'}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}

            {variant.priceBookRules.length === 0 && templatePriceBookRules.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No direct or inherited price book rules apply to this variant yet.
              </p>
            ) : (
              <div className="divide-y divide-border rounded-[4px] border border-border text-xs">
                {variant.priceBookRules.map((rule) => (
                  <div key={rule.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">
                        {rule.priceBookName} · {rule.name}
                      </p>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        Direct rule · Min qty {rule.minQuantity} · {rule.direction}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-semibold tabular-nums">
                        {formatCurrency(rule.baseUnitPriceCents / 100, rule.currency)}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          aria-label={`Delete ${rule.name}`}
                          disabled={ruleBusy}
                          onClick={() => void handleDeleteRule(rule.id)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {templatePriceBookRules.map((rule) => (
                  <div
                    key={`tpl-${rule.id}`}
                    className="px-3 py-2 flex items-center justify-between gap-2 bg-surface-subtle/50"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">
                        {rule.priceBookName} · {rule.name}
                      </p>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        Inherited from template · Min qty {rule.minQuantity}
                      </p>
                    </div>
                    <span className="font-mono text-muted-foreground tabular-nums shrink-0">
                      {formatCurrency(rule.baseUnitPriceCents / 100, rule.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Logistics & Dimensions */}
          <section className="space-y-3 border-t border-border pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Dimensions &amp; Shipping
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="var-weight" className="text-[11px]">
                  Weight (g)
                </Label>
                <Input
                  id="var-weight"
                  type="number"
                  min="0"
                  step="1"
                  disabled={!canEdit}
                  value={weightGrams}
                  onChange={(e) => setWeightGrams(e.target.value)}
                  placeholder="—"
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="var-length" className="text-[11px]">
                  Length (mm)
                </Label>
                <Input
                  id="var-length"
                  type="number"
                  min="0"
                  step="1"
                  disabled={!canEdit}
                  value={lengthMm}
                  onChange={(e) => setLengthMm(e.target.value)}
                  placeholder="—"
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="var-width" className="text-[11px]">
                  Width (mm)
                </Label>
                <Input
                  id="var-width"
                  type="number"
                  min="0"
                  step="1"
                  disabled={!canEdit}
                  value={widthMm}
                  onChange={(e) => setWidthMm(e.target.value)}
                  placeholder="—"
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="var-height" className="text-[11px]">
                  Height (mm)
                </Label>
                <Input
                  id="var-height"
                  type="number"
                  min="0"
                  step="1"
                  disabled={!canEdit}
                  value={heightMm}
                  onChange={(e) => setHeightMm(e.target.value)}
                  placeholder="—"
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="var-ship-class" className="text-xs">
                Shipping Class
              </Label>
              <Input
                id="var-ship-class"
                value={shippingClass}
                disabled={!canEdit}
                onChange={(e) => setShippingClass(e.target.value)}
                placeholder="e.g. STANDARD, FRAGILE, OVERSIZED"
                className="h-8 text-xs rounded-[4px]"
              />
            </div>
          </section>

          {/* Inventory & Channels */}
          <section className="space-y-3 border-t border-border pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Inventory &amp; Sales Channels
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-center justify-between py-1">
                <span>Track Inventory</span>
                <Switch
                  checked={trackInventory}
                  disabled={!canEdit}
                  onCheckedChange={setTrackInventory}
                />
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Allow Negative Stock</span>
                <Switch
                  checked={allowNegativeStock}
                  disabled={!canEdit}
                  onCheckedChange={setAllowNegativeStock}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="var-reorder" className="text-xs">
                  Reorder Point
                </Label>
                <Input
                  id="var-reorder"
                  type="number"
                  min="0"
                  step="1"
                  disabled={!canEdit}
                  value={reorderPoint}
                  onChange={(e) => setReorderPoint(e.target.value)}
                  placeholder="Org default"
                  className="h-8 text-xs font-mono rounded-[4px] max-w-[200px]"
                />
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Visible in POS</span>
                <Switch
                  checked={visibleInPos}
                  disabled={!canEdit}
                  onCheckedChange={setVisibleInPos}
                />
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Visible in B2B Portal</span>
                <Switch
                  checked={visibleInB2b}
                  disabled={!canEdit}
                  onCheckedChange={setVisibleInB2b}
                />
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Visible Online</span>
                <Switch
                  checked={visibleOnline}
                  disabled={!canEdit}
                  onCheckedChange={setVisibleOnline}
                />
              </div>
            </div>
          </section>

          <SheetFooter className="px-0 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            {canEdit && (
              <Button type="submit" size="sm" className="rounded-[4px]" disabled={saving}>
                {saving ? 'Saving...' : 'Save Variant'}
              </Button>
            )}
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
