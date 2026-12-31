import { type AuthSession, createAuthenticatedScaceClient } from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';

export { getApiErrorMessage };

export type VariantOptionDisplayType = 'SELECT' | 'COLOR' | 'SIZE' | 'TEXT';
export type VariantPriceSource = 'OVERRIDE' | 'DELTA_CALC' | 'INHERITED' | 'CUSTOM';
export type BulkPriceAdjustmentMode =
  'SET_FIXED' | 'FLAT_DELTA' | 'PERCENT_DELTA' | 'RESET_TO_DELTA_CALC';

export interface VariantOptionValueRecord {
  id: string;
  organizationId: string;
  optionId: string;
  code: string;
  label: string;
  swatchHex: string | null;
  priceDeltaCents: number;
  priceDeltaBps: number;
  costDeltaCents: number;
  costDeltaBps: number;
  weightDeltaGrams: number;
  sortOrder: number;
  isActive: boolean;
  metadata?: Record<string, unknown> | null;
  _count?: {
    templateOptionValues: number;
    variantAttributes: number;
  };
}

export interface VariantOptionRecord {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  displayType: VariantOptionDisplayType;
  sortOrder: number;
  isActive: boolean;
  metadata?: Record<string, unknown> | null;
  values: VariantOptionValueRecord[];
  _count?: {
    templateOptions: number;
    variantAttributes: number;
  };
}

export interface TemplateOptionAllowedValueRecord {
  id: string;
  optionValueId: string;
  priceDeltaCents: number | null;
  priceDeltaBps: number | null;
  costDeltaCents: number | null;
  costDeltaBps: number | null;
  weightDeltaGrams: number | null;
  sortOrder: number;
  optionValue: VariantOptionValueRecord;
}

export interface TemplateOptionRecord {
  id: string;
  templateItemId: string;
  optionId: string;
  sortOrder: number;
  option: VariantOptionRecord;
  allowedValues: TemplateOptionAllowedValueRecord[];
}

export interface VariantAttributeEntry {
  optionId: string;
  optionValueId: string;
  option: {
    id: string;
    code: string;
    name: string;
    displayType: VariantOptionDisplayType;
    sortOrder?: number;
  };
  optionValue: {
    id: string;
    code: string;
    label: string;
    swatchHex: string | null;
    priceDeltaCents?: number;
    priceDeltaBps?: number;
    costDeltaCents?: number;
    costDeltaBps?: number;
    weightDeltaGrams?: number;
    sortOrder?: number;
  };
}

export interface VariantAttributeDeltaBreakdown {
  optionId: string;
  optionValueId: string;
  optionCode?: string;
  optionName?: string;
  valueCode?: string;
  valueLabel?: string;
  swatchHex?: string | null;
  priceDeltaCents: number;
  priceDeltaBps: number;
  costDeltaCents: number;
  costDeltaBps: number;
  weightDeltaGrams: number;
  source: 'TEMPLATE_OVERRIDE' | 'OPTION_DEFAULT' | 'NONE';
}

export interface VariantPricingBreakdownRecord {
  inheritParentPricing: boolean;
  templateBaseSaleCents: number;
  templateBaseCostCents: number;
  templateBaseWeightGrams: number | null;
  saleFlatDeltaCents: number;
  saleBpsDelta: number;
  costFlatDeltaCents: number;
  costBpsDelta: number;
  weightDeltaGrams: number;
  calculatedSalePriceCents: number;
  calculatedCostPriceCents: number;
  calculatedWeightGrams: number | null;
  salePriceCents: number;
  costPriceCents: number;
  salePriceSource: VariantPriceSource;
  costPriceSource: VariantPriceSource;
  salePriceInherited: boolean;
  costPriceInherited: boolean;
  isOutOfSyncWithDeltas: boolean;
  attributeDeltas: VariantAttributeDeltaBreakdown[];
}

export interface VariantPriceBookRuleSummary {
  id: string;
  priceBookId: string;
  priceBookCode: string;
  priceBookName: string;
  direction: 'SALES' | 'PURCHASE';
  currency: string;
  customerSegment?: string | null;
  name: string;
  pricingModel: string;
  baseUnitPriceCents: number;
  minQuantity: number;
  maxQuantity: number | null;
  priority: number;
  isActive: boolean;
}

export interface EnrichedVariantRecord {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  currency: string;
  salePriceCents: number;
  costPriceCents: number;
  inheritParentPricing: boolean;
  salePriceOverrideCents: number | null;
  costPriceOverrideCents: number | null;
  barcode: string | null;
  imageUrl: string | null;
  weightGrams: number | null;
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
  shippingClass: string | null;
  visibleInPos: boolean;
  visibleInB2b: boolean;
  visibleOnline: boolean;
  trackInventory: boolean;
  allowNegativeStock: boolean;
  reorderPoint: number | null;
  variantKey: string | null;
  version: number;
  variantAttributes: VariantAttributeEntry[];
  stockBalances: Array<{
    locationId: string;
    onHandQty: number;
    reservedQty: number;
    location?: { id: string; code: string; name: string; type?: string };
  }>;
  effectivePricing: VariantPricingBreakdownRecord;
  priceBookRuleCount: number;
  priceBookRules: VariantPriceBookRuleSummary[];
  stockSummary: {
    onHandQty: number;
    reservedQty: number;
    availableQty: number;
  };
}

export interface EnrichedTemplateRecord {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  type: string;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  currency: string;
  salePriceCents: number;
  costPriceCents: number;
  weightGrams: number | null;
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
  shippingClass: string | null;
  imageUrl: string | null;
  visibleInPos: boolean;
  visibleInB2b: boolean;
  visibleOnline: boolean;
  outOfSyncDeltaCount: number;
  templateOptions: TemplateOptionRecord[];
  templatePriceBookRules: VariantPriceBookRuleSummary[];
  variants: EnrichedVariantRecord[];
  stockSummary: {
    totalOnHandQty: number;
    totalReservedQty: number;
    totalAvailableQty: number;
  };
}

export interface MatrixPreviewEntryRecord {
  variantKey: string;
  attributes: Array<{
    optionId: string;
    optionCode: string;
    optionName: string;
    optionValueId: string;
    valueCode: string;
    valueLabel: string;
    swatchHex: string | null;
  }>;
  suggestedSku: string;
  suggestedName: string;
  suggestedSalePriceCents: number;
  suggestedCostPriceCents: number;
  suggestedWeightGrams: number | null;
  saleFlatDeltaCents: number;
  saleBpsDelta: number;
  costFlatDeltaCents: number;
  costBpsDelta: number;
  weightDeltaGrams: number;
  status: 'CREATE' | 'EXISTING' | 'CONFLICT';
  existingItemId?: string;
  existingSku?: string;
  conflictReason?: string;
}

export interface MatrixPreviewResponse {
  templateId: string;
  templateSku: string;
  templateName: string;
  summary: {
    totalCombinations: number;
    toCreateCount: number;
    existingCount: number;
    conflictCount: number;
  };
  entries: MatrixPreviewEntryRecord[];
}

export interface RecalculatePricingResponse {
  templateId: string;
  dryRun: boolean;
  includeOverrides: boolean;
  totalVariants: number;
  affectedCount: number;
  appliedCount: number;
  changes: Array<{
    variantId: string;
    sku: string;
    name: string;
    hadOverride: boolean;
    previousSalePriceCents: number;
    nextSalePriceCents: number;
    previousCostPriceCents: number;
    nextCostPriceCents: number;
    previousWeightGrams: number | null;
    nextWeightGrams: number | null;
    saleFlatDeltaCents: number;
    saleBpsDelta: number;
    changed: boolean;
  }>;
}

export interface PriceBookOptionRecord {
  id: string;
  code: string;
  name: string;
  direction: 'SALES' | 'PURCHASE';
  currency: string;
  customerSegment?: string | null;
  isDefault: boolean;
  isActive: boolean;
}

export function formatDeltaSummary(flatCents: number, bps: number, currency: string): string {
  const parts: string[] = [];
  if (flatCents !== 0) {
    const sign = flatCents > 0 ? '+' : '-';
    const abs = Math.abs(flatCents) / 100;
    const displayCurrency = currency?.trim().toUpperCase() === 'KES' ? 'Ksh' : currency;
    parts.push(
      `${sign}${displayCurrency} ${abs.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    );
  }
  if (bps !== 0) {
    const sign = bps > 0 ? '+' : '';
    const pct = (bps / 100).toFixed(bps % 100 === 0 ? 0 : 2);
    parts.push(`${sign}${pct}%`);
  }
  return parts.length > 0 ? parts.join(' ') : 'No adjustment';
}

export function formatPriceSourceLabel(source: VariantPriceSource): string {
  switch (source) {
    case 'OVERRIDE':
      return 'Fixed override';
    case 'DELTA_CALC':
      return 'Delta calculated';
    case 'INHERITED':
      return 'Inherited';
    case 'CUSTOM':
      return 'Custom';
    default:
      return source;
  }
}

export function getDisplayImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export async function listVariantOptions(
  session: AuthSession,
  query?: { displayType?: VariantOptionDisplayType; isActive?: boolean; search?: string },
): Promise<VariantOptionRecord[]> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.variants.listOptions(
    query
      ? {
          ...(query.displayType ? { displayType: query.displayType } : {}),
          ...(query.isActive !== undefined
            ? { isActive: String(query.isActive) as 'true' | 'false' }
            : {}),
          ...(query.search ? { search: query.search } : {}),
        }
      : undefined,
  );
  return (res as unknown as { options?: VariantOptionRecord[] }).options ?? [];
}

export async function createVariantOption(
  session: AuthSession,
  input: {
    code: string;
    name: string;
    displayType: VariantOptionDisplayType;
    sortOrder?: number;
    values?: Array<{
      code: string;
      label: string;
      swatchHex?: string | null;
      priceDeltaCents?: number;
      priceDeltaBps?: number;
      costDeltaCents?: number;
      costDeltaBps?: number;
      weightDeltaGrams?: number;
    }>;
  },
): Promise<VariantOptionRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.variants.createOption(input as never);
  return res as unknown as VariantOptionRecord;
}

export async function updateVariantOption(
  session: AuthSession,
  optionId: string,
  input: {
    name?: string;
    displayType?: VariantOptionDisplayType;
    sortOrder?: number;
    isActive?: boolean;
  },
): Promise<VariantOptionRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.variants.updateOption(optionId, input as never);
  return res as unknown as VariantOptionRecord;
}

export async function addVariantOptionValues(
  session: AuthSession,
  optionId: string,
  values: Array<{
    code: string;
    label: string;
    swatchHex?: string | null;
    priceDeltaCents?: number;
    priceDeltaBps?: number;
    costDeltaCents?: number;
    costDeltaBps?: number;
    weightDeltaGrams?: number;
    sortOrder?: number;
  }>,
): Promise<VariantOptionRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.variants.addOptionValues(optionId, { values } as never);
  return res as unknown as VariantOptionRecord;
}

export async function updateVariantOptionValue(
  session: AuthSession,
  optionId: string,
  valueId: string,
  input: {
    label?: string;
    swatchHex?: string | null;
    priceDeltaCents?: number;
    priceDeltaBps?: number;
    costDeltaCents?: number;
    costDeltaBps?: number;
    weightDeltaGrams?: number;
    sortOrder?: number;
    isActive?: boolean;
  },
): Promise<VariantOptionValueRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.variants.updateOptionValue(optionId, valueId, input as never);
  return res as unknown as VariantOptionValueRecord;
}

export async function reorderVariantOptionValues(
  session: AuthSession,
  optionId: string,
  orderedValueIds: string[],
): Promise<VariantOptionRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.variants.reorderOptionValues(optionId, { orderedValueIds });
  return res as unknown as VariantOptionRecord;
}

export async function getVariantTemplateDetail(
  session: AuthSession,
  templateId: string,
): Promise<EnrichedTemplateRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.variants.getTemplate(templateId);
  return (res as unknown as { template: EnrichedTemplateRecord }).template;
}

export async function promoteItemToTemplate(
  session: AuthSession,
  itemId: string,
  input: {
    options?: Array<{
      optionId: string;
      valueIds?: string[];
      valueOverrides?: Array<{
        optionValueId: string;
        priceDeltaCents?: number | null;
        priceDeltaBps?: number | null;
        costDeltaCents?: number | null;
        costDeltaBps?: number | null;
        weightDeltaGrams?: number | null;
        sortOrder?: number;
      }>;
      sortOrder?: number;
    }>;
    autoGenerateMatrix?: boolean;
    reason?: string;
  },
) {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.variants.promoteToTemplate(itemId, input as never);
}

export async function configureTemplateOptions(
  session: AuthSession,
  templateId: string,
  options: Array<{
    optionId: string;
    valueIds?: string[];
    valueOverrides?: Array<{
      optionValueId: string;
      priceDeltaCents?: number | null;
      priceDeltaBps?: number | null;
      costDeltaCents?: number | null;
      costDeltaBps?: number | null;
      weightDeltaGrams?: number | null;
      sortOrder?: number;
    }>;
    sortOrder?: number;
  }>,
) {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.variants.configureTemplateOptions(templateId, { options } as never);
}

export async function previewVariantMatrix(
  session: AuthSession,
  templateId: string,
  input: {
    selections?: Array<{ optionId: string; valueIds?: string[] }>;
    skuPattern?: string;
    namePattern?: string;
    maxCombinations?: number;
  },
): Promise<MatrixPreviewResponse> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.variants.previewMatrix(templateId, input as never);
  return res as unknown as MatrixPreviewResponse;
}

export async function generateVariantMatrix(
  session: AuthSession,
  templateId: string,
  input: {
    selections?: Array<{ optionId: string; valueIds?: string[] }>;
    skuPattern?: string;
    namePattern?: string;
    skipConflicts?: boolean;
    defaultStatus?: 'DRAFT' | 'ACTIVE';
    defaultTrackInventory?: boolean;
    defaultAllowNegativeStock?: boolean;
    defaultReorderPoint?: number | null;
    defaultVisibleInPos?: boolean;
    defaultVisibleInB2b?: boolean;
    defaultVisibleOnline?: boolean;
    overridesByVariantKey?: Record<
      string,
      {
        sku?: string;
        name?: string;
        salePriceOverrideCents?: number | null;
        costPriceOverrideCents?: number | null;
        barcode?: string | null;
        visibleInPos?: boolean;
        visibleInB2b?: boolean;
        visibleOnline?: boolean;
      }
    >;
    reason?: string;
  },
) {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.variants.generateMatrix(templateId, input as never);
}

export async function updateVariantItem(
  session: AuthSession,
  variantId: string,
  input: {
    sku?: string;
    name?: string;
    status?: 'DRAFT' | 'ACTIVE';
    inheritParentPricing?: boolean;
    salePriceOverrideCents?: number | null;
    costPriceOverrideCents?: number | null;
    barcode?: string | null;
    imageUrl?: string | null;
    weightGrams?: number | null;
    lengthMm?: number | null;
    widthMm?: number | null;
    heightMm?: number | null;
    shippingClass?: string | null;
    visibleInPos?: boolean;
    visibleInB2b?: boolean;
    visibleOnline?: boolean;
    trackInventory?: boolean;
    allowNegativeStock?: boolean;
    reorderPoint?: number | null;
    expectedVersion?: number;
    reason?: string;
  },
) {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.variants.updateVariant(variantId, input as never);
}

export async function bulkUpdateVariantItems(
  session: AuthSession,
  templateId: string,
  input: {
    variantIds: string[];
    status?: 'DRAFT' | 'ACTIVE';
    inheritParentPricing?: boolean;
    salePriceAdjustmentMode?: BulkPriceAdjustmentMode;
    salePriceAdjustmentValue?: number;
    costPriceAdjustmentMode?: BulkPriceAdjustmentMode;
    costPriceAdjustmentValue?: number;
    shippingClass?: string | null;
    weightGrams?: number | null;
    visibleInPos?: boolean;
    visibleInB2b?: boolean;
    visibleOnline?: boolean;
    allowNegativeStock?: boolean;
    reorderPoint?: number | null;
    reason?: string;
  },
) {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.variants.bulkUpdateVariants(templateId, input as never);
}

export async function recalculateTemplateVariantPricing(
  session: AuthSession,
  templateId: string,
  input: { dryRun: boolean; includeOverrides?: boolean; reason?: string },
): Promise<RecalculatePricingResponse> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.variants.recalculateTemplatePricing(templateId, input);
  return res as unknown as RecalculatePricingResponse;
}

export async function listOrgPriceBooks(session: AuthSession): Promise<PriceBookOptionRecord[]> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.pricing.listPriceBooks({ isActive: 'true' } as never);
  return (res as unknown as { priceBooks?: PriceBookOptionRecord[] }).priceBooks ?? [];
}

export async function createVariantPriceBookRule(
  session: AuthSession,
  priceBookId: string,
  input: {
    itemId: string;
    name: string;
    pricingModel?: 'FLAT';
    baseUnitPriceCents: number;
    minQuantity?: number;
    maxQuantity?: number | null;
    priority?: number;
    isActive?: boolean;
  },
) {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.pricing.createPriceRule(priceBookId, input as never);
}

export async function deleteVariantPriceBookRule(session: AuthSession, ruleId: string) {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.pricing.deletePriceRule(ruleId);
}
