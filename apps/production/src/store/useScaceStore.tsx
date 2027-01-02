import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { isScaceApiError, type ScaceSdk } from "@scace/sdk";
import {
  applyWebOAuthSessionToClient,
  clearWebOAuthSession,
  clearWebSessionToken,
  completeWebOAuthCallback,
  createScaceApiClient,
  extractApiErrorMessage,
  getStoredAuthPortalUrl,
  getStoredWebOAuthSession,
  hasPendingWebOAuthCallback,
  hasWebSessionToken,
  setWebSessionToken,
  startWebOAuthSignIn,
  updateWebOAuthSessionContext,
} from "@/src/lib/scaceApi";
import {
  extractShortagesFromApiError,
  type BackendMaterialShortageItem,
} from "@/src/components/shared/MaterialShortageBlockerDialog";
import {
  extractTaskBlockersFromApiError,
  type BatchTaskAssignmentDraft,
  type BatchTaskBlockingItem,
} from "@/src/lib/productionTasksApi";
import {
  checkInDesktopOperator,
  checkOutDesktopOperator,
  clearDesktopSession,
  type DesktopDeviceContext,
  getDefaultWebApiBaseUrl,
  getDesktopDeviceStatus,
  getRuntimeProductionConfig,
  initializeDesktopDevice,
  isTauriDesktop,
  normalizeApiBaseUrl,
  setDesktopApiBaseUrl,
  unpairDesktopDevice,
} from "@/src/lib/tauriBridge";
import {
  getDefaultRouteForFacility,
  getRouteFacility,
  hashToNav,
  isPublicRoute,
  navToHash,
} from "@/src/lib/routing";
import {
  inferRoleKeyFromServerPermissions,
  resolveUserPermissions,
  ROLE_DEFINITIONS,
} from "@/src/lib/permissions";
import {
  DEFAULT_BAKERY_SETTINGS,
  DEFAULT_CONNECTION,
  DEFAULT_FACTORY_SETTINGS,
  EMPTY_USER,
} from "@/src/lib/defaults";
import {
  extractList,
  mapApprovals,
  mapBatchesToBakery,
  mapBatchesToFactory,
  mapBomsToRecipes,
  mapBomsToSpecs,
  mapFulfillmentsToFactory,
  mapLotsToBakery,
  mapLotsToFactory,
  mapOperationsToTasks,
  mapOrdersToBakery,
  mapOrdersToFactory,
  mapQcToBakery,
  mapQcToFactory,
  mapRunsToBakeryRoutes,
  mapWorkCentersToOvens,
  mapWorkflows,
} from "@/src/lib/apiMappers";
import type {
  ApiLocation,
  ApiOrganization,
  ApprovalRequest,
  BakeryBatch,
  BakeryFinalCheck,
  BakeryIngredientLot,
  BakeryOrder,
  BakeryOrderLineItem,
  BakeryOvenSlot,
  BakeryProductTemplate,
  BakeryQaCheck,
  BakeryRecipe,
  BakeryRoute,
  BakerySettingsState,
  CatalogItemSummary,
  ConnectionConfig,
  EngineeringSpec,
  FacilityMode,
  FactoryBatch,
  FactoryOrder,
  FactoryOrderLineItem,
  FactorySettingsState,
  FulfillmentOrder,
  InventoryLot,
  NavState,
  OperatorTask,
  QaInspection,
  RoleKey,
  RouteId,
  ScrapReworkEntry,
  SessionUser,
  UnitConversionSummary,
  UnitOfMeasureSummary,
  WorkflowRule,
} from "@/src/types/scace";
import { formatBakeryBatchCode } from "@/src/lib/bakeryBatchUtils";

const PREFS_STORAGE_KEY = "scace_production_prefs_v1";

interface StoredPreferences {
  baseUrl?: string;
  facilityMode?: FacilityMode;
  orgId?: string;
  orgSlug?: string;
  branchId?: string;
  branchName?: string;
  tlsPinning?: boolean;
  factorySettings?: FactorySettingsState;
  bakerySettings?: BakerySettingsState;
}

function loadPreferences(): StoredPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoredPreferences;
  } catch {
    return {};
  }
}

function savePreferences(prefs: StoredPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export interface PasswordOtpChallenge {
  challengeId: string;
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  rememberMe: boolean;
}

export interface HealthProbeResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  version?: string;
  error?: string;
}

export interface ExpiryPolicyState {
  warningDays: number;
  criticalDays: number;
  enforcementMode: "BLOCK_EXPIRED" | "WARN_ONLY";
  autoQuarantineExpired: boolean;
  lastScannedAt?: string | null;
}

export interface ExpiryAlertSummary {
  id: string;
  stockLotId: string;
  severity: "WARNING" | "CRITICAL" | "EXPIRED";
  status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED" | "DISMISSED";
  origin?: string;
  expiresAt: string;
  daysUntilExpiry: number;
  quantityAtRisk: number;
  item: { id: string; sku: string; name: string; type?: string; unitOfMeasure: string };
  location: { id: string; code: string; name: string };
  stockLot?: { id: string; lotNumber: string; onHandQty: number; quarantinedQty: number } | null;
}

export interface ExpiryLotSnapshot {
  id: string;
  lotNumber: string;
  bucket: "EXPIRED" | "CRITICAL" | "WARNING" | "HEALTHY" | "NO_EXPIRY";
  daysUntilExpiry: number | null;
  expiresAt: string | null;
  origin?: string;
}

export interface StaffNotificationItem {
  id: string;
  category: string;
  severity: "INFO" | "SUCCESS" | "WARNING" | "CRITICAL";
  title: string;
  body: string;
  targetType: string | null;
  referenceId: string | null;
  readAt: string | null;
  createdAt: string;
}

interface ScaceContextValue {
  // Core connection & auth
  connection: ConnectionConfig;
  user: SessionUser;
  organizations: ApiOrganization[];
  locations: ApiLocation[];
  isAuthenticated: boolean;
  isDeviceProvisioned: boolean;
  deviceContext: DesktopDeviceContext | null;
  authChecked: boolean;
  isLoadingData: boolean;
  syncError: string | null;
  sectionErrors: Record<string, string>;
  lastSyncedAt: string | null;
  pendingDeepLink: NavState | null;

  // Navigation & shell
  nav: NavState;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  navigate: (route: RouteId, entityId?: string) => void;
  switchFacility: (mode: FacilityMode, goHome?: boolean) => void;
  selectOrganization: (orgId: string) => Promise<void>;
  refreshOrganizations: () => Promise<void>;
  setBranch: (branchId: string) => void;
  setUserRole: (roleKey: RoleKey) => void;
  updateConnection: (patch: Partial<ConnectionConfig>) => void;
  configureApiBaseUrl: (rawUrl: string) => Promise<string>;
  testHealth: (candidateUrl?: string) => Promise<HealthProbeResult>;
  provisionDevice: (setupCredential: string, name?: string) => Promise<DesktopDeviceContext>;
  checkInWithPin: (payload: { pin: string; employeeCode?: string }) => Promise<void>;
  unpairDevice: () => Promise<void>;
  startPasswordOtp: (email: string, password: string, rememberMe?: boolean) => Promise<PasswordOtpChallenge>;
  resendPasswordOtp: (challengeId: string, email: string) => Promise<PasswordOtpChallenge>;
  verifyPasswordOtp: (challengeId: string, email: string, otp: string, rememberMe?: boolean) => Promise<void>;
  authPortalUrl: string;
  oauthBusy: boolean;
  oauthError: string | null;
  startWebOAuth: (params?: { authPortalUrl?: string; organizationId?: string }) => Promise<void>;
  signInUser: (patch: Partial<SessionUser>) => void;
  signOut: () => Promise<void>;
  refreshAll: () => Promise<void>;
  resetDemoData: () => void;
  api: ScaceSdk;
  shortageBlock: { targetLabel: string; shortages: BackendMaterialShortageItem[] } | null;
  clearShortageBlock: () => void;
  taskBlock: {
    batchId: string;
    targetLabel: string;
    blockingTasks: BatchTaskBlockingItem[];
    retryFn?: () => void;
  } | null;
  clearTaskBlock: () => void;
  taskRefreshTick: number;
  bumpTaskRefreshTick: () => void;

  // Live domain data
  catalogItems: CatalogItemSummary[];
  units: UnitOfMeasureSummary[];
  unitConversions: UnitConversionSummary[];
  factoryOrders: FactoryOrder[];
  factoryBatches: FactoryBatch[];
  operatorTasks: OperatorTask[];
  qaInspections: QaInspection[];
  specs: EngineeringSpec[];
  lots: InventoryLot[];
  fulfillments: FulfillmentOrder[];
  approvals: ApprovalRequest[];
  workflows: WorkflowRule[];
  factorySettings: FactorySettingsState;
  bakeryOrders: BakeryOrder[];
  bakeryBatches: BakeryBatch[];
  bakeryRecipes: BakeryRecipe[];
  bakeryQa: BakeryQaCheck[];
  bakeryOvens: BakeryOvenSlot[];
  bakeryLots: BakeryIngredientLot[];
  bakeryRoutes: BakeryRoute[];
  bakerySettings: BakerySettingsState;
  fulfillmentPolicy: import("../types/scace").FulfillmentPolicySettings;
  saveFulfillmentPolicy: (patch: Partial<import("../types/scace").FulfillmentPolicySettings>) => Promise<void>;
  dispatchOrderToPickup: (orderId: string, notes?: string) => Promise<void>;

  // Live expiry & in-app alerts
  expiryPolicy: ExpiryPolicyState;
  expiryAlerts: ExpiryAlertSummary[];
  expiryLotBuckets: Record<string, ExpiryLotSnapshot>;
  inAppNotifications: StaffNotificationItem[];
  unreadNotificationsCount: number;
  runExpiryScan: () => Promise<void>;
  updateExpiryEnforcementMode: (mode: "BLOCK_EXPIRED" | "WARN_ONLY") => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  // Factory mutations
  updateFactoryOrderStatus: (id: string, status: FactoryOrder["status"]) => void;
  toggleFactoryOrderGate: (orderId: string, index: number) => void;
  addFactoryOrderLineItem: (
    orderId: string,
    item: Omit<FactoryOrderLineItem, "id" | "status" | "batchId">,
  ) => FactoryOrderLineItem | null;
  updateFactoryOrderLineItem: (
    orderId: string,
    lineItemId: string,
    patch: Partial<Pick<FactoryOrderLineItem, "name" | "subtitle" | "specId" | "qty" | "unit" | "targetStation">>,
  ) => void;
  removeFactoryOrderLineItem: (orderId: string, lineItemId: string) => void;
  createFactoryBatch: (payload: {
    orderId: string;
    lineItemId?: string;
    specId: string;
    product: string;
    station: string;
    operator: string;
    shift: "Shift A" | "Shift B";
    outputTarget: number;
    priority: "RUSH" | "HIGH" | "NORMAL";
    lotId?: string;
    deductQty?: number;
    deductBom?: boolean;
    overrideReason?: string;
    taskAssignments?: BatchTaskAssignmentDraft[];
  }) => FactoryBatch | null;
  assignBatchOperator: (batchId: string, operator: string, station?: string) => void;
  updateBatchStatus: (batchId: string, status: FactoryBatch["status"]) => void;
  updateFactoryBatchProgress: (batchId: string, outputDone: number, note?: string) => void;
  logFactoryScrapRework: (
    batchId: string,
    entry: Omit<ScrapReworkEntry, "id" | "timestamp" | "loggedBy">,
  ) => void;
  updateFactoryBatchCostParams: (
    batchId: string,
    patch: Partial<Pick<FactoryBatch, "laborMinutes" | "laborRatePerHour" | "overheadCost">>,
  ) => void;
  unloadFactoryBatchToQa: (batchId: string, expiresAt?: string) => void;
  toggleTaskInstruction: (taskId: string, instructionId: string) => void;
  updateTaskReading: (taskId: string, instructionId: string, reading: string) => void;
  updateTaskStatus: (taskId: string, status: OperatorTask["status"]) => void;
  toggleQaCheckpoint: (qaId: string, checkpointId: string) => void;
  setQaDisposition: (qaId: string, status: QaInspection["status"], notes: string, inspector?: string) => void;
  createSpec: (spec: EngineeringSpec, options?: { activate?: boolean }) => Promise<{ id: string } | null>;
  updateSpec: (spec: EngineeringSpec, options?: { includeLines?: boolean }) => Promise<boolean>;
  receiveFactoryLot: (lot: InventoryLot) => void;
  adjustFactoryLotQty: (lotId: string, delta: number) => void;
  updateFactoryLotStatus: (lotId: string, status: InventoryLot["status"]) => void;
  toggleFulfillmentCheck: (orderId: string, index: number) => void;
  updateFulfillmentStatus: (orderId: string, status: FulfillmentOrder["status"]) => void;
  decideApproval: (id: string, decision: "APPROVED" | "REJECTED") => void;
  toggleWorkflow: (id: string) => void;
  saveFactorySettings: (settings: FactorySettingsState) => void;
  formatFactoryBatchPreview: (s: FactorySettingsState) => string;

  // Cross-facility Reverse Lot Recall
  quarantineLotCascade: (facility: "factory" | "bakery", lotId: string, reason: string) => void;

  // Bakery mutations
  updateBakeryOrderStatus: (id: string, status: BakeryOrder["status"]) => void;
  addBakeryOrderLineItem: (
    orderId: string,
    item: Omit<BakeryOrderLineItem, "id" | "status" | "batchId" | "allergens"> & { allergens?: string[] },
  ) => BakeryOrderLineItem | null;
  updateBakeryOrderLineItem: (
    orderId: string,
    lineItemId: string,
    patch: Partial<Pick<BakeryOrderLineItem, "name" | "subtitle" | "recipeId" | "qty" | "unit" | "targetStation">>,
  ) => void;
  removeBakeryOrderLineItem: (orderId: string, lineItemId: string) => void;
  queueOrderLineItem: (
    orderId: string,
    lineItemId: string,
    priority: "STANDARD" | "RUSH",
    overrideReason?: string,
  ) => BakeryBatch | null;
  queueAllOrderLineItems: (
    orderId: string,
    priority: "STANDARD" | "RUSH",
    overrideReason?: string,
  ) => number;
  formatBakeryBatchId: (
    s?: BakerySettingsState,
    opts?: {
      recipe?: Pick<BakeryRecipe, "id" | "name">;
      wave?: BakeryBatch["wave"] | string;
      seqOverride?: number;
    },
  ) => string;
  createBakeryBatch: (payload: {
    recipeId: string;
    station: string;
    baker: string;
    wave: BakeryBatch["wave"];
    yieldTarget: number;
    flourLot: string;
    priority?: "STANDARD" | "RUSH";
    productTemplate?: BakeryProductTemplate;
    taskAssignments?: BatchTaskAssignmentDraft[];
  }) => BakeryBatch;
  startBakeryBatch: (batchId: string) => void;
  startBulkFermentation: (batchId: string) => void;
  logDamperVent: (batchId: string) => void;
  setBakeryBatchTemplate: (batchId: string, template: BakeryProductTemplate) => void;
  updateBakeryBatchStage: (
    batchId: string,
    stageIndex: number,
    patch: { reading?: string; status?: "DONE" | "ACTIVE" | "QUEUED" | "PENDING" },
  ) => void;
  verifyBakeryManifestItem: (
    batchId: string,
    index: number,
    patch: { checked?: boolean; actualLotId?: string; actualQty?: number },
  ) => void;
  updateBakeryFinalCheck: (batchId: string, patch: Partial<BakeryFinalCheck>) => void;
  pauseBakeryBatch: (batchId: string, reason?: string) => void;
  resumeBakeryBatch: (batchId: string) => void;
  cancelBakeryBatch: (batchId: string, reason: string) => void;
  duplicateBakeryBatch: (batchId: string) => BakeryBatch | null;
  splitBakeryBatch: (batchId: string, splitQty: number, station?: string) => BakeryBatch | null;
  logBakeryScrapRework: (
    batchId: string,
    entry: Omit<ScrapReworkEntry, "id" | "timestamp" | "loggedBy">,
  ) => void;
  updateBakeryBatchCostParams: (
    batchId: string,
    patch: Partial<Pick<BakeryBatch, "laborMinutes" | "laborRatePerHour" | "overheadCost">>,
  ) => void;
  unloadBatchToQa: (batchId: string, expiresAt?: string) => void;
  setBakeryQaDisposition: (qaId: string, status: BakeryQaCheck["status"], notes: string, inspector?: string) => void;
  toggleBakeryQaCheck: (qaId: string, checkId: string) => void;
  createBakeryRecipe: (
    recipe: Omit<BakeryRecipe, "recentBatches" | "revision" | "updatedAt" | "updatedBy">,
    options?: { activate?: boolean },
  ) => Promise<{ id: string } | null>;
  updateBakeryRecipe: (recipe: BakeryRecipe, options?: { includeLines?: boolean }) => Promise<boolean>;
  receiveBakeryLot: (lot: BakeryIngredientLot) => void;
  adjustBakeryLotQty: (lotId: string, delta: number) => void;
  updateBakeryLotStatus: (lotId: string, status: BakeryIngredientLot["status"]) => void;
  updateBakeryRouteOrderStatus: (routeId: string, orderId: string, status: "LOADED" | "PACKING" | "DELIVERED") => void;
  adjustRouteCrates: (routeId: string, delta: number) => void;
  dispatchBakeryRoute: (routeId: string) => void;
  saveBakerySettings: (settings: BakerySettingsState) => void;
}

const ScaceContext = createContext<ScaceContextValue | null>(null);

export function ScaceProvider({ children }: { children: React.ReactNode }) {
  const initialPrefs = useMemo(() => loadPreferences(), []);

  const [connection, setConnection] = useState<ConnectionConfig>(() => {
    const runtimeCfg = !isTauriDesktop() ? getRuntimeProductionConfig() : null;
    const hasRuntimeApiUrl = Boolean(
      runtimeCfg?.publicApiUrl?.trim() ||
        runtimeCfg?.apiBaseUrl?.trim() ||
        runtimeCfg?.apiUrl?.trim(),
    );
    return {
      ...DEFAULT_CONNECTION,
      baseUrl: normalizeApiBaseUrl(
        hasRuntimeApiUrl
          ? getDefaultWebApiBaseUrl()
          : initialPrefs.baseUrl || getDefaultWebApiBaseUrl(),
      ),
      facilityMode: initialPrefs.facilityMode ?? "factory",
      orgId: initialPrefs.orgId ?? "",
      orgSlug: initialPrefs.orgSlug ?? "",
      branchId: initialPrefs.branchId ?? "",
      branchName: initialPrefs.branchName ?? "",
      tlsPinning: initialPrefs.tlsPinning ?? true,
    };
  });

  const connectionRef = useRef(connection);
  connectionRef.current = connection;

  const [user, setUser] = useState<SessionUser>(EMPTY_USER);
  const [organizations, setOrganizations] = useState<ApiOrganization[]>([]);
  const [locations, setLocations] = useState<ApiLocation[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isDeviceProvisioned, setIsDeviceProvisioned] = useState(false);
  const [deviceContext, setDeviceContext] = useState<DesktopDeviceContext | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortageBlock, setShortageBlock] = useState<{
    targetLabel: string;
    shortages: BackendMaterialShortageItem[];
  } | null>(null);
  const clearShortageBlock = useCallback(() => setShortageBlock(null), []);
  const [taskBlock, setTaskBlock] = useState<{
    batchId: string;
    targetLabel: string;
    blockingTasks: BatchTaskBlockingItem[];
    retryFn?: () => void;
  } | null>(null);
  const clearTaskBlock = useCallback(() => setTaskBlock(null), []);
  const [taskRefreshTick, setTaskRefreshTick] = useState(0);
  const bumpTaskRefreshTick = useCallback(() => setTaskRefreshTick((v) => v + 1), []);

  const [factorySettings, setFactorySettings] = useState<FactorySettingsState>(
    () => initialPrefs.factorySettings ?? DEFAULT_FACTORY_SETTINGS,
  );
  const [bakerySettings, setBakerySettings] = useState<BakerySettingsState>(
    () => initialPrefs.bakerySettings ?? DEFAULT_BAKERY_SETTINGS,
  );

  const [authPortalUrl, setAuthPortalUrl] = useState<string>(() => getStoredAuthPortalUrl());
  const [oauthBusy, setOauthBusy] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);

  // Live operational state (zero mock fallbacks)
  const [catalogItems, setCatalogItems] = useState<CatalogItemSummary[]>([]);
  const [units, setUnits] = useState<UnitOfMeasureSummary[]>([]);
  const [unitConversions, setUnitConversions] = useState<UnitConversionSummary[]>([]);
  const [factoryOrders, setFactoryOrders] = useState<FactoryOrder[]>([]);
  const [factoryBatches, setFactoryBatches] = useState<FactoryBatch[]>([]);
  const [operatorTasks, setOperatorTasks] = useState<OperatorTask[]>([]);
  const [qaInspections, setQaInspections] = useState<QaInspection[]>([]);
  const [specs, setSpecs] = useState<EngineeringSpec[]>([]);
  const [lots, setLots] = useState<InventoryLot[]>([]);
  const [fulfillments, setFulfillments] = useState<FulfillmentOrder[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowRule[]>([]);

  const [bakeryOrders, setBakeryOrders] = useState<BakeryOrder[]>([]);
  const [bakeryBatches, setBakeryBatches] = useState<BakeryBatch[]>([]);
  const [bakeryRecipes, setBakeryRecipes] = useState<BakeryRecipe[]>([]);
  const [bakeryQa, setBakeryQa] = useState<BakeryQaCheck[]>([]);
  const [bakeryOvens, setBakeryOvens] = useState<BakeryOvenSlot[]>([]);
  const [bakeryLots, setBakeryLots] = useState<BakeryIngredientLot[]>([]);
  const [bakeryRoutes, setBakeryRoutes] = useState<BakeryRoute[]>([]);
  const [fulfillmentPolicy, setFulfillmentPolicy] = useState<import("../types/scace").FulfillmentPolicySettings>({
    preorderProductionRouting: "AUTO_ON_SUBMIT",
    requireFullPaymentForPickup: true,
  });

  const [expiryPolicy, setExpiryPolicy] = useState<ExpiryPolicyState>({
    warningDays: 30,
    criticalDays: 7,
    enforcementMode: "WARN_ONLY",
    autoQuarantineExpired: false,
    lastScannedAt: null,
  });
  const [expiryAlerts, setExpiryAlerts] = useState<ExpiryAlertSummary[]>([]);
  const [expiryLotBuckets, setExpiryLotBuckets] = useState<Record<string, ExpiryLotSnapshot>>({});
  const [inAppNotifications, setInAppNotifications] = useState<StaffNotificationItem[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);

  const [nav, setNav] = useState<NavState>(() => {
    if (typeof window !== "undefined") {
      if (window.location.hash && window.location.hash !== "#" && window.location.hash !== "#/") {
        return hashToNav(window.location.hash) ?? { route: "not-found" };
      }
    }
    return { route: "signin" };
  });
  const [pendingDeepLink, setPendingDeepLink] = useState<NavState | null>(() => {
    if (typeof window !== "undefined" && window.location.hash) {
      const parsed = hashToNav(window.location.hash);
      if (parsed && !isPublicRoute(parsed.route) && parsed.route !== "not-found") {
        return parsed;
      }
    }
    return null;
  });

  const resetOperationalState = useCallback(() => {
    setCatalogItems([]);
    setUnits([]);
    setUnitConversions([]);
    setFactoryOrders([]);
    setFactoryBatches([]);
    setOperatorTasks([]);
    setQaInspections([]);
    setSpecs([]);
    setLots([]);
    setFulfillments([]);
    setApprovals([]);
    setWorkflows([]);
    setBakeryOrders([]);
    setBakeryBatches([]);
    setBakeryRecipes([]);
    setBakeryQa([]);
    setBakeryOvens([]);
    setBakeryLots([]);
    setBakeryRoutes([]);
    setSectionErrors({});
    setSyncError(null);
    setLastSyncedAt(null);
  }, []);

  const unauthorizedHandledRef = useRef(false);

  const navigate = useCallback((route: RouteId, entityId?: string) => {
    const nextNav: NavState = { route, entityId };
    setNav(nextNav);
    if (typeof window !== "undefined") {
      const targetHash = navToHash(nextNav);
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    }
    const routeFacility = getRouteFacility(route);
    if (routeFacility) {
      setConnection((prev) =>
        prev.facilityMode === routeFacility ? prev : { ...prev, facilityMode: routeFacility },
      );
      setUser((prev) =>
        prev.facility === routeFacility ? prev : { ...prev, facility: routeFacility },
      );
    }
  }, []);

  const isDeviceProvisionedRef = useRef(isDeviceProvisioned);
  isDeviceProvisionedRef.current = isDeviceProvisioned;

  const handleUnauthorized = useCallback(() => {
    if (unauthorizedHandledRef.current) return;
    unauthorizedHandledRef.current = true;
    clearWebOAuthSession();
    if (isTauriDesktop() && isDeviceProvisionedRef.current) {
      void checkOutDesktopOperator("Session expired").catch(() => undefined);
    } else {
      void clearDesktopSession().catch(() => undefined);
    }
    setIsAuthenticated(false);
    setUser(EMPTY_USER);
    resetOperationalState();
    toast.error("Your session has expired. Please sign in again.");
    navigate("signin");
    window.setTimeout(() => {
      unauthorizedHandledRef.current = false;
    }, 1000);
  }, [navigate, resetOperationalState]);

  const api = useMemo(
    () =>
      createScaceApiClient(() => connectionRef.current, {
        onUnauthorized: handleUnauthorized,
      }),
    // Recreate SDK client only when API origin changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connection.baseUrl, handleUnauthorized],
  );

  // Sync non-secret preferences to localStorage (never tokens or operational data)
  useEffect(() => {
    savePreferences({
      baseUrl: connection.baseUrl,
      facilityMode: connection.facilityMode,
      orgId: connection.orgId,
      orgSlug: connection.orgSlug,
      branchId: connection.branchId,
      branchName: connection.branchName,
      tlsPinning: connection.tlsPinning,
      factorySettings,
      bakerySettings,
    });
  }, [connection, factorySettings, bakerySettings]);

  // Keep SDK default org/location headers synced with state
  useEffect(() => {
    api.setOrganizationId(connection.orgId || undefined);
    api.setOrganizationSlug(connection.orgSlug || undefined);
    api.setLocationId(connection.branchId || undefined);
  }, [api, connection.orgId, connection.orgSlug, connection.branchId]);

  const refreshAll = useCallback(async () => {
    if (!connectionRef.current.orgId) {
      setIsLoadingData(false);
      return;
    }
    setIsLoadingData(true);
    setSyncError(null);
    const nextErrors: Record<string, string> = {};

    const reqOpts = {
      organizationId: connectionRef.current.orgId || undefined,
      locationId: connectionRef.current.branchId || undefined,
    };

    const [
      batchesRes,
      bomsRes,
      workCentersRes,
      lotsRes,
      ordersRes,
      fulfillmentsRes,
      runsRes,
      approvalsRes,
      workflowsRes,
      fulSettingsRes,
      expiryPolicyRes,
      expiryAlertsRes,
      expiryLotsRes,
      notificationsRes,
      itemsRes,
      unitsRes,
      conversionsRes,
    ] = await Promise.allSettled([
      api.production.listBatches({ limit: 100 }, reqOpts),
      api.engineering.listBoms({ limit: 100 }, reqOpts),
      api.engineering.listWorkCenters({ limit: 100 }, reqOpts),
      api.inventory.listLots({ limit: 100 }, reqOpts),
      api.orders.listOrders({ limit: 100 }, reqOpts),
      api.fulfillments.listFulfillments({ limit: 100 }, reqOpts),
      api.deliveryRuns.listRuns({ limit: 50 }, reqOpts),
      api.managerApprovals.listApprovals(undefined, reqOpts),
      api.workflows.listPolicies(reqOpts),
      api.fulfillments.getSettings(reqOpts),
      api.expiry.getPolicy(reqOpts),
      api.expiry.listAlerts({ status: "OPEN", limit: 50 }, reqOpts),
      api.expiry.listLots({ limit: 100 }, reqOpts),
      api.notifications.list({ limit: 25 }, reqOpts),
      api.items.listItems({ limit: 100 }, reqOpts),
      api.units.listUnits(undefined, reqOpts),
      api.units.listConversions(undefined, reqOpts),
    ]);

    if (fulSettingsRes.status === "fulfilled") {
      const rec = fulSettingsRes.value as unknown as Record<string, unknown>;
      const routing = String(rec.preorderProductionRouting ?? "AUTO_ON_SUBMIT");
      setFulfillmentPolicy({
        preorderProductionRouting:
          routing === "AUTO_AFTER_DEPOSIT" || routing === "MANUAL_PUSH"
            ? routing
            : "AUTO_ON_SUBMIT",
        requireFullPaymentForPickup:
          typeof rec.requireFullPaymentForPickup === "boolean"
            ? rec.requireFullPaymentForPickup
            : true,
      });
    }

    const facility = connectionRef.current.facilityMode;

    if (batchesRes.status === "fulfilled") {
      const list = extractList(batchesRes.value);
      setFactoryBatches(mapBatchesToFactory(list));
      const bBatches = mapBatchesToBakery(list);
      setBakeryBatches(bBatches);
      setOperatorTasks(mapOperationsToTasks(list));
      setQaInspections(mapQcToFactory(list));
      setBakeryQa(mapQcToBakery(list));

      if (workCentersRes.status === "fulfilled") {
        setBakeryOvens(mapWorkCentersToOvens(extractList(workCentersRes.value), bBatches));
      } else {
        nextErrors.workCenters = extractApiErrorMessage(workCentersRes.reason, "Failed to load work centers.");
        setBakeryOvens([]);
      }
    } else {
      nextErrors.batches = extractApiErrorMessage(batchesRes.reason, "Failed to load production batches.");
      setFactoryBatches([]);
      setBakeryBatches([]);
      setOperatorTasks([]);
      setQaInspections([]);
      setBakeryQa([]);
      setBakeryOvens([]);
    }

    if (bomsRes.status === "fulfilled") {
      const boms = extractList(bomsRes.value);
      setSpecs(mapBomsToSpecs(boms));
      setBakeryRecipes(mapBomsToRecipes(boms));
    } else {
      nextErrors.boms = extractApiErrorMessage(bomsRes.reason, "Failed to load BOMs / recipes.");
      setSpecs([]);
      setBakeryRecipes([]);
    }

    if (lotsRes.status === "fulfilled") {
      const rawLots = extractList(lotsRes.value);
      setLots(mapLotsToFactory(rawLots));
      setBakeryLots(mapLotsToBakery(rawLots));
    } else {
      nextErrors.lots = extractApiErrorMessage(lotsRes.reason, "Failed to load inventory lots.");
      setLots([]);
      setBakeryLots([]);
    }

    if (ordersRes.status === "fulfilled") {
      const rawOrders = extractList(ordersRes.value);
      setFactoryOrders(mapOrdersToFactory(rawOrders));
      setBakeryOrders(mapOrdersToBakery(rawOrders));
    } else {
      nextErrors.orders = extractApiErrorMessage(ordersRes.reason, "Failed to load orders.");
      setFactoryOrders([]);
      setBakeryOrders([]);
    }

    if (fulfillmentsRes.status === "fulfilled") {
      setFulfillments(mapFulfillmentsToFactory(extractList(fulfillmentsRes.value)));
    } else {
      nextErrors.fulfillments = extractApiErrorMessage(fulfillmentsRes.reason, "Failed to load fulfillments.");
      setFulfillments([]);
    }

    if (runsRes.status === "fulfilled") {
      setBakeryRoutes(mapRunsToBakeryRoutes(extractList(runsRes.value)));
    } else {
      nextErrors.deliveryRuns = extractApiErrorMessage(runsRes.reason, "Failed to load delivery runs.");
      setBakeryRoutes([]);
    }

    if (approvalsRes.status === "fulfilled") {
      setApprovals(mapApprovals(approvalsRes.value, facility));
    } else {
      nextErrors.approvals = extractApiErrorMessage(approvalsRes.reason, "Failed to load approvals.");
      setApprovals([]);
    }

    if (workflowsRes.status === "fulfilled") {
      setWorkflows(mapWorkflows(extractList(workflowsRes.value)));
    } else {
      nextErrors.workflows = extractApiErrorMessage(workflowsRes.reason, "Failed to load workflow policies.");
      setWorkflows([]);
    }

    if (expiryPolicyRes.status === "fulfilled") {
      const p = expiryPolicyRes.value as unknown as Partial<ExpiryPolicyState>;
      setExpiryPolicy({
        warningDays: typeof p.warningDays === "number" ? p.warningDays : 30,
        criticalDays: typeof p.criticalDays === "number" ? p.criticalDays : 7,
        enforcementMode: p.enforcementMode === "BLOCK_EXPIRED" ? "BLOCK_EXPIRED" : "WARN_ONLY",
        autoQuarantineExpired: Boolean(p.autoQuarantineExpired),
        lastScannedAt: p.lastScannedAt ?? null,
      });
    }

    if (expiryAlertsRes.status === "fulfilled") {
      setExpiryAlerts(extractList(expiryAlertsRes.value) as unknown as ExpiryAlertSummary[]);
    }

    if (expiryLotsRes.status === "fulfilled") {
      const bucketMap: Record<string, ExpiryLotSnapshot> = {};
      for (const raw of extractList(expiryLotsRes.value)) {
        const rec = raw as unknown as ExpiryLotSnapshot;
        if (rec.id) bucketMap[rec.id] = rec;
        if (rec.lotNumber) bucketMap[rec.lotNumber] = rec;
      }
      setExpiryLotBuckets(bucketMap);
    }

    if (notificationsRes.status === "fulfilled") {
      const nr = notificationsRes.value as unknown as {
        items?: StaffNotificationItem[];
        unreadCount?: number;
      };
      const items = Array.isArray(nr.items) ? nr.items : [];
      setInAppNotifications(items);
      setUnreadNotificationsCount(
        typeof nr.unreadCount === "number"
          ? nr.unreadCount
          : items.filter((n) => !n.readAt).length,
      );
    }

    if (itemsRes.status === "fulfilled") {
      const rawItems = extractList(itemsRes.value);
      setCatalogItems(
        rawItems
          .map((item) => {
            const rec = item as Record<string, unknown>;
            return {
              id: String(rec.id ?? ""),
              sku: String(rec.sku ?? ""),
              name: String(rec.name ?? "Unnamed Item"),
              type: String(rec.type ?? "PHYSICAL"),
              unitOfMeasure: String(rec.unitOfMeasure ?? "unit"),
              costPriceCents: Number(rec.costPriceCents ?? 0) || 0,
              sellable: typeof rec.sellable === "boolean" ? rec.sellable : undefined,
              defaultProductionUnitId:
                typeof rec.defaultProductionUnitId === "string"
                  ? rec.defaultProductionUnitId
                  : null,
              status: typeof rec.status === "string" ? rec.status : undefined,
            } satisfies CatalogItemSummary;
          })
          .filter((i) => i.id && i.status !== "ARCHIVED"),
      );
    } else {
      nextErrors.items = extractApiErrorMessage(itemsRes.reason, "Failed to load catalog items.");
    }

    if (unitsRes.status === "fulfilled") {
      const rawUnits = extractList(unitsRes.value);
      setUnits(
        rawUnits
          .map((u) => {
            const rec = u as Record<string, unknown>;
            return {
              id: String(rec.id ?? ""),
              code: String(rec.code ?? ""),
              name: String(rec.name ?? ""),
              symbol: String(rec.symbol ?? rec.code ?? ""),
              dimension: String(rec.dimension ?? "COUNT"),
              allowDecimals: Boolean(rec.allowDecimals),
              decimalPlaces: Number(rec.decimalPlaces ?? 2) || 0,
              isActive: typeof rec.isActive === "boolean" ? rec.isActive : true,
            } satisfies UnitOfMeasureSummary;
          })
          .filter((u) => u.id && u.isActive !== false),
      );
    }

    if (conversionsRes.status === "fulfilled") {
      const rawConvs = extractList(conversionsRes.value);
      setUnitConversions(
        rawConvs
          .map((c) => {
            const rec = c as Record<string, unknown>;
            return {
              id: String(rec.id ?? ""),
              fromUnitId: String(rec.fromUnitId ?? ""),
              toUnitId: String(rec.toUnitId ?? ""),
              factor: Number(rec.factor ?? 0) || 0,
              isExact: Boolean(rec.isExact),
              isActive: typeof rec.isActive === "boolean" ? rec.isActive : true,
            } satisfies UnitConversionSummary;
          })
          .filter((c) => c.id && c.isActive !== false && c.factor > 0),
      );
    }

    setSectionErrors(nextErrors);
    const failedCount = Object.keys(nextErrors).length;
    if (failedCount >= 6) {
      setSyncError("Unable to sync workspace data from the Scace API. Check connectivity and permissions.");
    }
    setLastSyncedAt(new Date().toISOString());
    setIsLoadingData(false);
  }, [api]);

  const hydrateLocationsAndData = useCallback(
    async (client: ScaceSdk, orgId: string, preferredLocationId?: string) => {
      client.setOrganizationId(orgId);
      try {
        const locRes = await client.locations.listLocations({ limit: 100 }, { organizationId: orgId });
        const rawLocs = extractList(locRes);
        const mappedLocs: ApiLocation[] = rawLocs.map((l) => ({
          id: String(l.id ?? ""),
          code: String(l.code ?? l.id ?? ""),
          name: String(l.name ?? "Location"),
          type: String(l.type ?? "WAREHOUSE"),
        }));
        setLocations(mappedLocs);

        const chosen =
          (preferredLocationId && mappedLocs.find((l) => l.id === preferredLocationId)) ??
          mappedLocs[0] ??
          null;

        if (chosen) {
          connectionRef.current = {
            ...connectionRef.current,
            orgId,
            branchId: chosen.id,
            branchName: chosen.name,
          };
          setConnection((prev) => ({
            ...prev,
            orgId,
            branchId: chosen.id,
            branchName: chosen.name,
          }));
          client.setLocationId(chosen.id);
        }
      } catch (err) {
        setLocations([]);
        setSectionErrors((prev) => ({
          ...prev,
          locations: extractApiErrorMessage(err, "Could not load locations."),
        }));
      }
      await refreshAll();
    },
    [refreshAll],
  );

  const hydrateSession = useCallback(
    async (client: ScaceSdk, preferredOrgId?: string): Promise<string> => {
      const me = await client.auth.me();
      const orgs: ApiOrganization[] = Array.isArray(me.organizations)
        ? me.organizations.map((o) => ({
            id: String(o.id),
            name: String(o.name),
            slug: String(o.slug),
            role: String(o.role ?? "member"),
            memberId: o.memberId,
            logo: o.logo ?? null,
          }))
        : [];
      setOrganizations(orgs);

      const preferredSlug = (connectionRef.current.orgSlug ?? "").trim().toLowerCase();
      const activeOrg =
        (preferredOrgId ? orgs.find((o) => o.id === preferredOrgId) : undefined) ??
        (preferredSlug ? orgs.find((o) => o.slug.toLowerCase() === preferredSlug) : undefined) ??
        (me.activeOrganizationId ? orgs.find((o) => o.id === me.activeOrganizationId) : undefined) ??
        orgs[0] ??
        null;
      const activeOrgId = activeOrg?.id ?? "";

      let permissions = (me.activePermissions ?? undefined) as Record<string, string[]> | undefined;
      if (!permissions && activeOrgId) {
        try {
          const permRes = await client.organizations.getPermissions({ organizationId: activeOrgId });
          permissions = (permRes as unknown as { permissions?: Record<string, string[]> })?.permissions ??
            (permRes as unknown as Record<string, string[]>);
        } catch {
          permissions = undefined;
        }
      }

      const serverRole = activeOrg?.role ?? "member";
      const roleKey = inferRoleKeyFromServerPermissions(serverRole, permissions);
      const facility = connectionRef.current.facilityMode;

      setUser({
        id: String(me.user.id),
        name: String(me.user.name || me.user.email),
        role: ROLE_DEFINITIONS[roleKey].label,
        roleKey,
        serverRole,
        permissions,
        badgeId: "",
        terminalId: isTauriDesktop() ? "DESKTOP" : "WEB",
        email: String(me.user.email),
        facility,
      });

      if (activeOrg) {
        connectionRef.current = {
          ...connectionRef.current,
          orgId: activeOrg.id,
          orgSlug: activeOrg.slug,
          orgName: activeOrg.name,
        };
        setConnection((prev) => ({
          ...prev,
          orgId: activeOrg.id,
          orgSlug: activeOrg.slug,
          orgName: activeOrg.name,
        }));
      } else {
        connectionRef.current = {
          ...connectionRef.current,
          orgId: "",
          orgName: "",
          branchId: "",
          branchName: "",
        };
        setConnection((prev) => ({
          ...prev,
          orgId: "",
          orgName: "",
          branchId: "",
          branchName: "",
        }));
      }

      setIsAuthenticated(true);
      if (activeOrgId) {
        await hydrateLocationsAndData(client, activeOrgId, connectionRef.current.branchId);
      } else {
        setLocations([]);
        resetOperationalState();
      }
      return activeOrgId;
    },
    [hydrateLocationsAndData, resetOperationalState],
  );

  const hydrateProvisionedDeviceSession = useCallback(
    async (client: ScaceSdk, fallbackCtx?: DesktopDeviceContext | null): Promise<void> => {
      const currentRes = await client.devices.getCurrentContext();
      const rec = currentRes as unknown as {
        device?: DesktopDeviceContext["device"];
        branch?: DesktopDeviceContext["branch"];
        workCenter?: DesktopDeviceContext["workCenter"];
        operator?: {
          staffId?: string;
          displayName?: string;
          employeeCode?: string | null;
          jobTitle?: string | null;
          role?: string | null;
          email?: string | null;
          userId?: string;
        } | null;
      };
      const dev = rec.device ?? fallbackCtx?.device;
      const br = rec.branch ?? fallbackCtx?.branch ?? null;
      const op = rec.operator ?? null;
      if (!op) {
        throw new Error("Operator sign-in required.");
      }
      const orgId = dev?.organizationId || connectionRef.current.orgId || "";
      const roleKey = inferRoleKeyFromServerPermissions(op.role ?? "member", undefined);
      setDeviceContext({
        device: dev,
        branch: br,
        workCenter: rec.workCenter ?? fallbackCtx?.workCenter ?? null,
        requireUserCheckIn: dev?.requireUserCheckIn ?? fallbackCtx?.requireUserCheckIn ?? true,
      });
      setUser({
        id: String(op.userId ?? op.staffId ?? "operator"),
        name: String(op.displayName || op.email || "Operator"),
        role: op.jobTitle || ROLE_DEFINITIONS[roleKey].label,
        roleKey,
        serverRole: op.role ?? "operator",
        badgeId: op.employeeCode ?? "",
        terminalId: dev?.deviceCode ?? dev?.name ?? "STATION",
        email: op.email ?? "",
        facility: connectionRef.current.facilityMode,
      });
      connectionRef.current = {
        ...connectionRef.current,
        orgId,
        branchId: br?.id ?? dev?.locationId ?? "",
        branchName: br?.name ?? "",
      };
      setConnection((prev) => ({
        ...prev,
        orgId,
        branchId: br?.id ?? dev?.locationId ?? "",
        branchName: br?.name ?? "",
      }));
      setIsAuthenticated(true);
      if (orgId) {
        await hydrateLocationsAndData(client, orgId, br?.id ?? dev?.locationId ?? undefined);
      }
    },
    [hydrateLocationsAndData],
  );

  // Initial desktop provisioning + session probe on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (isTauriDesktop()) {
          const status = await getDesktopDeviceStatus();
          if (cancelled) return;
          if (status.api_base_url) {
            const normalized = normalizeApiBaseUrl(status.api_base_url);
            connectionRef.current = { ...connectionRef.current, baseUrl: normalized };
            setConnection((prev) => ({ ...prev, baseUrl: normalized }));
          }
          setIsDeviceProvisioned(status.provisioned);
          setDeviceContext(status.context);
          if (status.context?.device?.organizationId) {
            const orgId = status.context.device.organizationId;
            const branchId = status.context.branch?.id ?? status.context.device.locationId ?? "";
            const branchName = status.context.branch?.name ?? "";
            connectionRef.current = { ...connectionRef.current, orgId, branchId, branchName };
            setConnection((prev) => ({ ...prev, orgId, branchId, branchName }));
          }

          if (status.provisioned && status.has_checkin) {
            const client = createScaceApiClient(() => connectionRef.current, {
              onUnauthorized: handleUnauthorized,
            });
            try {
              await hydrateProvisionedDeviceSession(client, status.context);
              if (!cancelled) {
                const target =
                  pendingDeepLink ?? { route: getDefaultRouteForFacility(connectionRef.current.facilityMode) };
                navigate(target.route, target.entityId);
                setPendingDeepLink(null);
              }
            } catch {
              await checkOutDesktopOperator("Session expired").catch(() => undefined);
              if (!cancelled) {
                setIsAuthenticated(false);
                navigate("signin");
              }
            }
          } else if (!cancelled) {
            setIsAuthenticated(false);
            navigate("signin");
          }
        } else {
          if (hasPendingWebOAuthCallback()) {
            if (!cancelled) {
              setOauthBusy(true);
              setOauthError(null);
            }
            try {
              const session = await completeWebOAuthCallback();
              if (typeof window !== "undefined" && window.history?.replaceState) {
                window.history.replaceState(
                  {},
                  "",
                  `${window.location.pathname}${window.location.hash || "#/"}`,
                );
              }
              if (session.authPortalUrl) {
                setAuthPortalUrl(session.authPortalUrl);
              }
              if (session.apiBaseUrl) {
                const normalized = normalizeApiBaseUrl(session.apiBaseUrl);
                connectionRef.current = { ...connectionRef.current, baseUrl: normalized };
                setConnection((prev) => ({ ...prev, baseUrl: normalized }));
              }
              applyWebOAuthSessionToClient(api, session, handleUnauthorized);
              const resolvedOrgId = await hydrateSession(
                api,
                session.organizationId || connectionRef.current.orgId || undefined,
              );
              if (!cancelled) {
                if (!resolvedOrgId) {
                  navigate("setup");
                } else {
                  const target =
                    pendingDeepLink ?? {
                      route: getDefaultRouteForFacility(connectionRef.current.facilityMode),
                    };
                  setPendingDeepLink(null);
                  navigate(target.route, target.entityId);
                }
              }
            } catch (err) {
              if (typeof window !== "undefined" && window.history?.replaceState) {
                window.history.replaceState(
                  {},
                  "",
                  `${window.location.pathname}${window.location.hash || "#/signin"}`,
                );
              }
              clearWebOAuthSession();
              if (!cancelled) {
                setOauthError(
                  extractApiErrorMessage(err, "Unable to complete Scace Auth sign-in."),
                );
                setIsAuthenticated(false);
                navigate("signin");
              }
            } finally {
              if (!cancelled) setOauthBusy(false);
            }
          } else {
            const oauthSession = getStoredWebOAuthSession();
            if (oauthSession && !cancelled) {
              applyWebOAuthSessionToClient(api, oauthSession, handleUnauthorized);
              try {
                const resolvedOrgId = await hydrateSession(
                  api,
                  oauthSession.organizationId || connectionRef.current.orgId || undefined,
                );
                if (!cancelled) {
                  if (!resolvedOrgId) {
                    navigate("setup");
                  } else if (nav.route === "signin") {
                    const target =
                      pendingDeepLink ?? {
                        route: getDefaultRouteForFacility(connectionRef.current.facilityMode),
                      };
                    setPendingDeepLink(null);
                    navigate(target.route, target.entityId);
                  }
                }
              } catch (err) {
                const status = isScaceApiError(err) ? err.statusCode : undefined;
                if (status === 401 || status === 403) {
                  clearWebOAuthSession();
                }
                setIsAuthenticated(false);
                if (!isPublicRoute(nav.route)) navigate("signin");
              }
            } else {
              const hasTok = hasWebSessionToken();
              if (hasTok && !cancelled) {
                try {
                  const resolvedOrgId = await hydrateSession(api, connectionRef.current.orgId || undefined);
                  if (!cancelled) {
                    if (!resolvedOrgId) {
                      navigate("setup");
                    } else if (nav.route === "signin") {
                      const target =
                        pendingDeepLink ?? { route: getDefaultRouteForFacility(connectionRef.current.facilityMode) };
                      setPendingDeepLink(null);
                      navigate(target.route, target.entityId);
                    }
                  }
                } catch (err) {
                  const status = isScaceApiError(err) ? err.statusCode : undefined;
                  if (status === 401 || status === 403) {
                    clearWebSessionToken();
                  }
                  setIsAuthenticated(false);
                  if (!isPublicRoute(nav.route)) navigate("signin");
                }
              } else if (!cancelled && !isPublicRoute(nav.route) && nav.route !== "not-found") {
                navigate("signin");
              } else if (!cancelled && typeof window !== "undefined" && (!window.location.hash || window.location.hash === "#" || window.location.hash === "#/")) {
                window.location.hash = navToHash(nav);
              }
            }
          }
        }
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Run once on initial boot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen to hash changes for deep-links and back/forward navigation
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromHash = () => {
      if (!window.location.hash || window.location.hash === "#" || window.location.hash === "#/") {
        return;
      }
      const parsed = hashToNav(window.location.hash);
      if (!parsed) {
        setNav({ route: "not-found" });
        return;
      }
      if (!isAuthenticated && authChecked && !isPublicRoute(parsed.route) && parsed.route !== "not-found") {
        setPendingDeepLink(parsed);
        setNav({ route: "signin" });
        return;
      }
      setNav(parsed);
      const rf = getRouteFacility(parsed.route);
      if (rf) {
        setConnection((prev) => (prev.facilityMode === rf ? prev : { ...prev, facilityMode: rf }));
      }
    };
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [authChecked, isAuthenticated]);

  // Global Cmd/Ctrl+K command palette shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const configureApiBaseUrl = useCallback(async (rawUrl: string): Promise<string> => {
    const normalized = await setDesktopApiBaseUrl(rawUrl);
    connectionRef.current = { ...connectionRef.current, baseUrl: normalized };
    setConnection((prev) => ({ ...prev, baseUrl: normalized }));
    return normalized;
  }, []);

  const testHealth = useCallback(async (candidateUrl?: string): Promise<HealthProbeResult> => {
    const targetUrl = candidateUrl ? normalizeApiBaseUrl(candidateUrl) : connectionRef.current.baseUrl;
    const started = performance.now();
    try {
      const probeClient = createScaceApiClient(() => ({
        ...connectionRef.current,
        baseUrl: targetUrl,
      }));
      const res = await probeClient.health.check();
      const latencyMs = Math.max(1, Math.round(performance.now() - started));
      const version = (res as unknown as { version?: string; status?: string })?.version ?? "v1";
      setConnection((prev) => ({
        ...prev,
        schemaVersion: version,
        lastCheckedAt: new Date().toISOString(),
      }));
      return { ok: true, status: 200, latencyMs, version };
    } catch (err) {
      const latencyMs = Math.max(1, Math.round(performance.now() - started));
      return {
        ok: false,
        status: 0,
        latencyMs,
        error: extractApiErrorMessage(err, "Health check failed."),
      };
    }
  }, []);

  const provisionDevice = useCallback(
    async (setupCredential: string, name?: string): Promise<DesktopDeviceContext> => {
      const ctx = await initializeDesktopDevice({ setupCredential, name });
      setIsDeviceProvisioned(true);
      setDeviceContext(ctx);
      const orgId = ctx.device?.organizationId ?? "";
      const branchId = ctx.branch?.id ?? ctx.device?.locationId ?? "";
      const branchName = ctx.branch?.name ?? "";
      if (orgId || branchId) {
        connectionRef.current = {
          ...connectionRef.current,
          ...(orgId ? { orgId } : {}),
          branchId,
          branchName,
        };
        setConnection((prev) => ({
          ...prev,
          ...(orgId ? { orgId } : {}),
          branchId,
          branchName,
        }));
      }
      return ctx;
    },
    [],
  );

  const checkInWithPin = useCallback(
    async (payload: { pin: string; employeeCode?: string }): Promise<void> => {
      const res = await checkInDesktopOperator({
        pin: payload.pin,
        employeeCode: payload.employeeCode,
      });
      const dev = res.device ?? deviceContext?.device;
      const br = res.branch ?? deviceContext?.branch ?? null;
      const op = res.operator;
      const orgId = dev?.organizationId || connectionRef.current.orgId || "";
      const roleKey = inferRoleKeyFromServerPermissions(op?.role ?? "member", undefined);
      setDeviceContext({
        device: dev,
        branch: br,
        workCenter: res.workCenter ?? deviceContext?.workCenter ?? null,
        requireUserCheckIn: dev?.requireUserCheckIn ?? true,
      });
      setUser({
        id: String(op?.userId ?? op?.staffId ?? "operator"),
        name: String(op?.displayName || op?.email || "Operator"),
        role: op?.jobTitle || ROLE_DEFINITIONS[roleKey].label,
        roleKey,
        serverRole: op?.role ?? "operator",
        badgeId: op?.employeeCode ?? "",
        terminalId: dev?.deviceCode ?? dev?.name ?? "STATION",
        email: op?.email ?? "",
        facility: connectionRef.current.facilityMode,
      });
      connectionRef.current = {
        ...connectionRef.current,
        orgId,
        branchId: br?.id ?? dev?.locationId ?? "",
        branchName: br?.name ?? "",
      };
      setConnection((prev) => ({
        ...prev,
        orgId,
        branchId: br?.id ?? dev?.locationId ?? "",
        branchName: br?.name ?? "",
      }));
      setIsAuthenticated(true);
      if (orgId) {
        await hydrateLocationsAndData(api, orgId, br?.id ?? dev?.locationId ?? undefined);
      }
      const next = pendingDeepLink ?? { route: getDefaultRouteForFacility(connectionRef.current.facilityMode) };
      setPendingDeepLink(null);
      navigate(next.route, next.entityId);
    },
    [api, deviceContext, hydrateLocationsAndData, navigate, pendingDeepLink],
  );

  const unpairDevice = useCallback(async (): Promise<void> => {
    await unpairDesktopDevice();
    setIsDeviceProvisioned(false);
    setDeviceContext(null);
    setIsAuthenticated(false);
    setUser(EMPTY_USER);
    setOrganizations([]);
    setLocations([]);
    resetOperationalState();
    navigate("signin");
    toast.success("Station unlinked");
  }, [navigate, resetOperationalState]);

  const startPasswordOtp = useCallback(
    async (email: string, password: string, rememberMe = true): Promise<PasswordOtpChallenge> => {
      const res = await api.auth.startPasswordOtpSignIn({
        email: email.trim(),
        password,
        rememberMe,
      });
      return {
        challengeId: res.challengeId,
        email: res.email,
        expiresInSeconds: res.expiresInSeconds,
        resendCooldownSeconds: res.resendCooldownSeconds,
        rememberMe: res.rememberMe,
      };
    },
    [api],
  );

  const resendPasswordOtp = useCallback(
    async (challengeId: string, email: string): Promise<PasswordOtpChallenge> => {
      const res = await api.auth.resendPasswordOtp({ challengeId, email });
      return {
        challengeId: res.challengeId,
        email: res.email,
        expiresInSeconds: res.expiresInSeconds,
        resendCooldownSeconds: res.resendCooldownSeconds,
        rememberMe: res.rememberMe,
      };
    },
    [api],
  );

  const verifyPasswordOtp = useCallback(
    async (challengeId: string, email: string, otp: string, rememberMe = true): Promise<void> => {
      const res = await api.auth.verifyPasswordOtp({
        challengeId,
        email,
        otp: otp.trim(),
        rememberMe,
      });
      if (!isTauriDesktop() && res.token && res.token !== "[stored-in-os-keyring]") {
        setWebSessionToken(res.token, rememberMe);
      }
      const resolvedOrgId = await hydrateSession(api, res.activeOrganizationId ?? undefined);
      if (!resolvedOrgId) {
        navigate("setup");
        toast.info("Select an organization to continue.");
        return;
      }
      const next = pendingDeepLink ?? { route: getDefaultRouteForFacility(connectionRef.current.facilityMode) };
      setPendingDeepLink(null);
      navigate(next.route, next.entityId);
    },
    [api, hydrateSession, navigate, pendingDeepLink],
  );

  const startWebOAuth = useCallback(
    async (params?: { authPortalUrl?: string; organizationId?: string }) => {
      setOauthError(null);
      setOauthBusy(true);
      try {
        const portal = params?.authPortalUrl?.trim() || authPortalUrl;
        setAuthPortalUrl(portal);
        const authorizeUrl = await startWebOAuthSignIn({
          apiBaseUrl: connectionRef.current.baseUrl,
          authPortalUrl: portal,
          organizationId: params?.organizationId ?? (connectionRef.current.orgId || undefined),
        });
        window.location.assign(authorizeUrl);
      } catch (err) {
        setOauthBusy(false);
        setOauthError(extractApiErrorMessage(err, "Unable to start Scace Auth sign-in."));
        throw err;
      }
    },
    [authPortalUrl],
  );

  const signOut = useCallback(async () => {
    if (isTauriDesktop() && isDeviceProvisionedRef.current) {
      await checkOutDesktopOperator("Operator signed out").catch(() => undefined);
      setIsAuthenticated(false);
      setUser(EMPTY_USER);
      resetOperationalState();
      navigate("signin");
      toast.success("Signed out");
      return;
    }
    const existingOAuth = getStoredWebOAuthSession();
    if (existingOAuth?.authKind === "oauth2") {
      clearWebOAuthSession({ revokeRemote: true });
    } else {
      try {
        await api.auth.signOut();
      } catch {
        // Clear local credentials regardless of network error
      }
      clearWebOAuthSession();
    }
    await clearDesktopSession().catch(() => undefined);
    setIsAuthenticated(false);
    setUser(EMPTY_USER);
    setOrganizations([]);
    setLocations([]);
    resetOperationalState();
    navigate("signin");
    toast.success("Signed out");
  }, [api, navigate, resetOperationalState]);

  const selectOrganization = useCallback(
    async (orgId: string) => {
      const org = organizations.find((o) => o.id === orgId);
      if (!org) return;
      try {
        await api.auth.setActiveOrganization({ organizationId: org.id });
      } catch {
        // Proceed with X-Organization-Id header scope even if Better Auth cookie session isn't set
      }
      connectionRef.current = {
        ...connectionRef.current,
        orgId: org.id,
        orgSlug: org.slug,
        orgName: org.name,
        branchId: "",
        branchName: "",
      };
      setConnection((prev) => ({
        ...prev,
        orgId: org.id,
        orgSlug: org.slug,
        orgName: org.name,
        branchId: "",
        branchName: "",
      }));
      updateWebOAuthSessionContext({ organizationId: org.id, locationId: null });
      await hydrateSession(api, org.id);
      toast.success(`Switched organization to ${org.name}`);
    },
    [api, hydrateSession, organizations],
  );

  const refreshOrganizations = useCallback(async () => {
    try {
      await hydrateSession(api, connectionRef.current.orgId || undefined);
      toast.success("Organizations refreshed");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Failed to refresh organizations."));
    }
  }, [api, hydrateSession]);

  const switchFacility = useCallback(
    (mode: FacilityMode, goHome = true) => {
      connectionRef.current = { ...connectionRef.current, facilityMode: mode };
      setConnection((prev) => ({ ...prev, facilityMode: mode }));
      setUser((prev) => ({ ...prev, facility: mode }));
      if (goHome) {
        navigate(getDefaultRouteForFacility(mode));
      }
      toast.success(`Switched view to ${mode === "bakery" ? "Commercial Bakery" : "Factory & Discrete Mfg"}`);
    },
    [navigate],
  );

  const setBranch = useCallback(
    (branchId: string) => {
      const found = locations.find((l) => l.id === branchId);
      if (!found) return;
      connectionRef.current = {
        ...connectionRef.current,
        branchId: found.id,
        branchName: found.name,
      };
      setConnection((prev) => ({
        ...prev,
        branchId: found.id,
        branchName: found.name,
      }));
      api.setLocationId(found.id);
      updateWebOAuthSessionContext({ locationId: found.id });
      void refreshAll();
      toast.info(`Active location set to ${found.name}`);
    },
    [api, locations, refreshAll],
  );

  const setUserRole = useCallback((_roleKey: RoleKey) => {
    toast.info("Permissions are enforced by the Scace API for your signed-in account.");
  }, []);

  const updateConnection = useCallback((patch: Partial<ConnectionConfig>) => {
    setConnection((prev) => {
      const next = { ...prev, ...patch };
      if (patch.baseUrl) next.baseUrl = normalizeApiBaseUrl(patch.baseUrl);
      connectionRef.current = next;
      return next;
    });
  }, []);

  const signInUser = useCallback((patch: Partial<SessionUser>) => {
    setUser((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetDemoData = useCallback(() => {
    void refreshAll();
    toast.info("Reloaded live data from Scace API.");
  }, [refreshAll]);

  // ---------- Live API Mutation Helpers ----------
  const runMutation = useCallback(
    async <T,>(
      fn: () => Promise<T>,
      successMsg: string,
      reloadAfter = true,
      targetLabel?: string,
      taskBlockContext?: { batchId: string; retryFn?: () => void },
    ): Promise<T | null> => {
      try {
        const result = await fn();
        if (successMsg) toast.success(successMsg);
        if (reloadAfter) await refreshAll();
        return result;
      } catch (err) {
        const shortages = extractShortagesFromApiError(err);
        if (shortages.length > 0) {
          setShortageBlock({
            targetLabel: targetLabel ?? "Production batch",
            shortages,
          });
          toast.error(`Batch blocked: ${shortages.length} raw material shortage(s).`);
          return null;
        }
        const taskBlockers = extractTaskBlockersFromApiError(err);
        if (taskBlockers.length > 0 && taskBlockContext?.batchId) {
          setTaskBlock({
            batchId: taskBlockContext.batchId,
            targetLabel: targetLabel ?? taskBlockContext.batchId,
            blockingTasks: taskBlockers,
            retryFn: taskBlockContext.retryFn,
          });
          toast.error(`Batch blocked: ${taskBlockers.length} required task(s) open.`);
          return null;
        }
        toast.error(extractApiErrorMessage(err));
        return null;
      }
    },
    [refreshAll],
  );

  const requirePerm = useCallback(
    (key: keyof ReturnType<typeof resolveUserPermissions>, label: string): boolean => {
      const perms = resolveUserPermissions(user);
      if (!perms[key]) {
        toast.error(`Insufficient permissions: ${label} requires higher access.`);
        return false;
      }
      return true;
    },
    [user],
  );

  const formatFactoryBatchPreview = useCallback((s: FactorySettingsState) => {
    const parts = [s.batchPrefix || "BCH"];
    if (s.plantSegment !== "NONE") parts.push(s.plantSegment);
    if (s.dateToken === "YYMM") parts.push("2612");
    if (s.dateToken === "YYYYMMDD") parts.push("20261221");
    if (s.dateToken === "YYWww") parts.push("26W51");
    parts.push(String(s.nextSeq || 1).padStart(s.seqPadding, "0"));
    return parts.join(s.separator);
  }, []);

  const formatBakeryBatchId = useCallback(
    (
      s: BakerySettingsState = bakerySettings,
      opts?: { recipe?: Pick<BakeryRecipe, "id" | "name">; wave?: BakeryBatch["wave"] | string; seqOverride?: number },
    ) => formatBakeryBatchCode(s, opts),
    [bakerySettings],
  );

  // Order mutations
  const updateFactoryOrderStatus = useCallback(
    (id: string, status: FactoryOrder["status"]) => {
      const order = factoryOrders.find((o) => o.id === id);
      if (status === "SCHEDULED") {
        if (order?.orderType === "PREORDER" || order?.orderType === "CUSTOM") {
          void runMutation(
            () =>
              api.orderPlanning.schedulePreorderProduction(id, {
                autoAssignOperators: true,
              }),
            `Scheduled ${order.orderNumber ?? id} for production`,
          );
        } else {
          void runMutation(() => api.orders.confirmB2bOrder(id, {}), `Order ${id} confirmed`);
        }
      } else if (status === "READY_TO_SHIP" || status === "DISPATCHED") {
        if (order?.orderType === "PREORDER" || order?.orderType === "CUSTOM") {
          void runMutation(
            () =>
              api.orderPlanning.completePreorderProduction(id, {
                notes: "Factory production complete & dispatched to pickup",
              }),
            `Order dispatched — Ready for Pickup in POS`,
          );
        } else if (status === "DISPATCHED") {
          setFactoryOrders((prev) => prev.filter((o) => o.id !== id));
          void runMutation(() => api.orders.fulfillB2bOrder(id, {}), `Order ${id} fulfilled`);
        } else {
          setFactoryOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
        }
      } else {
        setFactoryOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
        toast.info(`Updated view status for ${id} to ${status.replace(/_/g, " ")}`);
      }
    },
    [api, factoryOrders, runMutation],
  );

  const toggleFactoryOrderGate = useCallback((orderId: string, index: number) => {
    setFactoryOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, gates: o.gates.map((g, i) => (i === index ? { ...g, done: !g.done } : g)) }
          : o,
      ),
    );
  }, []);

  const addFactoryOrderLineItem = useCallback(
    (_orderId: string, _item: Omit<FactoryOrderLineItem, "id" | "status" | "batchId">) => {
      toast.info("Create or edit order lines from Scace ERP Orders to persist on the API.");
      return null;
    },
    [],
  );

  const updateFactoryOrderLineItem = useCallback(
    (
      _orderId: string,
      _lineItemId: string,
      _patch: Partial<Pick<FactoryOrderLineItem, "name" | "subtitle" | "specId" | "qty" | "unit" | "targetStation">>,
    ) => {
      toast.info("Order line modifications are managed on the ERP order record.");
    },
    [],
  );

  const removeFactoryOrderLineItem = useCallback((_orderId: string, _lineItemId: string) => {
    toast.info("Order line removals are managed on the ERP order record.");
  }, []);

  // Batch mutations
  const createFactoryBatch = useCallback(
    (payload: {
      orderId: string;
      lineItemId?: string;
      specId: string;
      product: string;
      station: string;
      operator: string;
      shift: "Shift A" | "Shift B";
      outputTarget: number;
      priority: "RUSH" | "HIGH" | "NORMAL";
      lotId?: string;
      deductQty?: number;
      deductBom?: boolean;
      overrideReason?: string;
      taskAssignments?: BatchTaskAssignmentDraft[];
    }) => {
      if (!requirePerm("launchBatch", "launching batches")) return null;
      const locationId = connectionRef.current.branchId;
      if (!locationId) {
        toast.error("Select an active location before launching a batch.");
        return null;
      }
      void runMutation(
        () =>
          api.production.createBatch({
            locationId,
            name: payload.product,
            plannedOutputQty: Math.max(1, Number(payload.outputTarget) || 1),
            priority: payload.priority === "RUSH" ? "URGENT" : payload.priority,
            ...(payload.specId && payload.specId !== "—" ? { bomId: payload.specId } : {}),
            ...(payload.taskAssignments?.length ? { taskAssignments: payload.taskAssignments } : {}),
            metadata: {
              ...(payload.orderId && payload.orderId !== "STOCK" ? { orderId: payload.orderId } : {}),
              ...(payload.lineItemId ? { lineItemId: payload.lineItemId } : {}),
              shift: payload.shift,
              station: payload.station,
              operator: payload.operator,
            },
            notes: payload.overrideReason ? `Override: ${payload.overrideReason}` : undefined,
          }),
        `Batch created for ${payload.product}`,
        true,
        `${payload.outputTarget}× ${payload.product}`,
      );
      return null;
    },
    [api, requirePerm, runMutation],
  );

  const assignBatchOperator = useCallback(
    (batchId: string, _operator: string, _station?: string) => {
      if (!requirePerm("dispatch", "scheduling batches")) return;
      void runMutation(
        () => api.production.scheduleBatch(batchId, {}),
        `Batch ${batchId} scheduled`,
      );
    },
    [api, requirePerm, runMutation],
  );

  const updateBatchStatus = useCallback(
    (batchId: string, status: FactoryBatch["status"]) => {
      const current = factoryBatches.find((b) => b.id === batchId);
      if (status === "IN_PRODUCTION") {
        void runMutation(() => api.production.startBatch(batchId), `Batch ${batchId} started`);
      } else if (status === "RELEASED") {
        if (current?.status === "QC_HOLD") {
          void runMutation(
            () => api.production.qcReleaseBatch(batchId, { disposition: "RELEASE" }),
            `Batch ${batchId} QA released`,
          );
        } else {
          void runMutation(() => api.production.releaseBatch(batchId, {}), `Batch ${batchId} released`);
        }
      } else if (status === "REJECTED") {
        void runMutation(() => api.production.cancelBatch(batchId, { reason: "Cancelled from desktop MES" }), `Batch ${batchId} cancelled`);
      } else if (status === "QC_HOLD") {
        void runMutation(() => api.production.completeBatch(batchId, {}), `Batch ${batchId} completed to QA`);
      }
    },
    [api, factoryBatches, runMutation],
  );

  const updateFactoryBatchProgress = useCallback(
    (batchId: string, outputDone: number, note?: string) => {
      setFactoryBatches((prev) =>
        prev.map((b) =>
          b.id === batchId
            ? {
                ...b,
                outputDone,
                progress: Math.min(100, Math.round((outputDone / Math.max(1, b.outputTarget)) * 100)),
                events: note ? [{ time: new Date().toISOString().slice(11, 16), text: note }, ...(b.events ?? [])] : b.events,
              }
            : b,
        ),
      );
    },
    [],
  );

  const logFactoryScrapRework = useCallback(
    (batchId: string, entry: Omit<ScrapReworkEntry, "id" | "timestamp" | "loggedBy">) => {
      void runMutation(
        () =>
          api.production.addCostEntry(batchId, {
            category: entry.type === "SCRAP" ? "SCRAP" : "OVERHEAD",
            totalCostCents: Math.round(entry.costImpact * 100),
            description: `${entry.type}: ${entry.qty} — ${entry.reason}`,
          }),
        `${entry.type} cost entry recorded`,
      );
    },
    [api, runMutation],
  );

  const updateFactoryBatchCostParams = useCallback(
    (batchId: string, patch: Partial<Pick<FactoryBatch, "laborMinutes" | "laborRatePerHour" | "overheadCost">>) => {
      if (patch.overheadCost !== undefined) {
        void runMutation(
          () =>
            api.production.addCostEntry(batchId, {
              category: "OVERHEAD",
              totalCostCents: Math.round((patch.overheadCost ?? 0) * 100),
              description: "Overhead parameter update",
            }),
          `Cost entry saved for ${batchId}`,
        );
      }
    },
    [api, runMutation],
  );

  const unloadFactoryBatchToQa = useCallback(
    (batchId: string, expiresAt?: string) => {
      const isoExpiry = expiresAt ? new Date(`${expiresAt}T23:59:59.000Z`).toISOString() : undefined;
      void runMutation(
        () => api.production.completeBatch(batchId, isoExpiry ? { expiresAt: isoExpiry } : {}),
        `Batch ${batchId} sent to QA gate`,
        true,
        batchId,
        { batchId, retryFn: () => unloadFactoryBatchToQa(batchId, expiresAt) },
      );
    },
    [api, runMutation],
  );

  const runExpiryScan = useCallback(async () => {
    try {
      const res = (await api.expiry.runScan()) as unknown as {
        lotsScanned?: number;
        alertsCreated?: number;
      };
      toast.success(
        `Expiry scan complete (${res.lotsScanned ?? 0} lots checked, ${res.alertsCreated ?? 0} alert(s) created).`,
      );
      await refreshAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Failed to run expiry scan."));
    }
  }, [api, refreshAll]);

  const updateExpiryEnforcementMode = useCallback(
    async (mode: "BLOCK_EXPIRED" | "WARN_ONLY") => {
      try {
        await api.expiry.updatePolicy({ enforcementMode: mode });
        setExpiryPolicy((prev) => ({ ...prev, enforcementMode: mode }));
        toast.success(
          mode === "BLOCK_EXPIRED"
            ? "Expired stock enforcement set to Block Expired."
            : "Expired stock enforcement set to Warn Only.",
        );
      } catch (err) {
        toast.error(extractApiErrorMessage(err, "Failed to update expiry enforcement mode."));
      }
    },
    [api],
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      try {
        await api.notifications.markRead(id);
        setInAppNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)),
        );
        setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
      } catch (err) {
        toast.error(extractApiErrorMessage(err, "Failed to mark notification read."));
      }
    },
    [api],
  );

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await api.notifications.markAllRead();
      const now = new Date().toISOString();
      setInAppNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? now })));
      setUnreadNotificationsCount(0);
      toast.success("All alerts marked as read.");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Failed to mark alerts read."));
    }
  }, [api]);

  // Task mutations
  const toggleTaskInstruction = useCallback((taskId: string, instructionId: string) => {
    setOperatorTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              instructions: t.instructions.map((ins) =>
                ins.id === instructionId ? { ...ins, checked: !ins.checked } : ins,
              ),
            }
          : t,
      ),
    );
  }, []);

  const updateTaskReading = useCallback((taskId: string, instructionId: string, reading: string) => {
    setOperatorTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              instructions: t.instructions.map((ins) =>
                ins.id === instructionId ? { ...ins, reading } : ins,
              ),
            }
          : t,
      ),
    );
  }, []);

  const updateTaskStatus = useCallback(
    (taskId: string, status: OperatorTask["status"]) => {
      const task = operatorTasks.find((t) => t.id === taskId);
      if (!task) return;
      if (status === "IN_PROGRESS") {
        void runMutation(() => api.production.startOperation(task.batchId, task.id, {}), `Operation started`);
      } else if (status === "PAUSED") {
        void runMutation(() => api.production.pauseOperation(task.batchId, task.id), `Operation paused`);
      } else if (status === "DONE") {
        void runMutation(() => api.production.completeOperation(task.batchId, task.id, {}), `Operation completed`);
      }
    },
    [api, operatorTasks, runMutation],
  );

  // QA mutations
  const toggleQaCheckpoint = useCallback((qaId: string, checkpointId: string) => {
    setQaInspections((prev) =>
      prev.map((q) =>
        q.id === qaId
          ? {
              ...q,
              checkpoints: q.checkpoints.map((c) =>
                c.id === checkpointId ? { ...c, passed: c.passed === true ? false : true } : c,
              ),
            }
          : q,
      ),
    );
  }, []);

  const setQaDisposition = useCallback(
    (qaId: string, status: QaInspection["status"], notes: string) => {
      if (!requirePerm("signQa", "QA disposition")) return;
      const target = qaInspections.find((q) => q.id === qaId || q.batchId === qaId);
      if (!target) return;
      if (status === "RELEASED") {
        void runMutation(
          () =>
            api.production.qcReleaseBatch(target.batchId, {
              disposition: "RELEASE",
              notes: notes || undefined,
            }),
          `Batch ${target.batchId} QA released`,
        );
      } else if (status === "REJECTED") {
        if (target.id === target.batchId || target.checkpoints.length === 0) {
          void runMutation(
            () =>
              api.production.qcReleaseBatch(target.batchId, {
                disposition: "SCRAP",
                notes: notes || "Rejected at QA gate",
              }),
            `Batch ${target.batchId} rejected`,
          );
        } else {
          void runMutation(
            () =>
              api.production.inspectQcCheckpoint(target.batchId, target.id, {
                status: "FAILED",
                notes: notes || undefined,
                disposition: status,
              }),
            `QA disposition saved: ${status}`,
          );
        }
      } else {
        void runMutation(
          () =>
            api.production.qcReleaseBatch(target.batchId, {
              disposition: "QUARANTINE",
              notes: notes || `${status}`,
            }),
          `Batch ${target.batchId} placed on QA hold`,
        );
      }
    },
    [api, qaInspections, requirePerm, runMutation],
  );

  // Engineering / Specs
  const createSpec = useCallback(
    async (spec: EngineeringSpec, options?: { activate?: boolean }): Promise<{ id: string } | null> => {
      if (!requirePerm("editSpecs", "creating BOM specs")) return null;
      if (!spec.itemId) {
        toast.error("Select a finished product item for this BOM.");
        return null;
      }
      const validLines = spec.bom.filter(
        (l) => l.componentItemId && (Number(l.quantity ?? 0) > 0 || Number.parseFloat(l.qtyPerUnit) > 0),
      );
      if (validLines.length === 0) {
        toast.error("Add at least one component item with a positive quantity.");
        return null;
      }
      const codeBase = (spec.code || spec.name || "BOM")
        .toUpperCase()
        .replace(/[^A-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48);
      const code = codeBase || `BOM-${Date.now().toString(36).toUpperCase()}`;
      try {
        const created = await api.engineering.createBom({
          code,
          name: spec.name.trim(),
          description: spec.description?.trim() || null,
          itemId: spec.itemId,
          yieldQty: Math.max(1, Math.round(spec.yieldQty ?? 1)),
          notes: spec.notes?.trim() || null,
          activate: options?.activate ?? spec.status === "APPROVED",
          lines: validLines.map((l, idx) => {
            const qtyVal = Number(l.quantity ?? Number.parseFloat(l.qtyPerUnit));
            return {
              lineNumber: idx + 1,
              componentItemId: l.componentItemId!,
              unitId: l.unitId || null,
              quantity: Math.max(1, Math.round(qtyVal)),
              quantityDecimal: qtyVal,
              scrapBps: Math.max(0, Math.min(9999, Math.round(l.scrapBps ?? 0))),
              notes: l.notes?.trim() || null,
            };
          }),
        });
        toast.success(`Created BOM "${spec.name}".`);
        await refreshAll();
        return { id: String((created as { id?: string }).id ?? "") };
      } catch (err) {
        toast.error(extractApiErrorMessage(err, "Failed to create BOM."));
        return null;
      }
    },
    [api, refreshAll, requirePerm],
  );

  const updateSpec = useCallback(
    async (spec: EngineeringSpec, options?: { includeLines?: boolean }): Promise<boolean> => {
      if (!requirePerm("editSpecs", "updating BOM specs")) return false;
      const shouldSendLines =
        options?.includeLines ?? spec.status === "DRAFT";
      try {
        await api.engineering.updateBom(spec.id, {
          name: spec.name.trim(),
          description: spec.description?.trim() || null,
          yieldQty: Math.max(1, Math.round(spec.yieldQty ?? 1)),
          notes: spec.notes?.trim() || null,
          ...(shouldSendLines
            ? {
                lines: spec.bom
                  .filter((l) => l.componentItemId && Number(l.quantity ?? 0) > 0)
                  .map((l, idx) => {
                    const qtyVal = Number(l.quantity ?? 1);
                    return {
                      lineNumber: idx + 1,
                      componentItemId: l.componentItemId!,
                      unitId: l.unitId || null,
                      quantity: Math.max(1, Math.round(qtyVal)),
                      quantityDecimal: qtyVal,
                      scrapBps: Math.max(0, Math.min(9999, Math.round(l.scrapBps ?? 0))),
                      notes: l.notes?.trim() || null,
                    };
                  }),
              }
            : {}),
        });
        toast.success(`Updated spec ${spec.name}.`);
        await refreshAll();
        return true;
      } catch (err) {
        toast.error(extractApiErrorMessage(err, "Failed to update BOM."));
        return false;
      }
    },
    [api, refreshAll, requirePerm],
  );

  // Inventory & Expiry
  const receiveFactoryLot = useCallback(
    (lot: InventoryLot) => {
      if (!requirePerm("manageInventory", "receiving stock")) return;
      const locationId = lot.locationId || connectionRef.current.branchId;
      if (!lot.itemId || !locationId) {
        toast.error("Select a valid catalog item and location before receiving stock.");
        return;
      }
      void runMutation(
        () =>
          api.inventory.adjustStock({
            locationId,
            itemId: lot.itemId!,
            quantityDelta: lot.qtyOnHand,
            reason: `RECEIPT · Lot ${lot.id}`,
          }),
        `Lot ${lot.id} adjustment submitted`,
      );
    },
    [api, requirePerm, runMutation],
  );

  const adjustFactoryLotQty = useCallback(
    (lotId: string, delta: number) => {
      if (!requirePerm("manageInventory", "adjusting stock")) return;
      const lot = lots.find((l) => l.id === lotId);
      if (!lot) return;
      const locationId = lot.locationId || connectionRef.current.branchId;
      if (!lot.itemId || !locationId) {
        toast.error(`Cannot adjust lot ${lotId}: missing linked item or location ID.`);
        return;
      }
      void runMutation(
        () =>
          api.inventory.adjustStock({
            locationId,
            itemId: lot.itemId!,
            quantityDelta: delta,
            reason: `${delta >= 0 ? "COUNT_ADJUSTMENT" : "DAMAGE"} · Lot ${lot.id}`,
          }),
        `Stock adjusted for ${lot.material}`,
      );
    },
    [api, lots, requirePerm, runMutation],
  );

  const updateFactoryLotStatus = useCallback(
    (lotId: string, status: InventoryLot["status"]) => {
      if (status === "QUARANTINE") {
        if (!requirePerm("quarantineLot", "quarantining lots")) return;
        void runMutation(
          () => api.expiry.quarantineLot(lotId, { reason: "Quarantined from desktop MES" }),
          `Lot ${lotId} quarantined`,
        );
      }
    },
    [api, requirePerm, runMutation],
  );

  const quarantineLotCascade = useCallback(
    (_facility: "factory" | "bakery", lotId: string, reason: string) => {
      if (!requirePerm("quarantineLot", "lot quarantine")) return;
      void runMutation(
        () => api.expiry.quarantineLot(lotId, { reason }),
        `Lot ${lotId} quarantined`,
      );
    },
    [api, requirePerm, runMutation],
  );

  // Fulfillment / Governance
  const toggleFulfillmentCheck = useCallback((orderId: string, index: number) => {
    setFulfillments((prev) =>
      prev.map((f) =>
        f.id === orderId
          ? { ...f, checklist: f.checklist.map((c, i) => (i === index ? { ...c, checked: !c.checked } : c)) }
          : f,
      ),
    );
  }, []);

  const updateFulfillmentStatus = useCallback(
    (orderId: string, status: FulfillmentOrder["status"]) => {
      const apiStatus: "READY" | "COMPLETED" | "CANCELLED" | "IN_PROGRESS" =
        status === "READY"
          ? "READY"
          : status === "PICKED_UP"
            ? "COMPLETED"
            : status === "HOLD"
              ? "CANCELLED"
              : "IN_PROGRESS";
      void runMutation(
        () => api.fulfillments.transitionStatus(orderId, { status: apiStatus }),
        `Fulfillment ${orderId} updated`,
      );
    },
    [api, runMutation],
  );

  const decideApproval = useCallback(
    (id: string, decision: "APPROVED" | "REJECTED") => {
      if (!requirePerm("approveGovernance", "deciding approvals")) return;
      const target = approvals.find((a) => a.id === id);
      const entityType =
        target?.type === "LOT_OVERRIDE"
          ? "TRANSFER_REQUEST"
          : target?.type === "QA_DEVIATION"
            ? "WORK_ITEM_REVIEW"
            : "ATTENDANCE_APPROVAL";
      void runMutation(
        () =>
          api.managerApprovals.batchDecide({
            decisions: [{ entityType, entityId: id, decision: decision === "APPROVED" ? "APPROVE" : "REJECT" }],
          }),
        `Approval ${id} ${decision.toLowerCase()}`,
      );
    },
    [api, approvals, requirePerm, runMutation],
  );

  const toggleWorkflow = useCallback(
    (id: string) => {
      if (!requirePerm("approveGovernance", "managing workflows")) return;
      const wf = workflows.find((w) => w.id === id);
      if (!wf) return;
      void runMutation(
        () => (wf.enabled ? api.workflows.pauseSchedule(id) : api.workflows.resumeSchedule(id)),
        `Workflow ${wf.name} ${wf.enabled ? "paused" : "resumed"}`,
      );
    },
    [api, requirePerm, runMutation, workflows],
  );

  const saveFactorySettings = useCallback((next: FactorySettingsState) => {
    setFactorySettings(next);
    toast.success("Production numbering preferences saved");
  }, []);

  const saveFulfillmentPolicy = useCallback(
    async (patch: Partial<import("../types/scace").FulfillmentPolicySettings>) => {
      try {
        const res = (await api.fulfillments.updateSettings(patch as never)) as unknown as Record<
          string,
          unknown
        >;
        const routing = String(res.preorderProductionRouting ?? "AUTO_ON_SUBMIT");
        setFulfillmentPolicy({
          preorderProductionRouting:
            routing === "AUTO_AFTER_DEPOSIT" || routing === "MANUAL_PUSH"
              ? routing
              : "AUTO_ON_SUBMIT",
          requireFullPaymentForPickup:
            typeof res.requireFullPaymentForPickup === "boolean"
              ? res.requireFullPaymentForPickup
              : true,
        });
        toast.success("Updated preorder & pickup policy");
      } catch (err) {
        toast.error(extractApiErrorMessage(err, "Failed to update preorder & pickup policy."));
      }
    },
    [api],
  );

  const dispatchOrderToPickup = useCallback(
    async (orderId: string, notes?: string) => {
      if (!requirePerm("launchBatch", "dispatching orders to pickup")) return;
      await runMutation(
        () =>
          api.orderPlanning.completePreorderProduction(orderId, {
            notes: notes || "Production complete & dispatched to pickup",
          }),
        `Order dispatched — Ready for Pickup in POS`,
      );
    },
    [api, requirePerm, runMutation],
  );

  // Bakery mutations mapped to unified /api/v1/production + orders + inventory + delivery runs
  const updateBakeryOrderStatus = useCallback(
    (id: string, status: BakeryOrder["status"]) => {
      const order = bakeryOrders.find((o) => o.id === id);
      if (status === "DISPATCHED" || status === "READY_TO_LOAD") {
        if (order?.orderType === "PREORDER" || order?.orderType === "CUSTOM") {
          void dispatchOrderToPickup(id, "Bakery production complete");
        } else {
          setBakeryOrders((prev) => prev.filter((o) => o.id !== id));
          void runMutation(() => api.orders.fulfillB2bOrder(id, {}), `Order ${id} fulfilled`);
        }
      } else if (status === "QUEUED") {
        if (order?.orderType === "PREORDER" || order?.orderType === "CUSTOM") {
          void runMutation(
            () =>
              api.orderPlanning.schedulePreorderProduction(id, {
                autoAssignOperators: true,
              }),
            `Preorder ${order.orderNumber ?? id} queued for baking`,
          );
        } else {
          void runMutation(() => api.orders.confirmB2bOrder(id, {}), `Order ${id} confirmed`);
        }
      } else {
        setBakeryOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
      }
    },
    [api, bakeryOrders, dispatchOrderToPickup, runMutation],
  );

  const addBakeryOrderLineItem = useCallback(
    (_orderId: string, _item: Omit<BakeryOrderLineItem, "id" | "status" | "batchId" | "allergens"> & { allergens?: string[] }) => {
      toast.info("Order line additions are managed in Scace ERP Orders.");
      return null;
    },
    [],
  );

  const updateBakeryOrderLineItem = useCallback(
    (
      _orderId: string,
      _lineItemId: string,
      _patch: Partial<Pick<BakeryOrderLineItem, "name" | "subtitle" | "recipeId" | "qty" | "unit" | "targetStation">>,
    ) => {
      toast.info("Order line updates are managed in Scace ERP Orders.");
    },
    [],
  );

  const removeBakeryOrderLineItem = useCallback((_orderId: string, _lineItemId: string) => {
    toast.info("Order line removals are managed in Scace ERP Orders.");
  }, []);

  const queueOrderLineItem = useCallback(
    (orderId: string, lineItemId: string, priority: "STANDARD" | "RUSH") => {
      if (!requirePerm("launchBatch", "queuing bake batches")) return null;
      const order = bakeryOrders.find((o) => o.id === orderId);
      const line = order?.lineItems.find((li) => li.id === lineItemId);
      if (!order || !line) return null;
      if (order.orderType === "PREORDER" || order.orderType === "CUSTOM") {
        void runMutation(
          () =>
            api.orderPlanning.schedulePreorderProduction(orderId, {
              autoAssignOperators: true,
              notes: `Queued from Bakery (${priority}): ${line.name}`,
            }),
          `Scheduled ${order.orderNumber ?? line.name} with custom add-ons`,
        );
        return null;
      }
      const locationId = connectionRef.current.branchId;
      if (!locationId) {
        toast.error("Select an active location before queuing a bake batch.");
        return null;
      }
      void runMutation(
        () =>
          api.production.createBatch({
            locationId,
            name: line.name,
            metadata: { orderId, lineItemId },
            plannedOutputQty: Math.max(1, line.qty),
            priority: priority === "RUSH" ? "URGENT" : "NORMAL",
          }),
        `Queued ${line.name} for production`,
      );
      return null;
    },
    [api, bakeryOrders, requirePerm, runMutation],
  );

  const queueAllOrderLineItems = useCallback(
    (orderId: string, priority: "STANDARD" | "RUSH") => {
      const order = bakeryOrders.find((o) => o.id === orderId);
      if (!order) return 0;
      if (order.orderType === "PREORDER" || order.orderType === "CUSTOM") {
        void runMutation(
          () =>
            api.orderPlanning.schedulePreorderProduction(orderId, {
              autoAssignOperators: true,
              notes: `Queued all lines from Bakery (${priority})`,
            }),
          `Scheduled all items for ${order.orderNumber ?? order.id}`,
        );
        return order.lineItems.length;
      }
      order.lineItems.forEach((li) => {
        void queueOrderLineItem(orderId, li.id, priority);
      });
      return order.lineItems.length;
    },
    [api, bakeryOrders, queueOrderLineItem, runMutation],
  );

  const createBakeryBatch = useCallback(
    (payload: {
      recipeId: string;
      station: string;
      baker: string;
      wave: BakeryBatch["wave"];
      yieldTarget: number;
      flourLot: string;
      priority?: "STANDARD" | "RUSH";
      productTemplate?: BakeryProductTemplate;
      taskAssignments?: BatchTaskAssignmentDraft[];
    }): BakeryBatch => {
      const recipe = bakeryRecipes.find((r) => r.id === payload.recipeId);
      const tempId = formatBakeryBatchId(bakerySettings, { recipe, wave: payload.wave });
      const locationId = connectionRef.current.branchId;
      if (!locationId) {
        toast.error("Select an active location before launching a bake batch.");
      } else {
        void runMutation(
          () =>
            api.production.createBatch({
              locationId,
              name: recipe?.name ?? "Bake Batch",
              ...(recipe?.id && recipe.id !== "—" ? { bomId: recipe.id } : {}),
              ...(payload.taskAssignments?.length ? { taskAssignments: payload.taskAssignments } : {}),
              plannedOutputQty: Math.max(1, payload.yieldTarget),
              priority: payload.priority === "RUSH" ? "URGENT" : "NORMAL",
              metadata: {
                wave: payload.wave,
                station: payload.station,
                baker: payload.baker,
                flourLot: payload.flourLot,
              },
              notes: `Wave: ${payload.wave} · Station: ${payload.station}`,
            }),
          `Bake batch submitted`,
          true,
          `${payload.yieldTarget}× ${recipe?.name ?? "Bake Batch"}`,
        );
      }
      return {
        id: tempId,
        recipeId: payload.recipeId,
        source: "STANDING",
        product: recipe?.name ?? "Bake Batch",
        station: payload.station,
        baker: payload.baker,
        wave: payload.wave,
        window: "Scheduled",
        priority: payload.priority ?? "STANDARD",
        stage: "QUEUED",
        tempC: 0,
        targetTempC: recipe?.bakeTempC ?? 230,
        steamPct: 0,
        steamPulseSec: recipe?.steamSeconds ?? 0,
        hydrationPct: recipe?.hydrationPct ?? 0,
        doughWeightKg: payload.yieldTarget,
        yieldDone: 0,
        yieldTarget: payload.yieldTarget,
        unitLabel: recipe?.yieldUnit ?? "pcs",
        flourLot: payload.flourLot,
        bestBefore: new Date().toISOString().slice(0, 10),
        ph: 0,
        elapsedMinutes: 0,
        totalMinutes: recipe?.bakeMinutes ?? 30,
        coldRetardLabel: "",
        status: "QUEUED",
        allergens: recipe?.allergens ?? [],
        curve: [],
        stageLog: [],
        manifest: [],
        events: [],
      };
    },
    [api, bakeryRecipes, bakerySettings, formatBakeryBatchId, runMutation],
  );

  const startBakeryBatch = useCallback(
    (batchId: string) => {
      void runMutation(() => api.production.startBatch(batchId), `Batch ${batchId} started`);
    },
    [api, runMutation],
  );

  const startBulkFermentation = useCallback(
    (batchId: string) => {
      void runMutation(() => api.production.releaseBatch(batchId, {}), `Batch ${batchId} released`);
    },
    [api, runMutation],
  );

  const logDamperVent = useCallback((batchId: string) => {
    setBakeryBatches((prev) => prev.map((b) => (b.id === batchId ? { ...b, damperVented: true } : b)));
    toast.success(`Damper vent logged on ${batchId}`);
  }, []);

  const setBakeryBatchTemplate = useCallback((batchId: string, template: BakeryProductTemplate) => {
    setBakeryBatches((prev) => prev.map((b) => (b.id === batchId ? { ...b, productTemplate: template } : b)));
  }, []);

  const updateBakeryBatchStage = useCallback(
    (batchId: string, stageIndex: number, patch: { reading?: string; status?: "DONE" | "ACTIVE" | "QUEUED" | "PENDING" }) => {
      setBakeryBatches((prev) =>
        prev.map((b) =>
          b.id === batchId
            ? { ...b, stageLog: b.stageLog.map((s, i) => (i === stageIndex ? { ...s, ...patch } : s)) }
            : b,
        ),
      );
    },
    [],
  );

  const verifyBakeryManifestItem = useCallback(
    (batchId: string, index: number, patch: { checked?: boolean; actualLotId?: string; actualQty?: number }) => {
      setBakeryBatches((prev) =>
        prev.map((b) =>
          b.id === batchId
            ? { ...b, manifest: b.manifest.map((m, i) => (i === index ? { ...m, ...patch } : m)) }
            : b,
        ),
      );
    },
    [],
  );

  const updateBakeryFinalCheck = useCallback((batchId: string, patch: Partial<BakeryFinalCheck>) => {
    setBakeryBatches((prev) =>
      prev.map((b) =>
        b.id === batchId ? { ...b, finalCheck: { ...(b.finalCheck ?? { holdingMode: "AMBIENT", bestBefore: "" }), ...patch } } : b,
      ),
    );
  }, []);

  const pauseBakeryBatch = useCallback((batchId: string, reason?: string) => {
    setBakeryBatches((prev) => prev.map((b) => (b.id === batchId ? { ...b, status: "PAUSED", pausedReason: reason } : b)));
    toast.info(`Batch ${batchId} paused`);
  }, []);

  const resumeBakeryBatch = useCallback(
    (batchId: string) => {
      void runMutation(() => api.production.startBatch(batchId), `Batch ${batchId} resumed`);
    },
    [api, runMutation],
  );

  const cancelBakeryBatch = useCallback(
    (batchId: string, reason: string) => {
      void runMutation(() => api.production.cancelBatch(batchId, { reason }), `Batch ${batchId} cancelled`);
    },
    [api, runMutation],
  );

  const duplicateBakeryBatch = useCallback(
    (batchId: string) => {
      const b = bakeryBatches.find((x) => x.id === batchId);
      if (!b) return null;
      return createBakeryBatch({
        recipeId: b.recipeId,
        station: b.station,
        baker: b.baker,
        wave: b.wave,
        yieldTarget: b.yieldTarget,
        flourLot: b.flourLot,
        priority: b.priority,
      });
    },
    [bakeryBatches, createBakeryBatch],
  );

  const splitBakeryBatch = useCallback(
    (batchId: string, splitQty: number, station?: string) => {
      const b = bakeryBatches.find((x) => x.id === batchId);
      if (!b) return null;
      return createBakeryBatch({
        recipeId: b.recipeId,
        station: station ?? b.station,
        baker: b.baker,
        wave: b.wave,
        yieldTarget: splitQty,
        flourLot: b.flourLot,
        priority: b.priority,
      });
    },
    [bakeryBatches, createBakeryBatch],
  );

  const logBakeryScrapRework = useCallback(
    (batchId: string, entry: Omit<ScrapReworkEntry, "id" | "timestamp" | "loggedBy">) => {
      logFactoryScrapRework(batchId, entry);
    },
    [logFactoryScrapRework],
  );

  const updateBakeryBatchCostParams = useCallback(
    (batchId: string, patch: Partial<Pick<BakeryBatch, "laborMinutes" | "laborRatePerHour" | "overheadCost">>) => {
      updateFactoryBatchCostParams(batchId, patch);
    },
    [updateFactoryBatchCostParams],
  );

  const unloadBatchToQa = useCallback(
    (batchId: string, expiresAt?: string) => {
      const isoExpiry = expiresAt ? new Date(`${expiresAt}T23:59:59.000Z`).toISOString() : undefined;
      void runMutation(
        () => api.production.completeBatch(batchId, isoExpiry ? { expiresAt: isoExpiry } : {}),
        `Batch ${batchId} sent to QA`,
        true,
        batchId,
        { batchId, retryFn: () => unloadBatchToQa(batchId, expiresAt) },
      );
    },
    [api, runMutation],
  );

  const setBakeryQaDisposition = useCallback(
    (qaId: string, status: BakeryQaCheck["status"], notes: string) => {
      if (!requirePerm("signQa", "QA disposition")) return;
      const target = bakeryQa.find((q) => q.id === qaId || q.batchId === qaId);
      if (!target) return;
      if (status === "RELEASED") {
        void runMutation(
          () => api.production.qcReleaseBatch(target.batchId, { disposition: "RELEASE", notes: notes || undefined }),
          `Batch ${target.batchId} QA released`,
        );
      } else if (target.id === target.batchId || target.checks.length === 0) {
        void runMutation(
          () =>
            api.production.qcReleaseBatch(target.batchId, {
              disposition: status === "REJECTED" ? "SCRAP" : "QUARANTINE",
              notes: notes || `QA disposition: ${status}`,
            }),
          `QA disposition saved: ${status}`,
        );
      } else {
        void runMutation(
          () =>
            api.production.inspectQcCheckpoint(target.batchId, target.id, {
              status: "FAILED",
              notes: notes || undefined,
              disposition: status,
            }),
          `QA disposition saved: ${status}`,
        );
      }
    },
    [api, bakeryQa, requirePerm, runMutation],
  );

  const toggleBakeryQaCheck = useCallback((qaId: string, checkId: string) => {
    setBakeryQa((prev) =>
      prev.map((q) =>
        q.id === qaId
          ? { ...q, checks: q.checks.map((c) => (c.id === checkId ? { ...c, passed: c.passed === true ? false : true } : c)) }
          : q,
      ),
    );
  }, []);

  const createBakeryRecipe = useCallback(
    async (
      recipe: Omit<BakeryRecipe, "recentBatches" | "revision" | "updatedAt" | "updatedBy">,
      options?: { activate?: boolean },
    ): Promise<{ id: string } | null> => {
      if (!requirePerm("editSpecs", "creating recipes")) return null;
      if (!recipe.itemId) {
        toast.error("Select the finished product item this recipe produces.");
        return null;
      }
      const validLines = recipe.ingredients.filter(
        (ing) => ing.componentItemId && Number(ing.weightKg) > 0,
      );
      if (validLines.length === 0) {
        toast.error("Add at least one ingredient from inventory with a quantity greater than 0.");
        return null;
      }
      const codeBase = (recipe.code || recipe.name || "RECIPE")
        .toUpperCase()
        .replace(/[^A-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48);
      const code = codeBase || `RCP-${Date.now().toString(36).toUpperCase()}`;
      try {
        const created = await api.engineering.createBom({
          code,
          name: recipe.name.trim(),
          description: recipe.subtitle?.trim() || null,
          itemId: recipe.itemId,
          yieldQty: Math.max(1, Math.round(recipe.defaultYield || 1)),
          notes: recipe.notes?.trim() || null,
          activate: options?.activate ?? recipe.status === "ACTIVE",
          lines: validLines.map((ing, idx) => ({
            lineNumber: idx + 1,
            componentItemId: ing.componentItemId!,
            unitId: ing.unitId || null,
            quantity: Math.max(1, Math.round(ing.weightKg)),
            quantityDecimal: ing.weightKg,
            scrapBps: Math.max(0, Math.min(9999, Math.round(ing.scrapBps ?? 0))),
            notes: ing.notes?.trim() || null,
          })),
        });
        toast.success(`Recipe "${recipe.name}" saved.`);
        await refreshAll();
        return { id: String((created as { id?: string }).id ?? "") };
      } catch (err) {
        toast.error(extractApiErrorMessage(err, "Failed to save recipe."));
        return null;
      }
    },
    [api, refreshAll, requirePerm],
  );

  const updateBakeryRecipe = useCallback(
    async (recipe: BakeryRecipe, options?: { includeLines?: boolean }): Promise<boolean> => {
      if (!requirePerm("editSpecs", "updating recipes")) return false;
      const shouldSendLines =
        options?.includeLines ?? recipe.status === "DRAFT";
      try {
        await api.engineering.updateBom(recipe.id, {
          name: recipe.name.trim(),
          description: recipe.subtitle?.trim() || null,
          yieldQty: Math.max(1, Math.round(recipe.defaultYield || 1)),
          notes: recipe.notes?.trim() || null,
          ...(shouldSendLines
            ? {
                lines: recipe.ingredients
                  .filter((ing) => ing.componentItemId && Number(ing.weightKg) > 0)
                  .map((ing, idx) => ({
                    lineNumber: idx + 1,
                    componentItemId: ing.componentItemId!,
                    unitId: ing.unitId || null,
                    quantity: Math.max(1, Math.round(ing.weightKg)),
                    quantityDecimal: ing.weightKg,
                    scrapBps: Math.max(0, Math.min(9999, Math.round(ing.scrapBps ?? 0))),
                    notes: ing.notes?.trim() || null,
                  })),
              }
            : {}),
        });
        toast.success(`Recipe "${recipe.name}" updated.`);
        await refreshAll();
        return true;
      } catch (err) {
        toast.error(extractApiErrorMessage(err, "Failed to update recipe."));
        return false;
      }
    },
    [api, refreshAll, requirePerm],
  );

  const receiveBakeryLot = useCallback(
    (lot: BakeryIngredientLot) => {
      if (!requirePerm("manageInventory", "receiving lots")) return;
      const locationId = lot.locationId || connectionRef.current.branchId;
      if (!lot.itemId || !locationId) {
        toast.error("Select a valid linked ingredient item and location before receiving stock.");
        return;
      }
      void runMutation(
        () =>
          api.inventory.adjustStock({
            locationId,
            itemId: lot.itemId!,
            quantityDelta: lot.qtyOnHand,
            reason: `RECEIPT · Lot ${lot.id}`,
          }),
        `Lot ${lot.id} received`,
      );
    },
    [api, requirePerm, runMutation],
  );

  const adjustBakeryLotQty = useCallback(
    (lotId: string, delta: number) => {
      adjustFactoryLotQty(lotId, delta);
    },
    [adjustFactoryLotQty],
  );

  const updateBakeryLotStatus = useCallback(
    (lotId: string, status: BakeryIngredientLot["status"]) => {
      if (status === "QUARANTINE") {
        quarantineLotCascade("bakery", lotId, "Quarantined from bakery MES");
      }
    },
    [quarantineLotCascade],
  );

  const updateBakeryRouteOrderStatus = useCallback(
    (routeId: string, orderId: string, status: "LOADED" | "PACKING" | "DELIVERED") => {
      setBakeryRoutes((prev) =>
        prev.map((r) =>
          r.id === routeId
            ? { ...r, orders: r.orders.map((o) => (o.orderId === orderId ? { ...o, status } : o)) }
            : r,
        ),
      );
    },
    [],
  );

  const adjustRouteCrates = useCallback((routeId: string, delta: number) => {
    setBakeryRoutes((prev) =>
      prev.map((r) =>
        r.id === routeId ? { ...r, cratesLoaded: Math.max(0, Math.min(r.cratesTotal, r.cratesLoaded + delta)) } : r,
      ),
    );
  }, []);

  const dispatchBakeryRoute = useCallback(
    (routeId: string) => {
      if (!requirePerm("dispatch", "dispatching routes")) return;
      void runMutation(() => api.deliveryRuns.dispatchRun(routeId, {}), `Route ${routeId} dispatched`);
    },
    [api, requirePerm, runMutation],
  );

  const saveBakerySettings = useCallback((next: BakerySettingsState) => {
    setBakerySettings(next);
    toast.success("Bakery numbering preferences saved");
  }, []);

  return (
    <ScaceContext.Provider
      value={{
        connection,
        user,
        organizations,
        locations,
        isAuthenticated,
        isDeviceProvisioned,
        deviceContext,
        authChecked,
        isLoadingData,
        syncError,
        sectionErrors,
        lastSyncedAt,
        pendingDeepLink,
        nav,
        commandOpen,
        setCommandOpen,
        navigate,
        switchFacility,
        selectOrganization,
        refreshOrganizations,
        setBranch,
        setUserRole,
        updateConnection,
        configureApiBaseUrl,
        testHealth,
        provisionDevice,
        checkInWithPin,
        unpairDevice,
        startPasswordOtp,
        resendPasswordOtp,
        verifyPasswordOtp,
        authPortalUrl,
        oauthBusy,
        oauthError,
        startWebOAuth,
        signInUser,
        signOut,
        refreshAll,
        resetDemoData,
        api,
        catalogItems,
        units,
        unitConversions,
        factoryOrders,
        factoryBatches,
        operatorTasks,
        qaInspections,
        specs,
        lots,
        fulfillments,
        approvals,
        workflows,
        factorySettings,
        bakeryOrders,
        bakeryBatches,
        bakeryRecipes,
        bakeryQa,
        bakeryOvens,
        bakeryLots,
        bakeryRoutes,
        bakerySettings,
        fulfillmentPolicy,
        saveFulfillmentPolicy,
        dispatchOrderToPickup,
        expiryPolicy,
        expiryAlerts,
        expiryLotBuckets,
        inAppNotifications,
        unreadNotificationsCount,
        runExpiryScan,
        shortageBlock,
        clearShortageBlock,
        taskBlock,
        clearTaskBlock,
        taskRefreshTick,
        bumpTaskRefreshTick,
        updateExpiryEnforcementMode,
        markNotificationRead,
        markAllNotificationsRead,
        updateFactoryOrderStatus,
        toggleFactoryOrderGate,
        addFactoryOrderLineItem,
        updateFactoryOrderLineItem,
        removeFactoryOrderLineItem,
        createFactoryBatch,
        assignBatchOperator,
        updateBatchStatus,
        updateFactoryBatchProgress,
        logFactoryScrapRework,
        updateFactoryBatchCostParams,
        unloadFactoryBatchToQa,
        toggleTaskInstruction,
        updateTaskReading,
        updateTaskStatus,
        toggleQaCheckpoint,
        setQaDisposition,
        createSpec,
        updateSpec,
        receiveFactoryLot,
        adjustFactoryLotQty,
        updateFactoryLotStatus,
        toggleFulfillmentCheck,
        updateFulfillmentStatus,
        decideApproval,
        toggleWorkflow,
        saveFactorySettings,
        formatFactoryBatchPreview,
        quarantineLotCascade,
        updateBakeryOrderStatus,
        addBakeryOrderLineItem,
        updateBakeryOrderLineItem,
        removeBakeryOrderLineItem,
        queueOrderLineItem,
        queueAllOrderLineItems,
        formatBakeryBatchId,
        createBakeryBatch,
        startBakeryBatch,
        startBulkFermentation,
        logDamperVent,
        setBakeryBatchTemplate,
        updateBakeryBatchStage,
        verifyBakeryManifestItem,
        updateBakeryFinalCheck,
        pauseBakeryBatch,
        resumeBakeryBatch,
        cancelBakeryBatch,
        duplicateBakeryBatch,
        splitBakeryBatch,
        logBakeryScrapRework,
        updateBakeryBatchCostParams,
        unloadBatchToQa,
        setBakeryQaDisposition,
        toggleBakeryQaCheck,
        createBakeryRecipe,
        updateBakeryRecipe,
        receiveBakeryLot,
        adjustBakeryLotQty,
        updateBakeryLotStatus,
        updateBakeryRouteOrderStatus,
        adjustRouteCrates,
        dispatchBakeryRoute,
        saveBakerySettings,
      }}
    >
      {children}
    </ScaceContext.Provider>
  );
}

export function useScace(): ScaceContextValue {
  const ctx = useContext(ScaceContext);
  if (!ctx) {
    throw new Error("useScace must be used within ScaceProvider");
  }
  return ctx;
}
