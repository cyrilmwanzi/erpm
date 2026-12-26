import type {
  OrganizationsGetAuditLogsResponse,
  OrganizationsListMembersResponse,
  OrganizationsUpdateSettingsInput,
  ScaceSdk,
} from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { getApiErrorMessage, mapCatalogItem, mapLocationToBranch } from '@/lib/catalog-api';
import {
  normalizeClientDocumentSettings,
  type OrganizationDocumentSettings,
} from '@/lib/document-templates';
import { getStockHealth } from '@/lib/erp-logic';
import type { ApiMovementItem } from '@/lib/inventory-api';
import { type ErpOrderView, mapApiOrderToView } from '@/lib/orders-api';
import {
  type ErpCalendarEventView,
  type ErpTaskView,
  fetchCalendarWorkspaceData,
  mapApiWorkItemToTaskView,
} from '@/lib/workforce-ops-api';
import type { Branch, CatalogItem } from '@/types/erp';

export { getApiErrorMessage };

export interface ErpOperationalPrefs {
  taxRatePct: number;
  defaultTaxClass: string;
  defaultPaymentTerms: string;
  valuationMethod: 'FIFO' | 'LIFO' | 'Weighted Average';
  negativeStockPolicy: 'Block' | 'Warn' | 'Allow';
  lowStockThreshold: number;
  autoApproveTransfersUnder: number;
  digestNotifications: boolean;
  strictDockVerification: boolean;
  stockMovementsFrozen: boolean;
  lastValuationSnapshotAt?: string;
  prefixes: {
    order: string;
    transfer: string;
    grn: string;
    po: string;
  };
  integrations: {
    posWebhook: boolean;
    carrierTrackingApi: boolean;
    erpRestApi: boolean;
  };
}

export const DEFAULT_ERP_PREFS: ErpOperationalPrefs = {
  taxRatePct: 8.25,
  defaultTaxClass: 'Standard Apparel & Goods (8.25%)',
  defaultPaymentTerms: 'Net 30',
  valuationMethod: 'FIFO',
  negativeStockPolicy: 'Warn',
  lowStockThreshold: 25,
  autoApproveTransfersUnder: 50,
  digestNotifications: true,
  strictDockVerification: true,
  stockMovementsFrozen: false,
  prefixes: {
    order: 'ORD-',
    transfer: 'TRF-',
    grn: 'GRN-',
    po: 'PO-',
  },
  integrations: {
    posWebhook: true,
    carrierTrackingApi: true,
    erpRestApi: true,
  },
};

function getOrgPrefsStorageKey(orgId: string) {
  return `scace-erp-org-prefs-${orgId}`;
}

export function readOrgOperationalPrefs(orgId?: string): ErpOperationalPrefs {
  if (typeof window === 'undefined' || !orgId) return DEFAULT_ERP_PREFS;
  try {
    const raw = window.localStorage.getItem(getOrgPrefsStorageKey(orgId));
    if (!raw) return DEFAULT_ERP_PREFS;
    const parsed = JSON.parse(raw) as Partial<ErpOperationalPrefs>;
    return {
      ...DEFAULT_ERP_PREFS,
      ...parsed,
      prefixes: { ...DEFAULT_ERP_PREFS.prefixes, ...parsed.prefixes },
      integrations: { ...DEFAULT_ERP_PREFS.integrations, ...parsed.integrations },
    };
  } catch {
    return DEFAULT_ERP_PREFS;
  }
}

export function saveOrgOperationalPrefs(
  orgId: string,
  patch: Partial<ErpOperationalPrefs>,
): ErpOperationalPrefs {
  const current = readOrgOperationalPrefs(orgId);
  const next: ErpOperationalPrefs = {
    ...current,
    ...patch,
    prefixes: { ...current.prefixes, ...patch.prefixes },
    integrations: { ...current.integrations, ...patch.integrations },
  };
  if (typeof window !== 'undefined' && orgId) {
    window.localStorage.setItem(getOrgPrefsStorageKey(orgId), JSON.stringify(next));
  }
  return next;
}

function requireClientForOrganization(
  session: AuthSession | null,
  explicitOrganizationId?: string,
): {
  sdk: ScaceSdk;
  organizationId: string;
} {
  if (!isSessionAuthenticated(session) || !session) {
    throw new Error('Authentication required. Please sign in to Scace ERP.');
  }
  const organizationId = explicitOrganizationId || session.organization?.id || '';
  if (!organizationId) {
    throw new Error('No active Scace organization selected.');
  }
  const effectiveSession =
    explicitOrganizationId && explicitOrganizationId !== session.organization?.id
      ? {
          ...session,
          organization: {
            id: explicitOrganizationId,
            name: session.organization?.name ?? '',
            slug: session.organization?.slug ?? '',
          },
        }
      : session;
  return {
    sdk: createAuthenticatedScaceClient(effectiveSession),
    organizationId,
  };
}

export interface OrganizationSettingsData {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  companyLegalName: string;
  defaultCurrency: string;
  timezone: string;
  fiscalYearStartMonth: number;
  features: Record<string, boolean>;
  documentSettings: OrganizationDocumentSettings;
  prefs: ErpOperationalPrefs;
}

export async function fetchOrganizationSettingsData(
  session: AuthSession | null,
  organizationId?: string,
): Promise<OrganizationSettingsData> {
  const { sdk, organizationId: orgId } = requireClientForOrganization(session, organizationId);
  const res = await sdk.organizations.getCurrentOrganization();
  const rawSettings =
    res.settings && typeof res.settings === 'object'
      ? (res.settings as Record<string, unknown>)
      : {};

  const rawFeatures =
    rawSettings.features &&
    typeof rawSettings.features === 'object' &&
    !Array.isArray(rawSettings.features)
      ? (rawSettings.features as Record<string, unknown>)
      : {};
  const features: Record<string, boolean> = {};
  for (const [key, val] of Object.entries(rawFeatures)) {
    features[key] = Boolean(val);
  }

  const localPrefs = readOrgOperationalPrefs(orgId);
  const prefs: ErpOperationalPrefs = {
    ...localPrefs,
    digestNotifications:
      typeof features.digestNotifications === 'boolean'
        ? features.digestNotifications
        : localPrefs.digestNotifications,
    strictDockVerification:
      typeof features.strictDockVerification === 'boolean'
        ? features.strictDockVerification
        : localPrefs.strictDockVerification,
    stockMovementsFrozen:
      typeof features.stockMovementsFrozen === 'boolean'
        ? features.stockMovementsFrozen
        : localPrefs.stockMovementsFrozen,
    integrations: {
      posWebhook:
        typeof features.posWebhook === 'boolean'
          ? features.posWebhook
          : localPrefs.integrations.posWebhook,
      carrierTrackingApi:
        typeof features.carrierTrackingApi === 'boolean'
          ? features.carrierTrackingApi
          : localPrefs.integrations.carrierTrackingApi,
      erpRestApi:
        typeof features.erpRestApi === 'boolean'
          ? features.erpRestApi
          : localPrefs.integrations.erpRestApi,
    },
  };

  return {
    organizationId: res.organization.id,
    organizationName: res.organization.name,
    organizationSlug: res.organization.slug,
    companyLegalName:
      typeof rawSettings.companyLegalName === 'string' && rawSettings.companyLegalName.trim()
        ? rawSettings.companyLegalName
        : res.organization.name,
    defaultCurrency:
      typeof rawSettings.defaultCurrency === 'string' && rawSettings.defaultCurrency
        ? rawSettings.defaultCurrency
        : 'USD',
    timezone:
      typeof rawSettings.timezone === 'string' && rawSettings.timezone
        ? rawSettings.timezone
        : 'UTC',
    fiscalYearStartMonth:
      typeof rawSettings.fiscalYearStartMonth === 'number' ? rawSettings.fiscalYearStartMonth : 1,
    features,
    documentSettings: normalizeClientDocumentSettings(rawSettings.documentSettings),
    prefs,
  };
}

export async function saveOrganizationSettingsData(
  session: AuthSession | null,
  input: {
    apiSettings: OrganizationsUpdateSettingsInput & {
      documentSettings?: OrganizationDocumentSettings;
    };
    prefs: Partial<ErpOperationalPrefs>;
  },
  organizationId?: string,
): Promise<OrganizationSettingsData> {
  const { sdk, organizationId: orgId } = requireClientForOrganization(session, organizationId);
  const nextPrefs = saveOrgOperationalPrefs(orgId, input.prefs);
  const mergedFeatures: Record<string, boolean> = {
    ...(input.apiSettings.features ?? {}),
    digestNotifications: nextPrefs.digestNotifications,
    strictDockVerification: nextPrefs.strictDockVerification,
    stockMovementsFrozen: nextPrefs.stockMovementsFrozen,
    posWebhook: nextPrefs.integrations.posWebhook,
    carrierTrackingApi: nextPrefs.integrations.carrierTrackingApi,
    erpRestApi: nextPrefs.integrations.erpRestApi,
  };

  await sdk.http.request({
    method: 'PATCH',
    path: '/api/v1/organizations/settings',
    body: {
      ...input.apiSettings,
      features: mergedFeatures,
    },
    responseKind: 'json',
  });

  return fetchOrganizationSettingsData(session, orgId);
}

export interface ApiAuditEntryView {
  id: string;
  timestamp: string;
  createdAt: string;
  actor: string;
  actorRole: string;
  action: string;
  resourceType: string;
  module: string;
  entityId: string;
  branchId: string;
  sourceIp: string;
  severity: 'operations' | 'security';
  summary: string;
}

const SECURITY_RESOURCE_HINTS = new Set([
  'organization',
  'organizationsettings',
  'member',
  'invitation',
  'apitoken',
  'ssoconfig',
  'oauthclient',
  'staff',
  'workflow',
]);

function mapAuditRow(
  row: OrganizationsGetAuditLogsResponse['items'][number],
  membersByUserId: Map<string, OrganizationsListMembersResponse['items'][number]>,
): ApiAuditEntryView {
  const member = row.actorUserId ? membersByUserId.get(row.actorUserId) : undefined;
  const meta =
    row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};
  const actionUpper = row.action.toUpperCase();
  const resLower = row.resourceType.toLowerCase();
  const isSecurity =
    SECURITY_RESOURCE_HINTS.has(resLower) ||
    actionUpper.includes('ROLE') ||
    actionUpper.includes('PERM') ||
    actionUpper.includes('AUTH') ||
    actionUpper.includes('INVITE') ||
    actionUpper.includes('SETTINGS') ||
    actionUpper.includes('FREEZE');

  const d = new Date(row.createdAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const timestamp = Number.isNaN(d.getTime())
    ? row.createdAt
    : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

  const summary =
    typeof meta.summary === 'string' && meta.summary.trim()
      ? meta.summary
      : typeof meta.reason === 'string' && meta.reason.trim()
        ? `${row.action} (${row.resourceType}): ${meta.reason}`
        : `${row.action} on ${row.resourceType}${row.resourceId ? ` · ${row.resourceId}` : ''}`;

  return {
    id: row.id,
    timestamp,
    createdAt: row.createdAt,
    actor:
      member?.user.name ||
      member?.user.email ||
      (row.actorUserId ? `User ${row.actorUserId.slice(0, 8)}` : 'System'),
    actorRole: member?.role ?? 'system',
    action: row.action,
    resourceType: row.resourceType,
    module: row.resourceType,
    entityId: row.resourceId ?? '—',
    branchId: typeof meta.locationId === 'string' ? meta.locationId : 'ORG',
    sourceIp: row.ipAddress ?? '—',
    severity: isSecurity ? 'security' : 'operations',
    summary,
  };
}

export async function fetchAuditLogsData(
  session: AuthSession | null,
  query?: { limit?: number; cursor?: string },
  organizationId?: string,
): Promise<{ items: ApiAuditEntryView[]; nextCursor: string | null }> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const [logsRes, membersRes] = await Promise.all([
    sdk.organizations.getAuditLogs({ limit: query?.limit ?? 100, cursor: query?.cursor }),
    sdk.organizations
      .listMembers()
      .catch(() => ({ items: [] as OrganizationsListMembersResponse['items'] })),
  ]);

  const membersByUserId = new Map((membersRes.items ?? []).map((m) => [m.user.id, m]));

  return {
    items: (logsRes.items ?? []).map((row) => mapAuditRow(row, membersByUserId)),
    nextCursor: logsRes.nextCursor ?? null,
  };
}

export interface StockValuationData {
  items: CatalogItem[];
  branches: Branch[];
  currency: string;
  prefs: ErpOperationalPrefs;
  branchSummary: Array<{ branch: Branch; value: number; sharePct: number }>;
  totalCostValue: number;
  totalRetailValue: number;
  totalUnits: number;
  weightedMarginPct: number;
  healthyCount: number;
  lowStockCount: number;
  stockoutCount: number;
}

export function computeValuationForBranch(
  items: CatalogItem[],
  branches: Branch[],
  activeBranchId: string,
) {
  const physicalItems = items.filter((item) => item.type !== 'service');
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let totalUnits = 0;
  let healthyCount = 0;
  let lowStockCount = 0;
  let stockoutCount = 0;

  for (const item of physicalItems) {
    const qty =
      activeBranchId === 'ALL'
        ? Object.values(item.stockByBranch).reduce((sum, q) => sum + q, 0)
        : (item.stockByBranch[activeBranchId] ?? 0);
    totalUnits += qty;
    totalCostValue += qty * item.costBasis;
    totalRetailValue += qty * item.unitPrice;
    const threshold = activeBranchId === 'ALL' ? item.reorderPoint * 2 : item.reorderPoint;
    const health = getStockHealth(qty, threshold);
    if (health === 'In Stock') healthyCount += 1;
    else if (health === 'Low Stock') lowStockCount += 1;
    else stockoutCount += 1;
  }

  const weightedMarginPct =
    totalRetailValue > 0
      ? Number((((totalRetailValue - totalCostValue) / totalRetailValue) * 100).toFixed(1))
      : 0;

  const branchBreakdown = branches.map((branch) => {
    const branchValue = physicalItems.reduce(
      (sum, item) => sum + (item.stockByBranch[branch.id] ?? 0) * item.costBasis,
      0,
    );
    return {
      branch,
      value: branchValue,
      sharePct: totalCostValue > 0 ? Number(((branchValue / totalCostValue) * 100).toFixed(1)) : 0,
    };
  });

  return {
    totalCostValue,
    totalRetailValue,
    totalUnits,
    weightedMarginPct,
    healthyCount,
    lowStockCount,
    stockoutCount,
    branchBreakdown,
  };
}

export async function fetchStockValuationData(
  session: AuthSession | null,
  activeBranchId: string,
  organizationId?: string,
): Promise<StockValuationData> {
  const { sdk, organizationId: orgId } = requireClientForOrganization(session, organizationId);
  const [itemsRes, balancesRes, locationsRes, orgSettings] = await Promise.all([
    sdk.items.listItems({ limit: 100 }),
    sdk.inventory.listBalances({ limit: 100 }),
    sdk.locations.listLocations({ limit: 100 }),
    fetchOrganizationSettingsData(session, orgId).catch(() => null),
  ]);

  const stockByItem: Record<string, Record<string, number>> = {};
  for (const bal of balancesRes.items ?? []) {
    if (!stockByItem[bal.itemId]) stockByItem[bal.itemId] = {};
    stockByItem[bal.itemId][bal.locationId] = bal.onHandQty;
  }

  const items = (itemsRes.items ?? []).map((item) => mapCatalogItem(item, stockByItem));
  const branches = (locationsRes.items ?? []).map((loc) => mapLocationToBranch(loc));
  const computed = computeValuationForBranch(items, branches, activeBranchId);

  return {
    items,
    branches,
    currency: orgSettings?.defaultCurrency ?? 'USD',
    prefs: orgSettings?.prefs ?? readOrgOperationalPrefs(orgId),
    branchSummary: computed.branchBreakdown,
    totalCostValue: computed.totalCostValue,
    totalRetailValue: computed.totalRetailValue,
    totalUnits: computed.totalUnits,
    weightedMarginPct: computed.weightedMarginPct,
    healthyCount: computed.healthyCount,
    lowStockCount: computed.lowStockCount,
    stockoutCount: computed.stockoutCount,
  };
}

export interface DashboardOverviewData {
  items: CatalogItem[];
  branches: Branch[];
  orders: ErpOrderView[];
  transfersCount: number;
  inTransitTransfersCount: number;
  pendingReceptionsCount: number;
  tasks: ErpTaskView[];
  events: ErpCalendarEventView[];
  auditLogs: ApiAuditEntryView[];
  movements: ApiMovementItem[];
  currency: string;
}

export async function fetchDashboardOverviewData(
  session: AuthSession | null,
  activeBranchId: string,
  organizationId?: string,
): Promise<DashboardOverviewData> {
  const { sdk, organizationId: orgId } = requireClientForOrganization(session, organizationId);
  const locationFilter = activeBranchId !== 'ALL' ? activeBranchId : undefined;
  const today = new Date();
  const fromIso = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7)
    .toISOString()
    .slice(0, 10);
  const toIso = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 14)
    .toISOString()
    .slice(0, 10);

  const [
    itemsRes,
    balancesRes,
    locationsRes,
    ordersRes,
    transfersRes,
    posRes,
    workItemsRes,
    movementsRes,
    calendarData,
    auditRes,
    orgRes,
  ] = await Promise.all([
    sdk.items.listItems({ limit: 100 }),
    sdk.inventory.listBalances({ limit: 100 }),
    sdk.locations.listLocations({ limit: 100 }),
    sdk.orders.listOrders({ limit: 100, locationId: locationFilter }),
    sdk.inventory.listTransfers({ limit: 100 }),
    sdk.purchaseOrders.listPurchaseOrders({ limit: 100, locationId: locationFilter }),
    sdk.workItems.listWorkItems({ limit: 100, locationId: locationFilter }),
    sdk.inventory.listMovements({ limit: 100, locationId: locationFilter }),
    fetchCalendarWorkspaceData(
      session,
      { from: fromIso, to: toIso, locationId: locationFilter },
      orgId,
    ).catch(() => ({ events: [] as ErpCalendarEventView[], branches: [], staff: [] })),
    fetchAuditLogsData(session, { limit: 10 }, orgId).catch(() => ({
      items: [] as ApiAuditEntryView[],
      nextCursor: null,
    })),
    sdk.organizations.getCurrentOrganization().catch(() => null),
  ]);

  const currency =
    orgRes &&
    typeof orgRes.settings === 'object' &&
    orgRes.settings &&
    'defaultCurrency' in orgRes.settings &&
    typeof orgRes.settings.defaultCurrency === 'string'
      ? orgRes.settings.defaultCurrency
      : 'USD';

  const stockByItem: Record<string, Record<string, number>> = {};
  for (const bal of balancesRes.items ?? []) {
    if (!stockByItem[bal.itemId]) stockByItem[bal.itemId] = {};
    stockByItem[bal.itemId][bal.locationId] = bal.onHandQty;
  }

  const items = (itemsRes.items ?? []).map((item) => mapCatalogItem(item, stockByItem));
  const branches = (locationsRes.items ?? []).map((loc) => mapLocationToBranch(loc));
  const orders = (ordersRes.items ?? []).map((order) => mapApiOrderToView(order, currency));
  const transfers = (transfersRes.items ?? []).filter(
    (t) =>
      !locationFilter || t.fromLocationId === locationFilter || t.toLocationId === locationFilter,
  );
  const posList = posRes.items ?? [];
  const tasks = (workItemsRes.items ?? [])
    .filter((w) => w.status !== 'CANCELLED')
    .map(mapApiWorkItemToTaskView);

  return {
    items,
    branches,
    orders,
    transfersCount: transfers.length,
    inTransitTransfersCount: transfers.filter(
      (t) => t.status === 'IN_TRANSIT' || t.status === 'PARTIALLY_RECEIVED',
    ).length,
    pendingReceptionsCount: posList.filter(
      (p) => p.status !== 'RECEIVED' && p.status !== 'CANCELLED',
    ).length,
    tasks,
    events: calendarData.events,
    auditLogs: auditRes.items,
    movements: movementsRes.items ?? [],
    currency,
  };
}

export interface AppShellLiveMetrics {
  branches: Branch[];
  openOrdersCount: number;
  activeTransfersCount: number;
  pendingReceptionsCount: number;
  openTasksCount: number;
  alerts: Array<{
    id: string;
    title: string;
    meta: string;
    to: string;
    severity: string;
  }>;
}

export async function fetchAppShellLiveMetrics(
  session: AuthSession | null,
  activeBranchId: string,
  organizationId?: string,
): Promise<AppShellLiveMetrics> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const locationFilter = activeBranchId !== 'ALL' ? activeBranchId : undefined;

  const [locationsRes, ordersRes, transfersRes, posRes, workItemsRes, balancesRes, itemsRes] =
    await Promise.all([
      sdk.locations.listLocations({ limit: 100 }),
      sdk.orders.listOrders({ limit: 50, locationId: locationFilter }).catch(() => ({ items: [] })),
      sdk.inventory.listTransfers({ limit: 50 }).catch(() => ({ items: [] })),
      sdk.purchaseOrders
        .listPurchaseOrders({ limit: 50, locationId: locationFilter })
        .catch(() => ({
          items: [],
        })),
      sdk.workItems.listWorkItems({ limit: 50, locationId: locationFilter }).catch(() => ({
        items: [],
      })),
      sdk.inventory
        .listBalances({ limit: 100, locationId: locationFilter })
        .catch(() => ({ items: [] })),
      sdk.items.listItems({ limit: 100 }).catch(() => ({ items: [] })),
    ]);

  const branches = (locationsRes.items ?? []).map((loc) => mapLocationToBranch(loc));
  const stockByItem: Record<string, Record<string, number>> = {};
  for (const bal of balancesRes.items ?? []) {
    if (!stockByItem[bal.itemId]) stockByItem[bal.itemId] = {};
    stockByItem[bal.itemId][bal.locationId] = bal.onHandQty;
  }

  const items = (itemsRes.items ?? []).map((i) => mapCatalogItem(i, stockByItem));
  const lowItemAlerts = items
    .filter((item) => item.type !== 'service')
    .map((item) => {
      const qty =
        activeBranchId === 'ALL'
          ? Object.values(item.stockByBranch).reduce((s, q) => s + q, 0)
          : (item.stockByBranch[activeBranchId] ?? 0);
      const threshold = activeBranchId === 'ALL' ? item.reorderPoint * 2 : item.reorderPoint;
      return { item, qty, health: getStockHealth(qty, threshold) };
    })
    .filter((entry) => entry.health !== 'In Stock')
    .map((entry) => ({
      id: entry.item.id,
      title: `${entry.item.sku} · ${entry.item.name}`,
      meta: `${entry.qty} units left`,
      to: `/items/${entry.item.id}`,
      severity: entry.qty === 0 ? 'Stockout' : 'Low Stock',
    }));

  const taskAlerts = (workItemsRes.items ?? [])
    .map(mapApiWorkItemToTaskView)
    .filter((t) => t.status === 'Overdue')
    .map((t) => ({
      id: t.id,
      title: `${t.itemNumber} · ${t.title}`,
      meta: `Due ${t.dueDate}`,
      to: '/tasks',
      severity: 'Overdue',
    }));

  const openOrdersCount = (ordersRes.items ?? []).filter(
    (o) => o.status !== 'COMPLETED' && o.status !== 'CANCELLED',
  ).length;
  const activeTransfersCount = (transfersRes.items ?? []).filter(
    (t) =>
      t.status !== 'RECEIVED' &&
      t.status !== 'CANCELLED' &&
      (!locationFilter || t.fromLocationId === locationFilter || t.toLocationId === locationFilter),
  ).length;
  const pendingReceptionsCount = (posRes.items ?? []).filter(
    (p) => p.status !== 'RECEIVED' && p.status !== 'CANCELLED',
  ).length;
  const openTasksCount = (workItemsRes.items ?? []).filter(
    (w) => w.status !== 'DONE' && w.status !== 'CANCELLED',
  ).length;

  return {
    branches,
    openOrdersCount,
    activeTransfersCount,
    pendingReceptionsCount,
    openTasksCount,
    alerts: [...taskAlerts, ...lowItemAlerts].slice(0, 6),
  };
}

export interface CommandSearchResults {
  items: Array<{ id: string; sku: string; name: string; category: string; isService: boolean }>;
  orders: Array<{ id: string; orderNumber: string; customerName: string; status: string }>;
  transfers: Array<{ id: string; transferNumber: string; from: string; to: string }>;
  purchaseOrders: Array<{ id: string; poNumber: string; supplierName: string; branchName: string }>;
  branches: Array<{ id: string; code: string; name: string; city: string }>;
  staff: Array<{ id: string; name: string; role: string }>;
  tasks: Array<{ id: string; itemNumber: string; title: string }>;
}

export async function searchWorkspaceRecords(
  session: AuthSession | null,
  query: string,
  organizationId?: string,
): Promise<CommandSearchResults> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const q = query.trim() || undefined;

  const [itemsRes, ordersRes, transfersRes, posRes, locationsRes, staffRes, workItemsRes] =
    await Promise.all([
      sdk.items.listItems({ limit: 8, search: q }).catch(() => ({ items: [] })),
      sdk.orders.listOrders({ limit: 8, search: q }).catch(() => ({ items: [] })),
      sdk.inventory.listTransfers({ limit: 20 }).catch(() => ({ items: [] })),
      sdk.purchaseOrders.listPurchaseOrders({ limit: 8, search: q }).catch(() => ({ items: [] })),
      sdk.locations.listLocations({ limit: 100 }).catch(() => ({ items: [] })),
      sdk.staff.listStaff({ limit: 8, search: q }).catch(() => ({ items: [] })),
      sdk.workItems.listWorkItems({ limit: 8, search: q }).catch(() => ({ items: [] })),
    ]);

  const lowerQ = q?.toLowerCase();
  const filteredTransfers = (transfersRes.items ?? [])
    .filter((t) => {
      if (!lowerQ) return true;
      return (
        t.transferNumber.toLowerCase().includes(lowerQ) ||
        (t.fromLocation?.code ?? '').toLowerCase().includes(lowerQ) ||
        (t.toLocation?.code ?? '').toLowerCase().includes(lowerQ)
      );
    })
    .slice(0, 8);

  return {
    items: (itemsRes.items ?? []).map((i) => ({
      id: i.id,
      sku: i.sku,
      name: i.name,
      category: i.type,
      isService: i.type === 'SERVICE',
    })),
    orders: (ordersRes.items ?? []).map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customer?.companyName || o.customer?.name || 'Direct Order',
      status: o.status,
    })),
    transfers: filteredTransfers.map((t) => ({
      id: t.id,
      transferNumber: t.transferNumber,
      from: t.fromLocation?.code || t.fromLocationId,
      to: t.toLocation?.code || t.toLocationId,
    })),
    purchaseOrders: (posRes.items ?? []).map((p) => ({
      id: p.id,
      poNumber: p.poNumber,
      supplierName: p.supplier?.name || p.supplierId,
      branchName: p.location?.code || p.locationId,
    })),
    branches: (locationsRes.items ?? []).map((l) => ({
      id: l.id,
      code: l.code,
      name: l.name,
      city: l.city ?? '',
    })),
    staff: (staffRes.items ?? []).map((s) => ({
      id: s.id,
      name: s.displayName,
      role: s.jobTitle ?? 'Staff Member',
    })),
    tasks: (workItemsRes.items ?? []).map((w) => ({
      id: w.id,
      itemNumber: w.itemNumber,
      title: w.title,
    })),
  };
}
