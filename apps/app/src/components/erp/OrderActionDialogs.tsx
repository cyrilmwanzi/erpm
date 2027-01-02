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
import { Textarea } from '@scace/ui/textarea';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { formatMoneyInputFromCents, parseMoneyToCents, toIsoOrNull } from '@/lib/document-utils';
import { formatCurrency, formatCurrencyCodeLabel } from '@/lib/erp-logic';
import type { ApiCustomerRecord, ApiOrderDetail } from '@/lib/orders-api';
import type { Branch, CatalogItem } from '@/types/erp';

export interface PartialFulfillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string;
  lines: ApiOrderDetail['lines'];
  submitting: boolean;
  onSubmit: (payload: {
    lines: Array<{ orderLineId: string; quantity: number }>;
    notes?: string | null;
  }) => Promise<void> | void;
}

export function PartialFulfillDialog({
  open,
  onOpenChange,
  orderNumber,
  lines,
  submitting,
  onSubmit,
}: PartialFulfillDialogProps) {
  const [quantities, setQuantities] = React.useState<Record<string, string>>({});
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      const next: Record<string, string> = {};
      for (const line of lines) {
        const remaining = Math.max(0, line.quantity - line.fulfilledQty);
        next[line.id] = remaining > 0 ? String(remaining) : '0';
      }
      setQuantities(next);
      setNotes('');
      setError(null);
    }
  }, [open, lines]);

  const fillRemaining = () => {
    const next: Record<string, string> = {};
    for (const line of lines) {
      next[line.id] = String(Math.max(0, line.quantity - line.fulfilledQty));
    }
    setQuantities(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payloadLines: Array<{ orderLineId: string; quantity: number }> = [];
    for (const line of lines) {
      const remaining = Math.max(0, line.quantity - line.fulfilledQty);
      const raw = quantities[line.id] ?? '0';
      const qty = Number.parseInt(raw, 10) || 0;
      if (qty < 0 || qty > remaining) {
        setError(`Line ${line.sku}: quantity must be between 0 and ${remaining}.`);
        return;
      }
      if (qty > 0) {
        payloadLines.push({ orderLineId: line.id, quantity: qty });
      }
    }
    if (payloadLines.length === 0) {
      setError('Enter a quantity greater than zero for at least one remaining line.');
      return;
    }
    setError(null);
    await onSubmit({ lines: payloadLines, notes: notes.trim() || null });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogHeader>
            <DialogTitle className="font-headline text-base font-bold">
              Fulfill Lines — {orderNumber}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Enter exact quantities to fulfill now. Leave a line at 0 to hold it for a later
              dispatch.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-4">
            {error ? (
              <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg">
                {error}
              </div>
            ) : null}

            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="rounded-[4px]"
                onClick={fillRemaining}
              >
                Fill All Remaining
              </Button>
            </div>

            <div className="rounded-[6px] border border-border overflow-hidden max-h-64 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-subtle border-b border-border text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Remaining</th>
                    <th className="px-3 py-2 text-right w-28">Fulfill Now</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lines.map((line) => {
                    const remaining = Math.max(0, line.quantity - line.fulfilledQty);
                    return (
                      <tr key={line.id}>
                        <td className="px-3 py-2">
                          <div className="font-mono text-[11px] font-semibold">{line.sku}</div>
                          <div className="text-muted-foreground truncate max-w-[240px]">
                            {line.name}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">
                          {remaining} / {line.quantity}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Input
                            type="number"
                            min={0}
                            max={remaining}
                            disabled={remaining === 0}
                            value={quantities[line.id] ?? '0'}
                            onChange={(e) =>
                              setQuantities((prev) => ({ ...prev, [line.id]: e.target.value }))
                            }
                            className="h-8 text-right font-mono text-xs tabular-nums rounded-[4px]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fulfill-notes" className="text-xs">
                Fulfillment Notes (opt.)
              </Label>
              <Textarea
                id="fulfill-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Batch / carton references, partial dispatch reason..."
                className="text-xs rounded-[4px]"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="rounded-[4px] h-8 text-xs gap-1.5"
              disabled={submitting}
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>Record Fulfillment</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface CreateOrderInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string;
  currency: string;
  defaultTaxCents: number;
  submitting: boolean;
  onSubmit: (payload: {
    status: 'DRAFT' | 'ISSUED';
    invoiceNumber?: string;
    taxCents?: number;
    dueAt?: string | null;
    notes?: string | null;
  }) => Promise<void> | void;
}

export function CreateOrderInvoiceDialog({
  open,
  onOpenChange,
  orderNumber,
  currency,
  defaultTaxCents,
  submitting,
  onSubmit,
}: CreateOrderInvoiceDialogProps) {
  const [status, setStatus] = React.useState<'DRAFT' | 'ISSUED'>('ISSUED');
  const [invoiceNumber, setInvoiceNumber] = React.useState('');
  const [taxInput, setTaxInput] = React.useState('');
  const [dueDate, setDueDate] = React.useState('');
  const [notes, setNotes] = React.useState('');

  React.useEffect(() => {
    if (open) {
      setStatus('ISSUED');
      setInvoiceNumber('');
      setTaxInput(formatMoneyInputFromCents(defaultTaxCents));
      setDueDate('');
      setNotes('');
    }
  }, [open, defaultTaxCents]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTax = parseMoneyToCents(taxInput);
    await onSubmit({
      status,
      invoiceNumber: invoiceNumber.trim() || undefined,
      taxCents: parsedTax ?? undefined,
      dueAt: toIsoOrNull(dueDate),
      notes: notes.trim() || null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogHeader>
            <DialogTitle className="font-headline text-base font-bold">
              Create Invoice for {orderNumber}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Save as Draft to review first, or Issue immediately to open accounts receivable.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Initial Status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as 'DRAFT' | 'ISSUED')}>
                  <SelectTrigger className="w-full h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {({ ISSUED: 'Issued', DRAFT: 'Draft' } as Record<string, string>)[status]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ISSUED">Issued</SelectItem>
                    <SelectItem value="DRAFT">Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Invoice # (opt.)</Label>
                <Input
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="Auto-generated"
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Due Date (opt.)</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tax ({formatCurrencyCodeLabel(currency)})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={taxInput}
                  onChange={(e) => setTaxInput(e.target.value)}
                  className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Notes (opt.)</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Payment terms, bank details..."
                className="text-xs rounded-[4px]"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="rounded-[4px] h-8 text-xs gap-1.5"
              disabled={submitting}
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>{status === 'ISSUED' ? 'Issue Invoice' : 'Create Draft'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface ReasonConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  placeholder?: string;
  required?: boolean;
  destructive?: boolean;
  submitting: boolean;
  onSubmit: (reason: string) => Promise<void> | void;
}

export function ReasonConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  placeholder = 'Enter reason...',
  required = false,
  destructive = true,
  submitting,
  onSubmit,
}: ReasonConfirmDialogProps) {
  const [reason, setReason] = React.useState('');

  React.useEffect(() => {
    if (open) setReason('');
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (required && !reason.trim()) return;
    await onSubmit(reason.trim());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogHeader>
            <DialogTitle className="font-headline text-base font-bold">{title}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {description}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-1.5">
            <Label htmlFor="reason-input" className="text-xs">
              Reason {required ? '*' : '(optional)'}
            </Label>
            <Textarea
              id="reason-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder={placeholder}
              required={required}
              className="text-xs rounded-[4px]"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Back
            </Button>
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              size="sm"
              className="rounded-[4px] h-8 text-xs gap-1.5"
              disabled={submitting}
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>{confirmLabel}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DraftEditLine {
  itemId: string;
  quantity: string;
  unitPrice: string;
  description: string;
}

export interface EditDraftOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rawOrder: ApiOrderDetail;
  branches: Branch[];
  customers: ApiCustomerRecord[];
  catalogItems: CatalogItem[];
  loadingRefs: boolean;
  submitting: boolean;
  onSubmit: (payload: {
    locationId: string;
    customerId: string | null;
    taxCents: number;
    notes: string | null;
    lines: Array<{
      itemId: string;
      quantity: number;
      overrideUnitPriceCents: number;
      description: string | null;
    }>;
  }) => Promise<void> | void;
}

export function EditDraftOrderDialog({
  open,
  onOpenChange,
  rawOrder,
  branches,
  customers,
  catalogItems,
  loadingRefs,
  submitting,
  onSubmit,
}: EditDraftOrderDialogProps) {
  const [locationId, setLocationId] = React.useState(rawOrder.locationId);
  const [customerId, setCustomerId] = React.useState(rawOrder.customerId ?? 'WALKIN');
  const [taxInput, setTaxInput] = React.useState(formatMoneyInputFromCents(rawOrder.taxCents));
  const [notes, setNotes] = React.useState(rawOrder.notes ?? '');
  const [lines, setLines] = React.useState<DraftEditLine[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setLocationId(rawOrder.locationId);
      setCustomerId(rawOrder.customerId ?? 'WALKIN');
      setTaxInput(formatMoneyInputFromCents(rawOrder.taxCents));
      setNotes(rawOrder.notes ?? '');
      setLines(
        rawOrder.lines.map((l) => ({
          itemId: l.itemId,
          quantity: String(l.quantity),
          unitPrice: formatMoneyInputFromCents(l.unitPriceCents),
          description: l.description ?? '',
        })),
      );
      setError(null);
    }
  }, [open, rawOrder]);

  const isPos = rawOrder.channel === 'POS';
  const currency = rawOrder.currency || 'USD';

  const subtotalCents = lines.reduce((sum, l) => {
    const qty = Math.max(0, Number.parseInt(l.quantity, 10) || 0);
    const priceCents = parseMoneyToCents(l.unitPrice) ?? 0;
    return sum + qty * priceCents;
  }, 0);
  const taxCents = parseMoneyToCents(taxInput) ?? 0;

  const addLine = () => {
    const first = catalogItems[0];
    if (!first) return;
    setLines((prev) => [
      ...prev,
      {
        itemId: first.id,
        quantity: '1',
        unitPrice: first.unitPrice.toFixed(2),
        description: '',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationId) {
      setError('Select a branch location.');
      return;
    }
    if (lines.length === 0) {
      setError('Order must contain at least one line item.');
      return;
    }
    if (!isPos && customerId === 'WALKIN') {
      setError('B2B draft orders require a customer account.');
      return;
    }
    const parsedLines = lines.map((l) => ({
      itemId: l.itemId,
      quantity: Math.max(1, Number.parseInt(l.quantity, 10) || 1),
      overrideUnitPriceCents: parseMoneyToCents(l.unitPrice) ?? 0,
      description: l.description.trim() || null,
    }));
    setError(null);
    await onSubmit({
      locationId,
      customerId: customerId === 'WALKIN' ? null : customerId,
      taxCents,
      notes: notes.trim() || null,
      lines: parsedLines,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[88vh] flex flex-col">
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col min-h-0 flex-1">
          <DialogHeader>
            <DialogTitle className="font-headline text-base font-bold">
              Edit {isPos ? 'Held POS' : 'Draft B2B'} Order — {rawOrder.orderNumber}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Update branch, customer, tax, notes, or line items before confirming.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4 overflow-y-auto flex-1 pr-1">
            {error ? (
              <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg">
                {error}
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Branch Location</Label>
                <Select value={locationId} onValueChange={(v) => v && setLocationId(v)}>
                  <SelectTrigger className="w-full h-8 text-xs rounded-[4px]">
                    <SelectValue placeholder="Select branch">
                      {branches.find((b) => b.id === locationId)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code ?? b.id.slice(0, 6)} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Customer</Label>
                <Select value={customerId} onValueChange={(v) => v && setCustomerId(v)}>
                  <SelectTrigger className="w-full h-8 text-xs rounded-[4px]">
                    <SelectValue placeholder="Select customer">
                      {customerId === 'WALKIN'
                        ? 'Walk-in Customer'
                        : (() => {
                            const selectedCustomer = customers.find((c) => c.id === customerId);
                            return selectedCustomer
                              ? selectedCustomer.companyName || selectedCustomer.name
                              : undefined;
                          })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {isPos ? <SelectItem value="WALKIN">Walk-in Customer</SelectItem> : null}
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName || c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tax ({formatCurrencyCodeLabel(currency)})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={taxInput}
                  onChange={(e) => setTaxInput(e.target.value)}
                  className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Line Items</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-[4px] gap-1"
                  onClick={addLine}
                  disabled={loadingRefs || catalogItems.length === 0}
                >
                  <Plus className="size-3.5" />
                  <span>Add Line</span>
                </Button>
              </div>

              {loadingRefs ? (
                <div className="p-4 text-xs text-muted-foreground flex items-center gap-2 border border-border rounded-[4px]">
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Loading catalog & customers...</span>
                </div>
              ) : (
                <div className="rounded-[6px] border border-border divide-y divide-border">
                  {lines.map((line, index) => (
                    <div
                      key={`${line.itemId}-${index}`}
                      className="p-3 grid grid-cols-12 gap-2 items-start"
                    >
                      <div className="col-span-12 sm:col-span-6 space-y-1">
                        <Select
                          value={line.itemId}
                          onValueChange={(nextId) => {
                            if (!nextId) return;
                            const item = catalogItems.find((i) => i.id === nextId);
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === index
                                  ? {
                                      ...l,
                                      itemId: nextId,
                                      unitPrice: item ? item.unitPrice.toFixed(2) : l.unitPrice,
                                    }
                                  : l,
                              ),
                            );
                          }}
                        >
                          <SelectTrigger className="w-full h-8 text-xs rounded-[4px]">
                            <SelectValue placeholder="Select product or service">
                              {(() => {
                                const selected = catalogItems.find((ci) => ci.id === line.itemId);
                                return selected ? `${selected.sku} — ${selected.name}` : undefined;
                              })()}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {catalogItems.map((ci) => (
                              <SelectItem key={ci.id} value={ci.id}>
                                {ci.sku} — {ci.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          value={line.description}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === index ? { ...l, description: e.target.value } : l,
                              ),
                            )
                          }
                          placeholder="Line description (opt.)"
                          className="h-7 text-[11px] rounded-[4px]"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <Input
                          type="number"
                          min="1"
                          value={line.quantity}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === index ? { ...l, quantity: e.target.value } : l,
                              ),
                            )
                          }
                          className="h-8 text-right font-mono text-xs tabular-nums rounded-[4px]"
                          aria-label="Quantity"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.unitPrice}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === index ? { ...l, unitPrice: e.target.value } : l,
                              ),
                            )
                          }
                          className="h-8 text-right font-mono text-xs tabular-nums rounded-[4px]"
                          aria-label="Unit price"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Order Notes</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="text-xs rounded-[4px]"
              />
            </div>

            <div className="flex justify-end text-xs gap-4 pt-2 border-t border-border">
              <span className="text-muted-foreground tabular-nums">
                Subtotal: {formatCurrency(subtotalCents / 100, currency)}
              </span>
              <span className="font-mono font-semibold tabular-nums">
                Est. Total: {formatCurrency((subtotalCents + taxCents) / 100, currency)}
              </span>
            </div>
          </div>

          <DialogFooter className="pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="rounded-[4px] h-8 text-xs gap-1.5"
              disabled={submitting}
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>Save Changes</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
