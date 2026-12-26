import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '@/lib/auth';
import * as catalogApi from '@/lib/catalog-api';
import {
  DEFAULT_CATALOG_CATEGORIES,
  deleteCatalogCategory,
  getCategoryOptionNames,
  mergeCategoriesWithItems,
  readConfiguredCategories,
  reassignItemsCategory,
  resetCatalogCategories,
  sanitizeCategoryCode,
  toggleCatalogCategoryActive,
  upsertCatalogCategory,
} from '@/lib/categories-api';
import type { CatalogItem } from '@/types/erp';

const mockSession = {
  user: { id: 'usr_1', name: 'Operator', email: 'op@scace.test', role: 'admin' },
  tokens: {
    accessToken: 'tok_live',
    expiresAt: Date.now() + 3600_000,
    tokenType: 'Bearer',
    scope: 'openid',
  },
  organization: { id: 'org_cat_test', name: 'Scace Test', slug: 'scace-test' },
  organizations: [{ id: 'org_cat_test', name: 'Scace Test', slug: 'scace-test' }],
  apiBaseUrl: 'https://api.scace.test',
  authPortalUrl: 'https://auth.scace.test',
} as AuthSession;

function makeItem(overrides: Partial<CatalogItem>): CatalogItem {
  return {
    id: overrides.id ?? 'itm_1',
    sku: overrides.sku ?? 'SKU-1',
    name: overrides.name ?? 'Test Item',
    type: overrides.type ?? 'physical',
    itemUsage: overrides.itemUsage ?? 'sellable',
    variantKind: 'STANDARD',
    currency: 'USD',
    version: 1,
    category: overrides.category ?? 'Apparel',
    unit: 'unit',
    costBasis: 10,
    unitPrice: 30,
    reorderPoint: 5,
    leadTimeDays: 7,
    supplierId: '',
    status: 'Active',
    description: '',
    stockByBranch: {},
    variants: [],
    pricingTiers: [],
  };
}

describe('categories-api', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('sanitizes category codes cleanly', () => {
    expect(sanitizeCategoryCode('outerwear & coats!')).toBe('OUTERWEAR_COATS');
    expect(sanitizeCategoryCode('  __seasonal--2026__ ')).toBe('SEASONAL--2026');
  });

  it('seeds defaults and supports create, rename, duplicate check, toggle, delete, and reset', () => {
    const orgId = 'org_cat_test';
    expect(readConfiguredCategories(orgId).length).toBe(DEFAULT_CATALOG_CATEGORIES.length);

    const created = upsertCatalogCategory(orgId, {
      name: 'Outerwear',
      description: 'Coats and rain shells',
      scope: 'PHYSICAL',
    });
    expect(created.saved.code).toBe('OUTERWEAR');
    expect(readConfiguredCategories(orgId).some((c) => c.name === 'Outerwear')).toBe(true);

    expect(() =>
      upsertCatalogCategory(orgId, {
        name: 'outerwear',
        scope: 'PHYSICAL',
      }),
    ).toThrow(/already exists/i);

    const renamed = upsertCatalogCategory(orgId, {
      id: created.saved.id,
      name: 'Seasonal Outerwear',
      code: 'SEASONAL_OUTER',
      description: 'Updated',
      scope: 'ALL',
    });
    expect(renamed.previousName).toBe('Outerwear');
    expect(renamed.saved.name).toBe('Seasonal Outerwear');

    const archived = toggleCatalogCategoryActive(orgId, created.saved.id, false);
    expect(archived.find((c) => c.id === created.saved.id)?.isActive).toBe(false);

    const deleted = deleteCatalogCategory(orgId, created.saved.id);
    expect(deleted.some((c) => c.id === created.saved.id)).toBe(false);

    upsertCatalogCategory(orgId, { name: 'Custom Temp', scope: 'ALL' });
    const reset = resetCatalogCategories(orgId);
    expect(reset.length).toBe(DEFAULT_CATALOG_CATEGORIES.length);
  });

  it('merges configured categories with live catalog items and surfaces discovered ones', () => {
    const configured = readConfiguredCategories('org_cat_test');
    const items = [
      makeItem({ id: 'i1', sku: 'A-1', category: 'apparel', type: 'physical' }),
      makeItem({ id: 'i2', sku: 'S-1', category: 'Fulfillment Services', type: 'service' }),
      makeItem({ id: 'i3', sku: 'L-1', category: 'Limited Drops', type: 'bundle' }),
    ];

    const merged = mergeCategoriesWithItems(configured, items);
    const apparel = merged.find((c) => c.name === 'Apparel');
    expect(apparel?.itemCount).toBe(1);
    expect(apparel?.isDiscovered).toBe(false);

    const discovered = merged.find((c) => c.name === 'Limited Drops');
    expect(discovered?.isDiscovered).toBe(true);
    expect(discovered?.bundleCount).toBe(1);
    expect(discovered?.scope).toBe('BUNDLE');
  });

  it('filters category option names by scope and active state', () => {
    const orgId = 'org_cat_test';
    const created = upsertCatalogCategory(orgId, {
      name: 'Archived Line',
      scope: 'PHYSICAL',
      isActive: false,
    });
    expect(created.saved.isActive).toBe(false);

    const serviceNames = getCategoryOptionNames(orgId, [], 'service');
    expect(serviceNames).toContain('Fulfillment Services');
    expect(serviceNames).not.toContain('Apparel');
    expect(serviceNames).not.toContain('Archived Line');
  });

  it('reassigns matching catalog items via updateCatalogEntry', async () => {
    const updateSpy = vi
      .spyOn(catalogApi, 'updateCatalogEntry')
      .mockImplementation(async (_session, item, patch) => ({
        ...item,
        category: patch.category ?? item.category,
      }));

    const items = [
      makeItem({ id: 'i1', sku: 'A-1', category: 'Apparel' }),
      makeItem({ id: 'i2', sku: 'A-2', category: 'Outerwear' }),
    ];

    const result = await reassignItemsCategory(mockSession, items, 'Outerwear');
    expect(result.updated).toBe(1);
    expect(result.failed).toHaveLength(0);
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledWith(mockSession, items[0], { category: 'Outerwear' });
  });
});
