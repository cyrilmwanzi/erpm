import { isScaceApiError, type ScaceSdk } from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { fetchCatalogListData, getApiErrorMessage, mapLocationToBranch } from '@/lib/catalog-api';
import type { Branch, CatalogItem } from '@/types/erp';

export { getApiErrorMessage };

export type ApiBalanceItem = Awaited<
  ReturnType<ScaceSdk['inventory']['listBalances']>
>['items'][number];

export type ApiMovementItem = Awaited<
  ReturnType<ScaceSdk['inventory']['listMovements']>
>['items'][number];

export type ApiStockLotItem = Awaited<
  ReturnType<ScaceSdk['inventory']['listLots']>
>['items'][number];

export type ApiTransferRecord = Awaited<
  ReturnType<ScaceSdk['inventory']['listTransfers']>
>['items'][number];

export type ApiTransferDetail = Awaited<ReturnType<ScaceSdk['inventory']['getTransfer']>>;

export type ApiTransferPackingList = Awaited<
  ReturnType<ScaceSdk['inventory']['getTransferPackingList']>
>;

export type ApiTransferStatus = ApiTransferRecord['status'];
export type ApiTransferPriority = ApiTransferRecord['priority'];
export type ApiTransferVarianceReason =
  'NONE' | 'SHORT_SHIPPED' | 'DAMAGED_IN_TRANSIT' | 'EXPIRED_ON_ARRIVAL' | 'MISPICKED' | 'OTHER';

export interface InventoryBalanceSnapshot {
  itemId: string;
  locationId: string;
  onHandQty: number;
  reservedQty: number;
  availableQty: number;
  updatedAt: string;
}

export interface InventoryOverviewData {
  items: CatalogItem[];
  branches: Branch[];
  balances: InventoryBalanceSnapshot[];
  movements: ApiMovementItem[];
  currency: string;
}

export interface TransfersHubData {
  transfers: ApiTransferRecord[];
  branches: Branch[];
  items: CatalogItem[];
  balances: InventoryBalanceSnapshot[];
  currency: string;
}

export interface CreateTransferInput {
  transferNumber?: string;
  fromLocationId: string;
  toLocationId: string;
  priority: ApiTransferPriority;
  notes?: string;
  packingNotes?: string;
  reserveStock?: boolean;
  lines: Array<{ itemId: string; quantity: number }>;
  dispatchImmediately?: boolean;
  dispatchMeta?: {
    carrierName?: string | null;
    vehicleNumber?: string | null;
    trackingNumber?: string | null;
    sealNumber?: string | null;
    packageCount?: number | null;
    totalWeightKg?: number | null;
    packingNotes?: string | null;
    notes?: string | null;
  };
}

export interface DispatchTransferInput {
  carrierName?: string | null;
  vehicleNumber?: string | null;
  trackingNumber?: string | null;
  sealNumber?: string | null;
  packageCount?: number | null;
  totalWeightKg?: number | null;
  packingNotes?: string | null;
  notes?: string | null;
  closeRemainingReservation?: boolean;
  lines?: Array<{
    itemId: string;
    dispatchQty: number;
    lotAllocations?: Array<{ stockLotId: string; quantity: number }>;
  }>;
}

export interface ReceiveTransferInput {
  lines?: Array<{
    itemId: string;
    receivedGoodQty: number;
    damagedQty?: number;
    varianceReason?: ApiTransferVarianceReason;
    varianceNotes?: string | null;
  }>;
  closeWithVariance?: boolean;
  notes?: string | null;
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

async function listAllBalances(sdk: ScaceSdk, locationId?: string): Promise<ApiBalanceItem[]> {
  const all: ApiBalanceItem[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.inventory.listBalances({
      locationId: locationId && locationId !== 'ALL' ? locationId : undefined,
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 20);
  return all;
}

async function listAllLocations(sdk: ScaceSdk): Promise<Branch[]> {
  const all: Branch[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.locations.listLocations({
      status: 'ACTIVE',
      limit: 100,
      cursor,
    });
    all.push(...res.items.map(mapLocationToBranch));
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 10);
  return all;
}

async function listAllTransfers(sdk: ScaceSdk): Promise<ApiTransferRecord[]> {
  const all: ApiTransferRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.inventory.listTransfers({
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 20);
  return all;
}

async function fetchOrganizationCurrency(sdk: ScaceSdk): Promise<string> {
  try {
    const current = await sdk.organizations.getCurrentOrganization();
    const settings = current.settings as { defaultCurrency?: unknown } | undefined;
    if (typeof settings?.defaultCurrency === 'string' && settings.defaultCurrency.length === 3) {
      return settings.defaultCurrency.toUpperCase();
    }
  } catch {
    // Fall back gracefully when organization settings endpoint is restricted
  }
  return 'USD';
}

function mapBalanceSnapshot(bal: ApiBalanceItem): InventoryBalanceSnapshot {
  return {
    itemId: bal.itemId,
    locationId: bal.locationId,
    onHandQty: bal.onHandQty,
    reservedQty: bal.reservedQty,
    availableQty: bal.availableQty,
    updatedAt: bal.updatedAt,
  };
}

export function formatTransferStatusLabel(status: ApiTransferStatus): string {
  switch (status) {
    case 'DRAFT':
      return 'Draft';
    case 'PARTIALLY_DISPATCHED':
      return 'Partially Dispatched';
    case 'IN_TRANSIT':
      return 'In Transit';
    case 'PARTIALLY_RECEIVED':
      return 'Partially Received';
    case 'RECEIVED':
      return 'Received';
    case 'RECEIVED_WITH_VARIANCE':
      return 'Discrepancy';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

export function formatTransferPriorityLabel(priority: ApiTransferPriority): string {
  switch (priority) {
    case 'LOW':
      return 'Low';
    case 'NORMAL':
      return 'Standard';
    case 'HIGH':
      return 'High';
    case 'URGENT':
      return 'Urgent';
    default:
      return priority;
  }
}

export async function fetchInventoryOverviewData(
  session: AuthSession | null,
): Promise<InventoryOverviewData> {
  const { sdk } = requireClientForOrganization(session);

  const [catalogData, rawBalances, movementsRes, currency] = await Promise.all([
    fetchCatalogListData(session),
    listAllBalances(sdk),
    sdk.inventory.listMovements({ limit: 40 }).catch(() => ({ items: [] as ApiMovementItem[] })),
    fetchOrganizationCurrency(sdk),
  ]);

  const trackedItems = catalogData.items.filter(
    (item) => item.type !== 'service' && item.variantKind !== 'TEMPLATE',
  );

  // Include child variants from templates if balances exist for them
  const existingIds = new Set(trackedItems.map((i) => i.id));
  const items = [...trackedItems];
  for (const bal of rawBalances) {
    if (!existingIds.has(bal.itemId) && bal.item.trackInventory) {
      existingIds.add(bal.itemId);
      items.push({
        id: bal.item.id,
        sku: bal.item.sku,
        name: bal.item.name,
        type: bal.item.type === 'RAW_MATERIAL' ? 'raw_material' : 'physical',
        variantKind: 'STANDARD',
        category: 'Catalog Variant',
        unit: bal.item.unitOfMeasure || 'unit',
        costBasis: 0,
        unitPrice: 0,
        reorderPoint: bal.item.reorderPoint ?? 0,
        supplierId: '',
        status:
          bal.item.status === 'DRAFT'
            ? 'Draft'
            : bal.item.status === 'ARCHIVED'
              ? 'Archived'
              : 'Active',
        description: '',
        stockByBranch: {},
        variants: [],
        pricingTiers: [],
      });
    }
  }

  // Ensure every item's stockByBranch matches rawBalances cleanly
  const stockMapByItem = new Map<string, Record<string, number>>();
  for (const bal of rawBalances) {
    const map = stockMapByItem.get(bal.itemId) ?? {};
    map[bal.locationId] = bal.onHandQty;
    stockMapByItem.set(bal.itemId, map);
  }

  const hydratedItems = items.map((item) => ({
    ...item,
    stockByBranch: stockMapByItem.get(item.id) ?? item.stockByBranch,
  }));

  return {
    items: hydratedItems,
    branches: catalogData.branches,
    balances: rawBalances.map(mapBalanceSnapshot),
    movements: movementsRes.items,
    currency,
  };
}

export async function adjustInventoryStock(
  session: AuthSession | null,
  input: {
    itemId: string;
    locationId: string;
    quantityDelta: number;
    reason: string;
  },
) {
  const { sdk } = requireClientForOrganization(session);
  const delta = Math.round(input.quantityDelta);
  if (!Number.isFinite(delta) || delta === 0) {
    throw new Error('Adjustment quantity delta must be non-zero.');
  }
  const reason = input.reason.trim();
  if (!reason) {
    throw new Error('Adjustment reason is required.');
  }
  return sdk.inventory.adjustStock({
    itemId: input.itemId,
    locationId: input.locationId,
    quantityDelta: delta,
    reason,
  });
}

export async function fetchTransfersHubData(
  session: AuthSession | null,
): Promise<TransfersHubData> {
  const { sdk } = requireClientForOrganization(session);

  const [transfers, catalogData, rawBalances, currency] = await Promise.all([
    listAllTransfers(sdk),
    fetchCatalogListData(session),
    listAllBalances(sdk),
    fetchOrganizationCurrency(sdk),
  ]);

  return {
    transfers,
    branches: catalogData.branches,
    items: catalogData.items.filter(
      (item) =>
        item.type !== 'service' && item.status !== 'Archived' && item.variantKind !== 'TEMPLATE',
    ),
    balances: rawBalances.map(mapBalanceSnapshot),
    currency,
  };
}

export async function createStockTransfer(
  session: AuthSession | null,
  input: CreateTransferInput,
): Promise<ApiTransferRecord> {
  const { sdk } = requireClientForOrganization(session);

  const created = await sdk.inventory.createTransfer({
    ...(input.transferNumber?.trim() ? { transferNumber: input.transferNumber.trim() } : {}),
    fromLocationId: input.fromLocationId,
    toLocationId: input.toLocationId,
    priority: input.priority,
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    ...(input.packingNotes?.trim() ? { packingNotes: input.packingNotes.trim() } : {}),
    reserveStock: input.reserveStock ?? true,
    lines: input.lines.map((l) => ({
      itemId: l.itemId,
      quantity: Math.max(1, Math.round(l.quantity)),
    })),
  });

  if (input.dispatchImmediately) {
    return sdk.inventory.dispatchTransfer(created.id, {
      carrierName: input.dispatchMeta?.carrierName ?? undefined,
      vehicleNumber: input.dispatchMeta?.vehicleNumber ?? undefined,
      trackingNumber: input.dispatchMeta?.trackingNumber ?? undefined,
      sealNumber: input.dispatchMeta?.sealNumber ?? undefined,
      packageCount: input.dispatchMeta?.packageCount ?? undefined,
      totalWeightKg: input.dispatchMeta?.totalWeightKg ?? undefined,
      packingNotes: input.dispatchMeta?.packingNotes ?? undefined,
      notes: input.dispatchMeta?.notes ?? undefined,
    });
  }

  return created;
}

export async function dispatchStockTransfer(
  session: AuthSession | null,
  transferId: string,
  input?: DispatchTransferInput,
): Promise<ApiTransferRecord> {
  const { sdk } = requireClientForOrganization(session);
  return sdk.inventory.dispatchTransfer(transferId, input ?? {});
}

export async function receiveStockTransfer(
  session: AuthSession | null,
  transferId: string,
  input?: ReceiveTransferInput,
): Promise<ApiTransferRecord> {
  const { sdk } = requireClientForOrganization(session);
  return sdk.inventory.receiveTransfer(transferId, input ?? {});
}

export async function cancelStockTransfer(
  session: AuthSession | null,
  transferId: string,
  reason?: string,
): Promise<ApiTransferRecord> {
  const { sdk } = requireClientForOrganization(session);
  return sdk.inventory.cancelTransfer(transferId, reason?.trim() ? { reason: reason.trim() } : {});
}

export async function fetchTransferManifestData(
  session: AuthSession | null,
  manifestOrTransferId: string,
): Promise<{
  transfer: ApiTransferDetail;
  packingList: ApiTransferPackingList;
  branches: Branch[];
} | null> {
  const { sdk } = requireClientForOrganization(session);

  let transfer: ApiTransferDetail | null = null;
  try {
    transfer = await sdk.inventory.getTransfer(manifestOrTransferId);
  } catch (err) {
    if (!isScaceApiError(err) || err.statusCode !== 404) {
      throw err;
    }
    const allTransfers = await listAllTransfers(sdk);
    const matched = allTransfers.find(
      (t) =>
        t.transferNumber.toLowerCase() === manifestOrTransferId.toLowerCase() ||
        t.id === manifestOrTransferId,
    );
    if (!matched) {
      return null;
    }
    transfer = matched;
  }

  const [packingList, branches] = await Promise.all([
    sdk.inventory.getTransferPackingList(transfer.id),
    listAllLocations(sdk),
  ]);

  return { transfer, packingList, branches };
}

export async function downloadTransferPackingListFile(
  session: AuthSession | null,
  transferId: string,
  format: 'pdf' | 'csv',
  fallbackFilename: string,
): Promise<string> {
  const { sdk } = requireClientForOrganization(session);
  const res = await sdk.inventory.downloadTransferPackingList(transferId, { format });

  let filename = `${fallbackFilename}.${format}`;
  const disposition = res.contentDisposition;
  if (disposition) {
    const match = /filename="?([^";\n]+)"?/i.exec(disposition);
    if (match?.[1]) {
      filename = match[1];
    }
  }

  if (typeof window !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const blob = res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return filename;
}
