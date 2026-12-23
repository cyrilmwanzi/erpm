import { ScaceApiError, type ScaceSdk } from '@scace/sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authLib from '@/lib/auth';
import {
  addCatalogPricingTier,
  addCatalogVariant,
  adjustCatalogBranchStock,
  createCatalogEntry,
  duplicateCatalogEntry,
  fetchCatalogItemDetail,
  fetchCatalogListData,
  generateCatalogSku,
  isValidCatalogSku,
  updateCatalogEntry,
} from './catalog-api';

const testSession: authLib.AuthSession = {
  user: { id: 'usr_1', name: 'Operator', email: 'op@scace.test', role: 'admin' },
  tokens: {
    accessToken: 'tok_live',
    expiresAt: Date.now() + 3600_000,
    tokenType: 'Bearer',
    scope: 'openid',
  },
  organization: { id: 'org_live', name: 'Scace Flagship', slug: 'scace-flagship' },
  organizations: [{ id: 'org_live', name: 'Scace Flagship', slug: 'scace-flagship' }],
  apiBaseUrl: 'https://api.scace.test',
  authPortalUrl: 'https://auth.scace.test',
};

function makeApiItem(overrides: Record<string, unknown> = {}) {
  return {
    id: 'item_1',
    organizationId: 'org_live',
    sku: 'COAT-OBS-01',
    name: 'Obsidian Wool Coat',
    description: 'Tailored wool coat',
    type: 'SELLABLE',
    status: 'ACTIVE',
    unitOfMeasure: 'unit',
    currency: 'USD',
    salePriceCents: 24000,
    costPriceCents: 9500,
    trackInventory: true,
    allowNegativeStock: false,
    reorderPoint: 15,
    isBundle: false,
    variantKind: 'STANDARD',
    parentItemId: null,
    variantAttributes: [],
    version: 2,
    metadata: {
      erp: {
        category: 'Apparel',
        supplierId: 'sup_1',
        wholesalePrice: 170,
        leadTimeDays: 12,
      },
    },
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    ...overrides,
  };
}

function createMockSdk() {
  return {
    items: {
      listItems: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
      getItem: vi.fn().mockResolvedValue(makeApiItem()),
      createItem: vi
        .fn()
        .mockResolvedValue({ item: makeApiItem({ id: 'item_new', version: 1 }), revision: {} }),
      updateItem: vi.fn().mockResolvedValue({ item: makeApiItem({ version: 3 }), revision: {} }),
      archiveItem: vi
        .fn()
        .mockResolvedValue({ item: makeApiItem({ status: 'ARCHIVED', version: 3 }), revision: {} }),
      restoreItem: vi
        .fn()
        .mockResolvedValue({ item: makeApiItem({ status: 'ACTIVE', version: 4 }), revision: {} }),
      listItemHistory: vi.fn().mockResolvedValue({
        revisions: [
          {
            id: 'rev_1',
            action: 'UPDATED',
            version: 2,
            reason: 'Price update',
            actorUserId: 'usr_1',
            createdAt: '2026-12-02T00:00:00.000Z',
          },
        ],
      }),
    },
    locations: {
      listLocations: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'loc_1',
            code: 'NYC-HUB',
            name: 'SoHo Flagship',
            type: 'WAREHOUSE',
            city: 'New York',
            state: 'NY',
            addressLine1: '100 Mercer St',
            status: 'ACTIVE',
          },
        ],
        nextCursor: null,
      }),
    },
    suppliers: {
      listSuppliers: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'sup_1',
            code: 'SUP-01',
            name: 'Atelier Textiles',
            email: 'orders@atelier.test',
            phone: '555-0100',
            leadTimeDays: 14,
            status: 'ACTIVE',
            city: 'Milan',
          },
        ],
        nextCursor: null,
      }),
    },
    inventory: {
      listBalances: vi.fn().mockResolvedValue({
        items: [{ itemId: 'item_1', locationId: 'loc_1', onHandQty: 42 }],
        nextCursor: null,
      }),
      adjustStock: vi.fn().mockResolvedValue({
        balance: { itemId: 'item_new', locationId: 'loc_1', onHandQty: 100 },
      }),
    },
    pricing: {
      getItemPricingOptions: vi.fn().mockResolvedValue({
        effectivePricing: { salePriceCents: 24000, costPriceCents: 9500 },
        priceRules: [],
        inheritedPriceRules: [],
        servicePlans: [],
        bundleComponents: [],
      }),
      setBundleComponents: vi.fn().mockResolvedValue({}),
      listPriceBooks: vi.fn().mockResolvedValue({
        items: [{ id: 'pb_default', isDefault: true, isActive: true }],
      }),
      createPriceBook: vi.fn().mockResolvedValue({ id: 'pb_created' }),
      createPriceRule: vi.fn().mockResolvedValue({ id: 'rule_1' }),
      updatePriceRule: vi.fn().mockResolvedValue({ id: 'rule_1' }),
      createServicePlan: vi.fn().mockResolvedValue({ id: 'plan_1' }),
    },
    variants: {
      getTemplate: vi.fn().mockResolvedValue({
        template: {
          templateOptions: [],
          variants: [],
        },
      }),
      listOptions: vi.fn().mockResolvedValue({ options: [] }),
      createOption: vi
        .fn()
        .mockImplementation(
          async (payload: { code: string; values: Array<{ code: string; label: string }> }) => ({
            id: `opt_${payload.code}`,
            code: payload.code,
            values: [
              {
                id: `val_${payload.code}_1`,
                code: payload.values[0].code,
                label: payload.values[0].label,
              },
            ],
          }),
        ),
      addOptionValues: vi.fn(),
      promoteToTemplate: vi.fn().mockResolvedValue({
        templateOptions: [
          { optionId: 'opt_SIZE', allowedValues: [] },
          { optionId: 'opt_COLOR', allowedValues: [] },
        ],
      }),
      configureTemplateOptions: vi.fn().mockResolvedValue({ templateOptions: [] }),
      createVariant: vi.fn().mockResolvedValue({ id: 'var_item_1' }),
    },
  };
}

describe('catalog-api organization-scoped SDK adapter', () => {
  let mockSdk: ReturnType<typeof createMockSdk>;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockSdk = createMockSdk();
    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue(
      mockSdk as unknown as ScaceSdk,
    );
  });

  it('requires authenticated session with active organization context', async () => {
    await expect(fetchCatalogListData(null)).rejects.toThrow(/Authentication required/i);
    await expect(fetchCatalogListData({ ...testSession, organization: null })).rejects.toThrow(
      /No active organization selected/i,
    );
  });

  it('loads and maps catalog list data including template stock aggregation', async () => {
    mockSdk.items.listItems.mockResolvedValueOnce({
      items: [
        makeApiItem({ id: 'tpl_1', sku: 'JKT-01', variantKind: 'TEMPLATE' }),
        makeApiItem({
          id: 'var_1',
          sku: 'JKT-01-BLK-M',
          name: 'Jacket — Black M',
          variantKind: 'VARIANT',
          parentItemId: 'tpl_1',
          salePriceCents: 26000,
        }),
      ],
      nextCursor: null,
    });
    mockSdk.inventory.listBalances.mockResolvedValueOnce({
      items: [{ itemId: 'var_1', locationId: 'loc_1', onHandQty: 18 }],
      nextCursor: null,
    });

    const data = await fetchCatalogListData(testSession);
    expect(data.branches).toHaveLength(1);
    expect(data.branches[0]?.code).toBe('NYC-HUB');
    expect(data.suppliers).toHaveLength(1);
    expect(data.items).toHaveLength(1);
    expect(data.items[0]?.stockByBranch.loc_1).toBe(18);
    expect(data.items[0]?.variants).toHaveLength(1);
    expect(data.items[0]?.variants[0]?.priceDelta).toBe(20);
  });

  it('creates a physical item with opening stock and wholesale pricing rule', async () => {
    const created = await createCatalogEntry(testSession, {
      name: 'Merino Knit Sweater',
      sku: 'MRN-KNT-01',
      type: 'physical',
      category: 'Apparel',
      unit: 'unit',
      costBasis: 40,
      unitPrice: 110,
      wholesalePrice: 78,
      reorderPoint: 20,
      supplierId: 'sup_1',
      status: 'Active',
      initialBranchId: 'loc_1',
      initialQty: 100,
    });

    expect(mockSdk.items.createItem).toHaveBeenCalledWith(
      expect.objectContaining({
        sku: 'MRN-KNT-01',
        type: 'SELLABLE',
        trackInventory: true,
        reorderPoint: 20,
        salePriceCents: 11000,
        costPriceCents: 4000,
      }),
    );
    expect(mockSdk.inventory.adjustStock).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: 'item_new',
        locationId: 'loc_1',
        quantityDelta: 100,
      }),
    );
    expect(mockSdk.pricing.createPriceRule).toHaveBeenCalledWith(
      'pb_default',
      expect.objectContaining({
        itemId: 'item_new',
        pricingModel: 'VOLUME',
      }),
    );
    expect(created.stockByBranch.loc_1).toBe(100);
  });

  it('creates a service with trackInventory=false, reorderPoint=null, and a B2B ServicePlan', async () => {
    mockSdk.items.createItem.mockResolvedValueOnce({
      item: makeApiItem({
        id: 'srv_new',
        sku: 'SRV-HEM-01',
        type: 'SERVICE',
        trackInventory: false,
        reorderPoint: null,
        salePriceCents: 4500,
        costPriceCents: 1200,
      }),
      revision: {},
    });

    const created = await createCatalogEntry(testSession, {
      name: 'Express Hemming',
      sku: 'SRV-HEM-01',
      type: 'service',
      category: 'Fulfillment Services',
      unit: 'service',
      costBasis: 12,
      unitPrice: 45,
      wholesalePrice: 30,
      reorderPoint: 0,
      status: 'Active',
      serviceDurationMins: 30,
    });

    expect(mockSdk.items.createItem).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'SERVICE',
        trackInventory: false,
        allowNegativeStock: false,
        reorderPoint: null,
      }),
    );
    expect(mockSdk.pricing.createServicePlan).toHaveBeenCalledWith(
      'srv_new',
      expect.objectContaining({
        basePriceCents: 3000,
      }),
    );
    expect(created.type).toBe('service');
  });

  it('creates a bundle and syncs bundle components', async () => {
    await createCatalogEntry(testSession, {
      name: 'Travel Capsule Kit',
      sku: 'BND-TRV-01',
      type: 'bundle',
      category: 'Bundles & Kits',
      unit: 'kit',
      costBasis: 55,
      unitPrice: 150,
      reorderPoint: 10,
      status: 'Active',
      bundleAssembly: 'virtual',
      bundleComponents: [{ itemId: 'item_1', quantity: 2 }],
    });

    expect(mockSdk.pricing.setBundleComponents).toHaveBeenCalledWith('item_new', {
      components: [{ componentItemId: 'item_1', quantity: 2, sortOrder: 0 }],
    });
  });

  it('returns null when detail endpoint responds 404', async () => {
    mockSdk.items.getItem.mockRejectedValueOnce(
      new ScaceApiError({
        envelope: {
          statusCode: 404,
          error: 'Not Found',
          code: 'NOT_FOUND',
          message: 'Not found',
          requestId: null,
          sentryEventId: null,
          timestamp: new Date().toISOString(),
          path: '/api/v1/items/missing_id',
        },
      }),
    );
    const result = await fetchCatalogItemDetail(testSession, 'missing_id');
    expect(result).toBeNull();
  });

  it('updates, archives, and restores catalog entries with optimistic locking', async () => {
    const baseDetail = await fetchCatalogItemDetail(testSession, 'item_1');
    expect(baseDetail?.item.id).toBe('item_1');
    if (!baseDetail) throw new Error('Expected detail');

    await updateCatalogEntry(testSession, baseDetail.item, {
      name: 'Updated Wool Coat',
      unitPrice: 260,
      reason: 'Season repricing',
    });
    expect(mockSdk.items.updateItem).toHaveBeenCalledWith(
      'item_1',
      expect.objectContaining({
        name: 'Updated Wool Coat',
        salePriceCents: 26000,
        expectedVersion: 2,
      }),
    );

    await updateCatalogEntry(testSession, baseDetail.item, {
      status: 'Archived',
      reason: 'Archive test',
    });
    expect(mockSdk.items.archiveItem).toHaveBeenCalledWith('item_1', { reason: 'Archive test' });

    const archivedItem = { ...baseDetail.item, status: 'Archived' as const };
    await updateCatalogEntry(testSession, archivedItem, {
      status: 'Active',
      reason: 'Restore test',
    });
    expect(mockSdk.items.restoreItem).toHaveBeenCalledWith('item_1', {
      status: 'ACTIVE',
      reason: 'Restore test',
    });
  });

  it('duplicates an entry as Draft', async () => {
    const detail = await fetchCatalogItemDetail(testSession, 'item_1');
    if (!detail) throw new Error('Expected detail');

    await duplicateCatalogEntry(testSession, detail.item);
    expect(mockSdk.items.createItem).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Obsidian Wool Coat (Copy)',
        status: 'DRAFT',
      }),
    );
  });

  it('adds volume pricing tier and variant matrix entries cleanly', async () => {
    const detail = await fetchCatalogItemDetail(testSession, 'item_1');
    if (!detail) throw new Error('Expected detail');

    await addCatalogPricingTier(testSession, detail.item, {
      tierName: 'Regional 50+',
      minQty: 50,
      unitPrice: 155,
    });
    expect(mockSdk.pricing.createPriceRule).toHaveBeenCalledWith(
      'pb_default',
      expect.objectContaining({
        itemId: 'item_1',
        pricingModel: 'VOLUME',
        tiers: [expect.objectContaining({ minQuantity: 50, unitPriceCents: 15500 })],
      }),
    );

    await addCatalogVariant(testSession, detail.item, {
      name: 'Slate / M',
      size: 'M',
      color: 'Slate',
      skuSuffix: 'SLT-M',
      initialQty: 25,
      locationId: 'loc_1',
    });
    expect(mockSdk.variants.promoteToTemplate).toHaveBeenCalled();
    expect(mockSdk.variants.createVariant).toHaveBeenCalledWith(
      'item_1',
      expect.objectContaining({
        sku: 'COAT-OBS-01-SLT-M',
      }),
    );
    expect(mockSdk.inventory.adjustStock).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: 'var_item_1',
        locationId: 'loc_1',
        quantityDelta: 25,
      }),
    );
  });

  it('adjusts branch inventory balance', async () => {
    const res = await adjustCatalogBranchStock(testSession, {
      itemId: 'item_1',
      locationId: 'loc_1',
      quantityDelta: 25,
      reason: 'Restock',
    });
    expect(mockSdk.inventory.adjustStock).toHaveBeenCalledWith({
      itemId: 'item_1',
      locationId: 'loc_1',
      quantityDelta: 25,
      reason: 'Restock',
    });
    expect(res.onHandQty).toBe(100);
  });

  it('generates and validates catalog SKUs matching backend rules', () => {
    expect(generateCatalogSku('physical', 'Cashmere Ribbed Beanie', 'ab12')).toBe(
      'ITM-CASH-RIBB-AB12',
    );
    expect(generateCatalogSku('service', 'Express Hemming', '99zx')).toBe('SRV-EXPR-HEMM-99ZX');
    expect(generateCatalogSku('bundle', 'Gift Box', 'q7')).toBe('BND-GIFT-BOX-Q700');
    expect(generateCatalogSku('raw_material', undefined, 'k1m2')).toBe('RAW-K1M2');

    expect(isValidCatalogSku('COAT-001.A_B')).toBe(true);
    expect(isValidCatalogSku('')).toBe(false);
    expect(isValidCatalogSku('BAD SKU WITH SPACE')).toBe(false);
    expect(isValidCatalogSku('A'.repeat(65))).toBe(false);
  });

  it('clears optional metadata fields when patched with null and toggles bundle trackInventory', async () => {
    const baseDetail = await fetchCatalogItemDetail(testSession, 'item_1');
    if (!baseDetail) throw new Error('Expected detail');

    const withMeta = {
      ...baseDetail.item,
      metadata: {
        erp: {
          barcode: '123456789012',
          brand: 'Scace Studio',
          wholesalePrice: 180,
          supplierId: 'sup_1',
        },
      },
    };

    await updateCatalogEntry(testSession, withMeta, {
      sku: 'COAT-NEW-02',
      barcode: null,
      brand: null,
      wholesalePrice: null,
      supplierId: null,
      description: null,
    });

    const callPayload = mockSdk.items.updateItem.mock.calls.at(-1)?.[1] as Record<string, unknown>;
    expect(callPayload.sku).toBe('COAT-NEW-02');
    expect(callPayload.description).toBeNull();
    const erpMeta = (callPayload.metadata as { erp: Record<string, unknown> }).erp;
    expect(erpMeta.barcode).toBeUndefined();
    expect(erpMeta.brand).toBeUndefined();
    expect(erpMeta.wholesalePrice).toBeUndefined();
    expect(erpMeta.supplierId).toBeUndefined();

    await expect(
      updateCatalogEntry(testSession, withMeta, { sku: 'INVALID SKU!' }),
    ).rejects.toThrow(/SKU may only contain/i);

    const bundleItem = {
      ...withMeta,
      type: 'bundle' as const,
      bundleAssembly: 'virtual' as const,
    };
    await updateCatalogEntry(testSession, bundleItem, {
      bundleAssembly: 'physical',
    });
    expect(mockSdk.items.updateItem).toHaveBeenLastCalledWith(
      'item_1',
      expect.objectContaining({ trackInventory: true }),
    );
  });
});
