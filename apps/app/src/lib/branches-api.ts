import { isScaceApiError, type ScaceSdk } from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';
import {
  type ApiEmploymentType,
  type ApiStaffStatus,
  EMPLOYMENT_TYPE_LABELS,
  mergeBranchAssignmentsIntoMetadata,
  STAFF_STATUS_LABELS,
} from '@/lib/staff-api';
import type { BranchType, BranchZone, StaffBranchAssignment, ZoneStatus } from '@/types/erp';

export { getApiErrorMessage };

export type ApiLocationType = 'WAREHOUSE' | 'RETAIL_STORE';
export type ApiLocationStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type UiBranchStatusLabel = 'Operational' | 'Maintenance' | 'Archived';

type ApiLocationRecord = Awaited<ReturnType<ScaceSdk['locations']['getLocation']>>;
type ApiBalanceRecord = Awaited<ReturnType<ScaceSdk['inventory']['listBalances']>>['items'][number];
type ApiItemRecord = Awaited<ReturnType<ScaceSdk['items']['listItems']>>['items'][number];
type ApiStaffRecord = Awaited<ReturnType<ScaceSdk['staff']['listStaff']>>['items'][number];
type ApiPurchaseOrderRecord = Awaited<
  ReturnType<ScaceSdk['purchaseOrders']['listPurchaseOrders']>
>['items'][number];
type ApiTransferRecord = Awaited<
  ReturnType<ScaceSdk['inventory']['listTransfers']>
>['items'][number];
type ApiAuditLogRecord = Awaited<
  ReturnType<ScaceSdk['organizations']['getAuditLogs']>
>['items'][number];

export interface ErpBranchMetadata {
  facilitySubtype?: BranchType;
  managerStaffId?: string;
  capacityTotal?: number;
  operatingHours?: string;
  defaultReceivingZone?: string;
  capacityAlertThreshold?: number;
  allowInterBranchTransfers?: boolean;
  autoLowStockAlerts?: boolean;
  zones?: BranchZone[];
  notes?: string;
}

export interface ErpBranchRecord {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  apiType: ApiLocationType;
  type: BranchType;
  apiStatus: ApiLocationStatus;
  status: UiBranchStatusLabel;
  isDefault: boolean;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  timezone: string;
  phone: string;
  email: string;
  managerStaffId: string;
  capacityTotal: number;
  operatingHours: string;
  defaultReceivingZone: string;
  capacityAlertThreshold: number;
  allowInterBranchTransfers: boolean;
  autoLowStockAlerts: boolean;
  zones: BranchZone[];
  notes: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  rawMetadata: Record<string, unknown> | null;
}

export interface BranchListSummaryRow extends ErpBranchRecord {
  storedSkuCount: number;
  totalUnits: number;
  reservedUnits: number;
  availableUnits: number;
  utilizationPct: number;
  inventoryValueCents: number;
}

export interface BranchesDirectoryData {
  branches: BranchListSummaryRow[];
  defaultCurrency: string;
  totalUnitsAcrossNetwork: number;
  totalSkuPositions: number;
  activeCount: number;
  inactiveCount: number;
  archivedCount: number;
}

export interface BranchInventoryRow {
  itemId: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  type: ApiItemRecord['type'];
  itemStatus: ApiItemRecord['status'];
  onHandQty: number;
  reservedQty: number;
  availableQty: number;
  reorderPoint: number;
  costPriceCents: number;
  salePriceCents: number;
  currency: string;
  stockValueCents: number;
  updatedAt: string | null;
}

export interface BranchStaffMemberRow {
  id: string;
  employeeCode: string | null;
  displayName: string;
  initials: string;
  avatarColor: string;
  workEmail: string;
  phone: string | null;
  jobTitle: string | null;
  departmentName: string;
  apiStatus: ApiStaffStatus;
  statusLabel: string;
  employmentType: ApiEmploymentType;
  employmentLabel: string;
  locationId: string | null;
  scope: 'Primary' | 'Secondary';
  zones: string;
  branchAssignments: StaffBranchAssignment[];
  rawMetadata: Record<string, unknown> | null;
}

export interface BranchInboundPoRow {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  supplierCode: string;
  status: ApiPurchaseOrderRecord['status'];
  statusLabel: string;
  currency: string;
  totalCents: number;
  expectedAt: string | null;
  createdAt: string;
}

export interface BranchTransferRow {
  id: string;
  transferNumber: string;
  direction: 'INBOUND' | 'OUTBOUND';
  fromLocationId: string;
  fromLocationCode: string;
  fromLocationName: string;
  toLocationId: string;
  toLocationCode: string;
  toLocationName: string;
  status: ApiTransferRecord['status'];
  priority: ApiTransferRecord['priority'];
  totalRequestedQty: number;
  totalDispatchedQty: number;
  totalReceivedQty: number;
  createdAt: string;
}

export interface BranchAuditEntry {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorUserId: string | null;
  ipAddress: string | null;
  createdAt: string;
  summary: string;
}

export interface BranchDetailData {
  branch: ErpBranchRecord;
  allBranches: ErpBranchRecord[];
  defaultCurrency: string;
  balances: ApiBalanceRecord[];
  inventoryRows: BranchInventoryRow[];
  totalUnitsStored: number;
  reservedUnitsStored: number;
  availableUnitsStored: number;
  storedSkuCount: number;
  lowStockCount: number;
  inventoryValueCents: number;
  utilizationPct: number;
  assignedStaff: BranchStaffMemberRow[];
  unassignedStaff: BranchStaffMemberRow[];
  inboundPurchaseOrders: BranchInboundPoRow[];
  transfers: BranchTransferRow[];
  auditLogs: BranchAuditEntry[];
}

export interface CreateBranchPayload {
  code: string;
  name: string;
  type: BranchType;
  status?: 'ACTIVE' | 'INACTIVE';
  isDefault?: boolean;
  addressLine1?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  timezone?: string;
  phone?: string;
  email?: string;
  operatingHours?: string;
  capacityTotal?: number;
  notes?: string;
}

export interface UpdateBranchPayload {
  code?: string;
  name?: string;
  type?: BranchType;
  status?: 'ACTIVE' | 'INACTIVE';
  isDefault?: boolean;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  timezone?: string | null;
  phone?: string | null;
  email?: string | null;
  erpPatch?: Partial<ErpBranchMetadata>;
}

export interface UpsertBranchZonePayload {
  id?: string;
  code: string;
  name: string;
  temperature: string;
  racks: number;
  binRange?: string;
  utilizationPct: number;
  status: ZoneStatus;
}

const AVATAR_PALETTE = [
  '#4F46E5',
  '#0D9488',
  '#2563EB',
  '#7C3AED',
  '#D97706',
  '#059669',
  '#DC2626',
  '#475569',
];

function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? '#4F46E5';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return (parts[0]?.slice(0, 2) ?? 'SC').toUpperCase();
  return `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`.toUpperCase();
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

function cleanNullableString(val: string | null | undefined): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  const trimmed = val.trim();
  return trimmed ? trimmed : null;
}

export function sanitizeLocationCode(raw: string, fallback = 'LOC-01'): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || fallback;
}

export function mapBranchTypeToApi(type: BranchType): ApiLocationType {
  return type === 'Hub' ? 'WAREHOUSE' : 'RETAIL_STORE';
}

export function mapApiTypeToBranchType(apiType: ApiLocationType, subtype?: unknown): BranchType {
  if (subtype === 'Hub' || subtype === 'Flagship' || subtype === 'Retail') {
    if (apiType === 'WAREHOUSE' && subtype !== 'Hub') {
      return 'Hub';
    }
    if (apiType === 'RETAIL_STORE' && subtype === 'Hub') {
      return 'Retail';
    }
    return subtype;
  }
  return apiType === 'WAREHOUSE' ? 'Hub' : 'Retail';
}

export function formatLocationStatusLabel(status: ApiLocationStatus): UiBranchStatusLabel {
  if (status === 'ACTIVE') return 'Operational';
  if (status === 'ARCHIVED') return 'Archived';
  return 'Maintenance';
}

export function formatLocationTypeLabel(type: BranchType): string {
  if (type === 'Hub') return 'Wholesale Hub';
  if (type === 'Flagship') return 'Flagship Store';
  return 'Retail Store';
}

function sanitizeZone(raw: unknown): BranchZone | null {
  if (!isPlainRecord(raw)) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  const code = typeof raw.code === 'string' && raw.code.trim() ? raw.code.trim().toUpperCase() : '';
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : '';
  if (!id || !code || !name) return null;
  const racks =
    typeof raw.racks === 'number' && Number.isFinite(raw.racks) && raw.racks > 0
      ? Math.round(raw.racks)
      : 16;
  const utilizationPct =
    typeof raw.utilizationPct === 'number' && Number.isFinite(raw.utilizationPct)
      ? Math.max(0, Math.min(100, Math.round(raw.utilizationPct)))
      : 0;
  const rawStatus = raw.status;
  const status: ZoneStatus =
    rawStatus === 'Near Full' ||
    rawStatus === 'Receiving' ||
    rawStatus === 'QA Hold' ||
    rawStatus === 'Operational'
      ? rawStatus
      : utilizationPct >= 90
        ? 'Near Full'
        : 'Operational';

  return {
    id,
    code,
    name,
    temperature:
      typeof raw.temperature === 'string' && raw.temperature.trim()
        ? raw.temperature.trim()
        : '20°C',
    racks,
    utilizationPct,
    binRange:
      typeof raw.binRange === 'string' && raw.binRange.trim()
        ? raw.binRange.trim()
        : `${code}-01 → ${code}-${racks}`,
    skuCount: typeof raw.skuCount === 'number' ? raw.skuCount : undefined,
    status,
  };
}

export function extractBranchMetadata(metadata: unknown): ErpBranchMetadata {
  if (!isPlainRecord(metadata)) return {};
  const erpRaw = metadata.erp;
  if (!isPlainRecord(erpRaw)) return {};

  const zones: BranchZone[] = [];
  if (Array.isArray(erpRaw.zones)) {
    for (const item of erpRaw.zones) {
      const z = sanitizeZone(item);
      if (z) zones.push(z);
    }
  }

  return {
    facilitySubtype:
      erpRaw.facilitySubtype === 'Hub' ||
      erpRaw.facilitySubtype === 'Flagship' ||
      erpRaw.facilitySubtype === 'Retail'
        ? erpRaw.facilitySubtype
        : undefined,
    managerStaffId: typeof erpRaw.managerStaffId === 'string' ? erpRaw.managerStaffId : undefined,
    capacityTotal:
      typeof erpRaw.capacityTotal === 'number' &&
      Number.isFinite(erpRaw.capacityTotal) &&
      erpRaw.capacityTotal > 0
        ? Math.round(erpRaw.capacityTotal)
        : undefined,
    operatingHours:
      typeof erpRaw.operatingHours === 'string' && erpRaw.operatingHours.trim()
        ? erpRaw.operatingHours.trim()
        : undefined,
    defaultReceivingZone:
      typeof erpRaw.defaultReceivingZone === 'string' ? erpRaw.defaultReceivingZone : undefined,
    capacityAlertThreshold:
      typeof erpRaw.capacityAlertThreshold === 'number' &&
      Number.isFinite(erpRaw.capacityAlertThreshold)
        ? Math.max(50, Math.min(100, Math.round(erpRaw.capacityAlertThreshold)))
        : undefined,
    allowInterBranchTransfers:
      typeof erpRaw.allowInterBranchTransfers === 'boolean'
        ? erpRaw.allowInterBranchTransfers
        : undefined,
    autoLowStockAlerts:
      typeof erpRaw.autoLowStockAlerts === 'boolean' ? erpRaw.autoLowStockAlerts : undefined,
    zones: zones.length > 0 || Array.isArray(erpRaw.zones) ? zones : undefined,
    notes: typeof erpRaw.notes === 'string' ? erpRaw.notes : undefined,
  };
}

export function mergeBranchErpMetadata(
  existingMetadata: unknown,
  erpPatch: Partial<ErpBranchMetadata>,
): Record<string, unknown> {
  const base = isPlainRecord(existingMetadata) ? { ...existingMetadata } : {};
  const prevErp = extractBranchMetadata(existingMetadata);
  const mergedErp: Record<string, unknown> = {
    ...prevErp,
    ...erpPatch,
  };
  for (const key of Object.keys(mergedErp)) {
    if (mergedErp[key] === undefined) {
      delete mergedErp[key];
    }
  }
  return {
    ...base,
    erp: mergedErp,
  };
}

export function mapApiLocationToErpBranch(loc: ApiLocationRecord): ErpBranchRecord {
  const meta = extractBranchMetadata(loc.metadata);
  const branchType = mapApiTypeToBranchType(loc.type, meta.facilitySubtype);
  const defaultCapacity = branchType === 'Hub' ? 8000 : 1800;
  const zones = meta.zones ?? [];

  return {
    id: loc.id,
    organizationId: loc.organizationId,
    code: loc.code,
    name: loc.name,
    apiType: loc.type,
    type: branchType,
    apiStatus: loc.status,
    status: formatLocationStatusLabel(loc.status),
    isDefault: loc.isDefault,
    addressLine1: loc.addressLine1 ?? '',
    addressLine2: loc.addressLine2 ?? '',
    city: loc.city ?? '',
    state: loc.state ?? '',
    postalCode: loc.postalCode ?? '',
    country: loc.country ?? '',
    timezone: loc.timezone ?? '',
    phone: loc.phone ?? '',
    email: loc.email ?? '',
    managerStaffId: meta.managerStaffId ?? '',
    capacityTotal: meta.capacityTotal ?? defaultCapacity,
    operatingHours: meta.operatingHours ?? 'Mon–Sat, 08:00–20:00',
    defaultReceivingZone: meta.defaultReceivingZone ?? zones[0]?.code ?? '',
    capacityAlertThreshold: meta.capacityAlertThreshold ?? 90,
    allowInterBranchTransfers: meta.allowInterBranchTransfers ?? true,
    autoLowStockAlerts: meta.autoLowStockAlerts ?? true,
    zones,
    notes: meta.notes ?? '',
    archivedAt: loc.archivedAt,
    createdAt: loc.createdAt,
    updatedAt: loc.updatedAt,
    rawMetadata: isPlainRecord(loc.metadata) ? loc.metadata : null,
  };
}

function extractItemCategory(metadata: unknown, type: ApiItemRecord['type']): string {
  if (isPlainRecord(metadata) && isPlainRecord(metadata.erp)) {
    const cat = metadata.erp.category;
    if (typeof cat === 'string' && cat.trim()) return cat.trim();
  }
  if (type === 'RAW_MATERIAL') return 'Raw Materials';
  if (type === 'CONSUMABLE') return 'Consumables';
  if (type === 'SERVICE') return 'Services';
  return 'Merchandise';
}

function extractStaffBranchAssignments(
  metadata: unknown,
  primaryLocationId: string | null,
): StaffBranchAssignment[] {
  const secondary: StaffBranchAssignment[] = [];
  if (isPlainRecord(metadata) && isPlainRecord(metadata.erp)) {
    const rawList = metadata.erp.assignedBranches;
    if (Array.isArray(rawList)) {
      for (const entry of rawList) {
        if (!isPlainRecord(entry) || typeof entry.branchId !== 'string') continue;
        secondary.push({
          branchId: entry.branchId,
          zones:
            typeof entry.zones === 'string' && entry.zones.trim()
              ? entry.zones
              : 'All Active Zones',
          scope: entry.scope === 'Primary' ? 'Primary' : 'Secondary',
        });
      }
    }
  }

  if (!primaryLocationId) {
    return secondary;
  }

  const existingPrimary = secondary.find((a) => a.branchId === primaryLocationId);
  const others = secondary
    .filter((a) => a.branchId !== primaryLocationId)
    .map((a) => ({ ...a, scope: 'Secondary' as const }));

  return [
    {
      branchId: primaryLocationId,
      zones: existingPrimary?.zones ?? 'All Active Zones',
      scope: 'Primary',
    },
    ...others,
  ];
}

function formatPoStatus(status: ApiPurchaseOrderRecord['status']): string {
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

function mapStaffToBranchRow(
  raw: ApiStaffRecord,
  targetBranchId: string,
): { row: BranchStaffMemberRow; isAssigned: boolean } {
  const displayName = raw.displayName?.trim() || `${raw.firstName} ${raw.lastName}`.trim();
  const assignments = extractStaffBranchAssignments(raw.metadata, raw.locationId);
  const assignment = assignments.find((a) => a.branchId === targetBranchId);
  const isPrimary = raw.locationId === targetBranchId;
  const isAssigned = isPrimary || Boolean(assignment);

  return {
    isAssigned,
    row: {
      id: raw.id,
      employeeCode: raw.employeeCode,
      displayName,
      initials: getInitials(displayName),
      avatarColor: getAvatarColor(raw.id || raw.workEmail),
      workEmail: raw.workEmail,
      phone: raw.phone,
      jobTitle: raw.jobTitle,
      departmentName: raw.department?.name ?? 'Operations',
      apiStatus: raw.status,
      statusLabel: STAFF_STATUS_LABELS[raw.status] ?? raw.status,
      employmentType: raw.employmentType,
      employmentLabel: EMPLOYMENT_TYPE_LABELS[raw.employmentType] ?? raw.employmentType,
      locationId: raw.locationId,
      scope: isPrimary ? 'Primary' : 'Secondary',
      zones: assignment?.zones ?? (isPrimary ? 'All Active Zones' : 'Receiving & Stock'),
      branchAssignments: assignments,
      rawMetadata: isPlainRecord(raw.metadata) ? raw.metadata : null,
    },
  };
}

function formatLocationAuditSummary(entry: ApiAuditLogRecord): string {
  const actionMap: Record<string, string> = {
    'location.created': 'Created branch location',
    'location.updated': 'Updated branch configuration',
    'location.archived': 'Archived branch location',
    'location.restored': 'Restored branch location',
    'inventory.adjusted': 'Adjusted branch inventory stock',
    'inventory.transferred': 'Processed inter-branch transfer',
  };
  return actionMap[entry.action] ?? entry.action;
}

async function listAllLocations(sdk: ScaceSdk): Promise<ApiLocationRecord[]> {
  const all: ApiLocationRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.locations.listLocations({
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 15);
  return all;
}

async function listAllBalances(sdk: ScaceSdk, locationId?: string): Promise<ApiBalanceRecord[]> {
  const all: ApiBalanceRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.inventory.listBalances({
      locationId,
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 20);
  return all;
}

async function listAllItems(sdk: ScaceSdk): Promise<ApiItemRecord[]> {
  const all: ApiItemRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.items.listItems({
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

async function listAllStaff(sdk: ScaceSdk): Promise<ApiStaffRecord[]> {
  const all: ApiStaffRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.staff.listStaff({
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 15);
  return all;
}

async function fetchDefaultCurrency(sdk: ScaceSdk): Promise<string> {
  try {
    const org = await sdk.organizations.getCurrentOrganization();
    const settings = org.settings as { defaultCurrency?: unknown } | undefined;
    if (typeof settings?.defaultCurrency === 'string' && settings.defaultCurrency.length === 3) {
      return settings.defaultCurrency.toUpperCase();
    }
  } catch {
    // Graceful fallback when organization settings endpoint is restricted
  }
  return 'USD';
}

export async function fetchBranchesDirectoryData(
  session: AuthSession | null,
): Promise<BranchesDirectoryData> {
  const { sdk } = requireClientForOrganization(session);

  const [rawLocations, rawBalances, rawItems, defaultCurrency] = await Promise.all([
    listAllLocations(sdk),
    listAllBalances(sdk).catch(() => [] as ApiBalanceRecord[]),
    listAllItems(sdk).catch(() => [] as ApiItemRecord[]),
    fetchDefaultCurrency(sdk),
  ]);

  const itemCostMap = new Map<string, number>();
  for (const item of rawItems) {
    itemCostMap.set(item.id, item.costPriceCents);
  }

  const statsByLocation = new Map<
    string,
    {
      skuIds: Set<string>;
      totalUnits: number;
      reservedUnits: number;
      availableUnits: number;
      valueCents: number;
    }
  >();

  for (const bal of rawBalances) {
    const entry = statsByLocation.get(bal.locationId) ?? {
      skuIds: new Set<string>(),
      totalUnits: 0,
      reservedUnits: 0,
      availableUnits: 0,
      valueCents: 0,
    };
    if (bal.onHandQty > 0) {
      entry.skuIds.add(bal.itemId);
    }
    entry.totalUnits += bal.onHandQty;
    entry.reservedUnits += bal.reservedQty;
    entry.availableUnits += bal.availableQty;
    const costCents = itemCostMap.get(bal.itemId) ?? 0;
    entry.valueCents += Math.max(0, bal.onHandQty) * costCents;
    statsByLocation.set(bal.locationId, entry);
  }

  const branches: BranchListSummaryRow[] = rawLocations.map((loc) => {
    const mapped = mapApiLocationToErpBranch(loc);
    const stats = statsByLocation.get(loc.id);
    const totalUnits = stats?.totalUnits ?? 0;
    const utilizationPct =
      mapped.capacityTotal > 0
        ? Math.min(100, Math.round((totalUnits / mapped.capacityTotal) * 100))
        : 0;

    return {
      ...mapped,
      storedSkuCount: stats?.skuIds.size ?? 0,
      totalUnits,
      reservedUnits: stats?.reservedUnits ?? 0,
      availableUnits: stats?.availableUnits ?? 0,
      utilizationPct,
      inventoryValueCents: stats?.valueCents ?? 0,
    };
  });

  const totalUnitsAcrossNetwork = branches.reduce((sum, b) => sum + b.totalUnits, 0);
  const totalSkuPositions = branches.reduce((sum, b) => sum + b.storedSkuCount, 0);

  return {
    branches,
    defaultCurrency,
    totalUnitsAcrossNetwork,
    totalSkuPositions,
    activeCount: branches.filter((b) => b.apiStatus === 'ACTIVE').length,
    inactiveCount: branches.filter((b) => b.apiStatus === 'INACTIVE').length,
    archivedCount: branches.filter((b) => b.apiStatus === 'ARCHIVED').length,
  };
}

export async function createBranchLocation(
  session: AuthSession | null,
  input: CreateBranchPayload,
): Promise<ErpBranchRecord> {
  const { sdk } = requireClientForOrganization(session);
  const name = input.name.trim();
  if (!name) {
    throw new Error('Location name is required.');
  }
  const code = sanitizeLocationCode(input.code, `BR-${Date.now().toString(36).toUpperCase()}`);
  const apiType = mapBranchTypeToApi(input.type);
  const status = input.status ?? 'ACTIVE';
  const capacityTotal =
    typeof input.capacityTotal === 'number' &&
    Number.isFinite(input.capacityTotal) &&
    input.capacityTotal > 0
      ? Math.round(input.capacityTotal)
      : input.type === 'Hub'
        ? 8000
        : 1800;

  const defaultZones: BranchZone[] = [
    {
      id: `ZN-${Date.now().toString(36).toUpperCase()}`,
      code: 'ZONE-01',
      name: 'Primary Stock Zone',
      temperature: '20°C',
      racks: input.type === 'Hub' ? 32 : 12,
      binRange: input.type === 'Hub' ? 'ZONE-01-01 → ZONE-01-32' : 'ZONE-01-01 → ZONE-01-12',
      utilizationPct: 0,
      status: 'Operational',
    },
  ];

  const metadata = mergeBranchErpMetadata(null, {
    facilitySubtype: input.type,
    capacityTotal,
    operatingHours: input.operatingHours?.trim() || 'Mon–Sat, 08:00–20:00',
    defaultReceivingZone: 'ZONE-01',
    capacityAlertThreshold: 90,
    allowInterBranchTransfers: true,
    autoLowStockAlerts: true,
    zones: defaultZones,
    notes: input.notes?.trim() || undefined,
  });

  const created = await sdk.locations.createLocation({
    code,
    name,
    type: apiType,
    status,
    isDefault: Boolean(input.isDefault && status === 'ACTIVE'),
    addressLine1: cleanNullableString(input.addressLine1),
    city: cleanNullableString(input.city),
    state: cleanNullableString(input.state),
    postalCode: cleanNullableString(input.postalCode),
    country: cleanNullableString(input.country),
    timezone: cleanNullableString(input.timezone),
    phone: cleanNullableString(input.phone),
    email: cleanNullableString(input.email),
    metadata,
  });

  return mapApiLocationToErpBranch(created);
}

export async function fetchBranchDetailData(
  session: AuthSession | null,
  branchIdOrCode: string,
): Promise<BranchDetailData | null> {
  const { sdk } = requireClientForOrganization(session);

  let location: ApiLocationRecord | null = null;
  try {
    location = await sdk.locations.getLocation(branchIdOrCode);
  } catch (err) {
    if (!isScaceApiError(err) || err.statusCode !== 404) {
      throw err;
    }
    const allLocs = await listAllLocations(sdk);
    const matched = allLocs.find(
      (l) => l.code.toLowerCase() === branchIdOrCode.toLowerCase() || l.id === branchIdOrCode,
    );
    if (!matched) {
      return null;
    }
    location = await sdk.locations.getLocation(matched.id);
  }

  const branch = mapApiLocationToErpBranch(location);

  const [
    allLocations,
    balances,
    rawItems,
    rawStaff,
    poRes,
    outboundTransfersRes,
    inboundTransfersRes,
    auditRes,
    defaultCurrency,
  ] = await Promise.all([
    listAllLocations(sdk),
    listAllBalances(sdk, branch.id).catch(() => [] as ApiBalanceRecord[]),
    listAllItems(sdk).catch(() => [] as ApiItemRecord[]),
    listAllStaff(sdk).catch(() => [] as ApiStaffRecord[]),
    sdk.purchaseOrders
      .listPurchaseOrders({ locationId: branch.id, limit: 100 })
      .catch(() => ({ items: [] as ApiPurchaseOrderRecord[] })),
    sdk.inventory
      .listTransfers({ fromLocationId: branch.id, limit: 50 })
      .catch(() => ({ items: [] as ApiTransferRecord[] })),
    sdk.inventory
      .listTransfers({ toLocationId: branch.id, limit: 50 })
      .catch(() => ({ items: [] as ApiTransferRecord[] })),
    sdk.organizations
      .getAuditLogs({ limit: 80 })
      .catch(() => ({ items: [] as ApiAuditLogRecord[] })),
    fetchDefaultCurrency(sdk),
  ]);

  const balanceByItemId = new Map<string, ApiBalanceRecord>();
  for (const bal of balances) {
    balanceByItemId.set(bal.itemId, bal);
  }

  const physicalItems = rawItems.filter(
    (item) => item.type !== 'SERVICE' && item.variantKind !== 'TEMPLATE',
  );

  const inventoryRows: BranchInventoryRow[] = physicalItems
    .map((item) => {
      const bal = balanceByItemId.get(item.id);
      const onHandQty = bal?.onHandQty ?? 0;
      const reservedQty = bal?.reservedQty ?? 0;
      const availableQty = bal?.availableQty ?? 0;
      const stockValueCents = Math.max(0, onHandQty) * item.costPriceCents;
      return {
        itemId: item.id,
        sku: item.sku,
        name: item.name,
        category: extractItemCategory(item.metadata, item.type),
        unit: item.unitOfMeasure || 'unit',
        type: item.type,
        itemStatus: item.status,
        onHandQty,
        reservedQty,
        availableQty,
        reorderPoint: item.reorderPoint ?? 0,
        costPriceCents: item.costPriceCents,
        salePriceCents: item.salePriceCents,
        currency: item.currency || defaultCurrency,
        stockValueCents,
        updatedAt: bal?.updatedAt ?? null,
      };
    })
    .sort((a, b) => {
      if (a.onHandQty > 0 && b.onHandQty === 0) return -1;
      if (a.onHandQty === 0 && b.onHandQty > 0) return 1;
      return a.sku.localeCompare(b.sku);
    });

  const totalUnitsStored = balances.reduce((sum, b) => sum + b.onHandQty, 0);
  const reservedUnitsStored = balances.reduce((sum, b) => sum + b.reservedQty, 0);
  const availableUnitsStored = balances.reduce((sum, b) => sum + b.availableQty, 0);
  const storedSkuCount = inventoryRows.filter((r) => r.onHandQty > 0).length;
  const lowStockCount = inventoryRows.filter(
    (r) => r.reorderPoint > 0 && r.onHandQty <= r.reorderPoint,
  ).length;
  const inventoryValueCents = inventoryRows.reduce((sum, r) => sum + r.stockValueCents, 0);
  const utilizationPct =
    branch.capacityTotal > 0
      ? Math.min(100, Math.round((totalUnitsStored / branch.capacityTotal) * 100))
      : 0;

  const assignedStaff: BranchStaffMemberRow[] = [];
  const unassignedStaff: BranchStaffMemberRow[] = [];
  for (const staff of rawStaff) {
    const mapped = mapStaffToBranchRow(staff, branch.id);
    if (mapped.isAssigned) {
      assignedStaff.push(mapped.row);
    } else if (staff.status !== 'OFFBOARDED') {
      unassignedStaff.push(mapped.row);
    }
  }

  const inboundPurchaseOrders: BranchInboundPoRow[] = poRes.items
    .filter((po) => po.status !== 'RECEIVED' && po.status !== 'CANCELLED')
    .map((po) => ({
      id: po.id,
      poNumber: po.poNumber,
      supplierId: po.supplierId,
      supplierName: po.supplier.name,
      supplierCode: po.supplier.code,
      status: po.status,
      statusLabel: formatPoStatus(po.status),
      currency: po.currency,
      totalCents: po.totalCents,
      expectedAt: po.expectedAt,
      createdAt: po.createdAt,
    }));

  const transfersMap = new Map<string, BranchTransferRow>();
  for (const tr of [...inboundTransfersRes.items, ...outboundTransfersRes.items]) {
    if (transfersMap.has(tr.id)) continue;
    const isInbound = tr.toLocationId === branch.id;
    const lines = tr.lines ?? [];
    const totalRequestedQty = lines.reduce(
      (sum, line) => sum + (line.requestedQty ?? line.quantity ?? 0),
      0,
    );
    const totalDispatchedQty = lines.reduce((sum, line) => sum + (line.dispatchedQty ?? 0), 0);
    const totalReceivedQty = lines.reduce((sum, line) => sum + (line.receivedQty ?? 0), 0);
    transfersMap.set(tr.id, {
      id: tr.id,
      transferNumber: tr.transferNumber,
      direction: isInbound ? 'INBOUND' : 'OUTBOUND',
      fromLocationId: tr.fromLocationId,
      fromLocationCode: tr.fromLocation.code,
      fromLocationName: tr.fromLocation.name,
      toLocationId: tr.toLocationId,
      toLocationCode: tr.toLocation.code,
      toLocationName: tr.toLocation.name,
      status: tr.status,
      priority: tr.priority,
      totalRequestedQty,
      totalDispatchedQty,
      totalReceivedQty,
      createdAt: tr.createdAt,
    });
  }

  const auditLogs: BranchAuditEntry[] = auditRes.items
    .filter((entry) => {
      if (entry.resourceId === branch.id) return true;
      if (isPlainRecord(entry.metadata) && entry.metadata.locationId === branch.id) return true;
      return false;
    })
    .slice(0, 30)
    .map((entry) => ({
      id: entry.id,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      actorUserId: entry.actorUserId,
      ipAddress: entry.ipAddress,
      createdAt: entry.createdAt,
      summary: formatLocationAuditSummary(entry),
    }));

  return {
    branch,
    allBranches: allLocations.map(mapApiLocationToErpBranch),
    defaultCurrency,
    balances,
    inventoryRows,
    totalUnitsStored,
    reservedUnitsStored,
    availableUnitsStored,
    storedSkuCount,
    lowStockCount,
    inventoryValueCents,
    utilizationPct,
    assignedStaff,
    unassignedStaff,
    inboundPurchaseOrders,
    transfers: Array.from(transfersMap.values()),
    auditLogs,
  };
}

export async function updateBranchLocation(
  session: AuthSession | null,
  currentBranch: ErpBranchRecord,
  patch: UpdateBranchPayload,
): Promise<ErpBranchRecord> {
  const { sdk } = requireClientForOrganization(session);
  if (currentBranch.apiStatus === 'ARCHIVED') {
    throw new Error('Restore this archived branch before editing settings or storage zones.');
  }

  const nextSubtype = patch.type ?? currentBranch.type;
  const mergedErpPatch: Partial<ErpBranchMetadata> = {
    ...(patch.erpPatch ?? {}),
    ...(patch.type !== undefined ? { facilitySubtype: nextSubtype } : {}),
  };

  const metadata =
    Object.keys(mergedErpPatch).length > 0
      ? mergeBranchErpMetadata(currentBranch.rawMetadata, mergedErpPatch)
      : undefined;

  const updated = await sdk.locations.updateLocation(currentBranch.id, {
    ...(patch.code !== undefined ? { code: sanitizeLocationCode(patch.code) } : {}),
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.type !== undefined ? { type: mapBranchTypeToApi(patch.type) } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.isDefault !== undefined ? { isDefault: patch.isDefault } : {}),
    ...(patch.addressLine1 !== undefined
      ? { addressLine1: cleanNullableString(patch.addressLine1) }
      : {}),
    ...(patch.addressLine2 !== undefined
      ? { addressLine2: cleanNullableString(patch.addressLine2) }
      : {}),
    ...(patch.city !== undefined ? { city: cleanNullableString(patch.city) } : {}),
    ...(patch.state !== undefined ? { state: cleanNullableString(patch.state) } : {}),
    ...(patch.postalCode !== undefined
      ? { postalCode: cleanNullableString(patch.postalCode) }
      : {}),
    ...(patch.country !== undefined ? { country: cleanNullableString(patch.country) } : {}),
    ...(patch.timezone !== undefined ? { timezone: cleanNullableString(patch.timezone) } : {}),
    ...(patch.phone !== undefined ? { phone: cleanNullableString(patch.phone) } : {}),
    ...(patch.email !== undefined ? { email: cleanNullableString(patch.email) } : {}),
    ...(metadata !== undefined ? { metadata } : {}),
  });

  return mapApiLocationToErpBranch(updated);
}

export async function archiveBranchLocation(
  session: AuthSession | null,
  branchId: string,
  reason?: string,
): Promise<ErpBranchRecord> {
  const { sdk } = requireClientForOrganization(session);
  const archived = await sdk.locations.archiveLocation(branchId, {
    reason: reason?.trim() || 'Archived via Branches & Locations',
  });
  return mapApiLocationToErpBranch(archived);
}

export async function restoreBranchLocation(
  session: AuthSession | null,
  branchId: string,
  status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE',
  reason?: string,
): Promise<ErpBranchRecord> {
  const { sdk } = requireClientForOrganization(session);
  const restored = await sdk.locations.restoreLocation(branchId, {
    status,
    reason: reason?.trim() || 'Restored via Branches & Locations',
  });
  return mapApiLocationToErpBranch(restored);
}

export async function upsertBranchZone(
  session: AuthSession | null,
  currentBranch: ErpBranchRecord,
  input: UpsertBranchZonePayload,
): Promise<ErpBranchRecord> {
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code || !name) {
    throw new Error('Zone code and zone name are required.');
  }

  const racks = Math.max(1, Math.round(input.racks || 1));
  const utilizationPct = Math.max(0, Math.min(100, Math.round(input.utilizationPct || 0)));
  const zoneRecord: BranchZone = {
    id: input.id || `ZN-${Date.now().toString(36).toUpperCase()}`,
    code,
    name,
    temperature: input.temperature.trim() || '20°C',
    racks,
    binRange: input.binRange?.trim() || `${code}-01 → ${code}-${racks}`,
    utilizationPct,
    status: input.status,
  };

  const existingIndex = currentBranch.zones.findIndex((z) => z.id === zoneRecord.id);
  const duplicateCode = currentBranch.zones.find(
    (z) => z.code.toUpperCase() === code && z.id !== zoneRecord.id,
  );
  if (duplicateCode) {
    throw new Error(`A storage zone with code "${code}" already exists in this branch.`);
  }

  const nextZones =
    existingIndex >= 0
      ? currentBranch.zones.map((z, idx) => (idx === existingIndex ? zoneRecord : z))
      : [...currentBranch.zones, zoneRecord];

  return updateBranchLocation(session, currentBranch, {
    erpPatch: {
      zones: nextZones,
      defaultReceivingZone: currentBranch.defaultReceivingZone || nextZones[0]?.code || '',
    },
  });
}

export async function deleteBranchZone(
  session: AuthSession | null,
  currentBranch: ErpBranchRecord,
  zoneId: string,
): Promise<ErpBranchRecord> {
  const nextZones = currentBranch.zones.filter((z) => z.id !== zoneId);
  const removed = currentBranch.zones.find((z) => z.id === zoneId);
  const nextDefaultZone =
    removed && currentBranch.defaultReceivingZone === removed.code
      ? (nextZones[0]?.code ?? '')
      : currentBranch.defaultReceivingZone;

  return updateBranchLocation(session, currentBranch, {
    erpPatch: {
      zones: nextZones,
      defaultReceivingZone: nextDefaultZone,
    },
  });
}

export async function assignStaffToBranch(
  session: AuthSession | null,
  branchId: string,
  staffMember: BranchStaffMemberRow,
  options?: { scope?: 'Primary' | 'Secondary'; zones?: string },
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  const scope = options?.scope ?? 'Secondary';
  const zones = options?.zones?.trim() || 'All Active Zones';

  const currentAssignments = staffMember.branchAssignments.filter((a) => a.branchId !== branchId);
  let nextLocationId = staffMember.locationId;
  let nextAssignments: StaffBranchAssignment[];

  if (scope === 'Primary') {
    nextLocationId = branchId;
    nextAssignments = [
      { branchId, zones, scope: 'Primary' },
      ...currentAssignments.map((a) => ({ ...a, scope: 'Secondary' as const })),
    ];
  } else {
    nextAssignments = [
      ...currentAssignments.map((a) => ({
        ...a,
        scope:
          staffMember.locationId === a.branchId ? ('Primary' as const) : ('Secondary' as const),
      })),
      { branchId, zones, scope: 'Secondary' },
    ];
  }

  const metadata = mergeBranchAssignmentsIntoMetadata(staffMember.rawMetadata, nextAssignments);

  await sdk.staff.updateStaff(staffMember.id, {
    ...(scope === 'Primary' ? { locationId: nextLocationId } : {}),
    metadata,
  });
}

export async function unassignStaffFromBranch(
  session: AuthSession | null,
  branchId: string,
  staffMember: BranchStaffMemberRow,
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  const remaining = staffMember.branchAssignments.filter((a) => a.branchId !== branchId);
  const isPrimaryHere = staffMember.locationId === branchId;
  const fallbackPrimary = isPrimaryHere ? (remaining[0]?.branchId ?? null) : staffMember.locationId;

  const normalized = remaining.map((a) => ({
    ...a,
    scope: fallbackPrimary === a.branchId ? ('Primary' as const) : ('Secondary' as const),
  }));

  const metadata = mergeBranchAssignmentsIntoMetadata(staffMember.rawMetadata, normalized);

  await sdk.staff.updateStaff(staffMember.id, {
    ...(isPrimaryHere ? { locationId: fallbackPrimary } : {}),
    metadata,
  });
}
