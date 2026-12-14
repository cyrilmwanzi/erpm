import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Mail,
  MapPin,
  Package,
  QrCode,
  Send,
  Truck,
  Warehouse,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/erp/StatusBadge';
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
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { calculateOrderTotals, formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { Order, OrderCarton, OrderStatus } from '@/types/erp';

export const Route = createFileRoute('/orders/$orderId')({
  component: OrderDetailPage,
});

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  Pending: 'Processing',
  Processing: 'Shipped',
  Shipped: 'Fulfilled',
};

const ADVANCE_LABEL: Partial<Record<OrderStatus, string>> = {
  Pending: 'Start Processing',
  Processing: 'Dispatch Shipment',
  Shipped: 'Mark Fulfilled',
};

const DEFAULT_BINS = ['A-04-02', 'B-11-01', 'C-02-04', 'A-09-03', 'D-01-06'];

function buildDefaultCartons(order: Order): OrderCarton[] {
  if (order.cartons && order.cartons.length > 0) {
    return order.cartons;
  }
  const numSuffix = order.id.replace('ORD-', '');
  const labelDone =
    order.status === 'Shipped' ||
    order.status === 'Fulfilled' ||
    (order.trackingCode !== 'Pending Assignment' && order.trackingCode !== 'Awaiting Label');
  return order.items.map((line, index) => {
    const idx = String(index + 1).padStart(2, '0');
    const dims = index % 2 === 0 ? '60 × 40 × 35 cm' : '65 × 45 × 40 cm';
    const estWeight = Number(Math.max(4.5, line.quantity * 0.65).toFixed(1));
    return {
      id: `CTN-${numSuffix}-${idx}`,
      contents: `${line.sku} (${line.quantity} units)`,
      dimensions: dims,
      weightKg: estWeight,
      labelPrinted: labelDone || index === 0,
    };
  });
}

function getDefaultPackedQty(order: Order, itemId: string, orderedQty: number): number {
  if (order.packedQtyByItemId && typeof order.packedQtyByItemId[itemId] === 'number') {
    return order.packedQtyByItemId[itemId];
  }
  if (order.status === 'Shipped' || order.status === 'Fulfilled') {
    return orderedQty;
  }
  if (order.status === 'Processing') {
    return orderedQty;
  }
  return 0;
}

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

function formatShortMonthDay(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function OrderDetailPage() {
  const { orderId } = Route.useParams();
  const { state, dispatch } = useWorkspace();
  const order = state.orders.find((o) => o.id === orderId);

  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [fulfillmentMethod, setFulfillmentMethod] = React.useState('Freight Palletized');
  const [carrierService, setCarrierService] = React.useState('FedEx Freight Priority');
  const [dispatchDock, setDispatchDock] = React.useState('');
  const [signatureInsurance, setSignatureInsurance] = React.useState(
    'Adult Signature + Full Value',
  );
  const [dueDateDraft, setDueDateDraft] = React.useState('');
  const [destinationAddress, setDestinationAddress] = React.useState('');
  const [receivingContact, setReceivingContact] = React.useState('');
  const [liftgateRequired, setLiftgateRequired] = React.useState(true);
  const [timelineNoteText, setTimelineNoteText] = React.useState('');

  React.useEffect(() => {
    if (!order) return;
    setFulfillmentMethod(
      order.fulfillmentMethod ??
        (order.channel === 'Retail POS' ? 'In-Store Handover' : 'Freight Palletized'),
    );
    setCarrierService(order.carrier);
    setDispatchDock(order.dispatchDock ?? `${order.branchId} — Bay 4`);
    setSignatureInsurance(order.signatureInsurance ?? 'Adult Signature + Full Value');
    setDueDateDraft(order.dueDate);
    setDestinationAddress(order.destinationAddress ?? `${order.customerName} — Receiving Dock B`);
    setReceivingContact(order.receivingContact ?? `${order.customerEmail} • 08:00–16:00 Local`);
    setLiftgateRequired(order.liftgateRequired ?? order.channel === 'Wholesale B2B');
  }, [order]);

  if (!order) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Order {orderId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/orders" />}>
          Back to Orders
        </Button>
      </div>
    );
  }

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 3400);
  };

  const branch = state.branches.find((b) => b.id === order.branchId);
  const discount = order.discountAmount ?? 0;
  const totals = calculateOrderTotals(order.items, order.shippingFee, order.taxRate, discount);
  const nextStatus = NEXT_STATUS[order.status];
  const advanceText = ADVANCE_LABEL[order.status] ?? (nextStatus ? `Advance to ${nextStatus}` : '');

  const totalUnits = order.items.reduce((sum, line) => sum + line.quantity, 0);
  const packedUnits = order.items.reduce(
    (sum, line) => sum + getDefaultPackedQty(order, line.itemId, line.quantity),
    0,
  );
  const packPct = totalUnits > 0 ? Math.min(100, Math.round((packedUnits / totalUnits) * 100)) : 0;

  const cartons = buildDefaultCartons(order);
  const totalWeightKg = cartons.reduce((sum, c) => sum + c.weightKg, 0);
  const invoiceNumber = `INV-2026-${order.id.replace('ORD-', '')}`;

  const handlePackingSlip = () => {
    const lines = [
      `SCACE PACKING SLIP — ${order.id}`,
      `Customer: ${order.customerName} (${order.customerEmail})`,
      `Channel: ${order.channel}`,
      `Fulfilling Hub: ${order.branchId} (${branch?.name ?? order.branchId})`,
      `Carrier / Tracking: ${order.carrier} | ${order.trackingCode}`,
      `Destination: ${destinationAddress}`,
      `--------------------------------------------------`,
      ...order.items.map(
        (l, idx) =>
          `${l.sku} | ${l.name} | Bin ${order.pickBinByItemId?.[l.itemId] ?? DEFAULT_BINS[idx % DEFAULT_BINS.length]} | Qty ${l.quantity}`,
      ),
      `--------------------------------------------------`,
      `Total Units: ${totalUnits} | Cartons: ${cartons.length} | Gross Weight: ${totalWeightKg.toFixed(1)} kg`,
    ].join('\n');
    downloadTextDocument(`packing-slip-${order.id}.txt`, lines);
    showNotice(`Generated packing slip for ${order.id}.`);
  };

  const handleDownloadInvoice = () => {
    const lines = [
      `SCACE COMMERCIAL INVOICE — ${invoiceNumber}`,
      `Order ID: ${order.id}`,
      `Bill To: ${order.customerName} (${order.customerEmail})`,
      `Terms: ${order.paymentTerms ?? 'Net 30'}`,
      `--------------------------------------------------`,
      ...order.items.map(
        (l) =>
          `${l.sku} | ${l.name} | ${l.quantity} x ${formatCurrency(l.unitPrice, state.settings.currency)} = ${formatCurrency(l.quantity * l.unitPrice, state.settings.currency)}`,
      ),
      `--------------------------------------------------`,
      `Subtotal: ${formatCurrency(totals.subtotal, state.settings.currency)}`,
      ...(discount > 0
        ? [`Volume Discount: -${formatCurrency(discount, state.settings.currency)}`]
        : []),
      `Freight & Handling: ${formatCurrency(order.shippingFee, state.settings.currency)}`,
      `Tax (${(order.taxRate * 100).toFixed(2)}%): ${formatCurrency(totals.tax, state.settings.currency)}`,
      `Invoice Total: ${formatCurrency(totals.total, state.settings.currency)}`,
    ].join('\n');
    downloadTextDocument(`${invoiceNumber}.txt`, lines);
    showNotice(`Downloaded invoice summary ${invoiceNumber}.`);
  };

  const handlePackLine = (itemId: string, orderedQty: number) => {
    const nextMap: Record<string, number> = {};
    for (const line of order.items) {
      nextMap[line.itemId] = getDefaultPackedQty(order, line.itemId, line.quantity);
    }
    const current = nextMap[itemId] ?? 0;
    nextMap[itemId] = current >= orderedQty ? 0 : orderedQty;
    dispatch({
      type: 'UPDATE_ORDER',
      orderId: order.id,
      patch: { packedQtyByItemId: nextMap },
      auditSummary: `Updated packed count for ${itemId} on ${order.id}.`,
    });
  };

  const handlePackAll = () => {
    const nextMap: Record<string, number> = {};
    for (const line of order.items) {
      nextMap[line.itemId] = line.quantity;
    }
    dispatch({
      type: 'UPDATE_ORDER',
      orderId: order.id,
      patch: {
        packedQtyByItemId: nextMap,
        status: order.status === 'Pending' ? 'Processing' : order.status,
      },
      auditSummary: `Packed all ${totalUnits} units for ${order.id}.`,
      timelineNote: {
        label: `QA & Packing completed (${cartons.length} cartons, ${totalUnits} units)`,
        actor: `Marcus Vance • ${order.branchId}`,
      },
    });
    showNotice(`Marked all ${totalUnits} units as packed for ${order.id}.`);
  };

  const handleSaveShipping = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({
      type: 'UPDATE_ORDER',
      orderId: order.id,
      patch: {
        fulfillmentMethod,
        carrier: carrierService,
        dispatchDock,
        signatureInsurance,
        dueDate: dueDateDraft || order.dueDate,
        destinationAddress: destinationAddress.trim() || order.destinationAddress,
        receivingContact: receivingContact.trim() || order.receivingContact,
        liftgateRequired,
      },
      auditSummary: `Updated carrier and delivery configuration for ${order.id}.`,
    });
    showNotice(`Saved shipping & fulfillment settings for ${order.id}.`);
  };

  const handleGenerateLabel = () => {
    const hasTracking =
      order.trackingCode &&
      order.trackingCode !== 'Pending Assignment' &&
      order.trackingCode !== 'Awaiting Label';
    const nextTracking = hasTracking
      ? order.trackingCode
      : `FX-${Math.floor(1000 + Math.random() * 8999)}-${order.id.replace('ORD-', '')}-${order.branchId.split('-')[1] ?? 'OPS'}`;
    const updatedCartons = cartons.map((c) => ({ ...c, labelPrinted: true }));
    dispatch({
      type: 'UPDATE_ORDER',
      orderId: order.id,
      patch: {
        trackingCode: nextTracking,
        carrier: carrierService,
        cartons: updatedCartons,
      },
      auditSummary: `Generated shipping labels (${nextTracking}) for ${order.id}.`,
      timelineNote: {
        label: `Shipping labels generated (${nextTracking})`,
        actor: `${carrierService} • ${dispatchDock}`,
      },
    });
    showNotice(`Generated ${updatedCartons.length} shipping labels (${nextTracking}).`);
  };

  const handleSchedulePickup = () => {
    const pickupDate = dueDateDraft || order.dueDate;
    dispatch({
      type: 'SCHEDULE_EVENT',
      event: {
        id: `EVT-${Date.now()}`,
        title: `Carrier Pickup: ${order.id} (${carrierService})`,
        category: 'transfer',
        date: pickupDate,
        timeRange: '14:00 – 15:00',
        branchId: order.branchId,
        ownerName: 'Alex Morgan',
        linkedRoute: `/orders/${order.id}`,
        linkedLabel: order.id,
        notes: `${cartons.length} cartons (${totalWeightKg.toFixed(1)} kg) staged at ${dispatchDock}.`,
      },
    });
    dispatch({
      type: 'UPDATE_ORDER',
      orderId: order.id,
      patch: { carrier: carrierService, dispatchDock },
      auditSummary: `Scheduled ${carrierService} pickup for ${order.id} on ${pickupDate}.`,
      timelineNote: {
        label: `Carrier pickup scheduled for ${pickupDate}`,
        actor: `${carrierService} • ${dispatchDock}`,
      },
    });
    showNotice(`Scheduled ${carrierService} pickup on ${pickupDate} and added to Calendar.`);
  };

  const handleToggleCartonLabel = (cartonId: string) => {
    const updatedCartons = cartons.map((c) =>
      c.id === cartonId ? { ...c, labelPrinted: !c.labelPrinted } : c,
    );
    dispatch({
      type: 'UPDATE_ORDER',
      orderId: order.id,
      patch: { cartons: updatedCartons },
      auditSummary: `Toggled label status for ${cartonId} on ${order.id}.`,
    });
  };

  const handleAddTimelineNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!timelineNoteText.trim()) return;
    dispatch({
      type: 'UPDATE_ORDER',
      orderId: order.id,
      patch: {},
      auditSummary: `Logged fulfillment note on ${order.id}: ${timelineNoteText.trim()}`,
      timelineNote: { label: timelineNoteText.trim(), actor: `Alex Morgan • ${order.branchId}` },
    });
    setTimelineNoteText('');
    showNotice('Recorded fulfillment timeline event.');
  };

  const handleResendInvoice = () => {
    dispatch({
      type: 'UPDATE_ORDER',
      orderId: order.id,
      patch: {},
      auditSummary: `Resent invoice ${invoiceNumber} to ${order.customerEmail}.`,
      timelineNote: {
        label: `Commercial invoice ${invoiceNumber} emailed`,
        actor: `Sent to ${order.customerEmail}`,
      },
    });
    showNotice(`Sent ${invoiceNumber} to ${order.customerEmail}.`);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Contextual Detail Header */}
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
            <span className="font-mono text-primary font-semibold">{order.id}</span>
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
          {order.status === 'Pending' || order.status === 'Processing' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs text-status-error-fg hover:text-status-error-fg"
              onClick={() => {
                dispatch({ type: 'UPDATE_ORDER_STATUS', orderId: order.id, status: 'Cancelled' });
                showNotice(`Cancelled order ${order.id}.`);
              }}
            >
              <XCircle className="size-3.5" />
              <span>Cancel Order</span>
            </Button>
          ) : null}
          {nextStatus ? (
            <Button
              type="button"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() => {
                dispatch({ type: 'UPDATE_ORDER_STATUS', orderId: order.id, status: nextStatus });
                showNotice(`Updated ${order.id} status to ${nextStatus}.`);
              }}
            >
              {nextStatus === 'Shipped' ? (
                <Truck className="size-3.5" />
              ) : (
                <CheckCircle2 className="size-3.5" />
              )}
              <span>{advanceText}</span>
            </Button>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div className="rounded-[4px] border border-status-success/30 bg-status-success-bg px-3.5 py-2 text-xs font-medium text-status-success-fg">
          {feedback}
        </div>
      ) : null}

      {/* Order Identity Summary Card */}
      <section className="bg-card border border-border rounded-[6px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-headline text-xl font-bold tracking-tight">{order.customerName}</h2>
            <span className="px-2 py-0.5 rounded-[4px] bg-secondary text-secondary-foreground border border-primary/20 text-[11px] font-semibold">
              {order.channel}
            </span>
            <StatusBadge label={order.status} />
            {order.customerPoRef ? (
              <span className="font-mono text-[11px] text-muted-foreground">
                PO: {order.customerPoRef}
              </span>
            ) : null}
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
                Fulfilling Hub: {order.branchId} ({branch?.city ?? 'Hub'})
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

      {/* Order KPIs */}
      <section
        aria-label="Order metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Order Total</span>
            <span className="font-mono text-[11px] text-primary">
              {order.paymentTerms ?? 'Net 30'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {formatCurrency(totals.total, state.settings.currency)}
            </p>
            <span className="text-[11px] text-muted-foreground">{order.items.length} SKUs</span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Fulfillment Progress</span>
            <Package className="size-4 text-status-success-fg" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {packedUnits} / {totalUnits}
            </p>
            <StatusBadge
              label={`${packPct}% Packed`}
              tone={packPct === 100 ? 'success' : packPct > 0 ? 'info' : 'warning'}
              showDot={false}
            />
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Cartons & Weight</span>
            <Package className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {cartons.length} {cartons.length === 1 ? 'carton' : 'cartons'}
            </p>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {totalWeightKg.toFixed(1)} kg total
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Target Delivery</span>
            <Truck className="size-4 text-status-info-fg" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {formatShortMonthDay(order.dueDate)}
            </p>
            <span className="text-[11px] text-muted-foreground truncate max-w-[130px]">
              {order.carrier}
            </span>
          </div>
        </article>
      </section>

      {/* Order Management Tabs Container */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs defaultValue="items" className="w-full gap-0">
          <TabsList variant="line" className="px-4 bg-card">
            <TabsTrigger value="items">
              <span>Line Items & Picking</span>
              <TabBadge>{order.items.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="shipping">Shipping & Fulfillment</TabsTrigger>
            <TabsTrigger value="timeline">
              <span>Timeline & Invoice</span>
              <TabBadge>{order.timeline.length}</TabBadge>
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Line Items & Picking */}
          <TabsContent value="items">
            <div className="px-4 py-2.5 border-b border-border bg-surface-subtle/50 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">
                Picked from {order.branchId} storage racks · Click Packed count to toggle SKU
                verification
              </span>
              {packPct < 100 && order.status !== 'Cancelled' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-[4px] gap-1.5"
                  onClick={handlePackAll}
                >
                  <CheckCircle2 className="size-3" />
                  <span>Mark All Packed</span>
                </Button>
              ) : null}
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">SKU</TableHead>
                  <TableHead className="text-[11px] uppercase">Product</TableHead>
                  <TableHead className="text-[11px] uppercase">Pick Bin</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Ordered</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Packed</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Unit Price</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Line Total</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.map((line, index) => {
                  const binCode =
                    order.pickBinByItemId?.[line.itemId] ??
                    DEFAULT_BINS[index % DEFAULT_BINS.length];
                  const packed = getDefaultPackedQty(order, line.itemId, line.quantity);
                  const lineStatus =
                    packed >= line.quantity ? 'Packed' : packed > 0 ? 'Picked' : 'Pending';
                  return (
                    <TableRow key={line.itemId}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/items/$itemId"
                          params={{ itemId: line.itemId }}
                          className="text-primary font-semibold hover:underline"
                        >
                          {line.sku}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs font-medium">{line.name}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {binCode}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {line.quantity}
                      </TableCell>
                      <TableCell className="text-right">
                        <button
                          type="button"
                          onClick={() => handlePackLine(line.itemId, line.quantity)}
                          className="font-mono text-xs tabular-nums px-1.5 py-0.5 rounded-[3px] border border-border bg-surface-subtle hover:border-primary transition-colors cursor-pointer"
                          title="Toggle packed verification"
                        >
                          {packed}
                        </button>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {formatCurrency(line.unitPrice, state.settings.currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(line.quantity * line.unitPrice, state.settings.currency)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={lineStatus} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Tab 2: Shipping & Fulfillment */}
          <TabsContent value="shipping" className="p-5 flex flex-col gap-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
              {/* Carrier & Fulfillment Method */}
              <form
                onSubmit={handleSaveShipping}
                className="bg-surface-subtle/60 border border-border rounded-[6px] p-4 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Carrier & Fulfillment Method</h3>
                    <span className="font-mono text-xs text-primary font-semibold">
                      {order.trackingCode}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Fulfillment Method</Label>
                      <Select
                        value={fulfillmentMethod}
                        onValueChange={(v) => v && setFulfillmentMethod(v)}
                      >
                        <SelectTrigger className="h-8 rounded-[4px] text-xs w-full bg-card">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Freight Palletized">Freight Palletized</SelectItem>
                          <SelectItem value="Standard Ground">Standard Ground</SelectItem>
                          <SelectItem value="Express Air">Express Air</SelectItem>
                          <SelectItem value="Branch Pickup">Branch Pickup</SelectItem>
                          <SelectItem value="In-Store Handover">In-Store Handover</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Carrier Service</Label>
                      <Select
                        value={carrierService}
                        onValueChange={(v) => v && setCarrierService(v)}
                      >
                        <SelectTrigger className="h-8 rounded-[4px] text-xs w-full bg-card">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="FedEx Freight Priority">
                            FedEx Freight Priority
                          </SelectItem>
                          <SelectItem value="UPS Freight Priority">UPS Freight Priority</SelectItem>
                          <SelectItem value="FedEx Ground Commercial">
                            FedEx Ground Commercial
                          </SelectItem>
                          <SelectItem value="UPS Ground Commercial">
                            UPS Ground Commercial
                          </SelectItem>
                          <SelectItem value="DHL Express Domestic">DHL Express Domestic</SelectItem>
                          <SelectItem value="Scace Internal Fleet">Scace Internal Fleet</SelectItem>
                          <SelectItem value="In-Store Handover">In-Store Handover</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Origin Dispatch Dock</Label>
                      <Select value={dispatchDock} onValueChange={(v) => v && setDispatchDock(v)}>
                        <SelectTrigger className="h-8 rounded-[4px] text-xs w-full bg-card">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={`${order.branchId} — Bay 4`}>
                            {order.branchId} — Bay 4
                          </SelectItem>
                          <SelectItem value={`${order.branchId} — Bay 2`}>
                            {order.branchId} — Bay 2
                          </SelectItem>
                          <SelectItem value={`${order.branchId} — Dock A`}>
                            {order.branchId} — Dock A
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Signature & Insurance</Label>
                      <Select
                        value={signatureInsurance}
                        onValueChange={(v) => v && setSignatureInsurance(v)}
                      >
                        <SelectTrigger className="h-8 rounded-[4px] text-xs w-full bg-card">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Adult Signature + Full Value">
                            Adult Signature + Full Value
                          </SelectItem>
                          <SelectItem value="Standard Release">Standard Release</SelectItem>
                          <SelectItem value="Direct Handover">Direct Handover</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs">Target Delivery Date</Label>
                      <DatePicker
                        value={dueDateDraft}
                        onChange={setDueDateDraft}
                        placeholder="Select target delivery date"
                        className="h-8 bg-card"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-[4px] h-8 gap-1.5 text-xs"
                    onClick={handleGenerateLabel}
                  >
                    <QrCode className="size-3.5" />
                    <span>Generate Shipping Label</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-[4px] h-8 gap-1.5 text-xs"
                    onClick={handleSchedulePickup}
                  >
                    <CalendarPlus className="size-3.5" />
                    <span>Schedule Carrier Pickup</span>
                  </Button>
                  <Button
                    type="submit"
                    variant="ghost"
                    size="sm"
                    className="rounded-[4px] h-8 text-xs ml-auto"
                  >
                    Save Changes
                  </Button>
                </div>
              </form>

              {/* Destination & Delivery Window */}
              <div className="bg-surface-subtle/60 border border-border rounded-[6px] p-4 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Destination & Delivery Window</h3>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={liftgateRequired ? 'Liftgate Required' : 'Standard Dock'}
                        tone={liftgateRequired ? 'info' : 'neutral'}
                        showDot={false}
                      />
                      <Switch
                        checked={liftgateRequired}
                        onCheckedChange={(checked) => {
                          setLiftgateRequired(checked);
                          dispatch({
                            type: 'UPDATE_ORDER',
                            orderId: order.id,
                            patch: { liftgateRequired: checked },
                            auditSummary: `Set liftgate requirement to ${checked ? 'required' : 'not required'} on ${order.id}.`,
                          });
                        }}
                        aria-label="Toggle liftgate required"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        Ship To Address
                      </Label>
                      <Input
                        value={destinationAddress}
                        onChange={(e) => setDestinationAddress(e.target.value)}
                        onBlur={() => {
                          if (destinationAddress.trim() !== (order.destinationAddress ?? '')) {
                            dispatch({
                              type: 'UPDATE_ORDER',
                              orderId: order.id,
                              patch: { destinationAddress: destinationAddress.trim() },
                            });
                          }
                        }}
                        className="h-8 rounded-[4px] text-xs bg-card"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        Receiving Contact
                      </Label>
                      <Input
                        value={receivingContact}
                        onChange={(e) => setReceivingContact(e.target.value)}
                        onBlur={() => {
                          if (receivingContact.trim() !== (order.receivingContact ?? '')) {
                            dispatch({
                              type: 'UPDATE_ORDER',
                              orderId: order.id,
                              patch: { receivingContact: receivingContact.trim() },
                            });
                          }
                        }}
                        className="h-8 rounded-[4px] text-xs bg-card"
                      />
                    </div>
                  </div>

                  {order.deliveryNotes ? (
                    <p className="text-xs text-muted-foreground bg-card border border-border rounded-[4px] px-3 py-2">
                      <span className="font-semibold text-foreground">Dock Instructions: </span>
                      {order.deliveryNotes}
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-3 gap-4 pt-3 border-t border-border">
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Cartons</span>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">
                      {cartons.length} {cartons.length === 1 ? 'box' : 'boxes'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Gross Weight</span>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">
                      {totalWeightKg.toFixed(1)} kg
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Pallet Spec</span>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">
                      {order.palletSpec ?? '1x 48×40"'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Packed Cartons & Tracking Parcels Manifest Table */}
            <div className="border border-border rounded-[6px] overflow-hidden">
              <div className="px-4 py-3 bg-surface-subtle border-b border-border flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  Packed Cartons & Tracking Parcels ({cartons.length})
                </h3>
                <span className="text-xs text-muted-foreground font-mono">
                  Staged at {dispatchDock}
                </span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-card">
                    <TableHead className="text-[11px] uppercase">Carton ID</TableHead>
                    <TableHead className="text-[11px] uppercase">Contents</TableHead>
                    <TableHead className="text-[11px] uppercase">Dimensions</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Weight</TableHead>
                    <TableHead className="text-[11px] uppercase">Label Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cartons.map((carton) => (
                    <TableRow key={carton.id}>
                      <TableCell className="font-mono text-xs text-primary font-semibold">
                        {carton.id}
                      </TableCell>
                      <TableCell className="text-xs">{carton.contents}</TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {carton.dimensions}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {carton.weightKg.toFixed(1)} kg
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => handleToggleCartonLabel(carton.id)}
                          className="cursor-pointer"
                          title="Click to toggle label print scan status"
                        >
                          <StatusBadge
                            label={carton.labelPrinted ? 'Label Printed' : 'Awaiting Scan'}
                          />
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* Tab 3: Timeline & Invoice */}
          <TabsContent value="timeline" className="p-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
              {/* Fulfillment & Audit Timeline */}
              <div className="bg-surface-subtle/60 border border-border rounded-[6px] p-4 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Fulfillment & Audit Timeline</h3>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {order.timeline.length} recorded events
                    </span>
                  </div>

                  <ul className="divide-y divide-border">
                    {order.timeline.map((step) => (
                      <li
                        key={step.id}
                        className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={cn(
                              'mt-1.5 size-2 rounded-full shrink-0',
                              step.status === 'done'
                                ? 'bg-status-success'
                                : step.status === 'current'
                                  ? 'bg-primary'
                                  : 'bg-muted-foreground/40',
                            )}
                          />
                          <div>
                            <p className="font-medium text-foreground">{step.label}</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">{step.actor}</p>
                          </div>
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                          {step.timestamp}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <form
                  onSubmit={handleAddTimelineNote}
                  className="flex items-center gap-2 pt-3 border-t border-border"
                >
                  <Input
                    value={timelineNoteText}
                    onChange={(e) => setTimelineNoteText(e.target.value)}
                    placeholder="Record handoff note, BOL #, or dock scan..."
                    className="h-8 rounded-[4px] text-xs bg-card"
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-[4px] text-xs shrink-0"
                  >
                    Log Event
                  </Button>
                </form>
              </div>

              {/* Invoice & Settlement */}
              <div className="bg-surface-subtle/60 border border-border rounded-[6px] p-4 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Invoice & Settlement</h3>
                    <span className="font-mono text-xs text-primary font-semibold">
                      {invoiceNumber}
                    </span>
                  </div>

                  <div className="bg-card border border-border rounded-[4px] p-3.5 flex flex-col gap-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Merchandise Subtotal ({totalUnits} units)
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(totals.subtotal, state.settings.currency)}
                      </span>
                    </div>
                    {discount > 0 ? (
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">B2B Volume Tier Discount</span>
                        <span className="font-mono tabular-nums text-status-success-fg">
                          -{formatCurrency(discount, state.settings.currency)}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Freight & Handling ({order.carrier})
                      </span>
                      <span className="font-mono tabular-nums">
                        {order.shippingFee === 0
                          ? '$0.00 (Prepaid)'
                          : formatCurrency(order.shippingFee, state.settings.currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        {order.taxExemptLabel ?? `Tax (${(order.taxRate * 100).toFixed(2)}%)`}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(totals.tax, state.settings.currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2.5 border-t border-border text-sm font-bold">
                      <span>Invoice Total</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(totals.total, state.settings.currency)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-[11px] text-muted-foreground block">Payment Terms</span>
                      <span className="font-medium mt-0.5 block">
                        {order.paymentTerms ?? 'Net 30'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted-foreground block">
                        Settlement Status
                      </span>
                      <div className="mt-1">
                        <StatusBadge
                          label={
                            order.status === 'Fulfilled'
                              ? 'Settled'
                              : order.status === 'Cancelled'
                                ? 'Voided'
                                : 'Awaiting Due Date'
                          }
                          showDot={false}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-[4px] h-8 gap-1.5 text-xs"
                    onClick={handleDownloadInvoice}
                  >
                    <Download className="size-3.5" />
                    <span>Download Invoice</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-[4px] h-8 gap-1.5 text-xs"
                    onClick={handleResendInvoice}
                  >
                    <Send className="size-3.5" />
                    <span>Resend to Buyer</span>
                  </Button>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </section>
    </div>
  );
}
