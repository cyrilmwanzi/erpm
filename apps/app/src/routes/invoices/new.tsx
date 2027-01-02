import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, CheckCircle2, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { parseMoneyToCents, toIsoOrNull } from '@/lib/document-utils';
import { formatCurrency } from '@/lib/erp-logic';
import {
  type ApiInvoiceCustomer,
  createStandaloneErpInvoice,
  fetchInvoiceCreateReference,
  getApiErrorMessage,
} from '@/lib/invoices-api';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import type { CatalogItem } from '@/types/erp';

export const Route = createFileRoute('/invoices/new')({
  component: CreateInvoicePage,
});

interface InvoiceDraftLine {
  itemId: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  description: string;
}

export function CreateInvoicePage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();
  const navigate = useNavigate();

  const canCreateInvoice = hasErpPermission(session, { invoice: ['create'] });

  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [customers, setCustomers] = React.useState<ApiInvoiceCustomer[]>([]);
  const [catalogItems, setCatalogItems] = React.useState<CatalogItem[]>([]);
  const [currency, setCurrency] = React.useState<string>(state.settings.currency || 'USD');

  const [customerId, setCustomerId] = React.useState('');
  const [invoiceNumber, setInvoiceNumber] = React.useState('');
  const [paymentTermsDays, setPaymentTermsDays] = React.useState('30');
  const [dueDate, setDueDate] = React.useState('');
  const [customerPoNumber, setCustomerPoNumber] = React.useState('');
  const [taxRatePct, setTaxRatePct] = React.useState(String(state.settings.taxRatePct ?? 0));
  const [notes, setNotes] = React.useState('');
  const [lines, setLines] = React.useState<InvoiceDraftLine[]>([]);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    if (!canCreateInvoice || !isSessionAuthenticated(session) || !organization?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void fetchInvoiceCreateReference(session, organization.id)
      .then((ref) => {
        if (cancelled) return;
        setCustomers(ref.customers);
        const activeItems = ref.items.filter((i) => i.status !== 'Archived');
        setCatalogItems(activeItems);
        setCurrency(ref.currency || state.settings.currency || 'USD');
        if (ref.customers[0]) {
          setCustomerId(ref.customers[0].id);
          setPaymentTermsDays(String(ref.customers[0].paymentTermsDays || 30));
        }
        if (activeItems[0]) {
          setLines([
            {
              itemId: activeItems[0].id,
              quantity: '1',
              unitPrice: activeItems[0].unitPrice.toFixed(2),
              discount: '0.00',
              description: '',
            },
          ]);
        }
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(getApiErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canCreateInvoice, session, organization?.id, state.settings.currency]);

  const subtotalCents = lines.reduce((sum, l) => {
    const qty = Math.max(0, Number.parseInt(l.quantity, 10) || 0);
    const priceCents = parseMoneyToCents(l.unitPrice) ?? 0;
    const discCents = parseMoneyToCents(l.discount) ?? 0;
    return sum + Math.max(0, qty * priceCents - discCents);
  }, 0);
  const taxCents = Math.round(
    subtotalCents * (Math.max(0, Number.parseFloat(taxRatePct) || 0) / 100),
  );
  const totalCents = subtotalCents + taxCents;

  const addLine = () => {
    const first = catalogItems[lines.length % Math.max(1, catalogItems.length)];
    if (!first) return;
    setLines((prev) => [
      ...prev,
      {
        itemId: first.id,
        quantity: '1',
        unitPrice: first.unitPrice.toFixed(2),
        discount: '0.00',
        description: '',
      },
    ]);
  };

  const handleSubmit = async (status: 'DRAFT' | 'ISSUED') => {
    if (!customerId) {
      setErrorMsg('Select a customer account for this invoice.');
      return;
    }
    if (lines.length === 0) {
      setErrorMsg('Add at least one line item.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await createStandaloneErpInvoice(
        session,
        {
          customerId,
          invoiceNumber: invoiceNumber.trim() || undefined,
          status,
          currency,
          paymentTermsDays: Math.max(0, Number.parseInt(paymentTermsDays, 10) || 0),
          customerPoNumber: customerPoNumber.trim() || null,
          dueAt: toIsoOrNull(dueDate),
          notes: notes.trim() || null,
          taxCents,
          lines: lines.map((l) => ({
            itemId: l.itemId,
            quantity: Math.max(1, Number.parseInt(l.quantity, 10) || 1),
            unitPriceCents: parseMoneyToCents(l.unitPrice) ?? undefined,
            discountCents: parseMoneyToCents(l.discount) ?? 0,
            description: l.description.trim() || null,
          })),
        },
        organization?.id,
      );
      toast.success(
        `${status === 'ISSUED' ? 'Issued' : 'Saved draft'} invoice ${created.invoiceNumber}`,
      );
      void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: created.id } });
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!canCreateInvoice) {
    return (
      <AccessDeniedState
        title="Create Invoice Restricted"
        description="You do not have permission to issue or draft commercial invoices. Please contact an organization administrator."
      />
    );
  }

  if (loading) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        <span>Loading customers and catalog items...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/invoices" />}
          >
            <ArrowLeft className="size-3.5" />
            <span>Invoices</span>
          </Button>
          <div>
            <h2 className="font-headline text-2xl font-bold tracking-tight">Create Invoice</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Issue a standalone commercial invoice without creating an order
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={submitting}
            onClick={() => void handleSubmit('DRAFT')}
          >
            <Save className="size-3.5" />
            <span>Save Draft</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={submitting}
            onClick={() => void handleSubmit('ISSUED')}
          >
            {submitting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="size-3.5" />
            )}
            <span>Issue Invoice</span>
          </Button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3.5 py-2 text-xs font-medium text-status-error-fg">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 flex flex-col gap-5">
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <h3 className="text-sm font-semibold border-b border-border pb-2.5">
              1. Customer & Terms
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Customer Account *</Label>
                <Select
                  value={customerId}
                  onValueChange={(v) => {
                    if (!v) return;
                    setCustomerId(v);
                    const c = customers.find((x) => x.id === v);
                    if (c) setPaymentTermsDays(String(c.paymentTermsDays || 30));
                  }}
                >
                  <SelectTrigger className="w-full h-9 text-xs rounded-[4px]">
                    <SelectValue placeholder="Select customer...">
                      {(() => {
                        const selectedCustomer = customers.find((c) => c.id === customerId);
                        return selectedCustomer
                          ? selectedCustomer.companyName || selectedCustomer.name
                          : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName || c.name} ({c.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Invoice # (optional)</Label>
                <Input
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="Auto-generated"
                  className="h-9 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Customer PO # (opt.)</Label>
                <Input
                  value={customerPoNumber}
                  onChange={(e) => setCustomerPoNumber(e.target.value)}
                  placeholder="PO-2026-0091"
                  className="h-9 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Terms (Days)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={paymentTermsDays}
                    onChange={(e) => setPaymentTermsDays(e.target.value)}
                    className="h-9 text-xs font-mono tabular-nums rounded-[4px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Due Date (opt.)</Label>
                  <Input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-9 text-xs font-mono rounded-[4px]"
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Invoice Notes</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Payment instructions, bank account details, terms..."
                className="text-xs rounded-[4px]"
              />
            </div>
          </section>

          <section className="bg-card border border-border rounded-[6px] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold">2. Line Items</h3>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="rounded-[4px] gap-1"
                onClick={addLine}
                disabled={catalogItems.length === 0}
              >
                <Plus className="size-3.5" />
                <span>Add Line</span>
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Item & Description</TableHead>
                  <TableHead className="text-[11px] uppercase text-right w-20">Qty</TableHead>
                  <TableHead className="text-[11px] uppercase text-right w-28">Price</TableHead>
                  <TableHead className="text-[11px] uppercase text-right w-24">Discount</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Total</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((line, index) => {
                  const qty = Math.max(0, Number.parseInt(line.quantity, 10) || 0);
                  const priceCents = parseMoneyToCents(line.unitPrice) ?? 0;
                  const discCents = parseMoneyToCents(line.discount) ?? 0;
                  const lineTotal = Math.max(0, qty * priceCents - discCents);
                  return (
                    <TableRow key={`${line.itemId}-${index}`}>
                      <TableCell className="space-y-1">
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
                          placeholder="Custom line description (opt.)"
                          className="h-7 text-[11px] rounded-[4px]"
                        />
                      </TableCell>
                      <TableCell className="align-top pt-2">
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
                        />
                      </TableCell>
                      <TableCell className="align-top pt-2">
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
                        />
                      </TableCell>
                      <TableCell className="align-top pt-2">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.discount}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === index ? { ...l, discount: e.target.value } : l,
                              ),
                            )
                          }
                          className="h-8 text-right font-mono text-xs tabular-nums rounded-[4px]"
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums align-top pt-3">
                        {formatCurrency(lineTotal / 100, currency)}
                      </TableCell>
                      <TableCell className="align-top pt-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </section>
        </div>

        <aside className="lg:col-span-4 bg-card border border-border rounded-[6px] p-5 space-y-4 sticky top-20">
          <h3 className="text-sm font-semibold border-b border-border pb-2.5">Invoice Summary</h3>
          <div className="space-y-1.5">
            <Label className="text-xs">Tax Rate (%)</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={taxRatePct}
              onChange={(e) => setTaxRatePct(e.target.value)}
              className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
            />
          </div>
          <div className="space-y-2 text-xs pt-2 border-t border-border">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(subtotalCents / 100, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tax ({taxRatePct || 0}%)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(taxCents / 100, currency)}
              </span>
            </div>
            <div className="pt-2 border-t border-border flex justify-between text-sm font-semibold">
              <span>Total</span>
              <span className="font-headline font-bold tabular-nums">
                {formatCurrency(totalCents / 100, currency)}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
