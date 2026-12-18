import type {
  CustomersCreateCustomerInput,
  CustomersListCustomersResponse,
  FulfillmentsCreateFulfillmentInput,
  FulfillmentsListFulfillmentsResponse,
  InvoicesListInvoicesResponse,
  OrdersCreateB2bOrderInput,
  OrdersGetOrderResponse,
  OrdersHoldPosOrderInput,
  OrdersListOrdersResponse,
  OrdersPosCheckoutInput,
  ScaceSdk,
} from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { fetchCatalogListData, getApiErrorMessage, mapLocationToBranch } from '@/lib/catalog-api';
import type { Branch, CatalogItem, Order, OrderChannel, OrderStatus } from '@/types/erp';

export { getApiErrorMessage };

export type ApiOrderRecord = OrdersListOrdersResponse['items'][number];
export type ApiOrderDetail = OrdersGetOrderResponse;
export type ApiCustomerRecord = CustomersListCustomersResponse['items'][number];
export type ApiFulfillmentRecord = FulfillmentsListFulfillmentsResponse['items'][number];
export type ApiInvoiceRecord = InvoicesListInvoicesResponse['items'][number];

export interface ErpOrderView extends Order {
  orderNumber: string;
  apiStatus: ApiOrderRecord['status'];
  apiChannel: ApiOrderRecord['channel'];
  planningStatus: ApiOrderRecord['planningStatus'];
  customerId: string | null;
  currency: string;
  subtotalCents: number;
  discountTotalCents: number;
  taxCents: number;
  totalCents: number;
  paidAmountCents: number;
  fulfillmentId: string | null;
  fulfillmentNumber: string | null;
  fulfillmentStatus: string | null;
  invoicesCount: number;
  lineDetails: Array<{
    id: string;
    itemId: string;
    sku: string;
    name: string;
    quantity: number;
    fulfilledQty: number;
    orderedBaseQty: number;
    reservedBaseQty: number;
    fulfilledBaseQty: number;
    unitOfMeasure: string;
    unitPriceCents: number;
    discountCents: number;
    lineTotalCents: number;
  }>;
}

export interface OrdersListData {
  orders: ErpOrderView[];
  branches: Branch[];
  currency: string;
}

export interface OrderCreateReferenceData {
  branches: Branch[];
  items: CatalogItem[];
  customers: ApiCustomerRecord[];
  currency: string;
}

export interface OrderDetailData {
  order: ErpOrderView;
  rawOrder: ApiOrderDetail;
  branches: Branch[];
  fulfillments: ApiFulfillmentRecord[];
  invoices: ApiInvoiceRecord[];
  currency: string;
}

function requireClientForOrganization(
  session: AuthSession | null,
  explicitOrganizationId?: string,
): {
  sdk: ScaceSdk;
  organizationId: string;
} {
  if (!isSessionAuthenticated(session) || !session) {
    throw new Error('Authentication required. Please sign in to Scace ERP.');
  }
  const organizationId = explicitOrganizationId || session.organization?.id || '';
  if (!organizationId) {
    throw new Error('No active Scace organization selected.');
  }
  const effectiveSession =
    explicitOrganizationId && explicitOrganizationId !== session.organization?.id
      ? {
          ...session,
          organization: {
            id: explicitOrganizationId,
            name: session.organization?.name ?? '',
            slug: session.organization?.slug ?? '',
          },
        }
      : session;
  return {
    sdk: createAuthenticatedScaceClient(effectiveSession),
    organizationId,
  };
}

export function mapApiOrderChannel(channel: ApiOrderRecord['channel']): OrderChannel {
  if (channel === 'POS') return 'Retail POS';
  if (channel === 'PORTAL') return 'Online';
  return 'Wholesale B2B';
}

export function mapApiOrderStatus(status: ApiOrderRecord['status']): OrderStatus {
  switch (status) {
    case 'DRAFT':
      return 'Pending';
    case 'CONFIRMED':
    case 'PARTIALLY_FULFILLED':
      return 'Processing';
    case 'FULFILLED':
      return 'Shipped';
    case 'COMPLETED':
      return 'Fulfilled';
    case 'CANCELLED':
      return 'Cancelled';
  }
}

function formatDateYmd(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function mapApiOrderToView(
  order: ApiOrderRecord | ApiOrderDetail,
  fallbackCurrency = 'USD',
): ErpOrderView {
  const subtotalCents = order.subtotalCents ?? 0;
  const discountTotalCents = order.discountTotalCents ?? 0;
  const taxCents = order.taxCents ?? 0;
  const totalCents = order.totalCents ?? 0;
  const taxableCents = Math.max(1, subtotalCents - discountTotalCents);
  const taxRate = subtotalCents > 0 ? Number((taxCents / taxableCents).toFixed(4)) : 0;

  const customerName =
    order.customer?.companyName || order.customer?.name || 'Walk-in / Direct Customer';
  const customerEmail =
    'email' in (order.customer ?? {}) && order.customer && 'email' in order.customer
      ? (order.customer.email ?? '—')
      : order.customer?.code || '—';

  const status = mapApiOrderStatus(order.status);
  const packedQtyByItemId: Record<string, number> = {};
  for (const line of order.lines ?? []) {
    packedQtyByItemId[line.itemId] = line.fulfilledQty;
  }

  const timeline: ErpOrderView['timeline'] = [
    {
      id: `${order.id}-created`,
      label: `Order ${order.orderNumber} created (${order.channel})`,
      actor: order.location?.code || order.locationId,
      timestamp: formatDateTime(order.createdAt),
      status: 'done',
    },
  ];
  if (order.confirmedAt) {
    timeline.unshift({
      id: `${order.id}-confirmed`,
      label: 'Order confirmed & stock reserved',
      actor: customerName,
      timestamp: formatDateTime(order.confirmedAt),
      status: order.fulfilledAt || order.completedAt ? 'done' : 'current',
    });
  }
  if (order.fulfilledAt) {
    timeline.unshift({
      id: `${order.id}-fulfilled`,
      label: 'Inventory fulfilled / dispatched',
      actor: order.location?.name || order.locationId,
      timestamp: formatDateTime(order.fulfilledAt),
      status: order.completedAt ? 'done' : 'current',
    });
  }
  if (order.completedAt) {
    timeline.unshift({
      id: `${order.id}-completed`,
      label: 'Order completed',
      actor: order.location?.name || order.locationId,
      timestamp: formatDateTime(order.completedAt),
      status: 'done',
    });
  }
  if (order.cancelledAt) {
    timeline.unshift({
      id: `${order.id}-cancelled`,
      label: order.cancelReason ? `Cancelled: ${order.cancelReason}` : 'Order cancelled',
      actor: 'Operations',
      timestamp: formatDateTime(order.cancelledAt),
      status: 'done',
    });
  }

  const fulfillmentSummary = 'fulfillment' in order ? order.fulfillment : null;
  const invoicesCount =
    '_count' in order ? order._count.invoices : 'invoices' in order ? order.invoices.length : 0;

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    apiStatus: order.status,
    apiChannel: order.channel,
    planningStatus: order.planningStatus,
    customerId: order.customerId,
    customerName,
    customerEmail,
    channel: mapApiOrderChannel(order.channel),
    branchId: order.locationId,
    status,
    createdAt: formatDateTime(order.createdAt),
    dueDate: formatDateYmd(order.scheduledTargetAt ?? order.slotWindowEnd ?? order.createdAt),
    carrier: order.channel === 'POS' ? 'Counter Handover' : 'Scace Dispatch',
    trackingCode: fulfillmentSummary?.fulfillmentNumber ?? 'Unassigned',
    items: (order.lines ?? []).map((line) => ({
      itemId: line.itemId,
      sku: line.sku,
      name: line.name,
      quantity: line.quantity,
      unitPrice: Number(((line.unitPriceCents ?? 0) / 100).toFixed(2)),
    })),
    lineDetails: (order.lines ?? []).map((line) => ({
      id: line.id,
      itemId: line.itemId,
      sku: line.sku,
      name: line.name,
      quantity: line.quantity,
      fulfilledQty: line.fulfilledQty,
      orderedBaseQty: line.orderedBaseQty,
      reservedBaseQty: line.reservedBaseQty,
      fulfilledBaseQty: line.fulfilledBaseQty,
      unitOfMeasure: line.unitOfMeasure,
      unitPriceCents: line.unitPriceCents,
      discountCents: line.discountCents,
      lineTotalCents: line.lineTotalCents,
    })),
    shippingFee: 0,
    taxRate,
    customerPoRef: order.customerPoNumber ?? undefined,
    deliveryNotes: order.notes ?? undefined,
    discountAmount: Number((discountTotalCents / 100).toFixed(2)),
    currency: order.currency || fallbackCurrency,
    subtotalCents,
    discountTotalCents,
    taxCents,
    totalCents,
    paidAmountCents: order.paidAmountCents ?? 0,
    fulfillmentId: fulfillmentSummary?.id ?? null,
    fulfillmentNumber: fulfillmentSummary?.fulfillmentNumber ?? null,
    fulfillmentStatus: fulfillmentSummary?.status ?? null,
    invoicesCount,
    packedQtyByItemId,
    timeline,
  };
}

export async function fetchOrdersListData(
  session: AuthSession | null,
  organizationId?: string,
  query?: {
    locationId?: string;
    status?: ApiOrderRecord['status'];
    search?: string;
  },
): Promise<OrdersListData> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const [ordersRes, locationsRes, orgRes] = await Promise.all([
    sdk.orders.listOrders({
      limit: 100,
      locationId: query?.locationId && query.locationId !== 'ALL' ? query.locationId : undefined,
      status: query?.status,
      search: query?.search?.trim() ? query.search.trim() : undefined,
    }),
    sdk.locations.listLocations({ limit: 100 }),
    sdk.organizations.getCurrentOrganization().catch(() => null),
  ]);

  const currency =
    orgRes &&
    typeof orgRes.settings === 'object' &&
    orgRes.settings &&
    'defaultCurrency' in orgRes.settings &&
    typeof orgRes.settings.defaultCurrency === 'string'
      ? orgRes.settings.defaultCurrency
      : 'USD';

  return {
    orders: (ordersRes.items ?? []).map((order) => mapApiOrderToView(order, currency)),
    branches: (locationsRes.items ?? []).map((loc) => mapLocationToBranch(loc)),
    currency,
  };
}

export async function fetchOrderCreateReference(
  session: AuthSession | null,
  organizationId?: string,
): Promise<OrderCreateReferenceData> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const [catalogData, customersRes, orgRes] = await Promise.all([
    fetchCatalogListData(session),
    sdk.customers.listCustomers({ status: 'ACTIVE', limit: 100 }),
    sdk.organizations.getCurrentOrganization().catch(() => null),
  ]);

  const currency =
    orgRes &&
    typeof orgRes.settings === 'object' &&
    orgRes.settings &&
    'defaultCurrency' in orgRes.settings &&
    typeof orgRes.settings.defaultCurrency === 'string'
      ? orgRes.settings.defaultCurrency
      : 'USD';

  return {
    branches: catalogData.branches,
    items: catalogData.items,
    customers: customersRes.items ?? [],
    currency,
  };
}

export async function createCustomerAccount(
  session: AuthSession | null,
  input: CustomersCreateCustomerInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.customers.createCustomer(input);
}

export async function createErpOrder(
  session: AuthSession | null,
  input: {
    mode: 'B2B' | 'POS_HOLD' | 'POS_CASH';
    locationId: string;
    customerId?: string | null;
    currency?: string;
    taxCents?: number;
    cashTenderedCents?: number;
    notes?: string | null;
    confirmImmediately?: boolean;
    lines: Array<{
      itemId: string;
      quantity: number;
      overrideUnitPriceCents?: number | null;
      description?: string | null;
    }>;
  },
  organizationId?: string,
): Promise<{ id: string; orderNumber: string }> {
  const { sdk } = requireClientForOrganization(session, organizationId);

  if (input.mode === 'POS_CASH') {
    const posBody: OrdersPosCheckoutInput = {
      locationId: input.locationId,
      customerId: input.customerId ?? null,
      currency: input.currency,
      taxCents: input.taxCents,
      paymentMethod: 'CASH',
      manualPayment: true,
      paymentChannel: 'CASH',
      cashTenderedCents: input.cashTenderedCents,
      notes: input.notes ?? null,
      lines: input.lines,
    };
    const res = await sdk.orders.posCheckout(posBody);
    return { id: res.order.id, orderNumber: res.order.orderNumber };
  }

  if (input.mode === 'POS_HOLD' || !input.customerId) {
    const holdBody: OrdersHoldPosOrderInput = {
      locationId: input.locationId,
      customerId: input.customerId ?? null,
      currency: input.currency,
      taxCents: input.taxCents,
      notes: input.notes ?? null,
      lines: input.lines,
    };
    const held = await sdk.orders.holdPosOrder(holdBody);
    return { id: held.id, orderNumber: held.orderNumber };
  }

  const b2bBody: OrdersCreateB2bOrderInput = {
    locationId: input.locationId,
    customerId: input.customerId,
    currency: input.currency,
    taxCents: input.taxCents,
    notes: input.notes ?? null,
    lines: input.lines,
  };
  const created = await sdk.orders.createB2bOrder(b2bBody);
  if (input.confirmImmediately) {
    const confirmed = await sdk.orders.confirmB2bOrder(created.id, { issueInvoice: false });
    return { id: confirmed.id, orderNumber: confirmed.orderNumber };
  }
  return { id: created.id, orderNumber: created.orderNumber };
}

export async function fetchOrderDetailData(
  session: AuthSession | null,
  orderId: string,
  organizationId?: string,
): Promise<OrderDetailData> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const [rawOrder, locationsRes, fulfillmentsRes, invoicesRes] = await Promise.all([
    sdk.orders.getOrder(orderId),
    sdk.locations.listLocations({ limit: 100 }),
    sdk.fulfillments.listFulfillments({ search: undefined, limit: 50 }).catch(() => ({
      items: [] as ApiFulfillmentRecord[],
    })),
    sdk.invoices.listInvoices({ orderId, limit: 50 }).catch(() => ({
      items: [] as ApiInvoiceRecord[],
    })),
  ]);

  const orderFulfillments = (fulfillmentsRes.items ?? []).filter((f) => f.orderId === rawOrder.id);
  const currency = rawOrder.currency || 'USD';

  return {
    order: mapApiOrderToView(rawOrder, currency),
    rawOrder,
    branches: (locationsRes.items ?? []).map((loc) => mapLocationToBranch(loc)),
    fulfillments: orderFulfillments,
    invoices: invoicesRes.items ?? rawOrder.invoices ?? [],
    currency,
  };
}

export async function confirmErpOrder(
  session: AuthSession | null,
  orderId: string,
  options?: { issueInvoice?: boolean; invoiceNotes?: string | null },
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.orders.confirmB2bOrder(orderId, options);
}

export async function fulfillErpOrder(
  session: AuthSession | null,
  orderId: string,
  input?: {
    lines?: Array<{ orderLineId: string; quantity: number }>;
    notes?: string | null;
  },
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.orders.fulfillB2bOrder(orderId, input);
}

export async function cancelErpOrder(
  session: AuthSession | null,
  orderId: string,
  reason?: string,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.orders.cancelB2bOrder(orderId, { reason: reason || 'Cancelled from Scace ERP' });
}

export async function updateOrderDraftNotes(
  session: AuthSession | null,
  orderId: string,
  notes: string | null,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.orders.updateDraftB2bOrder(orderId, { notes });
}

export async function createOrderInvoiceAndFetchPdf(
  session: AuthSession | null,
  orderId: string,
  existingInvoiceId?: string,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  let invoiceId = existingInvoiceId;
  if (!invoiceId) {
    const created = await sdk.orders.createInvoiceFromOrder(orderId, { status: 'ISSUED' });
    invoiceId = created.id;
  }
  const binary = await sdk.invoices.getInvoicePdf(invoiceId);
  return { invoiceId, binary };
}

export async function recordInvoiceCashPayment(
  session: AuthSession | null,
  invoiceId: string,
  amountCents: number,
  notes?: string,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.invoices.recordCashPayment(invoiceId, {
    amountCents,
    notes: notes ?? 'Recorded via Scace ERP Order Detail',
  });
}

export async function createOrderFulfillment(
  session: AuthSession | null,
  input: FulfillmentsCreateFulfillmentInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.createFulfillment(input);
}

export async function advanceFulfillmentStage(
  session: AuthSession | null,
  fulfillmentId: string,
  action: 'confirm' | 'out_for_delivery' | 'delivered',
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  if (action === 'confirm') {
    return sdk.fulfillments.confirmFulfillment(fulfillmentId);
  }
  if (action === 'out_for_delivery') {
    return sdk.fulfillments.markOutForDelivery(fulfillmentId, {});
  }
  return sdk.fulfillments.markDelivered(fulfillmentId, {});
}
