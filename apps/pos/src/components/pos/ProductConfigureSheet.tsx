import { useEffect, useMemo, useState } from 'react';
import { ImageOff, Minus, Plus, ShoppingCart } from 'lucide-react';
import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import { Label } from '@scace/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import { cn, formatKsh } from '@/src/lib/utils';
import type {
  AddToCartSelection,
  Product,
  ProductAddon,
  ProductVariant,
  ScaceAddonGroup,
  ScaceAddonSelection,
} from '@/src/types/pos';

interface ProductConfigureSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  initialVariantId?: string;
  onLoadItemAddons?: (
    itemId: string,
  ) => Promise<{ addonGroups: ScaceAddonGroup[]; addons: ProductAddon[] }>;
  onConfirm: (productId: string, selection: AddToCartSelection) => Promise<void>;
}

interface AttributeAxis {
  optionId: string;
  optionName: string;
  displayType: 'SELECT' | 'COLOR' | 'SIZE' | 'TEXT';
  values: Array<{
    optionValueId: string;
    valueCode: string;
    valueLabel: string;
    swatchHex: string | null;
  }>;
}

function getSafeImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function ProductConfigureSheet({
  open,
  onOpenChange,
  product,
  initialVariantId,
  onLoadItemAddons,
  onConfirm,
}: ProductConfigureSheetProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [remoteAddonGroups, setRemoteAddonGroups] = useState<ScaceAddonGroup[] | null>(null);
  const [remoteAddons, setRemoteAddons] = useState<ProductAddon[] | null>(null);
  const [loadingAddons, setLoadingAddons] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const visibleVariants = useMemo(
    () => (product?.variants ?? []).filter((v) => v.visibleInPos !== false),
    [product],
  );

  useEffect(() => {
    if (!open || !product) return;
    const preferred =
      (initialVariantId && visibleVariants.find((v) => v.id === initialVariantId)) ||
      visibleVariants.find((v) => product.isService || v.stockCount > 0) ||
      visibleVariants[0];
    setSelectedVariantId(preferred?.id);
    setSelectedAddonIds([]);
    setRemoteAddonGroups(null);
    setRemoteAddons(null);
    setQuantity(1);
    setSubmitting(false);
    setImageFailed(false);

    if (onLoadItemAddons && !product.addonGroups?.length) {
      const targetItemId = preferred?.id || product.id;
      setLoadingAddons(true);
      onLoadItemAddons(targetItemId)
        .then(async (res) => {
          if (
            res.addonGroups.length === 0 &&
            product.scaceTemplateId &&
            product.scaceTemplateId !== targetItemId
          ) {
            return onLoadItemAddons(product.scaceTemplateId);
          }
          return res;
        })
        .then((res) => {
          setRemoteAddonGroups(res.addonGroups);
          setRemoteAddons(res.addons);
        })
        .catch(() => {
          setRemoteAddonGroups([]);
          setRemoteAddons([]);
        })
        .finally(() => setLoadingAddons(false));
    }
  }, [open, product, initialVariantId, onLoadItemAddons, visibleVariants]);

  const addonGroups = useMemo(
    () => remoteAddonGroups ?? product?.addonGroups ?? [],
    [remoteAddonGroups, product],
  );
  const addons = useMemo(() => {
    if (remoteAddons && remoteAddons.length > 0) return remoteAddons;
    if (product?.addons && product.addons.length > 0) return product.addons;
    return addonGroups.flatMap((g) =>
      g.options.map((o) => ({
        id: o.addonOptionId,
        addonGroupId: g.addonGroupId,
        name: o.name,
        sku: o.sku,
        price: o.price,
      })),
    );
  }, [remoteAddons, product, addonGroups]);

  const activeVariant = useMemo(
    () => visibleVariants.find((v) => v.id === selectedVariantId) ?? visibleVariants[0] ?? null,
    [visibleVariants, selectedVariantId],
  );

  // Build grouped attribute axes when variants carry structured attribute definitions
  const attributeAxes = useMemo<AttributeAxis[]>(() => {
    if (visibleVariants.length === 0) return [];
    const hasStructured = visibleVariants.every((v) => v.attributes && v.attributes.length > 0);
    if (!hasStructured) return [];

    const axesMap = new Map<string, AttributeAxis>();
    for (const variant of visibleVariants) {
      for (const attr of variant.attributes ?? []) {
        let axis = axesMap.get(attr.optionId);
        if (!axis) {
          axis = {
            optionId: attr.optionId,
            optionName: attr.optionName,
            displayType: attr.displayType,
            values: [],
          };
          axesMap.set(attr.optionId, axis);
        }
        if (!axis.values.some((val) => val.optionValueId === attr.optionValueId)) {
          axis.values.push({
            optionValueId: attr.optionValueId,
            valueCode: attr.valueCode,
            valueLabel: attr.valueLabel,
            swatchHex: attr.swatchHex,
          });
        }
      }
    }
    return [...axesMap.values()];
  }, [visibleVariants]);

  const activeAttrSelections = useMemo(() => {
    const map = new Map<string, string>();
    for (const attr of activeVariant?.attributes ?? []) {
      map.set(attr.optionId, attr.optionValueId);
    }
    return map;
  }, [activeVariant]);

  const findMatchingVariant = (optionId: string, optionValueId: string): ProductVariant | null => {
    const desired = new Map(activeAttrSelections);
    desired.set(optionId, optionValueId);

    const exactMatch = visibleVariants.find((v) =>
      [...desired.entries()].every(([optId, valId]) =>
        v.attributes?.some((a) => a.optionId === optId && a.optionValueId === valId),
      ),
    );
    if (exactMatch) return exactMatch;

    // Fall back to first in-stock (or any) variant with the clicked value
    const candidates = visibleVariants.filter((v) =>
      v.attributes?.some((a) => a.optionId === optionId && a.optionValueId === optionValueId),
    );
    return (
      candidates.find((v) => product?.isService || v.stockCount > 0) ??
      candidates[0] ??
      null
    );
  };

  const activeImageUrl = getSafeImageUrl(activeVariant?.imageUrl ?? product?.imageUrl);

  useEffect(() => {
    setImageFailed(false);
  }, [activeImageUrl]);

  const maxStock = useMemo(() => {
    if (!product) return 0;
    if (product.isService) return 99;
    if (activeVariant) return Math.max(0, activeVariant.stockCount);
    return Math.max(0, product.stockCount);
  }, [product, activeVariant]);

  const baseUnitPrice = activeVariant ? activeVariant.unitPrice : (product?.unitPrice ?? 0);
  const addonsTotal = useMemo(
    () =>
      addons
        .filter((a) => selectedAddonIds.includes(a.id))
        .reduce((sum, a) => sum + a.price, 0),
    [addons, selectedAddonIds],
  );
  const unitPrice = baseUnitPrice + addonsTotal;
  const lineTotal = unitPrice * quantity;

  const isOutOfStock = Boolean(product && !product.isService && maxStock <= 0);

  const groupValidationError = useMemo(() => {
    for (const grp of addonGroups) {
      const selectedInGroup = grp.options.filter((o) =>
        selectedAddonIds.includes(o.addonOptionId),
      ).length;
      const minRequired = grp.required ? Math.max(1, grp.minSelections) : grp.minSelections;
      if (selectedInGroup < minRequired) {
        return `Select at least ${minRequired} option${minRequired === 1 ? '' : 's'} for ${grp.name}.`;
      }
      if (grp.maxSelections > 0 && selectedInGroup > grp.maxSelections) {
        return `Select at most ${grp.maxSelections} options for ${grp.name}.`;
      }
    }
    return '';
  }, [addonGroups, selectedAddonIds]);

  const handleToggleAddon = (addonId: string, checked: boolean, group?: ScaceAddonGroup) => {
    setSelectedAddonIds((prev) => {
      if (!checked) {
        return prev.filter((id) => id !== addonId);
      }
      if (prev.includes(addonId)) return prev;
      if (group && group.maxSelections === 1) {
        const optionIds = new Set(group.options.map((o) => o.addonOptionId));
        return [...prev.filter((id) => !optionIds.has(id)), addonId];
      }
      if (group && group.maxSelections > 1) {
        const optionIds = new Set(group.options.map((o) => o.addonOptionId));
        const currentCount = prev.filter((id) => optionIds.has(id)).length;
        if (currentCount >= group.maxSelections) {
          return prev;
        }
      }
      return [...prev, addonId];
    });
  };

  const handleSelectVariant = (variantId: string) => {
    setSelectedVariantId(variantId);
    const nextVar = visibleVariants.find((v) => v.id === variantId);
    const nextMax = product?.isService ? 99 : Math.max(1, nextVar?.stockCount ?? 1);
    setQuantity((prev) => Math.min(prev, nextMax));
  };

  const handleConfirm = async () => {
    if (!product || isOutOfStock || groupValidationError) return;
    setSubmitting(true);
    try {
      const addonSelections: ScaceAddonSelection[] = [];
      for (const grp of addonGroups) {
        for (const opt of grp.options) {
          if (selectedAddonIds.includes(opt.addonOptionId)) {
            addonSelections.push({
              addonGroupId: grp.addonGroupId,
              addonOptionId: opt.addonOptionId,
              quantity: 1,
            });
          }
        }
      }
      await onConfirm(product.id, {
        variantId: activeVariant?.id,
        addonIds: selectedAddonIds,
        addonSelections: addonSelections.length > 0 ? addonSelections : undefined,
        quantity,
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[460px] max-w-full">
        <SheetHeader>
          <SheetTitle>{product?.name ?? 'Configure Item'}</SheetTitle>
          <SheetDescription>
            {product ? `${product.category} · Base SKU ${product.sku}` : 'Select variant and addons'}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
          {/* Dynamic selected variant summary header */}
          {product && (
            <section className="flex items-center gap-3.5 pb-4 border-b border-border">
              <div className="w-16 h-16 rounded-md border border-border bg-surface-low flex items-center justify-center overflow-hidden shrink-0">
                {activeImageUrl && !imageFailed ? (
                  <img
                    src={activeImageUrl}
                    alt={activeVariant?.label ?? product.name}
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageOff className="w-5 h-5 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground truncate">
                  {activeVariant ? activeVariant.label : product.name}
                </p>
                <p className="font-mono-tabular text-[11px] text-muted-foreground truncate">
                  {activeVariant?.sku ?? product.sku}
                  {(activeVariant?.barcode ?? product.barcode)
                    ? ` · ${activeVariant?.barcode ?? product.barcode}`
                    : ''}
                </p>
                <div className="flex items-center gap-2 mt-1 text-xs">
                  <span className="font-mono-tabular font-semibold text-foreground">
                    {formatKsh(baseUnitPrice)}
                  </span>
                  {activeVariant?.priceDeltaLabel && (
                    <span className="text-[11px] text-muted-foreground">
                      · {activeVariant.priceDeltaLabel}
                    </span>
                  )}
                  <span
                    className={cn(
                      'text-[11px]',
                      isOutOfStock ? 'text-destructive font-medium' : 'text-muted-foreground',
                    )}
                  >
                    ·{' '}
                    {product.isService
                      ? 'Service'
                      : isOutOfStock
                        ? 'Out of stock'
                        : `${maxStock} in stock`}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Structured attribute-axis picker */}
          {attributeAxes.length > 0 ? (
            <div className="flex flex-col gap-4">
              {attributeAxes.map((axis) => {
                const selectedValId = activeAttrSelections.get(axis.optionId);
                return (
                  <section key={axis.optionId} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {axis.optionName}
                      </h3>
                      <span className="text-[11px] text-foreground font-medium">
                        {axis.values.find((val) => val.optionValueId === selectedValId)?.valueLabel ?? ''}
                      </span>
                    </div>
                    <div
                      className="flex flex-wrap gap-2"
                      role="radiogroup"
                      aria-label={axis.optionName}
                    >
                      {axis.values.map((val) => {
                        const isSelected = selectedValId === val.optionValueId;
                        const match = findMatchingVariant(axis.optionId, val.optionValueId);
                        const matchOutOfStock = Boolean(
                          match && product && !product.isService && match.stockCount <= 0,
                        );
                        const unavailable = !match || matchOutOfStock;

                        if (axis.displayType === 'COLOR') {
                          return (
                            <button
                              key={val.optionValueId}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              disabled={!match}
                              onClick={() => match && handleSelectVariant(match.id)}
                              className={cn(
                                'inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                                isSelected
                                  ? 'border-primary bg-primary/5 ring-1 ring-primary font-medium'
                                  : 'border-border bg-card hover:bg-surface-low',
                                matchOutOfStock && 'opacity-65',
                              )}
                            >
                              <span
                                className="w-4 h-4 rounded-full border border-border shrink-0"
                                style={{ backgroundColor: val.swatchHex || '#D1D5DB' }}
                                aria-hidden="true"
                              />
                              <span className="text-foreground">{val.valueLabel}</span>
                              {matchOutOfStock && (
                                <span className="text-[10px] text-destructive">Out</span>
                              )}
                            </button>
                          );
                        }

                        return (
                          <button
                            key={val.optionValueId}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            disabled={!match}
                            onClick={() => match && handleSelectVariant(match.id)}
                            className={cn(
                              'rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                              axis.displayType === 'SIZE' && 'min-w-[44px] font-mono-tabular text-center',
                              isSelected
                                ? 'border-primary bg-primary/5 ring-1 ring-primary text-foreground'
                                : 'border-border bg-card text-foreground hover:bg-surface-low',
                              unavailable && 'opacity-60',
                            )}
                          >
                            <span>{val.valueLabel}</span>
                            {matchOutOfStock && (
                              <span className="ml-1.5 text-[10px] text-destructive font-normal">
                                (Out)
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            visibleVariants.length > 0 && (
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Select Variant
                  </h3>
                  <span className="font-mono-tabular text-[11px] text-muted-foreground">
                    {visibleVariants.length} options
                  </span>
                </div>
                <div className="flex flex-col gap-2" role="radiogroup" aria-label="Product Variants">
                  {visibleVariants.map((variant) => {
                    const selected = activeVariant?.id === variant.id;
                    const unavailable = Boolean(product && !product.isService && variant.stockCount <= 0);
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={unavailable}
                        onClick={() => handleSelectVariant(variant.id)}
                        className={cn(
                          'w-full text-left rounded-md border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                          selected
                            ? 'border-primary bg-primary/5 ring-1 ring-primary'
                            : 'border-border bg-card hover:bg-surface-low',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground truncate">{variant.label}</p>
                          <p className="font-mono-tabular text-[11px] text-muted-foreground">
                            {variant.sku} ·{' '}
                            {product?.isService
                              ? 'Service'
                              : unavailable
                                ? 'Out of stock'
                                : `${variant.stockCount} in stock`}
                          </p>
                        </div>
                        <span className="font-mono-tabular text-xs font-semibold text-foreground whitespace-nowrap">
                          {formatKsh(variant.unitPrice)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )
          )}

          {loadingAddons ? (
            <p className="text-xs text-muted-foreground">Loading modifier options...</p>
          ) : addonGroups.length > 0 ? (
            <div className="flex flex-col gap-4">
              {addonGroups.map((group) => (
                <section key={group.addonGroupId} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.name}
                    </h3>
                    <span className="font-mono-tabular text-[11px] text-muted-foreground">
                      {group.required ? 'Required' : 'Optional'} · Max {group.maxSelections}
                    </span>
                  </div>
                  <div className="divide-y divide-border rounded-md border border-border bg-card">
                    {group.options.map((opt) => {
                      const checked = selectedAddonIds.includes(opt.addonOptionId);
                      const checkboxId = `addon-${opt.addonOptionId}`;
                      return (
                        <label
                          key={opt.addonOptionId}
                          htmlFor={checkboxId}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-surface-low/60"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Checkbox
                              id={checkboxId}
                              checked={checked}
                              onCheckedChange={(v) =>
                                handleToggleAddon(opt.addonOptionId, v === true, group)
                              }
                            />
                            <div className="min-w-0">
                              <Label
                                htmlFor={checkboxId}
                                className="text-xs font-medium text-foreground cursor-pointer block truncate"
                              >
                                {opt.name}
                              </Label>
                              {opt.sku && (
                                <span className="font-mono-tabular text-[11px] text-muted-foreground">
                                  {opt.sku}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="font-mono-tabular text-xs text-foreground whitespace-nowrap">
                            +{formatKsh(opt.price)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            addons.length > 0 && (
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Optional Addons
                  </h3>
                  <span className="font-mono-tabular text-[11px] text-muted-foreground">
                    {selectedAddonIds.length} selected
                  </span>
                </div>
                <div className="divide-y divide-border rounded-md border border-border bg-card">
                  {addons.map((addon) => {
                    const checked = selectedAddonIds.includes(addon.id);
                    const checkboxId = `addon-${addon.id}`;
                    return (
                      <label
                        key={addon.id}
                        htmlFor={checkboxId}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-surface-low/60"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Checkbox
                            id={checkboxId}
                            checked={checked}
                            onCheckedChange={(v) => handleToggleAddon(addon.id, v === true)}
                          />
                          <div className="min-w-0">
                            <Label
                              htmlFor={checkboxId}
                              className="text-xs font-medium text-foreground cursor-pointer block truncate"
                            >
                              {addon.name}
                            </Label>
                            {addon.sku && (
                              <span className="font-mono-tabular text-[11px] text-muted-foreground">
                                {addon.sku}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-mono-tabular text-xs text-foreground whitespace-nowrap">
                          +{formatKsh(addon.price)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </section>
            )
          )}

          {groupValidationError && (
            <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
              {groupValidationError}
            </p>
          )}

          <section className="flex items-center justify-between rounded-md border border-border bg-surface-low px-3.5 py-3">
            <div>
              <p className="text-xs font-medium text-foreground">Quantity</p>
              <p className="font-mono-tabular text-[11px] text-muted-foreground">
                {product?.isService ? 'Service unit' : `${maxStock} available`}
              </p>
            </div>
            <div className="inline-flex items-center border border-border rounded bg-card">
              <button
                type="button"
                aria-label="Decrease configured quantity"
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-tabular text-xs font-semibold px-3 text-foreground">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase configured quantity"
                disabled={isOutOfStock || quantity >= maxStock}
                onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        </div>

        <SheetFooter className="flex-col sm:flex-col items-stretch gap-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Unit: <span className="font-mono-tabular text-foreground">{formatKsh(unitPrice)}</span>
            </span>
            <span className="font-display text-base font-semibold text-foreground tabular-nums">
              Line Total: {formatKsh(lineTotal)}
            </span>
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isOutOfStock || submitting || Boolean(groupValidationError)}
              onClick={handleConfirm}
              className="flex-1"
            >
              <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{submitting ? 'Adding...' : 'Add to Sale'}</span>
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
