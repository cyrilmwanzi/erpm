import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Package,
  Truck,
  Warehouse,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { formatCurrency } from '@/lib/erp-logic';
import {
  advanceFulfillmentStage,
  cancelErpOrder,
  confirmErpOrder,
  createOrderFulfillment,
  createOrderInvoiceAndFetchPdf,
  fetchOrderDetailData,
  fulfillErpOrder,
  getApiErrorMessage,
  type OrderDetailData,
  recordInvoiceCashPayment,
  updateOrderDraftNotes,
} from '@/lib/orders-api';

export const Route = createFileRoute('/orders/$orderId')({
  component: OrderDetailPage,
});

function downloadTextDocument(filename: string, content: string) {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function OrderDetailPage() {
  const { orderId } = Route.useParams();
  const { session, organization } = useAuth();

  const [detail, setDetail] = React.useState<OrderDetailData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [notesDraft, setNotesDraft] = React.useState('');
  const [deliveryAddress, setDeliveryAddress] = React.useState('');
  const [paymentAmount, setPaymentAmount] = React.useState('');

  const loadOrder = React.useCallback(async () => {
    if (!isSessionAuthenticated(session) || !organization?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchOrderDetailData(session, orderId, organization.id);
      setDetail(data);
      setNotesDraft(data.rawOrder.notes ?? '');
      const cust = data.rawOrder.customer;
      const addrParts = [
        cust?.shippingAddressLine1 || cust?.billingAddressLine1,
        cust?.shippingCity || cust?.billingCity,
        cust?.shippingPostalCode || cust?.billingPostalCode,
      ].filter(Boolean);
      setDeliveryAddress(addrParts.join(', '));
      const balanceDueCents = Math.max(0, data.rawOrder.totalCents - data.rawOrder.paidAmountCents);
      setPaymentAmount((balanceDueCents / 100).toFixed(2));
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, orderId]);

  React.useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  if (loading && !detail) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        <span>Loading order {orderId}...</span>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">{errorMsg ?? `Order ${orderId} not found`}</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/orders" />}>
          Back to Orders
        </Button>
      </div>
    );
  }

  const { order, rawOrder, branches, fulfillments, invoices, currency } = detail;
  const branch = branches.find((b) => b.id === order.branchId);
  const totalUnits = order.lineDetails.reduce((s, l) => s + l.quantity, 0);
  const fulfilledUnits = order.lineDetails.reduce((s, l) => s + l.fulfilledQty, 0);
  const packPct =
    totalUnits > 0 ? Math.min(100, Math.round((fulfilledUnits / totalUnits) * 100)) : 0;
  const activeInvoice = invoices[0] ?? null;
  const activeFulfillment = fulfillments[0] ?? null;
  const balanceDueCents = Math.max(0, rawOrder.totalCents - rawOrder.paidAmountCents);

  const runAction = async (key: string, fn: () => Promise<void>, successMessage: string) => {
    setBusyAction(key);
    try {
      await fn();
      toast.success(successMessage);
      await loadOrder();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handlePackingSlip = () => {
    const lines = [
      `SCACE PACKING SLIP — ${order.orderNumber}`,
      `Customer: ${order.customerName} (${order.customerEmail})`,
      `Channel: ${order.channel}`,
      `Fulfilling Hub: ${branch?.code ?? order.branchId} (${branch?.name ?? order.branchId})`,
      `--------------------------------------------------`,
      ...order.lineDetails.map(
        (l) => `${l.sku} | ${l.name} | Ordered ${l.quantity} | Fulfilled ${l.fulfilledQty}`,
      ),
      `--------------------------------------------------`,
      `Total Units: ${totalUnits} | Fulfilled Units: ${fulfilledUnits}`,
    ].join('\n');
    downloadTextDocument(`packing-slip-${order.orderNumber}.txt`, lines);
    toast.success(`Generated packing slip for ${order.orderNumber}`);
  };

  const handleDownloadInvoice = async () => {
    setBusyAction('invoice');
    try {
      const { binary } = await createOrderInvoiceAndFetchPdf(
        session,
        order.id,
        activeInvoice?.id,
        organization?.id,
      );
      if (typeof window !== 'undefined') {
        const blob = binary.blob();
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        const matchedFilename = /filename="?([^";]+)"?/i.exec(binary.contentDisposition ?? '')?.[1];
        anchor.href = url;
        anchor.download = matchedFilename || `invoice-${order.orderNumber}.pdf`;
        anchor.click();
        URL.revokeObjectURL(url);
      }
      toast.success(`Downloaded invoice PDF for ${order.orderNumber}`);
      await loadOrder();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Contextual Header */}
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
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono text-primary font-semibold">{order.orderNumber}</span>
            <span className="text-muted-foreground">/</span>
            <h1 className="font-headline text-lg font-bold tracking-tight">{order.customerName}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={handlePackingSlip}
          >
            <FileText className="size-3.5" />
            <span>Packing Slip</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busyAction !== null}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void handleDownloadInvoice()}
          >
            <Download className="size-3.5" />
            <span>{activeInvoice ? 'Invoice PDF' : 'Issue Invoice PDF'}</span>
          </Button>

          {(order.apiStatus === 'DRAFT' ||
            order.apiStatus === 'CONFIRMED' ||
            order.apiStatus === 'PARTIALLY_FULFILLED') && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busyAction !== null}
              className="rounded-[4px] h-8 gap-1.5 text-xs text-status-error-fg hover:text-status-error-fg"
              onClick={() =>
                void runAction(
                  'cancel',
                  async () => {
                    await cancelErpOrder(
                      session,
                      order.id,
                      'Cancelled by ERP operator',
                      organization?.id,
                    );
                  },
                  `Cancelled order ${order.orderNumber}`,
                )
              }
            >
              <XCircle className="size-3.5" />
              <span>Cancel Order</span>
            </Button>
          )}

          {order.apiStatus === 'DRAFT' && (
            <Button
              type="button"
              size="sm"
              disabled={busyAction !== null}
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() =>
                void runAction(
                  'confirm',
                  async () => {
                    await confirmErpOrder(
                      session,
                      order.id,
                      { issueInvoice: true },
                      organization?.id,
                    );
                  },
                  `Confirmed order ${order.orderNumber} & reserved inventory`,
                )
              }
            >
              <CheckCircle2 className="size-3.5" />
              <span>{busyAction === 'confirm' ? 'Confirming...' : 'Confirm & Reserve'}</span>
            </Button>
          )}

          {(order.apiStatus === 'CONFIRMED' || order.apiStatus === 'PARTIALLY_FULFILLED') && (
            <Button
              type="button"
              size="sm"
              disabled={busyAction !== null}
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() =>
                void runAction(
                  'fulfill',
                  async () => {
                    await fulfillErpOrder(session, order.id, {}, organization?.id);
                  },
                  `Fulfilled remaining lines on ${order.orderNumber}`,
                )
              }
            >
              <Truck className="size-3.5" />
              <span>{busyAction === 'fulfill' ? 'Fulfilling...' : 'Fulfill Remaining Lines'}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Identity Summary */}
      <section className="bg-card border border-border rounded-[6px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-headline text-xl font-bold tracking-tight">{order.customerName}</h2>
            <span className="px-2 py-0.5 rounded-[4px] bg-secondary text-secondary-foreground border border-primary/20 text-[11px] font-semibold">
              {order.channel}
            </span>
            <StatusBadge label={order.status} />
            <span className="font-mono text-[11px] text-muted-foreground">
              API: {order.apiStatus}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="size-3.5" />
              <span>{order.customerEmail}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="size-3.5" />
              <span>Placed {order.createdAt}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Warehouse className="size-3.5" />
              <span>
                Fulfilling Hub: {branch?.code ?? order.branchId} ({branch?.name ?? 'Hub'})
              </span>
            </span>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="rounded-[4px] h-8 gap-1.5 text-xs"
          render={<Link to="/branches/$branchId" params={{ branchId: order.branchId }} />}
        >
          <MapPin className="size-3.5" />
          <span>View Fulfilling Hub</span>
        </Button>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Order Total</span>
            <span className="font-mono text-[11px] text-primary">{currency}</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {formatCurrency(rawOrder.totalCents / 100, currency)}
            </p>
            <span className="text-[11px] text-muted-foreground">
              {order.lineDetails.length} line{order.lineDetails.length === 1 ? '' : 's'}
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Fulfillment Progress</span>
            <Package className="size-4 text-status-success-fg" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {fulfilledUnits} / {totalUnits}
            </p>
            <StatusBadge
              label={`${packPct}% Fulfilled`}
              tone={packPct === 100 ? 'success' : packPct > 0 ? 'info' : 'warning'}
              showDot={false}
            />
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Payment Balance</span>
            <CreditCard className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {formatCurrency(balanceDueCents / 100, currency)}
            </p>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              Paid {formatCurrency(rawOrder.paidAmountCents / 100, currency)}
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Dispatch Tracking</span>
            <Truck className="size-4 text-status-info-fg" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-xl font-bold tabular-nums truncate">
              {activeFulfillment?.fulfillmentNumber ?? 'Unscheduled'}
            </p>
            <span className="text-[11px] text-muted-foreground">
              {activeFulfillment?.deliveryStage ?? order.planningStatus}
            </span>
          </div>
        </article>
      </section>

      {/* Detail Tabs */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs defaultValue="items" className="w-full gap-0">
          <TabsList variant="line" className="px-4 bg-card">
            <TabsTrigger value="items">
              <span>Line Items</span>
              <TabBadge>{order.lineDetails.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="fulfillment">
              <span>Delivery & Dispatch</span>
              <TabBadge>{fulfillments.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="invoices">
              <span>Invoices & Payments</span>
              <TabBadge>{invoices.length}</TabBadge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="items">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">SKU</TableHead>
                  <TableHead className="text-[11px] uppercase">Item</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Ordered</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Reserved</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Fulfilled</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Unit Price</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Line Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.lineDetails.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell className="font-mono text-xs">{line.sku}</TableCell>
                    <TableCell className="text-xs font-medium">{line.name}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {line.quantity} {line.unitOfMeasure}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {line.reservedBaseQty}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {line.fulfilledQty}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatCurrency(line.unitPriceCents / 100, currency)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatCurrency(line.lineTotalCents / 100, currency)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="p-4 border-t border-border bg-surface-subtle/50 flex flex-wrap items-end justify-between gap-4">
              <div className="flex-1 min-w-[260px] max-w-lg space-y-1.5">
                <Label htmlFor="draft-notes" className="text-xs">
                  Order Notes
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="draft-notes"
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    disabled={order.apiStatus !== 'DRAFT'}
                    placeholder="Order instructions..."
                    className="h-8 text-xs rounded-[4px] bg-card"
                  />
                  {order.apiStatus === 'DRAFT' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction(
                          'notes',
                          async () => {
                            await updateOrderDraftNotes(
                              session,
                              order.id,
                              notesDraft.trim() || null,
                              organization?.id,
                            );
                          },
                          'Updated draft order notes',
                        )
                      }
                    >
                      Save Notes
                    </Button>
                  )}
                </div>
              </div>

              <div className="text-xs space-y-1 min-w-[220px]">
                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(rawOrder.subtotalCents / 100, currency)}
                  </span>
                </div>
                {rawOrder.discountTotalCents > 0 && (
                  <div className="flex justify-between gap-6 text-status-success-fg">
                    <span>Discount</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(rawOrder.discountTotalCents / 100, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Tax</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(rawOrder.taxCents / 100, currency)}
                  </span>
                </div>
                <div className="flex justify-between gap-6 pt-1 border-t border-border font-semibold text-sm">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(rawOrder.totalCents / 100, currency)}
                  </span>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="fulfillment" className="p-5 space-y-4">
            {fulfillments.length === 0 ? (
              <div className="space-y-4 max-w-lg">
                <p className="text-xs text-muted-foreground">
                  No delivery or pickup fulfillment record is attached to this order yet.
                </p>
                {order.apiStatus !== 'CANCELLED' && (
                  <div className="space-y-3 p-4 rounded-[6px] border border-border bg-surface-subtle">
                    <div className="space-y-1.5">
                      <Label htmlFor="fulfillment-addr" className="text-xs">
                        Delivery Destination Address
                      </Label>
                      <Input
                        id="fulfillment-addr"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Street address, dock, city"
                        className="h-8 text-xs rounded-[4px] bg-card"
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction(
                          'createFulfillment',
                          async () => {
                            await createOrderFulfillment(
                              session,
                              {
                                type: 'DELIVERY',
                                orderId: order.id,
                                deliveryMode: 'IN_HOUSE',
                                deliveryAddressLine1: deliveryAddress.trim() || null,
                                confirmImmediately: order.apiStatus !== 'DRAFT',
                              },
                              organization?.id,
                            );
                          },
                          `Created delivery fulfillment for ${order.orderNumber}`,
                        )
                      }
                    >
                      Create Delivery Fulfillment
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {fulfillments.map((f) => (
                  <div
                    key={f.id}
                    className="p-4 rounded-[6px] border border-border bg-surface-subtle flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">
                          {f.fulfillmentNumber}
                        </span>
                        <StatusBadge label={f.status} />
                        <span className="text-[11px] font-mono text-muted-foreground">
                          Stage: {f.deliveryStage}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {f.type} · {f.deliveryAddressLine1 || 'Location pickup / standard dispatch'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {f.status === 'PENDING' && (
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={busyAction !== null}
                          onClick={() =>
                            void runAction(
                              `confirm-${f.id}`,
                              async () => {
                                await advanceFulfillmentStage(
                                  session,
                                  f.id,
                                  'confirm',
                                  organization?.id,
                                );
                              },
                              `Confirmed fulfillment ${f.fulfillmentNumber}`,
                            )
                          }
                        >
                          Confirm Dispatch
                        </Button>
                      )}
                      {f.type === 'DELIVERY' &&
                        f.status !== 'COMPLETED' &&
                        f.status !== 'CANCELLED' &&
                        f.deliveryStage !== 'OUT_FOR_DELIVERY' &&
                        f.deliveryStage !== 'DELIVERED' && (
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={busyAction !== null}
                            onClick={() =>
                              void runAction(
                                `ofd-${f.id}`,
                                async () => {
                                  await advanceFulfillmentStage(
                                    session,
                                    f.id,
                                    'out_for_delivery',
                                    organization?.id,
                                  );
                                },
                                `${f.fulfillmentNumber} marked Out for Delivery`,
                              )
                            }
                          >
                            Out for Delivery
                          </Button>
                        )}
                      {f.type === 'DELIVERY' &&
                        f.status !== 'COMPLETED' &&
                        f.status !== 'CANCELLED' && (
                          <Button
                            size="xs"
                            disabled={busyAction !== null}
                            onClick={() =>
                              void runAction(
                                `del-${f.id}`,
                                async () => {
                                  await advanceFulfillmentStage(
                                    session,
                                    f.id,
                                    'delivered',
                                    organization?.id,
                                  );
                                },
                                `${f.fulfillmentNumber} marked Delivered`,
                              )
                            }
                          >
                            Mark Delivered
                          </Button>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="invoices" className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-semibold">Commercial Invoices & Cash Settlement</h3>
                <p className="text-xs text-muted-foreground">
                  Generated from @scace/sdk invoices & payments ledger
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busyAction !== null}
                onClick={() => void handleDownloadInvoice()}
              >
                <Download className="size-3.5 mr-1.5" />
                {activeInvoice ? 'Download Invoice PDF' : 'Generate & Download PDF'}
              </Button>
            </div>

            {invoices.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No invoices issued for this order yet.
              </p>
            ) : (
              <div className="space-y-3">
                {invoices.map((inv) => {
                  const invDue = Math.max(0, inv.totalCents - inv.paidAmountCents);
                  return (
                    <div
                      key={inv.id}
                      className="p-4 rounded-[6px] border border-border bg-surface-subtle flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-primary">
                            {inv.invoiceNumber}
                          </span>
                          <StatusBadge label={inv.status} />
                        </div>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          Total {formatCurrency(inv.totalCents / 100, inv.currency)} · Paid{' '}
                          {formatCurrency(inv.paidAmountCents / 100, inv.currency)} · Due{' '}
                          {formatCurrency(invDue / 100, inv.currency)}
                        </p>
                      </div>

                      {invDue > 0 && inv.status !== 'VOID' && (
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            min={0.01}
                            step={0.01}
                            value={paymentAmount}
                            onChange={(e) => setPaymentAmount(e.target.value)}
                            className="h-8 w-28 text-xs font-mono bg-card rounded-[4px]"
                          />
                          <Button
                            size="xs"
                            disabled={busyAction !== null}
                            onClick={() => {
                              const cents = Math.round(
                                (Number.parseFloat(paymentAmount) || 0) * 100,
                              );
                              if (cents <= 0) {
                                toast.error('Enter a valid positive payment amount');
                                return;
                              }
                              void runAction(
                                `pay-${inv.id}`,
                                async () => {
                                  await recordInvoiceCashPayment(
                                    session,
                                    inv.id,
                                    cents,
                                    `Recorded on order ${order.orderNumber}`,
                                    organization?.id,
                                  );
                                },
                                `Recorded ${formatCurrency(cents / 100, inv.currency)} payment`,
                              );
                            }}
                          >
                            Record Cash Payment
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-2 border-t border-border">
              <h4 className="text-xs font-semibold mb-2">Order Activity Timeline</h4>
              <div className="space-y-2">
                {order.timeline.map((step) => (
                  <div
                    key={step.id}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-border last:border-0"
                  >
                    <div>
                      <span className="font-medium text-foreground">{step.label}</span>
                      <span className="text-muted-foreground ml-2">({step.actor})</span>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {step.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </section>
    </div>
  );
}
