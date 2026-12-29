import { isScaceApiError, type ScaceSdk } from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import {
  fetchCatalogListData,
  getApiErrorMessage,
  mapApiSupplierToErp,
  mapLocationToBranch,
} from '@/lib/catalog-api';
import type { Branch, CatalogItem, Supplier } from '@/types/erp';

export { getApiErrorMessage };

export type ApiPurchaseOrderSummary = Awaited<
  ReturnType<ScaceSdk['purchaseOrders']['listPurchaseOrders']>
>['items'][number];

export type ApiPurchaseOrderDetail = Awaited<
  ReturnType<ScaceSdk['purchaseOrders']['getPurchaseOrder']>
>;

export type ApiDeliveryPreview = Awaited<
  ReturnType<ScaceSdk['purchaseOrders']['getDeliveryPreview']>
>;

export type ApiDeliveryRecord = Awaited<
  ReturnType<ScaceSdk['deliveries']['listDeliveries']>
>['items'][number];

export type ApiDeliveryDetail = Awaited<ReturnType<ScaceSdk['deliveries']['getDelivery']>>;

export type ApiQuarantineHold = Awaited<
  ReturnType<ScaceSdk['deliveries']['listQuarantineHolds']>
>['items'][number];

export type ApiSupplierClaim = Awaited<
  ReturnType<ScaceSdk['deliveries']['listSupplierClaims']>
>['items'][number];

export type ApiPoStatus = ApiPurchaseOrderSummary['status'];
export type ApiDeliveryStatus = ApiDeliveryRecord['status'];
export type ApiQuarantineStatus = ApiQuarantineHold['status'];
export type ApiClaimStatus = ApiSupplierClaim['status'];
export type ApiRejectionDisposition = 'QUARANTINE' | 'REOPEN_PO' | 'SCRAP' | 'SUPPLIER_CLAIM';
export type ApiQuarantineResolution =
  'RELEASE_TO_STOCK' | 'RETURN_TO_SUPPLIER' | 'SUPPLIER_CLAIM' | 'SCRAP';
export type ApiClaimType = 'CREDIT' | 'REPLACEMENT' | 'RETURN';

export interface ReceptionHubData {
  purchaseOrders: ApiPurchaseOrderSummary[];
  deliveries: ApiDeliveryRecord[];
  quarantineHolds: ApiQuarantineHold[];
  supplierClaims: ApiSupplierClaim[];
  branches: Branch[];
  suppliers: Supplier[];
  currency: string;
}

export interface CreatePoReferenceData {
  suppliers: Supplier[];
  branches: Branch[];
  items: CatalogItem[];
  currency: string;
}

export interface PurchaseOrderDetailData {
  po: ApiPurchaseOrderDetail;
  deliveryPreview: ApiDeliveryPreview | null;
  deliveries: ApiDeliveryRecord[];
  quarantineHolds: ApiQuarantineHold[];
  supplierClaims: ApiSupplierClaim[];
  branches: Branch[];
}

export interface CreatePoInput {
  poNumber?: string;
  supplierId: string;
  locationId: string;
  currency?: string;
  taxAmount?: number;
  expectedAt?: string | null;
  notes?: string | null;
  submitImmediately?: boolean;
  lines: Array<{
    itemId: string;
    orderedQty: number;
    orderedQtyDecimal?: string | number | null;
    unitId?: string | null;
    packId?: string | null;
    conversionFactorDecimal?: string | number | null;
    unitCost?: number;
    supplierSku?: string | null;
    description?: string | null;
  }>;
}

export interface CreateDeliveryInput {
  receiptNumber?: string;
  locationId?: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  packingSlipNumber?: string | null;
  deliveredAt?: string | null;
  notes?: string | null;
  lines: Array<{
    purchaseOrderLineId: string;
    baseQty: number;
    packId?: string | null;
    packQty?: number;
    looseBaseQty?: number;
    lotNumber?: string | null;
    batchCode?: string | null;
    supplierBatchNumber?: string | null;
    expiresAt?: string | null;
  }>;
}

export interface DirectReceivePoInput {
  receiptNumber?: string;
  locationId?: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  packingSlipNumber?: string | null;
  notes?: string;
  lines: Array<{
    purchaseOrderLineId: string;
    baseQty: number;
    packId?: string | null;
    packQty?: number;
    looseBaseQty?: number;
    lotNumber?: string | null;
    batchCode?: string | null;
    expiresAt?: string | null;
  }>;
}

export interface SubmitDeliveryQcInput {
  qcNotes?: string | null;
  lines: Array<{
    deliveryLineId: string;
    acceptedBaseQty: number;
    rejectedBaseQty: number;
    quarantinedBaseQty: number;
    rejectionDisposition?: ApiRejectionDisposition;
    defectReasonCode?: string | null;
    qcNotes?: string | null;
    lotNumber?: string | null;
    batchCode?: string | null;
    supplierBatchNumber?: string | null;
    expiresAt?: string | null;
  }>;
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

export function centsToAmount(cents: number | null | undefined): number {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

export function amountToCents(amount: number | null | undefined): number {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return 0;
  return Math.max(0, Math.round(amount * 100));
}

export function formatPoStatusLabel(status: ApiPoStatus): string {
  switch (status) {
    case 'DRAFT':
      return 'Draft';
    case 'SUBMITTED':
      return 'Submitted';
    case 'PARTIALLY_RECEIVED':
      return 'Partial';
    case 'RECEIVED':
      return 'Received';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

export function formatDeliveryStatusLabel(status: ApiDeliveryStatus): string {
  switch (status) {
    case 'PENDING_QC':
      return 'Pending QC';
    case 'QC_IN_PROGRESS':
      return 'QC In Progress';
    case 'QC_COMPLETED':
      return 'QC Completed';
    case 'ACCEPTED':
      return 'Accepted';
    case 'PARTIALLY_ACCEPTED':
      return 'Partially Accepted';
    case 'REJECTED':
      return 'Rejected';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

export function formatQuarantineStatusLabel(status: ApiQuarantineStatus): string {
  switch (status) {
    case 'OPEN':
      return 'Open';
    case 'RELEASED_TO_STOCK':
      return 'Released to Stock';
    case 'RETURNED_TO_SUPPLIER':
      return 'Returned to Supplier';
    case 'CLAIMED':
      return 'Claimed';
    case 'SCRAPPED':
      return 'Scrapped';
    default:
      return status;
  }
}

export function formatClaimStatusLabel(status: ApiClaimStatus): string {
  switch (status) {
    case 'OPEN':
      return 'Open';
    case 'SUBMITTED':
      return 'Submitted';
    case 'CREDITED':
      return 'Credited';
    case 'REPLACED':
      return 'Replaced';
    case 'CLOSED':
      return 'Closed';
    default:
      return status;
  }
}

async function fetchOrganizationCurrency(sdk: ScaceSdk): Promise<string> {
  try {
    const current = await sdk.organizations.getCurrentOrganization();
    const settings = current.settings as { defaultCurrency?: unknown } | undefined;
    if (typeof settings?.defaultCurrency === 'string' && settings.defaultCurrency.length === 3) {
      return settings.defaultCurrency.toUpperCase();
    }
  } catch {
    // Fallback gracefully
  }
  return 'USD';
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

async function listAllSuppliers(sdk: ScaceSdk): Promise<Supplier[]> {
  const all: Supplier[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.suppliers.listSuppliers({
      limit: 100,
      cursor,
    });
    all.push(...res.items.map(mapApiSupplierToErp));
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 10);
  return all;
}

async function listAllPurchaseOrders(sdk: ScaceSdk): Promise<ApiPurchaseOrderSummary[]> {
  const all: ApiPurchaseOrderSummary[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.purchaseOrders.listPurchaseOrders({
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 20);
  return all;
}

async function listAllDeliveries(sdk: ScaceSdk): Promise<ApiDeliveryRecord[]> {
  const all: ApiDeliveryRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.deliveries.listDeliveries({
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 20);
  return all;
}

async function listAllQuarantineHolds(sdk: ScaceSdk): Promise<ApiQuarantineHold[]> {
  const all: ApiQuarantineHold[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.deliveries.listQuarantineHolds({
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 15);
  return all;
}

async function listAllSupplierClaims(sdk: ScaceSdk): Promise<ApiSupplierClaim[]> {
  const all: ApiSupplierClaim[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.deliveries.listSupplierClaims({
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 15);
  return all;
}

export async function fetchReceptionHubData(
  session: AuthSession | null,
): Promise<ReceptionHubData> {
  const { sdk } = requireClientForOrganization(session);

  const [
    purchaseOrders,
    deliveries,
    quarantineHolds,
    supplierClaims,
    branches,
    suppliers,
    currency,
  ] = await Promise.all([
    listAllPurchaseOrders(sdk),
    listAllDeliveries(sdk),
    listAllQuarantineHolds(sdk).catch(() => [] as ApiQuarantineHold[]),
    listAllSupplierClaims(sdk).catch(() => [] as ApiSupplierClaim[]),
    listAllLocations(sdk),
    listAllSuppliers(sdk),
    fetchOrganizationCurrency(sdk),
  ]);

  return {
    purchaseOrders,
    deliveries,
    quarantineHolds,
    supplierClaims,
    branches,
    suppliers,
    currency,
  };
}

export async function fetchCreatePoReferenceData(
  session: AuthSession | null,
): Promise<CreatePoReferenceData> {
  const { sdk } = requireClientForOrganization(session);
  const [catalogData, currency] = await Promise.all([
    fetchCatalogListData(session),
    fetchOrganizationCurrency(sdk),
  ]);

  return {
    suppliers: catalogData.suppliers,
    branches: catalogData.branches,
    items: catalogData.items.filter(
      (i) => i.type !== 'service' && i.status !== 'Archived' && i.variantKind !== 'TEMPLATE',
    ),
    currency,
  };
}

export async function fetchPurchaseOrderDetailData(
  session: AuthSession | null,
  poIdOrNumber: string,
): Promise<PurchaseOrderDetailData | null> {
  const { sdk } = requireClientForOrganization(session);

  let po: ApiPurchaseOrderDetail | null = null;
  try {
    po = await sdk.purchaseOrders.getPurchaseOrder(poIdOrNumber);
  } catch (err) {
    if (!isScaceApiError(err) || err.statusCode !== 404) {
      throw err;
    }
    const allPos = await listAllPurchaseOrders(sdk);
    const matched = allPos.find(
      (p) => p.poNumber.toLowerCase() === poIdOrNumber.toLowerCase() || p.id === poIdOrNumber,
    );
    if (!matched) {
      return null;
    }
    po = await sdk.purchaseOrders.getPurchaseOrder(matched.id);
  }

  const [deliveryPreview, poDeliveriesRes, allHolds, claimsRes, branches] = await Promise.all([
    sdk.purchaseOrders.getDeliveryPreview(po.id).catch(() => null),
    sdk.purchaseOrders
      .listPoDeliveries(po.id, { limit: '100' })
      .catch(() => ({ items: [] as ApiDeliveryRecord[] })),
    listAllQuarantineHolds(sdk).catch(() => [] as ApiQuarantineHold[]),
    sdk.deliveries
      .listSupplierClaims({ purchaseOrderId: po.id, limit: 100 })
      .catch(() => ({ items: [] as ApiSupplierClaim[] })),
    listAllLocations(sdk),
  ]);

  const deliveryIds = new Set(poDeliveriesRes.items.map((d) => d.id));
  const quarantineHolds = allHolds.filter(
    (h) => h.goodsReceipt.purchaseOrderId === po.id || deliveryIds.has(h.goodsReceiptId),
  );

  return {
    po,
    deliveryPreview,
    deliveries: poDeliveriesRes.items,
    quarantineHolds,
    supplierClaims: claimsRes.items,
    branches,
  };
}

export async function fetchDeliveryDetail(
  session: AuthSession | null,
  deliveryId: string,
): Promise<ApiDeliveryDetail> {
  const { sdk } = requireClientForOrganization(session);
  return sdk.deliveries.getDelivery(deliveryId);
}

export async function createPurchaseOrder(
  session: AuthSession | null,
  input: CreatePoInput,
): Promise<ApiPurchaseOrderDetail> {
  const { sdk } = requireClientForOrganization(session);

  const created = await sdk.purchaseOrders.createPurchaseOrder({
    ...(input.poNumber?.trim() ? { poNumber: input.poNumber.trim() } : {}),
    supplierId: input.supplierId,
    locationId: input.locationId,
    ...(input.currency ? { currency: input.currency } : {}),
    ...(input.taxAmount !== undefined ? { taxCents: amountToCents(input.taxAmount) } : {}),
    ...(input.expectedAt ? { expectedAt: input.expectedAt } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    lines: input.lines.map((l) => ({
      itemId: l.itemId,
      orderedQty: Math.max(1, Math.round(l.orderedQty)),
      ...(l.orderedQtyDecimal !== undefined && l.orderedQtyDecimal !== null
        ? { orderedQtyDecimal: l.orderedQtyDecimal }
        : {}),
      ...(l.unitId ? { unitId: l.unitId } : {}),
      ...(l.packId ? { packId: l.packId } : {}),
      ...(l.conversionFactorDecimal !== undefined && l.conversionFactorDecimal !== null
        ? { conversionFactorDecimal: l.conversionFactorDecimal }
        : {}),
      ...(l.unitCost !== undefined ? { unitCostCents: amountToCents(l.unitCost) } : {}),
      ...(l.supplierSku?.trim() ? { supplierSku: l.supplierSku.trim() } : {}),
      ...(l.description?.trim() ? { description: l.description.trim() } : {}),
    })),
  });

  if (input.submitImmediately) {
    await sdk.purchaseOrders.submitPurchaseOrder(created.id);
  }

  return sdk.purchaseOrders.getPurchaseOrder(created.id);
}

export async function submitPurchaseOrder(
  session: AuthSession | null,
  poId: string,
): Promise<ApiPurchaseOrderDetail> {
  const { sdk } = requireClientForOrganization(session);
  await sdk.purchaseOrders.submitPurchaseOrder(poId);
  return sdk.purchaseOrders.getPurchaseOrder(poId);
}

export async function cancelPurchaseOrder(
  session: AuthSession | null,
  poId: string,
  reason?: string,
): Promise<ApiPurchaseOrderDetail> {
  const { sdk } = requireClientForOrganization(session);
  await sdk.purchaseOrders.cancelPurchaseOrder(
    poId,
    reason?.trim() ? { reason: reason.trim() } : {},
  );
  return sdk.purchaseOrders.getPurchaseOrder(poId);
}

export async function createPoDelivery(
  session: AuthSession | null,
  poId: string,
  input: CreateDeliveryInput,
): Promise<ApiDeliveryRecord> {
  const { sdk } = requireClientForOrganization(session);
  return sdk.purchaseOrders.createDelivery(poId, {
    ...(input.receiptNumber?.trim() ? { receiptNumber: input.receiptNumber.trim() } : {}),
    ...(input.locationId ? { locationId: input.locationId } : {}),
    carrier: input.carrier?.trim() || null,
    trackingNumber: input.trackingNumber?.trim() || null,
    packingSlipNumber: input.packingSlipNumber?.trim() || null,
    ...(input.deliveredAt ? { deliveredAt: input.deliveredAt } : {}),
    notes: input.notes?.trim() || null,
    lines: input.lines.map((l) => ({
      purchaseOrderLineId: l.purchaseOrderLineId,
      baseQty: Math.max(1, Math.round(l.baseQty)),
      ...(l.packId ? { packId: l.packId } : {}),
      ...(l.packQty !== undefined ? { packQty: Math.max(0, Math.round(l.packQty)) } : {}),
      ...(l.looseBaseQty !== undefined
        ? { looseBaseQty: Math.max(0, Math.round(l.looseBaseQty)) }
        : {}),
      ...(l.lotNumber?.trim() ? { lotNumber: l.lotNumber.trim() } : {}),
      ...(l.batchCode?.trim() ? { batchCode: l.batchCode.trim() } : {}),
      ...(l.supplierBatchNumber?.trim()
        ? { supplierBatchNumber: l.supplierBatchNumber.trim() }
        : {}),
      ...(l.expiresAt ? { expiresAt: l.expiresAt } : {}),
    })),
  });
}

export async function receivePurchaseOrderDirect(
  session: AuthSession | null,
  poId: string,
  input: DirectReceivePoInput,
) {
  const { sdk } = requireClientForOrganization(session);
  return sdk.purchaseOrders.receiveGoods(poId, {
    ...(input.receiptNumber?.trim() ? { receiptNumber: input.receiptNumber.trim() } : {}),
    ...(input.locationId ? { locationId: input.locationId } : {}),
    carrier: input.carrier?.trim() || null,
    trackingNumber: input.trackingNumber?.trim() || null,
    packingSlipNumber: input.packingSlipNumber?.trim() || null,
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    lines: input.lines.map((l) => ({
      purchaseOrderLineId: l.purchaseOrderLineId,
      baseQty: Math.max(1, Math.round(l.baseQty)),
      ...(l.packId ? { packId: l.packId } : {}),
      ...(l.packQty !== undefined ? { packQty: Math.max(0, Math.round(l.packQty)) } : {}),
      ...(l.looseBaseQty !== undefined
        ? { looseBaseQty: Math.max(0, Math.round(l.looseBaseQty)) }
        : {}),
      ...(l.lotNumber?.trim() ? { lotNumber: l.lotNumber.trim() } : {}),
      ...(l.batchCode?.trim() ? { batchCode: l.batchCode.trim() } : {}),
      ...(l.expiresAt ? { expiresAt: l.expiresAt } : {}),
    })),
  });
}

export async function submitDeliveryQc(
  session: AuthSession | null,
  deliveryId: string,
  input: SubmitDeliveryQcInput,
) {
  const { sdk } = requireClientForOrganization(session);
  return sdk.deliveries.submitQcInspection(deliveryId, {
    qcNotes: input.qcNotes?.trim() || null,
    lines: input.lines.map((l) => ({
      deliveryLineId: l.deliveryLineId,
      acceptedBaseQty: Math.max(0, Math.round(l.acceptedBaseQty)),
      rejectedBaseQty: Math.max(0, Math.round(l.rejectedBaseQty)),
      quarantinedBaseQty: Math.max(0, Math.round(l.quarantinedBaseQty)),
      ...(l.rejectionDisposition ? { rejectionDisposition: l.rejectionDisposition } : {}),
      ...(l.defectReasonCode?.trim() ? { defectReasonCode: l.defectReasonCode.trim() } : {}),
      ...(l.qcNotes?.trim() ? { qcNotes: l.qcNotes.trim() } : {}),
      ...(l.lotNumber?.trim() ? { lotNumber: l.lotNumber.trim() } : {}),
      ...(l.batchCode?.trim() ? { batchCode: l.batchCode.trim() } : {}),
      ...(l.supplierBatchNumber?.trim()
        ? { supplierBatchNumber: l.supplierBatchNumber.trim() }
        : {}),
      ...(l.expiresAt ? { expiresAt: l.expiresAt } : {}),
    })),
  });
}

export async function acceptDelivery(
  session: AuthSession | null,
  deliveryId: string,
  input?: {
    locationId?: string;
    acceptanceNotes?: string | null;
    defaultClaimType?: ApiClaimType;
  },
) {
  const { sdk } = requireClientForOrganization(session);
  return sdk.deliveries.acceptDelivery(deliveryId, {
    ...(input?.locationId ? { locationId: input.locationId } : {}),
    ...(input?.acceptanceNotes?.trim() ? { acceptanceNotes: input.acceptanceNotes.trim() } : {}),
    ...(input?.defaultClaimType ? { defaultClaimType: input.defaultClaimType } : {}),
  });
}

export async function cancelDelivery(
  session: AuthSession | null,
  deliveryId: string,
  reason?: string,
) {
  const { sdk } = requireClientForOrganization(session);
  return sdk.deliveries.cancelDelivery(deliveryId, reason?.trim() ? { reason: reason.trim() } : {});
}

export async function resolveQuarantineHold(
  session: AuthSession | null,
  holdId: string,
  input: {
    resolution: ApiQuarantineResolution;
    baseQty?: number;
    claimType?: ApiClaimType;
    resolutionNotes?: string | null;
  },
) {
  const { sdk } = requireClientForOrganization(session);
  return sdk.deliveries.resolveQuarantineHold(holdId, {
    resolution: input.resolution,
    ...(input.baseQty !== undefined ? { baseQty: Math.max(1, Math.round(input.baseQty)) } : {}),
    ...(input.claimType ? { claimType: input.claimType } : {}),
    ...(input.resolutionNotes?.trim() ? { resolutionNotes: input.resolutionNotes.trim() } : {}),
  });
}

export async function updateSupplierClaim(
  session: AuthSession | null,
  claimId: string,
  input: {
    status: ApiClaimStatus;
    claimAmountCents?: number;
    resolutionNotes?: string | null;
  },
) {
  const { sdk } = requireClientForOrganization(session);
  return sdk.deliveries.updateSupplierClaim(claimId, {
    status: input.status,
    ...(input.claimAmountCents !== undefined ? { claimAmountCents: input.claimAmountCents } : {}),
    ...(input.resolutionNotes?.trim() ? { resolutionNotes: input.resolutionNotes.trim() } : {}),
  });
}
