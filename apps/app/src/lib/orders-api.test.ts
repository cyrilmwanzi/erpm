import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '@/lib/auth';

const mockSdk = {
  orders: {
    getOrder: vi.fn(),
    createB2bOrder: vi.fn(),
    confirmB2bOrder: vi.fn(),
    posCheckout: vi.fn(),
    createInvoiceFromOrder: vi.fn(),
  },
  locations: {
    listLocations: vi.fn(),
  },
  invoices: {
    listInvoices: vi.fn(),
  },
  payments: {
    listPayments: vi.fn(),
  },
  receipts: {
    listReceipts: vi.fn(),
  },
  fulfillments: {
    getFulfillment: vi.fn(),
    listFulfillments: vi.fn(),
    createFulfillment: vi.fn(),
  },
};

vi.mock('@/lib/auth', () => ({
  isSessionAuthenticated: (s: AuthSession | null) => Boolean(s?.tokens?.accessToken),
  createAuthenticatedScaceClient: () => mockSdk,
}));

import { createErpOrder, fetchOrderDetailData } from './orders-api';

const session: AuthSession = {
  authMethod: 'oauth2',
  tokens: {
    accessToken: 'tok_test',
    tokenType: 'Bearer',
    scope: 'openid profile email',
    expiresAt: Date.now() + 60_000,
  },
  organization: { id: 'org_1', name: 'Acme', slug: 'acme' },
  organizations: [{ id: 'org_1', name: 'Acme', slug: 'acme' }],
  user: { id: 'usr_1', email: 'ops@acme.test', name: 'Ops User' },
  apiBaseUrl: 'http://localhost:3000',
  authPortalUrl: 'https://auth.scace.io',
};

describe('orders-api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('resolves fulfillment directly by ID and orderNumber without relying on global newest 50', async () => {
    mockSdk.orders.getOrder.mockResolvedValue({
      id: 'ord_old',
      orderNumber: 'ORD-0001',
      channel: 'B2B',
      status: 'CONFIRMED',
      planningStatus: 'READY',
      locationId: 'loc_1',
      customerId: 'cus_1',
      currency: 'KES',
      subtotalCents: 10000,
      discountTotalCents: 0,
      taxCents: 1600,
      totalCents: 11600,
      paidAmountCents: 0,
      createdAt: '2026-01-01T10:00:00Z',
      lines: [],
      invoices: [],
      fulfillment: { id: 'ful_old', fulfillmentNumber: 'FUL-0001', status: 'READY' },
    });
    mockSdk.locations.listLocations.mockResolvedValue({ items: [] });
    mockSdk.invoices.listInvoices.mockResolvedValue({ items: [] });
    mockSdk.payments.listPayments.mockResolvedValue({ items: [{ id: 'pay_1' }] });
    mockSdk.receipts.listReceipts.mockResolvedValue({ items: [{ id: 'rcpt_1' }] });
    mockSdk.fulfillments.getFulfillment.mockResolvedValue({
      id: 'ful_old',
      orderId: 'ord_old',
      fulfillmentNumber: 'FUL-0001',
      type: 'DELIVERY',
      status: 'READY',
    });
    mockSdk.fulfillments.listFulfillments.mockResolvedValue({
      items: [
        { id: 'ful_old', orderId: 'ord_old', fulfillmentNumber: 'FUL-0001' },
        { id: 'ful_other', orderId: 'ord_999', fulfillmentNumber: 'FUL-9999' },
      ],
    });

    const data = await fetchOrderDetailData(session, 'ord_old', 'org_1');

    expect(mockSdk.fulfillments.getFulfillment).toHaveBeenCalledWith('ful_old');
    expect(mockSdk.fulfillments.listFulfillments).toHaveBeenCalledWith({
      search: 'ORD-0001',
      limit: 50,
    });
    expect(data.fulfillments).toHaveLength(1);
    expect(data.fulfillments[0].id).toBe('ful_old');
    expect(data.payments).toHaveLength(1);
    expect(data.receipts).toHaveLength(1);
  });

  it('returns warnings without hiding orderId when optional fulfillment or invoice fails', async () => {
    mockSdk.orders.createB2bOrder.mockResolvedValue({ id: 'ord_new', orderNumber: 'ORD-2026-9' });
    mockSdk.orders.confirmB2bOrder.mockResolvedValue({ id: 'ord_new', orderNumber: 'ORD-2026-9' });
    mockSdk.fulfillments.createFulfillment.mockRejectedValue(new Error('Courier unavailable'));
    mockSdk.orders.createInvoiceFromOrder.mockResolvedValue({
      id: 'inv_1',
      invoiceNumber: 'INV-2026-9',
    });

    const result = await createErpOrder(
      session,
      {
        mode: 'B2B',
        locationId: 'loc_1',
        customerId: 'cus_1',
        confirmImmediately: true,
        fulfillment: { type: 'DELIVERY', deliveryAddressLine1: '1 Main St' },
        invoice: { create: true, status: 'DRAFT' },
        lines: [{ itemId: 'itm_1', quantity: 2, overrideUnitPriceCents: 500 }],
      },
      'org_1',
    );

    expect(result.id).toBe('ord_new');
    expect(result.orderNumber).toBe('ORD-2026-9');
    expect(result.confirmed).toBe(true);
    expect(result.invoiceId).toBe('inv_1');
    expect(result.fulfillmentId).toBeNull();
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('Courier unavailable');
  });

  it('supports POS M-Pesa STK checkout mode', async () => {
    mockSdk.orders.posCheckout.mockResolvedValue({
      order: { id: 'ord_pos', orderNumber: 'POS-101' },
      stkResponse: {
        customerMessage: 'Success. Request accepted',
        checkoutRequestId: 'ws_CO_123',
        simulated: true,
      },
    });

    const result = await createErpOrder(
      session,
      {
        mode: 'POS_MPESA',
        locationId: 'loc_1',
        mpesaPhoneNumber: '254712345678',
        lines: [{ itemId: 'itm_1', quantity: 1 }],
      },
      'org_1',
    );

    expect(mockSdk.orders.posCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentMethod: 'MPESA',
        manualPayment: false,
        paymentChannel: 'MPESA_STK',
        mpesaPhoneNumber: '254712345678',
      }),
    );
    expect(result.id).toBe('ord_pos');
    expect(result.mpesaSimulated).toBe(true);
    expect(result.mpesaMessage).toBe('Success. Request accepted');
  });
});
