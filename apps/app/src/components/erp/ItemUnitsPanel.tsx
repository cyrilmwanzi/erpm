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
import { Link } from '@tanstack/react-router';
import { AlertCircle, Edit3, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import type { AuthSession } from '@/lib/auth';
import { formatCurrency } from '@/lib/erp-logic';
import {
  centsToMajorInput,
  deleteItemUnitPack,
  formatDecimalQty,
  getApiErrorMessage,
  getItemUnits,
  type ItemUnitPackRecord,
  type ItemUnitsDetail,
  listUnits,
  majorInputToCents,
  SALE_PRICE_SOURCE_LABELS,
  type UnitRecord,
  updateItemUnitSettings,
  upsertItemUnitPack,
} from '@/lib/units-api';
import { cn } from '@/lib/utils';

const NO_UNIT = '__none__';

interface ItemUnitsPanelProps {
  itemId: string;
  session: AuthSession | null;
  canEdit: boolean;
  currency: string;
  onPacksCountChange?: (count: number) => void;
}

export function ItemUnitsPanel({
  itemId,
  session,
  canEdit,
  currency,
  onPacksCountChange,
}: ItemUnitsPanelProps) {
  const [detail, setDetail] = React.useState<ItemUnitsDetail | null>(null);
  const [units, setUnits] = React.useState<UnitRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [savingSettings, setSavingSettings] = React.useState(false);
  const [mutatingPack, setMutatingPack] = React.useState(false);

  // Settings form
  const [baseUnitId, setBaseUnitId] = React.useState(NO_UNIT);
  const [defaultPurchaseUnitId, setDefaultPurchaseUnitId] = React.useState(NO_UNIT);
  const [defaultSalesUnitId, setDefaultSalesUnitId] = React.useState(NO_UNIT);
  const [defaultProductionUnitId, setDefaultProductionUnitId] = React.useState(NO_UNIT);

  // Pack dialog
  const [packDialogOpen, setPackDialogOpen] = React.useState(false);
  const [editingPack, setEditingPack] = React.useState<ItemUnitPackRecord | null>(null);
  const [packCode, setPackCode] = React.useState('');
  const [packName, setPackName] = React.useState('');
  const [packUnitId, setPackUnitId] = React.useState(NO_UNIT);
  const [packFactor, setPackFactor] = React.useState('1');
  const [packBarcode, setPackBarcode] = React.useState('');
  const [packSku, setPackSku] = React.useState('');
  const [packSaleOverride, setPackSaleOverride] = React.useState('');
  const [packCostOverride, setPackCostOverride] = React.useState('');
  const [packAllowDecimals, setPackAllowDecimals] = React.useState(false);
  const [packSellable, setPackSellable] = React.useState(true);
  const [packPurchasable, setPackPurchasable] = React.useState(true);
  const [packProducible, setPackProducible] = React.useState(false);
  const [packConsumable, setPackConsumable] = React.useState(false);
  const [packDefaultSales, setPackDefaultSales] = React.useState(false);
  const [packDefaultPurchase, setPackDefaultPurchase] = React.useState(false);
  const [packError, setPackError] = React.useState<string | null>(null);

  const applyDetail = React.useCallback(
    (next: ItemUnitsDetail) => {
      setDetail(next);
      setBaseUnitId(next.baseUnit?.id ?? NO_UNIT);
      setDefaultPurchaseUnitId(next.defaultPurchaseUnit?.id ?? NO_UNIT);
      setDefaultSalesUnitId(next.defaultSalesUnit?.id ?? NO_UNIT);
      setDefaultProductionUnitId(next.defaultProductionUnit?.id ?? NO_UNIT);
      onPacksCountChange?.(next.packs.length);
    },
    [onPacksCountChange],
  );

  const loadData = React.useCallback(async () => {
    if (!session || !itemId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [unitDetail, unitList] = await Promise.all([
        getItemUnits(session, itemId),
        listUnits(session),
      ]);
      applyDetail(unitDetail);
      setUnits(unitList);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load item units and packs.'));
    } finally {
      setLoading(false);
    }
  }, [session, itemId, applyDetail]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveSettings = async () => {
    if (!session || !canEdit || savingSettings) return;
    setSavingSettings(true);
    try {
      const updated = await updateItemUnitSettings(session, itemId, {
        baseUnitId: baseUnitId !== NO_UNIT ? baseUnitId : null,
        defaultPurchaseUnitId: defaultPurchaseUnitId !== NO_UNIT ? defaultPurchaseUnitId : null,
        defaultSalesUnitId: defaultSalesUnitId !== NO_UNIT ? defaultSalesUnitId : null,
        defaultProductionUnitId:
          defaultProductionUnitId !== NO_UNIT ? defaultProductionUnitId : null,
      });
      applyDetail(updated);
      toast.success('Updated item default units.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save unit settings.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const openNewPack = () => {
    setEditingPack(null);
    setPackCode('');
    setPackName('');
    setPackUnitId(NO_UNIT);
    setPackFactor('12');
    setPackBarcode('');
    setPackSku('');
    setPackSaleOverride('');
    setPackCostOverride('');
    setPackAllowDecimals(false);
    setPackSellable(true);
    setPackPurchasable(true);
    setPackProducible(false);
    setPackConsumable(false);
    setPackDefaultSales(false);
    setPackDefaultPurchase(false);
    setPackError(null);
    setPackDialogOpen(true);
  };

  const openEditPack = (pack: ItemUnitPackRecord) => {
    setEditingPack(pack);
    setPackCode(pack.code);
    setPackName(pack.name);
    setPackUnitId(pack.unitId ?? NO_UNIT);
    setPackFactor(pack.conversionFactorDecimal);
    setPackBarcode(pack.barcode ?? '');
    setPackSku(pack.packSku ?? '');
    setPackSaleOverride(centsToMajorInput(pack.salePriceCents));
    setPackCostOverride(centsToMajorInput(pack.costPriceCents));
    setPackAllowDecimals(pack.allowDecimals);
    setPackSellable(pack.isSellable);
    setPackPurchasable(pack.isPurchasable);
    setPackProducible(pack.isProducible);
    setPackConsumable(pack.isConsumable);
    setPackDefaultSales(pack.isDefaultSalesPack);
    setPackDefaultPurchase(pack.isDefaultPurchasePack);
    setPackError(null);
    setPackDialogOpen(true);
  };

  const handleSavePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || mutatingPack) return;
    setPackError(null);

    const code = packCode.trim().toUpperCase();
    const factorNum = Number(packFactor);
    if (!code || !/^[A-Z0-9._-]+$/.test(code)) {
      setPackError('Code is required (letters, numbers, dots, underscores, hyphens).');
      return;
    }
    if (!packName.trim()) {
      setPackError('Pack / unit label is required.');
      return;
    }
    if (!packFactor.trim() || !Number.isFinite(factorNum) || factorNum <= 0) {
      setPackError('Conversion factor must be greater than 0.');
      return;
    }

    const salePriceCents = majorInputToCents(packSaleOverride);
    const costPriceCents = majorInputToCents(packCostOverride);

    setMutatingPack(true);
    try {
      const updated = await upsertItemUnitPack(session, itemId, {
        ...(editingPack ? { id: editingPack.id } : {}),
        code,
        name: packName.trim(),
        unitId: packUnitId !== NO_UNIT ? packUnitId : null,
        conversionFactor: packFactor.trim(),
        barcode: packBarcode.trim() || null,
        packSku: packSku.trim() || null,
        salePriceCents,
        costPriceCents,
        allowDecimals: packAllowDecimals,
        isSellable: packSellable,
        isPurchasable: packPurchasable,
        isProducible: packProducible,
        isConsumable: packConsumable,
        isDefaultSalesPack: packDefaultSales,
        isDefaultPurchasePack: packDefaultPurchase,
        isActive: true,
      });
      applyDetail(updated);
      setPackDialogOpen(false);
      toast.success(editingPack ? `Updated pack ${code}.` : `Added pack ${code}.`);
    } catch (err) {
      setPackError(getApiErrorMessage(err, 'Failed to save unit pack.'));
    } finally {
      setMutatingPack(false);
    }
  };

  const handleDeletePack = async (pack: ItemUnitPackRecord) => {
    if (!session || !canEdit || mutatingPack) return;
    setMutatingPack(true);
    try {
      const updated = await deleteItemUnitPack(session, itemId, pack.id);
      applyDetail(updated);
      toast.success(`Removed pack ${pack.code}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete pack.'));
    } finally {
      setMutatingPack(false);
    }
  };

  if (loading && !detail) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center text-xs text-muted-foreground">
        Loading unit settings and pack definitions...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="bg-status-error-bg border border-destructive/30 rounded-[6px] px-4 py-3 text-xs text-status-error-fg flex items-center justify-between"
      >
        <div className="flex items-center gap-2">
          <AlertCircle className="size-4 shrink-0" />
          <span>{loadError}</span>
        </div>
        <Button variant="outline" size="xs" onClick={() => void loadData()}>
          Retry
        </Button>
      </div>
    );
  }

  const baseUnitLabel = detail?.baseUnit?.symbol ?? detail?.unitOfMeasure ?? 'unit';
  const parsedFactor = Number(packFactor);
  const autoSalePreviewCents =
    detail && Number.isFinite(parsedFactor) && parsedFactor > 0
      ? Math.round(detail.baseSalePriceCents * parsedFactor)
      : 0;
  const autoCostPreviewCents =
    detail && Number.isFinite(parsedFactor) && parsedFactor > 0
      ? Math.round(detail.baseCostPriceCents * parsedFactor)
      : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Default Units Settings */}
      <div className="bg-card border border-border rounded-[6px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Default Workflow Units</h3>
            <p className="text-[11px] text-muted-foreground">
              Inventory tracks stock in the base unit. Configure defaults for purchasing, retail
              sales, and production.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="xs" render={<Link to="/units" />}>
              Manage Org Units
            </Button>
            {canEdit ? (
              <Button
                size="xs"
                className="gap-1"
                disabled={savingSettings}
                onClick={() => void handleSaveSettings()}
              >
                {savingSettings ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Save className="size-3" />
                )}
                <span>Save Defaults</span>
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Base Stock Unit', value: baseUnitId, setter: setBaseUnitId },
            {
              label: 'Default Purchase Unit',
              value: defaultPurchaseUnitId,
              setter: setDefaultPurchaseUnitId,
            },
            {
              label: 'Default Sales Unit',
              value: defaultSalesUnitId,
              setter: setDefaultSalesUnitId,
            },
            {
              label: 'Default Production Unit',
              value: defaultProductionUnitId,
              setter: setDefaultProductionUnitId,
            },
          ].map((field) => (
            <div key={field.label} className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">{field.label}</Label>
              <Select
                value={field.value}
                disabled={!canEdit}
                onValueChange={(v) => v && field.setter(v)}
              >
                <SelectTrigger className="h-8 rounded-[4px] text-xs">
                  <SelectValue placeholder="Unassigned">
                    {field.value === NO_UNIT
                      ? `Unassigned (${baseUnitLabel})`
                      : (() => {
                          const u = units.find((unit) => unit.id === field.value);
                          return u ? `${u.code} — ${u.name} (${u.symbol})` : undefined;
                        })()}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_UNIT}>Unassigned ({baseUnitLabel})</SelectItem>
                  {units.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.code} — {u.name} ({u.symbol})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      </div>

      {/* Multi-Unit Packs & Pricing Overrides Table */}
      <div className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Packs & Unit Conversions</h3>
            <p className="text-[11px] text-muted-foreground">
              Define bulk crates, inner boxes, or retail packs with optional price overrides
              (auto-calculates from base price when left blank).
            </p>
          </div>
          {canEdit ? (
            <Button size="sm" className="h-8 rounded-[4px] gap-1 text-xs" onClick={openNewPack}>
              <Plus className="size-3.5" />
              <span>Add Pack / Unit</span>
            </Button>
          ) : null}
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="text-[11px] uppercase w-28">Code</TableHead>
              <TableHead className="text-[11px] uppercase">Label</TableHead>
              <TableHead className="text-[11px] uppercase text-right w-32">To Base</TableHead>
              <TableHead className="text-[11px] uppercase w-32">Barcode</TableHead>
              <TableHead className="text-[11px] uppercase text-right w-36">Sale Price</TableHead>
              <TableHead className="text-[11px] uppercase text-right w-28">Cost</TableHead>
              <TableHead className="text-[11px] uppercase w-36">Usage</TableHead>
              <TableHead className="text-[11px] uppercase text-right w-24">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(detail?.packs ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-xs text-muted-foreground">
                  No custom packs defined yet. This item trades in its base unit ({baseUnitLabel}).
                </TableCell>
              </TableRow>
            ) : (
              (detail?.packs ?? []).map((pack) => {
                const usageFlags = [
                  pack.isSellable ? 'Sell' : null,
                  pack.isPurchasable ? 'Buy' : null,
                  pack.isProducible ? 'Prod' : null,
                  pack.isConsumable ? 'Use' : null,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <TableRow key={pack.id} className={cn(!pack.isActive && 'opacity-55')}>
                    <TableCell className="font-mono text-xs font-semibold">{pack.code}</TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium">{pack.name}</div>
                      {pack.isDefaultSalesPack || pack.isDefaultPurchasePack ? (
                        <div className="text-[10px] text-primary">
                          {[
                            pack.isDefaultSalesPack ? 'Default Sales' : null,
                            pack.isDefaultPurchasePack ? 'Default PO' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-right tabular-nums">
                      ×{formatDecimalQty(pack.conversionFactorDecimal)} {baseUnitLabel}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">
                      {pack.barcode || '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(pack.effectiveSalePriceCents / 100, currency)}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {SALE_PRICE_SOURCE_LABELS[pack.salePriceSource]}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-right tabular-nums">
                      {formatCurrency(pack.effectiveCostPriceCents / 100, currency)}
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      {usageFlags || '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      {canEdit ? (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit pack ${pack.code}`}
                            onClick={() => openEditPack(pack)}
                          >
                            <Edit3 className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete pack ${pack.code}`}
                            disabled={mutatingPack}
                            onClick={() => void handleDeletePack(pack)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add / Edit Pack Dialog */}
      <Dialog open={packDialogOpen} onOpenChange={setPackDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-headline">
              {editingPack ? `Edit Pack ${editingPack.code}` : 'Add Pack / Alternate Unit'}
            </DialogTitle>
            <DialogDescription>
              Configure conversion to {baseUnitLabel}, barcode scanning, and optional sale/cost
              price overrides.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePack} className="space-y-3.5">
            {packError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {packError}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="pack-code" className="text-xs">
                  Code
                </Label>
                <Input
                  id="pack-code"
                  value={packCode}
                  onChange={(e) => setPackCode(e.target.value.toUpperCase())}
                  placeholder="CASE-12, BAG-5KG"
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pack-name" className="text-xs">
                  Display Label
                </Label>
                <Input
                  id="pack-name"
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  placeholder="Case of 12"
                  className="h-8 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Linked Unit (Optional)</Label>
                <Select value={packUnitId} onValueChange={(v) => v && setPackUnitId(v)}>
                  <SelectTrigger className="h-8 rounded-[4px] text-xs">
                    <SelectValue placeholder="None">
                      {packUnitId === NO_UNIT
                        ? 'Custom pack'
                        : (() => {
                            const u = units.find((unit) => unit.id === packUnitId);
                            return u ? `${u.code} (${u.symbol})` : undefined;
                          })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_UNIT}>Custom pack</SelectItem>
                    {units.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.code} ({u.symbol})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pack-factor" className="text-xs">
                  Factor (in {baseUnitLabel})
                </Label>
                <Input
                  id="pack-factor"
                  type="number"
                  step="any"
                  min="0"
                  value={packFactor}
                  onChange={(e) => setPackFactor(e.target.value)}
                  placeholder="12"
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="pack-sale" className="text-xs">
                  Sale Price Override
                </Label>
                <Input
                  id="pack-sale"
                  type="number"
                  step="0.01"
                  min="0"
                  value={packSaleOverride}
                  onChange={(e) => setPackSaleOverride(e.target.value)}
                  placeholder={`Auto: ${(autoSalePreviewCents / 100).toFixed(2)}`}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pack-cost" className="text-xs">
                  Cost Price Override
                </Label>
                <Input
                  id="pack-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={packCostOverride}
                  onChange={(e) => setPackCostOverride(e.target.value)}
                  placeholder={`Auto: ${(autoCostPreviewCents / 100).toFixed(2)}`}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="pack-barcode" className="text-xs">
                  Pack Barcode / EAN
                </Label>
                <Input
                  id="pack-barcode"
                  value={packBarcode}
                  onChange={(e) => setPackBarcode(e.target.value)}
                  placeholder="Optional"
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pack-sku" className="text-xs">
                  Pack SKU Override
                </Label>
                <Input
                  id="pack-sku"
                  value={packSku}
                  onChange={(e) => setPackSku(e.target.value)}
                  placeholder="Optional"
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-2 pt-2 border-t border-border text-xs">
              <div className="flex items-center justify-between">
                <span>Sellable (POS / Orders)</span>
                <Switch checked={packSellable} onCheckedChange={setPackSellable} />
              </div>
              <div className="flex items-center justify-between">
                <span>Purchasable (POs)</span>
                <Switch checked={packPurchasable} onCheckedChange={setPackPurchasable} />
              </div>
              <div className="flex items-center justify-between">
                <span>Allow decimals</span>
                <Switch checked={packAllowDecimals} onCheckedChange={setPackAllowDecimals} />
              </div>
              <div className="flex items-center justify-between">
                <span>Producible output</span>
                <Switch checked={packProducible} onCheckedChange={setPackProducible} />
              </div>
              <div className="flex items-center justify-between">
                <span>Consumable input</span>
                <Switch checked={packConsumable} onCheckedChange={setPackConsumable} />
              </div>
              <div className="flex items-center justify-between">
                <span>Default sales pack</span>
                <Switch checked={packDefaultSales} onCheckedChange={setPackDefaultSales} />
              </div>
              <div className="flex items-center justify-between">
                <span>Default purchase pack</span>
                <Switch checked={packDefaultPurchase} onCheckedChange={setPackDefaultPurchase} />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setPackDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="rounded-[4px]" disabled={mutatingPack}>
                {mutatingPack ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
                <span>{editingPack ? 'Save Pack' : 'Add Pack'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
