import { type AuthSession, createAuthenticatedScaceClient } from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';

export { getApiErrorMessage };

export type ExpiryEnforcementMode = 'BLOCK_EXPIRED' | 'WARN_ONLY';
export type LotExpiryBucket = 'EXPIRED' | 'CRITICAL' | 'WARNING' | 'HEALTHY' | 'NO_EXPIRY';
export type ExpiryAlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | 'DISMISSED';
export type ExpiryAlertSeverity = 'WARNING' | 'CRITICAL' | 'EXPIRED';
export type LowStockAlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | 'DISMISSED';
export type LowStockAlertSeverity = 'WARNING' | 'CRITICAL';
export type ThresholdSource = 'LOCATION' | 'ITEM' | 'ORG_DEFAULT';
export type ReplenishmentDraftScope = 'LOCATION' | 'ORGANIZATION';
export type ReplenishmentDraftStatus = 'DRAFT' | 'CONVERTED' | 'ARCHIVED';
export type LotOrigin = 'ALL' | 'PRODUCED' | 'PURCHASED' | 'MANUAL';

export interface ExpiryPolicyDto {
  organizationId: string;
  warningDays: number;
  criticalDays: number;
  enforcementMode: ExpiryEnforcementMode;
  autoQuarantineExpired: boolean;
  autoQuarantineOnCriticalDays: number | null;
  scanIntervalMinutes: number;
  isScannerActive: boolean;
  lastScannedAt?: string | null;
}

export interface LowStockPolicyDto {
  organizationId: string;
  defaultReorderPoint: number;
  defaultTargetStockQty: number | null;
  scanIntervalMinutes: number;
  isScannerActive: boolean;
  lastScannedAt?: string | null;
}

export interface StaffNotificationDto {
  id: string;
  category: string;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';
  title: string;
  body: string;
  targetType: string | null;
  referenceId: string | null;
  metadata: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}

export interface ExpiryLotRow {
  id: string;
  lotNumber: string;
  batchCode: string | null;
  origin?: 'PRODUCED' | 'PURCHASED' | 'MANUAL';
  onHandQty: number;
  quarantinedQty: number;
  expiresAt: string | null;
  daysUntilExpiry: number | null;
  bucket: LotExpiryBucket;
  valueAtRiskCents: number;
  effectiveWarningDays: number;
  effectiveCriticalDays: number;
  item: {
    id: string;
    sku: string;
    name: string;
    type?: string;
    unitOfMeasure: string;
  };
  location: {
    id: string;
    code: string;
    name: string;
  };
}

export interface ExpiryAlertRow {
  id: string;
  stockLotId: string;
  severity: ExpiryAlertSeverity;
  status: ExpiryAlertStatus;
  origin?: 'PRODUCED' | 'PURCHASED' | 'MANUAL';
  expiresAt: string;
  daysUntilExpiry: number;
  quantityAtRisk: number;
  valueAtRiskCents: number;
  item: {
    id: string;
    sku: string;
    name: string;
    type?: string;
    unitOfMeasure: string;
  };
  location: {
    id: string;
    code: string;
    name: string;
  };
  stockLot?: {
    id: string;
    lotNumber: string;
    onHandQty: number;
    quarantinedQty: number;
  } | null;
}

export interface LowStockAlertRow {
  id: string;
  itemId: string;
  locationId: string;
  severity: LowStockAlertSeverity;
  status: LowStockAlertStatus;
  onHandQty: number;
  reservedQty: number;
  availableQty: number;
  effectiveThreshold: number;
  effectiveTargetQty: number | null;
  thresholdSource: ThresholdSource;
  suggestedOrderQty: number;
  preferredSupplierId: string | null;
  preferredSupplier?: {
    id: string;
    code: string;
    name: string;
    currency: string;
  } | null;
  item: {
    id: string;
    sku: string;
    name: string;
    type: string;
    unitOfMeasure: string;
    costPriceCents: number;
  };
  location: {
    id: string;
    code: string;
    name: string;
  };
}

export interface ReplenishmentDraftSummary {
  id: string;
  draftNumber: string;
  title: string;
  scope: ReplenishmentDraftScope;
  locationId: string | null;
  location?: { id: string; code: string; name: string } | null;
  status: ReplenishmentDraftStatus;
  lineCount: number;
  totalUnits: number;
  estimatedSubtotalCents: number;
  unassignedSupplierCount: number;
  generatedPoCount: number;
  createdAt: string;
}

export interface ReplenishmentDraftLineDto {
  id: string;
  itemId: string;
  locationId: string;
  supplierId: string | null;
  currentAvailableQty: number;
  effectiveThreshold: number;
  orderQty: number;
  unitCostCents: number;
  currency: string;
  generatedPurchaseOrderId: string | null;
  generatedPurchaseOrder?: {
    id: string;
    poNumber: string;
    status: string;
    totalCents: number;
  } | null;
  item: {
    id: string;
    sku: string;
    name: string;
    type: string;
    unitOfMeasure: string;
    costPriceCents: number;
  };
  location: { id: string; code: string; name: string };
  supplier: { id: string; code: string; name: string; currency: string } | null;
}

export interface ReplenishmentDraftDetail {
  id: string;
  draftNumber: string;
  title: string;
  scope: ReplenishmentDraftScope;
  locationId: string | null;
  location?: { id: string; code: string; name: string } | null;
  status: ReplenishmentDraftStatus;
  notes: string | null;
  lines: ReplenishmentDraftLineDto[];
}

export interface PoPreviewResponse {
  draftId: string;
  draftNumber: string;
  scope: ReplenishmentDraftScope;
  canGenerate: boolean;
  supplierGroups: Array<{
    supplierId: string;
    supplierName: string;
    supplierCode: string;
    currency: string;
    destinationLocationId: string;
    destinationLocationName: string;
    itemCount: number;
    totalUnits: number;
    estimatedSubtotalCents: number;
    items: Array<{
      itemId: string;
      sku: string;
      name: string;
      unitOfMeasure: string;
      totalOrderQty: number;
      unitCostCents: number;
      lineTotalCents: number;
      locationBreakdown: Array<{
        locationId: string;
        locationName: string;
        orderQty: number;
        draftLineId: string;
      }>;
    }>;
  }>;
  unassignedLines: Array<{
    lineId: string;
    itemId: string;
    sku: string;
    itemName: string;
    locationName: string;
  }>;
}

export async function fetchInAppNotifications(
  session: AuthSession,
  params?: { category?: string; unreadOnly?: boolean; limit?: number },
): Promise<{ items: StaffNotificationDto[]; unreadCount: number }> {
  const client = createAuthenticatedScaceClient(session);
  const res = await client.notifications.list({
    limit: params?.limit ?? 20,
    ...(params?.category ? { category: params.category as never } : {}),
    ...(params?.unreadOnly ? { unreadOnly: 'true' as const } : {}),
  });
  return {
    items: (res.items ?? []) as unknown as StaffNotificationDto[],
    unreadCount: (res as unknown as { unreadCount?: number }).unreadCount ?? 0,
  };
}

export async function markNotificationRead(session: AuthSession, id: string): Promise<void> {
  const client = createAuthenticatedScaceClient(session);
  await client.notifications.markRead(id);
}

export async function markAllNotificationsRead(session: AuthSession): Promise<void> {
  const client = createAuthenticatedScaceClient(session);
  await client.notifications.markAllRead();
}

export async function fetchExpiryPolicy(session: AuthSession): Promise<ExpiryPolicyDto> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.expiry.getPolicy()) as unknown as ExpiryPolicyDto;
}

export async function updateExpiryPolicy(
  session: AuthSession,
  patch: Partial<ExpiryPolicyDto>,
): Promise<ExpiryPolicyDto> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.expiry.updatePolicy({
    warningDays: patch.warningDays,
    criticalDays: patch.criticalDays,
    enforcementMode: patch.enforcementMode,
    autoQuarantineExpired: patch.autoQuarantineExpired,
    autoQuarantineOnCriticalDays: patch.autoQuarantineOnCriticalDays,
    scanIntervalMinutes: patch.scanIntervalMinutes,
    isScannerActive: patch.isScannerActive,
  })) as unknown as ExpiryPolicyDto;
}

export async function fetchExpirySummary(session: AuthSession, locationId?: string) {
  const client = createAuthenticatedScaceClient(session);
  return (await client.expiry.getSummary(locationId ? { locationId } : undefined)) as unknown as {
    openAlertCount: number;
    totalActiveLots: number;
    policy: ExpiryPolicyDto;
    buckets: Record<
      LotExpiryBucket,
      { lotCount: number; onHandQty: number; quarantinedQty: number; valueAtRiskCents: number }
    >;
  };
}

export async function fetchExpiryLots(
  session: AuthSession,
  params: {
    locationId?: string;
    itemType?: string;
    origin?: LotOrigin;
    bucket?: LotExpiryBucket;
    limit?: number;
  },
): Promise<{ items: ExpiryLotRow[] }> {
  const client = createAuthenticatedScaceClient(session);
  const res = await client.expiry.listLots({
    limit: params.limit ?? 100,
    ...(params.locationId ? { locationId: params.locationId } : {}),
    ...(params.itemType ? { itemType: params.itemType as never } : {}),
    ...(params.origin && params.origin !== 'ALL' ? { origin: params.origin as never } : {}),
    ...(params.bucket ? { bucket: params.bucket } : {}),
  });
  return { items: (res.items ?? []) as unknown as ExpiryLotRow[] };
}

export async function fetchExpiryAlerts(
  session: AuthSession,
  params: {
    status?: ExpiryAlertStatus;
    severity?: ExpiryAlertSeverity;
    locationId?: string;
    itemType?: string;
    origin?: LotOrigin;
  },
): Promise<{ items: ExpiryAlertRow[] }> {
  const client = createAuthenticatedScaceClient(session);
  const res = await client.expiry.listAlerts({
    limit: 100,
    ...(params.status ? { status: params.status } : {}),
    ...(params.severity ? { severity: params.severity } : {}),
    ...(params.locationId ? { locationId: params.locationId } : {}),
    ...(params.itemType ? { itemType: params.itemType as never } : {}),
    ...(params.origin && params.origin !== 'ALL' ? { origin: params.origin as never } : {}),
  });
  return { items: (res.items ?? []) as unknown as ExpiryAlertRow[] };
}

export async function triggerExpiryScan(session: AuthSession) {
  const client = createAuthenticatedScaceClient(session);
  return (await client.expiry.runScan()) as unknown as {
    lotsScanned: number;
    alertsCreated: number;
    alertsAutoResolved: number;
  };
}

export async function actOnExpiryAlert(
  session: AuthSession,
  alertId: string,
  action: 'acknowledge' | 'resolve' | 'dismiss',
  notes?: string,
) {
  const client = createAuthenticatedScaceClient(session);
  if (action === 'acknowledge') {
    return client.expiry.acknowledgeAlert(alertId, notes ? { notes } : {});
  }
  if (action === 'resolve') {
    return client.expiry.resolveAlert(alertId, notes ? { notes } : {});
  }
  return client.expiry.dismissAlert(alertId, notes ? { notes } : {});
}

export async function quarantineExpiryLot(
  session: AuthSession,
  lotId: string,
  body: { quantity?: number; reason?: string; notes?: string | null },
) {
  const client = createAuthenticatedScaceClient(session);
  return client.expiry.quarantineLot(lotId, body);
}

export async function writeOffExpiryLot(
  session: AuthSession,
  lotId: string,
  body: { quantity: number; source?: 'AUTO' | 'QUARANTINED' | 'ON_HAND'; reason: string },
) {
  const client = createAuthenticatedScaceClient(session);
  return client.expiry.writeOffLot(lotId, body);
}

export async function extendLotExpiryDate(
  session: AuthSession,
  lotId: string,
  body: { newExpiresAt: string; reason: string },
) {
  const client = createAuthenticatedScaceClient(session);
  return client.expiry.extendLotExpiry(lotId, body);
}

export async function fetchLowStockPolicy(session: AuthSession): Promise<LowStockPolicyDto> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.getPolicy()) as unknown as LowStockPolicyDto;
}

export async function updateLowStockPolicy(
  session: AuthSession,
  patch: Partial<LowStockPolicyDto>,
): Promise<LowStockPolicyDto> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.updatePolicy({
    defaultReorderPoint: patch.defaultReorderPoint,
    defaultTargetStockQty: patch.defaultTargetStockQty,
    scanIntervalMinutes: patch.scanIntervalMinutes,
    isScannerActive: patch.isScannerActive,
  })) as unknown as LowStockPolicyDto;
}

export async function upsertLocationThresholdOverride(
  session: AuthSession,
  body: {
    itemId: string;
    locationId: string;
    reorderPointOverride?: number | null;
    targetStockQtyOverride?: number | null;
    lowStockAlertsEnabled?: boolean;
  },
) {
  const client = createAuthenticatedScaceClient(session);
  return client.replenishment.upsertOverride(body);
}

export async function fetchLowStockThresholds(
  session: AuthSession,
  params?: { locationId?: string; itemId?: string; lowStockOnly?: boolean },
) {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.listThresholds({
    ...(params?.locationId ? { locationId: params.locationId } : {}),
    ...(params?.itemId ? { itemId: params.itemId } : {}),
    ...(params?.lowStockOnly ? { lowStockOnly: 'true' as const } : {}),
  })) as unknown as {
    policy: LowStockPolicyDto;
    items: Array<{
      itemId: string;
      sku: string;
      itemName: string;
      locationId: string;
      locationName: string;
      onHandQty: number;
      reservedQty: number;
      availableQty: number;
      effectiveThreshold: number;
      effectiveTargetQty: number | null;
      thresholdSource: ThresholdSource;
      reorderPointOverride: number | null;
      targetStockQtyOverride: number | null;
      lowStockAlertsEnabled: boolean;
      isLowStock: boolean;
    }>;
  };
}

export async function fetchLowStockSummary(session: AuthSession, locationId?: string) {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.getSummary(
    locationId ? { locationId } : undefined,
  )) as unknown as {
    policy: LowStockPolicyDto;
    openAlertCount: number;
    criticalCount: number;
    warningCount: number;
    activeDraftsCount: number;
  };
}

export async function triggerLowStockScan(session: AuthSession) {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.runScan()) as unknown as {
    pairsScanned: number;
    lowStockCount: number;
    alertsCreated: number;
    alertsAutoResolved: number;
  };
}

export async function fetchLowStockAlerts(
  session: AuthSession,
  params: {
    status?: LowStockAlertStatus;
    severity?: LowStockAlertSeverity;
    locationId?: string;
    itemType?: string;
  },
): Promise<{ items: LowStockAlertRow[] }> {
  const client = createAuthenticatedScaceClient(session);
  const res = await client.replenishment.listAlerts({
    limit: 100,
    ...(params.status ? { status: params.status } : {}),
    ...(params.severity ? { severity: params.severity } : {}),
    ...(params.locationId ? { locationId: params.locationId } : {}),
    ...(params.itemType ? { itemType: params.itemType as never } : {}),
  });
  return { items: (res.items ?? []) as unknown as LowStockAlertRow[] };
}

export async function actOnLowStockAlert(
  session: AuthSession,
  alertId: string,
  action: 'acknowledge' | 'resolve' | 'dismiss',
  notes?: string,
) {
  const client = createAuthenticatedScaceClient(session);
  if (action === 'acknowledge') {
    return client.replenishment.acknowledgeAlert(alertId, notes ? { notes } : {});
  }
  if (action === 'resolve') {
    return client.replenishment.resolveAlert(alertId, notes ? { notes } : {});
  }
  return client.replenishment.dismissAlert(alertId, notes ? { notes } : {});
}

export async function fetchReplenishmentDrafts(
  session: AuthSession,
  params?: { status?: ReplenishmentDraftStatus; scope?: ReplenishmentDraftScope },
): Promise<{ items: ReplenishmentDraftSummary[] }> {
  const client = createAuthenticatedScaceClient(session);
  const res = await client.replenishment.listDrafts({
    ...(params?.status ? { status: params.status } : {}),
    ...(params?.scope ? { scope: params.scope } : {}),
  });
  return { items: (res.items ?? []) as unknown as ReplenishmentDraftSummary[] };
}

export async function fetchReplenishmentDraft(
  session: AuthSession,
  draftId: string,
): Promise<ReplenishmentDraftDetail> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.getDraft(draftId)) as unknown as ReplenishmentDraftDetail;
}

export async function createReplenishmentDraft(
  session: AuthSession,
  body: {
    title?: string;
    scope: ReplenishmentDraftScope;
    locationId?: string | null;
    notes?: string | null;
    populateFromLowStock?: boolean;
    lines?: Array<{
      itemId: string;
      locationId: string;
      orderQty: number;
      supplierId?: string | null;
      sourceAlertId?: string | null;
    }>;
  },
): Promise<ReplenishmentDraftDetail> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.createDraft(body)) as unknown as ReplenishmentDraftDetail;
}

export async function populateReplenishmentDraft(session: AuthSession, draftId: string) {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.populateDraft(draftId)) as unknown as {
    addedOrUpdatedCount: number;
    draft: ReplenishmentDraftDetail;
  };
}

export async function addReplenishmentDraftLine(
  session: AuthSession,
  draftId: string,
  body: {
    itemId: string;
    locationId: string;
    orderQty?: number;
    supplierId?: string | null;
    sourceAlertId?: string | null;
  },
): Promise<ReplenishmentDraftDetail> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.addDraftLine(
    draftId,
    body,
  )) as unknown as ReplenishmentDraftDetail;
}

export async function updateReplenishmentDraftLine(
  session: AuthSession,
  draftId: string,
  lineId: string,
  body: { orderQty?: number; supplierId?: string | null; unitCostCents?: number },
): Promise<ReplenishmentDraftDetail> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.updateDraftLine(
    draftId,
    lineId,
    body,
  )) as unknown as ReplenishmentDraftDetail;
}

export async function deleteReplenishmentDraftLine(
  session: AuthSession,
  draftId: string,
  lineId: string,
): Promise<ReplenishmentDraftDetail> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.deleteDraftLine(
    draftId,
    lineId,
  )) as unknown as ReplenishmentDraftDetail;
}

export async function previewDraftPurchaseOrders(
  session: AuthSession,
  draftId: string,
  defaultLocationId?: string | null,
): Promise<PoPreviewResponse> {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.previewPos(
    draftId,
    defaultLocationId ? { defaultLocationId } : {},
  )) as unknown as PoPreviewResponse;
}

export async function generateDraftPurchaseOrders(
  session: AuthSession,
  draftId: string,
  body?: { defaultLocationId?: string | null; notes?: string | null },
) {
  const client = createAuthenticatedScaceClient(session);
  return (await client.replenishment.generatePos(draftId, body ?? {})) as unknown as {
    draftId: string;
    draftNumber: string;
    purchaseOrdersCreated: number;
    purchaseOrders: Array<{
      id: string;
      poNumber: string;
      supplier: { id: string; name: string };
      location: { id: string; name: string };
      totalCents: number;
      currency: string;
    }>;
  };
}

export async function fetchActiveSuppliersList(session: AuthSession) {
  const client = createAuthenticatedScaceClient(session);
  const res = await client.suppliers.listSuppliers({ limit: 100 });
  return (res.items ?? []) as unknown as Array<{
    id: string;
    code: string;
    name: string;
    currency: string;
  }>;
}
