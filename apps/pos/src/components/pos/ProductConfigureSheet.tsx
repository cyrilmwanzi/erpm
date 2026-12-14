import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, ShoppingCart } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Checkbox } from '@/src/components/ui/checkbox';
import { Label } from '@/src/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/src/components/ui/sheet';
import { cn, formatKsh } from '@/src/lib/utils';
import type {
  AddToCartSelection,
  Product,
  ProductAddon,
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

  useEffect(() => {
    if (!open || !product) return;
    const variants = product.variants ?? [];
    const preferred =
      (initialVariantId && variants.find((v) => v.id === initialVariantId)) ||
      variants.find((v) => product.isService || v.stockCount > 0) ||
      variants[0];
    setSelectedVariantId(preferred?.id);
    setSelectedAddonIds([]);
    setRemoteAddonGroups(null);
    setRemoteAddons(null);
    setQuantity(1);
    setSubmitting(false);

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
  }, [open, product, initialVariantId, onLoadItemAddons]);

  const variants = product?.variants ?? [];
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
    () => variants.find((v) => v.id === selectedVariantId) ?? variants[0] ?? null,
    [variants, selectedVariantId],
  );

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
    const nextVar = variants.find((v) => v.id === variantId);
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
          {variants.length > 0 && (
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Select Variant
                </h3>
                <span className="font-mono-tabular text-[11px] text-muted-foreground">
                  {variants.length} options
                </span>
              </div>
              <div className="flex flex-col gap-2" role="radiogroup" aria-label="Product Variants">
                {variants.map((variant) => {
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
