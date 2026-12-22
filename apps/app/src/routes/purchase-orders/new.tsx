import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { AlertCircle, ArrowLeft, Loader2, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/auth-context';
import { formatCurrency } from '@/lib/erp-logic';
import { hasErpPermission } from '@/lib/permissions';
import {
  createPurchaseOrder,
  fetchCreatePoReferenceData,
  getApiErrorMessage,
} from '@/lib/procurement-api';
import { useWorkspace } from '@/lib/store';
import type { Branch, CatalogItem, Supplier } from '@/types/erp';

export const Route = createFileRoute('/purchase-orders/new')({
  validateSearch: (search: Record<string, unknown>): { supplierId?: string } => ({
    supplierId: typeof search.supplierId === 'string' ? search.supplierId : undefined,
  }),
  component: CreatePurchaseOrderPage,
});

interface DraftPoLine {
  key: string;
  itemId: string;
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
  const [currency, setCurrency] = React.useState('USD');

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
      const ref = await fetchCreatePoReferenceData(session);
      setSuppliers(ref.suppliers);
      setBranches(ref.branches);
      setItems(ref.items);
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
                orderedQty: 50,
                unitCost: firstItem.costBasis,
                supplierSku: '',
              },
            ]
          : [],
      );
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canCreatePo, session, search.supplierId, state.activeBranchId]);

  React.useEffect(() => {
    void loadReferences();
  }, [loadReferences]);

  const handleAddLine = () => {
    const unused = items.find((i) => !lines.some((l) => l.itemId === i.id)) ?? items[0];
    if (!unused) return;
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length}`,
        itemId: unused.id,
        orderedQty: 25,
        unitCost: unused.costBasis,
        supplierSku: '',
      },
    ]);
  };

  const handleLineItemChange = (key: string, nextItemId: string) => {
    const found = items.find((i) => i.id === nextItemId);
    setLines((prev) =>
      prev.map((l) =>
        l.key === key
          ? {
              ...l,
              itemId: nextItemId,
              unitCost: found ? found.costBasis : l.unitCost,
            }
          : l,
      ),
    );
  };

  const merchandiseSubtotal = lines.reduce(
    (sum, l) => sum + Math.max(1, l.orderedQty) * Math.max(0, l.unitCost),
    0,
  );
  const totalUnits = lines.reduce((sum, l) => sum + Math.max(1, l.orderedQty), 0);
  const taxNum = Math.max(0, Number.parseFloat(taxAmount) || 0);
  const totalCommitment = merchandiseSubtotal + taxNum;

  const submitOrder = async (submitImmediately: boolean) => {
    if (!supplierId || !locationId || lines.length === 0) {
      toast.error('Select a supplier, receiving location, and at least one SKU line.');
      return;
    }

    const mergedLines = new Map<
      string,
      { itemId: string; orderedQty: number; unitCost: number; supplierSku?: string }
    >();
    for (const line of lines) {
      if (!line.itemId) continue;
      const qty = Math.max(1, Math.round(line.orderedQty));
      const existing = mergedLines.get(line.itemId);
      if (existing) {
        existing.orderedQty += qty;
      } else {
        mergedLines.set(line.itemId, {
          itemId: line.itemId,
          orderedQty: qty,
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
                      <SelectValue placeholder="Select supplier" />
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
                      <SelectValue placeholder="Select location" />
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
                    Add catalog SKUs and confirm unit costs ({currency})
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
                        colSpan={6}
                        className="py-8 text-center text-xs text-muted-foreground"
                      >
                        No catalog items available to add.
                      </TableCell>
                    </TableRow>
                  ) : (
                    lines.map((line) => (
                      <TableRow key={line.key}>
                        <TableCell>
                          <Select
                            value={line.itemId}
                            onValueChange={(v) => v && handleLineItemChange(line.key, v)}
                          >
                            <SelectTrigger className="h-8 rounded-[4px] text-xs w-full min-w-[200px]">
                              <SelectValue />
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
                            min={1}
                            value={line.orderedQty}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key
                                    ? {
                                        ...l,
                                        orderedQty: Math.max(
                                          1,
                                          Number.parseInt(e.target.value, 10) || 1,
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
                    ))
                  )}
                </TableBody>
              </Table>

              <div className="p-4 border-t border-border bg-surface-subtle/50 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Estimated Tax ({currency})</Label>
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
