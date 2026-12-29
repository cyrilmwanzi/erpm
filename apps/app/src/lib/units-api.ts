import type {
  RepackOrdersCreateRepackOrderInput,
  RepackOrdersCreateRepackOrderResponse,
  RepackOrdersListRepackOrdersResponse,
  UnitsConvertQuantityInput,
  UnitsConvertQuantityResponse,
  UnitsCreateUnitInput,
  UnitsGetItemUnitsResponse,
  UnitsListConversionsResponse,
  UnitsListUnitsResponse,
  UnitsLookupBarcodeResponse,
  UnitsResolveUnitPriceInput,
  UnitsResolveUnitPriceResponse,
  UnitsUpdateItemUnitSettingsInput,
  UnitsUpdateUnitInput,
  UnitsUpsertConversionInput,
  UnitsUpsertItemUnitPackInput,
} from '@scace/sdk';
import { type AuthSession, createAuthenticatedScaceClient } from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';

export { getApiErrorMessage };

export type UnitRecord = UnitsListUnitsResponse['units'][number];
export type UnitDimension = UnitRecord['dimension'];
export type UnitConversionRecord = UnitsListConversionsResponse['conversions'][number];
export type UnitConvertResult = UnitsConvertQuantityResponse;
export type UnitPriceResolution = UnitsResolveUnitPriceResponse;
export type UnitBarcodeLookup = UnitsLookupBarcodeResponse;
export type ItemUnitsDetail = UnitsGetItemUnitsResponse;
export type ItemUnitPackRecord = UnitsGetItemUnitsResponse['packs'][number];
export type RepackOrderRecord = RepackOrdersListRepackOrdersResponse['repackOrders'][number];
export type RepackOrderStatus = RepackOrderRecord['status'];
export type RepackOrderCreateResult = RepackOrdersCreateRepackOrderResponse['repackOrder'];

export const UNIT_DIMENSIONS: UnitDimension[] = [
  'COUNT',
  'WEIGHT',
  'VOLUME',
  'LENGTH',
  'AREA',
  'TIME',
  'PACK',
];

export const UNIT_DIMENSION_LABELS: Record<UnitDimension, string> = {
  COUNT: 'Count',
  WEIGHT: 'Weight',
  VOLUME: 'Volume',
  LENGTH: 'Length',
  AREA: 'Area',
  TIME: 'Time',
  PACK: 'Pack',
};

export const SALE_PRICE_SOURCE_LABELS: Record<ItemUnitPackRecord['salePriceSource'], string> = {
  PRICE_BOOK_UNIT: 'Price Book',
  ITEM_UNIT_OVERRIDE: 'Override',
  AUTO_CALCULATED_FALLBACK: 'Auto',
};

export function formatDecimalQty(value: string | number | null | undefined, maxPlaces = 4): string {
  if (value === null || value === undefined || value === '') return '0';
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return String(value);
  const fixed = num.toFixed(maxPlaces);
  return fixed.replace(/\.?0+$/, '') || '0';
}

export function centsToMajorInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  return (cents / 100).toFixed(2).replace(/\.00$/, '');
}

export function majorInputToCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export async function listUnits(
  session: AuthSession,
  query?: { dimension?: UnitDimension; search?: string; includeInactive?: boolean },
): Promise<UnitRecord[]> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.units.listUnits(
    query
      ? {
          ...(query.dimension ? { dimension: query.dimension } : {}),
          ...(query.search ? { search: query.search } : {}),
          ...(query.includeInactive ? { includeInactive: 'true' } : {}),
        }
      : undefined,
  );
  return res.units;
}

export async function createUnit(
  session: AuthSession,
  input: UnitsCreateUnitInput,
): Promise<UnitRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.units.createUnit(input);
  return res.unit;
}

export async function updateUnit(
  session: AuthSession,
  unitId: string,
  input: UnitsUpdateUnitInput,
): Promise<UnitRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.units.updateUnit(unitId, input);
  return res.unit;
}

export async function listConversions(
  session: AuthSession,
  query?: { dimension?: UnitDimension; includeInactive?: boolean },
): Promise<UnitConversionRecord[]> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.units.listConversions(
    query
      ? {
          ...(query.dimension ? { dimension: query.dimension } : {}),
          ...(query.includeInactive ? { includeInactive: 'true' } : {}),
        }
      : undefined,
  );
  return res.conversions;
}

export async function upsertConversion(
  session: AuthSession,
  input: UnitsUpsertConversionInput,
): Promise<UnitConversionRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.units.upsertConversion(input);
  return res.conversion;
}

export async function deleteConversion(
  session: AuthSession,
  conversionId: string,
): Promise<{ deleted: boolean; id: string }> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.units.deleteConversion(conversionId);
}

export async function convertQuantity(
  session: AuthSession,
  input: UnitsConvertQuantityInput,
): Promise<UnitConvertResult> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.units.convertQuantity(input);
}

export async function resolveUnitPrice(
  session: AuthSession,
  input: UnitsResolveUnitPriceInput,
): Promise<UnitPriceResolution> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.units.resolveUnitPrice(input);
}

export async function lookupUnitBarcode(
  session: AuthSession,
  barcode: string,
): Promise<UnitBarcodeLookup> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.units.lookupBarcode(barcode.trim());
}

export async function getItemUnits(session: AuthSession, itemId: string): Promise<ItemUnitsDetail> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.units.getItemUnits(itemId);
}

export async function updateItemUnitSettings(
  session: AuthSession,
  itemId: string,
  input: UnitsUpdateItemUnitSettingsInput,
): Promise<ItemUnitsDetail> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.units.updateItemUnitSettings(itemId, input);
}

export async function upsertItemUnitPack(
  session: AuthSession,
  itemId: string,
  input: UnitsUpsertItemUnitPackInput,
): Promise<ItemUnitsDetail> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.units.upsertItemUnitPack(itemId, input);
}

export async function deleteItemUnitPack(
  session: AuthSession,
  itemId: string,
  packId: string,
): Promise<ItemUnitsDetail> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.units.deleteItemUnitPack(itemId, packId);
}

export async function listRepackOrders(
  session: AuthSession,
  query?: { locationId?: string; status?: RepackOrderStatus },
): Promise<RepackOrderRecord[]> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.repackOrders.listRepackOrders(
    query
      ? {
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.status ? { status: query.status } : {}),
        }
      : undefined,
  );
  return res.repackOrders;
}

export async function createRepackOrder(
  session: AuthSession,
  input: RepackOrdersCreateRepackOrderInput,
): Promise<RepackOrderCreateResult> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.repackOrders.createRepackOrder(input);
  return res.repackOrder;
}
