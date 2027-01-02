import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Switch } from '@scace/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowUpDown,
  Calculator,
  Edit3,
  ImageOff,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { VariantInspectorDrawer } from '@/components/erp/variants/VariantInspectorDrawer';
import type { AuthSession } from '@/lib/auth';
import { formatCurrency, formatCurrencyCodeLabel } from '@/lib/erp-logic';
import { cn } from '@/lib/utils';
import {
  type BulkPriceAdjustmentMode,
  bulkUpdateVariantItems,
  configureTemplateOptions,
  type EnrichedTemplateRecord,
  type EnrichedVariantRecord,
  formatPriceSourceLabel,
  generateVariantMatrix,
  getApiErrorMessage,
  getDisplayImageUrl,
  getVariantTemplateDetail,
  listVariantOptions,
  type MatrixPreviewResponse,
  previewVariantMatrix,
  promoteItemToTemplate,
  type RecalculatePricingResponse,
  recalculateTemplateVariantPricing,
  type VariantOptionRecord,
} from '@/lib/variants-api';
import type { CatalogItem } from '@/types/erp';

interface VariantMatrixStudioProps {
  item: CatalogItem;
  session: AuthSession | null;
  canEdit: boolean;
  currency: string;
  onItemChanged: () => Promise<void>;
}

type SortKey = 'sku' | 'price' | 'cost' | 'stock';

interface OptionDraftOverride {
  priceDeltaMajor: string;
  priceDeltaPct: string;
  costDeltaMajor: string;
  costDeltaPct: string;
  weightDeltaGrams: string;
}

function nullableCentsToInput(val: number | null | undefined): string {
  if (val === null || val === undefined) return '';
  return (val / 100).toFixed(2).replace(/\.00$/, '');
}

function nullableBpsToInput(val: number | null | undefined): string {
  if (val === null || val === undefined) return '';
  return (val / 100)
    .toFixed(2)
    .replace(/\.00$/, '')
    .replace(/(\.\d)0$/, '$1');
}

function inputToNullableCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? Math.round(num * 100) : null;
}

function inputToNullableBps(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? Math.round(num * 100) : null;
}

function inputToNullableInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? Math.round(num) : null;
}

function formatDimensionsSummary(v: EnrichedVariantRecord): string {
  const parts: string[] = [];
  if (v.weightGrams !== null) parts.push(`${v.weightGrams}g`);
  if (v.lengthMm !== null || v.widthMm !== null || v.heightMm !== null) {
    parts.push(`${v.lengthMm ?? '–'}×${v.widthMm ?? '–'}×${v.heightMm ?? '–'}mm`);
  }
  return parts.length > 0 ? parts.join(' · ') : '—';
}

function formatChannelsSummary(v: EnrichedVariantRecord): string {
  const active: string[] = [];
  if (v.visibleInPos) active.push('POS');
  if (v.visibleInB2b) active.push('B2B');
  if (v.visibleOnline) active.push('Online');
  return active.length > 0 ? active.join(' · ') : 'Hidden';
}

function VariantThumb({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = React.useState(false);
  const safeSrc = getDisplayImageUrl(src);
  return (
    <div className="size-8 rounded-[4px] border border-border bg-surface-subtle flex items-center justify-center overflow-hidden shrink-0">
      {safeSrc && !failed ? (
        <img
          src={safeSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <ImageOff className="size-3.5 text-muted-foreground" />
      )}
    </div>
  );
}

export function VariantMatrixStudio({
  item,
  session,
  canEdit,
  currency,
  onItemChanged,
}: VariantMatrixStudioProps) {
  const isTemplate = item.variantKind === 'TEMPLATE';

  const [loading, setLoading] = React.useState(false);
  const [template, setTemplate] = React.useState<EnrichedTemplateRecord | null>(null);
  const [orgOptions, setOrgOptions] = React.useState<VariantOptionRecord[]>([]);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Filters & sorting
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | 'ACTIVE' | 'DRAFT' | 'ARCHIVED'>(
    'ALL',
  );
  const [optionFilters, setOptionFilters] = React.useState<Record<string, string>>({});
  const [sortKey, setSortKey] = React.useState<SortKey>('sku');
  const [sortDir, setSortDir] = React.useState<'asc' | 'desc'>('asc');

  // Selection & inspector
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [inspectingVariant, setInspectingVariant] = React.useState<EnrichedVariantRecord | null>(
    null,
  );

  // Promote to template
  const [promoteOpen, setPromoteOpen] = React.useState(false);
  const [promoteSelectedOptionIds, setPromoteSelectedOptionIds] = React.useState<string[]>([]);
  const [promoting, setPromoting] = React.useState(false);

  // Configure template options & delta overrides dialog
  const [configOpen, setConfigOpen] = React.useState(false);
  const [configOptionIds, setConfigOptionIds] = React.useState<string[]>([]);
  const [configValueIds, setConfigValueIds] = React.useState<Record<string, string[]>>({});
  const [configOverrides, setConfigOverrides] = React.useState<Record<string, OptionDraftOverride>>(
    {},
  );
  const [savingConfig, setSavingConfig] = React.useState(false);

  // Matrix Generator dialog
  const [matrixOpen, setMatrixOpen] = React.useState(false);
  const [skuPattern, setSkuPattern] = React.useState('{TEMPLATE_SKU}-{VALUE_CODES}');
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [matrixPreview, setMatrixPreview] = React.useState<MatrixPreviewResponse | null>(null);
  const [matrixOverrides, setMatrixOverrides] = React.useState<
    Record<string, { sku?: string; name?: string; barcode?: string; salePriceMajor?: string }>
  >({});
  const [generating, setGenerating] = React.useState(false);

  // Recalculate from deltas dialog
  const [recalcOpen, setRecalcOpen] = React.useState(false);
  const [recalcIncludeOverrides, setRecalcIncludeOverrides] = React.useState(false);
  const [recalcLoading, setRecalcLoading] = React.useState(false);
  const [recalcPreview, setRecalcPreview] = React.useState<RecalculatePricingResponse | null>(null);

  // Bulk Edit dialog
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [bulkStatus, setBulkStatus] = React.useState<'UNCHANGED' | 'ACTIVE' | 'DRAFT'>('UNCHANGED');
  const [bulkPriceMode, setBulkPriceMode] = React.useState<'UNCHANGED' | BulkPriceAdjustmentMode>(
    'UNCHANGED',
  );
  const [bulkPriceVal, setBulkPriceVal] = React.useState('');
  const [bulkCostMode, setBulkCostMode] = React.useState<'UNCHANGED' | BulkPriceAdjustmentMode>(
    'UNCHANGED',
  );
  const [bulkCostVal, setBulkCostVal] = React.useState('');
  const [bulkShippingClass, setBulkShippingClass] = React.useState('');
  const [bulkWeightGrams, setBulkWeightGrams] = React.useState('');
  const [bulkPos, setBulkPos] = React.useState<'UNCHANGED' | 'SHOW' | 'HIDE'>('UNCHANGED');
  const [bulkB2b, setBulkB2b] = React.useState<'UNCHANGED' | 'SHOW' | 'HIDE'>('UNCHANGED');
  const [bulkOnline, setBulkOnline] = React.useState<'UNCHANGED' | 'SHOW' | 'HIDE'>('UNCHANGED');
  const [bulkSaving, setBulkSaving] = React.useState(false);

  const loadStudioData = React.useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setLoadError(null);
    try {
      const optionsPromise = listVariantOptions(session);
      if (isTemplate) {
        const [tpl, opts] = await Promise.all([
          getVariantTemplateDetail(session, item.id),
          optionsPromise,
        ]);
        setTemplate(tpl);
        setOrgOptions(opts);
        setSelectedIds((prev) => {
          const validIds = new Set(tpl.variants.map((v) => v.id));
          return new Set([...prev].filter((id) => validIds.has(id)));
        });
      } else {
        const opts = await optionsPromise;
        setOrgOptions(opts);
        setTemplate(null);
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load variant configuration.'));
    } finally {
      setLoading(false);
    }
  }, [session, item.id, isTemplate]);

  React.useEffect(() => {
    void loadStudioData();
  }, [loadStudioData]);

  const handlePromote = async () => {
    if (!session) return;
    setPromoting(true);
    try {
      await promoteItemToTemplate(session, item.id, {
        options: promoteSelectedOptionIds.map((optionId, sortOrder) => ({
          optionId,
          sortOrder,
        })),
        reason: 'Promoted to variant template in Matrix Studio',
      });
      setPromoteOpen(false);
      toast.success(`"${item.name}" is now a variant template.`);
      await onItemChanged();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to promote item to template.'));
    } finally {
      setPromoting(false);
    }
  };

  const openConfigDialog = () => {
    if (!template) return;
    const attachedIds = template.templateOptions.map((to) => to.optionId);
    const valMap: Record<string, string[]> = {};
    const ovrMap: Record<string, OptionDraftOverride> = {};

    for (const to of template.templateOptions) {
      valMap[to.optionId] = to.allowedValues.map((av) => av.optionValueId);
      for (const av of to.allowedValues) {
        ovrMap[`${to.optionId}:${av.optionValueId}`] = {
          priceDeltaMajor: nullableCentsToInput(av.priceDeltaCents),
          priceDeltaPct: nullableBpsToInput(av.priceDeltaBps),
          costDeltaMajor: nullableCentsToInput(av.costDeltaCents),
          costDeltaPct: nullableBpsToInput(av.costDeltaBps),
          weightDeltaGrams: av.weightDeltaGrams !== null ? String(av.weightDeltaGrams) : '',
        };
      }
    }

    setConfigOptionIds(attachedIds);
    setConfigValueIds(valMap);
    setConfigOverrides(ovrMap);
    setConfigOpen(true);
  };

  const handleSaveTemplateConfig = async () => {
    if (!session || !template) return;
    setSavingConfig(true);
    try {
      const optionsPayload = configOptionIds.map((optionId, sortOrder) => {
        const selectedVals = configValueIds[optionId] ?? [];
        const valueOverrides = selectedVals.map((optionValueId, vIdx) => {
          const draft = configOverrides[`${optionId}:${optionValueId}`];
          return {
            optionValueId,
            priceDeltaCents: draft ? inputToNullableCents(draft.priceDeltaMajor) : null,
            priceDeltaBps: draft ? inputToNullableBps(draft.priceDeltaPct) : null,
            costDeltaCents: draft ? inputToNullableCents(draft.costDeltaMajor) : null,
            costDeltaBps: draft ? inputToNullableBps(draft.costDeltaPct) : null,
            weightDeltaGrams: draft ? inputToNullableInt(draft.weightDeltaGrams) : null,
            sortOrder: vIdx,
          };
        });
        return {
          optionId,
          valueIds: selectedVals.length > 0 ? selectedVals : undefined,
          valueOverrides: valueOverrides.length > 0 ? valueOverrides : undefined,
          sortOrder,
        };
      });

      await configureTemplateOptions(session, template.id, optionsPayload);
      setConfigOpen(false);
      await loadStudioData();
      toast.success('Updated template options and delta overrides.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save template options.'));
    } finally {
      setSavingConfig(false);
    }
  };

  const runMatrixPreview = React.useCallback(
    async (pattern: string) => {
      if (!session || !template) return;
      setPreviewLoading(true);
      try {
        const preview = await previewVariantMatrix(session, template.id, {
          skuPattern: pattern.trim() || '{TEMPLATE_SKU}-{VALUE_CODES}',
          maxCombinations: 200,
        });
        setMatrixPreview(preview);
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Failed to preview variant matrix.'));
      } finally {
        setPreviewLoading(false);
      }
    },
    [session, template],
  );

  const openMatrixDialog = () => {
    setMatrixOverrides({});
    setMatrixOpen(true);
    void runMatrixPreview(skuPattern);
  };

  const handleGenerateMatrix = async () => {
    if (!session || !template || !matrixPreview) return;
    setGenerating(true);
    try {
      const overridesByVariantKey: Record<
        string,
        {
          sku?: string;
          name?: string;
          barcode?: string | null;
          salePriceOverrideCents?: number | null;
        }
      > = {};
      for (const [key, ovr] of Object.entries(matrixOverrides)) {
        const cleanedPrice =
          ovr.salePriceMajor !== undefined ? inputToNullableCents(ovr.salePriceMajor) : undefined;
        overridesByVariantKey[key] = {
          ...(ovr.sku?.trim() ? { sku: ovr.sku.trim().toUpperCase() } : {}),
          ...(ovr.name?.trim() ? { name: ovr.name.trim() } : {}),
          ...(ovr.barcode !== undefined ? { barcode: ovr.barcode.trim() || null } : {}),
          ...(cleanedPrice !== undefined ? { salePriceOverrideCents: cleanedPrice } : {}),
        };
      }
      await generateVariantMatrix(session, template.id, {
        skuPattern: skuPattern.trim() || '{TEMPLATE_SKU}-{VALUE_CODES}',
        skipConflicts: true,
        defaultStatus: 'ACTIVE',
        overridesByVariantKey,
        reason: 'Generated from Product Detail Matrix Studio',
      });
      setMatrixOpen(false);
      await loadStudioData();
      await onItemChanged();
      toast.success('Generated variant SKUs from matrix.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to generate variant SKUs.'));
    } finally {
      setGenerating(false);
    }
  };

  const runRecalcPreview = React.useCallback(
    async (includeOverrides: boolean) => {
      if (!session || !template) return;
      setRecalcLoading(true);
      try {
        const res = await recalculateTemplateVariantPricing(session, template.id, {
          dryRun: true,
          includeOverrides,
        });
        setRecalcPreview(res);
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Failed to preview price recalculation.'));
      } finally {
        setRecalcLoading(false);
      }
    },
    [session, template],
  );

  const openRecalcDialog = () => {
    setRecalcOpen(true);
    void runRecalcPreview(recalcIncludeOverrides);
  };

  const handleApplyRecalc = async () => {
    if (!session || !template) return;
    setRecalcLoading(true);
    try {
      const res = await recalculateTemplateVariantPricing(session, template.id, {
        dryRun: false,
        includeOverrides: recalcIncludeOverrides,
        reason: 'Recalculated variant SKUs from attribute deltas',
      });
      setRecalcOpen(false);
      await loadStudioData();
      toast.success(`Updated pricing on ${res.appliedCount} variant SKUs.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to apply price recalculation.'));
    } finally {
      setRecalcLoading(false);
    }
  };

  const handleApplyBulkUpdate = async () => {
    if (!session || !template || selectedIds.size === 0) return;
    setBulkSaving(true);
    try {
      const convertBulkValue = (mode: BulkPriceAdjustmentMode, raw: string) => {
        if (mode === 'RESET_TO_DELTA_CALC') return undefined;
        const num = Number(raw.trim());
        if (!Number.isFinite(num)) return undefined;
        return Math.round(num * 100);
      };

      await bulkUpdateVariantItems(session, template.id, {
        variantIds: [...selectedIds],
        ...(bulkStatus !== 'UNCHANGED' ? { status: bulkStatus } : {}),
        ...(bulkPriceMode !== 'UNCHANGED'
          ? {
              salePriceAdjustmentMode: bulkPriceMode,
              salePriceAdjustmentValue: convertBulkValue(bulkPriceMode, bulkPriceVal),
            }
          : {}),
        ...(bulkCostMode !== 'UNCHANGED'
          ? {
              costPriceAdjustmentMode: bulkCostMode,
              costPriceAdjustmentValue: convertBulkValue(bulkCostMode, bulkCostVal),
            }
          : {}),
        ...(bulkShippingClass.trim() ? { shippingClass: bulkShippingClass.trim() } : {}),
        ...(bulkWeightGrams.trim() ? { weightGrams: inputToNullableInt(bulkWeightGrams) } : {}),
        ...(bulkPos !== 'UNCHANGED' ? { visibleInPos: bulkPos === 'SHOW' } : {}),
        ...(bulkB2b !== 'UNCHANGED' ? { visibleInB2b: bulkB2b === 'SHOW' } : {}),
        ...(bulkOnline !== 'UNCHANGED' ? { visibleOnline: bulkOnline === 'SHOW' } : {}),
        reason: 'Bulk variant update from Matrix Studio',
      });
      setBulkOpen(false);
      setSelectedIds(new Set());
      await loadStudioData();
      toast.success(`Updated ${selectedIds.size} variants.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to apply bulk update.'));
    } finally {
      setBulkSaving(false);
    }
  };

  const filteredVariants = React.useMemo(() => {
    if (!template) return [];
    const q = search.trim().toLowerCase();
    const list = template.variants.filter((v) => {
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      for (const [optId, valId] of Object.entries(optionFilters)) {
        if (!valId || valId === 'ALL') continue;
        if (!v.variantAttributes.some((a) => a.optionId === optId && a.optionValueId === valId)) {
          return false;
        }
      }
      if (!q) return true;
      return (
        v.sku.toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q) ||
        (v.barcode ?? '').toLowerCase().includes(q) ||
        v.variantAttributes.some((a) => a.optionValue.label.toLowerCase().includes(q))
      );
    });

    return list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'sku') cmp = a.sku.localeCompare(b.sku);
      if (sortKey === 'price')
        cmp = a.effectivePricing.salePriceCents - b.effectivePricing.salePriceCents;
      if (sortKey === 'cost')
        cmp = a.effectivePricing.costPriceCents - b.effectivePricing.costPriceCents;
      if (sortKey === 'stock') cmp = a.stockSummary.availableQty - b.stockSummary.availableQty;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [template, search, statusFilter, optionFilters, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const allFilteredSelected =
    filteredVariants.length > 0 && filteredVariants.every((v) => selectedIds.has(v.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredVariants.map((v) => v.id)));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (!isTemplate) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Single Standard SKU</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Convert <strong>{item.name}</strong> ({item.sku}) into a Variant Template to attach
            reusable attribute groups (Size, Color, Storage, Material), define pricing or weight
            deltas, generate SKU matrices, and control per-variant barcodes, images, and channels.
          </p>
          <p className="text-xs">
            <Link to="/variants" className="text-primary hover:underline font-medium">
              Manage shared Variant Attributes library
            </Link>
          </p>
        </div>

        {canEdit && (
          <Button
            size="sm"
            className="rounded-[4px] gap-1.5 shrink-0"
            onClick={() => {
              setPromoteSelectedOptionIds([]);
              setPromoteOpen(true);
            }}
          >
            <Sparkles className="size-3.5" />
            Convert to Variant Template
          </Button>
        )}

        <Dialog open={promoteOpen} onOpenChange={setPromoteOpen}>
          <DialogContent className="sm:max-w-md rounded-[6px]">
            <DialogHeader>
              <DialogTitle className="font-headline">Convert to Variant Template</DialogTitle>
              <DialogDescription>
                Choose initial attribute groups from your organization library to attach to{' '}
                {item.sku}. You can adjust allowed values and delta overrides afterward.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {orgOptions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No attribute groups exist yet. You can convert now and create attributes in{' '}
                  <Link to="/variants" className="text-primary hover:underline">
                    Variant Attributes
                  </Link>
                  .
                </p>
              ) : (
                orgOptions.map((opt) => {
                  const checked = promoteSelectedOptionIds.includes(opt.id);
                  const checkboxId = `promote-opt-${opt.id}`;
                  return (
                    <label
                      key={opt.id}
                      htmlFor={checkboxId}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-[4px] border border-border hover:bg-surface-hover cursor-pointer text-xs"
                    >
                      <span className="flex items-center gap-2">
                        <Checkbox
                          id={checkboxId}
                          checked={checked}
                          onCheckedChange={(v) => {
                            setPromoteSelectedOptionIds((prev) =>
                              v === true ? [...prev, opt.id] : prev.filter((id) => id !== opt.id),
                            );
                          }}
                        />
                        <span className="font-medium">{opt.name}</span>
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {opt.values.length} values
                      </span>
                    </label>
                  );
                })
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setPromoteOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" disabled={promoting} onClick={() => void handlePromote()}>
                {promoting ? 'Converting...' : 'Convert to Template'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Studio Header */}
      <div className="bg-card border border-border rounded-[6px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-foreground">Variant Matrix Studio</h3>
            <span className="text-xs font-mono text-muted-foreground tabular-nums">
              {template?.variants.length ?? 0} SKUs · {template?.templateOptions.length ?? 0}{' '}
              attribute groups · {template?.stockSummary.totalAvailableQty ?? 0} available
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Option value deltas calculate SKU prices automatically from the template base price.{' '}
            <Link to="/variants" className="text-primary hover:underline">
              Manage Attribute Library
            </Link>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button
            variant="outline"
            size="xs"
            className="rounded-[4px] gap-1"
            onClick={() => void loadStudioData()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3', loading && 'animate-spin')} />
            Refresh
          </Button>
          {canEdit && (
            <>
              <Button
                variant="outline"
                size="xs"
                className="rounded-[4px] gap-1"
                onClick={openConfigDialog}
                disabled={!template}
              >
                <Settings2 className="size-3" />
                Options &amp; Deltas
              </Button>
              <Button
                variant="outline"
                size="xs"
                className="rounded-[4px] gap-1"
                onClick={openRecalcDialog}
                disabled={!template || template.variants.length === 0}
              >
                <Calculator className="size-3" />
                Recalculate
              </Button>
              <Button
                size="xs"
                className="rounded-[4px] gap-1"
                onClick={openMatrixDialog}
                disabled={!template || template.templateOptions.length === 0}
              >
                <Plus className="size-3" />
                Generate Matrix
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Out of sync banner */}
      {template && template.outOfSyncDeltaCount > 0 && (
        <div className="rounded-[6px] border border-status-warning/40 bg-status-warning-bg px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-status-warning-fg">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              <strong>{template.outOfSyncDeltaCount}</strong> variant SKU
              {template.outOfSyncDeltaCount === 1 ? ' is' : 's are'} out of sync with the current
              option value deltas.
            </span>
          </div>
          {canEdit && (
            <Button
              variant="outline"
              size="xs"
              className="rounded-[4px] bg-background text-foreground"
              onClick={openRecalcDialog}
            >
              Preview Recalculation
            </Button>
          )}
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3.5 py-2.5 text-xs text-status-error-fg"
        >
          {loadError}
        </div>
      )}

      {/* Filter & Bulk Toolbar */}
      <div className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="p-3 border-b border-border flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, name, barcode..."
                className="h-8 pl-8 text-xs rounded-[4px]"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as 'ALL' | 'ACTIVE' | 'DRAFT' | 'ARCHIVED')}
            >
              <SelectTrigger className="h-8 w-32 text-xs rounded-[4px]">
                <SelectValue>
                  {statusFilter === 'ALL'
                    ? 'All Status'
                    : statusFilter === 'ACTIVE'
                      ? 'Active'
                      : statusFilter === 'DRAFT'
                        ? 'Draft'
                        : 'Archived'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Status</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="ARCHIVED">Archived</SelectItem>
              </SelectContent>
            </Select>
            {template?.templateOptions.map((to) => {
              const selectedValId = optionFilters[to.optionId] ?? 'ALL';
              const selectedLabel =
                selectedValId === 'ALL'
                  ? `All ${to.option.name}`
                  : (to.allowedValues.find((av) => av.optionValueId === selectedValId)?.optionValue
                      .label ?? undefined);
              return (
                <Select
                  key={to.optionId}
                  value={selectedValId}
                  onValueChange={(v) =>
                    setOptionFilters((prev) => ({ ...prev, [to.optionId]: v ?? 'ALL' }))
                  }
                >
                  <SelectTrigger className="h-8 w-36 text-xs rounded-[4px]">
                    <SelectValue placeholder={to.option.name}>{selectedLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All {to.option.name}</SelectItem>
                    {to.allowedValues.map((av) => (
                      <SelectItem key={av.optionValueId} value={av.optionValueId}>
                        {av.optionValue.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              );
            })}
          </div>

          {selectedIds.size > 0 && canEdit && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-[4px] bg-secondary/60 text-xs">
              <span className="font-medium text-foreground">
                {selectedIds.size} variant{selectedIds.size === 1 ? '' : 's'} selected
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="xs"
                  variant="outline"
                  className="rounded-[4px] bg-background"
                  onClick={() => setSelectedIds(new Set())}
                >
                  Clear
                </Button>
                <Button size="xs" className="rounded-[4px] gap-1" onClick={() => setBulkOpen(true)}>
                  <Edit3 className="size-3" />
                  Bulk Edit
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle">
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all variants"
                    checked={allFilteredSelected}
                    onCheckedChange={toggleSelectAll}
                  />
                </TableHead>
                <TableHead className="text-[11px] uppercase">
                  <button
                    type="button"
                    onClick={() => toggleSort('sku')}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Variant SKU <ArrowUpDown className="size-3" />
                  </button>
                </TableHead>
                <TableHead className="text-[11px] uppercase">Attributes</TableHead>
                <TableHead className="text-[11px] uppercase">Barcode</TableHead>
                <TableHead className="text-[11px] uppercase text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('price')}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Sale Price <ArrowUpDown className="size-3" />
                  </button>
                </TableHead>
                <TableHead className="text-[11px] uppercase text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('cost')}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Cost <ArrowUpDown className="size-3" />
                  </button>
                </TableHead>
                <TableHead className="text-[11px] uppercase">Logistics</TableHead>
                <TableHead className="text-[11px] uppercase">Channels</TableHead>
                <TableHead className="text-[11px] uppercase text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('stock')}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Avail <ArrowUpDown className="size-3" />
                  </button>
                </TableHead>
                <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && !template ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="size-3.5 animate-spin" />
                      Loading variant matrix...
                    </span>
                  </TableCell>
                </TableRow>
              ) : filteredVariants.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    {template && template.variants.length === 0
                      ? 'No variant SKUs generated yet. Attach options and click Generate Matrix.'
                      : 'No variants match your current filters.'}
                  </TableCell>
                </TableRow>
              ) : (
                filteredVariants.map((v) => (
                  <TableRow key={v.id} className={cn(v.status === 'DRAFT' && 'opacity-75')}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Select ${v.sku}`}
                        checked={selectedIds.has(v.id)}
                        onCheckedChange={() => toggleRow(v.id)}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <VariantThumb src={v.imageUrl} alt={v.name} />
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-medium text-foreground truncate">
                            {v.sku}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {v.name} ·{' '}
                            {v.status === 'DRAFT'
                              ? 'Draft'
                              : v.status === 'ARCHIVED'
                                ? 'Archived'
                                : 'Active'}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {v.variantAttributes.map((attr) => (
                          <span
                            key={`${attr.optionId}-${attr.optionValueId}`}
                            className="inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            {attr.optionValue.swatchHex && (
                              <span
                                className="size-2.5 rounded-full border border-border inline-block"
                                style={{ backgroundColor: attr.optionValue.swatchHex }}
                              />
                            )}
                            <span>{attr.optionValue.label}</span>
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">
                      {v.barcode || '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="font-mono text-xs font-semibold tabular-nums text-foreground">
                        {formatCurrency(v.effectivePricing.salePriceCents / 100, currency)}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {formatPriceSourceLabel(v.effectivePricing.salePriceSource)}
                        {v.priceBookRuleCount > 0 ? ` · ${v.priceBookRuleCount} PB` : ''}
                        {v.effectivePricing.isOutOfSyncWithDeltas ? ' · Out of sync' : ''}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {formatCurrency(v.effectivePricing.costPriceCents / 100, currency)}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatDimensionsSummary(v)}
                      {v.shippingClass ? ` · ${v.shippingClass}` : ''}
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatChannelsSummary(v)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums font-medium">
                      {v.stockSummary.availableQty}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="xs"
                        className="rounded-[4px]"
                        onClick={() => setInspectingVariant(v)}
                      >
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Variant Inspector Drawer */}
      <VariantInspectorDrawer
        open={Boolean(inspectingVariant)}
        onOpenChange={(open) => {
          if (!open) setInspectingVariant(null);
        }}
        variant={inspectingVariant}
        templatePriceBookRules={template?.templatePriceBookRules ?? []}
        currency={currency}
        session={session}
        canEdit={canEdit}
        onSaved={async () => {
          await loadStudioData();
          await onItemChanged();
        }}
      />

      {/* Template Options & Delta Overrides Dialog */}
      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="font-headline">
              Template Options &amp; Delta Overrides
            </DialogTitle>
            <DialogDescription>
              Attach attribute groups, pick allowed values, and optionally override default org
              deltas for {item.sku}. Leave override inputs blank to inherit org defaults.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {orgOptions.map((opt) => {
              const attached = configOptionIds.includes(opt.id);
              const selectedVals = configValueIds[opt.id] ?? [];
              return (
                <div key={opt.id} className="rounded-[4px] border border-border overflow-hidden">
                  <div className="px-3 py-2.5 bg-surface-subtle flex items-center justify-between gap-2">
                    <label
                      htmlFor={`cfg-opt-${opt.id}`}
                      className="flex items-center gap-2 cursor-pointer text-xs font-semibold"
                    >
                      <Checkbox
                        id={`cfg-opt-${opt.id}`}
                        checked={attached}
                        onCheckedChange={(checked) => {
                          if (checked === true) {
                            setConfigOptionIds((prev) => [...prev, opt.id]);
                            setConfigValueIds((prev) => ({
                              ...prev,
                              [opt.id]: opt.values.filter((v) => v.isActive).map((v) => v.id),
                            }));
                          } else {
                            setConfigOptionIds((prev) => prev.filter((id) => id !== opt.id));
                          }
                        }}
                      />
                      <span>{opt.name}</span>
                      <span className="font-mono text-[11px] font-normal text-muted-foreground">
                        ({opt.code})
                      </span>
                    </label>
                    <span className="text-[11px] text-muted-foreground">
                      {opt.values.length} org values
                    </span>
                  </div>
                  {attached && (
                    <div className="divide-y divide-border text-xs">
                      {opt.values.map((val) => {
                        const isSelected = selectedVals.includes(val.id);
                        const ovrKey = `${opt.id}:${val.id}`;
                        const draft = configOverrides[ovrKey] ?? {
                          priceDeltaMajor: '',
                          priceDeltaPct: '',
                          costDeltaMajor: '',
                          costDeltaPct: '',
                          weightDeltaGrams: '',
                        };
                        const updateDraft = (patch: Partial<OptionDraftOverride>) => {
                          setConfigOverrides((prev) => ({
                            ...prev,
                            [ovrKey]: { ...draft, ...patch },
                          }));
                        };
                        return (
                          <div key={val.id} className="px-3 py-2 flex flex-col gap-2">
                            <label
                              htmlFor={`cfg-val-${opt.id}-${val.id}`}
                              className="flex items-center gap-2 cursor-pointer"
                            >
                              <Checkbox
                                id={`cfg-val-${opt.id}-${val.id}`}
                                checked={isSelected}
                                onCheckedChange={(checked) => {
                                  setConfigValueIds((prev) => {
                                    const current = prev[opt.id] ?? [];
                                    return {
                                      ...prev,
                                      [opt.id]:
                                        checked === true
                                          ? [...new Set([...current, val.id])]
                                          : current.filter((id) => id !== val.id),
                                    };
                                  });
                                }}
                              />
                              {val.swatchHex && (
                                <span
                                  className="size-3 rounded-full border border-border inline-block"
                                  style={{ backgroundColor: val.swatchHex }}
                                />
                              )}
                              <span className="font-medium">{val.label}</span>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {val.code}
                              </span>
                            </label>
                            {isSelected && (
                              <div className="grid grid-cols-5 gap-2 pl-6">
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder={`Sale (${(val.priceDeltaCents / 100).toFixed(2)})`}
                                  value={draft.priceDeltaMajor}
                                  onChange={(e) => updateDraft({ priceDeltaMajor: e.target.value })}
                                  className="h-7 text-[11px] font-mono rounded-[4px]"
                                />
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder={`Sale % (${(val.priceDeltaBps / 100).toFixed(0)}%)`}
                                  value={draft.priceDeltaPct}
                                  onChange={(e) => updateDraft({ priceDeltaPct: e.target.value })}
                                  className="h-7 text-[11px] font-mono rounded-[4px]"
                                />
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder={`Cost (${(val.costDeltaCents / 100).toFixed(2)})`}
                                  value={draft.costDeltaMajor}
                                  onChange={(e) => updateDraft({ costDeltaMajor: e.target.value })}
                                  className="h-7 text-[11px] font-mono rounded-[4px]"
                                />
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder={`Cost % (${(val.costDeltaBps / 100).toFixed(0)}%)`}
                                  value={draft.costDeltaPct}
                                  onChange={(e) => updateDraft({ costDeltaPct: e.target.value })}
                                  className="h-7 text-[11px] font-mono rounded-[4px]"
                                />
                                <Input
                                  type="number"
                                  step="1"
                                  placeholder={`Wt g (${val.weightDeltaGrams})`}
                                  value={draft.weightDeltaGrams}
                                  onChange={(e) =>
                                    updateDraft({ weightDeltaGrams: e.target.value })
                                  }
                                  className="h-7 text-[11px] font-mono rounded-[4px]"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfigOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={savingConfig}
              onClick={() => void handleSaveTemplateConfig()}
            >
              {savingConfig ? 'Saving...' : 'Save Configuration'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Matrix Generator Dialog */}
      <Dialog open={matrixOpen} onOpenChange={setMatrixOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[85vh] overflow-y-auto rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="font-headline">Generate Variant Matrix</DialogTitle>
            <DialogDescription>
              Preview calculated SKU codes, delta-adjusted prices, and conflicts before creating
              concrete variant SKUs.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1">
                <Label htmlFor="matrix-pattern" className="text-xs">
                  SKU Pattern
                </Label>
                <Input
                  id="matrix-pattern"
                  value={skuPattern}
                  onChange={(e) => setSkuPattern(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                disabled={previewLoading}
                onClick={() => void runMatrixPreview(skuPattern)}
              >
                {previewLoading ? 'Previewing...' : 'Refresh Preview'}
              </Button>
            </div>

            {matrixPreview && (
              <>
                <div className="text-xs font-mono text-muted-foreground tabular-nums">
                  {matrixPreview.summary.totalCombinations} combinations ·{' '}
                  <span className="text-foreground font-medium">
                    {matrixPreview.summary.toCreateCount} to create
                  </span>{' '}
                  · {matrixPreview.summary.existingCount} existing ·{' '}
                  {matrixPreview.summary.conflictCount} conflicts
                </div>

                <div className="border border-border rounded-[4px] overflow-x-auto max-h-80">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-surface-subtle">
                        <TableHead className="text-[11px] uppercase">Status</TableHead>
                        <TableHead className="text-[11px] uppercase">Attributes</TableHead>
                        <TableHead className="text-[11px] uppercase">Generated SKU</TableHead>
                        <TableHead className="text-[11px] uppercase">Barcode</TableHead>
                        <TableHead className="text-[11px] uppercase text-right">
                          Calc Price ({formatCurrencyCodeLabel(currency)})
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {matrixPreview.entries.map((entry) => {
                        const ovr = matrixOverrides[entry.variantKey] ?? {};
                        const isCreate = entry.status === 'CREATE';
                        return (
                          <TableRow
                            key={entry.variantKey}
                            className={cn(!isCreate && 'opacity-65')}
                          >
                            <TableCell className="text-[11px] font-medium">
                              {entry.status === 'CREATE'
                                ? 'Create'
                                : entry.status === 'EXISTING'
                                  ? 'Existing'
                                  : 'Conflict'}
                            </TableCell>
                            <TableCell className="text-xs">
                              {entry.attributes.map((a) => a.valueLabel).join(' / ')}
                            </TableCell>
                            <TableCell>
                              {isCreate ? (
                                <Input
                                  value={ovr.sku ?? entry.suggestedSku}
                                  onChange={(e) =>
                                    setMatrixOverrides((prev) => ({
                                      ...prev,
                                      [entry.variantKey]: { ...ovr, sku: e.target.value },
                                    }))
                                  }
                                  className="h-7 text-xs font-mono rounded-[4px] w-48"
                                />
                              ) : (
                                <span className="font-mono text-xs">
                                  {entry.existingSku || entry.suggestedSku}
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              {isCreate ? (
                                <Input
                                  value={ovr.barcode ?? ''}
                                  placeholder="Optional"
                                  onChange={(e) =>
                                    setMatrixOverrides((prev) => ({
                                      ...prev,
                                      [entry.variantKey]: { ...ovr, barcode: e.target.value },
                                    }))
                                  }
                                  className="h-7 text-xs font-mono rounded-[4px] w-32"
                                />
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              {isCreate ? (
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={
                                    ovr.salePriceMajor ??
                                    (entry.suggestedSalePriceCents / 100).toFixed(2)
                                  }
                                  onChange={(e) =>
                                    setMatrixOverrides((prev) => ({
                                      ...prev,
                                      [entry.variantKey]: {
                                        ...ovr,
                                        salePriceMajor: e.target.value,
                                      },
                                    }))
                                  }
                                  className="h-7 text-xs font-mono text-right rounded-[4px] w-24 ml-auto"
                                />
                              ) : (
                                <span className="font-mono text-xs tabular-nums">
                                  {formatCurrency(entry.suggestedSalePriceCents / 100, currency)}
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setMatrixOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={generating || !matrixPreview || matrixPreview.summary.toCreateCount === 0}
              onClick={() => void handleGenerateMatrix()}
            >
              {generating
                ? 'Generating...'
                : `Create ${matrixPreview?.summary.toCreateCount ?? 0} Variants`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recalculate from Deltas Dialog */}
      <Dialog open={recalcOpen} onOpenChange={setRecalcOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="font-headline">Recalculate Pricing from Deltas</DialogTitle>
            <DialogDescription>
              Preview how current template base price and option value deltas update your concrete
              variant SKUs.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-[4px] bg-surface-subtle border border-border text-xs">
              <div>
                <p className="font-medium">Include variants with fixed overrides</p>
                <p className="text-[11px] text-muted-foreground">
                  When disabled, manually overridden variant prices are left untouched.
                </p>
              </div>
              <Switch
                checked={recalcIncludeOverrides}
                onCheckedChange={(checked) => {
                  setRecalcIncludeOverrides(checked);
                  void runRecalcPreview(checked);
                }}
              />
            </div>

            {recalcLoading && !recalcPreview ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                Calculating price diff...
              </p>
            ) : recalcPreview ? (
              <>
                <p className="text-xs font-mono text-muted-foreground tabular-nums">
                  {recalcPreview.affectedCount} of {recalcPreview.totalVariants} variants will
                  change
                </p>
                <div className="border border-border rounded-[4px] overflow-x-auto max-h-72">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-surface-subtle">
                        <TableHead className="text-[11px] uppercase">SKU</TableHead>
                        <TableHead className="text-[11px] uppercase text-right">
                          Current Sale
                        </TableHead>
                        <TableHead className="text-[11px] uppercase text-right">New Sale</TableHead>
                        <TableHead className="text-[11px] uppercase text-right">
                          Current Cost
                        </TableHead>
                        <TableHead className="text-[11px] uppercase text-right">New Cost</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recalcPreview.changes
                        .filter((c) => c.changed)
                        .map((row) => (
                          <TableRow key={row.variantId}>
                            <TableCell className="font-mono text-xs">
                              {row.sku}
                              {row.hadOverride ? ' (override)' : ''}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                              {formatCurrency(row.previousSalePriceCents / 100, currency)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums font-semibold">
                              {formatCurrency(row.nextSalePriceCents / 100, currency)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                              {formatCurrency(row.previousCostPriceCents / 100, currency)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums font-semibold">
                              {formatCurrency(row.nextCostPriceCents / 100, currency)}
                            </TableCell>
                          </TableRow>
                        ))}
                      {recalcPreview.affectedCount === 0 && (
                        <TableRow>
                          <TableCell
                            colSpan={5}
                            className="py-6 text-center text-xs text-muted-foreground"
                          >
                            All eligible variants already match the calculated delta prices.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRecalcOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={recalcLoading || !recalcPreview || recalcPreview.affectedCount === 0}
              onClick={() => void handleApplyRecalc()}
            >
              {recalcLoading
                ? 'Applying...'
                : `Apply to ${recalcPreview?.affectedCount ?? 0} Variants`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Edit Dialog */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="sm:max-w-lg rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="font-headline">
              Bulk Edit {selectedIds.size} Variants
            </DialogTitle>
            <DialogDescription>
              Fields left as &ldquo;No change&rdquo; or blank keep each variant&rsquo;s existing
              value.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Status</Label>
                <Select
                  value={bulkStatus}
                  onValueChange={(v) => setBulkStatus(v as 'UNCHANGED' | 'ACTIVE' | 'DRAFT')}
                >
                  <SelectTrigger className="h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {
                        (
                          { UNCHANGED: 'No change', ACTIVE: 'Active', DRAFT: 'Draft' } as Record<
                            string,
                            string
                          >
                        )[bulkStatus]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNCHANGED">No change</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="DRAFT">Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Shipping Class</Label>
                <Input
                  value={bulkShippingClass}
                  onChange={(e) => setBulkShippingClass(e.target.value)}
                  placeholder="Leave blank to keep"
                  className="h-8 text-xs rounded-[4px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Sale Price Adjustment</Label>
                <Select
                  value={bulkPriceMode}
                  onValueChange={(v) =>
                    setBulkPriceMode(v as 'UNCHANGED' | BulkPriceAdjustmentMode)
                  }
                >
                  <SelectTrigger className="h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {
                        (
                          {
                            UNCHANGED: 'No change',
                            SET_FIXED: `Set fixed (${formatCurrencyCodeLabel(currency)})`,
                            FLAT_DELTA: `Add/subtract (${formatCurrencyCodeLabel(currency)})`,
                            PERCENT_DELTA: 'Adjust by %',
                            RESET_TO_DELTA_CALC: 'Reset to delta calc',
                          } as Record<string, string>
                        )[bulkPriceMode]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNCHANGED">No change</SelectItem>
                    <SelectItem value="SET_FIXED">
                      Set fixed ({formatCurrencyCodeLabel(currency)})
                    </SelectItem>
                    <SelectItem value="FLAT_DELTA">
                      Add/subtract ({formatCurrencyCodeLabel(currency)})
                    </SelectItem>
                    <SelectItem value="PERCENT_DELTA">Adjust by %</SelectItem>
                    <SelectItem value="RESET_TO_DELTA_CALC">Reset to delta calc</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sale Value</Label>
                <Input
                  type="number"
                  step="0.01"
                  disabled={
                    bulkPriceMode === 'UNCHANGED' || bulkPriceMode === 'RESET_TO_DELTA_CALC'
                  }
                  value={bulkPriceVal}
                  onChange={(e) => setBulkPriceVal(e.target.value)}
                  placeholder={bulkPriceMode === 'PERCENT_DELTA' ? 'e.g. 5 for +5%' : '0.00'}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Cost Adjustment</Label>
                <Select
                  value={bulkCostMode}
                  onValueChange={(v) => setBulkCostMode(v as 'UNCHANGED' | BulkPriceAdjustmentMode)}
                >
                  <SelectTrigger className="h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {
                        (
                          {
                            UNCHANGED: 'No change',
                            SET_FIXED: `Set fixed (${formatCurrencyCodeLabel(currency)})`,
                            FLAT_DELTA: `Add/subtract (${formatCurrencyCodeLabel(currency)})`,
                            PERCENT_DELTA: 'Adjust by %',
                            RESET_TO_DELTA_CALC: 'Reset to delta calc',
                          } as Record<string, string>
                        )[bulkCostMode]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNCHANGED">No change</SelectItem>
                    <SelectItem value="SET_FIXED">
                      Set fixed ({formatCurrencyCodeLabel(currency)})
                    </SelectItem>
                    <SelectItem value="FLAT_DELTA">
                      Add/subtract ({formatCurrencyCodeLabel(currency)})
                    </SelectItem>
                    <SelectItem value="PERCENT_DELTA">Adjust by %</SelectItem>
                    <SelectItem value="RESET_TO_DELTA_CALC">Reset to delta calc</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Cost Value</Label>
                <Input
                  type="number"
                  step="0.01"
                  disabled={bulkCostMode === 'UNCHANGED' || bulkCostMode === 'RESET_TO_DELTA_CALC'}
                  value={bulkCostVal}
                  onChange={(e) => setBulkCostVal(e.target.value)}
                  placeholder="0.00"
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Weight Override (grams)</Label>
              <Input
                type="number"
                min="0"
                step="1"
                value={bulkWeightGrams}
                onChange={(e) => setBulkWeightGrams(e.target.value)}
                placeholder="Leave blank to keep"
                className="h-8 text-xs font-mono rounded-[4px] max-w-[180px]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="space-y-1">
                <Label className="text-[11px]">POS</Label>
                <Select
                  value={bulkPos}
                  onValueChange={(v) => setBulkPos(v as 'UNCHANGED' | 'SHOW' | 'HIDE')}
                >
                  <SelectTrigger className="h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {
                        (
                          { UNCHANGED: 'No change', SHOW: 'Visible', HIDE: 'Hidden' } as Record<
                            string,
                            string
                          >
                        )[bulkPos]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNCHANGED">No change</SelectItem>
                    <SelectItem value="SHOW">Visible</SelectItem>
                    <SelectItem value="HIDE">Hidden</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">B2B</Label>
                <Select
                  value={bulkB2b}
                  onValueChange={(v) => setBulkB2b(v as 'UNCHANGED' | 'SHOW' | 'HIDE')}
                >
                  <SelectTrigger className="h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {
                        (
                          { UNCHANGED: 'No change', SHOW: 'Visible', HIDE: 'Hidden' } as Record<
                            string,
                            string
                          >
                        )[bulkB2b]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNCHANGED">No change</SelectItem>
                    <SelectItem value="SHOW">Visible</SelectItem>
                    <SelectItem value="HIDE">Hidden</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Online</Label>
                <Select
                  value={bulkOnline}
                  onValueChange={(v) => setBulkOnline(v as 'UNCHANGED' | 'SHOW' | 'HIDE')}
                >
                  <SelectTrigger className="h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {
                        (
                          { UNCHANGED: 'No change', SHOW: 'Visible', HIDE: 'Hidden' } as Record<
                            string,
                            string
                          >
                        )[bulkOnline]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNCHANGED">No change</SelectItem>
                    <SelectItem value="SHOW">Visible</SelectItem>
                    <SelectItem value="HIDE">Hidden</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setBulkOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" disabled={bulkSaving} onClick={() => void handleApplyBulkUpdate()}>
              {bulkSaving ? 'Applying...' : 'Apply Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
