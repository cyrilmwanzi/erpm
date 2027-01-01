import type {
  CustomersListCustomersResponse,
  InvoicesCreateStandaloneInvoiceInput,
  InvoicesGetInvoiceResponse,
  InvoicesInitiateInvoiceMpesaStkPushInput,
  InvoicesIssueInvoiceInput,
  InvoicesListInvoicesQuery,
  InvoicesListInvoicesResponse,
  InvoicesRecordCashPaymentInput,
  OrdersCreateInvoiceFromOrderInput,
  PaymentsListPaymentsResponse,
  ReceiptsListReceiptsResponse,
  ReceiptsRefundReceiptInput,
  ScaceSdk,
  SdkBinaryResponse,
} from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { fetchCatalogListData, getApiErrorMessage } from '@/lib/catalog-api';
import type { DocumentTemplateId } from '@/lib/document-templates';
import type { KraDocumentFiscalSummary } from '@/lib/kra-api';
import type { CatalogItem } from '@/types/erp';

export { getApiErrorMessage };

export type ApiInvoiceListItem = InvoicesListInvoicesResponse['items'][number];
export type ApiInvoiceDetail = InvoicesGetInvoiceResponse;
export type ApiInvoiceStatus = ApiInvoiceListItem['status'];
export type ApiPaymentRecord = PaymentsListPaymentsResponse['items'][number];
export type ApiReceiptRecord = ReceiptsListReceiptsResponse['items'][number];
export type ApiInvoiceCustomer = CustomersListCustomersResponse['items'][number];

export interface InvoicesListData {
  items: ApiInvoiceListItem[];
  nextCursor: string | null;
  currency: string;
}

export interface InvoiceCreateReferenceData {
  customers: ApiInvoiceCustomer[];
  items: CatalogItem[];
  currency: string;
}

export interface InvoiceDetailData {
  invoice: ApiInvoiceDetail;
  payments: ApiPaymentRecord[];
  receipts: ApiReceiptRecord[];
  currency: string;
  kraFiscal: KraDocumentFiscalSummary | null;
}

function getEffectiveSession(
  session: AuthSession | null,
  explicitOrganizationId?: string,
): { sdk: ScaceSdk; organizationId: string; effectiveSession: AuthSession } {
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

export function formatInvoiceStatusLabel(status: ApiInvoiceStatus | string): string {
  switch (status) {
    case 'DRAFT':
      return 'Draft';
    case 'ISSUED':
      return 'Issued';
    case 'PARTIALLY_PAID':
      return 'Partial';
    case 'PAID':
      return 'Paid';
    case 'VOID':
      return 'Void';
    default:
      return status;
  }
}

export async function fetchInvoicesListData(
  session: AuthSession | null,
  organizationId?: string,
  query?: InvoicesListInvoicesQuery,
): Promise<InvoicesListData> {
  const { sdk } = getEffectiveSession(session, organizationId);
  const [res, orgRes] = await Promise.all([
    sdk.invoices.listInvoices({
      limit: query?.limit ?? 50,
      status: query?.status,
      orderId: query?.orderId,
      customerId: query?.customerId,
      search: query?.search?.trim() ? query.search.trim() : undefined,
      cursor: query?.cursor,
    }),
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
    items: res.items ?? [],
    nextCursor: res.nextCursor ?? null,
    currency,
  };
}

export async function fetchInvoiceCreateReference(
  session: AuthSession | null,
  organizationId?: string,
): Promise<InvoiceCreateReferenceData> {
  const { sdk, effectiveSession } = getEffectiveSession(session, organizationId);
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
    customers: customersRes.items ?? [],
    items: catalogData.items,
    currency,
  };
}

export async function createStandaloneErpInvoice(
  session: AuthSession | null,
  input: InvoicesCreateStandaloneInvoiceInput,
  organizationId?: string,
) {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.invoices.createStandaloneInvoice(input);
}

export async function createOrderErpInvoice(
  session: AuthSession | null,
  orderId: string,
  input: OrdersCreateInvoiceFromOrderInput,
  organizationId?: string,
) {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.orders.createInvoiceFromOrder(orderId, input);
}

export async function fetchInvoiceDetailData(
  session: AuthSession | null,
  invoiceId: string,
  organizationId?: string,
): Promise<InvoiceDetailData> {
  const { sdk } = getEffectiveSession(session, organizationId);
  const [invoice, paymentsRes, receiptsRes] = await Promise.all([
    sdk.invoices.getInvoice(invoiceId),
    sdk.payments.listPayments({ salesInvoiceId: invoiceId, limit: 100 }).catch(() => ({
      items: [] as ApiPaymentRecord[],
    })),
    sdk.receipts.listReceipts({ salesInvoiceId: invoiceId, limit: 100 }).catch(() => ({
      items: [] as ApiReceiptRecord[],
    })),
  ]);

  const rawKraFiscal = (
    invoice as ApiInvoiceDetail & { kraFiscal?: KraDocumentFiscalSummary | null }
  ).kraFiscal;

  return {
    invoice,
    payments: paymentsRes.items ?? [],
    receipts: receiptsRes.items ?? [],
    currency: invoice.currency || 'USD',
    kraFiscal: rawKraFiscal ?? null,
  };
}

export async function issueErpInvoice(
  session: AuthSession | null,
  invoiceId: string,
  input?: InvoicesIssueInvoiceInput,
  organizationId?: string,
) {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.invoices.issueInvoice(invoiceId, input ?? {});
}

export async function voidErpInvoice(
  session: AuthSession | null,
  invoiceId: string,
  reason?: string,
  organizationId?: string,
) {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.invoices.voidInvoice(invoiceId, {
    reason: reason?.trim() || 'Voided from Scace ERP',
  });
}

export async function recordInvoiceCashPaymentFull(
  session: AuthSession | null,
  invoiceId: string,
  input: InvoicesRecordCashPaymentInput,
  organizationId?: string,
) {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.invoices.recordCashPayment(invoiceId, {
    method: 'CASH',
    ...input,
  });
}

export async function initiateInvoiceMpesa(
  session: AuthSession | null,
  invoiceId: string,
  input: InvoicesInitiateInvoiceMpesaStkPushInput,
  organizationId?: string,
) {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.invoices.initiateInvoiceMpesaStkPush(invoiceId, input);
}

export async function fetchInvoiceHtmlPreview(
  session: AuthSession | null,
  invoiceId: string,
  organizationId?: string,
  template?: DocumentTemplateId,
): Promise<string> {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.http.request<string>({
    method: 'GET',
    path: `/api/v1/invoices/${encodeURIComponent(invoiceId)}/html`,
    query: template ? { template } : undefined,
    responseKind: 'text',
  });
}

export async function fetchInvoicePdfBinary(
  session: AuthSession | null,
  invoiceId: string,
  organizationId?: string,
  template?: DocumentTemplateId,
): Promise<SdkBinaryResponse> {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.http.request<SdkBinaryResponse>({
    method: 'GET',
    path: `/api/v1/invoices/${encodeURIComponent(invoiceId)}/pdf`,
    query: template ? { template } : undefined,
    responseKind: 'binary',
  });
}

export async function fetchReceiptHtmlPreview(
  session: AuthSession | null,
  receiptId: string,
  organizationId?: string,
  template?: DocumentTemplateId,
): Promise<string> {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.http.request<string>({
    method: 'GET',
    path: `/api/v1/receipts/${encodeURIComponent(receiptId)}/html`,
    query: template ? { template } : undefined,
    responseKind: 'text',
  });
}

export async function fetchReceiptPdfBinary(
  session: AuthSession | null,
  receiptId: string,
  organizationId?: string,
  template?: DocumentTemplateId,
): Promise<SdkBinaryResponse> {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.http.request<SdkBinaryResponse>({
    method: 'GET',
    path: `/api/v1/receipts/${encodeURIComponent(receiptId)}/pdf`,
    query: template ? { template } : undefined,
    responseKind: 'binary',
  });
}

export async function fetchOrderReceiptHtmlPreview(
  session: AuthSession | null,
  orderId: string,
  organizationId?: string,
  template?: DocumentTemplateId,
): Promise<string> {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.http.request<string>({
    method: 'GET',
    path: `/api/v1/orders/${encodeURIComponent(orderId)}/receipt/html`,
    query: template ? { template } : undefined,
    responseKind: 'text',
  });
}

export async function fetchOrderReceiptPdfBinary(
  session: AuthSession | null,
  orderId: string,
  organizationId?: string,
  template?: DocumentTemplateId,
): Promise<SdkBinaryResponse> {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.http.request<SdkBinaryResponse>({
    method: 'GET',
    path: `/api/v1/orders/${encodeURIComponent(orderId)}/receipt/pdf`,
    query: template ? { template } : undefined,
    responseKind: 'binary',
  });
}

export async function refundErpReceipt(
  session: AuthSession | null,
  receiptId: string,
  input: ReceiptsRefundReceiptInput,
  organizationId?: string,
) {
  const { sdk } = getEffectiveSession(session, organizationId);
  return sdk.receipts.refundReceipt(receiptId, input);
}
