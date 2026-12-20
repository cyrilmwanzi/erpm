import type {
  CustomersCreateCustomerInput,
  CustomersListCustomersResponse,
  FulfillmentsCreateFulfillmentInput,
  FulfillmentsGetDeliveryTimelineResponse,
  FulfillmentsGetFulfillmentResponse,
  FulfillmentsInitiateFulfillmentMpesaStkPushInput,
  FulfillmentsListFulfillmentsResponse,
  FulfillmentsMarkDeliveredInput,
  FulfillmentsMarkOutForDeliveryInput,
  FulfillmentsRecordCashPaymentInput,
  FulfillmentsRecordFailedAttemptInput,
  FulfillmentsRecordProofOfDeliveryInput,
  FulfillmentsRescheduleDeliveryInput,
  FulfillmentsTransitionStatusInput,
  FulfillmentsUpdateFulfillmentInput,
  InvoicesListInvoicesResponse,
  OrdersCreateB2bOrderInput,
  OrdersCreateInvoiceFromOrderInput,
  OrdersGetOrderResponse,
  OrdersHoldPosOrderInput,
  OrdersInitiateOrderMpesaStkPushInput,
  OrdersListOrdersResponse,
  OrdersPosCheckoutInput,
  OrdersUpdateDraftB2bOrderInput,
  OrdersUpdateHeldPosOrderInput,
  PaymentsListPaymentsResponse,
  ReceiptsListReceiptsResponse,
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
export type ApiFulfillmentRecord =
  FulfillmentsListFulfillmentsResponse['items'][number] | FulfillmentsGetFulfillmentResponse;
export type ApiDeliveryTimeline = FulfillmentsGetDeliveryTimelineResponse;
export type ApiInvoiceRecord = InvoicesListInvoicesResponse['items'][number];
export type ApiOrderPaymentRecord = PaymentsListPaymentsResponse['items'][number];
export type ApiOrderReceiptRecord = ReceiptsListReceiptsResponse['items'][number];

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
  payments: ApiOrderPaymentRecord[];
  receipts: ApiOrderReceiptRecord[];
  currency: string;
}

export interface CreateErpOrderResult {
  id: string;
  orderNumber: string;
  confirmed: boolean;
  fulfillmentId: string | null;
  fulfillmentNumber: string | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
  mpesaMessage: string | null;
  mpesaSimulated: boolean;
  warnings: string[];
}

function requireClientForOrganization(
  session: AuthSession | null,
  explicitOrganizationId?: string,
): {
  sdk: ScaceSdk;
  organizationId: string;
  effectiveSession: AuthSession;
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
    effectiveSession,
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
  const { sdk, effectiveSession } = requireClientForOrganization(session, organizationId);
  const [catalogData, customersRes, orgRes] = await Promise.all([
    fetchCatalogListData(effectiveSession),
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
    mode: 'B2B' | 'POS_HOLD' | 'POS_CASH' | 'POS_MPESA';
    locationId: string;
    customerId?: string | null;
    customerPoRef?: string | null;
    currency?: string;
    taxCents?: number;
    cashTenderedCents?: number;
    mpesaPhoneNumber?: string | null;
    mpesaAccountReference?: string | null;
    mpesaTransactionDesc?: string | null;
    heldOrderId?: string | null;
    notes?: string | null;
    confirmImmediately?: boolean;
    invoice?: {
      create: boolean;
      status: 'DRAFT' | 'ISSUED';
      invoiceNumber?: string;
      taxCents?: number;
      dueAt?: string | null;
      notes?: string | null;
    } | null;
    fulfillment?: Omit<FulfillmentsCreateFulfillmentInput, 'orderId'> | null;
    lines: Array<{
      itemId: string;
      quantity: number;
      overrideUnitPriceCents?: number | null;
      description?: string | null;
    }>;
  },
  organizationId?: string,
): Promise<CreateErpOrderResult> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const trimmedPo = input.customerPoRef?.trim() || '';
  const mergedNotes =
    [trimmedPo ? `PO: ${trimmedPo}` : '', input.notes?.trim() || ''].filter(Boolean).join('\n') ||
    null;

  let orderId: string;
  let orderNumber: string;
  let confirmed = false;
  let mpesaMessage: string | null = null;
  let mpesaSimulated = false;
  let invoiceId: string | null = null;
  let invoiceNumber: string | null = null;
  let fulfillmentId: string | null = null;
  let fulfillmentNumber: string | null = null;
  const warnings: string[] = [];

  if (input.mode === 'POS_CASH' || input.mode === 'POS_MPESA') {
    const isMpesa = input.mode === 'POS_MPESA';
    const posBody: OrdersPosCheckoutInput = {
      locationId: input.locationId,
      customerId: input.customerId ?? null,
      currency: input.currency,
      taxCents: input.taxCents,
      paymentMethod: isMpesa ? 'MPESA' : 'CASH',
      manualPayment: !isMpesa,
      paymentChannel: isMpesa ? 'MPESA_STK' : 'CASH',
      cashTenderedCents: isMpesa ? undefined : input.cashTenderedCents,
      mpesaPhoneNumber: isMpesa ? input.mpesaPhoneNumber?.trim() || null : undefined,
      mpesaAccountReference: isMpesa ? input.mpesaAccountReference?.trim() || null : undefined,
      mpesaTransactionDesc: isMpesa ? input.mpesaTransactionDesc?.trim() || null : undefined,
      heldOrderId: input.heldOrderId ?? null,
      notes: mergedNotes,
      lines: input.lines,
    };
    const res = await sdk.orders.posCheckout(posBody);
    orderId = res.order.id;
    orderNumber = res.order.orderNumber;
    confirmed = true;
    if (isMpesa && 'stkResponse' in res && res.stkResponse) {
      mpesaMessage = res.stkResponse.customerMessage || res.stkResponse.responseDescription || null;
      mpesaSimulated = Boolean(res.stkResponse.simulated);
    }
  } else if (input.mode === 'POS_HOLD' || !input.customerId) {
    const holdBody: OrdersHoldPosOrderInput = {
      locationId: input.locationId,
      customerId: input.customerId ?? null,
      currency: input.currency,
      taxCents: input.taxCents,
      notes: mergedNotes,
      lines: input.lines,
    };
    const held = await sdk.orders.holdPosOrder(holdBody);
    orderId = held.id;
    orderNumber = held.orderNumber;
  } else {
    const b2bBody: OrdersCreateB2bOrderInput = {
      locationId: input.locationId,
      customerId: input.customerId,
      currency: input.currency,
      taxCents: input.taxCents,
      notes: mergedNotes,
      lines: input.lines,
    };
    const created = await sdk.orders.createB2bOrder(b2bBody);
    orderId = created.id;
    orderNumber = created.orderNumber;

    const wantsIssuedInvoiceViaConfirm =
      Boolean(input.confirmImmediately) &&
      Boolean(input.invoice?.create) &&
      input.invoice?.status === 'ISSUED' &&
      !input.invoice.invoiceNumber &&
      input.invoice.taxCents === undefined;

    if (input.confirmImmediately) {
      try {
        const res = await sdk.orders.confirmB2bOrder(orderId, {
          issueInvoice: wantsIssuedInvoiceViaConfirm,
          invoiceDueAt: wantsIssuedInvoiceViaConfirm ? (input.invoice?.dueAt ?? null) : undefined,
          invoiceNotes: wantsIssuedInvoiceViaConfirm ? (input.invoice?.notes ?? null) : undefined,
        });
        confirmed = true;
        orderNumber = res.orderNumber || orderNumber;
        if (wantsIssuedInvoiceViaConfirm && 'invoices' in res && Array.isArray(res.invoices)) {
          const latest = res.invoices[0];
          if (latest && typeof latest === 'object' && 'id' in latest) {
            invoiceId = String(latest.id);
            invoiceNumber = 'invoiceNumber' in latest ? String(latest.invoiceNumber) : null;
          }
        }
      } catch (err) {
        warnings.push(
          `Order ${orderNumber} created as draft, but confirmation failed: ${getApiErrorMessage(err)}`,
        );
      }
    }
  }

  // Create optional fulfillment linked to the newly created order.
  if (input.fulfillment) {
    try {
      const createdFulfillment = await sdk.fulfillments.createFulfillment({
        ...input.fulfillment,
        orderId,
      });
      fulfillmentId = createdFulfillment.id;
      fulfillmentNumber = createdFulfillment.fulfillmentNumber;
    } catch (err) {
      warnings.push(
        `Order ${orderNumber} saved, but scheduling fulfillment failed: ${getApiErrorMessage(err)}`,
      );
    }
  }

  // Create optional invoice if requested and not already created during confirmation.
  if (input.invoice?.create && !invoiceId) {
    try {
      const invoiceBody: OrdersCreateInvoiceFromOrderInput = {
        status: input.invoice.status,
        invoiceNumber: input.invoice.invoiceNumber?.trim() || undefined,
        taxCents: input.invoice.taxCents,
        dueAt: input.invoice.dueAt ?? null,
        notes: input.invoice.notes?.trim() || null,
      };
      const createdInv = await sdk.orders.createInvoiceFromOrder(orderId, invoiceBody);
      invoiceId = createdInv.id;
      invoiceNumber = createdInv.invoiceNumber;
    } catch (err) {
      warnings.push(
        `Order ${orderNumber} saved, but invoice creation failed: ${getApiErrorMessage(err)}`,
      );
    }
  }

  return {
    id: orderId,
    orderNumber,
    confirmed,
    fulfillmentId,
    fulfillmentNumber,
    invoiceId,
    invoiceNumber,
    mpesaMessage,
    mpesaSimulated,
    warnings,
  };
}

export async function fetchOrderDetailData(
  session: AuthSession | null,
  orderId: string,
  organizationId?: string,
): Promise<OrderDetailData> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const [rawOrder, locationsRes, invoicesRes, paymentsRes, receiptsRes] = await Promise.all([
    sdk.orders.getOrder(orderId),
    sdk.locations.listLocations({ limit: 100 }),
    sdk.invoices.listInvoices({ orderId, limit: 50 }).catch(() => ({
      items: [] as ApiInvoiceRecord[],
    })),
    sdk.payments.listPayments({ orderId, limit: 100 }).catch(() => ({
      items: [] as ApiOrderPaymentRecord[],
    })),
    sdk.receipts.listReceipts({ orderId, limit: 100 }).catch(() => ({
      items: [] as ApiOrderReceiptRecord[],
    })),
  ]);

  // Targeted fulfillment resolution: fetch directly by linked fulfillment ID
  // plus search by orderNumber so older orders are never truncated by a global limit.
  const linkedFulfillmentId =
    'fulfillment' in rawOrder &&
    rawOrder.fulfillment &&
    typeof rawOrder.fulfillment === 'object' &&
    'id' in rawOrder.fulfillment &&
    typeof rawOrder.fulfillment.id === 'string'
      ? rawOrder.fulfillment.id
      : null;
  const [directFulfillment, searchFulfillmentsRes] = await Promise.all([
    linkedFulfillmentId
      ? sdk.fulfillments.getFulfillment(linkedFulfillmentId).catch(() => null)
      : Promise.resolve(null),
    sdk.fulfillments
      .listFulfillments({ search: rawOrder.orderNumber, limit: 50 })
      .catch(() => ({ items: [] as FulfillmentsListFulfillmentsResponse['items'] })),
  ]);

  const fulfillmentMap = new Map<string, ApiFulfillmentRecord>();
  if (directFulfillment) {
    fulfillmentMap.set(directFulfillment.id, directFulfillment);
  }
  for (const item of searchFulfillmentsRes.items ?? []) {
    if (item.orderId === rawOrder.id && !fulfillmentMap.has(item.id)) {
      fulfillmentMap.set(item.id, item);
    }
  }

  const currency = rawOrder.currency || 'USD';

  return {
    order: mapApiOrderToView(rawOrder, currency),
    rawOrder,
    branches: (locationsRes.items ?? []).map((loc) => mapLocationToBranch(loc)),
    fulfillments: Array.from(fulfillmentMap.values()),
    invoices: invoicesRes.items ?? rawOrder.invoices ?? [],
    payments: paymentsRes.items ?? [],
    receipts: receiptsRes.items ?? [],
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

export async function updateDraftOrderFull(
  session: AuthSession | null,
  orderId: string,
  input: OrdersUpdateDraftB2bOrderInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.orders.updateDraftB2bOrder(orderId, input);
}

export async function updateHeldPosOrderFull(
  session: AuthSession | null,
  orderId: string,
  input: OrdersUpdateHeldPosOrderInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.orders.updateHeldPosOrder(orderId, input);
}

export async function checkoutHeldPosOrder(
  session: AuthSession | null,
  input: OrdersPosCheckoutInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.orders.posCheckout(input);
}

export async function initiateOrderMpesa(
  session: AuthSession | null,
  orderId: string,
  input: OrdersInitiateOrderMpesaStkPushInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.orders.initiateOrderMpesaStkPush(orderId, input);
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

export async function updateOrderFulfillment(
  session: AuthSession | null,
  fulfillmentId: string,
  input: FulfillmentsUpdateFulfillmentInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.updateFulfillment(fulfillmentId, input);
}

export async function transitionOrderFulfillmentStatus(
  session: AuthSession | null,
  fulfillmentId: string,
  status: FulfillmentsTransitionStatusInput['status'],
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.transitionStatus(fulfillmentId, { status });
}

export async function cancelOrderFulfillment(
  session: AuthSession | null,
  fulfillmentId: string,
  reason?: string,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.cancelFulfillment(fulfillmentId, {
    reason: reason?.trim() || 'Cancelled from Scace ERP',
  });
}

export async function recordFulfillmentDepositCash(
  session: AuthSession | null,
  fulfillmentId: string,
  input: FulfillmentsRecordCashPaymentInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.recordCashPayment(fulfillmentId, { method: 'CASH', ...input });
}

export async function initiateFulfillmentDepositMpesa(
  session: AuthSession | null,
  fulfillmentId: string,
  input: FulfillmentsInitiateFulfillmentMpesaStkPushInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.initiateFulfillmentMpesaStkPush(fulfillmentId, input);
}

export async function confirmFulfillmentPickupHandoff(
  session: AuthSession | null,
  fulfillmentId: string,
  notes?: string | null,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.confirmPickupHandoff(fulfillmentId, { notes: notes ?? null });
}

export async function markFulfillmentOutForDelivery(
  session: AuthSession | null,
  fulfillmentId: string,
  input: FulfillmentsMarkOutForDeliveryInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.markOutForDelivery(fulfillmentId, input);
}

export async function issueFulfillmentDeliveryOtp(
  session: AuthSession | null,
  fulfillmentId: string,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.issueDeliveryOtp(fulfillmentId);
}

export async function recordFulfillmentPod(
  session: AuthSession | null,
  fulfillmentId: string,
  input: FulfillmentsRecordProofOfDeliveryInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.recordProofOfDelivery(fulfillmentId, input);
}

export async function markFulfillmentDelivered(
  session: AuthSession | null,
  fulfillmentId: string,
  input: FulfillmentsMarkDeliveredInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.markDelivered(fulfillmentId, input);
}

export async function recordFulfillmentFailedAttempt(
  session: AuthSession | null,
  fulfillmentId: string,
  input: FulfillmentsRecordFailedAttemptInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.recordFailedAttempt(fulfillmentId, input);
}

export async function rescheduleFulfillmentDelivery(
  session: AuthSession | null,
  fulfillmentId: string,
  input: FulfillmentsRescheduleDeliveryInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.rescheduleDelivery(fulfillmentId, input);
}

export async function markFulfillmentReturned(
  session: AuthSession | null,
  fulfillmentId: string,
  reason?: string | null,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.markReturned(fulfillmentId, { reason: reason ?? null });
}

export async function fetchFulfillmentDeliveryTimeline(
  session: AuthSession | null,
  fulfillmentId: string,
  organizationId?: string,
): Promise<ApiDeliveryTimeline> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.fulfillments.getDeliveryTimeline(fulfillmentId);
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
