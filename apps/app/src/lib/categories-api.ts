import type { AuthSession } from '@/lib/auth';
import { getApiErrorMessage, updateCatalogEntry } from '@/lib/catalog-api';
import type { CatalogItem, ItemType } from '@/types/erp';

export type CatalogCategoryScope = 'ALL' | 'PHYSICAL' | 'SERVICE' | 'BUNDLE' | 'RAW_MATERIAL';

export interface CatalogCategoryRecord {
  id: string;
  name: string;
  code: string;
  description: string;
  scope: CatalogCategoryScope;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogCategoryWithStats extends CatalogCategoryRecord {
  itemCount: number;
  serviceCount: number;
  bundleCount: number;
  rawMaterialCount: number;
  totalCount: number;
  isDiscovered: boolean;
  matchingItems: CatalogItem[];
}

export const CATEGORY_SCOPE_LABELS: Record<CatalogCategoryScope, string> = {
  ALL: 'All Types',
  PHYSICAL: 'Physical Items',
  SERVICE: 'Services',
  BUNDLE: 'Bundles / Kits',
  RAW_MATERIAL: 'Raw Materials',
};

const SEED_TIMESTAMP = '2026-01-01T00:00:00.000Z';

export const DEFAULT_CATALOG_CATEGORIES: CatalogCategoryRecord[] = [
  {
    id: 'cat_apparel',
    name: 'Apparel',
    code: 'APPAREL',
    description: 'Core garments, outerwear, and seasonal clothing lines.',
    scope: 'PHYSICAL',
    isActive: true,
    sortOrder: 0,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'cat_textiles_bags',
    name: 'Textiles & Bags',
    code: 'TEXTILES_BAGS',
    description: 'Totes, woven accessories, scarves, and soft goods.',
    scope: 'PHYSICAL',
    isActive: true,
    sortOrder: 1,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'cat_textiles_raw',
    name: 'Textiles & Raw Materials',
    code: 'RAW_TEXTILES',
    description: 'Bolts, fabrics, trims, hardware, and production inputs.',
    scope: 'RAW_MATERIAL',
    isActive: true,
    sortOrder: 2,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'cat_homeware',
    name: 'Homeware & Lighting',
    code: 'HOMEWARE_LIGHTING',
    description: 'Objects, ceramics, decor, and tabletop fixtures.',
    scope: 'PHYSICAL',
    isActive: true,
    sortOrder: 3,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'cat_footwear',
    name: 'Footwear',
    code: 'FOOTWEAR',
    description: 'Boots, leather shoes, sneakers, and footwear care.',
    scope: 'PHYSICAL',
    isActive: true,
    sortOrder: 4,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'cat_fulfillment_services',
    name: 'Fulfillment Services',
    code: 'FULFILLMENT_SRV',
    description: 'Tailoring, monogramming, rush handling, and billable SLAs.',
    scope: 'SERVICE',
    isActive: true,
    sortOrder: 5,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'cat_bundles',
    name: 'Bundles & Kits',
    code: 'BUNDLES_KITS',
    description: 'Virtual or pre-packed merchandising sets and gift kits.',
    scope: 'BUNDLE',
    isActive: true,
    sortOrder: 6,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
];

function getStorageKey(orgId: string): string {
  return `scace-erp-catalog-categories-${orgId}`;
}

function makeCategoryId(): string {
  return `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeCategoryCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_{2,}/g, '_')
    .slice(0, 32);
}

function normalizeCategoryName(name: string): string {
  return name.trim().toLowerCase();
}

function isValidScope(value: unknown): value is CatalogCategoryScope {
  return (
    value === 'ALL' ||
    value === 'PHYSICAL' ||
    value === 'SERVICE' ||
    value === 'BUNDLE' ||
    value === 'RAW_MATERIAL'
  );
}

export function readConfiguredCategories(orgId?: string): CatalogCategoryRecord[] {
  if (typeof window === 'undefined' || !orgId) {
    return DEFAULT_CATALOG_CATEGORIES.map((c) => ({ ...c }));
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(orgId));
    if (!raw) {
      return DEFAULT_CATALOG_CATEGORIES.map((c) => ({ ...c }));
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return DEFAULT_CATALOG_CATEGORIES.map((c) => ({ ...c }));
    }
    const normalized: CatalogCategoryRecord[] = [];
    for (const [index, entry] of parsed.entries()) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Partial<CatalogCategoryRecord>;
      const name = typeof rec.name === 'string' ? rec.name.trim() : '';
      if (!name) continue;
      normalized.push({
        id: typeof rec.id === 'string' && rec.id.trim() ? rec.id : makeCategoryId(),
        name,
        code:
          typeof rec.code === 'string' && rec.code.trim()
            ? sanitizeCategoryCode(rec.code)
            : sanitizeCategoryCode(name),
        description: typeof rec.description === 'string' ? rec.description : '',
        scope: isValidScope(rec.scope) ? rec.scope : 'ALL',
        isActive: typeof rec.isActive === 'boolean' ? rec.isActive : true,
        sortOrder: typeof rec.sortOrder === 'number' ? rec.sortOrder : index,
        createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : SEED_TIMESTAMP,
        updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : SEED_TIMESTAMP,
      });
    }
    return normalized.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  } catch {
    return DEFAULT_CATALOG_CATEGORIES.map((c) => ({ ...c }));
  }
}

export function saveConfiguredCategories(
  orgId: string,
  categories: CatalogCategoryRecord[],
): CatalogCategoryRecord[] {
  const sorted = [...categories]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((cat, index) => ({ ...cat, sortOrder: index }));
  if (typeof window !== 'undefined' && orgId) {
    window.localStorage.setItem(getStorageKey(orgId), JSON.stringify(sorted));
  }
  return sorted;
}

export function upsertCatalogCategory(
  orgId: string,
  input: {
    id?: string;
    name: string;
    code?: string;
    description?: string;
    scope: CatalogCategoryScope;
    isActive?: boolean;
  },
): { categories: CatalogCategoryRecord[]; saved: CatalogCategoryRecord; previousName?: string } {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Category name is required.');
  }
  const code = sanitizeCategoryCode(input.code?.trim() || name);
  if (!code) {
    throw new Error('Category code must contain letters or numbers.');
  }

  const current = readConfiguredCategories(orgId);
  const now = new Date().toISOString();
  const normalizedTarget = normalizeCategoryName(name);

  const duplicate = current.find(
    (c) => normalizeCategoryName(c.name) === normalizedTarget && c.id !== input.id,
  );
  if (duplicate) {
    throw new Error(`A category named "${duplicate.name}" already exists.`);
  }

  const existingIndex = input.id ? current.findIndex((c) => c.id === input.id) : -1;
  if (existingIndex >= 0) {
    const previous = current[existingIndex];
    const saved: CatalogCategoryRecord = {
      ...previous,
      name,
      code,
      description: input.description?.trim() ?? '',
      scope: input.scope,
      isActive: input.isActive ?? previous.isActive,
      updatedAt: now,
    };
    const next = [...current];
    next[existingIndex] = saved;
    return {
      categories: saveConfiguredCategories(orgId, next),
      saved,
      previousName: previous.name,
    };
  }

  const saved: CatalogCategoryRecord = {
    id: makeCategoryId(),
    name,
    code,
    description: input.description?.trim() ?? '',
    scope: input.scope,
    isActive: input.isActive ?? true,
    sortOrder: current.length,
    createdAt: now,
    updatedAt: now,
  };
  return {
    categories: saveConfiguredCategories(orgId, [...current, saved]),
    saved,
  };
}

export function toggleCatalogCategoryActive(
  orgId: string,
  categoryId: string,
  isActive: boolean,
): CatalogCategoryRecord[] {
  const current = readConfiguredCategories(orgId);
  const now = new Date().toISOString();
  const next = current.map((cat) =>
    cat.id === categoryId ? { ...cat, isActive, updatedAt: now } : cat,
  );
  return saveConfiguredCategories(orgId, next);
}

export function deleteCatalogCategory(orgId: string, categoryId: string): CatalogCategoryRecord[] {
  const current = readConfiguredCategories(orgId);
  const next = current.filter((cat) => cat.id !== categoryId);
  return saveConfiguredCategories(orgId, next);
}

export function resetCatalogCategories(orgId: string): CatalogCategoryRecord[] {
  return saveConfiguredCategories(
    orgId,
    DEFAULT_CATALOG_CATEGORIES.map((c) => ({ ...c })),
  );
}

export function mergeCategoriesWithItems(
  configured: CatalogCategoryRecord[],
  items: CatalogItem[],
): CatalogCategoryWithStats[] {
  const bucketMap = new Map<string, CatalogItem[]>();
  const displayNameMap = new Map<string, string>();

  for (const item of items) {
    const rawCat = item.category?.trim();
    if (!rawCat) continue;
    const key = normalizeCategoryName(rawCat);
    const list = bucketMap.get(key) ?? [];
    list.push(item);
    bucketMap.set(key, list);
    if (!displayNameMap.has(key)) {
      displayNameMap.set(key, rawCat);
    }
  }

  const matchedKeys = new Set<string>();
  const buildStats = (
    cat: CatalogCategoryRecord,
    isDiscovered: boolean,
  ): CatalogCategoryWithStats => {
    const key = normalizeCategoryName(cat.name);
    matchedKeys.add(key);
    const matchingItems = bucketMap.get(key) ?? [];
    let itemCount = 0;
    let serviceCount = 0;
    let bundleCount = 0;
    let rawMaterialCount = 0;
    for (const item of matchingItems) {
      if (item.type === 'service') serviceCount += 1;
      else if (item.type === 'bundle') bundleCount += 1;
      else if (item.type === 'raw_material') rawMaterialCount += 1;
      else itemCount += 1;
    }
    return {
      ...cat,
      itemCount,
      serviceCount,
      bundleCount,
      rawMaterialCount,
      totalCount: matchingItems.length,
      isDiscovered,
      matchingItems,
    };
  };

  const results = configured.map((cat) => buildStats(cat, false));

  let discoveredOrder = configured.length;
  for (const [key, matchingItems] of bucketMap.entries()) {
    if (matchedKeys.has(key)) continue;
    const name = displayNameMap.get(key) ?? key;
    const inferredScope: CatalogCategoryScope = matchingItems.every((i) => i.type === 'service')
      ? 'SERVICE'
      : matchingItems.every((i) => i.type === 'bundle')
        ? 'BUNDLE'
        : matchingItems.every((i) => i.type === 'raw_material')
          ? 'RAW_MATERIAL'
          : matchingItems.every((i) => i.type === 'physical')
            ? 'PHYSICAL'
            : 'ALL';
    results.push(
      buildStats(
        {
          id: `discovered_${sanitizeCategoryCode(name) || discoveredOrder}`,
          name,
          code: sanitizeCategoryCode(name) || `CAT_${discoveredOrder + 1}`,
          description: 'Discovered on existing catalog entries. Save to configure permanently.',
          scope: inferredScope,
          isActive: true,
          sortOrder: discoveredOrder,
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
        },
        true,
      ),
    );
    discoveredOrder += 1;
  }

  return results;
}

function scopeMatchesItemType(scope: CatalogCategoryScope, itemType?: ItemType): boolean {
  if (!itemType || scope === 'ALL') return true;
  if (itemType === 'physical') return scope === 'PHYSICAL';
  if (itemType === 'service') return scope === 'SERVICE';
  if (itemType === 'bundle') return scope === 'BUNDLE';
  if (itemType === 'raw_material') return scope === 'RAW_MATERIAL';
  return true;
}

export function getCategoryOptionNames(
  orgId: string | undefined,
  items: CatalogItem[] = [],
  itemType?: ItemType,
): string[] {
  const configured = readConfiguredCategories(orgId);
  const seen = new Set<string>();
  const names: string[] = [];

  const pushUnique = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    const key = normalizeCategoryName(trimmed);
    if (seen.has(key)) return;
    seen.add(key);
    names.push(trimmed);
  };

  for (const cat of configured) {
    if (!cat.isActive) continue;
    if (itemType && !scopeMatchesItemType(cat.scope, itemType)) continue;
    pushUnique(cat.name);
  }

  // Fallback so the selector is never empty for a specific item type
  if (itemType && names.length === 0) {
    for (const cat of configured) {
      if (cat.isActive) pushUnique(cat.name);
    }
  }

  for (const item of items) {
    if (itemType && item.type !== itemType) continue;
    if (item.category) pushUnique(item.category);
  }

  return names;
}

export async function reassignItemsCategory(
  session: AuthSession | null,
  itemsToUpdate: CatalogItem[],
  targetCategoryName: string,
): Promise<{
  updated: number;
  failed: Array<{ id: string; sku: string; message: string }>;
}> {
  const trimmedTarget = targetCategoryName.trim();
  if (!trimmedTarget) {
    throw new Error('Target category name is required.');
  }

  let updated = 0;
  const failed: Array<{ id: string; sku: string; message: string }> = [];

  for (const item of itemsToUpdate) {
    if (normalizeCategoryName(item.category) === normalizeCategoryName(trimmedTarget)) {
      continue;
    }
    try {
      await updateCatalogEntry(session, item, { category: trimmedTarget });
      updated += 1;
    } catch (err) {
      failed.push({
        id: item.id,
        sku: item.sku,
        message: getApiErrorMessage(err, `Failed to update ${item.sku}.`),
      });
    }
  }

  return { updated, failed };
}
