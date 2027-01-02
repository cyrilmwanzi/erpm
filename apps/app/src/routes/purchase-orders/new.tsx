import { Button } from '@scace/ui/button';
import { DatePicker } from '@scace/ui/date-picker';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { AlertCircle, ArrowLeft, Loader2, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { useAuth } from '@/lib/auth-context';
import { formatCurrency, formatCurrencyCodeLabel } from '@/lib/erp-logic';
import { hasErpPermission } from '@/lib/permissions';
import {
  createPurchaseOrder,
  fetchCreatePoReferenceData,
  getApiErrorMessage,
} from '@/lib/procurement-api';
import { useWorkspace } from '@/lib/store';
import {
  formatDecimalQty,
  getItemUnits,
  type ItemUnitsDetail,
  listUnits,
  type UnitRecord,
} from '@/lib/units-api';
import type { Branch, CatalogItem, Supplier } from '@/types/erp';

const BASE_UNIT_VALUE = '__base__';

export const Route = createFileRoute('/purchase-orders/new')({
  validateSearch: (search: Record<string, unknown>): { supplierId?: string } => ({
    supplierId: typeof search.supplierId === 'string' ? search.supplierId : undefined,
  }),
  component: CreatePurchaseOrderPage,
});

interface DraftPoLine {
  key: string;
  itemId: string;
  packId: string;
  unitId: string;
  orderedQty: number;
  unitCost: number;
  supplierSku: string;
}

function defaultExpectedDate(): string {
  const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

export function CreatePurchaseOrderPage() {
  const { session } = useAuth();
  const { state } = useWorkspace();
  const navigate = useNavigate();
  const search = Route.useSearch();

  const canCreatePo = hasErpPermission(session, { purchaseOrder: ['create'] });

  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [items, setItems] = React.useState<CatalogItem[]>([]);
  const [units, setUnits] = React.useState<UnitRecord[]>([]);
  const [itemUnitsCache, setItemUnitsCache] = React.useState<Record<string, ItemUnitsDetail>>({});
  const [currency, setCurrency] = React.useState<string>(state.settings.currency || 'USD');

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [poNumber, setPoNumber] = React.useState('');
  const [supplierId, setSupplierId] = React.useState('');
  const [locationId, setLocationId] = React.useState('');
  const [expectedDate, setExpectedDate] = React.useState(defaultExpectedDate);
  const [taxAmount, setTaxAmount] = React.useState('0');
  const [notes, setNotes] = React.useState('');
  const [lines, setLines] = React.useState<DraftPoLine[]>([]);

  const loadReferences = React.useCallback(async () => {
    if (!canCreatePo) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [ref, unitList] = await Promise.all([
        fetchCreatePoReferenceData(session),
        session ? listUnits(session).catch(() => [] as UnitRecord[]) : Promise.resolve([]),
      ]);
      setSuppliers(ref.suppliers);
      setBranches(ref.branches);
      setItems(ref.items);
      setUnits(unitList);
      setCurrency(ref.currency);

      const initialSupplier =
        (search.supplierId ? ref.suppliers.find((s) => s.id === search.supplierId) : undefined) ??
        ref.suppliers[0];
      const nextSupId = initialSupplier?.id ?? '';
      setSupplierId(nextSupId);

      const initialBranch =
        (state.activeBranchId !== 'ALL'
          ? ref.branches.find((b) => b.id === state.activeBranchId)
          : undefined) ?? ref.branches[0];
      setLocationId(initialBranch?.id ?? '');

      const supplierSku = ref.items.find((i) => i.supplierId === nextSupId);
      const firstItem = supplierSku ?? ref.items[0];
      setLines(
        firstItem
          ? [
              {
                key: 'line-1',
                itemId: firstItem.id,
                packId: BASE_UNIT_VALUE,
                unitId: BASE_UNIT_VALUE,
                orderedQty: 50,
                unitCost: firstItem.costBasis,
                supplierSku: '',
              },
            ]
          : [],
      );
      if (firstItem && session) {
        getItemUnits(session, firstItem.id)
          .then((detail) => setItemUnitsCache((prev) => ({ ...prev, [firstItem.id]: detail })))
          .catch(() => undefined);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canCreatePo, session, search.supplierId, state.activeBranchId]);

  React.useEffect(() => {
    void loadReferences();
  }, [loadReferences]);

  const ensureItemUnits = React.useCallback(
    (itemId: string) => {
      if (!session || !itemId || itemUnitsCache[itemId]) return;
      getItemUnits(session, itemId)
        .then((detail) => setItemUnitsCache((prev) => ({ ...prev, [itemId]: detail })))
        .catch(() => undefined);
    },
    [session, itemUnitsCache],
  );

  const handleAddLine = () => {
    const unused = items.find((i) => !lines.some((l) => l.itemId === i.id)) ?? items[0];
    if (!unused) return;
    ensureItemUnits(unused.id);
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length}`,
        itemId: unused.id,
        packId: BASE_UNIT_VALUE,
        unitId: BASE_UNIT_VALUE,
        orderedQty: 25,
        unitCost: unused.costBasis,
        supplierSku: '',
      },
    ]);
  };

  const handleLineItemChange = (key: string, nextItemId: string) => {
    const found = items.find((i) => i.id === nextItemId);
    ensureItemUnits(nextItemId);
    setLines((prev) =>
      prev.map((l) =>
        l.key === key
          ? {
              ...l,
              itemId: nextItemId,
              packId: BASE_UNIT_VALUE,
              unitId: BASE_UNIT_VALUE,
              unitCost: found ? found.costBasis : l.unitCost,
            }
          : l,
      ),
    );
  };

  const handleLineSelectionChange = (key: string, selection: string) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const detail = itemUnitsCache[l.itemId];
        if (selection === BASE_UNIT_VALUE) {
          const baseItem = items.find((i) => i.id === l.itemId);
          return {
            ...l,
            packId: BASE_UNIT_VALUE,
            unitId: BASE_UNIT_VALUE,
            unitCost: baseItem ? baseItem.costBasis : l.unitCost,
          };
        }
        if (selection.startsWith('pack:')) {
          const packId = selection.slice(5);
          const pack = detail?.packs.find((p) => p.id === packId);
          return {
            ...l,
            packId,
            unitId: BASE_UNIT_VALUE,
            unitCost: pack ? pack.effectiveCostPriceCents / 100 : l.unitCost,
          };
        }
        if (selection.startsWith('unit:')) {
          return {
            ...l,
            packId: BASE_UNIT_VALUE,
            unitId: selection.slice(5),
          };
        }
        return l;
      }),
    );
  };

  const merchandiseSubtotal = lines.reduce(
    (sum, l) => sum + Math.max(0, l.orderedQty) * Math.max(0, l.unitCost),
    0,
  );
  const totalUnits = lines.reduce((sum, l) => sum + Math.max(0, l.orderedQty), 0);
  const taxNum = Math.max(0, Number.parseFloat(taxAmount) || 0);
  const totalCommitment = merchandiseSubtotal + taxNum;

  const submitOrder = async (submitImmediately: boolean) => {
    if (!supplierId || !locationId || lines.length === 0) {
      toast.error('Select a supplier, receiving location, and at least one SKU line.');
      return;
    }

    const mergedLines = new Map<
      string,
      {
        itemId: string;
        orderedQty: number;
        orderedQtyDecimal?: number;
        packId?: string;
        unitId?: string;
        unitCost: number;
        supplierSku?: string;
      }
    >();
    for (const line of lines) {
      if (!line.itemId) continue;
      const qty = Math.max(0.0001, line.orderedQty);
      const mergeKey = `${line.itemId}::${line.packId}::${line.unitId}`;
      const existing = mergedLines.get(mergeKey);
      if (existing) {
        existing.orderedQty += qty;
        existing.orderedQtyDecimal = existing.orderedQty;
      } else {
        mergedLines.set(mergeKey, {
          itemId: line.itemId,
          orderedQty: qty,
          orderedQtyDecimal: qty,
          ...(line.packId !== BASE_UNIT_VALUE ? { packId: line.packId } : {}),
          ...(line.unitId !== BASE_UNIT_VALUE ? { unitId: line.unitId } : {}),
          unitCost: Math.max(0, line.unitCost),
          ...(line.supplierSku.trim() ? { supplierSku: line.supplierSku.trim() } : {}),
        });
      }
    }

    if (mergedLines.size === 0) return;

    const expectedAtIso = expectedDate ? `${expectedDate}T00:00:00.000Z` : undefined;

    setSubmitting(true);
    try {
      const created = await createPurchaseOrder(session, {
        ...(poNumber.trim() ? { poNumber: poNumber.trim() } : {}),
        supplierId,
        locationId,
        currency,
        taxAmount: taxNum,
        ...(expectedAtIso ? { expectedAt: expectedAtIso } : {}),
        notes: notes.trim() || null,
        submitImmediately,
        lines: Array.from(mergedLines.values()),
      });

      toast.success(
        `${submitImmediately ? 'Issued' : 'Saved draft'} purchase order ${created.poNumber}`,
        {
          description: `${mergedLines.size} SKU${mergedLines.size > 1 ? 's' : ''} · ${totalUnits.toLocaleString()} units`,
        },
      );
      void navigate({ to: '/purchase-orders/$poId', params: { poId: created.id } });
    } catch (err) {
      toast.error('Failed to create purchase order', {
        description: getApiErrorMessage(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const selectedSupplier = suppliers.find((s) => s.id === supplierId);
  const selectedBranch = branches.find((b) => b.id === locationId);

  if (!canCreatePo) {
    return (
      <AccessDeniedState
        title="Create Purchase Order Restricted"
        description="You do not have permission to draft or create purchase orders with suppliers. Please contact an organization administrator."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon-sm" render={<Link to="/reception" />}>
          <ArrowLeft className="size-4" />
        </Button>
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Create Purchase Order</h2>
          <p className="text-xs text-muted-foreground">
            Create and optionally issue a multi-line supplier purchase order against live API
            catalog and locations
          </p>
        </div>
      </div>

      {error ? (
        <div className="px-4 py-3 rounded-[6px] bg-status-error-bg border border-status-error/30 text-status-error-fg flex items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </span>
          <Button
            size="xs"
            variant="outline"
            className="rounded-[4px] bg-card text-foreground"
            onClick={() => void loadReferences()}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="bg-card border border-border rounded-[6px] py-16 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          <span>Loading suppliers, locations, and catalog SKUs...</span>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitOrder(true);
          }}
          className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start"
        >
          <div className="lg:col-span-2 flex flex-col gap-5">
            {/* Logistics & Supplier Terms */}
            <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
              <h3 className="text-sm font-semibold">Supplier & Receiving Location</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Supplier *</Label>
                  <Select value={supplierId} onValueChange={(v) => v && setSupplierId(v)}>
                    <SelectTrigger
                      aria-label="Supplier"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue placeholder="Select supplier">
                        {(() => {
                          const s = suppliers.find((sup) => sup.id === supplierId);
                          return s ? `${s.code ? `${s.code} — ` : ''}${s.name}` : undefined;
                        })()}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {suppliers.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.code ? `${s.code} — ` : ''}
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Receiving Location *</Label>
                  <Select value={locationId} onValueChange={(v) => v && setLocationId(v)}>
                    <SelectTrigger
                      aria-label="Receiving Location"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue placeholder="Select location">
                        {branches.find((b) => b.id === locationId)?.name}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {branches.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Expected Arrival Date</Label>
                  <DatePicker
                    value={expectedDate}
                    onChange={setExpectedDate}
                    ariaLabel="Expected Arrival Date"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">PO Reference Number (Optional)</Label>
                  <Input
                    value={poNumber}
                    onChange={(e) => setPoNumber(e.target.value)}
                    placeholder="Auto-generated if blank"
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Receiving & QA Instructions</Label>
                <Textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Lot checks, packing slip requirements, dock notes..."
                  className="text-xs rounded-[4px]"
                />
              </div>
            </section>

            {/* Line Items Builder */}
            <section className="bg-card border border-border rounded-[6px] overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">SKU Line Items</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Add catalog SKUs and confirm unit costs ({formatCurrencyCodeLabel(currency)})
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-[4px] gap-1 text-xs"
                  disabled={items.length === 0}
                  onClick={handleAddLine}
                >
                  <Plus className="size-3.5" />
                  <span>Add SKU Line</span>
                </Button>
              </div>

              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Catalog SKU</TableHead>
                    <TableHead className="text-[11px] uppercase">Unit / Pack</TableHead>
                    <TableHead className="text-[11px] uppercase">Supplier SKU</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Order Qty</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Unit Cost</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Line Total</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-8 text-center text-xs text-muted-foreground"
                      >
                        No catalog items available to add.
                      </TableCell>
                    </TableRow>
                  ) : (
                    lines.map((line) => {
                      const foundItem = items.find((i) => i.id === line.itemId);
                      const detail = itemUnitsCache[line.itemId];
                      const purchasablePacks = (detail?.packs ?? []).filter((p) => p.isPurchasable);
                      const selectValue =
                        line.packId !== BASE_UNIT_VALUE
                          ? `pack:${line.packId}`
                          : line.unitId !== BASE_UNIT_VALUE
                            ? `unit:${line.unitId}`
                            : BASE_UNIT_VALUE;
                      const selectedPack =
                        line.packId !== BASE_UNIT_VALUE
                          ? purchasablePacks.find((p) => p.id === line.packId)
                          : undefined;
                      const baseEquivalent = selectedPack
                        ? line.orderedQty * selectedPack.conversionFactor
                        : null;

                      return (
                        <TableRow key={line.key}>
                          <TableCell>
                            <Select
                              value={line.itemId}
                              onValueChange={(v) => v && handleLineItemChange(line.key, v)}
                            >
                              <SelectTrigger className="h-8 rounded-[4px] text-xs w-full min-w-[200px]">
                                <SelectValue placeholder="Select item">
                                  {foundItem ? `${foundItem.sku} — ${foundItem.name}` : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {items.map((i) => (
                                  <SelectItem key={i.id} value={i.id}>
                                    {i.sku} — {i.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={selectValue}
                              onValueChange={(v) => v && handleLineSelectionChange(line.key, v)}
                            >
                              <SelectTrigger className="h-8 rounded-[4px] text-xs w-40">
                                <SelectValue placeholder="Select unit">
                                  {selectedPack
                                    ? `${selectedPack.name} (×${formatDecimalQty(selectedPack.conversionFactorDecimal)})`
                                    : line.unitId !== BASE_UNIT_VALUE
                                      ? (() => {
                                          const u = units.find((unit) => unit.id === line.unitId);
                                          return u ? `${u.code} (${u.symbol})` : undefined;
                                        })()
                                      : `Base (${foundItem?.unit ?? 'unit'})`}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={BASE_UNIT_VALUE}>
                                  Base ({foundItem?.unit ?? 'unit'})
                                </SelectItem>
                                {purchasablePacks.map((p) => (
                                  <SelectItem key={p.id} value={`pack:${p.id}`}>
                                    {p.name} (×{formatDecimalQty(p.conversionFactorDecimal)})
                                  </SelectItem>
                                ))}
                                {units.map((u) => (
                                  <SelectItem key={u.id} value={`unit:${u.id}`}>
                                    {u.code} ({u.symbol})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {baseEquivalent !== null ? (
                              <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                                ≈ {formatDecimalQty(baseEquivalent)} {foundItem?.unit ?? 'base'}
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <Input
                              value={line.supplierSku}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key ? { ...l, supplierSku: e.target.value } : l,
                                  ),
                                )
                              }
                              placeholder="Optional"
                              className="w-28 h-8 rounded-[4px] font-mono text-xs"
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              aria-label="Order Qty"
                              min="0.001"
                              step="any"
                              value={line.orderedQty}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key
                                      ? {
                                          ...l,
                                          orderedQty: Math.max(
                                            0.001,
                                            Number.parseFloat(e.target.value) || 0,
                                          ),
                                        }
                                      : l,
                                  ),
                                )
                              }
                              className="w-20 ml-auto h-8 rounded-[4px] font-mono text-xs text-right"
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              aria-label="Unit Cost"
                              min={0}
                              step="0.01"
                              value={line.unitCost}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key
                                      ? {
                                          ...l,
                                          unitCost: Math.max(
                                            0,
                                            Number.parseFloat(e.target.value) || 0,
                                          ),
                                        }
                                      : l,
                                  ),
                                )
                              }
                              className="w-24 ml-auto h-8 rounded-[4px] font-mono text-xs text-right"
                            />
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                            {formatCurrency(line.orderedQty * line.unitCost, currency)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              disabled={lines.length <= 1}
                              onClick={() =>
                                setLines((prev) => prev.filter((l) => l.key !== line.key))
                              }
                            >
                              <Trash2 className="size-3.5 text-muted-foreground" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>

              <div className="p-4 border-t border-border bg-surface-subtle/50 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    Estimated Tax ({formatCurrencyCodeLabel(currency)})
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={taxAmount}
                    onChange={(e) => setTaxAmount(e.target.value)}
                    className="h-8 rounded-[4px] font-mono text-xs bg-card"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Sticky Order Summary */}
          <aside className="bg-card border border-border rounded-[6px] p-5 space-y-4 lg:sticky lg:top-6">
            <div>
              <h3 className="text-sm font-semibold">Purchase Order Summary</h3>
              <p className="text-[11px] text-muted-foreground">
                {selectedSupplier?.name ?? 'Select supplier'} →{' '}
                {selectedBranch?.name ?? 'Select location'}
              </p>
            </div>

            <div className="space-y-2 text-xs border-y border-border py-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">SKU Lines / Total Units</span>
                <span className="font-mono tabular-nums">
                  {lines.length} lines · {totalUnits.toLocaleString()} units
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Expected Arrival</span>
                <span className="font-mono tabular-nums">{expectedDate || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Merchandise Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(merchandiseSubtotal, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tax</span>
                <span className="font-mono tabular-nums">{formatCurrency(taxNum, currency)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Total Commitment</span>
              <span className="font-headline text-xl font-bold tabular-nums">
                {formatCurrency(totalCommitment, currency)}
              </span>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <Button
                type="submit"
                className="w-full rounded-[4px] h-9 text-xs"
                disabled={submitting || !supplierId || !locationId || lines.length === 0}
              >
                {submitting ? 'Submitting...' : 'Issue Purchase Order'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full rounded-[4px] h-9 text-xs"
                disabled={submitting || !supplierId || !locationId || lines.length === 0}
                onClick={() => void submitOrder(false)}
              >
                Save as Draft
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full rounded-[4px] h-8 text-xs"
                render={<Link to="/reception" />}
              >
                Cancel
              </Button>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
