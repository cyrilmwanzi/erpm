import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '@/lib/auth';
import * as authLib from '@/lib/auth';
import {
  createSupplierPurchaseOrder,
  createSupplierRecord,
  fetchSupplierDetailData,
  fetchSuppliersDirectoryData,
  mapApiSupplierRecord,
  updateSupplierRecord,
  upsertSupplierItemMapping,
} from '@/lib/suppliers-api';

const mockSession: AuthSession = {
  user: { id: 'usr_1', name: 'Ava Chen', email: 'ava@scace.test', role: 'owner' },
  tokens: {
    accessToken: 'tok_live_123',
    expiresAt: Date.now() + 3600_000,
    tokenType: 'Bearer',
    scope: 'openid',
  },
  organization: { id: 'org_1', name: 'Scace Flagship', slug: 'scace-flagship' },
  organizations: [{ id: 'org_1', name: 'Scace Flagship', slug: 'scace-flagship' }],
  apiBaseUrl: 'https://api.scace.test',
  authPortalUrl: 'https://auth.scace.test',
};

function makeRawSupplier(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sup_1',
    organizationId: 'org_1',
    code: 'APEX-TX',
    name: 'Apex Textile Group',
    status: 'ACTIVE' as const,
    email: 'supply@apextextile.co',
    phone: '+1 212 555 0100',
    website: 'https://apextextile.co',
    taxId: 'US-99-123456',
    paymentTermsDays: 30,
    currency: 'USD',
    leadTimeDays: 10,
    addressLine1: '400 Mill Way',
    city: 'Newark',
    state: 'NJ',
    postalCode: '07102',
    country: 'US',
    notes: 'Preferred knitwear supplier',
    metadata: {
      erp: {
        category: 'Apparel & Knitwear',
        contactName: 'Claire Moreau',
        primaryBranchId: 'loc_1',
        minOrderValue: 1500,
        rating: 4.9,
        onTimeRate: 97.5,
      },
    },
    createdByUserId: 'usr_1',
    updatedByUserId: 'usr_1',
    archivedAt: null,
    archivedByUserId: null,
    createdAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('suppliers-api live integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('aggregates live suppliers, POs, and vendor bills in directory fetch', async () => {
    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      suppliers: {
        listSuppliers: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [makeRawSupplier()],
          nextCursor: null,
        }),
      },
      locations: {
        listLocations: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'loc_1',
              code: 'EWR-01',
              name: 'Newark Hub',
              type: 'WAREHOUSE',
              status: 'ACTIVE',
              city: 'Newark',
              state: 'NJ',
              addressLine1: '10 Dock Rd',
            },
          ],
          nextCursor: null,
        }),
      },
      purchaseOrders: {
        listPurchaseOrders: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'po_1',
              organizationId: 'org_1',
              poNumber: 'PO-1001',
              supplierId: 'sup_1',
              locationId: 'loc_1',
              status: 'SUBMITTED',
              currency: 'USD',
              subtotalCents: 250000,
              taxCents: 0,
              totalCents: 250000,
              notes: null,
              expectedAt: '2026-03-01T12:00:00.000Z',
              submittedAt: '2026-02-15T12:00:00.000Z',
              submittedByUserId: 'usr_1',
              cancelledAt: null,
              createdByUserId: 'usr_1',
              updatedByUserId: 'usr_1',
              createdAt: '2026-02-15T12:00:00.000Z',
              updatedAt: '2026-02-15T12:00:00.000Z',
              location: { id: 'loc_1', code: 'EWR-01', name: 'Newark Hub', type: 'WAREHOUSE' },
              supplier: { id: 'sup_1', code: 'APEX-TX', name: 'Apex Textile Group' },
            },
          ],
          nextCursor: null,
        }),
      },
      vendorBills: {
        listVendorBills: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'bill_1',
              organizationId: 'org_1',
              billNumber: 'BILL-01',
              supplierId: 'sup_1',
              purchaseOrderId: 'po_1',
              goodsReceiptId: null,
              status: 'OPEN',
              currency: 'USD',
              subtotalCents: 120000,
              taxCents: 0,
              totalCents: 120000,
              paidAmountCents: 20000,
              balanceDueCents: 100000,
              issuedAt: '2026-02-20T00:00:00.000Z',
              dueAt: '2026-03-20T00:00:00.000Z',
              paidAt: null,
              voidedAt: null,
              notes: null,
              createdByUserId: 'usr_1',
              updatedByUserId: 'usr_1',
              createdAt: '2026-02-20T00:00:00.000Z',
              updatedAt: '2026-02-20T00:00:00.000Z',
              supplier: { id: 'sup_1', code: 'APEX-TX', name: 'Apex Textile Group' },
            },
          ],
          nextCursor: null,
        }),
      },
    } as never);

    const data = await fetchSuppliersDirectoryData(mockSession);

    expect(data.suppliers).toHaveLength(1);
    expect(data.suppliers[0]?.code).toBe('APEX-TX');
    expect(data.suppliers[0]?.openPoCount).toBe(1);
    expect(data.suppliers[0]?.ytdSpend).toBe(1200);
    expect(data.suppliers[0]?.openApBalance).toBe(1000);
    expect(data.totalOpenPoCount).toBe(1);
    expect(data.totalOpenApBalance).toBe(1000);
    expect(data.totalYtdSpend).toBe(1200);
  });

  it('normalizes nullable fields and website when creating a supplier', async () => {
    const createSupplier = vi.fn().mockResolvedValue(
      makeRawSupplier({
        id: 'sup_new',
        code: 'KYT-DY',
        name: 'Kyoto Dye Works',
        website: 'https://kyotodye.jp',
        email: null,
      }),
    );

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      suppliers: { createSupplier },
    } as never);

    const created = await createSupplierRecord(mockSession, {
      code: 'kyt dy',
      name: 'Kyoto Dye Works',
      email: '   ',
      website: 'kyotodye.jp',
      paymentTermsDays: 45,
      leadTimeDays: 14,
      currency: 'usd',
      category: 'Dyeing & Finishing',
    });

    expect(createSupplier).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'KYT-DY',
        name: 'Kyoto Dye Works',
        email: null,
        website: 'https://kyotodye.jp',
        paymentTermsDays: 45,
        leadTimeDays: 14,
        currency: 'USD',
      }),
    );
    expect(created.code).toBe('KYT-DY');
  });

  it('prevents editing archived suppliers and merges ERP metadata on active updates', async () => {
    const updateSupplier = vi.fn().mockResolvedValue(makeRawSupplier({ name: 'Apex Updated' }));
    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      suppliers: { updateSupplier },
    } as never);

    const archivedSupplier = mapApiSupplierRecord(makeRawSupplier({ status: 'ARCHIVED' }));
    await expect(
      updateSupplierRecord(mockSession, 'sup_1', archivedSupplier, { name: 'Should Fail' }),
    ).rejects.toThrow(/Archived suppliers cannot be edited/i);

    const activeSupplier = mapApiSupplierRecord(makeRawSupplier());
    await updateSupplierRecord(mockSession, 'sup_1', activeSupplier, {
      name: 'Apex Updated',
      erpPatch: { incoterms: 'DDP — Newark Hub' },
    });

    expect(updateSupplier).toHaveBeenCalledWith(
      'sup_1',
      expect.objectContaining({
        name: 'Apex Updated',
        metadata: expect.objectContaining({
          erp: expect.objectContaining({
            category: 'Apparel & Knitwear',
            incoterms: 'DDP — Newark Hub',
          }),
        }),
      }),
    );
  });

  it('maps supplier SKU costs to cents and submits POs cleanly', async () => {
    const upsertSupplierItem = vi.fn().mockResolvedValue({});
    const createPurchaseOrder = vi.fn().mockResolvedValue({
      id: 'po_created',
      poNumber: 'PO-9001',
      status: 'DRAFT',
    });
    const submitPurchaseOrder = vi.fn().mockResolvedValue({
      id: 'po_created',
      poNumber: 'PO-9001',
      status: 'SUBMITTED',
    });

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      suppliers: { upsertSupplierItem },
      purchaseOrders: { createPurchaseOrder, submitPurchaseOrder },
    } as never);

    await upsertSupplierItemMapping(mockSession, 'sup_1', {
      itemId: 'itm_1',
      supplierSku: 'APX-88',
      unitCost: 62.5,
      minOrderQty: 12,
      leadTimeDays: 9,
      isPreferred: true,
    });

    expect(upsertSupplierItem).toHaveBeenCalledWith('sup_1', {
      itemId: 'itm_1',
      supplierSku: 'APX-88',
      unitCostCents: 6250,
      minOrderQty: 12,
      leadTimeDays: 9,
      isPreferred: true,
    });

    const submitted = await createSupplierPurchaseOrder(mockSession, {
      supplierId: 'sup_1',
      locationId: 'loc_1',
      currency: 'USD',
      expectedDate: '2026-04-01',
      submitImmediately: true,
      lines: [{ itemId: 'itm_1', orderedQty: 24, unitCost: 62.5 }],
    });

    expect(createPurchaseOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        supplierId: 'sup_1',
        locationId: 'loc_1',
        lines: [
          expect.objectContaining({
            itemId: 'itm_1',
            orderedQty: 24,
            unitCostCents: 6250,
          }),
        ],
      }),
    );
    expect(submitPurchaseOrder).toHaveBeenCalledWith('po_created');
    expect(submitted.status).toBe('SUBMITTED');
  });

  it('returns null when supplier is missing (404)', async () => {
    const { ScaceApiError } = await import('@scace/sdk');
    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      suppliers: {
        getSupplier: vi.fn().mockRejectedValue(
          new ScaceApiError({
            envelope: {
              statusCode: 404,
              error: 'Not Found',
              code: 'NOT_FOUND',
              message: 'Supplier was not found.',
              requestId: null,
              sentryEventId: null,
              timestamp: new Date().toISOString(),
              path: '/api/v1/suppliers/sup_missing',
            },
          }),
        ),
      },
    } as never);

    const res = await fetchSupplierDetailData(mockSession, 'sup_missing');
    expect(res).toBeNull();
  });
});
