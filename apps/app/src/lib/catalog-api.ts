import { isScaceApiError, type ScaceSdk } from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { calculateItemMarginPct } from '@/lib/erp-logic';
import type {
  Branch,
  CatalogItem,
  ItemChannelFlags,
  ItemFulfillmentRules,
  ItemStatus,
  ItemType,
  ItemUsage,
  ItemVariant,
  PricingTier,
  Supplier,
} from '@/types/erp';

type ApiItemRecord = Awaited<ReturnType<ScaceSdk['items']['listItems']>>['items'][number];
type ApiItemDetail = Awaited<ReturnType<ScaceSdk['items']['getItem']>>;
type ApiItemCreated = Awaited<ReturnType<ScaceSdk['items']['createItem']>>['item'];
type ApiPricingOptions = Awaited<ReturnType<ScaceSdk['pricing']['getItemPricingOptions']>>;
type ApiLocation = Awaited<ReturnType<ScaceSdk['locations']['listLocations']>>['items'][number];
type ApiSupplier = Awaited<ReturnType<ScaceSdk['suppliers']['listSuppliers']>>['items'][number];
type ApiBalance = Awaited<ReturnType<ScaceSdk['inventory']['listBalances']>>['items'][number];
type ApiRevision = Awaited<ReturnType<ScaceSdk['items']['listItemHistory']>>['revisions'][number];
type ApiTemplateDetail = Awaited<ReturnType<ScaceSdk['variants']['getTemplate']>>['template'];

interface ErpItemMetadata {
  category?: string;
  barcode?: string;
  brand?: string;
  supplierId?: string;
  wholesalePrice?: number;
  leadTimeDays?: number;
  taxClass?: string;
  glRevenueAccount?: string;
  glCogsAccount?: string;
  glAssetAccount?: string;
  billingModel?: string;
  serviceDurationMins?: number;
  slaTier?: string;
  serviceConfig?: {
    requiredRole: string;
    hubBranchId: string;
    surchargeWeekendPct?: number;
  };
  bundleAssembly?: 'virtual' | 'physical';
  channelFlags?: ItemChannelFlags;
  fulfillmentRules?: ItemFulfillmentRules;
  itemUsage?: ItemUsage;
}

export interface CatalogListData {
  items: CatalogItem[];
  branches: Branch[];
  suppliers: Supplier[];
}

export interface CatalogItemDetailData {
  item: CatalogItem;
  branches: Branch[];
  suppliers: Supplier[];
  relatedItems: CatalogItem[];
}

export interface CreateCatalogEntryInput {
  name: string;
  sku?: string;
  barcode?: string;
  brand?: string;
  type: ItemType;
  category: string;
  unit: string;
  costBasis: number;
  unitPrice: number;
  wholesalePrice?: number;
  reorderPoint: number;
  targetStockQty?: number | null;
  trackExpiry?: boolean;
  shelfLifeDays?: number | null;
  expiryWarningDays?: number | null;
  expiryCriticalDays?: number | null;
  lotAllocationStrategy?: 'FEFO' | 'FIFO';
  leadTimeDays?: number;
  supplierId?: string;
  status: 'Active' | 'Draft';
  taxClass?: string;
  kraTaxCode?: 'A' | 'B' | 'C' | 'D' | 'E';
  kraItemClassCode?: string | null;
  kraItemTypeCode?: string | null;
  kraPackagingUnitCode?: string | null;
  kraQuantityUnitCode?: string | null;
  kraOriginNationCode?: string | null;
  glRevenueAccount?: string;
  glCogsAccount?: string;
  billingModel?: string;
  description?: string;
  initialBranchId?: string;
  initialQty?: number;
  channelFlags?: ItemChannelFlags;
  fulfillmentRules?: ItemFulfillmentRules;
  serviceDurationMins?: number;
  slaTier?: string;
  serviceConfig?: {
    requiredRole: string;
    hubBranchId: string;
  };
  bundleComponents?: { itemId: string; quantity: number }[];
  bundleAssembly?: 'virtual' | 'physical';
  currency?: string;
}

export interface UpdateCatalogEntryPatch {
  name?: string;
  sku?: string;
  description?: string | null;
  category?: string;
  barcode?: string | null;
  brand?: string | null;
  supplierId?: string | null;
  unit?: string;
  unitPrice?: number;
  costBasis?: number;
  wholesalePrice?: number | null;
  reorderPoint?: number;
  targetStockQty?: number | null;
  trackExpiry?: boolean;
  shelfLifeDays?: number | null;
  expiryWarningDays?: number | null;
  expiryCriticalDays?: number | null;
  lotAllocationStrategy?: 'FEFO' | 'FIFO';
  leadTimeDays?: number;
  status?: ItemStatus;
  taxClass?: string;
  kraTaxCode?: 'A' | 'B' | 'C' | 'D' | 'E';
  kraItemClassCode?: string | null;
  kraItemTypeCode?: string | null;
  kraPackagingUnitCode?: string | null;
  kraQuantityUnitCode?: string | null;
  kraOriginNationCode?: string | null;
  glRevenueAccount?: string;
  glCogsAccount?: string;
  billingModel?: string;
  serviceDurationMins?: number;
  slaTier?: string;
  serviceConfig?: {
    requiredRole: string;
    hubBranchId: string;
  };
  bundleAssembly?: 'virtual' | 'physical';
  bundleComponents?: { itemId: string; quantity: number }[];
  channelFlags?: ItemChannelFlags;
  fulfillmentRules?: ItemFulfillmentRules;
  reason?: string;
}

export const CATALOG_SKU_PATTERN = /^[A-Za-z0-9._-]+$/;

export function isValidCatalogSku(sku: string): boolean {
  const trimmed = sku.trim();
  return trimmed.length >= 1 && trimmed.length <= 64 && CATALOG_SKU_PATTERN.test(trimmed);
}

export function getCatalogSkuPrefix(type: ItemType): string {
  if (type === 'service') return 'SRV';
  if (type === 'bundle') return 'BND';
  if (type === 'raw_material') return 'RAW';
  return 'ITM';
}

export function generateCatalogSku(type: ItemType, name?: string, uniqueSeed?: string): string {
  const prefix = getCatalogSkuPrefix(type);
  const tokens = (name ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.slice(0, 4));
  const suffix = (uniqueSeed ?? Math.random().toString(36).slice(2, 6))
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6)
    .padEnd(4, '0');
  return [prefix, ...tokens, suffix].join('-').slice(0, 64);
}

export function getApiErrorMessage(err: unknown, fallback = 'Operation failed'): string {
  if (isScaceApiError(err)) {
    const issues = err.issues ?? [];
    const issueDetails =
      issues.length > 0
        ? issues
            .map((issue) => (issue.path ? `${issue.path}: ${issue.message}` : issue.message))
            .join('; ')
        : '';
    return issueDetails ? `${err.message} (${issueDetails})` : err.message || fallback;
  }
  if (err instanceof Error) {
    return err.message || fallback;
  }
  return fallback;
}

function centsToDollars(cents: number | null | undefined): number {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

function dollarsToCents(amount: number | null | undefined): number {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return 0;
  return Math.max(0, Math.round(amount * 100));
}

function requireClientForOrganization(session: AuthSession | null): {
  sdk: ScaceSdk;
  organizationId: string;
} {
  if (!isSessionAuthenticated(session) || !session) {
    throw new Error('Authentication required. Please sign in to Scace ERP.');
  }
  const organizationId = session.organization?.id;
  if (!organizationId) {
    throw new Error('No active organization selected. Select or join an organization first.');
  }
  return {
    sdk: createAuthenticatedScaceClient(session),
    organizationId,
  };
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function extractErpMeta(metadata: unknown): ErpItemMetadata {
  if (!isPlainRecord(metadata)) return {};
  const erpRaw = metadata.erp;
  if (!isPlainRecord(erpRaw)) return {};
  return erpRaw as unknown as ErpItemMetadata;
}

function cleanUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      out[key] = val;
    }
  }
  return out;
}

type NullableErpMetaPatch = {
  [K in keyof ErpItemMetadata]?: ErpItemMetadata[K] | null;
};

function mergeErpMetadata(
  existingMetadata: unknown,
  erpPatch: NullableErpMetaPatch,
): Record<string, unknown> {
  const base = isPlainRecord(existingMetadata) ? { ...existingMetadata } : {};
  const nextErp: Record<string, unknown> = { ...extractErpMeta(existingMetadata) };
  for (const [key, val] of Object.entries(erpPatch)) {
    if (val === undefined) continue;
    if (val === null) {
      delete nextErp[key];
    } else {
      nextErp[key] = val;
    }
  }
  return {
    ...base,
    erp: cleanUndefined(nextErp),
  };
}

function mapApiTypeToErp(
  apiType: 'CONSUMABLE' | 'MERCH' | 'RAW_MATERIAL' | 'SELLABLE' | 'SERVICE',
  isBundle: boolean,
): ItemType {
  if (apiType === 'SERVICE') return 'service';
  if (apiType === 'RAW_MATERIAL') return 'raw_material';
  if (isBundle) return 'bundle';
  return 'physical';
}

function mapErpTypeToApi(
  erpType: ItemType,
  bundleAssembly?: 'virtual' | 'physical',
): {
  type: 'CONSUMABLE' | 'MERCH' | 'RAW_MATERIAL' | 'SELLABLE' | 'SERVICE';
  isBundle: boolean;
  trackInventory: boolean;
} {
  if (erpType === 'service') {
    return { type: 'SERVICE', isBundle: false, trackInventory: false };
  }
  if (erpType === 'raw_material') {
    return { type: 'RAW_MATERIAL', isBundle: false, trackInventory: true };
  }
  if (erpType === 'bundle') {
    return {
      type: 'SELLABLE',
      isBundle: true,
      trackInventory: bundleAssembly === 'physical',
    };
  }
  return { type: 'SELLABLE', isBundle: false, trackInventory: true };
}

function mapApiStatusToErp(status: 'ACTIVE' | 'ARCHIVED' | 'DRAFT'): ItemStatus {
  if (status === 'DRAFT') return 'Draft';
  if (status === 'ARCHIVED') return 'Archived';
  return 'Active';
}

export function mapLocationToBranch(loc: ApiLocation): Branch {
  const erpMeta =
    isPlainRecord(loc.metadata) && isPlainRecord(loc.metadata.erp) ? loc.metadata.erp : {};
  const baseType = loc.type === 'WAREHOUSE' ? 'Hub' : 'Retail';
  const subtype = erpMeta.facilitySubtype;
  const resolvedType =
    subtype === 'Hub' || subtype === 'Flagship' || subtype === 'Retail'
      ? loc.type === 'WAREHOUSE'
        ? 'Hub'
        : subtype === 'Hub'
          ? 'Retail'
          : subtype
      : baseType;
  const capacityTotal =
    typeof erpMeta.capacityTotal === 'number' &&
    Number.isFinite(erpMeta.capacityTotal) &&
    erpMeta.capacityTotal > 0
      ? Math.round(erpMeta.capacityTotal)
      : 1000;

  return {
    id: loc.id,
    code: loc.code,
    name: loc.name,
    type: resolvedType,
    city: loc.city ?? '',
    state: loc.state ?? '',
    address: loc.addressLine1 ?? '',
    managerId: typeof erpMeta.managerStaffId === 'string' ? erpMeta.managerStaffId : '',
    capacityUsed: 0,
    capacityTotal,
    status: loc.status === 'ACTIVE' ? 'Operational' : 'Maintenance',
    zones: Array.isArray(erpMeta.zones) ? (erpMeta.zones as unknown as Branch['zones']) : [],
    operatingHours: typeof erpMeta.operatingHours === 'string' ? erpMeta.operatingHours : undefined,
    defaultReceivingZone:
      typeof erpMeta.defaultReceivingZone === 'string' ? erpMeta.defaultReceivingZone : undefined,
    capacityAlertThreshold:
      typeof erpMeta.capacityAlertThreshold === 'number'
        ? erpMeta.capacityAlertThreshold
        : undefined,
    allowInterBranchTransfers:
      typeof erpMeta.allowInterBranchTransfers === 'boolean'
        ? erpMeta.allowInterBranchTransfers
        : undefined,
    autoLowStockAlerts:
      typeof erpMeta.autoLowStockAlerts === 'boolean' ? erpMeta.autoLowStockAlerts : undefined,
  };
}

export function mapApiSupplierToErp(sup: ApiSupplier): Supplier {
  const erpRaw =
    isPlainRecord(sup.metadata) && isPlainRecord(sup.metadata.erp) ? sup.metadata.erp : {};
  const category =
    typeof erpRaw.category === 'string' && erpRaw.category.trim()
      ? erpRaw.category.trim()
      : 'General Supplier';
  const contactName =
    typeof erpRaw.contactName === 'string' && erpRaw.contactName.trim()
      ? erpRaw.contactName.trim()
      : sup.name;
  const rating =
    typeof erpRaw.rating === 'number' && Number.isFinite(erpRaw.rating) ? erpRaw.rating : 4.8;
  const onTimeRate =
    typeof erpRaw.onTimeRate === 'number' && Number.isFinite(erpRaw.onTimeRate)
      ? erpRaw.onTimeRate
      : 96;

  return {
    id: sup.id,
    code: sup.code,
    name: sup.name,
    category,
    contactName,
    email: sup.email ?? '',
    phone: sup.phone ?? '',
    leadTimeDays: sup.leadTimeDays ?? 7,
    rating,
    onTimeRate,
    status:
      sup.status === 'ACTIVE' ? 'Active' : sup.status === 'INACTIVE' ? 'Pending Review' : 'Blocked',
    city: sup.city ?? '',
    address: sup.addressLine1 ?? undefined,
    website: sup.website ?? undefined,
    taxId: sup.taxId ?? undefined,
    paymentTerms: `Net ${sup.paymentTermsDays ?? 30}`,
    primaryBranchId:
      typeof erpRaw.primaryBranchId === 'string' ? erpRaw.primaryBranchId : undefined,
  };
}

function mapPricingOptionsToTiers(
  basePriceCents: number,
  costPriceCents: number,
  wholesalePrice: number | undefined,
  pricingOptions?: ApiPricingOptions,
): PricingTier[] {
  const unitPrice = centsToDollars(basePriceCents);
  const costBasis = centsToDollars(costPriceCents);

  const tiers: PricingTier[] = [
    {
      id: 'tier-base',
      tierName: 'Retail Standard',
      minQty: 1,
      unitPrice,
      marginPct: calculateItemMarginPct(costBasis, unitPrice),
      source: 'base',
    },
  ];

  const rules = [
    ...(pricingOptions?.priceRules ?? []),
    ...(pricingOptions?.inheritedPriceRules ?? []),
  ];

  for (const rule of rules) {
    if (!rule.isActive) continue;
    if (rule.tiers && rule.tiers.length > 0) {
      const sorted = [...rule.tiers].sort((a, b) => a.minQuantity - b.minQuantity);
      for (const tier of sorted) {
        const tierPrice =
          tier.unitPriceCents !== null && tier.unitPriceCents !== undefined
            ? centsToDollars(tier.unitPriceCents)
            : tier.discountBps !== null && tier.discountBps !== undefined
              ? Math.round(unitPrice * (1 - tier.discountBps / 10000) * 100) / 100
              : centsToDollars(rule.baseUnitPriceCents);
        tiers.push({
          id: tier.id,
          tierName: `${rule.name} (${tier.minQuantity}+)`,
          minQty: tier.minQuantity,
          unitPrice: tierPrice,
          marginPct: calculateItemMarginPct(costBasis, tierPrice),
          ruleId: rule.id,
          priceBookId: rule.priceBookId,
          source: 'rule',
        });
      }
    } else if (rule.pricingModel === 'FLAT' || rule.baseUnitPriceCents > 0) {
      const rulePrice = centsToDollars(rule.baseUnitPriceCents);
      tiers.push({
        id: rule.id,
        tierName: rule.name,
        minQty: Math.max(1, rule.minQuantity || 1),
        unitPrice: rulePrice,
        marginPct: calculateItemMarginPct(costBasis, rulePrice),
        ruleId: rule.id,
        priceBookId: rule.priceBookId,
        source: 'rule',
      });
    }
  }

  for (const plan of pricingOptions?.servicePlans ?? []) {
    if (!plan.isActive) continue;
    const planPrice = centsToDollars(plan.basePriceCents);
    tiers.push({
      id: plan.id,
      tierName: plan.name,
      minQty: Math.max(1, plan.includedUnits),
      unitPrice: planPrice,
      marginPct: calculateItemMarginPct(costBasis, planPrice),
      source: 'plan',
    });
  }

  if (
    wholesalePrice &&
    wholesalePrice > 0 &&
    !tiers.some((t) => t.source === 'rule' && Math.abs(t.unitPrice - wholesalePrice) < 0.01)
  ) {
    tiers.push({
      id: 'tier-wholesale-meta',
      tierName: 'Wholesale B2B',
      minQty: 20,
      unitPrice: wholesalePrice,
      marginPct: calculateItemMarginPct(costBasis, wholesalePrice),
      source: 'wholesale',
    });
  }

  return tiers;
}

function mapVariantEntry(
  variant: {
    id: string;
    sku: string;
    name: string;
    salePriceCents: number;
    salePriceOverrideCents?: number | null;
    variantAttributes: Array<{
      option: { code: string; displayType: unknown; name: string };
      optionValue: { code: string; label: string };
    }>;
    stockBalances?: Array<{ locationId: string; onHandQty: number }>;
  },
  parentSku: string,
  parentSalePriceCents: number,
  balancesByItemId?: Map<string, Record<string, number>>,
): ItemVariant {
  const attrs = variant.variantAttributes ?? [];
  const sizeAttr = attrs.find(
    (a) => a.option.displayType === 'SIZE' || a.option.code.toUpperCase() === 'SIZE',
  );
  const colorAttr = attrs.find(
    (a) => a.option.displayType === 'COLOR' || a.option.code.toUpperCase() === 'COLOR',
  );

  const skuSuffix = variant.sku.startsWith(`${parentSku}-`)
    ? variant.sku.slice(parentSku.length + 1)
    : variant.sku;

  let stockQty = 0;
  if (variant.stockBalances && variant.stockBalances.length > 0) {
    stockQty = variant.stockBalances.reduce((acc, b) => acc + b.onHandQty, 0);
  } else if (balancesByItemId) {
    const map = balancesByItemId.get(variant.id) ?? {};
    stockQty = Object.values(map).reduce((acc, q) => acc + q, 0);
  }

  const effectiveCents = variant.salePriceOverrideCents ?? variant.salePriceCents;
  const priceDelta = Math.round(effectiveCents - parentSalePriceCents) / 100;

  return {
    id: variant.id,
    skuSuffix,
    name: variant.name,
    size: sizeAttr?.optionValue.label ?? 'Standard',
    color: colorAttr?.optionValue.label ?? 'Default',
    stockQty,
    priceDelta,
  };
}

function mapRevisionsToUpdates(revisions: ApiRevision[] | undefined): CatalogItem['recentUpdates'] {
  if (!revisions || revisions.length === 0) return undefined;
  return revisions.map((rev) => ({
    id: rev.id,
    summary: rev.reason
      ? `${rev.action} (v${rev.version}) · ${rev.reason}`
      : `${rev.action} (v${rev.version})`,
    actor: rev.actorUserId ?? 'System',
    timestamp: rev.createdAt,
  }));
}

function mapApiItemToCatalogItem(
  apiItem: ApiItemRecord | ApiItemDetail | ApiItemCreated,
  context?: {
    stockByBranch?: Record<string, number>;
    variants?: ItemVariant[];
    pricingOptions?: ApiPricingOptions;
    revisions?: ApiRevision[];
    fallbackSupplierId?: string;
  },
): CatalogItem {
  const erpMeta = extractErpMeta(apiItem.metadata);
  const erpType = mapApiTypeToErp(apiItem.type, apiItem.isBundle);
  const saleCents =
    context?.pricingOptions?.effectivePricing?.salePriceCents ?? apiItem.salePriceCents;
  const costCents =
    context?.pricingOptions?.effectivePricing?.costPriceCents ?? apiItem.costPriceCents;

  const bundleComponents = context?.pricingOptions?.bundleComponents?.map((c) => ({
    itemId: c.componentItemId,
    quantity: c.quantity,
  }));

  const defaultCategory =
    erpType === 'service'
      ? 'Fulfillment Services'
      : erpType === 'bundle'
        ? 'Bundles & Kits'
        : erpType === 'raw_material'
          ? 'Textiles & Raw Materials'
          : 'Apparel';

  const pricingTiers = mapPricingOptionsToTiers(
    saleCents,
    costCents,
    erpMeta.wholesalePrice,
    context?.pricingOptions,
  );

  const wholesaleFromTier = pricingTiers.find(
    (t) => t.source === 'rule' || t.source === 'wholesale' || t.minQty >= 10,
  )?.unitPrice;

  return {
    id: apiItem.id,
    sku: apiItem.sku,
    barcode: erpMeta.barcode,
    brand: erpMeta.brand,
    name: apiItem.name,
    type: erpType,
    itemUsage:
      erpMeta.itemUsage ??
      (erpType === 'service'
        ? 'non-stocked'
        : erpType === 'raw_material'
          ? 'raw-material'
          : 'sellable'),
    variantKind: apiItem.variantKind,
    parentItemId: apiItem.parentItemId,
    currency: apiItem.currency,
    version: apiItem.version,
    metadata: isPlainRecord(apiItem.metadata) ? apiItem.metadata : null,
    category: erpMeta.category || defaultCategory,
    unit: apiItem.unitOfMeasure || (erpType === 'service' ? 'service' : 'unit'),
    costBasis: centsToDollars(costCents),
    unitPrice: centsToDollars(saleCents),
    wholesalePrice: erpMeta.wholesalePrice ?? wholesaleFromTier,
    reorderPoint: apiItem.reorderPoint ?? 0,
    targetStockQty: (apiItem as { targetStockQty?: number | null }).targetStockQty ?? null,
    trackExpiry: Boolean((apiItem as { trackExpiry?: boolean }).trackExpiry),
    shelfLifeDays: (apiItem as { shelfLifeDays?: number | null }).shelfLifeDays ?? null,
    expiryWarningDays: (apiItem as { expiryWarningDays?: number | null }).expiryWarningDays ?? null,
    expiryCriticalDays:
      (apiItem as { expiryCriticalDays?: number | null }).expiryCriticalDays ?? null,
    lotAllocationStrategy:
      (apiItem as { lotAllocationStrategy?: 'FEFO' | 'FIFO' }).lotAllocationStrategy ?? 'FEFO',
    leadTimeDays: erpMeta.leadTimeDays ?? 10,
    supplierId: erpMeta.supplierId ?? context?.fallbackSupplierId ?? '',
    status: mapApiStatusToErp(apiItem.status),
    description: apiItem.description ?? '',
    taxClass: erpMeta.taxClass ?? (erpType === 'service' ? 'Services Tax' : 'Standard Tax'),
    kraTaxCode:
      ((apiItem as { kraTaxCode?: CatalogItem['kraTaxCode'] }).kraTaxCode as
        | CatalogItem['kraTaxCode']
        | undefined) ?? 'B',
    kraItemClassCode: (apiItem as { kraItemClassCode?: string | null }).kraItemClassCode ?? null,
    kraItemTypeCode: (apiItem as { kraItemTypeCode?: string | null }).kraItemTypeCode ?? null,
    kraPackagingUnitCode:
      (apiItem as { kraPackagingUnitCode?: string | null }).kraPackagingUnitCode ?? null,
    kraQuantityUnitCode:
      (apiItem as { kraQuantityUnitCode?: string | null }).kraQuantityUnitCode ?? null,
    kraOriginNationCode:
      (apiItem as { kraOriginNationCode?: string | null }).kraOriginNationCode ?? null,
    kraRegisteredItemCode:
      (apiItem as { kraRegisteredItemCode?: string | null }).kraRegisteredItemCode ?? null,
    kraLastSyncedAt: (apiItem as { kraLastSyncedAt?: string | null }).kraLastSyncedAt ?? null,
    kraLastSyncError: (apiItem as { kraLastSyncError?: string | null }).kraLastSyncError ?? null,
    glRevenueAccount:
      erpMeta.glRevenueAccount ??
      (erpType === 'service' ? '4050 · Value-Add Services Revenue' : '4010 · Merchandise Revenue'),
    glCogsAccount: erpMeta.glCogsAccount ?? '5010 · Cost of Goods',
    glAssetAccount: erpMeta.glAssetAccount,
    billingModel: erpMeta.billingModel ?? (erpType === 'service' ? 'Per Job' : 'Per Unit'),
    stockByBranch: context?.stockByBranch ?? {},
    variants: context?.variants ?? [],
    pricingTiers,
    bundleComponents,
    bundleAssembly: erpMeta.bundleAssembly ?? (erpType === 'bundle' ? 'virtual' : undefined),
    serviceDurationMins: erpMeta.serviceDurationMins ?? (erpType === 'service' ? 45 : undefined),
    slaTier: erpMeta.slaTier ?? (erpType === 'service' ? 'Same-Day Flagship SLA' : undefined),
    serviceConfig: erpMeta.serviceConfig,
    channelFlags: erpMeta.channelFlags
      ? {
          ...erpMeta.channelFlags,
          posCheckout:
            erpType === 'raw_material'
              ? Boolean(
                  erpMeta.channelFlags.posCheckout &&
                    erpMeta.fulfillmentRules?.hideFromPos !== true &&
                    (apiItem as { visibleInPos?: boolean }).visibleInPos !== false,
                )
              : erpMeta.channelFlags.posCheckout,
        }
      : {
          posCheckout:
            erpType === 'raw_material'
              ? false
              : (apiItem as { visibleInPos?: boolean }).visibleInPos !== false,
          b2bPortal: true,
          trackSerialLot: false,
          allowBackorder: apiItem.allowNegativeStock,
        },
    fulfillmentRules: erpMeta.fulfillmentRules,
    recentUpdates: mapRevisionsToUpdates(context?.revisions),
  };
}

export function mapCatalogItem(
  apiItem: ApiItemRecord | ApiItemDetail | ApiItemCreated,
  stockByItem: Record<string, Record<string, number>> = {},
): CatalogItem {
  return mapApiItemToCatalogItem(apiItem, {
    stockByBranch: stockByItem[apiItem.id] ?? {},
  });
}

async function listAllItems(
  sdk: ScaceSdk,
  query?: Omit<Parameters<ScaceSdk['items']['listItems']>[0], 'cursor' | 'limit'>,
): Promise<ApiItemRecord[]> {
  const all: ApiItemRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.items.listItems({
      ...query,
      includeTemplates: 'true',
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 20);
  return all;
}

async function listAllLocations(sdk: ScaceSdk): Promise<ApiLocation[]> {
  const all: ApiLocation[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.locations.listLocations({
      status: 'ACTIVE',
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 10);
  return all;
}

async function listAllSuppliers(sdk: ScaceSdk): Promise<ApiSupplier[]> {
  const all: ApiSupplier[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.suppliers.listSuppliers({
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 10);
  return all;
}

async function listAllBalances(sdk: ScaceSdk, itemId?: string): Promise<ApiBalance[]> {
  const all: ApiBalance[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.inventory.listBalances({
      itemId,
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 20);
  return all;
}

function buildBalancesMap(balances: ApiBalance[]): Map<string, Record<string, number>> {
  const map = new Map<string, Record<string, number>>();
  for (const bal of balances) {
    const existing = map.get(bal.itemId) ?? {};
    existing[bal.locationId] = (existing[bal.locationId] ?? 0) + bal.onHandQty;
    map.set(bal.itemId, existing);
  }
  return map;
}

export async function fetchCatalogListData(session: AuthSession | null): Promise<CatalogListData> {
  const { sdk } = requireClientForOrganization(session);

  const [rawItems, rawLocations, rawSuppliers, rawBalances] = await Promise.all([
    listAllItems(sdk),
    listAllLocations(sdk),
    listAllSuppliers(sdk),
    listAllBalances(sdk),
  ]);

  const branches = rawLocations.map(mapLocationToBranch);
  const suppliers = rawSuppliers.map(mapApiSupplierToErp);
  const balancesByItem = buildBalancesMap(rawBalances);
  const fallbackSupplierId = suppliers[0]?.id ?? '';

  const variantsByParentId = new Map<string, ApiItemRecord[]>();
  const topLevelItems: ApiItemRecord[] = [];

  for (const record of rawItems) {
    if (record.variantKind === 'VARIANT' && record.parentItemId) {
      const list = variantsByParentId.get(record.parentItemId) ?? [];
      list.push(record);
      variantsByParentId.set(record.parentItemId, list);
    } else {
      topLevelItems.push(record);
    }
  }

  const items = topLevelItems.map((record) => {
    const childVariants = variantsByParentId.get(record.id) ?? [];
    const mappedVariants = childVariants.map((v) =>
      mapVariantEntry(v, record.sku, record.salePriceCents, balancesByItem),
    );

    const directStock = balancesByItem.get(record.id) ?? {};
    let stockByBranch = directStock;
    if (record.variantKind === 'TEMPLATE' && childVariants.length > 0) {
      const aggregated: Record<string, number> = { ...directStock };
      for (const child of childVariants) {
        const childBal = balancesByItem.get(child.id) ?? {};
        for (const [locId, qty] of Object.entries(childBal)) {
          aggregated[locId] = (aggregated[locId] ?? 0) + qty;
        }
      }
      stockByBranch = aggregated;
    }

    return mapApiItemToCatalogItem(record, {
      stockByBranch,
      variants: mappedVariants,
      fallbackSupplierId,
    });
  });

  return { items, branches, suppliers };
}

export async function fetchCatalogReferenceData(session: AuthSession | null): Promise<{
  branches: Branch[];
  suppliers: Supplier[];
  items: CatalogItem[];
}> {
  return fetchCatalogListData(session);
}

export async function fetchCatalogItemDetail(
  session: AuthSession | null,
  itemId: string,
): Promise<CatalogItemDetailData | null> {
  const { sdk } = requireClientForOrganization(session);

  let apiItem: ApiItemDetail;
  try {
    apiItem = await sdk.items.getItem(itemId);
  } catch (err) {
    if (isScaceApiError(err) && err.statusCode === 404) {
      return null;
    }
    throw err;
  }

  const [
    pricingOptions,
    itemBalances,
    historyRes,
    rawLocations,
    rawSuppliers,
    catalogItems,
    templateDetail,
  ] = await Promise.all([
    sdk.pricing.getItemPricingOptions(itemId).catch(() => undefined),
    listAllBalances(sdk, itemId).catch(() => []),
    sdk.items.listItemHistory(itemId, { limit: 20 }).catch(() => ({ revisions: [] })),
    listAllLocations(sdk),
    listAllSuppliers(sdk),
    listAllItems(sdk),
    apiItem.variantKind === 'TEMPLATE'
      ? sdk.variants
          .getTemplate(itemId)
          .then((res) => res.template)
          .catch(() => undefined)
      : Promise.resolve(undefined),
  ]);

  const branches = rawLocations.map(mapLocationToBranch);
  const suppliers = rawSuppliers.map(mapApiSupplierToErp);
  const fallbackSupplierId = suppliers[0]?.id ?? '';

  const stockByBranch: Record<string, number> = {};
  for (const bal of itemBalances) {
    stockByBranch[bal.locationId] = (stockByBranch[bal.locationId] ?? 0) + bal.onHandQty;
  }

  let mappedVariants: ItemVariant[] = [];
  if (templateDetail && templateDetail.variants.length > 0) {
    mappedVariants = templateDetail.variants.map((v) =>
      mapVariantEntry(v, apiItem.sku, apiItem.salePriceCents),
    );
    for (const v of templateDetail.variants) {
      for (const bal of v.stockBalances) {
        stockByBranch[bal.locationId] = (stockByBranch[bal.locationId] ?? 0) + bal.onHandQty;
      }
    }
  }

  const mappedItem = mapApiItemToCatalogItem(apiItem, {
    stockByBranch,
    variants: mappedVariants,
    pricingOptions,
    revisions: historyRes.revisions,
    fallbackSupplierId,
  });

  const relatedItems = catalogItems
    .filter((candidate) => candidate.variantKind !== 'VARIANT' && candidate.id !== itemId)
    .map((candidate) => mapApiItemToCatalogItem(candidate, { fallbackSupplierId }));

  return {
    item: mappedItem,
    branches,
    suppliers,
    relatedItems,
  };
}

async function ensureDefaultSalesPriceBookId(sdk: ScaceSdk, currency: string): Promise<string> {
  const existing = await sdk.pricing.listPriceBooks({
    direction: 'SALES',
    isActive: 'true',
  });
  const defaultBook = existing.items.find((b) => b.isDefault) ?? existing.items[0];
  if (defaultBook) {
    return defaultBook.id;
  }

  const createdBook = await sdk.pricing.createPriceBook({
    code: 'STANDARD-SALES',
    name: 'Standard Sales Price Book',
    direction: 'SALES',
    currency: currency || 'USD',
    isDefault: true,
    isActive: true,
  });
  return createdBook.id;
}

export async function createCatalogEntry(
  session: AuthSession | null,
  input: CreateCatalogEntryInput,
): Promise<CatalogItem> {
  const { sdk } = requireClientForOrganization(session);
  const name = input.name.trim();
  if (!name) {
    throw new Error('Catalog entry name is required.');
  }

  const sku = (input.sku?.trim() || generateCatalogSku(input.type, name)).toUpperCase();
  if (!isValidCatalogSku(sku)) {
    throw new Error('SKU may only contain letters, numbers, dots, underscores, and hyphens.');
  }

  const apiShape = mapErpTypeToApi(input.type, input.bundleAssembly);
  const itemUsage: ItemUsage =
    input.type === 'service'
      ? 'non-stocked'
      : input.type === 'raw_material'
        ? 'raw-material'
        : 'sellable';

  const isRawMaterial = input.type === 'raw_material';
  const rawMaterialSellable =
    isRawMaterial &&
    input.channelFlags?.posCheckout === true &&
    input.fulfillmentRules?.hideFromPos !== true;
  const resolvedVisibleInPos = isRawMaterial
    ? rawMaterialSellable
    : input.channelFlags?.posCheckout !== false;
  const normalizedChannelFlags = input.channelFlags
    ? {
        ...input.channelFlags,
        posCheckout: isRawMaterial ? rawMaterialSellable : input.channelFlags.posCheckout,
      }
    : isRawMaterial
      ? {
          posCheckout: false,
          b2bPortal: false,
          trackSerialLot: false,
          allowBackorder: false,
        }
      : undefined;
  const normalizedFulfillmentRules: ItemFulfillmentRules | undefined = isRawMaterial
    ? {
        requireWorkOrderNotes: input.fulfillmentRules?.requireWorkOrderNotes ?? false,
        allowBundleInclusion: input.fulfillmentRules?.allowBundleInclusion ?? false,
        autoDeductBom: input.fulfillmentRules?.autoDeductBom ?? true,
        lowStockPoAlert: input.fulfillmentRules?.lowStockPoAlert ?? true,
        hideFromPos: !rawMaterialSellable,
      }
    : input.fulfillmentRules;

  const metadata = mergeErpMetadata(null, {
    category: input.category,
    barcode: input.barcode?.trim() || undefined,
    brand: input.brand?.trim() || undefined,
    supplierId: input.supplierId || undefined,
    wholesalePrice:
      input.wholesalePrice && input.wholesalePrice > 0 ? input.wholesalePrice : undefined,
    leadTimeDays: input.leadTimeDays,
    taxClass: input.taxClass,
    glRevenueAccount: input.glRevenueAccount,
    glCogsAccount: input.glCogsAccount,
    billingModel: input.billingModel,
    serviceDurationMins: input.type === 'service' ? input.serviceDurationMins : undefined,
    slaTier: input.type === 'service' ? input.slaTier : undefined,
    serviceConfig: input.type === 'service' ? input.serviceConfig : undefined,
    bundleAssembly: input.type === 'bundle' ? (input.bundleAssembly ?? 'virtual') : undefined,
    channelFlags: normalizedChannelFlags,
    fulfillmentRules: normalizedFulfillmentRules,
    itemUsage,
  });

  const created = await sdk.items.createItem({
    sku,
    name,
    description: input.description?.trim() || null,
    type: apiShape.type,
    status: input.status === 'Draft' ? 'DRAFT' : 'ACTIVE',
    unitOfMeasure: input.type === 'service' ? 'service' : input.unit.trim() || 'unit',
    currency: input.currency || 'USD',
    salePriceCents: dollarsToCents(input.unitPrice),
    costPriceCents: dollarsToCents(input.costBasis),
    trackInventory: apiShape.trackInventory,
    allowNegativeStock: apiShape.trackInventory
      ? Boolean(normalizedChannelFlags?.allowBackorder)
      : false,
    reorderPoint: apiShape.trackInventory ? Math.max(0, Math.round(input.reorderPoint)) : null,
    ...(apiShape.trackInventory && input.targetStockQty !== undefined
      ? { targetStockQty: input.targetStockQty }
      : {}),
    ...(apiShape.trackInventory && input.trackExpiry !== undefined
      ? { trackExpiry: input.trackExpiry }
      : {}),
    ...(apiShape.trackInventory && input.shelfLifeDays !== undefined
      ? { shelfLifeDays: input.shelfLifeDays }
      : {}),
    ...(apiShape.trackInventory && input.expiryWarningDays !== undefined
      ? { expiryWarningDays: input.expiryWarningDays }
      : {}),
    ...(apiShape.trackInventory && input.expiryCriticalDays !== undefined
      ? { expiryCriticalDays: input.expiryCriticalDays }
      : {}),
    ...(apiShape.trackInventory && input.lotAllocationStrategy !== undefined
      ? { lotAllocationStrategy: input.lotAllocationStrategy }
      : {}),
    ...(input.kraTaxCode !== undefined ? { kraTaxCode: input.kraTaxCode } : {}),
    ...(input.kraItemClassCode !== undefined ? { kraItemClassCode: input.kraItemClassCode } : {}),
    ...(input.kraItemTypeCode !== undefined ? { kraItemTypeCode: input.kraItemTypeCode } : {}),
    ...(input.kraPackagingUnitCode !== undefined
      ? { kraPackagingUnitCode: input.kraPackagingUnitCode }
      : {}),
    ...(input.kraQuantityUnitCode !== undefined
      ? { kraQuantityUnitCode: input.kraQuantityUnitCode }
      : {}),
    ...(input.kraOriginNationCode !== undefined
      ? { kraOriginNationCode: input.kraOriginNationCode }
      : {}),
    isBundle: apiShape.isBundle,
    visibleInPos: resolvedVisibleInPos,
    variantKind: 'STANDARD',
    metadata,
    reason: 'Created via Scace ERP',
  } as Parameters<ScaceSdk['items']['createItem']>[0]);

  const createdId = created.item.id;
  const stockByBranch: Record<string, number> = {};

  if (input.type === 'bundle' && input.bundleComponents && input.bundleComponents.length > 0) {
    await sdk.pricing.setBundleComponents(createdId, {
      components: input.bundleComponents.map((comp, index) => ({
        componentItemId: comp.itemId,
        quantity: Math.max(1, Math.round(comp.quantity)),
        sortOrder: index,
      })),
    });
  }

  if (
    apiShape.trackInventory &&
    input.initialBranchId &&
    input.initialQty &&
    input.initialQty > 0
  ) {
    const qty = Math.round(input.initialQty);
    const adjusted = await sdk.inventory.adjustStock({
      itemId: createdId,
      locationId: input.initialBranchId,
      quantityDelta: qty,
      reason: 'Opening stock on catalog creation',
    });
    stockByBranch[input.initialBranchId] = adjusted.balance.onHandQty;
  }

  if (
    input.wholesalePrice &&
    input.wholesalePrice > 0 &&
    Math.abs(input.wholesalePrice - input.unitPrice) >= 0.01
  ) {
    try {
      if (input.type === 'service') {
        await sdk.pricing.createServicePlan(createdId, {
          code: `${sku}-B2B`,
          name: 'B2B Partner Rate',
          basePriceCents: dollarsToCents(input.wholesalePrice),
          includedUnits: 1,
          unitLabel: 'job',
          billingCycle: 'ONE_TIME',
          planType: 'MILESTONE',
        });
      } else {
        const priceBookId = await ensureDefaultSalesPriceBookId(sdk, created.item.currency);
        await sdk.pricing.createPriceRule(priceBookId, {
          itemId: createdId,
          name: 'Wholesale B2B',
          pricingModel: 'VOLUME',
          baseUnitPriceCents: dollarsToCents(input.unitPrice),
          tiers: [
            {
              minQuantity: 20,
              unitPriceCents: dollarsToCents(input.wholesalePrice),
              sortOrder: 0,
            },
          ],
        });
      }
    } catch (err) {
      console.warn('Could not persist default wholesale pricing tier:', err);
    }
  }

  return mapApiItemToCatalogItem(created.item, {
    stockByBranch,
    fallbackSupplierId: input.supplierId,
  });
}

export async function batchImportCatalogEntries(
  session: AuthSession | null,
  rows: Array<{
    sku: string;
    name: string;
    type: ItemType;
    category: string;
    costBasis: number;
    unitPrice: number;
  }>,
  defaults?: {
    supplierId?: string;
    initialBranchId?: string;
  },
): Promise<{
  created: CatalogItem[];
  errors: Array<{ sku: string; message: string }>;
}> {
  const created: CatalogItem[] = [];
  const errors: Array<{ sku: string; message: string }> = [];

  for (const row of rows) {
    try {
      const entry = await createCatalogEntry(session, {
        sku: row.sku,
        name: row.name,
        type: row.type,
        category: row.category,
        unit: row.type === 'service' ? 'service' : 'unit',
        costBasis: row.costBasis,
        unitPrice: row.unitPrice,
        reorderPoint: row.type === 'service' ? 0 : 20,
        supplierId: defaults?.supplierId,
        status: 'Active',
        description: `Imported catalog entry (${row.sku.toUpperCase()}).`,
        initialBranchId: defaults?.initialBranchId,
        initialQty: row.type === 'service' || row.type === 'bundle' ? 0 : 40,
      });
      created.push(entry);
    } catch (err) {
      errors.push({
        sku: row.sku,
        message: getApiErrorMessage(err, 'Failed to import row'),
      });
    }
  }

  return { created, errors };
}

export async function updateCatalogEntry(
  session: AuthSession | null,
  currentItem: CatalogItem,
  patch: UpdateCatalogEntryPatch,
): Promise<CatalogItem> {
  const { sdk } = requireClientForOrganization(session);

  const hasNonStatusEdits =
    patch.name !== undefined ||
    patch.sku !== undefined ||
    patch.description !== undefined ||
    patch.category !== undefined ||
    patch.barcode !== undefined ||
    patch.brand !== undefined ||
    patch.supplierId !== undefined ||
    patch.unit !== undefined ||
    patch.unitPrice !== undefined ||
    patch.costBasis !== undefined ||
    patch.wholesalePrice !== undefined ||
    patch.reorderPoint !== undefined ||
    patch.leadTimeDays !== undefined ||
    patch.taxClass !== undefined ||
    patch.kraTaxCode !== undefined ||
    patch.kraItemClassCode !== undefined ||
    patch.kraItemTypeCode !== undefined ||
    patch.kraPackagingUnitCode !== undefined ||
    patch.kraQuantityUnitCode !== undefined ||
    patch.kraOriginNationCode !== undefined ||
    patch.glRevenueAccount !== undefined ||
    patch.glCogsAccount !== undefined ||
    patch.billingModel !== undefined ||
    patch.serviceDurationMins !== undefined ||
    patch.slaTier !== undefined ||
    patch.serviceConfig !== undefined ||
    patch.bundleAssembly !== undefined ||
    patch.channelFlags !== undefined ||
    patch.fulfillmentRules !== undefined;

  let expectedVersion = currentItem.version;
  let workingStatus = currentItem.status;

  if (
    currentItem.status === 'Archived' &&
    (patch.status === 'Active' || patch.status === 'Draft')
  ) {
    const restored = await sdk.items.restoreItem(currentItem.id, {
      status: patch.status === 'Draft' ? 'DRAFT' : 'ACTIVE',
      reason: patch.reason ?? 'Restored in Scace ERP',
    });
    expectedVersion = restored.item.version;
    workingStatus = mapApiStatusToErp(restored.item.status);
  } else if (
    currentItem.status === 'Archived' &&
    patch.status !== 'Active' &&
    patch.status !== 'Draft' &&
    hasNonStatusEdits
  ) {
    throw new Error('Restore this archived catalog item to Active or Draft before editing fields.');
  }

  if (
    hasNonStatusEdits ||
    (patch.status && patch.status !== 'Archived' && patch.status !== workingStatus)
  ) {
    const isService = currentItem.type === 'service';
    const isVirtualBundle =
      currentItem.type === 'bundle' &&
      (patch.bundleAssembly ?? currentItem.bundleAssembly ?? 'virtual') === 'virtual';
    const trackInventory = !isService && !isVirtualBundle && currentItem.variantKind !== 'TEMPLATE';

    if (patch.sku !== undefined && !isValidCatalogSku(patch.sku)) {
      throw new Error('SKU may only contain letters, numbers, dots, underscores, and hyphens.');
    }
    if (patch.name !== undefined && !patch.name.trim()) {
      throw new Error('Catalog entry name is required.');
    }

    const normalizedWholesale =
      patch.wholesalePrice === null
        ? null
        : patch.wholesalePrice !== undefined && patch.wholesalePrice > 0
          ? patch.wholesalePrice
          : undefined;

    const nextFulfillmentRules: ItemFulfillmentRules | undefined =
      currentItem.type === 'raw_material' && patch.channelFlags !== undefined
        ? {
            requireWorkOrderNotes:
              patch.fulfillmentRules?.requireWorkOrderNotes ??
              currentItem.fulfillmentRules?.requireWorkOrderNotes ??
              false,
            allowBundleInclusion:
              patch.fulfillmentRules?.allowBundleInclusion ??
              currentItem.fulfillmentRules?.allowBundleInclusion ??
              false,
            autoDeductBom:
              patch.fulfillmentRules?.autoDeductBom ??
              currentItem.fulfillmentRules?.autoDeductBom ??
              true,
            lowStockPoAlert:
              patch.fulfillmentRules?.lowStockPoAlert ??
              currentItem.fulfillmentRules?.lowStockPoAlert ??
              true,
            hideFromPos: !patch.channelFlags.posCheckout,
          }
        : patch.fulfillmentRules;

    const mergedMetadata = mergeErpMetadata(currentItem.metadata, {
      category: patch.category,
      barcode:
        patch.barcode === null
          ? null
          : patch.barcode !== undefined
            ? patch.barcode.trim() || null
            : undefined,
      brand:
        patch.brand === null
          ? null
          : patch.brand !== undefined
            ? patch.brand.trim() || null
            : undefined,
      supplierId:
        patch.supplierId === null
          ? null
          : patch.supplierId !== undefined
            ? patch.supplierId.trim() || null
            : undefined,
      wholesalePrice: normalizedWholesale,
      leadTimeDays: patch.leadTimeDays,
      taxClass: patch.taxClass,
      glRevenueAccount: patch.glRevenueAccount,
      glCogsAccount: patch.glCogsAccount,
      billingModel: patch.billingModel,
      serviceDurationMins: patch.serviceDurationMins,
      slaTier: patch.slaTier,
      serviceConfig: patch.serviceConfig,
      bundleAssembly: patch.bundleAssembly,
      channelFlags: patch.channelFlags,
      fulfillmentRules: nextFulfillmentRules,
    });

    const updatePayload: Parameters<ScaceSdk['items']['updateItem']>[1] = {
      name: patch.name?.trim() || undefined,
      sku: patch.sku?.trim().toUpperCase() || undefined,
      description:
        patch.description === null
          ? null
          : patch.description !== undefined
            ? patch.description.trim() || null
            : undefined,
      unitOfMeasure: patch.unit?.trim() || undefined,
      salePriceCents: patch.unitPrice !== undefined ? dollarsToCents(patch.unitPrice) : undefined,
      costPriceCents: patch.costBasis !== undefined ? dollarsToCents(patch.costBasis) : undefined,
      status: patch.status === 'Active' ? 'ACTIVE' : patch.status === 'Draft' ? 'DRAFT' : undefined,
      trackInventory:
        patch.bundleAssembly !== undefined && currentItem.type === 'bundle'
          ? trackInventory
          : undefined,
      reorderPoint:
        patch.reorderPoint !== undefined
          ? trackInventory
            ? Math.max(0, Math.round(patch.reorderPoint))
            : null
          : undefined,
      targetStockQty:
        patch.targetStockQty !== undefined
          ? trackInventory
            ? patch.targetStockQty
            : null
          : undefined,
      trackExpiry:
        patch.trackExpiry !== undefined ? (trackInventory ? patch.trackExpiry : false) : undefined,
      shelfLifeDays: patch.shelfLifeDays !== undefined ? patch.shelfLifeDays : undefined,
      expiryWarningDays:
        patch.expiryWarningDays !== undefined ? patch.expiryWarningDays : undefined,
      expiryCriticalDays:
        patch.expiryCriticalDays !== undefined ? patch.expiryCriticalDays : undefined,
      lotAllocationStrategy:
        patch.lotAllocationStrategy !== undefined ? patch.lotAllocationStrategy : undefined,
      allowNegativeStock:
        patch.channelFlags !== undefined
          ? trackInventory
            ? Boolean(patch.channelFlags.allowBackorder)
            : false
          : undefined,
      visibleInPos:
        patch.channelFlags !== undefined ? Boolean(patch.channelFlags.posCheckout) : undefined,
      ...(patch.kraTaxCode !== undefined ? { kraTaxCode: patch.kraTaxCode } : {}),
      ...(patch.kraItemClassCode !== undefined ? { kraItemClassCode: patch.kraItemClassCode } : {}),
      ...(patch.kraItemTypeCode !== undefined ? { kraItemTypeCode: patch.kraItemTypeCode } : {}),
      ...(patch.kraPackagingUnitCode !== undefined
        ? { kraPackagingUnitCode: patch.kraPackagingUnitCode }
        : {}),
      ...(patch.kraQuantityUnitCode !== undefined
        ? { kraQuantityUnitCode: patch.kraQuantityUnitCode }
        : {}),
      ...(patch.kraOriginNationCode !== undefined
        ? { kraOriginNationCode: patch.kraOriginNationCode }
        : {}),
      metadata: mergedMetadata,
      expectedVersion,
      reason: patch.reason ?? 'Updated in Scace ERP',
    } as Parameters<ScaceSdk['items']['updateItem']>[1];

    await sdk.items.updateItem(currentItem.id, updatePayload);
  }

  if (patch.bundleComponents !== undefined && currentItem.type === 'bundle') {
    await sdk.pricing.setBundleComponents(currentItem.id, {
      components: patch.bundleComponents.map((comp, index) => ({
        componentItemId: comp.itemId,
        quantity: Math.max(1, Math.round(comp.quantity)),
        sortOrder: index,
      })),
    });
  }

  if (patch.status === 'Archived' && workingStatus !== 'Archived') {
    await sdk.items.archiveItem(currentItem.id, {
      reason: patch.reason ?? 'Archived in Scace ERP',
    });
  }

  const refreshed = await fetchCatalogItemDetail(session, currentItem.id);
  if (!refreshed) {
    throw new Error('Updated item could not be reloaded.');
  }
  return refreshed.item;
}

export async function duplicateCatalogEntry(
  session: AuthSession | null,
  sourceItem: CatalogItem,
): Promise<CatalogItem> {
  const uniqueSuffix = Date.now().toString(36).slice(-4).toUpperCase();
  return createCatalogEntry(session, {
    name: `${sourceItem.name} (Copy)`,
    sku: `${sourceItem.sku}-COPY-${uniqueSuffix}`,
    barcode: sourceItem.barcode,
    brand: sourceItem.brand,
    type: sourceItem.type,
    category: sourceItem.category,
    unit: sourceItem.unit,
    costBasis: sourceItem.costBasis,
    unitPrice: sourceItem.unitPrice,
    wholesalePrice: sourceItem.wholesalePrice,
    reorderPoint: sourceItem.reorderPoint,
    leadTimeDays: sourceItem.leadTimeDays,
    supplierId: sourceItem.supplierId,
    status: 'Draft',
    taxClass: sourceItem.taxClass,
    kraTaxCode: sourceItem.kraTaxCode,
    kraItemClassCode: sourceItem.kraItemClassCode,
    kraItemTypeCode: sourceItem.kraItemTypeCode,
    kraPackagingUnitCode: sourceItem.kraPackagingUnitCode,
    kraQuantityUnitCode: sourceItem.kraQuantityUnitCode,
    kraOriginNationCode: sourceItem.kraOriginNationCode,
    glRevenueAccount: sourceItem.glRevenueAccount,
    glCogsAccount: sourceItem.glCogsAccount,
    billingModel: sourceItem.billingModel,
    description: sourceItem.description,
    channelFlags: sourceItem.channelFlags,
    fulfillmentRules: sourceItem.fulfillmentRules,
    serviceDurationMins: sourceItem.serviceDurationMins,
    slaTier: sourceItem.slaTier,
    serviceConfig: sourceItem.serviceConfig,
    bundleComponents: sourceItem.bundleComponents,
    bundleAssembly: sourceItem.bundleAssembly,
    currency: sourceItem.currency,
  });
}

export async function addCatalogPricingTier(
  session: AuthSession | null,
  item: CatalogItem,
  input: {
    tierName: string;
    minQty: number;
    unitPrice: number;
  },
): Promise<CatalogItemDetailData> {
  const { sdk } = requireClientForOrganization(session);
  const tierName = input.tierName.trim() || `Tier ${input.minQty}+`;
  const minQuantity = Math.max(1, Math.round(input.minQty));
  const unitPriceCents = dollarsToCents(input.unitPrice);

  if (item.type === 'service') {
    const planCode = `${item.sku}-PLAN-${Date.now().toString(36).toUpperCase().slice(-5)}`;
    await sdk.pricing.createServicePlan(item.id, {
      code: planCode,
      name: tierName,
      basePriceCents: unitPriceCents,
      includedUnits: minQuantity,
      unitLabel: 'job',
      billingCycle: 'ONE_TIME',
      planType: 'MILESTONE',
    });
  } else {
    const pricingOptions = await sdk.pricing.getItemPricingOptions(item.id);
    const existingVolumeRule = pricingOptions.priceRules.find(
      (rule) => rule.isActive && rule.pricingModel === 'VOLUME',
    );

    if (existingVolumeRule) {
      if (existingVolumeRule.tiers.some((t) => t.minQuantity === minQuantity)) {
        throw new Error(
          `A volume tier with minimum quantity ${minQuantity} already exists for ${item.sku}.`,
        );
      }

      const nextTiers = [
        ...existingVolumeRule.tiers.map((t) => ({
          minQuantity: t.minQuantity,
          maxQuantity: t.maxQuantity,
          unitPriceCents: t.unitPriceCents,
          discountBps: t.discountBps,
          sortOrder: t.sortOrder,
        })),
        {
          minQuantity,
          unitPriceCents,
          sortOrder: existingVolumeRule.tiers.length,
        },
      ]
        .sort((a, b) => a.minQuantity - b.minQuantity)
        .map((t, index) => ({ ...t, sortOrder: index }));

      await sdk.pricing.updatePriceRule(existingVolumeRule.id, {
        baseUnitPriceCents: dollarsToCents(item.unitPrice),
        tiers: nextTiers,
      });
    } else {
      const priceBookId = await ensureDefaultSalesPriceBookId(sdk, item.currency || 'USD');
      await sdk.pricing.createPriceRule(priceBookId, {
        itemId: item.id,
        name: tierName,
        pricingModel: 'VOLUME',
        baseUnitPriceCents: dollarsToCents(item.unitPrice),
        tiers: [
          {
            minQuantity,
            unitPriceCents,
            sortOrder: 0,
          },
        ],
      });
    }
  }

  const refreshed = await fetchCatalogItemDetail(session, item.id);
  if (!refreshed) {
    throw new Error('Could not reload item after adding pricing tier.');
  }
  return refreshed;
}

function sanitizeOptionCode(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

async function ensureVariantOptionWithValue(
  sdk: ScaceSdk,
  optionSpec: {
    code: string;
    name: string;
    displayType: 'SIZE' | 'COLOR';
    valueLabel: string;
  },
): Promise<{ optionId: string; optionCode: string; valueId: string; valueCode: string }> {
  const { options } = await sdk.variants.listOptions();
  const option = options.find(
    (o) => o.code.toUpperCase() === optionSpec.code || o.displayType === optionSpec.displayType,
  );

  const normalizedValCode = sanitizeOptionCode(optionSpec.valueLabel, 'STD');
  const label = optionSpec.valueLabel.trim() || normalizedValCode;

  if (!option) {
    const createdOpt = await sdk.variants.createOption({
      code: optionSpec.code,
      name: optionSpec.name,
      displayType: optionSpec.displayType,
      values: [
        {
          code: normalizedValCode,
          label,
        },
      ],
    });
    const createdVal = createdOpt.values[0];
    if (!createdVal) {
      throw new Error(`Failed to create option value for ${optionSpec.name}.`);
    }
    return {
      optionId: createdOpt.id,
      optionCode: createdOpt.code,
      valueId: createdVal.id,
      valueCode: createdVal.code,
    };
  }

  let value: { id: string; code: string } | undefined = option.values.find(
    (v) =>
      v.code.toUpperCase() === normalizedValCode || v.label.toLowerCase() === label.toLowerCase(),
  );

  if (!value) {
    const updatedOpt = await sdk.variants.addOptionValues(option.id, {
      values: [
        {
          code: normalizedValCode,
          label,
        },
      ],
    });
    value = updatedOpt.values.find((v) => v.code.toUpperCase() === normalizedValCode);
  }

  if (!value) {
    throw new Error(`Could not resolve option value "${label}" on ${option.name}.`);
  }

  return {
    optionId: option.id,
    optionCode: option.code,
    valueId: value.id,
    valueCode: value.code,
  };
}

export async function addCatalogVariant(
  session: AuthSession | null,
  item: CatalogItem,
  input: {
    name: string;
    size: string;
    color: string;
    skuSuffix?: string;
    initialQty?: number;
    locationId?: string;
  },
): Promise<CatalogItemDetailData> {
  const { sdk } = requireClientForOrganization(session);
  const variantName = input.name.trim();
  if (!variantName) {
    throw new Error('Variant configuration name is required.');
  }

  const sizeInfo = await ensureVariantOptionWithValue(sdk, {
    code: 'SIZE',
    name: 'Size',
    displayType: 'SIZE',
    valueLabel: input.size || 'Standard',
  });
  const colorInfo = await ensureVariantOptionWithValue(sdk, {
    code: 'COLOR',
    name: 'Color',
    displayType: 'COLOR',
    valueLabel: input.color || 'Default',
  });

  let templateOptions: ApiTemplateDetail['templateOptions'] = [];
  if (item.variantKind !== 'TEMPLATE') {
    const promoted = await sdk.variants.promoteToTemplate(item.id, {
      options: [
        { optionId: sizeInfo.optionId, sortOrder: 0 },
        { optionId: colorInfo.optionId, sortOrder: 1 },
      ],
      autoGenerateMatrix: false,
      reason: 'Promoted to template when adding variant in Scace ERP',
    });
    templateOptions = promoted.templateOptions as unknown as ApiTemplateDetail['templateOptions'];
  } else {
    const tplRes = await sdk.variants.getTemplate(item.id);
    templateOptions = tplRes.template.templateOptions;
  }

  const configuredIds = new Set(templateOptions.map((o) => o.optionId));
  if (
    templateOptions.length === 0 ||
    (!configuredIds.has(sizeInfo.optionId) && item.variants.length === 0) ||
    (!configuredIds.has(colorInfo.optionId) && item.variants.length === 0)
  ) {
    const configured = await sdk.variants.configureTemplateOptions(item.id, {
      options: [
        { optionId: sizeInfo.optionId, sortOrder: 0 },
        { optionId: colorInfo.optionId, sortOrder: 1 },
      ],
    });
    templateOptions = configured.templateOptions as unknown as ApiTemplateDetail['templateOptions'];
  }

  const attributes: Array<{ optionId: string; optionValueId: string }> = [];
  for (const tplOpt of templateOptions) {
    if (tplOpt.optionId === sizeInfo.optionId) {
      attributes.push({ optionId: sizeInfo.optionId, optionValueId: sizeInfo.valueId });
    } else if (tplOpt.optionId === colorInfo.optionId) {
      attributes.push({ optionId: colorInfo.optionId, optionValueId: colorInfo.valueId });
    } else {
      const fallbackAllowed = tplOpt.allowedValues[0]?.optionValue;
      if (fallbackAllowed && typeof fallbackAllowed.id === 'string') {
        attributes.push({ optionId: tplOpt.optionId, optionValueId: fallbackAllowed.id });
      }
    }
  }

  if (attributes.length === 0) {
    attributes.push(
      { optionId: sizeInfo.optionId, optionValueId: sizeInfo.valueId },
      { optionId: colorInfo.optionId, optionValueId: colorInfo.valueId },
    );
  }

  const suffix = sanitizeOptionCode(
    input.skuSuffix || `${colorInfo.valueCode}-${sizeInfo.valueCode}`,
    Date.now().toString(36).slice(-4).toUpperCase(),
  );
  const variantSku = `${item.sku}-${suffix}`;

  const createdVariant = await sdk.variants.createVariant(item.id, {
    sku: variantSku,
    name: `${item.name} — ${variantName}`,
    status: item.status === 'Draft' ? 'DRAFT' : 'ACTIVE',
    inheritParentPricing: true,
    attributes,
    reason: 'Added variant via Scace ERP',
  });

  if (input.initialQty && input.initialQty > 0 && input.locationId) {
    await sdk.inventory.adjustStock({
      itemId: createdVariant.id,
      locationId: input.locationId,
      quantityDelta: Math.round(input.initialQty),
      reason: 'Initial variant opening stock',
    });
  }

  const refreshed = await fetchCatalogItemDetail(session, item.id);
  if (!refreshed) {
    throw new Error('Could not reload template after creating variant.');
  }
  return refreshed;
}

export async function adjustCatalogBranchStock(
  session: AuthSession | null,
  input: {
    itemId: string;
    locationId: string;
    quantityDelta: number;
    reason: string;
  },
): Promise<{ locationId: string; onHandQty: number }> {
  const { sdk } = requireClientForOrganization(session);
  const delta = Math.round(input.quantityDelta);
  if (delta === 0) {
    throw new Error('Stock adjustment quantity delta must be non-zero.');
  }
  const res = await sdk.inventory.adjustStock({
    itemId: input.itemId,
    locationId: input.locationId,
    quantityDelta: delta,
    reason: input.reason || 'ERP branch quick adjust',
  });
  return {
    locationId: res.balance.locationId,
    onHandQty: res.balance.onHandQty,
  };
}
