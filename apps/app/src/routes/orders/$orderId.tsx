import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Package,
  RotateCcw,
  Send,
  Smartphone,
  Truck,
  Wallet,
  Warehouse,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { HtmlDocumentPreviewDialog } from '@/components/erp/HtmlDocumentPreviewDialog';
import {
  CreateOrderInvoiceDialog,
  EditDraftOrderDialog,
  PartialFulfillDialog,
  ReasonConfirmDialog,
} from '@/components/erp/OrderActionDialogs';
import { OrderFulfillmentPanel } from '@/components/erp/OrderFulfillmentPanel';
import {
  CashPaymentDialog,
  MpesaStkDialog,
  RefundReceiptDialog,
} from '@/components/erp/PaymentDialogs';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { DEFAULT_DOCUMENT_SETTINGS, type DocumentTemplateId } from '@/lib/document-templates';
import { formatShortDateTime, humanizeEnum, triggerBinaryPdfDownload } from '@/lib/document-utils';
import { formatCurrency, formatCurrencyCodeLabel } from '@/lib/erp-logic';
import {
  createOrderErpInvoice,
  fetchInvoiceHtmlPreview,
  fetchInvoicePdfBinary,
  fetchOrderReceiptPdfBinary,
  fetchReceiptHtmlPreview,
  fetchReceiptPdfBinary,
  formatInvoiceStatusLabel,
  initiateInvoiceMpesa,
  issueErpInvoice,
  recordInvoiceCashPaymentFull,
  refundErpReceipt,
  voidErpInvoice,
} from '@/lib/invoices-api';
import {
  type ApiCustomerRecord,
  type ApiInvoiceRecord,
  type ApiOrderReceiptRecord,
  cancelErpOrder,
  checkoutHeldPosOrder,
  confirmErpOrder,
  fetchOrderCreateReference,
  fetchOrderDetailData,
  fulfillErpOrder,
  getApiErrorMessage,
  initiateOrderMpesa,
  type OrderDetailData,
  updateDraftOrderFull,
  updateHeldPosOrderFull,
  updateOrderDraftNotes,
} from '@/lib/orders-api';
import { fetchOrganizationSettingsData } from '@/lib/workspace-api';
import type { CatalogItem } from '@/types/erp';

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

  // Draft / Held order editor
  const [editOpen, setEditOpen] = React.useState(false);
  const [refLoading, setRefLoading] = React.useState(false);
  const [refCustomers, setRefCustomers] = React.useState<ApiCustomerRecord[]>([]);
  const [refCatalog, setRefCatalog] = React.useState<CatalogItem[]>([]);

  // Order dialogs
  const [cancelOrderOpen, setCancelOrderOpen] = React.useState(false);
  const [fulfillOpen, setFulfillOpen] = React.useState(false);
  const [createInvoiceOpen, setCreateInvoiceOpen] = React.useState(false);
  const [orderMpesaOpen, setOrderMpesaOpen] = React.useState(false);
  const [posCashCheckoutOpen, setPosCashCheckoutOpen] = React.useState(false);

  // Invoice dialogs
  const [activeInvoice, setActiveInvoice] = React.useState<ApiInvoiceRecord | null>(null);
  const [invCashOpen, setInvCashOpen] = React.useState(false);
  const [invMpesaOpen, setInvMpesaOpen] = React.useState(false);
  const [invVoidOpen, setInvVoidOpen] = React.useState(false);

  // Receipt refund dialog
  const [activeReceipt, setActiveReceipt] = React.useState<ApiOrderReceiptRecord | null>(null);
  const [refundOpen, setRefundOpen] = React.useState(false);

  const [orgDefaults, setOrgDefaults] = React.useState<{
    invoice: DocumentTemplateId;
    receipt: DocumentTemplateId;
  }>({
    invoice: DEFAULT_DOCUMENT_SETTINGS.defaultInvoiceTemplate,
    receipt: DEFAULT_DOCUMENT_SETTINGS.defaultReceiptTemplate,
  });

  // Shared HTML preview state (invoice or receipt)
  const [previewState, setPreviewState] = React.useState<{
    open: boolean;
    kind: 'invoice' | 'receipt';
    id: string;
    title: string;
    subtitle: string;
    fallbackFilename: string;
    template: DocumentTemplateId;
    html: string | null;
    loading: boolean;
    error: string | null;
    downloadingPdf: boolean;
  }>({
    open: false,
    kind: 'invoice',
    id: '',
    title: '',
    subtitle: '',
    fallbackFilename: 'document.pdf',
    template: DEFAULT_DOCUMENT_SETTINGS.defaultInvoiceTemplate,
    html: null,
    loading: false,
    error: null,
    downloadingPdf: false,
  });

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
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, orderId]);

  React.useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  React.useEffect(() => {
    if (!isSessionAuthenticated(session) || !organization?.id) return;
    let active = true;
    void fetchOrganizationSettingsData(session, organization.id)
      .then((data) => {
        if (!active) return;
        setOrgDefaults({
          invoice: data.documentSettings.defaultInvoiceTemplate,
          receipt: data.documentSettings.defaultReceiptTemplate,
        });
      })
      .catch(() => {
        // Non-fatal fallback to classic default
      });
    return () => {
      active = false;
    };
  }, [session, organization?.id]);

  const openDraftEditor = async () => {
    setEditOpen(true);
    if (refCatalog.length > 0 && refCustomers.length > 0) return;
    setRefLoading(true);
    try {
      const ref = await fetchOrderCreateReference(session, organization?.id);
      setRefCustomers(ref.customers);
      setRefCatalog(ref.items.filter((i) => i.status !== 'Archived'));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setRefLoading(false);
    }
  };

  const openHtmlPreview = async (
    kind: 'invoice' | 'receipt',
    id: string,
    title: string,
    subtitle: string,
    fallbackFilename: string,
    templateOverride?: DocumentTemplateId,
  ) => {
    const selectedTemplate =
      templateOverride ?? (kind === 'invoice' ? orgDefaults.invoice : orgDefaults.receipt);
    setPreviewState({
      open: true,
      kind,
      id,
      title,
      subtitle,
      fallbackFilename,
      template: selectedTemplate,
      html: null,
      loading: true,
      error: null,
      downloadingPdf: false,
    });
    try {
      const html =
        kind === 'invoice'
          ? await fetchInvoiceHtmlPreview(session, id, organization?.id, selectedTemplate)
          : await fetchReceiptHtmlPreview(session, id, organization?.id, selectedTemplate);
      setPreviewState((prev) => ({ ...prev, html, loading: false, error: null }));
    } catch (err) {
      setPreviewState((prev) => ({
        ...prev,
        loading: false,
        error: getApiErrorMessage(err),
      }));
    }
  };

  const downloadPdf = async (
    kind: 'invoice' | 'receipt',
    id: string,
    fallbackFilename: string,
    templateOverride?: DocumentTemplateId,
  ) => {
    const key = `pdf-${kind}-${id}`;
    setBusyAction(key);
    setPreviewState((prev) =>
      prev.open && prev.id === id ? { ...prev, downloadingPdf: true } : prev,
    );
    try {
      const binary =
        kind === 'invoice'
          ? await fetchInvoicePdfBinary(session, id, organization?.id, templateOverride)
          : await fetchReceiptPdfBinary(session, id, organization?.id, templateOverride);
      const savedName = triggerBinaryPdfDownload(binary, fallbackFilename);
      toast.success(`Downloaded ${savedName}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
      setPreviewState((prev) =>
        prev.open && prev.id === id ? { ...prev, downloadingPdf: false } : prev,
      );
    }
  };

  const downloadOrderReceiptPdf = async () => {
    if (!detail) return;
    setBusyAction('pdf-order-receipt');
    try {
      const binary = await fetchOrderReceiptPdfBinary(
        session,
        detail.rawOrder.id,
        organization?.id,
        orgDefaults.receipt,
      );
      const savedName = triggerBinaryPdfDownload(
        binary,
        `receipt-${detail.rawOrder.orderNumber}.pdf`,
      );
      toast.success(`Downloaded ${savedName}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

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

  const { order, rawOrder, branches, fulfillments, invoices, payments, receipts, currency } =
    detail;
  const branch = branches.find((b) => b.id === order.branchId);
  const totalUnits = order.lineDetails.reduce((s, l) => s + l.quantity, 0);
  const fulfilledUnits = order.lineDetails.reduce((s, l) => s + l.fulfilledQty, 0);
  const packPct =
    totalUnits > 0 ? Math.min(100, Math.round((fulfilledUnits / totalUnits) * 100)) : 0;
  const activeFulfillment = fulfillments[0] ?? null;
  const balanceDueCents = Math.max(0, rawOrder.totalCents - rawOrder.paidAmountCents);
  const isDraft = order.apiStatus === 'DRAFT';
  const isHeldPos = isDraft && order.apiChannel === 'POS';
  const canFulfill = order.apiStatus === 'CONFIRMED' || order.apiStatus === 'PARTIALLY_FULFILLED';
  const canCancel =
    isDraft || order.apiStatus === 'CONFIRMED' || order.apiStatus === 'PARTIALLY_FULFILLED';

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
            className="rounded-[4px] h-8 gap-1.5 text-xs whitespace-nowrap shrink-0"
            onClick={handlePackingSlip}
          >
            <FileText className="size-3.5" />
            <span>Packing Slip</span>
          </Button>

          {receipts.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs whitespace-nowrap shrink-0"
              disabled={busyAction !== null}
              onClick={() => void downloadOrderReceiptPdf()}
            >
              {busyAction === 'pdf-order-receipt' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Download className="size-3.5" />
              )}
              <span>Download Receipt</span>
            </Button>
          ) : null}

          {isDraft ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={busyAction !== null}
              onClick={() => void openDraftEditor()}
            >
              <Edit3 className="size-3.5" />
              <span>{isHeldPos ? 'Edit Held Cart' : 'Edit Draft'}</span>
            </Button>
          ) : null}

          {balanceDueCents > 0 && order.apiStatus !== 'CANCELLED' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={busyAction !== null}
              onClick={() => setOrderMpesaOpen(true)}
            >
              <Smartphone className="size-3.5" />
              <span>M-Pesa STK</span>
            </Button>
          ) : null}

          {order.apiStatus !== 'CANCELLED' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={busyAction !== null}
              onClick={() => setCreateInvoiceOpen(true)}
            >
              <FilePlus2 className="size-3.5" />
              <span>Create Invoice</span>
            </Button>
          ) : null}

          {canCancel ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busyAction !== null}
              className="rounded-[4px] h-8 gap-1.5 text-xs text-status-error-fg hover:text-status-error-fg"
              onClick={() => setCancelOrderOpen(true)}
            >
              <XCircle className="size-3.5" />
              <span>Cancel Order</span>
            </Button>
          ) : null}

          {isHeldPos ? (
            <Button
              type="button"
              size="sm"
              disabled={busyAction !== null}
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() => setPosCashCheckoutOpen(true)}
            >
              <Wallet className="size-3.5" />
              <span>Resume Cash Checkout</span>
            </Button>
          ) : isDraft ? (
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
                      { issueInvoice: false },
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
          ) : null}

          {canFulfill ? (
            <Button
              type="button"
              size="sm"
              disabled={busyAction !== null}
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() => setFulfillOpen(true)}
            >
              <Truck className="size-3.5" />
              <span>Fulfill Lines</span>
            </Button>
          ) : null}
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
              {humanizeEnum(order.apiStatus)}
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
            <span className="font-mono text-[11px] text-primary">
              {formatCurrencyCodeLabel(currency)}
            </span>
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
              {activeFulfillment
                ? humanizeEnum(
                    activeFulfillment.type === 'DELIVERY'
                      ? activeFulfillment.deliveryStage
                      : activeFulfillment.status,
                  )
                : humanizeEnum(order.planningStatus)}
            </span>
          </div>
        </article>
      </section>

      {/* Detail Tabs */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs defaultValue="items" className="w-full gap-0">
          <TabsList variant="line" className="px-4 bg-card overflow-x-auto">
            <TabsTrigger value="items">
              <span>Line Items</span>
              <TabBadge>{order.lineDetails.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="fulfillment">
              <span>Deliveries & Pickups</span>
              <TabBadge>{fulfillments.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="invoices">
              <span>Invoices</span>
              <TabBadge>{invoices.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="receipts">
              <span>Payments & Receipts</span>
              <TabBadge>{receipts.length}</TabBadge>
            </TabsTrigger>
          </TabsList>

          {/* Line Items */}
          <TabsContent value="items">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">SKU</TableHead>
                  <TableHead className="text-[11px] uppercase">Item</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Ordered</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Reserved</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Fulfilled</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Remaining</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Unit Price</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Line Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.lineDetails.map((line) => {
                  const remaining = Math.max(0, line.quantity - line.fulfilledQty);
                  return (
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
                        {remaining}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {formatCurrency(line.unitPriceCents / 100, currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(line.lineTotalCents / 100, currency)}
                      </TableCell>
                    </TableRow>
                  );
                })}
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
                    disabled={!isDraft || isHeldPos}
                    placeholder="Order instructions..."
                    className="h-8 text-xs rounded-[4px] bg-card"
                  />
                  {isDraft && !isHeldPos ? (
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
                  ) : null}
                </div>
              </div>

              <div className="text-xs space-y-1 min-w-[220px]">
                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(rawOrder.subtotalCents / 100, currency)}
                  </span>
                </div>
                {rawOrder.discountTotalCents > 0 ? (
                  <div className="flex justify-between gap-6 text-status-success-fg">
                    <span>Discount</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(rawOrder.discountTotalCents / 100, currency)}
                    </span>
                  </div>
                ) : null}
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

          {/* Deliveries & Pickups */}
          <TabsContent value="fulfillment" className="p-5">
            <OrderFulfillmentPanel
              session={session}
              organizationId={organization?.id}
              orderId={order.id}
              orderNumber={order.orderNumber}
              orderStatus={order.apiStatus}
              customerPhone={rawOrder.customer?.phone ?? ''}
              defaultAddress={{
                line1:
                  rawOrder.customer?.shippingAddressLine1 || rawOrder.customer?.billingAddressLine1,
                city: rawOrder.customer?.shippingCity || rawOrder.customer?.billingCity,
                state: rawOrder.customer?.shippingState || rawOrder.customer?.billingState,
                postalCode:
                  rawOrder.customer?.shippingPostalCode || rawOrder.customer?.billingPostalCode,
                country: rawOrder.customer?.shippingCountry || rawOrder.customer?.billingCountry,
              }}
              currency={currency}
              fulfillments={fulfillments}
              onRefresh={loadOrder}
            />
          </TabsContent>

          {/* Invoices */}
          <TabsContent value="invoices" className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Commercial Invoices</h3>
                <p className="text-xs text-muted-foreground">
                  Issue, preview HTML, download PDF, collect Cash or M-Pesa, or void invoices
                </p>
              </div>
              {order.apiStatus !== 'CANCELLED' ? (
                <Button
                  type="button"
                  size="sm"
                  className="rounded-[4px] h-8 gap-1.5 text-xs"
                  disabled={busyAction !== null}
                  onClick={() => setCreateInvoiceOpen(true)}
                >
                  <FilePlus2 className="size-3.5" />
                  <span>Create Invoice</span>
                </Button>
              ) : null}
            </div>

            {invoices.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-border p-8 text-center space-y-2">
                <p className="text-xs text-muted-foreground">
                  No invoices have been created for {order.orderNumber} yet.
                </p>
                {order.apiStatus !== 'CANCELLED' ? (
                  <Button
                    size="xs"
                    className="rounded-[4px]"
                    onClick={() => setCreateInvoiceOpen(true)}
                  >
                    Create First Invoice
                  </Button>
                ) : null}
              </div>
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
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to="/invoices/$invoiceId"
                            params={{ invoiceId: inv.id }}
                            className="font-mono text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                          >
                            <span>{inv.invoiceNumber}</span>
                            <ExternalLink className="size-3" />
                          </Link>
                          <StatusBadge label={formatInvoiceStatusLabel(inv.status)} />
                          {inv.dueAt ? (
                            <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                              Due {inv.dueAt.slice(0, 10)}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground font-mono tabular-nums">
                          Total {formatCurrency(inv.totalCents / 100, inv.currency)} · Paid{' '}
                          {formatCurrency(inv.paidAmountCents / 100, inv.currency)} · Due{' '}
                          {formatCurrency(invDue / 100, inv.currency)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1"
                          onClick={() =>
                            void openHtmlPreview(
                              'invoice',
                              inv.id,
                              `Invoice ${inv.invoiceNumber}`,
                              `Order ${order.orderNumber} · ${order.customerName}`,
                              `invoice-${inv.invoiceNumber}.pdf`,
                            )
                          }
                        >
                          <Eye className="size-3" />
                          <span>Preview</span>
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1"
                          disabled={busyAction === `pdf-invoice-${inv.id}`}
                          onClick={() =>
                            void downloadPdf('invoice', inv.id, `invoice-${inv.invoiceNumber}.pdf`)
                          }
                        >
                          {busyAction === `pdf-invoice-${inv.id}` ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Download className="size-3" />
                          )}
                          <span>PDF</span>
                        </Button>
                        {inv.status === 'DRAFT' ? (
                          <Button
                            size="xs"
                            className="rounded-[4px] gap-1"
                            disabled={busyAction !== null}
                            onClick={() =>
                              void runAction(
                                `issue-${inv.id}`,
                                async () => {
                                  await issueErpInvoice(session, inv.id, {}, organization?.id);
                                },
                                `Issued invoice ${inv.invoiceNumber}`,
                              )
                            }
                          >
                            <Send className="size-3" />
                            <span>Issue</span>
                          </Button>
                        ) : null}
                        {invDue > 0 && inv.status !== 'VOID' && inv.status !== 'DRAFT' ? (
                          <>
                            <Button
                              size="xs"
                              className="rounded-[4px] gap-1"
                              disabled={busyAction !== null}
                              onClick={() => {
                                setActiveInvoice(inv);
                                setInvCashOpen(true);
                              }}
                            >
                              <Wallet className="size-3" />
                              <span>Cash Pay</span>
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              className="rounded-[4px] gap-1"
                              disabled={busyAction !== null}
                              onClick={() => {
                                setActiveInvoice(inv);
                                setInvMpesaOpen(true);
                              }}
                            >
                              <Smartphone className="size-3" />
                              <span>M-Pesa</span>
                            </Button>
                          </>
                        ) : null}
                        {inv.status !== 'VOID' && inv.status !== 'PAID' ? (
                          <Button
                            size="xs"
                            variant="ghost"
                            className="rounded-[4px] gap-1 text-status-error-fg hover:text-status-error-fg"
                            disabled={busyAction !== null}
                            onClick={() => {
                              setActiveInvoice(inv);
                              setInvVoidOpen(true);
                            }}
                          >
                            <Ban className="size-3" />
                            <span>Void</span>
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* Payments & Receipts */}
          <TabsContent value="receipts" className="p-5 space-y-6">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Issued Receipts</h3>
              {receipts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No payment receipts issued for this order yet.
                </p>
              ) : (
                <div className="rounded-[6px] border border-border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-surface-subtle">
                        <TableHead className="text-[11px] uppercase">Receipt #</TableHead>
                        <TableHead className="text-[11px] uppercase">Method</TableHead>
                        <TableHead className="text-[11px] uppercase">Status</TableHead>
                        <TableHead className="text-[11px] uppercase text-right">Amount</TableHead>
                        <TableHead className="text-[11px] uppercase">Issued</TableHead>
                        <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {receipts.map((rcpt) => {
                        const isVoided = rcpt.payment.status === 'VOIDED';
                        return (
                          <TableRow key={rcpt.id}>
                            <TableCell className="font-mono text-xs font-semibold text-primary">
                              {rcpt.receiptNumber}
                            </TableCell>
                            <TableCell className="text-xs">{rcpt.payment.method}</TableCell>
                            <TableCell>
                              <StatusBadge label={humanizeEnum(rcpt.payment.status)} />
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                              {formatCurrency(rcpt.totalCents / 100, rcpt.currency)}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] tabular-nums text-muted-foreground">
                              {formatShortDateTime(rcpt.issuedAt)}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  size="xs"
                                  variant="outline"
                                  className="rounded-[4px] gap-1"
                                  onClick={() =>
                                    void openHtmlPreview(
                                      'receipt',
                                      rcpt.id,
                                      `Receipt ${rcpt.receiptNumber}`,
                                      `Order ${order.orderNumber} · ${rcpt.payment.method}`,
                                      `receipt-${rcpt.receiptNumber}.pdf`,
                                    )
                                  }
                                >
                                  <Eye className="size-3" />
                                  <span>Preview</span>
                                </Button>
                                <Button
                                  size="xs"
                                  variant="outline"
                                  className="rounded-[4px] gap-1"
                                  disabled={busyAction === `pdf-receipt-${rcpt.id}`}
                                  onClick={() =>
                                    void downloadPdf(
                                      'receipt',
                                      rcpt.id,
                                      `receipt-${rcpt.receiptNumber}.pdf`,
                                    )
                                  }
                                >
                                  {busyAction === `pdf-receipt-${rcpt.id}` ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : (
                                    <Download className="size-3" />
                                  )}
                                  <span>PDF</span>
                                </Button>
                                {!isVoided ? (
                                  <Button
                                    size="xs"
                                    variant="ghost"
                                    className="rounded-[4px] gap-1 text-status-error-fg hover:text-status-error-fg"
                                    onClick={() => {
                                      setActiveReceipt(rcpt);
                                      setRefundOpen(true);
                                    }}
                                  >
                                    <RotateCcw className="size-3" />
                                    <span>Refund</span>
                                  </Button>
                                ) : null}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-border">
              <h3 className="text-sm font-semibold">Payments Ledger</h3>
              {payments.length === 0 ? (
                <p className="text-xs text-muted-foreground">No payments recorded yet.</p>
              ) : (
                <div className="rounded-[6px] border border-border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-surface-subtle">
                        <TableHead className="text-[11px] uppercase">Payment #</TableHead>
                        <TableHead className="text-[11px] uppercase">Method</TableHead>
                        <TableHead className="text-[11px] uppercase">Reference</TableHead>
                        <TableHead className="text-[11px] uppercase">Status</TableHead>
                        <TableHead className="text-[11px] uppercase text-right">Applied</TableHead>
                        <TableHead className="text-[11px] uppercase">Received</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payments.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="font-mono text-xs">{p.paymentNumber}</TableCell>
                          <TableCell className="text-xs">{p.method}</TableCell>
                          <TableCell className="font-mono text-[11px] text-muted-foreground">
                            {p.reference || '—'}
                          </TableCell>
                          <TableCell>
                            <StatusBadge label={humanizeEnum(p.status)} />
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                            {formatCurrency(p.amountAppliedCents / 100, p.currency)}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] tabular-nums text-muted-foreground">
                            {formatShortDateTime(p.receivedAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-border">
              <h4 className="text-xs font-semibold mb-2">Order Activity Timeline</h4>
              <div className="space-y-1.5">
                {order.timeline.map((step) => (
                  <div
                    key={step.id}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-border last:border-0"
                  >
                    <div>
                      <span className="font-medium text-foreground">{step.label}</span>
                      <span className="text-muted-foreground ml-2">({step.actor})</span>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {step.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </section>

      {/* Dialogs */}
      <EditDraftOrderDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        rawOrder={rawOrder}
        branches={branches}
        customers={refCustomers}
        catalogItems={refCatalog}
        loadingRefs={refLoading}
        submitting={busyAction === 'edit-draft'}
        onSubmit={async (payload) => {
          await runAction(
            'edit-draft',
            async () => {
              if (isHeldPos) {
                await updateHeldPosOrderFull(
                  session,
                  order.id,
                  {
                    locationId: payload.locationId,
                    customerId: payload.customerId,
                    taxCents: payload.taxCents,
                    notes: payload.notes,
                    lines: payload.lines,
                  },
                  organization?.id,
                );
              } else {
                await updateDraftOrderFull(
                  session,
                  order.id,
                  {
                    locationId: payload.locationId,
                    customerId: payload.customerId ?? undefined,
                    taxCents: payload.taxCents,
                    notes: payload.notes,
                    lines: payload.lines,
                  },
                  organization?.id,
                );
              }
              setEditOpen(false);
            },
            `Updated ${isHeldPos ? 'held POS' : 'draft'} order ${order.orderNumber}`,
          );
        }}
      />

      <PartialFulfillDialog
        open={fulfillOpen}
        onOpenChange={setFulfillOpen}
        orderNumber={order.orderNumber}
        lines={rawOrder.lines}
        submitting={busyAction === 'fulfill'}
        onSubmit={async (payload) => {
          await runAction(
            'fulfill',
            async () => {
              await fulfillErpOrder(session, order.id, payload, organization?.id);
              setFulfillOpen(false);
            },
            `Fulfilled selected lines on ${order.orderNumber}`,
          );
        }}
      />

      <CreateOrderInvoiceDialog
        open={createInvoiceOpen}
        onOpenChange={setCreateInvoiceOpen}
        orderNumber={order.orderNumber}
        currency={currency}
        defaultTaxCents={rawOrder.taxCents}
        submitting={busyAction === 'create-invoice'}
        onSubmit={async (payload) => {
          await runAction(
            'create-invoice',
            async () => {
              await createOrderErpInvoice(session, order.id, payload, organization?.id);
              setCreateInvoiceOpen(false);
            },
            `${payload.status === 'ISSUED' ? 'Issued' : 'Created draft'} invoice for ${order.orderNumber}`,
          );
        }}
      />

      <ReasonConfirmDialog
        open={cancelOrderOpen}
        onOpenChange={setCancelOrderOpen}
        title={`Cancel Order ${order.orderNumber}`}
        description="Cancels this order and releases any reserved inventory allocations."
        confirmLabel="Cancel Order"
        placeholder="Reason for cancellation..."
        required
        destructive
        submitting={busyAction === 'cancel-order'}
        onSubmit={async (reason) => {
          await runAction(
            'cancel-order',
            async () => {
              await cancelErpOrder(session, order.id, reason, organization?.id);
              setCancelOrderOpen(false);
            },
            `Cancelled order ${order.orderNumber}`,
          );
        }}
      />

      <CashPaymentDialog
        open={posCashCheckoutOpen}
        onOpenChange={setPosCashCheckoutOpen}
        title={`Complete Held POS Order — ${order.orderNumber}`}
        currency={currency}
        defaultAmountCents={rawOrder.totalCents}
        allowPartial={false}
        submitting={busyAction === 'pos-checkout'}
        onSubmit={async (payload) => {
          await runAction(
            'pos-checkout',
            async () => {
              await checkoutHeldPosOrder(
                session,
                {
                  locationId: rawOrder.locationId,
                  customerId: rawOrder.customerId,
                  currency,
                  taxCents: rawOrder.taxCents,
                  paymentMethod: 'CASH',
                  manualPayment: true,
                  paymentChannel: 'CASH',
                  cashTenderedCents: payload.cashTenderedCents ?? payload.amountCents,
                  reference: payload.reference,
                  notes: payload.notes ?? rawOrder.notes,
                  heldOrderId: rawOrder.id,
                  lines: rawOrder.lines.map((l) => ({
                    itemId: l.itemId,
                    quantity: l.quantity,
                    overrideUnitPriceCents: l.unitPriceCents,
                    description: l.description,
                  })),
                },
                organization?.id,
              );
              setPosCashCheckoutOpen(false);
            },
            `Completed POS checkout for ${order.orderNumber}`,
          );
        }}
      />

      <MpesaStkDialog
        open={orderMpesaOpen}
        onOpenChange={setOrderMpesaOpen}
        title={`M-Pesa Payment — ${order.orderNumber}`}
        currency={currency}
        defaultAmountCents={balanceDueCents}
        defaultPhone={rawOrder.customer?.phone ?? ''}
        defaultAccountReference={order.orderNumber}
        submitting={busyAction === 'order-mpesa'}
        onSubmit={async (payload) => {
          setBusyAction('order-mpesa');
          try {
            const res = await initiateOrderMpesa(session, order.id, payload, organization?.id);
            toast.success(`M-Pesa STK Push sent for ${order.orderNumber}`);
            await loadOrder();
            return {
              customerMessage: res.stkResponse.customerMessage,
              checkoutRequestId: res.stkResponse.checkoutRequestId,
              simulated: res.stkResponse.simulated,
            };
          } catch (err) {
            toast.error(getApiErrorMessage(err));
            return null;
          } finally {
            setBusyAction(null);
          }
        }}
      />

      <CashPaymentDialog
        open={invCashOpen}
        onOpenChange={setInvCashOpen}
        title={`Record Cash Payment — ${activeInvoice?.invoiceNumber ?? ''}`}
        currency={activeInvoice?.currency || currency}
        defaultAmountCents={
          activeInvoice ? Math.max(0, activeInvoice.totalCents - activeInvoice.paidAmountCents) : 0
        }
        submitting={busyAction === 'inv-cash'}
        onSubmit={async (payload) => {
          if (!activeInvoice) return;
          await runAction(
            'inv-cash',
            async () => {
              await recordInvoiceCashPaymentFull(
                session,
                activeInvoice.id,
                payload,
                organization?.id,
              );
              setInvCashOpen(false);
            },
            `Recorded cash payment on ${activeInvoice.invoiceNumber}`,
          );
        }}
      />

      <MpesaStkDialog
        open={invMpesaOpen}
        onOpenChange={setInvMpesaOpen}
        title={`M-Pesa Payment — ${activeInvoice?.invoiceNumber ?? ''}`}
        currency={activeInvoice?.currency || currency}
        defaultAmountCents={
          activeInvoice ? Math.max(0, activeInvoice.totalCents - activeInvoice.paidAmountCents) : 0
        }
        defaultPhone={rawOrder.customer?.phone ?? ''}
        defaultAccountReference={activeInvoice?.invoiceNumber ?? order.orderNumber}
        submitting={busyAction === 'inv-mpesa'}
        onSubmit={async (payload) => {
          if (!activeInvoice) return null;
          setBusyAction('inv-mpesa');
          try {
            const res = await initiateInvoiceMpesa(
              session,
              activeInvoice.id,
              payload,
              organization?.id,
            );
            toast.success(`M-Pesa STK Push sent for ${activeInvoice.invoiceNumber}`);
            await loadOrder();
            return {
              customerMessage: res.stkResponse.customerMessage,
              checkoutRequestId: res.stkResponse.checkoutRequestId,
              simulated: res.stkResponse.simulated,
            };
          } catch (err) {
            toast.error(getApiErrorMessage(err));
            return null;
          } finally {
            setBusyAction(null);
          }
        }}
      />

      <ReasonConfirmDialog
        open={invVoidOpen}
        onOpenChange={setInvVoidOpen}
        title={`Void Invoice ${activeInvoice?.invoiceNumber ?? ''}`}
        description="Voids this invoice permanently so it can no longer collect payments."
        confirmLabel="Void Invoice"
        placeholder="Reason for voiding invoice..."
        required
        destructive
        submitting={busyAction === 'inv-void'}
        onSubmit={async (reason) => {
          if (!activeInvoice) return;
          await runAction(
            'inv-void',
            async () => {
              await voidErpInvoice(session, activeInvoice.id, reason, organization?.id);
              setInvVoidOpen(false);
            },
            `Voided invoice ${activeInvoice.invoiceNumber}`,
          );
        }}
      />

      <RefundReceiptDialog
        open={refundOpen}
        onOpenChange={setRefundOpen}
        receiptNumber={activeReceipt?.receiptNumber ?? ''}
        amountLabel={
          activeReceipt
            ? formatCurrency(activeReceipt.totalCents / 100, activeReceipt.currency)
            : ''
        }
        submitting={busyAction === 'refund-receipt'}
        onSubmit={async (payload) => {
          if (!activeReceipt) return;
          await runAction(
            'refund-receipt',
            async () => {
              await refundErpReceipt(session, activeReceipt.id, payload, organization?.id);
              setRefundOpen(false);
            },
            `Refunded receipt ${activeReceipt.receiptNumber}`,
          );
        }}
      />

      <HtmlDocumentPreviewDialog
        open={previewState.open}
        onOpenChange={(open) => setPreviewState((prev) => ({ ...prev, open }))}
        title={previewState.title}
        subtitle={previewState.subtitle}
        html={previewState.html}
        loading={previewState.loading}
        error={previewState.error}
        downloadingPdf={previewState.downloadingPdf}
        template={previewState.template}
        defaultTemplate={
          previewState.kind === 'invoice' ? orgDefaults.invoice : orgDefaults.receipt
        }
        onTemplateChange={(nextTemplate) =>
          void openHtmlPreview(
            previewState.kind,
            previewState.id,
            previewState.title,
            previewState.subtitle,
            previewState.fallbackFilename,
            nextTemplate,
          )
        }
        onRetry={() =>
          void openHtmlPreview(
            previewState.kind,
            previewState.id,
            previewState.title,
            previewState.subtitle,
            previewState.fallbackFilename,
            previewState.template,
          )
        }
        onDownloadPdf={() =>
          void downloadPdf(
            previewState.kind,
            previewState.id,
            previewState.fallbackFilename,
            previewState.template,
          )
        }
      />
    </div>
  );
}
