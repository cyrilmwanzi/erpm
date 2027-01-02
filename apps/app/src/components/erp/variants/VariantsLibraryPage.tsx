import { Button } from '@scace/ui/button';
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
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Edit3,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { useAuth } from '@/lib/auth-context';
import { formatCurrencyCodeLabel } from '@/lib/erp-logic';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import {
  addVariantOptionValues,
  createVariantOption,
  formatDeltaSummary,
  getApiErrorMessage,
  listVariantOptions,
  reorderVariantOptionValues,
  updateVariantOption,
  updateVariantOptionValue,
  type VariantOptionDisplayType,
  type VariantOptionRecord,
  type VariantOptionValueRecord,
} from '@/lib/variants-api';

const DISPLAY_TYPE_LABELS: Record<VariantOptionDisplayType, string> = {
  SELECT: 'Select',
  COLOR: 'Color',
  SIZE: 'Size',
  TEXT: 'Text',
};

const DISPLAY_TYPE_FILTERS: Array<{ value: 'ALL' | VariantOptionDisplayType; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'SELECT', label: 'Select' },
  { value: 'COLOR', label: 'Color' },
  { value: 'SIZE', label: 'Size' },
  { value: 'TEXT', label: 'Text' },
];

function sanitizeOptionCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_{2,}/g, '_');
}

function parseOptionalNumber(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : 0;
}

function centsToMajorInput(cents: number): string {
  if (!cents) return '0';
  return (cents / 100).toFixed(2).replace(/\.00$/, '');
}

function bpsToPercentInput(bps: number): string {
  if (!bps) return '0';
  return (bps / 100)
    .toFixed(2)
    .replace(/\.00$/, '')
    .replace(/(\.\d)0$/, '$1');
}

function majorToCents(raw: string): number {
  return Math.round(parseOptionalNumber(raw) * 100);
}

function percentToBps(raw: string): number {
  return Math.round(parseOptionalNumber(raw) * 100);
}

function isValidHexColor(hex: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(hex.trim());
}

interface DraftInitialValue {
  id: string;
  code: string;
  label: string;
  swatchHex: string;
  priceDeltaMajor: string;
  priceDeltaPct: string;
  costDeltaMajor: string;
  costDeltaPct: string;
  weightDeltaGrams: string;
}

function createDraftValue(index: number): DraftInitialValue {
  return {
    id: `draft-${Date.now()}-${index}`,
    code: '',
    label: '',
    swatchHex: '#1F2937',
    priceDeltaMajor: '0',
    priceDeltaPct: '0',
    costDeltaMajor: '0',
    costDeltaPct: '0',
    weightDeltaGrams: '0',
  };
}

export function VariantsLibraryPage() {
  const { session } = useAuth();
  const { state } = useWorkspace();
  const currency = state.settings.currency || 'USD';

  const canRead = hasErpPermission(session, { item: ['read'] });
  const canCreate = hasErpPermission(session, { item: ['create'] });
  const canUpdate = hasErpPermission(session, { item: ['update'] });

  const [options, setOptions] = React.useState<VariantOptionRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState('');
  const [displayTypeFilter, setDisplayTypeFilter] = React.useState<
    'ALL' | VariantOptionDisplayType
  >('ALL');
  const [selectedOptionId, setSelectedOptionId] = React.useState<string | null>(null);
  const [mutating, setMutating] = React.useState(false);

  // Create attribute group dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newCode, setNewCode] = React.useState('');
  const [newCodeTouched, setNewCodeTouched] = React.useState(false);
  const [newDisplayType, setNewDisplayType] = React.useState<VariantOptionDisplayType>('SELECT');
  const [newValues, setNewValues] = React.useState<DraftInitialValue[]>([createDraftValue(0)]);
  const [createError, setCreateError] = React.useState<string | null>(null);

  // Edit option metadata dialog
  const [editOptionOpen, setEditOptionOpen] = React.useState(false);
  const [editOptionName, setEditOptionName] = React.useState('');
  const [editOptionDisplayType, setEditOptionDisplayType] =
    React.useState<VariantOptionDisplayType>('SELECT');
  const [editOptionActive, setEditOptionActive] = React.useState(true);

  // Add single value dialog
  const [addValueOpen, setAddValueOpen] = React.useState(false);
  const [valCode, setValCode] = React.useState('');
  const [valCodeTouched, setValCodeTouched] = React.useState(false);
  const [valLabel, setValLabel] = React.useState('');
  const [valSwatch, setValSwatch] = React.useState('#1F2937');
  const [valPriceMajor, setValPriceMajor] = React.useState('0');
  const [valPricePct, setValPricePct] = React.useState('0');
  const [valCostMajor, setValCostMajor] = React.useState('0');
  const [valCostPct, setValCostPct] = React.useState('0');
  const [valWeightGrams, setValWeightGrams] = React.useState('0');
  const [valueFormError, setValueFormError] = React.useState<string | null>(null);

  // Edit value dialog
  const [editingValue, setEditingValue] = React.useState<VariantOptionValueRecord | null>(null);

  const loadOptions = React.useCallback(async () => {
    if (!session || !canRead) return;
    setLoading(true);
    setLoadError(null);
    try {
      const list = await listVariantOptions(session);
      setOptions(list);
      setSelectedOptionId((prev) => {
        if (prev && list.some((opt) => opt.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load variant attributes.'));
    } finally {
      setLoading(false);
    }
  }, [session, canRead]);

  React.useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  const filteredOptions = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return options.filter((opt) => {
      if (displayTypeFilter !== 'ALL' && opt.displayType !== displayTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        opt.name.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q) ||
        opt.values.some(
          (v) => v.label.toLowerCase().includes(q) || v.code.toLowerCase().includes(q),
        )
      );
    });
  }, [options, search, displayTypeFilter]);

  const selectedOption = React.useMemo(
    () => options.find((opt) => opt.id === selectedOptionId) ?? filteredOptions[0] ?? null,
    [options, selectedOptionId, filteredOptions],
  );

  if (!canRead) {
    return (
      <AccessDeniedState
        title="Variant Attributes Restricted"
        description="Your role does not have permission to view catalog items and variant attribute libraries."
      />
    );
  }

  const resetCreateForm = () => {
    setNewName('');
    setNewCode('');
    setNewCodeTouched(false);
    setNewDisplayType('SELECT');
    setNewValues([createDraftValue(0)]);
    setCreateError(null);
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const trimmedName = newName.trim();
    const resolvedCode = sanitizeOptionCode(newCode || newName);
    if (!trimmedName || !resolvedCode) {
      setCreateError('Attribute group name and code are required.');
      return;
    }

    const preparedValues = newValues
      .filter((v) => v.label.trim() || v.code.trim())
      .map((v) => ({
        code: sanitizeOptionCode(v.code || v.label),
        label: v.label.trim() || v.code.trim(),
        swatchHex:
          newDisplayType === 'COLOR' && isValidHexColor(v.swatchHex) ? v.swatchHex.trim() : null,
        priceDeltaCents: majorToCents(v.priceDeltaMajor),
        priceDeltaBps: percentToBps(v.priceDeltaPct),
        costDeltaCents: majorToCents(v.costDeltaMajor),
        costDeltaBps: percentToBps(v.costDeltaPct),
        weightDeltaGrams: Math.round(parseOptionalNumber(v.weightDeltaGrams)),
      }));

    if (preparedValues.some((v) => !v.code || !v.label)) {
      setCreateError('Every initial option value needs a valid label and code.');
      return;
    }

    setMutating(true);
    setCreateError(null);
    try {
      const created = await createVariantOption(session, {
        name: trimmedName,
        code: resolvedCode,
        displayType: newDisplayType,
        values: preparedValues,
      });
      await loadOptions();
      setSelectedOptionId(created.id);
      setCreateOpen(false);
      resetCreateForm();
      toast.success(`Created attribute group "${created.name}".`);
    } catch (err) {
      setCreateError(getApiErrorMessage(err, 'Failed to create attribute group.'));
    } finally {
      setMutating(false);
    }
  };

  const openEditOptionModal = (opt: VariantOptionRecord) => {
    setEditOptionName(opt.name);
    setEditOptionDisplayType(opt.displayType);
    setEditOptionActive(opt.isActive);
    setEditOptionOpen(true);
  };

  const handleSaveOptionMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !selectedOption) return;
    if (!editOptionName.trim()) {
      toast.error('Attribute name is required.');
      return;
    }
    setMutating(true);
    try {
      await updateVariantOption(session, selectedOption.id, {
        name: editOptionName.trim(),
        displayType: editOptionDisplayType,
        isActive: editOptionActive,
      });
      await loadOptions();
      setEditOptionOpen(false);
      toast.success(`Updated "${editOptionName.trim()}".`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update attribute group.'));
    } finally {
      setMutating(false);
    }
  };

  const openAddValueModal = () => {
    setEditingValue(null);
    setValCode('');
    setValCodeTouched(false);
    setValLabel('');
    setValSwatch('#1F2937');
    setValPriceMajor('0');
    setValPricePct('0');
    setValCostMajor('0');
    setValCostPct('0');
    setValWeightGrams('0');
    setValueFormError(null);
    setAddValueOpen(true);
  };

  const openEditValueModal = (val: VariantOptionValueRecord) => {
    setEditingValue(val);
    setValCode(val.code);
    setValCodeTouched(true);
    setValLabel(val.label);
    setValSwatch(val.swatchHex || '#1F2937');
    setValPriceMajor(centsToMajorInput(val.priceDeltaCents));
    setValPricePct(bpsToPercentInput(val.priceDeltaBps));
    setValCostMajor(centsToMajorInput(val.costDeltaCents));
    setValCostPct(bpsToPercentInput(val.costDeltaBps));
    setValWeightGrams(String(val.weightDeltaGrams ?? 0));
    setValueFormError(null);
    setAddValueOpen(true);
  };

  const handleSaveValue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !selectedOption) return;
    const trimmedLabel = valLabel.trim();
    const resolvedCode = sanitizeOptionCode(valCode || valLabel);
    if (!trimmedLabel || (!editingValue && !resolvedCode)) {
      setValueFormError('Value label and code are required.');
      return;
    }

    const swatchHex =
      selectedOption.displayType === 'COLOR'
        ? isValidHexColor(valSwatch)
          ? valSwatch.trim()
          : null
        : null;

    if (selectedOption.displayType === 'COLOR' && valSwatch.trim() && !swatchHex) {
      setValueFormError('Enter a valid 6-digit hex color (for example, #1F2937).');
      return;
    }

    setMutating(true);
    setValueFormError(null);
    try {
      if (editingValue) {
        await updateVariantOptionValue(session, selectedOption.id, editingValue.id, {
          label: trimmedLabel,
          swatchHex,
          priceDeltaCents: majorToCents(valPriceMajor),
          priceDeltaBps: percentToBps(valPricePct),
          costDeltaCents: majorToCents(valCostMajor),
          costDeltaBps: percentToBps(valCostPct),
          weightDeltaGrams: Math.round(parseOptionalNumber(valWeightGrams)),
        });
        toast.success(`Updated value "${trimmedLabel}".`);
      } else {
        await addVariantOptionValues(session, selectedOption.id, [
          {
            code: resolvedCode,
            label: trimmedLabel,
            swatchHex,
            priceDeltaCents: majorToCents(valPriceMajor),
            priceDeltaBps: percentToBps(valPricePct),
            costDeltaCents: majorToCents(valCostMajor),
            costDeltaBps: percentToBps(valCostPct),
            weightDeltaGrams: Math.round(parseOptionalNumber(valWeightGrams)),
          },
        ]);
        toast.success(`Added value "${trimmedLabel}".`);
      }
      await loadOptions();
      setAddValueOpen(false);
    } catch (err) {
      setValueFormError(getApiErrorMessage(err, 'Failed to save attribute value.'));
    } finally {
      setMutating(false);
    }
  };

  const handleToggleValueActive = async (val: VariantOptionValueRecord) => {
    if (!session || !selectedOption) return;
    setMutating(true);
    try {
      await updateVariantOptionValue(session, selectedOption.id, val.id, {
        isActive: !val.isActive,
      });
      await loadOptions();
      toast.success(`${val.label} ${val.isActive ? 'archived' : 'reactivated'}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update value status.'));
    } finally {
      setMutating(false);
    }
  };

  const handleMoveValue = async (index: number, direction: -1 | 1) => {
    if (!session || !selectedOption) return;
    const sorted = [...selectedOption.values].sort((a, b) => a.sortOrder - b.sortOrder);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sorted.length) return;
    const reordered = [...sorted];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setMutating(true);
    try {
      await reorderVariantOptionValues(
        session,
        selectedOption.id,
        reordered.map((v) => v.id),
      );
      await loadOptions();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to reorder option values.'));
    } finally {
      setMutating(false);
    }
  };

  const sortedSelectedValues = selectedOption
    ? [...selectedOption.values].sort((a, b) => a.sortOrder - b.sortOrder)
    : [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-lg font-semibold tracking-tight text-foreground">
            Variant Attributes
          </h2>
          <p className="text-xs text-muted-foreground">
            Shared attribute definitions and default pricing or weight deltas reused across product
            templates. Editing defaults does not overwrite existing SKUs until you run a
            recalculation preview.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] gap-1.5"
            onClick={() => void loadOptions()}
            disabled={loading || mutating}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
          {canCreate && (
            <Button
              size="sm"
              className="rounded-[4px] gap-1.5"
              onClick={() => {
                resetCreateForm();
                setCreateOpen(true);
              }}
            >
              <Plus className="size-3.5" />
              New Attribute Group
            </Button>
          )}
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3.5 py-2.5 text-xs text-status-error-fg flex items-center gap-2"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Master list */}
        <section className="lg:col-span-4 bg-card border border-border rounded-[6px] overflow-hidden">
          <div className="p-3 border-b border-border flex flex-col gap-2.5">
            <div className="relative">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search attributes or values..."
                aria-label="Search attributes"
                className="h-8 pl-8 text-xs rounded-[4px]"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {DISPLAY_TYPE_FILTERS.map((filter) => {
                const active = displayTypeFilter === filter.value;
                return (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => setDisplayTypeFilter(filter.value)}
                    className={cn(
                      'px-2 py-1 rounded-[4px] text-[11px] font-medium whitespace-nowrap transition-colors',
                      active
                        ? 'bg-secondary text-secondary-foreground'
                        : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground',
                    )}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-border max-h-[600px] overflow-y-auto">
            {loading ? (
              <div className="p-6 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                <Loader2 className="size-3.5 animate-spin" />
                Loading attribute groups...
              </div>
            ) : filteredOptions.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                {options.length === 0
                  ? 'No variant attributes yet. Create Size, Color, Material, or Capacity groups to get started.'
                  : 'No attribute groups match your current filter.'}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const selected = selectedOption?.id === opt.id;
                const templateCount = opt._count?.templateOptions ?? 0;
                const variantCount = opt._count?.variantAttributes ?? 0;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedOptionId(opt.id)}
                    className={cn(
                      'w-full text-left px-3.5 py-3 flex flex-col gap-1 transition-colors',
                      selected ? 'bg-secondary/60' : 'hover:bg-surface-hover',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-foreground truncate">
                        {opt.name}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                        {DISPLAY_TYPE_LABELS[opt.displayType]}
                        {!opt.isActive ? ' · Inactive' : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground font-mono tabular-nums">
                      <span>{opt.code}</span>
                      <span>
                        {opt.values.length} values · {templateCount} tpl · {variantCount} sku
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Detail editor */}
        <section className="lg:col-span-8 bg-card border border-border rounded-[6px] overflow-hidden">
          {!selectedOption ? (
            <div className="p-10 text-center flex flex-col items-center gap-2 text-muted-foreground">
              <Layers className="size-6 opacity-50" />
              <p className="text-sm font-medium text-foreground">Select an attribute group</p>
              <p className="text-xs max-w-sm">
                Choose an attribute from the list to manage its values, swatches, display order, and
                default price, cost, or weight deltas.
              </p>
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-semibold text-foreground truncate">
                      {selectedOption.name}
                    </h3>
                    <span className="font-mono text-xs text-muted-foreground">
                      {selectedOption.code}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      · {DISPLAY_TYPE_LABELS[selectedOption.displayType]}
                    </span>
                    {!selectedOption.isActive && (
                      <span className="text-xs font-medium text-status-warning-fg">· Inactive</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground font-mono tabular-nums mt-0.5">
                    {selectedOption._count?.templateOptions ?? 0} templates ·{' '}
                    {selectedOption._count?.variantAttributes ?? 0} variant SKUs using this group
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canUpdate && (
                    <Button
                      variant="outline"
                      size="xs"
                      className="rounded-[4px] gap-1"
                      onClick={() => openEditOptionModal(selectedOption)}
                    >
                      <Edit3 className="size-3" />
                      Edit Group
                    </Button>
                  )}
                  {canUpdate && (
                    <Button size="xs" className="rounded-[4px] gap-1" onClick={openAddValueModal}>
                      <Plus className="size-3" />
                      Add Value
                    </Button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-surface-subtle">
                      <TableHead className="text-[11px] uppercase w-20">Order</TableHead>
                      <TableHead className="text-[11px] uppercase">Value</TableHead>
                      <TableHead className="text-[11px] uppercase">Sale Delta</TableHead>
                      <TableHead className="text-[11px] uppercase">Cost Delta</TableHead>
                      <TableHead className="text-[11px] uppercase text-right">Weight</TableHead>
                      <TableHead className="text-[11px] uppercase text-right">Usage</TableHead>
                      <TableHead className="text-[11px] uppercase">Status</TableHead>
                      <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedSelectedValues.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={8}
                          className="py-8 text-center text-xs text-muted-foreground"
                        >
                          No values defined yet for {selectedOption.name}. Add values like Small,
                          Medium, Large or 256GB, 512GB with optional price deltas.
                        </TableCell>
                      </TableRow>
                    ) : (
                      sortedSelectedValues.map((val, idx) => (
                        <TableRow key={val.id} className={cn(!val.isActive && 'opacity-60')}>
                          <TableCell>
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                aria-label={`Move ${val.label} up`}
                                disabled={!canUpdate || mutating || idx === 0}
                                onClick={() => void handleMoveValue(idx, -1)}
                                className="p-1 rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-surface-hover disabled:opacity-30"
                              >
                                <ArrowUp className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${val.label} down`}
                                disabled={
                                  !canUpdate || mutating || idx === sortedSelectedValues.length - 1
                                }
                                onClick={() => void handleMoveValue(idx, 1)}
                                className="p-1 rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-surface-hover disabled:opacity-30"
                              >
                                <ArrowDown className="size-3.5" />
                              </button>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 min-w-0">
                              {selectedOption.displayType === 'COLOR' && (
                                <span
                                  className="size-4 rounded-full border border-border shrink-0"
                                  style={{ backgroundColor: val.swatchHex || '#E5E7EB' }}
                                  title={val.swatchHex || 'No swatch hex'}
                                />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-foreground truncate">
                                  {val.label}
                                </p>
                                <p className="font-mono text-[11px] text-muted-foreground">
                                  {val.code}
                                  {selectedOption.displayType === 'COLOR' && val.swatchHex
                                    ? ` · ${val.swatchHex}`
                                    : ''}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {formatDeltaSummary(val.priceDeltaCents, val.priceDeltaBps, currency)}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {formatDeltaSummary(val.costDeltaCents, val.costDeltaBps, currency)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {val.weightDeltaGrams === 0
                              ? '—'
                              : `${val.weightDeltaGrams > 0 ? '+' : ''}${val.weightDeltaGrams}g`}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                            {val._count?.templateOptionValues ?? 0} tpl ·{' '}
                            {val._count?.variantAttributes ?? 0} sku
                          </TableCell>
                          <TableCell className="text-xs">
                            <span
                              className={
                                val.isActive
                                  ? 'text-status-success-fg font-medium'
                                  : 'text-muted-foreground'
                              }
                            >
                              {val.isActive ? 'Active' : 'Archived'}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">
                            {canUpdate && (
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  variant="outline"
                                  size="xs"
                                  className="rounded-[4px]"
                                  onClick={() => openEditValueModal(val)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  className="rounded-[4px] text-muted-foreground"
                                  disabled={mutating}
                                  onClick={() => void handleToggleValueActive(val)}
                                >
                                  {val.isActive ? 'Archive' : 'Restore'}
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Create Attribute Group Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="font-headline">New Variant Attribute Group</DialogTitle>
            <DialogDescription>
              Create a reusable attribute group (for example, Size, Color, Storage, or Material)
              with optional default pricing and weight deltas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateGroup} className="flex flex-col gap-4">
            {createError && (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {createError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="attr-name" className="text-xs">
                  Name
                </Label>
                <Input
                  id="attr-name"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (!newCodeTouched) {
                      setNewCode(sanitizeOptionCode(e.target.value));
                    }
                  }}
                  placeholder="e.g. Storage Capacity"
                  className="h-8 text-xs rounded-[4px]"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="attr-code" className="text-xs">
                  Code
                </Label>
                <Input
                  id="attr-code"
                  value={newCode}
                  onChange={(e) => {
                    setNewCodeTouched(true);
                    setNewCode(sanitizeOptionCode(e.target.value));
                  }}
                  placeholder="STORAGE"
                  className="h-8 text-xs font-mono rounded-[4px]"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Display Type</Label>
                <Select
                  value={newDisplayType}
                  onValueChange={(v) => setNewDisplayType(v as VariantOptionDisplayType)}
                >
                  <SelectTrigger className="h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {
                        (
                          {
                            SELECT: 'Select',
                            COLOR: 'Color',
                            SIZE: 'Size',
                            TEXT: 'Text',
                          } as Record<string, string>
                        )[newDisplayType]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SELECT">Select</SelectItem>
                    <SelectItem value="COLOR">Color</SelectItem>
                    <SelectItem value="SIZE">Size</SelectItem>
                    <SelectItem value="TEXT">Text</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Initial Values</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-[4px] gap-1"
                  onClick={() => setNewValues((prev) => [...prev, createDraftValue(prev.length)])}
                >
                  <Plus className="size-3" /> Add Row
                </Button>
              </div>
              <div className="border border-border rounded-[4px] divide-y divide-border">
                {newValues.map((row, idx) => (
                  <div key={row.id} className="p-2.5 flex flex-col gap-2">
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <Input
                        value={row.label}
                        onChange={(e) => {
                          const label = e.target.value;
                          setNewValues((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    label,
                                    code: item.code ? item.code : sanitizeOptionCode(label),
                                  }
                                : item,
                            ),
                          );
                        }}
                        placeholder="Label (e.g. 512GB)"
                        className="col-span-4 h-7 text-xs rounded-[4px]"
                      />
                      <Input
                        value={row.code}
                        onChange={(e) => {
                          const code = sanitizeOptionCode(e.target.value);
                          setNewValues((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, code } : item)),
                          );
                        }}
                        placeholder="Code"
                        className="col-span-3 h-7 text-xs font-mono rounded-[4px]"
                      />
                      {newDisplayType === 'COLOR' ? (
                        <div className="col-span-4 flex items-center gap-1.5">
                          <input
                            type="color"
                            aria-label="Swatch color"
                            value={isValidHexColor(row.swatchHex) ? row.swatchHex : '#1F2937'}
                            onChange={(e) => {
                              const swatchHex = e.target.value;
                              setNewValues((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, swatchHex } : item)),
                              );
                            }}
                            className="h-7 w-8 rounded-[3px] border border-border bg-transparent p-0.5 cursor-pointer"
                          />
                          <Input
                            value={row.swatchHex}
                            onChange={(e) => {
                              const swatchHex = e.target.value;
                              setNewValues((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, swatchHex } : item)),
                              );
                            }}
                            placeholder="#1F2937"
                            className="h-7 text-xs font-mono rounded-[4px]"
                          />
                        </div>
                      ) : (
                        <span className="col-span-4 text-[11px] text-muted-foreground">
                          Default deltas below
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label="Remove row"
                        disabled={newValues.length <= 1}
                        onClick={() => setNewValues((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 flex items-center justify-center text-muted-foreground hover:text-destructive disabled:opacity-30"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      <div>
                        <span className="text-[10px] text-muted-foreground">
                          Sale ({formatCurrencyCodeLabel(currency)})
                        </span>
                        <Input
                          type="number"
                          step="0.01"
                          value={row.priceDeltaMajor}
                          onChange={(e) => {
                            const priceDeltaMajor = e.target.value;
                            setNewValues((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, priceDeltaMajor } : item,
                              ),
                            );
                          }}
                          className="h-7 text-xs font-mono rounded-[4px]"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground">Sale %</span>
                        <Input
                          type="number"
                          step="0.01"
                          value={row.priceDeltaPct}
                          onChange={(e) => {
                            const priceDeltaPct = e.target.value;
                            setNewValues((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, priceDeltaPct } : item,
                              ),
                            );
                          }}
                          className="h-7 text-xs font-mono rounded-[4px]"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground">
                          Cost ({formatCurrencyCodeLabel(currency)})
                        </span>
                        <Input
                          type="number"
                          step="0.01"
                          value={row.costDeltaMajor}
                          onChange={(e) => {
                            const costDeltaMajor = e.target.value;
                            setNewValues((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, costDeltaMajor } : item,
                              ),
                            );
                          }}
                          className="h-7 text-xs font-mono rounded-[4px]"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground">Cost %</span>
                        <Input
                          type="number"
                          step="0.01"
                          value={row.costDeltaPct}
                          onChange={(e) => {
                            const costDeltaPct = e.target.value;
                            setNewValues((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, costDeltaPct } : item)),
                            );
                          }}
                          className="h-7 text-xs font-mono rounded-[4px]"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground">Weight (g)</span>
                        <Input
                          type="number"
                          step="1"
                          value={row.weightDeltaGrams}
                          onChange={(e) => {
                            const weightDeltaGrams = e.target.value;
                            setNewValues((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, weightDeltaGrams } : item,
                              ),
                            );
                          }}
                          className="h-7 text-xs font-mono rounded-[4px]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="rounded-[4px]" disabled={mutating}>
                {mutating ? 'Creating...' : 'Create Group'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Option Metadata Dialog */}
      <Dialog open={editOptionOpen} onOpenChange={setEditOptionOpen}>
        <DialogContent className="sm:max-w-md rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="font-headline">Edit Attribute Group</DialogTitle>
            <DialogDescription>
              Update display settings for {selectedOption?.code}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveOptionMetadata} className="flex flex-col gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-opt-name" className="text-xs">
                Name
              </Label>
              <Input
                id="edit-opt-name"
                value={editOptionName}
                onChange={(e) => setEditOptionName(e.target.value)}
                className="h-8 text-xs rounded-[4px]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Display Type</Label>
              <Select
                value={editOptionDisplayType}
                onValueChange={(v) => setEditOptionDisplayType(v as VariantOptionDisplayType)}
              >
                <SelectTrigger className="h-8 text-xs rounded-[4px]">
                  <SelectValue>
                    {
                      (
                        { SELECT: 'Select', COLOR: 'Color', SIZE: 'Size', TEXT: 'Text' } as Record<
                          string,
                          string
                        >
                      )[editOptionDisplayType]
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SELECT">Select</SelectItem>
                  <SelectItem value="COLOR">Color</SelectItem>
                  <SelectItem value="SIZE">Size</SelectItem>
                  <SelectItem value="TEXT">Text</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between py-1">
              <div>
                <p className="text-xs font-medium">Active</p>
                <p className="text-[11px] text-muted-foreground">
                  Available to attach to product templates.
                </p>
              </div>
              <Switch checked={editOptionActive} onCheckedChange={setEditOptionActive} />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setEditOptionOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="rounded-[4px]" disabled={mutating}>
                {mutating ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Option Value Dialog */}
      <Dialog open={addValueOpen} onOpenChange={setAddValueOpen}>
        <DialogContent className="sm:max-w-lg rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="font-headline">
              {editingValue
                ? `Edit ${editingValue.label}`
                : `Add Value to ${selectedOption?.name ?? ''}`}
            </DialogTitle>
            <DialogDescription>
              Set the default price, cost, and weight deltas applied when generating or
              recalculating variant SKUs.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveValue} className="flex flex-col gap-4">
            {valueFormError && (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {valueFormError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="val-label" className="text-xs">
                  Label
                </Label>
                <Input
                  id="val-label"
                  value={valLabel}
                  onChange={(e) => {
                    setValLabel(e.target.value);
                    if (!editingValue && !valCodeTouched) {
                      setValCode(sanitizeOptionCode(e.target.value));
                    }
                  }}
                  placeholder="e.g. XL, Obsidian Black, 1TB"
                  className="h-8 text-xs rounded-[4px]"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="val-code" className="text-xs">
                  Code
                </Label>
                <Input
                  id="val-code"
                  value={valCode}
                  disabled={Boolean(editingValue)}
                  onChange={(e) => {
                    setValCodeTouched(true);
                    setValCode(sanitizeOptionCode(e.target.value));
                  }}
                  placeholder="XL"
                  className="h-8 text-xs font-mono rounded-[4px]"
                  required
                />
              </div>
            </div>

            {selectedOption?.displayType === 'COLOR' && (
              <div className="space-y-1.5">
                <Label htmlFor="val-swatch" className="text-xs">
                  Swatch Color (Hex)
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Pick swatch color"
                    value={isValidHexColor(valSwatch) ? valSwatch : '#1F2937'}
                    onChange={(e) => setValSwatch(e.target.value)}
                    className="h-8 w-10 rounded-[4px] border border-border bg-transparent p-0.5 cursor-pointer"
                  />
                  <Input
                    id="val-swatch"
                    value={valSwatch}
                    onChange={(e) => setValSwatch(e.target.value)}
                    placeholder="#1F2937"
                    className="h-8 text-xs font-mono rounded-[4px]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="val-price-flat" className="text-xs">
                  Sale Price Delta ({formatCurrencyCodeLabel(currency)})
                </Label>
                <Input
                  id="val-price-flat"
                  type="number"
                  step="0.01"
                  value={valPriceMajor}
                  onChange={(e) => setValPriceMajor(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="val-price-pct" className="text-xs">
                  Sale Price Delta (%)
                </Label>
                <Input
                  id="val-price-pct"
                  type="number"
                  step="0.01"
                  value={valPricePct}
                  onChange={(e) => setValPricePct(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="val-cost-flat" className="text-xs">
                  Cost Delta ({formatCurrencyCodeLabel(currency)})
                </Label>
                <Input
                  id="val-cost-flat"
                  type="number"
                  step="0.01"
                  value={valCostMajor}
                  onChange={(e) => setValCostMajor(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="val-cost-pct" className="text-xs">
                  Cost Delta (%)
                </Label>
                <Input
                  id="val-cost-pct"
                  type="number"
                  step="0.01"
                  value={valCostPct}
                  onChange={(e) => setValCostPct(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="val-weight" className="text-xs">
                Weight Delta (grams)
              </Label>
              <Input
                id="val-weight"
                type="number"
                step="1"
                value={valWeightGrams}
                onChange={(e) => setValWeightGrams(e.target.value)}
                className="h-8 text-xs font-mono rounded-[4px]"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setAddValueOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="rounded-[4px]" disabled={mutating}>
                {mutating ? 'Saving...' : editingValue ? 'Save Value' : 'Add Value'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
