import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, CheckCircle2, Plus, Save, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { calculateOrderTotals, formatCurrency, getItemStock } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { OrderChannel, OrderLineItem } from '@/types/erp';

export const Route = createFileRoute('/orders/new')({
  component: CreateOrderPage,
});

interface AccountPreset {
  id: string;
  label: string;
  name: string;
  email: string;
  address: string;
  poPrefix: string;
}

const ACCOUNT_PRESETS: AccountPreset[] = [
  {
    id: 'ACCT-108',
    label: 'Mercer Collective LLC (ACCT-108)',
    name: 'Mercer Collective LLC',
    email: 'purchasing@mercercollective.com',
    address: '142 Mercer St, Suite 4B, New York, NY 10012',
    poPrefix: 'CPO-2026-884',
  },
  {
    id: 'ACCT-114',
    label: 'Harbor Mercantile Group (ACCT-114)',
    name: 'Harbor Mercantile Group',
    email: 'orders@harbormercantile.co',
    address: '88 Pier Ave, Dock 3, Boston, MA 02110',
    poPrefix: 'CPO-2026-891',
  },
  {
    id: 'ACCT-129',
    label: 'Northstar Apparel Co. (ACCT-129)',
    name: 'Northstar Apparel Co.',
    email: 'buying@northstarapparel.com',
    address: '410 N Michigan Ave, Chicago, IL 60611',
    poPrefix: 'CPO-2026-905',
  },
  {
    id: 'ACCT-142',
    label: 'Beacon Homewares (ACCT-142)',
    name: 'Beacon Homewares',
    email: 'supply@beaconhomewares.com',
    address: '550 Jackson St, San Francisco, CA 94133',
    poPrefix: 'CPO-2026-912',
  },
];

function CreateOrderPage() {
  const { state, dispatch } = useWorkspace();
  const navigate = useNavigate();

  const nextOrderId = React.useMemo(() => {
    const maxNum = state.orders.reduce((max, o) => {
      const n = Number.parseInt(o.id.replace('ORD-', ''), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 9042);
    return `ORD-${maxNum + 1}`;
  }, [state.orders]);

  const [accountPresetId, setAccountPresetId] = React.useState<string>('ACCT-108');
  const [customerName, setCustomerName] = React.useState(ACCOUNT_PRESETS[0].name);
  const [customerEmail, setCustomerEmail] = React.useState(ACCOUNT_PRESETS[0].email);
  const [channel, setChannel] = React.useState<OrderChannel>('Wholesale B2B');
  const [customerPoRef, setCustomerPoRef] = React.useState('CPO-2026-884');
  const [dueDate, setDueDate] = React.useState('2026-12-15');

  const [branchId, setBranchId] = React.useState(
    state.activeBranchId === 'ALL' ? (state.branches[0]?.id ?? 'BR-EWR-01') : state.activeBranchId,
  );
  const [fulfillmentMethod, setFulfillmentMethod] = React.useState('Freight Palletized');
  const [carrier, setCarrier] = React.useState('FedEx Freight Priority');
  const [destinationAddress, setDestinationAddress] = React.useState(ACCOUNT_PRESETS[0].address);
  const [deliveryNotes, setDeliveryNotes] = React.useState(
    'Liftgate required; receiving hours 08:00–16:00',
  );

  const [shippingFee, setShippingFee] = React.useState('185');
  const [paymentTerms, setPaymentTerms] = React.useState('Net 30 (Credit Approved)');
  const [reserveInventory, setReserveInventory] = React.useState(true);
  const [applyVolumeDiscount, setApplyVolumeDiscount] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [lines, setLines] = React.useState<OrderLineItem[]>(() => {
    const physical = state.items.filter((i) => i.type !== 'service').slice(0, 3);
    return physical.map((item, idx) => ({
      itemId: item.id,
      sku: item.sku,
      name: item.name,
      quantity: idx === 0 ? 30 : idx === 1 ? 20 : 25,
      unitPrice: item.unitPrice,
    }));
  });

  const handleAccountSelect = (presetId: string) => {
    setAccountPresetId(presetId);
    if (presetId === 'CUSTOM') {
      setCustomerName('');
      setCustomerEmail('');
      setDestinationAddress('');
      return;
    }
    const preset = ACCOUNT_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      setCustomerName(preset.name);
      setCustomerEmail(preset.email);
      setDestinationAddress(preset.address);
      setCustomerPoRef(preset.poPrefix);
    }
  };

  const handleMethodChange = (method: string) => {
    setFulfillmentMethod(method);
    if (method === 'Branch Pickup') {
      setShippingFee('0');
    } else if (method === 'Freight Palletized') {
      setShippingFee('185');
    } else if (method === 'Standard Ground') {
      setShippingFee('65');
    } else if (method === 'Express Air') {
      setShippingFee('120');
    }
  };

  const subtotalRaw = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  const totalUnits = lines.reduce((sum, l) => sum + l.quantity, 0);
  const volumeDiscount =
    channel === 'Wholesale B2B' && applyVolumeDiscount
      ? Number((subtotalRaw * 0.05).toFixed(2))
      : 0;
  const parsedShipping = Math.max(0, Number.parseFloat(shippingFee) || 0);
  const taxRate = state.settings.taxRatePct / 100;
  const totals = calculateOrderTotals(lines, parsedShipping, taxRate, volumeDiscount);

  const addLine = () => {
    const unused = state.items.find((item) => !lines.some((l) => l.itemId === item.id));
    const item = unused ?? state.items[lines.length % state.items.length];
    if (!item) return;
    setLines((prev) => [
      ...prev,
      { itemId: item.id, sku: item.sku, name: item.name, quantity: 10, unitPrice: item.unitPrice },
    ]);
  };

  const createOrder = (asDraft: boolean) => {
    if (!customerName.trim()) {
      setErrorMsg('Please provide a customer or account name.');
      return;
    }
    if (lines.length === 0) {
      setErrorMsg('Add at least one SKU line item to create this order.');
      return;
    }
    setErrorMsg(null);
    const shouldReserve = !asDraft && reserveInventory;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const createdAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const packedMap: Record<string, number> = {};
    for (const line of lines) {
      packedMap[line.itemId] = 0;
    }

    dispatch({
      type: 'CREATE_ORDER',
      order: {
        id: nextOrderId,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim() || 'orders@client.co',
        channel,
        branchId,
        status: 'Pending',
        createdAt,
        dueDate: dueDate || '2026-12-15',
        carrier,
        trackingCode: 'Pending Assignment',
        items: lines,
        shippingFee: parsedShipping,
        taxRate,
        customerPoRef: customerPoRef.trim() || undefined,
        fulfillmentMethod,
        dispatchDock: `${branchId} — Bay 4`,
        destinationAddress: destinationAddress.trim() || undefined,
        deliveryNotes: deliveryNotes.trim() || undefined,
        liftgateRequired: deliveryNotes.toLowerCase().includes('liftgate'),
        paymentTerms,
        discountAmount: volumeDiscount,
        reserveInventory: shouldReserve,
        packedQtyByItemId: packedMap,
        timeline: [
          {
            id: `TL-${Date.now()}`,
            label: asDraft
              ? 'Draft order saved (pending stock allocation)'
              : shouldReserve
                ? 'Order submitted & inventory reserved'
                : 'Order submitted (manual stock allocation)',
            actor: `${customerPoRef.trim() || 'Direct'} • ${paymentTerms.split(' ')[0]}`,
            timestamp: createdAt,
            status: 'current',
          },
        ],
      },
    });
    toast.success(`${asDraft ? 'Saved draft' : 'Created'} order ${nextOrderId}`, {
      description: `${customerName.trim()} · ${lines.length} SKU${lines.length > 1 ? 's' : ''} (${totalUnits} units)`,
    });
    void navigate({ to: '/orders/$orderId', params: { orderId: nextOrderId } });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createOrder(false);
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
            <span className="font-mono text-primary font-semibold">{nextOrderId}</span>
            <span className="text-muted-foreground">/</span>
            <h1 className="font-headline text-lg font-bold tracking-tight">Create Order</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => createOrder(true)}
          >
            <Save className="size-3.5" />
            <span>Save Draft</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => createOrder(false)}
          >
            <CheckCircle2 className="size-3.5" />
            <span>Submit Order</span>
          </Button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3.5 py-2 text-xs font-medium text-status-error-fg">
          {errorMsg}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Left 2 Columns: Customer, Line Items, Shipping */}
        <div className="lg:col-span-2 flex flex-col gap-5">
          {/* Customer & Channel */}
          <section className="bg-card border border-border rounded-[6px] p-5 flex flex-col gap-4">
            <h2 className="text-sm font-semibold">Customer & Channel</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs">Customer / Account *</Label>
                <Select value={accountPresetId} onValueChange={(v) => v && handleAccountSelect(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACCOUNT_PRESETS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {preset.label}
                      </SelectItem>
                    ))}
                    <SelectItem value="CUSTOM">Custom / New Customer Account...</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Sales Channel</Label>
                <Select value={channel} onValueChange={(v) => v && setChannel(v as OrderChannel)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Wholesale B2B">Wholesale B2B</SelectItem>
                    <SelectItem value="Online">Online</SelectItem>
                    <SelectItem value="Retail POS">Retail POS</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {accountPresetId === 'CUSTOM' ? (
                <div className="space-y-1.5">
                  <Label className="text-xs">Account Name *</Label>
                  <Input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Crosby Street Goods"
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label className="text-xs">Contact Email</Label>
                <Input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="buying@account.co"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Customer PO Reference</Label>
                <Input
                  value={customerPoRef}
                  onChange={(e) => setCustomerPoRef(e.target.value)}
                  placeholder="CPO-2026-884"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>

              <div
                className={cn('space-y-1.5', accountPresetId === 'CUSTOM' ? '' : 'sm:col-span-2')}
              >
                <Label className="text-xs">Requested Delivery Date</Label>
                <DatePicker
                  value={dueDate}
                  onChange={setDueDate}
                  placeholder="Pick requested delivery date"
                  className="h-9"
                />
              </div>
            </div>
          </section>

          {/* Order Line Items */}
          <section className="bg-card border border-border rounded-[6px] overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Order Line Items</h2>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Live branch availability checked against {branchId}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="rounded-[4px] gap-1"
                onClick={addLine}
              >
                <Plus className="size-3" />
                <span>Add SKU</span>
              </Button>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">SKU / Product</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Available</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Qty</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Unit Price</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Line Total</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((line, idx) => {
                  const catalogItem = state.items.find((i) => i.id === line.itemId);
                  const available = catalogItem ? getItemStock(catalogItem, branchId) : 0;
                  const isService = catalogItem?.type === 'service';
                  const overAllocated = !isService && line.quantity > available;

                  return (
                    <TableRow key={`${line.itemId}-${idx}`}>
                      <TableCell className="min-w-[220px]">
                        <Select
                          value={line.itemId}
                          onValueChange={(val) => {
                            const picked = state.items.find((i) => i.id === val);
                            if (!picked) return;
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === idx
                                  ? {
                                      ...l,
                                      itemId: picked.id,
                                      sku: picked.sku,
                                      name: picked.name,
                                      unitPrice: picked.unitPrice,
                                    }
                                  : l,
                              ),
                            );
                          }}
                        >
                          <SelectTrigger className="h-8 rounded-[4px] text-xs w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {state.items.map((item) => (
                              <SelectItem key={item.id} value={item.id}>
                                {item.sku} · {item.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right font-mono text-xs tabular-nums whitespace-nowrap',
                          overAllocated
                            ? 'text-status-error-fg font-semibold'
                            : available > 0
                              ? 'text-status-success-fg'
                              : 'text-status-warning-fg',
                        )}
                      >
                        {isService ? 'Service' : available.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <Input
                          type="number"
                          min={1}
                          value={line.quantity}
                          aria-label={`Quantity for ${line.sku}`}
                          onChange={(e) => {
                            const qty = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                            setLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, quantity: qty } : l)),
                            );
                          }}
                          className="h-8 w-20 ml-auto rounded-[4px] font-mono text-xs text-right tabular-nums"
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {formatCurrency(line.unitPrice, state.settings.currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(line.quantity * line.unitPrice, state.settings.currency)}
                      </TableCell>
                      <TableCell className="text-right">
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-muted-foreground hover:text-status-error-fg transition-colors cursor-pointer"
                          aria-label={`Remove ${line.sku}`}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {lines.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-center text-xs text-muted-foreground py-6"
                    >
                      No line items added yet. Click &ldquo;Add SKU&rdquo; to attach products.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </section>

          {/* Shipping & Fulfillment Options */}
          <section className="bg-card border border-border rounded-[6px] p-5 flex flex-col gap-4">
            <h2 className="text-sm font-semibold">Shipping & Fulfillment Options</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs">Fulfilling Branch</Label>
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
                <Label className="text-xs">Fulfillment Method</Label>
                <Select value={fulfillmentMethod} onValueChange={(v) => v && handleMethodChange(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Freight Palletized">Freight Palletized</SelectItem>
                    <SelectItem value="Standard Ground">Standard Ground</SelectItem>
                    <SelectItem value="Express Air">Express Air</SelectItem>
                    <SelectItem value="Branch Pickup">Branch Pickup</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Carrier</Label>
                <Select value={carrier} onValueChange={(v) => v && setCarrier(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FedEx Freight Priority">FedEx Freight Priority</SelectItem>
                    <SelectItem value="UPS Freight Priority">UPS Freight Priority</SelectItem>
                    <SelectItem value="UPS Ground Commercial">UPS Ground Commercial</SelectItem>
                    <SelectItem value="DHL Express Domestic">DHL Express Domestic</SelectItem>
                    <SelectItem value="Scace Internal Fleet">Scace Internal Fleet</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs">Destination Address</Label>
                <Input
                  value={destinationAddress}
                  onChange={(e) => setDestinationAddress(e.target.value)}
                  placeholder="142 Mercer St, Suite 4B, New York, NY 10012"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Dock / Delivery Instructions</Label>
                <Input
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Liftgate required; receiving hours 08:00–16:00"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Order Summary & Payment */}
        <aside className="bg-card border border-border rounded-[6px] p-5 flex flex-col gap-4 h-fit">
          <h2 className="text-sm font-semibold">Order Summary</h2>

          <div className="flex flex-col gap-2.5 pb-3 border-b border-border text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Subtotal ({totalUnits} units)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.subtotal, state.settings.currency)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Freight & Handling</span>
              <Input
                type="number"
                min={0}
                value={shippingFee}
                aria-label="Freight and handling fee"
                onChange={(e) => setShippingFee(e.target.value)}
                className="h-7 w-24 rounded-[4px] font-mono text-xs text-right tabular-nums"
              />
            </div>

            {channel === 'Wholesale B2B' ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Checkbox
                    id="order-volume-discount"
                    checked={applyVolumeDiscount}
                    onCheckedChange={(checked) => setApplyVolumeDiscount(Boolean(checked))}
                  />
                  <Label
                    htmlFor="order-volume-discount"
                    className="text-xs font-normal text-muted-foreground cursor-pointer"
                  >
                    B2B Volume Tier (5%)
                  </Label>
                </div>
                <span className="font-mono tabular-nums text-status-success-fg">
                  -{formatCurrency(volumeDiscount, state.settings.currency)}
                </span>
              </div>
            ) : null}

            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Tax ({state.settings.taxRatePct}%)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.tax, state.settings.currency)}
              </span>
            </div>
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold">Estimated Total</span>
            <span className="font-headline text-2xl font-bold tabular-nums">
              {formatCurrency(totals.total, state.settings.currency)}
            </span>
          </div>

          <div className="space-y-1.5 pt-3 border-t border-border">
            <Label className="text-xs">Payment Terms</Label>
            <Select value={paymentTerms} onValueChange={(v) => v && setPaymentTerms(v)}>
              <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Net 30 (Credit Approved)">Net 30 (Credit Approved)</SelectItem>
                <SelectItem value="Net 15">Net 15</SelectItem>
                <SelectItem value="Due on Receipt">Due on Receipt</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Checkbox
              id="order-reserve-inventory"
              checked={reserveInventory}
              onCheckedChange={(checked) => setReserveInventory(Boolean(checked))}
            />
            <Label
              htmlFor="order-reserve-inventory"
              className="text-xs font-normal text-muted-foreground cursor-pointer"
            >
              Reserve inventory immediately upon submit
            </Label>
          </div>

          <Button type="submit" className="w-full rounded-[4px] gap-1.5 mt-1">
            <CheckCircle2 className="size-4" />
            <span>Submit Order</span>
          </Button>
        </aside>
      </form>
    </div>
  );
}
