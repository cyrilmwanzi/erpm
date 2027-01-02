import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Plus,
  Save,
  Smartphone,
  Trash2,
  Truck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import {
  buildCreateFulfillmentPayload,
  createEmptyFulfillmentDraft,
  type FulfillmentDraftState,
  FulfillmentFormFields,
} from '@/components/erp/FulfillmentFormFields';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { parseMoneyToCents, toIsoOrNull } from '@/lib/document-utils';
import { formatCurrency, formatCurrencyCodeLabel, getItemStock } from '@/lib/erp-logic';
import {
  type ApiCustomerRecord,
  createCustomerAccount,
  createErpOrder,
  fetchOrderCreateReference,
  getApiErrorMessage,
} from '@/lib/orders-api';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { Branch, CatalogItem, OrderChannel, OrderLineItem } from '@/types/erp';

export const Route = createFileRoute('/orders/new')({
  component: CreateOrderPage,
});

interface EditableOrderLine extends OrderLineItem {
  description?: string;
}

type PosPaymentMode = 'POS_CASH' | 'POS_MPESA' | 'POS_HOLD';

export function CreateOrderPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();
  const navigate = useNavigate();

  const canCreateOrder = hasErpPermission(session, { order: ['create'] });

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
  const [posPaymentMode, setPosPaymentMode] = React.useState<PosPaymentMode>('POS_CASH');
  const [cashTenderedInput, setCashTenderedInput] = React.useState('');
  const [mpesaPhone, setMpesaPhone] = React.useState('');
  const [mpesaAccountRef, setMpesaAccountRef] = React.useState('');

  const [branchId, setBranchId] = React.useState('');
  const [customerPoRef, setCustomerPoRef] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [confirmImmediately, setConfirmImmediately] = React.useState(true);
  const [taxRatePct, setTaxRatePct] = React.useState(String(state.settings.taxRatePct ?? 0));
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [partialSuccess, setPartialSuccess] = React.useState<{
    orderId: string;
    orderNumber: string;
    warnings: string[];
  } | null>(null);
  const [lines, setLines] = React.useState<EditableOrderLine[]>([]);

  // Optional fulfillment scheduling at creation
  const [scheduleFulfillment, setScheduleFulfillment] = React.useState(false);
  const [fulfillmentDraft, setFulfillmentDraft] = React.useState<FulfillmentDraftState>(() =>
    createEmptyFulfillmentDraft('DELIVERY'),
  );

  // Optional immediate invoice at creation
  const [createInvoiceNow, setCreateInvoiceNow] = React.useState(false);
  const [invoiceStatus, setInvoiceStatus] = React.useState<'DRAFT' | 'ISSUED'>('ISSUED');
  const [invoiceNumber, setInvoiceNumber] = React.useState('');
  const [invoiceDueDate, setInvoiceDueDate] = React.useState('');
  const [invoiceTaxOverride, setInvoiceTaxOverride] = React.useState('');
  const [invoiceNotes, setInvoiceNotes] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;
    if (!canCreateOrder || !isSessionAuthenticated(session) || !organization?.id) {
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
          const first = ref.customers[0];
          setSelectedCustomerId(first.id);
          if (first.shippingAddressLine1 || first.billingAddressLine1) {
            setFulfillmentDraft((prev) => ({
              ...prev,
              deliveryAddressLine1:
                first.shippingAddressLine1 ||
                first.billingAddressLine1 ||
                prev.deliveryAddressLine1,
              deliveryCity: first.shippingCity || first.billingCity || prev.deliveryCity,
              deliveryState: first.shippingState || first.billingState || prev.deliveryState,
              deliveryPostalCode:
                first.shippingPostalCode || first.billingPostalCode || prev.deliveryPostalCode,
              deliveryCountry:
                first.shippingCountry || first.billingCountry || prev.deliveryCountry,
            }));
          }
          if (first.phone) {
            setMpesaPhone(first.phone);
          }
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
  }, [canCreateOrder, session, organization?.id, state.activeBranchId, state.settings.currency]);

  const activeCustomer = customers.find((c) => c.id === selectedCustomerId);
  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  const totalUnits = lines.reduce((sum, l) => sum + l.quantity, 0);
  const taxRateDecimal = Math.max(0, Number.parseFloat(taxRatePct) || 0) / 100;
  const taxAmount = Number((subtotal * taxRateDecimal).toFixed(2));
  const total = Number((subtotal + taxAmount).toFixed(2));
  const totalCents = Math.round(total * 100);
  const cashTenderedCents = parseMoneyToCents(cashTenderedInput);
  const cashChangeCents =
    cashTenderedCents !== null && cashTenderedCents >= totalCents
      ? cashTenderedCents - totalCents
      : null;

  const handleCustomerChange = (nextId: string) => {
    setSelectedCustomerId(nextId);
    const cust = customers.find((c) => c.id === nextId);
    if (cust) {
      if (cust.phone) setMpesaPhone(cust.phone);
      setFulfillmentDraft((prev) => ({
        ...prev,
        deliveryAddressLine1:
          cust.shippingAddressLine1 || cust.billingAddressLine1 || prev.deliveryAddressLine1,
        deliveryCity: cust.shippingCity || cust.billingCity || prev.deliveryCity,
        deliveryState: cust.shippingState || cust.billingState || prev.deliveryState,
        deliveryPostalCode:
          cust.shippingPostalCode || cust.billingPostalCode || prev.deliveryPostalCode,
        deliveryCountry: cust.shippingCountry || cust.billingCountry || prev.deliveryCountry,
      }));
    }
  };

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
    const isPosMpesa = channel === 'Retail POS' && !asDraft && posPaymentMode === 'POS_MPESA';
    if (isPosMpesa && mpesaPhone.trim().length < 9) {
      setErrorMsg('Enter a valid customer M-Pesa phone number (e.g. 254712345678).');
      return;
    }
    if (
      channel === 'Retail POS' &&
      !asDraft &&
      posPaymentMode === 'POS_CASH' &&
      cashTenderedCents !== null &&
      cashTenderedCents < totalCents
    ) {
      setErrorMsg('Cash tendered cannot be less than the order total.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setPartialSuccess(null);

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
            : posPaymentMode
          : customerId
            ? 'B2B'
            : 'POS_HOLD';

      const parsedInvoiceTaxCents = parseMoneyToCents(invoiceTaxOverride);
      const result = await createErpOrder(
        session,
        {
          mode,
          locationId: branchId,
          customerId,
          customerPoRef: customerPoRef.trim() || null,
          currency,
          taxCents: Math.round(taxAmount * 100),
          cashTenderedCents: mode === 'POS_CASH' ? (cashTenderedCents ?? totalCents) : undefined,
          mpesaPhoneNumber: mode === 'POS_MPESA' ? mpesaPhone.trim() : null,
          mpesaAccountReference:
            mode === 'POS_MPESA' ? mpesaAccountRef.trim() || customerPoRef.trim() || null : null,
          notes: notes.trim() || null,
          confirmImmediately: !asDraft && confirmImmediately,
          fulfillment: scheduleFulfillment
            ? {
                ...buildCreateFulfillmentPayload(fulfillmentDraft),
                confirmImmediately: !asDraft && confirmImmediately && mode === 'B2B',
              }
            : null,
          invoice:
            !asDraft && createInvoiceNow && mode !== 'POS_CASH' && mode !== 'POS_MPESA'
              ? {
                  create: true,
                  status: invoiceStatus,
                  invoiceNumber: invoiceNumber.trim() || undefined,
                  taxCents: parsedInvoiceTaxCents ?? undefined,
                  dueAt: toIsoOrNull(invoiceDueDate),
                  notes: invoiceNotes.trim() || null,
                }
              : null,
          lines: lines.map((l) => ({
            itemId: l.itemId,
            quantity: Math.max(1, l.quantity),
            overrideUnitPriceCents: Math.round(l.unitPrice * 100),
            description: l.description?.trim() || null,
          })),
        },
        organization?.id,
      );

      if (result.warnings.length > 0) {
        setPartialSuccess({
          orderId: result.id,
          orderNumber: result.orderNumber,
          warnings: result.warnings,
        });
        toast.warning(
          `Order ${result.orderNumber} saved with warnings — review before continuing.`,
        );
        return;
      }

      const extras = [
        result.fulfillmentNumber ? `${result.fulfillmentNumber} scheduled` : '',
        result.invoiceNumber ? `Invoice ${result.invoiceNumber}` : '',
        result.mpesaMessage ? `M-Pesa: ${result.mpesaMessage}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      toast.success(
        `${asDraft ? 'Saved draft' : 'Created'} order ${result.orderNumber}${extras ? ` (${extras})` : ''}`,
      );
      void navigate({ to: '/orders/$orderId', params: { orderId: result.id } });
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!canCreateOrder) {
    return (
      <AccessDeniedState
        title="Create Order Restricted"
        description="You do not have permission to draft or create sales orders. Please contact an organization administrator."
      />
    );
  }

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
              B2B allocations or POS checkouts with optional delivery, pickup, and invoicing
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
            <span>{channel === 'Retail POS' ? 'Hold Cart' : 'Save Draft'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void submitOrder(false)}
          >
            {submitting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="size-3.5" />
            )}
            <span>
              {submitting
                ? 'Submitting...'
                : channel === 'Retail POS' && posPaymentMode === 'POS_HOLD'
                  ? 'Save Held POS Order'
                  : channel === 'Retail POS' && posPaymentMode === 'POS_MPESA'
                    ? 'Checkout with M-Pesa'
                    : channel === 'Retail POS'
                      ? 'Complete Cash Sale'
                      : 'Submit & Confirm Order'}
            </span>
          </Button>
        </div>
      </div>

      {partialSuccess ? (
        <div className="rounded-[6px] border border-status-warning/40 bg-status-warning-bg p-4 text-xs text-status-warning-fg space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">
              Order {partialSuccess.orderNumber} was created, but follow-up steps reported issues:
            </span>
            <Button
              size="xs"
              className="rounded-[4px]"
              render={<Link to="/orders/$orderId" params={{ orderId: partialSuccess.orderId }} />}
            >
              Open Order {partialSuccess.orderNumber}
            </Button>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {partialSuccess.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3.5 py-2 text-xs font-medium text-status-error-fg">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* 1. Customer & Channel */}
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
                  onValueChange={(v) => v && handleCustomerChange(v)}
                >
                  <SelectTrigger
                    id="order-customer-select"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue placeholder="Select customer...">
                      {selectedCustomerId === 'NEW'
                        ? 'Register New Customer'
                        : selectedCustomerId === 'WALKIN'
                          ? 'Walk-in / Anonymous POS'
                          : activeCustomer
                            ? activeCustomer.companyName || activeCustomer.name
                            : undefined}
                    </SelectValue>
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

            {channel === 'Retail POS' ? (
              <div className="p-3.5 rounded-[4px] bg-surface-subtle border border-border space-y-3">
                <Label className="text-xs font-semibold">POS Payment Mode</Label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'POS_CASH', label: 'Cash Checkout', icon: Wallet },
                      { id: 'POS_MPESA', label: 'M-Pesa STK', icon: Smartphone },
                      { id: 'POS_HOLD', label: 'Hold Cart', icon: Save },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = posPaymentMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPosPaymentMode(opt.id)}
                        className={cn(
                          'flex items-center justify-center gap-1.5 rounded-[4px] border px-3 py-2 text-xs font-medium transition-colors',
                          active
                            ? 'border-primary bg-secondary text-secondary-foreground'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <Icon className="size-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                {posPaymentMode === 'POS_CASH' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <Label htmlFor="pos-tendered" className="text-xs">
                        Cash Tendered ({formatCurrencyCodeLabel(currency)})
                      </Label>
                      <Input
                        id="pos-tendered"
                        type="number"
                        step="0.01"
                        min="0"
                        value={cashTenderedInput}
                        onChange={(e) => setCashTenderedInput(e.target.value)}
                        placeholder={total.toFixed(2)}
                        className="h-8 text-xs font-mono tabular-nums bg-card rounded-[4px]"
                      />
                    </div>
                    <div className="flex flex-col justify-end">
                      <div className="h-8 px-3 rounded-[4px] border border-border bg-card flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Change due</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {cashChangeCents !== null
                            ? formatCurrency(cashChangeCents / 100, currency)
                            : formatCurrency(0, currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : posPaymentMode === 'POS_MPESA' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <Label htmlFor="pos-mpesa-phone" className="text-xs">
                        Customer M-Pesa Phone *
                      </Label>
                      <Input
                        id="pos-mpesa-phone"
                        value={mpesaPhone}
                        onChange={(e) => setMpesaPhone(e.target.value)}
                        placeholder="254712345678"
                        className="h-8 text-xs font-mono bg-card rounded-[4px]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pos-mpesa-ref" className="text-xs">
                        Account Reference (opt.)
                      </Label>
                      <Input
                        id="pos-mpesa-ref"
                        value={mpesaAccountRef}
                        onChange={(e) => setMpesaAccountRef(e.target.value)}
                        placeholder="POS counter ref"
                        className="h-8 text-xs font-mono bg-card rounded-[4px]"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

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
                      <SelectValue>
                        {
                          (
                            { BUSINESS: 'Business / B2B', INDIVIDUAL: 'Individual' } as Record<
                              string,
                              string
                            >
                          )[newCustomerType]
                        }
                      </SelectValue>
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
                    placeholder="+254 700 000000"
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

          {/* 2. Branch, PO & Notes */}
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <h3 className="text-sm font-semibold border-b border-border pb-2.5">
              2. Fulfilling Branch, PO & Notes
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="order-branch-select" className="text-xs">
                  Fulfilling Location
                </Label>
                <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
                  <SelectTrigger
                    id="order-branch-select"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue placeholder="Select branch...">
                      {branches.find((b) => b.id === branchId)?.name}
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
                  className="h-9 rounded-[4px] text-xs font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="order-po-ref" className="text-xs">
                  Customer PO Reference (opt.)
                </Label>
                <Input
                  id="order-po-ref"
                  value={customerPoRef}
                  onChange={(e) => setCustomerPoRef(e.target.value)}
                  placeholder="PO-2026-0042"
                  className="h-9 rounded-[4px] text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="order-notes" className="text-xs">
                  Dispatch / Customer Notes
                </Label>
                <Input
                  id="order-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Special handling, dock bay..."
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>
          </section>

          {/* 3. Line Items */}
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
                  <TableHead className="text-[11px] uppercase">
                    Catalog Item & Description
                  </TableHead>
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
                        <TableCell className="space-y-1.5">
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
                              <SelectValue placeholder="Select product or service">
                                {(() => {
                                  const selected = catalogItems.find((ci) => ci.id === line.itemId);
                                  return selected
                                    ? `${selected.sku} — ${selected.name}`
                                    : undefined;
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
                            value={line.description ?? ''}
                            onChange={(e) => {
                              const desc = e.target.value;
                              setLines((prev) =>
                                prev.map((l, i) => (i === index ? { ...l, description: desc } : l)),
                              );
                            }}
                            placeholder="Optional line note / spec..."
                            className="h-7 text-[11px] rounded-[4px] max-w-xs"
                          />
                        </TableCell>
                        <TableCell
                          className={cn(
                            'text-right font-mono text-xs tabular-nums align-top pt-3',
                            short
                              ? 'text-status-warning-fg font-semibold'
                              : 'text-muted-foreground',
                          )}
                        >
                          {catalogItem?.type === 'service' ? '∞' : avail}
                        </TableCell>
                        <TableCell className="text-right align-top pt-2">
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
                            className="h-8 text-right font-mono text-xs rounded-[4px] tabular-nums"
                          />
                        </TableCell>
                        <TableCell className="text-right align-top pt-2">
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
                            className="h-8 text-right font-mono text-xs rounded-[4px] tabular-nums"
                          />
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold tabular-nums align-top pt-3">
                          {formatCurrency(line.quantity * line.unitPrice, currency)}
                        </TableCell>
                        <TableCell className="align-top pt-2">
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

          {/* 4. Optional Delivery / Pickup / Preorder Scheduling */}
          <section className="bg-card border border-border rounded-[6px] overflow-hidden">
            <div className="px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Checkbox
                  id="toggle-schedule-fulfillment"
                  checked={scheduleFulfillment}
                  onCheckedChange={(v) => setScheduleFulfillment(Boolean(v))}
                />
                <Label
                  htmlFor="toggle-schedule-fulfillment"
                  className="text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Truck className="size-4 text-primary" />
                  <span>4. Schedule Delivery, Pickup or Preorder (optional)</span>
                </Label>
              </div>
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                onClick={() => setScheduleFulfillment((v) => !v)}
              >
                {scheduleFulfillment ? (
                  <>
                    <span>Hide</span>
                    <ChevronUp className="size-3.5" />
                  </>
                ) : (
                  <>
                    <span>Configure</span>
                    <ChevronDown className="size-3.5" />
                  </>
                )}
              </button>
            </div>
            {scheduleFulfillment ? (
              <div className="px-5 pb-5 pt-3 border-t border-border">
                <FulfillmentFormFields
                  value={fulfillmentDraft}
                  onChange={setFulfillmentDraft}
                  currency={currency}
                />
              </div>
            ) : null}
          </section>

          {/* 5. Optional Immediate Invoice (B2B / Draft) */}
          {channel !== 'Retail POS' ? (
            <section className="bg-card border border-border rounded-[6px] overflow-hidden">
              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Checkbox
                    id="toggle-create-invoice"
                    checked={createInvoiceNow}
                    onCheckedChange={(v) => setCreateInvoiceNow(Boolean(v))}
                  />
                  <Label
                    htmlFor="toggle-create-invoice"
                    className="text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <FileText className="size-4 text-primary" />
                    <span>5. Issue Commercial Invoice at Creation (optional)</span>
                  </Label>
                </div>
                <button
                  type="button"
                  className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  onClick={() => setCreateInvoiceNow((v) => !v)}
                >
                  {createInvoiceNow ? (
                    <>
                      <span>Hide</span>
                      <ChevronUp className="size-3.5" />
                    </>
                  ) : (
                    <>
                      <span>Configure</span>
                      <ChevronDown className="size-3.5" />
                    </>
                  )}
                </button>
              </div>
              {createInvoiceNow ? (
                <div className="px-5 pb-5 pt-3 border-t border-border space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Initial Status</Label>
                      <Select
                        value={invoiceStatus}
                        onValueChange={(v) => setInvoiceStatus(v as 'DRAFT' | 'ISSUED')}
                      >
                        <SelectTrigger className="w-full h-8 text-xs rounded-[4px]">
                          <SelectValue>
                            {
                              (
                                { ISSUED: 'Issued (Open AR)', DRAFT: 'Draft' } as Record<
                                  string,
                                  string
                                >
                              )[invoiceStatus]
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ISSUED">Issued (Open AR)</SelectItem>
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
                    <div className="space-y-1.5">
                      <Label className="text-xs">Due Date (opt.)</Label>
                      <Input
                        type="date"
                        value={invoiceDueDate}
                        onChange={(e) => setInvoiceDueDate(e.target.value)}
                        className="h-8 text-xs font-mono rounded-[4px]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        Tax Override ({formatCurrencyCodeLabel(currency)})
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={invoiceTaxOverride}
                        onChange={(e) => setInvoiceTaxOverride(e.target.value)}
                        placeholder={taxAmount.toFixed(2)}
                        className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Invoice Notes (opt.)</Label>
                    <Textarea
                      value={invoiceNotes}
                      onChange={(e) => setInvoiceNotes(e.target.value)}
                      rows={2}
                      placeholder="Bank transfer instructions, terms, or reference notes..."
                      className="text-xs rounded-[4px]"
                    />
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}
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
            {scheduleFulfillment ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Fulfillment</span>
                <span className="font-mono text-[11px] text-primary font-semibold">
                  {fulfillmentDraft.type}
                </span>
              </div>
            ) : null}
            {createInvoiceNow && channel !== 'Retail POS' ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Invoice</span>
                <span className="font-mono text-[11px] text-primary font-semibold">
                  {invoiceStatus}
                </span>
              </div>
            ) : null}
            <div className="pt-2 border-t border-border flex justify-between text-sm font-semibold">
              <span>Total</span>
              <span className="font-headline font-bold tabular-nums">
                {formatCurrency(total, currency)}
              </span>
            </div>
          </div>

          {channel !== 'Retail POS' ? (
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
          ) : null}
        </aside>
      </div>
    </div>
  );
}
