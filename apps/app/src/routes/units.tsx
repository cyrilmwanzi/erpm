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
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { createFileRoute } from '@tanstack/react-router';
import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  Calculator,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Ruler,
  Search,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { useAuth } from '@/lib/auth-context';
import { hasErpPermission } from '@/lib/permissions';
import {
  convertQuantity,
  createUnit,
  deleteConversion,
  formatDecimalQty,
  getApiErrorMessage,
  listConversions,
  listUnits,
  UNIT_DIMENSION_LABELS,
  UNIT_DIMENSIONS,
  type UnitConversionRecord,
  type UnitConvertResult,
  type UnitDimension,
  type UnitRecord,
  updateUnit,
  upsertConversion,
} from '@/lib/units-api';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/units')({
  component: UnitsPage,
});

function sanitizeUnitCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_{2,}/g, '_');
}

function UnitsPage() {
  const { session } = useAuth();
  const canRead = hasErpPermission(session, { item: ['read'] });
  const canCreate = hasErpPermission(session, { item: ['create'] });
  const canUpdate = hasErpPermission(session, { item: ['update'] });

  const [units, setUnits] = React.useState<UnitRecord[]>([]);
  const [conversions, setConversions] = React.useState<UnitConversionRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [mutating, setMutating] = React.useState(false);

  const [search, setSearch] = React.useState('');
  const [dimensionFilter, setDimensionFilter] = React.useState<'ALL' | UnitDimension>('ALL');
  const [includeInactive, setIncludeInactive] = React.useState(false);

  // Unit dialog state
  const [unitDialogOpen, setUnitDialogOpen] = React.useState(false);
  const [editingUnit, setEditingUnit] = React.useState<UnitRecord | null>(null);
  const [unitCode, setUnitCode] = React.useState('');
  const [unitName, setUnitName] = React.useState('');
  const [unitSymbol, setUnitSymbol] = React.useState('');
  const [unitDimension, setUnitDimension] = React.useState<UnitDimension>('COUNT');
  const [unitAllowDecimals, setUnitAllowDecimals] = React.useState(false);
  const [unitDecimalPlaces, setUnitDecimalPlaces] = React.useState('0');
  const [unitIsBase, setUnitIsBase] = React.useState(false);
  const [unitNotes, setUnitNotes] = React.useState('');
  const [unitError, setUnitError] = React.useState<string | null>(null);

  // Conversion dialog state
  const [convDialogOpen, setConvDialogOpen] = React.useState(false);
  const [convFromId, setConvFromId] = React.useState('');
  const [convToId, setConvToId] = React.useState('');
  const [convFactor, setConvFactor] = React.useState('1');
  const [convExact, setConvExact] = React.useState(true);
  const [convNotes, setConvNotes] = React.useState('');
  const [convError, setConvError] = React.useState<string | null>(null);

  // Live converter state
  const [calcQty, setCalcQty] = React.useState('1');
  const [calcFromId, setCalcFromId] = React.useState('');
  const [calcToId, setCalcToId] = React.useState('');
  const [calcResult, setCalcResult] = React.useState<UnitConvertResult | null>(null);
  const [calcError, setCalcError] = React.useState<string | null>(null);
  const [calcLoading, setCalcLoading] = React.useState(false);

  const loadData = React.useCallback(async () => {
    if (!session || !canRead) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [unitList, convList] = await Promise.all([
        listUnits(session, { includeInactive: true }),
        listConversions(session, { includeInactive: true }),
      ]);
      setUnits(unitList);
      setConversions(convList);
      if (unitList.length >= 2) {
        setCalcFromId((prev) => prev || unitList[0]?.id || '');
        setCalcToId((prev) => prev || unitList[1]?.id || '');
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load units and conversion rules.'));
    } finally {
      setLoading(false);
    }
  }, [session, canRead]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeUnits = React.useMemo(() => units.filter((u) => u.isActive), [units]);

  const filteredUnits = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((u) => {
      if (!includeInactive && !u.isActive) return false;
      if (dimensionFilter !== 'ALL' && u.dimension !== dimensionFilter) return false;
      if (
        q &&
        !u.code.toLowerCase().includes(q) &&
        !u.name.toLowerCase().includes(q) &&
        !u.symbol.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [units, search, dimensionFilter, includeInactive]);

  const filteredConversions = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversions.filter((c) => {
      if (!includeInactive && !c.isActive) return false;
      if (
        dimensionFilter !== 'ALL' &&
        c.fromUnit.dimension !== dimensionFilter &&
        c.toUnit.dimension !== dimensionFilter
      ) {
        return false;
      }
      if (
        q &&
        !c.fromUnit.code.toLowerCase().includes(q) &&
        !c.fromUnit.name.toLowerCase().includes(q) &&
        !c.toUnit.code.toLowerCase().includes(q) &&
        !c.toUnit.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [conversions, search, dimensionFilter, includeInactive]);

  const dimensionCounts = React.useMemo(() => {
    const counts = new Map<UnitDimension, number>();
    for (const u of units) {
      if (!u.isActive && !includeInactive) continue;
      counts.set(u.dimension, (counts.get(u.dimension) ?? 0) + 1);
    }
    return counts;
  }, [units, includeInactive]);

  const openNewUnit = () => {
    setEditingUnit(null);
    setUnitCode('');
    setUnitName('');
    setUnitSymbol('');
    setUnitDimension(dimensionFilter === 'ALL' ? 'WEIGHT' : dimensionFilter);
    setUnitAllowDecimals(true);
    setUnitDecimalPlaces('3');
    setUnitIsBase(false);
    setUnitNotes('');
    setUnitError(null);
    setUnitDialogOpen(true);
  };

  const openEditUnit = (unit: UnitRecord) => {
    setEditingUnit(unit);
    setUnitCode(unit.code);
    setUnitName(unit.name);
    setUnitSymbol(unit.symbol);
    setUnitDimension(unit.dimension);
    setUnitAllowDecimals(unit.allowDecimals);
    setUnitDecimalPlaces(String(unit.decimalPlaces));
    setUnitIsBase(unit.isBaseForDimension);
    setUnitNotes(unit.notes ?? '');
    setUnitError(null);
    setUnitDialogOpen(true);
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || mutating) return;
    setUnitError(null);
    const cleanedCode = sanitizeUnitCode(unitCode);
    const parsedPlaces = Number.parseInt(unitDecimalPlaces, 10);
    if (!editingUnit && !cleanedCode) {
      setUnitError('Unit code is required (letters, numbers, underscores).');
      return;
    }
    if (!unitName.trim() || !unitSymbol.trim()) {
      setUnitError('Name and symbol are required.');
      return;
    }
    if (!Number.isFinite(parsedPlaces) || parsedPlaces < 0 || parsedPlaces > 6) {
      setUnitError('Decimal places must be between 0 and 6.');
      return;
    }

    setMutating(true);
    try {
      if (editingUnit) {
        await updateUnit(session, editingUnit.id, {
          name: unitName.trim(),
          symbol: unitSymbol.trim(),
          dimension: unitDimension,
          allowDecimals: unitAllowDecimals,
          decimalPlaces: unitAllowDecimals ? parsedPlaces : 0,
          isBaseForDimension: unitIsBase,
          notes: unitNotes.trim() || null,
        });
        toast.success(`Updated unit ${editingUnit.code}.`);
      } else {
        await createUnit(session, {
          code: cleanedCode,
          name: unitName.trim(),
          symbol: unitSymbol.trim(),
          dimension: unitDimension,
          allowDecimals: unitAllowDecimals,
          decimalPlaces: unitAllowDecimals ? parsedPlaces : 0,
          isBaseForDimension: unitIsBase,
          notes: unitNotes.trim() || null,
        });
        toast.success(`Created unit ${cleanedCode}.`);
      }
      setUnitDialogOpen(false);
      await loadData();
    } catch (err) {
      setUnitError(getApiErrorMessage(err, 'Failed to save unit.'));
    } finally {
      setMutating(false);
    }
  };

  const handleToggleUnitActive = async (unit: UnitRecord) => {
    if (!session || !canUpdate || mutating) return;
    setMutating(true);
    try {
      await updateUnit(session, unit.id, { isActive: !unit.isActive });
      toast.success(`${unit.code} ${unit.isActive ? 'archived' : 'reactivated'}.`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update unit status.'));
    } finally {
      setMutating(false);
    }
  };

  const openNewConversion = (prefill?: UnitConversionRecord) => {
    if (prefill) {
      setConvFromId(prefill.fromUnitId);
      setConvToId(prefill.toUnitId);
      setConvFactor(prefill.factorDecimal);
      setConvExact(prefill.isExact);
      setConvNotes(prefill.notes ?? '');
    } else {
      setConvFromId(activeUnits[0]?.id ?? '');
      setConvToId(activeUnits[1]?.id ?? '');
      setConvFactor('1');
      setConvExact(true);
      setConvNotes('');
    }
    setConvError(null);
    setConvDialogOpen(true);
  };

  const handleSaveConversion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || mutating) return;
    setConvError(null);
    if (!convFromId || !convToId) {
      setConvError('Select both source and target units.');
      return;
    }
    if (convFromId === convToId) {
      setConvError('Source and target units must be different.');
      return;
    }
    const factorNum = Number(convFactor);
    if (!convFactor.trim() || !Number.isFinite(factorNum) || factorNum <= 0) {
      setConvError('Factor must be a positive number.');
      return;
    }

    setMutating(true);
    try {
      await upsertConversion(session, {
        fromUnitId: convFromId,
        toUnitId: convToId,
        factor: convFactor.trim(),
        isExact: convExact,
        notes: convNotes.trim() || null,
        isActive: true,
      });
      toast.success('Saved conversion rule.');
      setConvDialogOpen(false);
      await loadData();
    } catch (err) {
      setConvError(getApiErrorMessage(err, 'Failed to save conversion rule.'));
    } finally {
      setMutating(false);
    }
  };

  const handleDeleteConversion = async (conv: UnitConversionRecord) => {
    if (!session || !canUpdate || mutating) return;
    setMutating(true);
    try {
      await deleteConversion(session, conv.id);
      toast.success(`Removed conversion ${conv.fromUnit.code} -> ${conv.toUnit.code}.`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete conversion rule.'));
    } finally {
      setMutating(false);
    }
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || calcLoading) return;
    setCalcError(null);
    setCalcResult(null);
    const qtyNum = Number(calcQty);
    if (!calcQty.trim() || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      setCalcError('Enter a positive quantity.');
      return;
    }
    if (!calcFromId || !calcToId) {
      setCalcError('Select both units.');
      return;
    }
    setCalcLoading(true);
    try {
      const result = await convertQuantity(session, {
        quantity: calcQty.trim(),
        fromUnitId: calcFromId,
        toUnitId: calcToId,
      });
      setCalcResult(result);
    } catch (err) {
      setCalcError(getApiErrorMessage(err, 'No conversion path found between these units.'));
    } finally {
      setCalcLoading(false);
    }
  };

  if (!canRead) {
    return (
      <AccessDeniedState
        title="Units Restricted"
        description="Your role does not have permission to view units of measure and conversion rules."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-2xl font-bold tracking-tight">Units & Conversions</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Organization unit library, fractional decimal precision, and global conversion factors.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px] gap-1.5 text-xs"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          {canCreate ? (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px] gap-1.5 text-xs"
                onClick={() => openNewConversion()}
              >
                <ArrowRightLeft className="size-3.5" />
                <span>Add Rule</span>
              </Button>
              <Button size="sm" className="h-8 rounded-[4px] gap-1.5 text-xs" onClick={openNewUnit}>
                <Plus className="size-3.5" />
                <span>New Unit</span>
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="px-4 py-3 rounded-[6px] bg-status-error-bg border border-destructive/30 text-status-error-fg text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button variant="outline" size="xs" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* Inline Live Converter Strip */}
      <form
        onSubmit={handleConvert}
        className="bg-card border border-border rounded-[6px] px-4 py-3 flex flex-wrap items-end gap-3"
      >
        <div className="flex items-center gap-2 mr-1 self-center">
          <Calculator className="size-4 text-primary" />
          <span className="text-xs font-semibold">Quick Convert</span>
        </div>
        <div className="w-24 space-y-1">
          <Label htmlFor="calc-qty" className="text-[10px] uppercase text-muted-foreground">
            Qty
          </Label>
          <Input
            id="calc-qty"
            type="number"
            step="any"
            min="0"
            value={calcQty}
            onChange={(e) => setCalcQty(e.target.value)}
            className="h-8 rounded-[4px] font-mono text-xs"
          />
        </div>
        <div className="w-40 space-y-1">
          <Label className="text-[10px] uppercase text-muted-foreground">From</Label>
          <Select value={calcFromId} onValueChange={(v) => v && setCalcFromId(v)}>
            <SelectTrigger className="h-8 rounded-[4px] text-xs">
              <SelectValue placeholder="Unit">
                {(() => {
                  const u = activeUnits.find((unit) => unit.id === calcFromId);
                  return u ? `${u.code} (${u.symbol})` : undefined;
                })()}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {activeUnits.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.code} ({u.symbol})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <ArrowRight className="size-3.5 text-muted-foreground mb-2 shrink-0" />
        <div className="w-40 space-y-1">
          <Label className="text-[10px] uppercase text-muted-foreground">To</Label>
          <Select value={calcToId} onValueChange={(v) => v && setCalcToId(v)}>
            <SelectTrigger className="h-8 rounded-[4px] text-xs">
              <SelectValue placeholder="Unit">
                {(() => {
                  const u = activeUnits.find((unit) => unit.id === calcToId);
                  return u ? `${u.code} (${u.symbol})` : undefined;
                })()}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {activeUnits.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.code} ({u.symbol})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          className="h-8 rounded-[4px] text-xs"
          disabled={calcLoading}
        >
          {calcLoading ? <Loader2 className="size-3.5 animate-spin" /> : 'Convert'}
        </Button>
        {calcResult ? (
          <div className="ml-auto flex items-center gap-2 px-3 py-1.5 rounded-[4px] bg-surface-subtle border border-border text-xs font-mono">
            <span className="text-muted-foreground">
              {formatDecimalQty(calcResult.inputQuantityDecimal, 6)} {calcResult.fromUnit.symbol}
            </span>
            <span className="text-muted-foreground">=</span>
            <span className="font-bold text-foreground">
              {formatDecimalQty(calcResult.resultQuantityDecimal, 6)} {calcResult.toUnit.symbol}
            </span>
            <span className="text-[10px] text-muted-foreground">
              (×{formatDecimalQty(calcResult.factorDecimal, 6)})
            </span>
          </div>
        ) : calcError ? (
          <span className="text-xs text-status-error-fg ml-auto">{calcError}</span>
        ) : null}
      </form>

      {/* Filter Bar */}
      <div className="bg-card border border-border rounded-[6px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, name, symbol..."
              className="h-8 pl-8 rounded-[4px] text-xs"
            />
          </div>
          <Select
            value={dimensionFilter}
            onValueChange={(v) => v && setDimensionFilter(v as 'ALL' | UnitDimension)}
          >
            <SelectTrigger className="h-8 w-40 rounded-[4px] text-xs">
              <SelectValue>
                {dimensionFilter === 'ALL'
                  ? `All Dimensions (${units.length})`
                  : `${UNIT_DIMENSION_LABELS[dimensionFilter]} (${dimensionCounts.get(dimensionFilter) ?? 0})`}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Dimensions ({units.length})</SelectItem>
              {UNIT_DIMENSIONS.map((dim) => (
                <SelectItem key={dim} value={dim}>
                  {UNIT_DIMENSION_LABELS[dim]} ({dimensionCounts.get(dim) ?? 0})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <Switch
            id="show-inactive-units"
            checked={includeInactive}
            onCheckedChange={setIncludeInactive}
          />
          <Label htmlFor="show-inactive-units" className="text-xs text-muted-foreground">
            Show archived
          </Label>
        </div>
      </div>

      {/* Main Dense Tables */}
      <Tabs defaultValue="units" className="w-full gap-4">
        <div className="bg-card border border-border rounded-[6px] px-4">
          <TabsList variant="line" className="border-b-0">
            <TabsTrigger value="units">
              <Ruler />
              <span>Units Library</span>
              <TabBadge>{filteredUnits.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="conversions">
              <ArrowRightLeft />
              <span>Conversion Rules</span>
              <TabBadge>{filteredConversions.length}</TabBadge>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="units">
          <div className="bg-card border border-border rounded-[6px] overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase w-28">Code</TableHead>
                  <TableHead className="text-[11px] uppercase">Name</TableHead>
                  <TableHead className="text-[11px] uppercase w-20">Symbol</TableHead>
                  <TableHead className="text-[11px] uppercase w-28">Dimension</TableHead>
                  <TableHead className="text-[11px] uppercase w-28">Decimals</TableHead>
                  <TableHead className="text-[11px] uppercase w-24">Role</TableHead>
                  <TableHead className="text-[11px] uppercase w-24">Active</TableHead>
                  <TableHead className="text-[11px] uppercase text-right w-20">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && units.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="text-center py-8 text-xs text-muted-foreground"
                    >
                      Loading units library...
                    </TableCell>
                  </TableRow>
                ) : filteredUnits.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="text-center py-8 text-xs text-muted-foreground"
                    >
                      No units match the current filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredUnits.map((unit) => (
                    <TableRow key={unit.id} className={cn(!unit.isActive && 'opacity-55')}>
                      <TableCell className="font-mono text-xs font-semibold">{unit.code}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{unit.name}</div>
                        {unit.notes ? (
                          <div className="text-[11px] text-muted-foreground truncate max-w-xs">
                            {unit.notes}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{unit.symbol}</TableCell>
                      <TableCell className="text-xs">
                        {UNIT_DIMENSION_LABELS[unit.dimension]}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {unit.allowDecimals ? `Up to ${unit.decimalPlaces}` : 'Whole (0)'}
                      </TableCell>
                      <TableCell className="text-[11px]">
                        {unit.isBaseForDimension ? (
                          <span className="font-semibold text-primary">Base</span>
                        ) : unit.isSystem ? (
                          <span className="text-muted-foreground">System</span>
                        ) : (
                          <span className="text-muted-foreground">Custom</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={unit.isActive}
                          disabled={!canUpdate || mutating}
                          onCheckedChange={() => void handleToggleUnitActive(unit)}
                          aria-label={`Toggle ${unit.code} active`}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        {canUpdate ? (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${unit.code}`}
                            onClick={() => openEditUnit(unit)}
                          >
                            <Edit3 className="size-3.5" />
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="conversions">
          <div className="bg-card border border-border rounded-[6px] overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">From Unit</TableHead>
                  <TableHead className="text-[11px] uppercase w-12 text-center">To</TableHead>
                  <TableHead className="text-[11px] uppercase">To Unit</TableHead>
                  <TableHead className="text-[11px] uppercase text-right w-40">Factor</TableHead>
                  <TableHead className="text-[11px] uppercase w-28">Precision</TableHead>
                  <TableHead className="text-[11px] uppercase">Notes</TableHead>
                  <TableHead className="text-[11px] uppercase text-right w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredConversions.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center py-8 text-xs text-muted-foreground"
                    >
                      No conversion rules match the current filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredConversions.map((conv) => (
                    <TableRow key={conv.id} className={cn(!conv.isActive && 'opacity-55')}>
                      <TableCell className="text-xs">
                        <span className="font-mono font-semibold">{conv.fromUnit.code}</span>
                        <span className="text-muted-foreground ml-1.5">
                          {conv.fromUnit.name} ({conv.fromUnit.symbol})
                        </span>
                      </TableCell>
                      <TableCell className="text-center text-muted-foreground">
                        <ArrowRight className="size-3.5 inline" />
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-mono font-semibold">{conv.toUnit.code}</span>
                        <span className="text-muted-foreground ml-1.5">
                          {conv.toUnit.name} ({conv.toUnit.symbol})
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-right tabular-nums">
                        1 {conv.fromUnit.symbol} = {formatDecimalQty(conv.factorDecimal, 6)}{' '}
                        {conv.toUnit.symbol}
                      </TableCell>
                      <TableCell className="text-xs">
                        {conv.isExact ? 'Exact' : 'Approx.'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                        {conv.notes || '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        {canUpdate ? (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Edit conversion ${conv.fromUnit.code} to ${conv.toUnit.code}`}
                              onClick={() => openNewConversion(conv)}
                            >
                              <Edit3 className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Delete conversion ${conv.fromUnit.code} to ${conv.toUnit.code}`}
                              disabled={mutating}
                              onClick={() => void handleDeleteConversion(conv)}
                            >
                              <Trash2 className="size-3.5 text-destructive" />
                            </Button>
                          </div>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Create / Edit Unit Dialog */}
      <Dialog open={unitDialogOpen} onOpenChange={setUnitDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-headline">
              {editingUnit ? `Edit Unit ${editingUnit.code}` : 'New Unit of Measure'}
            </DialogTitle>
            <DialogDescription>
              Define unit symbols, measurement dimension, and fractional decimal precision.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveUnit} className="space-y-3.5">
            {unitError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {unitError}
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="unit-code" className="text-xs">
                  Code
                </Label>
                <Input
                  id="unit-code"
                  value={unitCode}
                  disabled={Boolean(editingUnit)}
                  onChange={(e) => setUnitCode(e.target.value.toUpperCase())}
                  placeholder="KG, BOX_12, ML"
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="unit-symbol" className="text-xs">
                  Symbol
                </Label>
                <Input
                  id="unit-symbol"
                  value={unitSymbol}
                  onChange={(e) => setUnitSymbol(e.target.value)}
                  placeholder="kg, bx, mL"
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="unit-name" className="text-xs">
                Name
              </Label>
              <Input
                id="unit-name"
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                placeholder="Kilogram"
                className="h-8 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Dimension</Label>
                <Select
                  value={unitDimension}
                  onValueChange={(v) => v && setUnitDimension(v as UnitDimension)}
                >
                  <SelectTrigger className="h-8 rounded-[4px] text-xs">
                    <SelectValue>{UNIT_DIMENSION_LABELS[unitDimension]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {UNIT_DIMENSIONS.map((dim) => (
                      <SelectItem key={dim} value={dim}>
                        {UNIT_DIMENSION_LABELS[dim]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="unit-decimals" className="text-xs">
                  Decimal Places
                </Label>
                <Input
                  id="unit-decimals"
                  type="number"
                  min={0}
                  max={6}
                  disabled={!unitAllowDecimals}
                  value={unitAllowDecimals ? unitDecimalPlaces : '0'}
                  onChange={(e) => setUnitDecimalPlaces(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <Label htmlFor="unit-allow-dec" className="text-xs">
                Allow fractional quantities
              </Label>
              <Switch
                id="unit-allow-dec"
                checked={unitAllowDecimals}
                onCheckedChange={setUnitAllowDecimals}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="unit-is-base" className="text-xs">
                Base unit for dimension
              </Label>
              <Switch id="unit-is-base" checked={unitIsBase} onCheckedChange={setUnitIsBase} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="unit-notes" className="text-xs">
                Notes
              </Label>
              <Input
                id="unit-notes"
                value={unitNotes}
                onChange={(e) => setUnitNotes(e.target.value)}
                placeholder="Optional guidance for warehouse & POS teams"
                className="h-8 rounded-[4px] text-xs"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setUnitDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="rounded-[4px]" disabled={mutating}>
                {mutating ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
                <span>{editingUnit ? 'Save Changes' : 'Create Unit'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Conversion Dialog */}
      <Dialog open={convDialogOpen} onOpenChange={setConvDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-headline">Conversion Rule</DialogTitle>
            <DialogDescription>
              Define how many target units equal 1 source unit. Reverse paths resolve automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveConversion} className="space-y-3.5">
            {convError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {convError}
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">From Unit</Label>
                <Select value={convFromId} onValueChange={(v) => v && setConvFromId(v)}>
                  <SelectTrigger className="h-8 rounded-[4px] text-xs">
                    <SelectValue placeholder="Select unit">
                      {(() => {
                        const u = activeUnits.find((unit) => unit.id === convFromId);
                        return u ? `${u.code} (${u.symbol})` : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {activeUnits.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.code} ({u.symbol})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">To Unit</Label>
                <Select value={convToId} onValueChange={(v) => v && setConvToId(v)}>
                  <SelectTrigger className="h-8 rounded-[4px] text-xs">
                    <SelectValue placeholder="Select unit">
                      {(() => {
                        const u = activeUnits.find((unit) => unit.id === convToId);
                        return u ? `${u.code} (${u.symbol})` : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {activeUnits.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.code} ({u.symbol})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="conv-factor" className="text-xs">
                Conversion Factor (1 From = X To)
              </Label>
              <Input
                id="conv-factor"
                type="number"
                step="any"
                min="0"
                value={convFactor}
                onChange={(e) => setConvFactor(e.target.value)}
                placeholder="1000"
                className="h-8 rounded-[4px] font-mono text-xs"
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="conv-exact" className="text-xs">
                Exact mathematical conversion
              </Label>
              <Switch id="conv-exact" checked={convExact} onCheckedChange={setConvExact} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="conv-notes" className="text-xs">
                Notes
              </Label>
              <Input
                id="conv-notes"
                value={convNotes}
                onChange={(e) => setConvNotes(e.target.value)}
                placeholder="Optional note"
                className="h-8 rounded-[4px] text-xs"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setConvDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="rounded-[4px]" disabled={mutating}>
                {mutating ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
                <span>Save Rule</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
