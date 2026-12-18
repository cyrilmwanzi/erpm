import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, CheckCircle2, Loader2, Plus, Save, Trash2, UserPlus } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { formatCurrency, getItemStock } from '@/lib/erp-logic';
import {
  type ApiCustomerRecord,
  createCustomerAccount,
  createErpOrder,
  fetchOrderCreateReference,
  getApiErrorMessage,
} from '@/lib/orders-api';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { Branch, CatalogItem, OrderChannel, OrderLineItem } from '@/types/erp';

export const Route = createFileRoute('/orders/new')({
  component: CreateOrderPage,
});

export function CreateOrderPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [catalogItems, setCatalogItems] = React.useState<CatalogItem[]>([]);
  const [customers, setCustomers] = React.useState<ApiCustomerRecord[]>([]);
  const [currency, setCurrency] = React.useState<string>(state.settings.currency || 'USD');

  const [selectedCustomerId, setSelectedCustomerId] = React.useState<string>('NEW');
  const [newCustomerName, setNewCustomerName] = React.useState('');
  const [newCustomerEmail, setNewCustomerEmail] = React.useState('');
  const [newCustomerPhone, setNewCustomerPhone] = React.useState('');
  const [newCustomerType, setNewCustomerType] = React.useState<'BUSINESS' | 'INDIVIDUAL'>(
    'BUSINESS',
  );

  const [channel, setChannel] = React.useState<OrderChannel>('Wholesale B2B');
  const [branchId, setBranchId] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [confirmImmediately, setConfirmImmediately] = React.useState(true);
  const [taxRatePct, setTaxRatePct] = React.useState(String(state.settings.taxRatePct ?? 0));
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [lines, setLines] = React.useState<OrderLineItem[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    if (!isSessionAuthenticated(session) || !organization?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void fetchOrderCreateReference(session, organization.id)
      .then((ref) => {
        if (cancelled) return;
        setBranches(ref.branches);
        setCatalogItems(ref.items.filter((i) => i.status !== 'Archived'));
        setCustomers(ref.customers);
        setCurrency(ref.currency || state.settings.currency || 'USD');

        const preferredBranch =
          state.activeBranchId !== 'ALL' && ref.branches.some((b) => b.id === state.activeBranchId)
            ? state.activeBranchId
            : (ref.branches[0]?.id ?? '');
        setBranchId(preferredBranch);

        if (ref.customers.length > 0) {
          setSelectedCustomerId(ref.customers[0].id);
        }

        const firstSellable = ref.items.find((i) => i.status === 'Active') ?? ref.items[0];
        if (firstSellable) {
          setLines([
            {
              itemId: firstSellable.id,
              sku: firstSellable.sku,
              name: firstSellable.name,
              quantity: 1,
              unitPrice: firstSellable.unitPrice,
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
  }, [session, organization?.id, state.activeBranchId, state.settings.currency]);

  const activeCustomer = customers.find((c) => c.id === selectedCustomerId);
  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  const totalUnits = lines.reduce((sum, l) => sum + l.quantity, 0);
  const taxRateDecimal = Math.max(0, Number.parseFloat(taxRatePct) || 0) / 100;
  const taxAmount = Number((subtotal * taxRateDecimal).toFixed(2));
  const total = Number((subtotal + taxAmount).toFixed(2));

  const addLine = () => {
    if (catalogItems.length === 0) return;
    const unused = catalogItems.find((item) => !lines.some((l) => l.itemId === item.id));
    const item = unused ?? catalogItems[lines.length % catalogItems.length];
    if (!item) return;
    setLines((prev) => [
      ...prev,
      {
        itemId: item.id,
        sku: item.sku,
        name: item.name,
        quantity: 1,
        unitPrice: item.unitPrice,
      },
    ]);
  };

  const submitOrder = async (asDraft: boolean) => {
    if (!branchId) {
      setErrorMsg('Please select a fulfilling branch location.');
      return;
    }
    if (lines.length === 0) {
      setErrorMsg('Add at least one SKU line item to create this order.');
      return;
    }
    if (channel === 'Wholesale B2B' && selectedCustomerId === 'NEW' && !newCustomerName.trim()) {
      setErrorMsg('Select a customer or provide a name to register a new B2B customer.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      let customerId: string | null =
        selectedCustomerId !== 'NEW' && selectedCustomerId !== 'WALKIN' ? selectedCustomerId : null;

      if (selectedCustomerId === 'NEW' && newCustomerName.trim()) {
        const createdCustomer = await createCustomerAccount(
          session,
          {
            name: newCustomerName.trim(),
            companyName: newCustomerType === 'BUSINESS' ? newCustomerName.trim() : null,
            type: newCustomerType,
            email: newCustomerEmail.trim() || null,
            phone: newCustomerPhone.trim() || null,
            currency,
          },
          organization?.id,
        );
        customerId = createdCustomer.id;
      }

      const mode =
        channel === 'Retail POS'
          ? asDraft
            ? 'POS_HOLD'
            : 'POS_CASH'
          : customerId
            ? 'B2B'
            : 'POS_HOLD';

      const created = await createErpOrder(
        session,
        {
          mode,
          locationId: branchId,
          customerId,
          currency,
          taxCents: Math.round(taxAmount * 100),
          cashTenderedCents: mode === 'POS_CASH' ? Math.round(total * 100) : undefined,
          notes: notes.trim() || null,
          confirmImmediately: !asDraft && confirmImmediately,
          lines: lines.map((l) => ({
            itemId: l.itemId,
            quantity: Math.max(1, l.quantity),
            overrideUnitPriceCents: Math.round(l.unitPrice * 100),
          })),
        },
        organization?.id,
      );

      toast.success(`${asDraft ? 'Saved draft' : 'Created'} order ${created.orderNumber}`);
      void navigate({ to: '/orders/$orderId', params: { orderId: created.id } });
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        <span>Loading catalog, branches, and customer directory...</span>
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
            render={<Link to="/orders" />}
          >
            <ArrowLeft className="size-3.5" />
            <span>Orders</span>
          </Button>
          <div>
            <h2 className="font-headline text-2xl font-bold tracking-tight">Create Order</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Create a live B2B allocation or POS order synced with inventory balances
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={submitting}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void submitOrder(true)}
          >
            <Save className="size-3.5" />
            <span>Save Draft</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void submitOrder(false)}
          >
            <CheckCircle2 className="size-3.5" />
            <span>{submitting ? 'Submitting...' : 'Submit & Confirm Order'}</span>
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
          {/* Customer & Channel */}
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <h3 className="text-sm font-semibold">1. Customer & Channel</h3>
              <span className="font-mono text-[11px] text-muted-foreground">
                {customers.length} active customer{customers.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="order-customer-select" className="text-xs">
                  Customer Account
                </Label>
                <Select
                  value={selectedCustomerId}
                  onValueChange={(v) => v && setSelectedCustomerId(v)}
                >
                  <SelectTrigger
                    id="order-customer-select"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue placeholder="Select customer..." />
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName || c.name} ({c.code})
                      </SelectItem>
                    ))}
                    <SelectItem value="NEW">
                      <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                        <UserPlus className="size-3.5" /> Register New Customer
                      </span>
                    </SelectItem>
                    {channel === 'Retail POS' && (
                      <SelectItem value="WALKIN">Walk-in / Anonymous POS</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="order-channel-select" className="text-xs">
                  Sales Channel
                </Label>
                <Select value={channel} onValueChange={(v) => v && setChannel(v as OrderChannel)}>
                  <SelectTrigger
                    id="order-channel-select"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Wholesale B2B">Wholesale B2B</SelectItem>
                    <SelectItem value="Retail POS">Retail POS</SelectItem>
                    <SelectItem value="Online">Online Portal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {selectedCustomerId === 'NEW' ? (
              <div className="p-3.5 rounded-[4px] bg-surface-subtle border border-border grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="new-cust-name" className="text-xs">
                    Customer / Company Name *
                  </Label>
                  <Input
                    id="new-cust-name"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder="e.g. Mercer Collective LLC"
                    className="h-8 rounded-[4px] text-xs bg-card"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="new-cust-type" className="text-xs">
                    Account Type
                  </Label>
                  <Select
                    value={newCustomerType}
                    onValueChange={(v) => v && setNewCustomerType(v as 'BUSINESS' | 'INDIVIDUAL')}
                  >
                    <SelectTrigger id="new-cust-type" className="h-8 rounded-[4px] text-xs bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="BUSINESS">Business / B2B</SelectItem>
                      <SelectItem value="INDIVIDUAL">Individual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="new-cust-email" className="text-xs">
                    Email
                  </Label>
                  <Input
                    id="new-cust-email"
                    type="email"
                    value={newCustomerEmail}
                    onChange={(e) => setNewCustomerEmail(e.target.value)}
                    placeholder="purchasing@company.com"
                    className="h-8 rounded-[4px] text-xs bg-card"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="new-cust-phone" className="text-xs">
                    Phone
                  </Label>
                  <Input
                    id="new-cust-phone"
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    placeholder="+1 555-0100"
                    className="h-8 rounded-[4px] text-xs bg-card"
                  />
                </div>
              </div>
            ) : activeCustomer ? (
              <div className="p-3 rounded-[4px] bg-surface-subtle border border-border text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-foreground">
                    {activeCustomer.companyName || activeCustomer.name}
                  </span>
                  <span className="text-muted-foreground ml-2">
                    {activeCustomer.email || activeCustomer.phone || activeCustomer.code}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  Net {activeCustomer.paymentTermsDays} days
                </span>
              </div>
            ) : null}
          </section>

          {/* Branch & Notes */}
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <h3 className="text-sm font-semibold border-b border-border pb-2.5">
              2. Fulfilling Branch & Order Notes
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="order-branch-select" className="text-xs">
                  Fulfilling Location
                </Label>
                <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
                  <SelectTrigger
                    id="order-branch-select"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue placeholder="Select branch..." />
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
                <Label htmlFor="order-tax-rate" className="text-xs">
                  Tax Rate (%)
                </Label>
                <Input
                  id="order-tax-rate"
                  type="number"
                  min={0}
                  step={0.01}
                  value={taxRatePct}
                  onChange={(e) => setTaxRatePct(e.target.value)}
                  className="h-9 rounded-[4px] text-xs font-mono"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="order-notes" className="text-xs">
                Dispatch / Customer Notes
              </Label>
              <Input
                id="order-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery instructions, customer PO ref, dock bay..."
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
          </section>

          {/* Line Items */}
          <section className="bg-card border border-border rounded-[6px] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold">3. Order Line Items</h3>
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
                  <TableHead className="text-[11px] uppercase">Catalog Item</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Stock</TableHead>
                  <TableHead className="text-[11px] uppercase text-right w-24">Qty</TableHead>
                  <TableHead className="text-[11px] uppercase text-right w-28">
                    Unit Price
                  </TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Line Total</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-xs text-muted-foreground"
                    >
                      No catalog items added yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  lines.map((line, index) => {
                    const catalogItem = catalogItems.find((i) => i.id === line.itemId);
                    const avail = catalogItem && branchId ? getItemStock(catalogItem, branchId) : 0;
                    const short =
                      catalogItem && catalogItem.type !== 'service' && line.quantity > avail;
                    return (
                      <TableRow key={`${line.itemId}-${index}`}>
                        <TableCell>
                          <Select
                            value={line.itemId}
                            onValueChange={(newItemId) => {
                              if (!newItemId) return;
                              const nextItem = catalogItems.find((i) => i.id === newItemId);
                              if (!nextItem) return;
                              setLines((prev) =>
                                prev.map((l, i) =>
                                  i === index
                                    ? {
                                        ...l,
                                        itemId: nextItem.id,
                                        sku: nextItem.sku,
                                        name: nextItem.name,
                                        unitPrice: nextItem.unitPrice,
                                      }
                                    : l,
                                ),
                              );
                            }}
                          >
                            <SelectTrigger className="h-8 rounded-[4px] text-xs w-full max-w-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {catalogItems.map((ci) => (
                                <SelectItem key={ci.id} value={ci.id}>
                                  {ci.sku} — {ci.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell
                          className={cn(
                            'text-right font-mono text-xs tabular-nums',
                            short
                              ? 'text-status-warning-fg font-semibold'
                              : 'text-muted-foreground',
                          )}
                        >
                          {catalogItem?.type === 'service' ? '∞' : avail}
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min={1}
                            value={line.quantity}
                            onChange={(e) => {
                              const qty = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                              setLines((prev) =>
                                prev.map((l, i) => (i === index ? { ...l, quantity: qty } : l)),
                              );
                            }}
                            className="h-8 text-right font-mono text-xs rounded-[4px]"
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min={0}
                            step={0.01}
                            value={line.unitPrice}
                            onChange={(e) => {
                              const price = Math.max(0, Number.parseFloat(e.target.value) || 0);
                              setLines((prev) =>
                                prev.map((l, i) => (i === index ? { ...l, unitPrice: price } : l)),
                              );
                            }}
                            className="h-8 text-right font-mono text-xs rounded-[4px]"
                          />
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                          {formatCurrency(line.quantity * line.unitPrice, currency)}
                        </TableCell>
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Remove line"
                            onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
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
          </section>
        </div>

        {/* Summary Sidebar */}
        <aside className="lg:col-span-4 bg-card border border-border rounded-[6px] p-5 space-y-4 sticky top-20">
          <h3 className="text-sm font-semibold border-b border-border pb-2.5">Order Summary</h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Lines / Units</span>
              <span className="font-mono tabular-nums">
                {lines.length} SKUs · {totalUnits} units
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(subtotal, currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tax ({taxRatePct || 0}%)</span>
              <span className="font-mono tabular-nums">{formatCurrency(taxAmount, currency)}</span>
            </div>
            <div className="pt-2 border-t border-border flex justify-between text-sm font-semibold">
              <span>Total</span>
              <span className="font-headline font-bold tabular-nums">
                {formatCurrency(total, currency)}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-border flex items-center gap-2">
            <Checkbox
              id="confirm-immediately"
              checked={confirmImmediately}
              onCheckedChange={(v) => setConfirmImmediately(Boolean(v))}
            />
            <Label htmlFor="confirm-immediately" className="text-xs cursor-pointer">
              Confirm order & reserve stock immediately on submit
            </Label>
          </div>
        </aside>
      </div>
    </div>
  );
}
