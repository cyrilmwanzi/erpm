import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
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
import { formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import type { POLineItem, POStatus } from '@/types/erp';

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
}

function CreatePurchaseOrderPage() {
  const { state, dispatch } = useWorkspace();
  const navigate = useNavigate();
  const search = Route.useSearch();

  const physicalItems = React.useMemo(
    () => state.items.filter((i) => i.type !== 'service' && i.status !== 'Archived'),
    [state.items],
  );

  const initialSupplier =
    (search.supplierId ? state.suppliers.find((s) => s.id === search.supplierId) : undefined) ??
    state.suppliers[0];
  const [supplierId, setSupplierId] = React.useState(initialSupplier?.id ?? 'SUP-014');
  const [branchId, setBranchId] = React.useState(initialSupplier?.primaryBranchId ?? 'BR-EWR-01');
  const [dockBay, setDockBay] = React.useState('Dock A · Bay 1');
  const [expectedDate, setExpectedDate] = React.useState('2026-12-18');
  const [paymentTerms, setPaymentTerms] = React.useState(
    initialSupplier?.paymentTerms ?? state.settings.defaultPaymentTerms ?? 'Net 30',
  );
  const [incoterms, setIncoterms] = React.useState(
    initialSupplier?.incoterms ?? 'DDP — Newark Hub',
  );
  const [freightCost, setFreightCost] = React.useState('180');
  const [importDuties, setImportDuties] = React.useState('0');
  const [notes, setNotes] = React.useState('');

  const [lines, setLines] = React.useState<DraftPoLine[]>(() => {
    const supplierSku = physicalItems.find((i) => i.supplierId === initialSupplier?.id);
    const first = supplierSku ?? physicalItems[0];
    return first
      ? [
          {
            key: 'line-1',
            itemId: first.id,
            orderedQty: 100,
            unitCost: first.costBasis,
          },
        ]
      : [];
  });

  const handleSupplierChange = (nextId: string) => {
    setSupplierId(nextId);
    const sup = state.suppliers.find((s) => s.id === nextId);
    if (sup?.paymentTerms) setPaymentTerms(sup.paymentTerms);
    if (sup?.incoterms) setIncoterms(sup.incoterms);
    if (sup?.primaryBranchId) setBranchId(sup.primaryBranchId);
  };

  const handleAddLine = () => {
    const unused =
      physicalItems.find((i) => !lines.some((l) => l.itemId === i.id)) ?? physicalItems[0];
    if (!unused) return;
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length}`,
        itemId: unused.id,
        orderedQty: 50,
        unitCost: unused.costBasis,
      },
    ]);
  };

  const handleLineItemChange = (key: string, nextItemId: string) => {
    const found = physicalItems.find((i) => i.id === nextItemId);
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
  const freightNum = Number.parseFloat(freightCost) || 0;
  const dutiesNum = Number.parseFloat(importDuties) || 0;
  const totalLanded = merchandiseSubtotal + freightNum + dutiesNum;

  const submitWithStatus = (status: POStatus) => {
    if (lines.length === 0) return;
    const prefix = state.settings.prefixes?.po ?? 'PO-';
    const id = `${prefix}${Math.floor(8845 + Math.random() * 900)}`;

    const poItems: POLineItem[] = [];
    for (const l of lines) {
      const catalogItem = physicalItems.find((i) => i.id === l.itemId);
      if (!catalogItem) continue;
      const existing = poItems.find((p) => p.itemId === catalogItem.id);
      if (existing) {
        existing.orderedQty += Math.max(1, l.orderedQty);
      } else {
        poItems.push({
          itemId: catalogItem.id,
          sku: catalogItem.sku,
          name: catalogItem.name,
          orderedQty: Math.max(1, l.orderedQty),
          receivedQty: 0,
          unitCost: Math.max(0, l.unitCost),
        });
      }
    }

    if (poItems.length === 0) return;

    dispatch({
      type: 'CREATE_PO',
      po: {
        id,
        supplierId,
        branchId,
        status,
        expectedDate,
        createdAt: '2026-12-12',
        dockBay,
        paymentTerms,
        incoterms,
        freightCost: freightNum,
        importDuties: dutiesNum,
        approvedBy: status === 'Ordered' ? 'Alex Morgan' : undefined,
        notes: notes.trim() || 'Standard supplier replenishment.',
        linkedReceipts: [],
        items: poItems,
      },
    });
    toast.success(`${status === 'Draft' ? 'Saved draft' : 'Issued'} purchase order ${id}`, {
      description: `${poItems.length} SKU${poItems.length > 1 ? 's' : ''} · ${totalUnits.toLocaleString()} units`,
    });
    void navigate({ to: '/purchase-orders/$poId', params: { poId: id } });
  };

  const selectedSupplier = state.suppliers.find((s) => s.id === supplierId);
  const selectedBranch = state.branches.find((b) => b.id === branchId);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon-sm" render={<Link to="/reception" />}>
          <ArrowLeft className="size-4" />
        </Button>
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Create Purchase Order</h2>
          <p className="text-xs text-muted-foreground">
            Build multi-line supplier procurement order, landed freight terms, and dock reservation
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitWithStatus('Ordered');
        }}
        className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start"
      >
        <div className="lg:col-span-2 flex flex-col gap-5">
          {/* Logistics & Supplier Terms */}
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <h3 className="text-sm font-semibold">Supplier & Receiving Logistics</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Supplier</Label>
                <Select value={supplierId} onValueChange={(v) => v && handleSupplierChange(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {state.suppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.id} — {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Receiving Branch</Label>
                <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {state.branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.id} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Assigned Dock Bay</Label>
                <Input
                  value={dockBay}
                  onChange={(e) => setDockBay(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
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
                <Label className="text-xs">Payment Terms</Label>
                <Input
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Incoterms</Label>
                <Input
                  value={incoterms}
                  onChange={(e) => setIncoterms(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">QA & Receiving Instructions</Label>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Dye lot checks, carton seal inspection, or staging instructions..."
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
                  Add catalog SKUs and confirm negotiated unit cost
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="rounded-[4px] gap-1 text-xs"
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
                  <TableHead className="text-[11px] uppercase text-right">Order Qty</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Unit Cost</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Line Total</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((line) => (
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
                          {physicalItems.map((i) => (
                            <SelectItem key={i.id} value={i.id}>
                              {i.sku} — {i.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min={1}
                        value={line.orderedQty}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.key === line.key
                                ? { ...l, orderedQty: Number.parseInt(e.target.value, 10) || 1 }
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
                        min={0}
                        step="0.01"
                        value={line.unitCost}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.key === line.key
                                ? { ...l, unitCost: Number.parseFloat(e.target.value) || 0 }
                                : l,
                            ),
                          )
                        }
                        className="w-24 ml-auto h-8 rounded-[4px] font-mono text-xs text-right"
                      />
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatCurrency(line.orderedQty * line.unitCost, state.settings.currency)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={lines.length <= 1}
                        onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="p-4 border-t border-border bg-surface-subtle/50 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  Estimated Freight Cost ({state.settings.currency})
                </Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={freightCost}
                  onChange={(e) => setFreightCost(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs bg-card"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  Customs / Import Duties ({state.settings.currency})
                </Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={importDuties}
                  onChange={(e) => setImportDuties(e.target.value)}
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
              {selectedSupplier?.name ?? supplierId} → {selectedBranch?.name ?? branchId}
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
              <span className="font-mono tabular-nums">{expectedDate}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Lead Time SLA</span>
              <span className="font-mono tabular-nums">
                {selectedSupplier?.leadTimeDays ?? 10} days
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Merchandise Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(merchandiseSubtotal, state.settings.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Freight + Duties</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(freightNum + dutiesNum, state.settings.currency)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Commitment</span>
            <span className="font-headline text-xl font-bold tabular-nums">
              {formatCurrency(totalLanded, state.settings.currency)}
            </span>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Button type="submit" className="w-full rounded-[4px] h-9 text-xs">
              Issue Purchase Order
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full rounded-[4px] h-9 text-xs"
              onClick={() => submitWithStatus('Draft')}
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
    </div>
  );
}
