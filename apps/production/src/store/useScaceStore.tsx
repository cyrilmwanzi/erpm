import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import {
  BRANCH_OPTIONS,
  INITIAL_APPROVALS,
  INITIAL_BAKERY_BATCHES,
  INITIAL_BAKERY_LOTS,
  INITIAL_BAKERY_ORDERS,
  INITIAL_BAKERY_OVENS,
  INITIAL_BAKERY_QA,
  INITIAL_BAKERY_RECIPES,
  INITIAL_BAKERY_ROUTES,
  INITIAL_BAKERY_SETTINGS,
  INITIAL_CONNECTION,
  INITIAL_FACTORY_BATCHES,
  INITIAL_FACTORY_ORDERS,
  INITIAL_FACTORY_SETTINGS,
  INITIAL_FULFILLMENT,
  INITIAL_LOTS,
  INITIAL_OPERATOR_TASKS,
  INITIAL_QA_INSPECTIONS,
  INITIAL_SPECS,
  INITIAL_USER_BAKERY,
  INITIAL_USER_FACTORY,
  INITIAL_WORKFLOWS,
} from "@/src/data/mockData";
import { createScaceApiClient } from "@/src/lib/scaceApi";
import { hashToNav, navToHash } from "@/src/lib/routing";
import { getRolePermissions, inferRoleKeyFromTitle, ROLE_DEFINITIONS } from "@/src/lib/permissions";
import type {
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
  ShortageOverrideLog,
  WorkflowRule,
} from "@/src/types/scace";
import { checkBakeryItemMaterials, checkFactoryItemMaterials } from "@/src/lib/materialCheck";
import {
  PRODUCT_TEMPLATES,
  formatBakeryBatchCode,
  inferProductTemplate,
  resolveEffectiveSequence,
  scaleQtyString,
  toISOShortDate,
} from "@/src/lib/bakeryBatchUtils";

const STORAGE_KEY = "scace_production_state_v3";

function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function addDaysISO(days: number): string {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

interface PersistedState {
  connection: ConnectionConfig;
  user: SessionUser;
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
}

const DEFAULT_PERSISTED: PersistedState = {
  connection: INITIAL_CONNECTION,
  user: INITIAL_USER_FACTORY,
  factoryOrders: INITIAL_FACTORY_ORDERS,
  factoryBatches: INITIAL_FACTORY_BATCHES,
  operatorTasks: INITIAL_OPERATOR_TASKS,
  qaInspections: INITIAL_QA_INSPECTIONS,
  specs: INITIAL_SPECS,
  lots: INITIAL_LOTS,
  fulfillments: INITIAL_FULFILLMENT,
  approvals: INITIAL_APPROVALS,
  workflows: INITIAL_WORKFLOWS,
  factorySettings: INITIAL_FACTORY_SETTINGS,
  bakeryOrders: INITIAL_BAKERY_ORDERS,
  bakeryBatches: INITIAL_BAKERY_BATCHES,
  bakeryRecipes: INITIAL_BAKERY_RECIPES,
  bakeryQa: INITIAL_BAKERY_QA,
  bakeryOvens: INITIAL_BAKERY_OVENS,
  bakeryLots: INITIAL_BAKERY_LOTS,
  bakeryRoutes: INITIAL_BAKERY_ROUTES,
  bakerySettings: INITIAL_BAKERY_SETTINGS,
};

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PERSISTED;
    const merged: PersistedState = { ...DEFAULT_PERSISTED, ...JSON.parse(raw) };

    // Backfill newly introduced Vanilla Cake recipe & matching pastry lots without wiping user edits
    const hadVanillaRecipe = merged.bakeryRecipes.some((r) => r.id === "RCP-CAK-06");
    if (!hadVanillaRecipe) {
      const seedVanilla = INITIAL_BAKERY_RECIPES.find((r) => r.id === "RCP-CAK-06");
      if (seedVanilla) merged.bakeryRecipes = [...merged.bakeryRecipes, seedVanilla];
    }
    const existingLotIds = new Set(merged.bakeryLots.map((l) => l.id));
    const missingLots = INITIAL_BAKERY_LOTS.filter((l) => !existingLotIds.has(l.id));
    if (missingLots.length > 0) {
      merged.bakeryLots = [...merged.bakeryLots, ...missingLots];
    }
    if (!hadVanillaRecipe) {
      const seedOrder = INITIAL_BAKERY_ORDERS.find((o) => o.id === "BKO-4406");
      const seedVanillaItem = seedOrder?.lineItems.find((li) => li.id === "li-5");
      if (seedVanillaItem) {
        merged.bakeryOrders = merged.bakeryOrders.map((o) => {
          if (o.id !== "BKO-4406" || o.lineItems.some((li) => li.id === "li-5")) return o;
          const nextItems = [seedVanillaItem, ...o.lineItems];
          return {
            ...o,
            lineItems: nextItems,
            itemCount: nextItems.length,
            totalUnits: nextItems.reduce((sum, li) => sum + li.qty, 0),
          };
        });
      }
    }

    // Backfill FactoryOrder.lineItems on pre-existing persisted state
    merged.factoryOrders = merged.factoryOrders.map((o) => {
      if (o.lineItems && o.lineItems.length > 0) return o;
      const seed = INITIAL_FACTORY_ORDERS.find((s) => s.id === o.id);
      if (seed?.lineItems) return { ...o, lineItems: seed.lineItems };
      return {
        ...o,
        lineItems: [
          {
            id: `fli-${o.id}`,
            specId: o.specId,
            name: o.product,
            subtitle: `Spec ${o.specId}`,
            qty: o.qty,
            unit: o.unit,
            targetStation: "Line A-04 · Cell 1",
            status: "NOT_QUEUED",
          },
        ],
      };
    });

    // Backfill unitCost on existing lots without wiping user edits
    merged.lots = merged.lots.map((l) => {
      if (typeof l.unitCost === "number") return l;
      const seed = INITIAL_LOTS.find((s) => s.id === l.id);
      return seed?.unitCost !== undefined ? { ...l, unitCost: seed.unitCost } : l;
    });
    merged.bakeryLots = merged.bakeryLots.map((l) => {
      if (typeof l.unitCost === "number") return l;
      const seed = INITIAL_BAKERY_LOTS.find((s) => s.id === l.id);
      return seed?.unitCost !== undefined ? { ...l, unitCost: seed.unitCost } : l;
    });
    // Backfill initial scrap/rework & costing samples on untouched seed batches
    merged.factoryBatches = merged.factoryBatches.map((b) => {
      if (b.scrapRework || b.laborMinutes !== undefined) return b;
      const seed = INITIAL_FACTORY_BATCHES.find((s) => s.id === b.id);
      if (!seed?.scrapRework && seed?.laborMinutes === undefined) return b;
      return {
        ...b,
        laborMinutes: seed.laborMinutes,
        laborRatePerHour: seed.laborRatePerHour,
        overheadCost: seed.overheadCost,
        scrapRework: seed.scrapRework,
      };
    });
    merged.bakeryBatches = merged.bakeryBatches.map((b) => {
      if (b.scrapRework || b.laborMinutes !== undefined) return b;
      const seed = INITIAL_BAKERY_BATCHES.find((s) => s.id === b.id);
      if (!seed?.scrapRework && seed?.laborMinutes === undefined) return b;
      return {
        ...b,
        laborMinutes: seed.laborMinutes,
        laborRatePerHour: seed.laborRatePerHour,
        overheadCost: seed.overheadCost,
        scrapRework: seed.scrapRework,
      };
    });

    // Backfill newly added BakerySettingsState fields without wiping user edits
    merged.bakerySettings = {
      ...INITIAL_BAKERY_SETTINGS,
      ...merged.bakerySettings,
    };

    return merged;
  } catch {
    return DEFAULT_PERSISTED;
  }
}

interface ScaceContextValue extends PersistedState {
  nav: NavState;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  navigate: (route: RouteId, entityId?: string) => void;
  switchFacility: (mode: FacilityMode, goHome?: boolean) => void;
  setBranch: (branchId: string) => void;
  setUserRole: (roleKey: RoleKey) => void;
  updateConnection: (patch: Partial<ConnectionConfig>) => void;
  signInUser: (user: Partial<SessionUser>) => void;
  resetDemoData: () => void;
  api: ReturnType<typeof createScaceApiClient>;

  // Factory mutations (full parity with Bakery)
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
  unloadFactoryBatchToQa: (batchId: string) => void;
  toggleTaskInstruction: (taskId: string, instructionId: string) => void;
  updateTaskReading: (taskId: string, instructionId: string, reading: string) => void;
  updateTaskStatus: (taskId: string, status: OperatorTask["status"]) => void;
  toggleQaCheckpoint: (qaId: string, checkpointId: string) => void;
  setQaDisposition: (qaId: string, status: QaInspection["status"], notes: string, inspector?: string) => void;
  createSpec: (spec: EngineeringSpec) => void;
  updateSpec: (spec: EngineeringSpec) => void;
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

  // Bakery mutations (Full 16-screen logic)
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
  unloadBatchToQa: (batchId: string) => void;
  setBakeryQaDisposition: (qaId: string, status: BakeryQaCheck["status"], notes: string, inspector?: string) => void;
  toggleBakeryQaCheck: (qaId: string, checkId: string) => void;
  createBakeryRecipe: (recipe: Omit<BakeryRecipe, "recentBatches" | "revision" | "updatedAt" | "updatedBy">) => void;
  updateBakeryRecipe: (recipe: BakeryRecipe) => void;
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
  const [state, setState] = useState<PersistedState>(() => {
    const loaded = loadState();
    if (!loaded.user.roleKey) {
      loaded.user = { ...loaded.user, roleKey: inferRoleKeyFromTitle(loaded.user.role) };
    }
    return loaded;
  });
  const [nav, setNav] = useState<NavState>(() => {
    if (typeof window !== "undefined") {
      return hashToNav(window.location.hash) ?? { route: "f-command" };
    }
    return { route: "f-command" };
  });
  const [commandOpen, setCommandOpen] = useState(false);

  const api = createScaceApiClient(() => state.connection);

  // Sync facility mode to initial hash route on boot
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromHash = () => {
      const parsed = hashToNav(window.location.hash);
      if (!parsed) return;
      setNav(parsed);
      if (parsed.route.startsWith("b-")) {
        setState((prev) =>
          prev.connection.facilityMode === "bakery"
            ? prev
            : {
                ...prev,
                connection: {
                  ...prev.connection,
                  facilityMode: "bakery",
                  orgId: "ORG-SCACE-BAK-01",
                  branchId: "BAK-NYC-01",
                  branchName: "Brooklyn Hearth",
                  baseUrl: "https://api.scace.io/v4/bakery",
                },
                user: { ...INITIAL_USER_BAKERY, roleKey: prev.user.roleKey ?? "SUPERVISOR" },
              },
        );
      } else if (parsed.route.startsWith("f-")) {
        setState((prev) =>
          prev.connection.facilityMode === "factory"
            ? prev
            : {
                ...prev,
                connection: {
                  ...prev.connection,
                  facilityMode: "factory",
                  orgId: "ORG-SCACE-MFG-01",
                  branchId: "BR-NYC-01",
                  branchName: "Newark Plant",
                  baseUrl: "https://api.scace.io/v4/production",
                },
                user: { ...INITIAL_USER_FACTORY, roleKey: prev.user.roleKey ?? "SUPERVISOR" },
              },
        );
      }
    };
    window.addEventListener("hashchange", syncFromHash);
    // Ensure initial hash is written cleanly if empty
    if (!window.location.hash) {
      window.history.replaceState(null, "", navToHash(nav));
    }
    return () => window.removeEventListener("hashchange", syncFromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted preview browsers
    }
  }, [state]);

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

  const navigate = useCallback((route: RouteId, entityId?: string) => {
    const nextNav: NavState = { route, entityId };
    setNav(nextNav);
    if (typeof window !== "undefined") {
      const targetHash = navToHash(nextNav);
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    }
    if (route.startsWith("b-")) {
      setState((prev) =>
        prev.connection.facilityMode === "bakery"
          ? prev
          : {
              ...prev,
              connection: {
                ...prev.connection,
                facilityMode: "bakery",
                orgId: "ORG-SCACE-BAK-01",
                branchId: "BAK-NYC-01",
                branchName: "Brooklyn Hearth",
                baseUrl: "https://api.scace.io/v4/bakery",
              },
              user: { ...INITIAL_USER_BAKERY, roleKey: prev.user.roleKey ?? "SUPERVISOR" },
            },
      );
    } else if (route.startsWith("f-")) {
      setState((prev) =>
        prev.connection.facilityMode === "factory"
          ? prev
          : {
              ...prev,
              connection: {
                ...prev.connection,
                facilityMode: "factory",
                orgId: "ORG-SCACE-MFG-01",
                branchId: "BR-NYC-01",
                branchName: "Newark Plant",
                baseUrl: "https://api.scace.io/v4/production",
              },
              user: { ...INITIAL_USER_FACTORY, roleKey: prev.user.roleKey ?? "SUPERVISOR" },
            },
      );
    }
  }, []);

  const switchFacility = useCallback((mode: FacilityMode, goHome = true) => {
    const branch = BRANCH_OPTIONS[mode][0];
    setState((prev) => ({
      ...prev,
      connection: {
        ...prev.connection,
        facilityMode: mode,
        orgId: branch.orgId,
        branchId: branch.id,
        branchName: branch.name,
        baseUrl: mode === "bakery" ? "https://api.scace.io/v4/bakery" : "https://api.scace.io/v4/production",
      },
      user: {
        ...(mode === "bakery" ? INITIAL_USER_BAKERY : INITIAL_USER_FACTORY),
        roleKey: prev.user.roleKey ?? "SUPERVISOR",
      },
    }));
    if (goHome) {
      const nextNav: NavState = { route: mode === "bakery" ? "b-command" : "f-command" };
      setNav(nextNav);
      if (typeof window !== "undefined") {
        window.location.hash = navToHash(nextNav);
      }
    }
    toast.success(`Switched to ${mode === "bakery" ? "Scace Bakery (Brooklyn Hearth)" : "Scace Production (Newark Plant)"}`);
  }, []);

  const setBranch = useCallback((branchId: string) => {
    setState((prev) => {
      const list = BRANCH_OPTIONS[prev.connection.facilityMode];
      const found = list.find((b) => b.id === branchId) ?? list[0];
      return {
        ...prev,
        connection: { ...prev.connection, branchId: found.id, branchName: found.name },
      };
    });
    toast.info(`Active location set to ${branchId}`);
  }, []);

  const setUserRole = useCallback((roleKey: RoleKey) => {
    const def = ROLE_DEFINITIONS[roleKey];
    setState((prev) => ({
      ...prev,
      user: { ...prev.user, roleKey, role: def.label },
    }));
    toast.info(`Active permissions set to ${def.label}`);
  }, []);

  const updateConnection = useCallback((patch: Partial<ConnectionConfig>) => {
    setState((prev) => ({
      ...prev,
      connection: { ...prev.connection, ...patch },
    }));
  }, []);

  const signInUser = useCallback((patch: Partial<SessionUser>) => {
    setState((prev) => {
      const nextRole = patch.roleKey ?? (patch.role ? inferRoleKeyFromTitle(patch.role) : prev.user.roleKey ?? "SUPERVISOR");
      return {
        ...prev,
        user: { ...prev.user, ...patch, roleKey: nextRole },
      };
    });
  }, []);

  const resetDemoData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState({ ...DEFAULT_PERSISTED, user: { ...INITIAL_USER_FACTORY, roleKey: "SUPERVISOR" } });
    toast.success("Demo workspace data reset to defaults");
  }, []);

  // Factory Mutations
  const updateFactoryOrderStatus = useCallback((id: string, status: FactoryOrder["status"]) => {
    setState((prev) => ({
      ...prev,
      factoryOrders: prev.factoryOrders.map((o) => (o.id === id ? { ...o, status } : o)),
    }));
    toast.success(`${id} updated to ${status.replace(/_/g, " ")}`);
  }, []);

  const toggleFactoryOrderGate = useCallback((orderId: string, index: number) => {
    setState((prev) => ({
      ...prev,
      factoryOrders: prev.factoryOrders.map((o) =>
        o.id === orderId
          ? { ...o, gates: o.gates.map((g, i) => (i === index ? { ...g, done: !g.done } : g)) }
          : o,
      ),
    }));
  }, []);

  const addFactoryOrderLineItem = useCallback(
    (orderId: string, item: Omit<FactoryOrderLineItem, "id" | "status" | "batchId">) => {
      const created: FactoryOrderLineItem = {
        ...item,
        id: `fli-${Date.now().toString(36)}`,
        qty: Math.max(1, Number(item.qty) || 1),
        status: "NOT_QUEUED",
      };
      const check = checkFactoryItemMaterials(created, state.specs, state.lots);
      setState((prev) => ({
        ...prev,
        factoryOrders: prev.factoryOrders.map((o) => {
          if (o.id !== orderId) return o;
          const nextItems = [...(o.lineItems ?? []), created];
          return {
            ...o,
            lineItems: nextItems,
            qty: nextItems.reduce((sum, li) => sum + li.qty, 0),
          };
        }),
      }));
      if (check.shortfallCount > 0) {
        toast.warning(
          `Added ${created.name} — ${check.shortfallCount} BOM material(s) short or unavailable.`,
        );
      } else {
        toast.success(`Added ${created.name} (${created.qty} ${created.unit}) — all BOM materials available.`);
      }
      return created;
    },
    [state.specs, state.lots],
  );

  const updateFactoryOrderLineItem = useCallback(
    (
      orderId: string,
      lineItemId: string,
      patch: Partial<Pick<FactoryOrderLineItem, "name" | "subtitle" | "specId" | "qty" | "unit" | "targetStation">>,
    ) => {
      const currentOrder = state.factoryOrders.find((o) => o.id === orderId);
      const currentItem = currentOrder?.lineItems?.find((li) => li.id === lineItemId);
      if (!currentItem) return;
      const merged: FactoryOrderLineItem = {
        ...currentItem,
        ...patch,
        qty: patch.qty !== undefined ? Math.max(1, Number(patch.qty) || 1) : currentItem.qty,
      };
      const check = checkFactoryItemMaterials(merged, state.specs, state.lots);
      setState((prev) => ({
        ...prev,
        factoryOrders: prev.factoryOrders.map((o) => {
          if (o.id !== orderId) return o;
          const nextItems = (o.lineItems ?? []).map((li) => (li.id === lineItemId ? merged : li));
          return {
            ...o,
            lineItems: nextItems,
            qty: nextItems.reduce((sum, li) => sum + li.qty, 0),
          };
        }),
      }));
      if (check.shortfallCount > 0) {
        toast.warning(`${merged.name} updated — ${check.shortfallCount} BOM material shortfall(s) detected.`);
      }
    },
    [state.factoryOrders, state.specs, state.lots],
  );

  const removeFactoryOrderLineItem = useCallback((orderId: string, lineItemId: string) => {
    setState((prev) => ({
      ...prev,
      factoryOrders: prev.factoryOrders.map((o) => {
        if (o.id !== orderId) return o;
        const nextItems = (o.lineItems ?? []).filter((li) => li.id !== lineItemId || Boolean(li.batchId));
        return {
          ...o,
          lineItems: nextItems,
          qty: nextItems.length > 0 ? nextItems.reduce((sum, li) => sum + li.qty, 0) : o.qty,
        };
      }),
    }));
    toast.info("Work item removed from order.");
  }, []);

  const assignBatchOperator = useCallback((batchId: string, operator: string, station?: string) => {
    setState((prev) => ({
      ...prev,
      factoryBatches: prev.factoryBatches.map((b) =>
        b.id === batchId
          ? { ...b, operator, station: station ?? b.station, status: b.status === "SCHEDULED" ? "IN_PRODUCTION" : b.status }
          : b,
      ),
    }));
    toast.success(`Assigned ${batchId} to ${operator}`);
  }, []);

  const updateBatchStatus = useCallback((batchId: string, status: FactoryBatch["status"]) => {
    setState((prev) => ({
      ...prev,
      factoryBatches: prev.factoryBatches.map((b) => (b.id === batchId ? { ...b, status } : b)),
      factoryOrders: prev.factoryOrders.map((o) =>
        o.lineItems?.some((li) => li.batchId === batchId)
          ? {
              ...o,
              lineItems: o.lineItems.map((li) =>
                li.batchId === batchId
                  ? {
                      ...li,
                      status:
                        status === "RELEASED"
                          ? "RELEASED"
                          : status === "QC_HOLD" || status === "REJECTED"
                            ? "QC_HOLD"
                            : status === "SCHEDULED"
                              ? "SCHEDULED"
                              : "IN_PRODUCTION",
                    }
                  : li,
              ),
            }
          : o,
      ),
    }));
    toast.success(`${batchId} marked ${status}`);
  }, []);

  const toggleTaskInstruction = useCallback((taskId: string, instructionId: string) => {
    setState((prev) => ({
      ...prev,
      operatorTasks: prev.operatorTasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              instructions: t.instructions.map((ins) =>
                ins.id === instructionId ? { ...ins, checked: !ins.checked } : ins,
              ),
            }
          : t,
      ),
    }));
  }, []);

  const updateTaskStatus = useCallback((taskId: string, status: OperatorTask["status"]) => {
    setState((prev) => ({
      ...prev,
      operatorTasks: prev.operatorTasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
    }));
    toast.success(`Task ${taskId} → ${status}`);
  }, []);

  const setQaDisposition = useCallback((qaId: string, status: QaInspection["status"], notes: string, inspector?: string) => {
    const ts = nowHHMM();
    setState((prev) => {
      const target = prev.qaInspections.find((q) => q.id === qaId || q.batchId === qaId);
      const batchId = target?.batchId;
      const orderId = target?.orderId;
      const signer = inspector ?? target?.inspector ?? prev.user.name;
      return {
        ...prev,
        qaInspections: prev.qaInspections.map((q) =>
          q.id === qaId || q.batchId === qaId
            ? { ...q, status, inspector: signer, notes: notes || q.notes }
            : q,
        ),
        factoryBatches: batchId
          ? prev.factoryBatches.map((b) =>
              b.id === batchId
                ? {
                    ...b,
                    status: status === "RELEASED" ? "RELEASED" : status === "REJECTED" ? "REJECTED" : "QC_HOLD",
                    events: [{ time: ts, text: `QA ${status} by ${signer}.` }, ...(b.events ?? [])],
                  }
                : b,
            )
          : prev.factoryBatches,
        factoryOrders: orderId
          ? prev.factoryOrders.map((o) => {
              const hasBatchLine = o.lineItems?.some((li) => li.batchId === batchId);
              if (o.id !== orderId && !hasBatchLine) return o;
              const nextLines = o.lineItems?.map((li) =>
                li.batchId === batchId
                  ? {
                      ...li,
                      status: status === "RELEASED" ? ("RELEASED" as const) : ("QC_HOLD" as const),
                    }
                  : li,
              );
              return {
                ...o,
                lineItems: nextLines,
                status:
                  status === "RELEASED" && o.status === "QC_HOLD"
                    ? "READY_TO_SHIP"
                    : status !== "RELEASED" && o.id === orderId && o.status !== "DISPATCHED"
                      ? "QC_HOLD"
                      : o.status,
              };
            })
          : prev.factoryOrders,
        fulfillments:
          status === "RELEASED" && batchId
            ? prev.fulfillments.map((f) =>
                f.blockingBatchId === batchId || f.id === orderId
                  ? { ...f, status: "READY", blockingBatchId: undefined }
                  : f,
              )
            : prev.fulfillments,
      };
    });
    toast.success(`QA disposition saved: ${status}`);
  }, []);

  const toggleFulfillmentCheck = useCallback((orderId: string, index: number) => {
    setState((prev) => ({
      ...prev,
      fulfillments: prev.fulfillments.map((f) =>
        f.id === orderId
          ? { ...f, checklist: f.checklist.map((c, i) => (i === index ? { ...c, checked: !c.checked } : c)) }
          : f,
      ),
    }));
  }, []);

  const updateFulfillmentStatus = useCallback((orderId: string, status: FulfillmentOrder["status"]) => {
    setState((prev) => ({
      ...prev,
      fulfillments: prev.fulfillments.map((f) => (f.id === orderId ? { ...f, status } : f)),
    }));
    toast.success(`Shipment ${orderId} updated to ${status}`);
  }, []);

  const decideApproval = useCallback((id: string, decision: "APPROVED" | "REJECTED") => {
    setState((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) => (a.id === id ? { ...a, status: decision } : a)),
    }));
    toast.success(`${id} ${decision.toLowerCase()}`);
  }, []);

  const toggleWorkflow = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      workflows: prev.workflows.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)),
    }));
    toast.info(`Workflow rule ${id} toggled`);
  }, []);

  const saveFactorySettings = useCallback((factorySettings: FactorySettingsState) => {
    setState((prev) => ({ ...prev, factorySettings }));
    toast.success("Production settings & numbering saved");
  }, []);

  const formatFactoryBatchPreview = useCallback((s: FactorySettingsState) => {
    const parts = [s.batchPrefix || "BCH"];
    if (s.plantSegment !== "NONE") parts.push(s.plantSegment);
    if (s.dateToken === "YYMM") parts.push("2612");
    if (s.dateToken === "YYYYMMDD") parts.push("20261221");
    if (s.dateToken === "YYWww") parts.push("26W51");
    parts.push(String(s.nextSeq || 1).padStart(s.seqPadding, "0"));
    return parts.join(s.separator);
  }, []);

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
    }) => {
      const ts = nowHHMM();
      const newId = formatFactoryBatchPreview(state.factorySettings);
      const outputQty = Math.max(1, Number(payload.outputTarget) || 1);
      const perms = getRolePermissions(state.user.roleKey);

      // Compute full BOM deductions from engineering spec when enabled
      const deductions: { lotId: string; material: string; amount: number; unit: string; quarantined: boolean; short: boolean; deficit: number }[] = [];
      const shortLabels: string[] = [];
      let bomShortfalls = 0;

      if (payload.deductBom !== false) {
        const bomCheck = checkFactoryItemMaterials(
          { specId: payload.specId, qty: outputQty, name: payload.product },
          state.specs,
          state.lots,
        );
        if (bomCheck.foundFormula) {
          bomShortfalls = bomCheck.shortfallCount;
          for (const req of bomCheck.requirements) {
            if (req.status === "SHORTFALL" || req.status === "QUARANTINE_ONLY" || req.status === "MISSING_LOT") {
              shortLabels.push(`${req.name} (-${req.deficitQty} ${req.unit})`);
            }
            if (req.matchedLotId) {
              const matched = state.lots.find((l) => l.id === req.matchedLotId);
              if (matched) {
                deductions.push({
                  lotId: matched.id,
                  material: matched.material,
                  amount: req.requiredQty,
                  unit: matched.unit,
                  quarantined: matched.status === "QUARANTINE",
                  short: req.status === "SHORTFALL" || req.status === "QUARANTINE_ONLY",
                  deficit: req.deficitQty,
                });
              }
            }
          }
        }
      }

      // Fall back to explicit single lot selection if no BOM matched
      if (deductions.length === 0) {
        const targetLot = payload.lotId ? state.lots.find((l) => l.id === payload.lotId) : state.lots[0];
        if (targetLot) {
          const amt = Math.max(0, Number(payload.deductQty ?? outputQty) || 0);
          const isShort = targetLot.qtyOnHand < amt || targetLot.status === "QUARANTINE";
          if (isShort) {
            shortLabels.push(`${targetLot.material} (-${Math.max(0, Math.round((amt - targetLot.qtyOnHand) * 100) / 100)} ${targetLot.unit})`);
          }
          deductions.push({
            lotId: targetLot.id,
            material: targetLot.material,
            amount: amt,
            unit: targetLot.unit,
            quarantined: targetLot.status === "QUARANTINE",
            short: isShort,
            deficit: Math.max(0, amt - targetLot.qtyOnHand),
          });
        }
      }

      const anyQuarantined = deductions.some((d) => d.quarantined);
      const anyInsufficient = bomShortfalls > 0 || deductions.some((d) => d.short);

      // Enforce hard block / supervisor override gate when materials are short
      let overrideLog: ShortageOverrideLog | undefined;
      if (anyInsufficient) {
        const trimmedReason = payload.overrideReason?.trim() ?? "";
        if (!perms.overrideShortage) {
          toast.error("Launch blocked: raw material shortfall requires Supervisor override.");
          return null;
        }
        if (trimmedReason.length < 5) {
          toast.error("Supervisor override requires a reason note (at least 5 characters).");
          return null;
        }
        overrideLog = {
          overriddenBy: state.user.name,
          role: state.user.role,
          reason: trimmedReason,
          shortMaterials: shortLabels,
          timestamp: ts,
        };
      }

      const deductByLotId = new Map(deductions.map((d) => [d.lotId, d]));

      const created: FactoryBatch = {
        id: newId,
        orderId: payload.orderId,
        product: payload.product,
        specId: payload.specId,
        station: payload.station,
        operator: payload.operator,
        shift: payload.shift,
        window: payload.shift === "Shift A" ? "06:00 – 14:00" : "14:00 – 22:00",
        outputDone: 0,
        outputTarget: outputQty,
        status: payload.operator === "Unassigned" ? "SCHEDULED" : "IN_PRODUCTION",
        priority: payload.priority,
        progress: 0,
        shortageOverride: overrideLog,
        lotsConsumed: deductions.map((d) => ({
          lotId: d.lotId,
          material: d.material,
          qty: `${d.amount} ${d.unit}`,
          verified: !d.quarantined,
        })),
        operations: [
          {
            step: `OP-${newId.slice(-4)}-1`,
            title: "Material Lot Verification & Kit Issue",
            operator: payload.operator,
            reading:
              deductions.length > 0
                ? `${deductions.length} BOM lot(s) issued (${deductions[0].lotId}${deductions.length > 1 ? "..." : ""})`
                : "Manual issue",
            status: "DONE",
            timestamp: ts,
          },
          {
            step: `OP-${newId.slice(-4)}-2`,
            title: "Primary Assembly & Torque Sequence",
            operator: payload.operator,
            reading: "Pending start",
            status: "ACTIVE",
            timestamp: ts,
          },
          {
            step: `OP-${newId.slice(-4)}-3`,
            title: "Final QA Inspection Gate",
            operator: "Unassigned",
            reading: "Auto-queued on unload",
            status: "PENDING",
            timestamp: "--:--",
          },
        ],
        events: [
          {
            time: ts,
            text: `Batch ${newId} launched for ${payload.orderId} (${outputQty} pcs · ${payload.priority}).`,
          },
          ...(overrideLog
            ? [
                {
                  time: ts,
                  text: `SUPERVISOR OVERRIDE by ${overrideLog.overriddenBy}: "${overrideLog.reason}" (${overrideLog.shortMaterials.join(", ")}).`,
                },
              ]
            : []),
          ...deductions.map((d) => {
            const lot = state.lots.find((l) => l.id === d.lotId);
            const rem = lot ? Math.max(0, Math.round((lot.qtyOnHand - d.amount) * 100) / 100) : 0;
            return {
              time: ts,
              text: `Auto-deducted ${d.amount} ${d.unit} from ${d.lotId} (${d.material} · ${rem} ${d.unit} left).`,
            };
          }),
        ],
      };

      const newTask: OperatorTask = {
        id: `OP-${newId.slice(-4)}-2`,
        batchId: newId,
        title: `${payload.product} — Assembly & Verification`,
        station: payload.station,
        specId: payload.specId,
        operator: payload.operator,
        priority: payload.priority,
        estMinutes: 45,
        elapsedSeconds: 0,
        status: payload.operator === "Unassigned" ? "QUEUED" : "IN_PROGRESS",
        instructions: [
          {
            id: "i1",
            text: `Verify ${deductions.length} material lot(s) against BOM traveler`,
            target: "100% match",
            checked: true,
            reading: deductions.map((d) => d.lotId).join(", "),
          },
          { id: "i2", text: `Perform assembly per spec ${payload.specId}`, target: `${outputQty} pcs`, checked: false },
          { id: "i3", text: "Record final torque / dimensional reading & photo proof", target: "In tolerance", checked: false },
        ],
      };

      setState((prev) => ({
        ...prev,
        factoryBatches: [created, ...prev.factoryBatches],
        operatorTasks: [newTask, ...prev.operatorTasks],
        factorySettings: { ...prev.factorySettings, nextSeq: prev.factorySettings.nextSeq + 1 },
        factoryOrders: prev.factoryOrders.map((o) => {
          if (o.id !== payload.orderId) return o;
          const nextLines = o.lineItems?.map((li) =>
            payload.lineItemId && li.id === payload.lineItemId
              ? {
                  ...li,
                  batchId: newId,
                  status: payload.operator === "Unassigned" ? ("SCHEDULED" as const) : ("IN_PRODUCTION" as const),
                }
              : li,
          );
          return {
            ...o,
            lineItems: nextLines,
            status: o.status !== "DISPATCHED" ? "IN_PRODUCTION" : o.status,
          };
        }),
        lots: prev.lots.map((l) => {
          const d = deductByLotId.get(l.id);
          if (!d) return l;
          const remaining = Math.max(0, Math.round((l.qtyOnHand - d.amount) * 100) / 100);
          return {
            ...l,
            qtyOnHand: remaining,
            qtyReserved: Math.round((l.qtyReserved + d.amount) * 100) / 100,
            status: l.status === "QUARANTINE" ? "QUARANTINE" : remaining < 50 ? "LOW_STOCK" : l.status,
            allocations: [
              { batchId: newId, orderId: payload.orderId, qty: `${d.amount} ${l.unit}`, status: "ACTIVE" },
              ...l.allocations,
            ],
          };
        }),
      }));

      if (overrideLog) {
        toast.warning(`Batch ${newId} launched under Supervisor override.`);
      } else if (anyQuarantined) {
        toast.warning(`Batch ${newId} launched — WARNING: one or more BOM lots are QUARANTINED.`);
      } else if (anyInsufficient) {
        toast.warning(`Batch ${newId} launched — BOM material shortfall detected; balances clamped to 0.`);
      } else if (deductions.length > 0) {
        toast.success(`Batch ${newId} launched & auto-deducted ${deductions.length} BOM material lot(s).`);
      } else {
        toast.success(`Batch ${newId} launched on ${payload.station}.`);
      }
      return created;
    },
    [state.factorySettings, state.lots, state.specs, state.user, formatFactoryBatchPreview],
  );

  const logFactoryScrapRework = useCallback(
    (batchId: string, entry: Omit<ScrapReworkEntry, "id" | "timestamp" | "loggedBy">) => {
      const ts = nowHHMM();
      const id = `SR-${Math.floor(1000 + Math.random() * 9000)}`;
      setState((prev) => ({
        ...prev,
        factoryBatches: prev.factoryBatches.map((b) => {
          if (b.id !== batchId) return b;
          const fullEntry: ScrapReworkEntry = {
            ...entry,
            id,
            timestamp: ts,
            loggedBy: prev.user.name,
          };
          const nextOutput =
            entry.type === "SCRAP" && b.outputDone > 0
              ? Math.max(0, b.outputDone - entry.qty)
              : b.outputDone;
          return {
            ...b,
            outputDone: nextOutput,
            scrapRework: [fullEntry, ...(b.scrapRework ?? [])],
            events: [
              {
                time: ts,
                text: `${entry.type} logged: ${entry.qty} unit(s) — ${entry.reason} ($${entry.costImpact.toFixed(2)}).`,
              },
              ...(b.events ?? []),
            ],
          };
        }),
      }));
      toast.info(`${entry.type === "SCRAP" ? "Scrap" : "Rework"} entry logged on ${batchId}.`);
    },
    [],
  );

  const updateFactoryBatchCostParams = useCallback(
    (batchId: string, patch: Partial<Pick<FactoryBatch, "laborMinutes" | "laborRatePerHour" | "overheadCost">>) => {
      setState((prev) => ({
        ...prev,
        factoryBatches: prev.factoryBatches.map((b) => (b.id === batchId ? { ...b, ...patch } : b)),
      }));
      toast.success(`Costing parameters updated for ${batchId}.`);
    },
    [],
  );

  const updateFactoryBatchProgress = useCallback((batchId: string, outputDone: number, note?: string) => {
    const ts = nowHHMM();
    setState((prev) => ({
      ...prev,
      factoryBatches: prev.factoryBatches.map((b) => {
        if (b.id !== batchId) return b;
        const clamped = Math.max(0, Math.min(b.outputTarget, outputDone));
        const pct = Math.round((clamped / Math.max(1, b.outputTarget)) * 100);
        return {
          ...b,
          outputDone: clamped,
          progress: pct,
          events: [
            { time: ts, text: note ?? `Output logged: ${clamped} / ${b.outputTarget} units (${pct}%).` },
            ...(b.events ?? []),
          ],
        };
      }),
    }));
  }, []);

  const unloadFactoryBatchToQa = useCallback((batchId: string) => {
    const ts = nowHHMM();
    setState((prev) => {
      const target = prev.factoryBatches.find((b) => b.id === batchId);
      if (!target) return prev;
      const spec = prev.specs.find((s) => s.id === target.specId);
      const exists = prev.qaInspections.some((q) => q.batchId === batchId);
      const newQa: QaInspection[] = exists
        ? prev.qaInspections
        : [
            {
              id: `QA-${batchId.replace(/[^0-9]/g, "").slice(-4) || Date.now().toString().slice(-4)}`,
              batchId: target.id,
              orderId: target.orderId,
              product: target.product,
              inspector: "K. Tanaka",
              aged: "Just now",
              status: "IN_REVIEW",
              severity: target.priority === "RUSH" ? "CRITICAL" : "NORMAL",
              checkpoints: (spec?.tolerances ?? []).slice(0, 4).map((t, i) => ({
                id: `c-${i}`,
                param: t.param,
                target: `${t.nominal} (${t.tol})`,
                measured: "Pending",
                passed: null,
              })),
              notes: `Auto-routed from ${target.station} to QA Inspection Gate at ${ts}.`,
            },
            ...prev.qaInspections,
          ];

      return {
        ...prev,
        qaInspections: newQa,
        factoryBatches: prev.factoryBatches.map((b) =>
          b.id === batchId
            ? {
                ...b,
                status: "QC_HOLD",
                outputDone: b.outputTarget,
                progress: 100,
                events: [{ time: ts, text: `Unloaded to QA Inspection Gate (pending sign-off).` }, ...(b.events ?? [])],
              }
            : b,
        ),
        factoryOrders: prev.factoryOrders.map((o) =>
          o.id === target.orderId && o.status !== "DISPATCHED" ? { ...o, status: "QC_HOLD" } : o,
        ),
        fulfillments: prev.fulfillments.map((f) =>
          f.id === target.orderId ? { ...f, status: "HOLD", blockingBatchId: target.id } : f,
        ),
      };
    });
    toast.success(`Batch ${batchId} unloaded to QA Inspection Gate.`);
  }, []);

  const updateTaskReading = useCallback((taskId: string, instructionId: string, reading: string) => {
    setState((prev) => ({
      ...prev,
      operatorTasks: prev.operatorTasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              instructions: t.instructions.map((ins) => (ins.id === instructionId ? { ...ins, reading } : ins)),
            }
          : t,
      ),
    }));
  }, []);

  const toggleQaCheckpoint = useCallback((qaId: string, checkpointId: string) => {
    setState((prev) => ({
      ...prev,
      qaInspections: prev.qaInspections.map((q) =>
        q.id === qaId || q.batchId === qaId
          ? {
              ...q,
              checkpoints: q.checkpoints.map((c) =>
                c.id === checkpointId ? { ...c, passed: c.passed === true ? false : true } : c,
              ),
            }
          : q,
      ),
    }));
  }, []);

  const createSpec = useCallback((spec: EngineeringSpec) => {
    setState((prev) => ({ ...prev, specs: [spec, ...prev.specs] }));
    toast.success(`Engineering spec ${spec.id} created (${spec.revision}).`);
  }, []);

  const updateSpec = useCallback((spec: EngineeringSpec) => {
    setState((prev) => ({
      ...prev,
      specs: prev.specs.map((s) => (s.id === spec.id ? spec : s)),
    }));
    toast.success(`Spec ${spec.id} updated to ${spec.revision}.`);
  }, []);

  const receiveFactoryLot = useCallback((lot: InventoryLot) => {
    setState((prev) => ({ ...prev, lots: [lot, ...prev.lots] }));
    toast.success(`Received lot ${lot.id} (${lot.qtyOnHand} ${lot.unit}).`);
  }, []);

  const adjustFactoryLotQty = useCallback((lotId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      lots: prev.lots.map((l) => {
        if (l.id !== lotId) return l;
        const nextQty = Math.max(0, l.qtyOnHand + delta);
        return {
          ...l,
          qtyOnHand: nextQty,
          status: l.status === "QUARANTINE" ? "QUARANTINE" : nextQty < 50 ? "LOW_STOCK" : "AVAILABLE",
        };
      }),
    }));
  }, []);

  const updateFactoryLotStatus = useCallback((lotId: string, status: InventoryLot["status"]) => {
    setState((prev) => ({
      ...prev,
      lots: prev.lots.map((l) => (l.id === lotId ? { ...l, status } : l)),
    }));
    toast.info(`Lot ${lotId} marked ${status.replace(/_/g, " ")}.`);
  }, []);

  const quarantineLotCascade = useCallback((facility: "factory" | "bakery", lotId: string, reason: string) => {
    const ts = nowHHMM();
    if (facility === "factory") {
      setState((prev) => {
        const affectedBatchIds = new Set(
          prev.factoryBatches.filter((b) => b.lotsConsumed.some((lc) => lc.lotId === lotId)).map((b) => b.id),
        );
        const affectedOrderIds = new Set(
          prev.factoryBatches.filter((b) => affectedBatchIds.has(b.id)).map((b) => b.orderId),
        );
        return {
          ...prev,
          lots: prev.lots.map((l) =>
            l.id === lotId ? { ...l, status: "QUARANTINE", notes: `QUARANTINED ${ts}: ${reason}` } : l,
          ),
          factoryBatches: prev.factoryBatches.map((b) =>
            affectedBatchIds.has(b.id)
              ? {
                  ...b,
                  status: "QC_HOLD",
                  events: [{ time: ts, text: `Cascade Quarantine Hold from ${lotId}: ${reason}` }, ...(b.events ?? [])],
                }
              : b,
          ),
          qaInspections: prev.qaInspections.map((q) =>
            affectedBatchIds.has(q.batchId)
              ? { ...q, status: "QA_HOLD", severity: "CRITICAL", notes: `Lot recall hold (${lotId}): ${reason}` }
              : q,
          ),
          fulfillments: prev.fulfillments.map((f) =>
            affectedOrderIds.has(f.id) || f.pallets.some((p) => p.lotRef.includes(lotId))
              ? { ...f, status: "HOLD", blockingBatchId: [...affectedBatchIds][0] }
              : f,
          ),
        };
      });
      toast.warning(`Lot ${lotId} quarantined — downstream factory batches & shipments flagged on HOLD.`);
    } else {
      setState((prev) => {
        const affectedBatchIds = new Set(
          prev.bakeryBatches
            .filter(
              (b) =>
                b.flourLot === lotId || b.butterLot === lotId || b.manifest.some((m) => m.lotRef.includes(lotId)),
            )
            .map((b) => b.id),
        );
        const affectedOrderIds = new Set(
          prev.bakeryBatches
            .filter((b) => affectedBatchIds.has(b.id))
            .map((b) => b.orderId)
            .filter((id): id is string => Boolean(id)),
        );
        const firstBatchId = [...affectedBatchIds][0];
        return {
          ...prev,
          bakeryLots: prev.bakeryLots.map((l) => (l.id === lotId ? { ...l, status: "QUARANTINE" } : l)),
          bakeryBatches: prev.bakeryBatches.map((b) =>
            affectedBatchIds.has(b.id)
              ? {
                  ...b,
                  status: "QA_HOLD",
                  stage: "QA_HOLD",
                  events: [{ time: ts, text: `Cascade Quarantine Hold from ${lotId}: ${reason}` }, ...b.events],
                }
              : b,
          ),
          bakeryQa: prev.bakeryQa.map((q) =>
            affectedBatchIds.has(q.batchId) || q.flourLot === lotId || q.butterLot === lotId
              ? { ...q, status: "QA_HOLD", notes: `Lot recall hold (${lotId}): ${reason}` }
              : q,
          ),
          bakeryRoutes: prev.bakeryRoutes.map((r) =>
            r.orders.some((o) => affectedOrderIds.has(o.orderId) || (o.qaBatchId && affectedBatchIds.has(o.qaBatchId)))
              ? {
                  ...r,
                  status: "HOLD",
                  blockingBatchId: firstBatchId ?? r.blockingBatchId,
                  qaGateNote: `Lot Recall Hold (${lotId})`,
                }
              : r,
          ),
        };
      });
      toast.warning(`Lot ${lotId} quarantined — downstream bakery batches & vans placed on HOLD.`);
    }
  }, []);

  // Bakery Mutations (Full 16-screen logic)
  const formatBakeryBatchId = useCallback(
    (
      s?: BakerySettingsState,
      opts?: {
        recipe?: Pick<BakeryRecipe, "id" | "name">;
        wave?: BakeryBatch["wave"] | string;
        seqOverride?: number;
      },
    ) => {
      const cfg = s ?? state.bakerySettings;
      return formatBakeryBatchCode(cfg, opts);
    },
    [state.bakerySettings],
  );

  const updateBakeryOrderStatus = useCallback((id: string, status: BakeryOrder["status"]) => {
    setState((prev) => ({
      ...prev,
      bakeryOrders: prev.bakeryOrders.map((o) => (o.id === id ? { ...o, status } : o)),
    }));
    toast.success(`${id} updated to ${status.replace(/_/g, " ")}`);
  }, []);

  const buildBatchFromRecipe = (
    prev: PersistedState,
    payload: {
      id: string;
      recipeId: string;
      orderId?: string;
      source: string;
      productName?: string;
      station: string;
      baker: string;
      wave: BakeryBatch["wave"];
      window: string;
      priority: "STANDARD" | "RUSH";
      yieldTarget: number;
      unitLabel?: string;
      flourLot: string;
      status: BakeryBatch["status"];
      stage: BakeryBatch["stage"];
      productTemplate?: BakeryProductTemplate;
    },
  ): BakeryBatch => {
    const recipe = prev.bakeryRecipes.find((r) => r.id === payload.recipeId) ?? prev.bakeryRecipes[0];
    const scale = payload.yieldTarget / Math.max(1, recipe.defaultYield);
    const template = payload.productTemplate ?? inferProductTemplate(recipe);
    const templateDef = PRODUCT_TEMPLATES[template];
    const bestBefore = addDaysISO(Math.max(1, Math.round(recipe.shelfLifeHours / 24)));
    return {
      id: payload.id,
      recipeId: recipe.id,
      orderId: payload.orderId,
      source: payload.source,
      product: payload.productName ?? recipe.name,
      station: payload.station,
      baker: payload.baker,
      wave: payload.wave,
      window: payload.window,
      priority: payload.priority,
      stage: payload.stage,
      tempC: recipe.bakeTempC,
      targetTempC: recipe.bakeTempC,
      steamPct: recipe.steamSeconds > 0 ? 75 : 0,
      steamPulseSec: recipe.steamSeconds,
      hydrationPct: recipe.hydrationPct,
      doughWeightKg: Number(((payload.yieldTarget * recipe.unitWeightG) / 1000).toFixed(1)),
      yieldDone: 0,
      yieldTarget: payload.yieldTarget,
      unitLabel: payload.unitLabel ?? recipe.yieldUnit,
      flourLot: payload.flourLot,
      bestBefore,
      ph: 5.2,
      elapsedMinutes: 0,
      totalMinutes: recipe.bakeMinutes,
      damperVentAtMin: Math.max(5, Math.round(recipe.bakeMinutes * 0.65)),
      damperVented: false,
      coldRetardLabel: `${String(recipe.coldProofHours).padStart(2, "0")}:00:00`,
      status: payload.status,
      allergens: recipe.allergens,
      productTemplate: template,
      finalCheck: {
        holdingMode: templateDef.defaultHolding,
        bestBefore,
      },
      curve: (prev.bakeryBatches[0]?.curve ?? []).map((pt) => ({
        ...pt,
        actual: Math.round(recipe.bakeTempC - pt.min * 0.35),
        target: Math.round(recipe.bakeTempC - pt.min * 0.32),
        steam: recipe.steamSeconds > 0 ? pt.steam : 0,
      })),
      stageLog: templateDef.buildStages({
        station: payload.station,
        flourLot: payload.flourLot,
        priority: payload.priority,
        window: payload.window,
        bakeTempC: recipe.bakeTempC,
        bakeMinutes: recipe.bakeMinutes,
        steamSeconds: recipe.steamSeconds,
        coldProofHours: recipe.coldProofHours,
        hydrationPct: recipe.hydrationPct,
      }),
      manifest: recipe.ingredients.map((ing) => ({
        name: ing.name,
        lotRef: ing.name.toLowerCase().includes("flour") ? payload.flourLot : ing.spec,
        qty: `${(ing.weightKg * scale).toFixed(2)} kg`,
      })),
      events: [{ time: nowHHMM(), text: `Batch ${payload.id} queued from ${payload.source} (${payload.priority}).` }],
    };
  };

  const addBakeryOrderLineItem = useCallback(
    (
      orderId: string,
      item: Omit<BakeryOrderLineItem, "id" | "status" | "batchId" | "allergens"> & { allergens?: string[] },
    ) => {
      const recipe = state.bakeryRecipes.find((r) => r.id === item.recipeId);
      const created: BakeryOrderLineItem = {
        id: `li-${Date.now().toString(36)}`,
        recipeId: item.recipeId,
        name: item.name.trim() || recipe?.name || "Production Item",
        subtitle: item.subtitle?.trim() || recipe?.subtitle || "Linked recipe formula",
        qty: Math.max(1, Number(item.qty) || 1),
        unit: item.unit?.trim() || recipe?.yieldUnit || "units",
        targetStation: item.targetStation || "Pastry Deck 01 · Bench A",
        allergens: item.allergens ?? recipe?.allergens ?? [],
        status: "NOT_QUEUED",
      };
      const check = checkBakeryItemMaterials(created, state.bakeryRecipes, state.bakeryLots);
      setState((prev) => ({
        ...prev,
        bakeryOrders: prev.bakeryOrders.map((o) => {
          if (o.id !== orderId) return o;
          const nextItems = [...o.lineItems, created];
          const allergens = Array.from(new Set([...o.allergens, ...created.allergens]));
          return {
            ...o,
            lineItems: nextItems,
            itemCount: nextItems.length,
            totalUnits: nextItems.reduce((sum, li) => sum + li.qty, 0),
            allergens,
            status: o.status === "DISPATCHED" ? o.status : "NEEDS_PRODUCTION",
          };
        }),
      }));

      if (check.shortfallCount > 0) {
        const missingNames = check.requirements
          .filter((r) => r.status === "SHORTFALL" || r.status === "MISSING_LOT" || r.status === "QUARANTINE_ONLY")
          .slice(0, 2)
          .map((r) => r.name)
          .join(", ");
        toast.warning(
          `Added ${created.name} — raw material alert: ${check.shortfallCount} shortfall(s) (${missingNames}).`,
        );
      } else {
        toast.success(`Added ${created.name} (${created.qty} ${created.unit}) — all raw materials in stock.`);
      }
      return created;
    },
    [state.bakeryRecipes, state.bakeryLots],
  );

  const updateBakeryOrderLineItem = useCallback(
    (
      orderId: string,
      lineItemId: string,
      patch: Partial<Pick<BakeryOrderLineItem, "name" | "subtitle" | "recipeId" | "qty" | "unit" | "targetStation">>,
    ) => {
      const order = state.bakeryOrders.find((o) => o.id === orderId);
      const current = order?.lineItems.find((li) => li.id === lineItemId);
      if (!current) return;
      const nextRecipe = patch.recipeId
        ? state.bakeryRecipes.find((r) => r.id === patch.recipeId)
        : undefined;
      const updated: BakeryOrderLineItem = {
        ...current,
        ...patch,
        qty: patch.qty !== undefined ? Math.max(1, Number(patch.qty) || 1) : current.qty,
        allergens: nextRecipe ? nextRecipe.allergens : current.allergens,
      };
      const check = checkBakeryItemMaterials(updated, state.bakeryRecipes, state.bakeryLots);
      setState((prev) => ({
        ...prev,
        bakeryOrders: prev.bakeryOrders.map((o) => {
          if (o.id !== orderId) return o;
          const nextItems = o.lineItems.map((li) => (li.id === lineItemId ? updated : li));
          return {
            ...o,
            lineItems: nextItems,
            totalUnits: nextItems.reduce((sum, li) => sum + li.qty, 0),
            allergens: Array.from(new Set(nextItems.flatMap((li) => li.allergens))),
          };
        }),
      }));

      if (check.shortfallCount > 0) {
        toast.warning(`${updated.name} scaled to ${updated.qty} ${updated.unit} — ${check.shortfallCount} raw material shortfall(s)!`);
      }
    },
    [state.bakeryOrders, state.bakeryRecipes, state.bakeryLots],
  );

  const removeBakeryOrderLineItem = useCallback((orderId: string, lineItemId: string) => {
    setState((prev) => ({
      ...prev,
      bakeryOrders: prev.bakeryOrders.map((o) => {
        if (o.id !== orderId) return o;
        const nextItems = o.lineItems.filter((li) => li.id !== lineItemId || Boolean(li.batchId));
        return {
          ...o,
          lineItems: nextItems,
          itemCount: nextItems.length,
          totalUnits: nextItems.reduce((sum, li) => sum + li.qty, 0),
        };
      }),
    }));
    toast.info("Work item removed from order.");
  }, []);

  const queueOrderLineItem = useCallback(
    (orderId: string, lineItemId: string, priority: "STANDARD" | "RUSH", overrideReason?: string) => {
      const orderCheck = state.bakeryOrders.find((o) => o.id === orderId);
      const itemCheck = orderCheck?.lineItems.find((li) => li.id === lineItemId);
      if (!orderCheck || !itemCheck || itemCheck.batchId) return null;

      const preCheck = checkBakeryItemMaterials(itemCheck, state.bakeryRecipes, state.bakeryLots);
      const perms = getRolePermissions(state.user.roleKey);
      const shortLabels = preCheck.requirements
        .filter((r) => r.status === "SHORTFALL" || r.status === "MISSING_LOT" || r.status === "QUARANTINE_ONLY")
        .map((r) => `${r.name} (-${r.deficitQty} ${r.unit})`);

      let overrideLog: ShortageOverrideLog | undefined;
      if (preCheck.shortfallCount > 0) {
        const trimmed = overrideReason?.trim() ?? "";
        if (!perms.overrideShortage) {
          toast.error("Queue blocked: raw material shortfall requires Supervisor override.");
          return null;
        }
        if (trimmed.length < 5) {
          toast.error("Supervisor override requires a reason note (at least 5 characters).");
          return null;
        }
        overrideLog = {
          overriddenBy: state.user.name,
          role: state.user.role,
          reason: trimmed,
          shortMaterials: shortLabels,
          timestamp: nowHHMM(),
        };
      }

      let created: BakeryBatch | null = null;
      let shortfallSummary = "";
      let deductedCount = 0;
      const ts = nowHHMM();

      setState((prev) => {
        const order = prev.bakeryOrders.find((o) => o.id === orderId);
        if (!order) return prev;
        const item = order.lineItems.find((li) => li.id === lineItemId);
        if (!item || item.batchId) return prev;

        const matCheck = checkBakeryItemMaterials(item, prev.bakeryRecipes, prev.bakeryLots);
        const recipeObj = prev.bakeryRecipes.find((r) => r.id === item.recipeId);
        const todayISO = toISOShortDate();
        const effSeq = resolveEffectiveSequence(prev.bakerySettings);
        const newId = formatBakeryBatchCode(prev.bakerySettings, {
          recipe: recipeObj ?? { id: item.recipeId, name: item.name },
          wave: "Midday (11:00)",
          seqOverride: effSeq,
        });
        const matchedFlourLot =
          matCheck.requirements.find((r) => r.name.toLowerCase().includes("flour") && r.matchedLotId)?.matchedLotId ??
          prev.bakeryLots[0]?.id ??
          "LOT-FLR-884";

        const newBatch = buildBatchFromRecipe(prev, {
          id: newId,
          recipeId: item.recipeId,
          orderId: order.id,
          source: order.id,
          productName: item.name,
          station: item.targetStation,
          baker: order.leadBaker,
          wave: "Midday (11:00)",
          window: priority === "RUSH" ? "Next Oven Slot" : "11:30 – 12:15",
          priority,
          yieldTarget: item.qty,
          unitLabel: item.unit,
          flourLot: matchedFlourLot,
          status: "QUEUED",
          stage: "QUEUED",
        });

        const deductMap = new Map<string, number>();
        const manifestItems = matCheck.requirements.map((r) => {
          if (r.matchedLotId && r.status !== "QUARANTINE_ONLY" && r.status !== "UTILITY") {
            deductMap.set(r.matchedLotId, Math.round(((deductMap.get(r.matchedLotId) ?? 0) + r.requiredQty) * 100) / 100);
          }
          return {
            name: r.name,
            lotRef: r.matchedLotId ?? (r.status === "UTILITY" ? "UTILITY" : "SHORTFALL"),
            qty: `${r.requiredQty.toFixed(2)} ${r.unit}`,
          };
        });

        deductedCount = deductMap.size;
        const shortNames = matCheck.requirements
          .filter((r) => r.status === "SHORTFALL" || r.status === "MISSING_LOT" || r.status === "QUARANTINE_ONLY")
          .map((r) => `${r.name} (-${r.deficitQty} ${r.unit})`);
        shortfallSummary = shortNames.join(", ");

        newBatch.manifest = manifestItems;
        newBatch.shortageOverride = overrideLog;
        newBatch.events = [
          ...(overrideLog
            ? [
                {
                  time: ts,
                  text: `SUPERVISOR OVERRIDE by ${overrideLog.overriddenBy}: "${overrideLog.reason}" (${overrideLog.shortMaterials.join(", ")}).`,
                },
              ]
            : []),
          {
            time: ts,
            text:
              shortNames.length > 0
                ? `Queued with material alerts: ${shortNames.join("; ")}.`
                : `All ${deductedCount} ingredient lot(s) verified & auto-deducted from inventory.`,
          },
          ...newBatch.events,
        ];
        created = newBatch;

        const updatedLots = prev.bakeryLots.map((lot) => {
          const deduct = deductMap.get(lot.id);
          if (!deduct) return lot;
          const remaining = Math.max(0, Math.round((lot.qtyOnHand - deduct) * 100) / 100);
          const lowThreshold = lot.category === "INCLUSION" || lot.category === "YEAST" ? 2 : 80;
          return {
            ...lot,
            qtyOnHand: remaining,
            status:
              lot.status === "QUARANTINE"
                ? lot.status
                : remaining < lowThreshold
                  ? ("LOW" as const)
                  : lot.status,
          };
        });

        const updatedOrders = prev.bakeryOrders.map((o) => {
          if (o.id !== orderId) return o;
          const nextItems = o.lineItems.map((li) =>
            li.id === lineItemId ? { ...li, batchId: newId, status: "QUEUED" as const } : li,
          );
          const remaining = nextItems.filter((li) => li.status === "NOT_QUEUED").length;
          return {
            ...o,
            lineItems: nextItems,
            status: remaining === 0 ? ("QUEUED" as const) : ("IN_PRODUCTION" as const),
          };
        });

        return {
          ...prev,
          bakeryLots: updatedLots,
          bakeryOrders: updatedOrders,
          bakeryBatches: [newBatch, ...prev.bakeryBatches],
          bakerySettings: {
            ...prev.bakerySettings,
            nextSeq: effSeq + 1,
            lastSeqDate: todayISO,
          },
        };
      });

      if (created) {
        if (overrideLog) {
          toast.warning(`Batch ${(created as BakeryBatch).id} queued under Supervisor override.`);
        } else if (shortfallSummary) {
          toast.warning(
            `Batch ${(created as BakeryBatch).id} queued — raw material shortfall: ${shortfallSummary}`,
          );
        } else {
          toast.success(
            `Batch ${(created as BakeryBatch).id} queued & deducted ${deductedCount} ingredient lot(s).`,
          );
        }
      }
      return created;
    },
    [state.bakeryOrders, state.bakeryRecipes, state.bakeryLots, state.user],
  );

  const queueAllOrderLineItems = useCallback(
    (orderId: string, priority: "STANDARD" | "RUSH", overrideReason?: string) => {
      const orderCheck = state.bakeryOrders.find((o) => o.id === orderId);
      if (!orderCheck) return 0;
      const unqueuedPre = orderCheck.lineItems.filter((li) => li.status === "NOT_QUEUED" && !li.batchId);
      if (unqueuedPre.length === 0) return 0;

      // Simulate combined demand across unqueued items to detect shared-ingredient shortfalls
      const simLots = state.bakeryLots.map((l) => ({ ...l }));
      const shortLabels = new Set<string>();
      for (const item of unqueuedPre) {
        const mc = checkBakeryItemMaterials(item, state.bakeryRecipes, simLots);
        for (const r of mc.requirements) {
          if (r.status === "SHORTFALL" || r.status === "MISSING_LOT" || r.status === "QUARANTINE_ONLY") {
            shortLabels.add(`${r.name} (-${r.deficitQty} ${r.unit})`);
          }
          if (r.matchedLotId && r.status !== "QUARANTINE_ONLY" && r.status !== "UTILITY") {
            const idx = simLots.findIndex((wl) => wl.id === r.matchedLotId);
            if (idx >= 0) {
              simLots[idx] = { ...simLots[idx], qtyOnHand: Math.max(0, simLots[idx].qtyOnHand - r.requiredQty) };
            }
          }
        }
      }

      const perms = getRolePermissions(state.user.roleKey);
      let overrideLog: ShortageOverrideLog | undefined;
      if (shortLabels.size > 0) {
        const trimmed = overrideReason?.trim() ?? "";
        if (!perms.overrideShortage) {
          toast.error("Batch queue blocked: raw material shortfall requires Supervisor override.");
          return 0;
        }
        if (trimmed.length < 5) {
          toast.error("Supervisor override requires a reason note (at least 5 characters).");
          return 0;
        }
        overrideLog = {
          overriddenBy: state.user.name,
          role: state.user.role,
          reason: trimmed,
          shortMaterials: Array.from(shortLabels),
          timestamp: nowHHMM(),
        };
      }

      let count = 0;
      let shortfallItems = 0;
      const ts = nowHHMM();

      setState((prev) => {
        const order = prev.bakeryOrders.find((o) => o.id === orderId);
        if (!order) return prev;
        const unqueued = order.lineItems.filter((li) => li.status === "NOT_QUEUED" && !li.batchId);
        if (unqueued.length === 0) return prev;

        const todayISO = toISOShortDate();
        const startSeq = resolveEffectiveSequence(prev.bakerySettings);
        const newBatches: BakeryBatch[] = [];
        const itemMap = new Map<string, string>();
        const workingLots = prev.bakeryLots.map((l) => ({ ...l }));

        unqueued.forEach((item, idx) => {
          const matCheck = checkBakeryItemMaterials(item, prev.bakeryRecipes, workingLots);
          if (matCheck.shortfallCount > 0) shortfallItems += 1;

          const recipeObj = prev.bakeryRecipes.find((r) => r.id === item.recipeId);
          const newId = formatBakeryBatchCode(prev.bakerySettings, {
            recipe: recipeObj ?? { id: item.recipeId, name: item.name },
            wave: "Midday (11:00)",
            seqOverride: startSeq + idx,
          });
          itemMap.set(item.id, newId);
          const matchedFlourLot =
            matCheck.requirements.find((r) => r.name.toLowerCase().includes("flour") && r.matchedLotId)?.matchedLotId ??
            workingLots[0]?.id ??
            "LOT-FLR-884";

          const batch = buildBatchFromRecipe(prev, {
            id: newId,
            recipeId: item.recipeId,
            orderId: order.id,
            source: order.id,
            productName: item.name,
            station: item.targetStation,
            baker: order.leadBaker,
            wave: "Midday (11:00)",
            window: priority === "RUSH" ? "Next Oven Slot" : idx === 0 ? "11:30 – 12:15" : idx === 1 ? "12:00 – 12:35" : "12:25 – 13:05",
            priority,
            yieldTarget: item.qty,
            unitLabel: item.unit,
            flourLot: matchedFlourLot,
            status: "QUEUED",
            stage: "QUEUED",
          });

          batch.manifest = matCheck.requirements.map((r) => {
            if (r.matchedLotId && r.status !== "QUARANTINE_ONLY" && r.status !== "UTILITY") {
              const lotIdx = workingLots.findIndex((wl) => wl.id === r.matchedLotId);
              if (lotIdx >= 0) {
                const wl = workingLots[lotIdx];
                const rem = Math.max(0, Math.round((wl.qtyOnHand - r.requiredQty) * 100) / 100);
                const lowThreshold = wl.category === "INCLUSION" || wl.category === "YEAST" ? 2 : 80;
                workingLots[lotIdx] = {
                  ...wl,
                  qtyOnHand: rem,
                  status: wl.status === "QUARANTINE" ? wl.status : rem < lowThreshold ? "LOW" : wl.status,
                };
              }
            }
            return {
              name: r.name,
              lotRef: r.matchedLotId ?? (r.status === "UTILITY" ? "UTILITY" : "SHORTFALL"),
              qty: `${r.requiredQty.toFixed(2)} ${r.unit}`,
            };
          });

          batch.shortageOverride = matCheck.shortfallCount > 0 ? overrideLog : undefined;
          if (matCheck.shortfallCount > 0) {
            batch.events = [
              ...(overrideLog
                ? [
                    {
                      time: ts,
                      text: `SUPERVISOR OVERRIDE by ${overrideLog.overriddenBy}: "${overrideLog.reason}".`,
                    },
                  ]
                : []),
              { time: ts, text: `Queued with ${matCheck.shortfallCount} raw material shortfall alert(s).` },
              ...batch.events,
            ];
          }
          newBatches.push(batch);
        });
        count = newBatches.length;

        return {
          ...prev,
          bakeryLots: workingLots,
          bakeryBatches: [...newBatches, ...prev.bakeryBatches],
          bakerySettings: {
            ...prev.bakerySettings,
            nextSeq: startSeq + newBatches.length,
            lastSeqDate: todayISO,
          },
          bakeryOrders: prev.bakeryOrders.map((o) =>
            o.id !== orderId
              ? o
              : {
                  ...o,
                  status: "QUEUED",
                  lineItems: o.lineItems.map((li) =>
                    itemMap.has(li.id) ? { ...li, batchId: itemMap.get(li.id), status: "QUEUED" } : li,
                  ),
                },
          ),
        };
      });

      if (count > 0) {
        if (overrideLog) {
          toast.warning(`Queued ${count} batches under Supervisor override (${shortfallItems} short item(s)).`);
        } else {
          toast.success(`Queued ${count} batches & auto-deducted all required raw materials.`);
        }
      }
      return count;
    },
    [state.bakeryOrders, state.bakeryRecipes, state.bakeryLots, state.user],
  );

  const logBakeryScrapRework = useCallback(
    (batchId: string, entry: Omit<ScrapReworkEntry, "id" | "timestamp" | "loggedBy">) => {
      const ts = nowHHMM();
      const id = `BSR-${Math.floor(1000 + Math.random() * 9000)}`;
      setState((prev) => ({
        ...prev,
        bakeryBatches: prev.bakeryBatches.map((b) => {
          if (b.id !== batchId) return b;
          const fullEntry: ScrapReworkEntry = {
            ...entry,
            id,
            timestamp: ts,
            loggedBy: prev.user.name,
          };
          const nextYield =
            entry.type === "SCRAP" && b.yieldDone > 0
              ? Math.max(0, b.yieldDone - entry.qty)
              : b.yieldDone;
          return {
            ...b,
            yieldDone: nextYield,
            scrapRework: [fullEntry, ...(b.scrapRework ?? [])],
            events: [
              {
                time: ts,
                text: `${entry.type} logged: ${entry.qty} ${b.unitLabel} — ${entry.reason} ($${entry.costImpact.toFixed(2)}).`,
              },
              ...b.events,
            ],
          };
        }),
      }));
      toast.info(`${entry.type === "SCRAP" ? "Scrap" : "Rework"} entry logged on ${batchId}.`);
    },
    [],
  );

  const updateBakeryBatchCostParams = useCallback(
    (batchId: string, patch: Partial<Pick<BakeryBatch, "laborMinutes" | "laborRatePerHour" | "overheadCost">>) => {
      setState((prev) => ({
        ...prev,
        bakeryBatches: prev.bakeryBatches.map((b) => (b.id === batchId ? { ...b, ...patch } : b)),
      }));
      toast.success(`Costing parameters updated for ${batchId}.`);
    },
    [],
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
    }) => {
      const cfg = state.bakerySettings;
      const recipeObj = state.bakeryRecipes.find((r) => r.id === payload.recipeId);
      const todayISO = toISOShortDate();
      const effSeq = resolveEffectiveSequence(cfg);
      const id = formatBakeryBatchCode(cfg, {
        recipe: recipeObj,
        wave: payload.wave,
        seqOverride: effSeq,
      });
      const created = buildBatchFromRecipe(state, {
        id,
        recipeId: payload.recipeId,
        source: "MANUAL",
        station: payload.station,
        baker: payload.baker,
        wave: payload.wave,
        window: payload.wave === "Dawn (04:00)" ? "04:00 – 05:30" : payload.wave === "Morning (07:30)" ? "07:30 – 09:00" : "11:00 – 12:30",
        priority: payload.priority ?? "STANDARD",
        yieldTarget: payload.yieldTarget,
        flourLot: payload.flourLot,
        status: "BAKING",
        stage: "BAKING",
        productTemplate: payload.productTemplate,
      });
      const flourLotObj = state.bakeryLots.find((l) => l.id === payload.flourLot);
      const deductKg = Math.round(created.doughWeightKg * 0.55);
      const isQuarantined = flourLotObj?.status === "QUARANTINE";
      const isLow = flourLotObj ? flourLotObj.qtyOnHand - deductKg < 80 : false;
      const ts = nowHHMM();

      created.events = [
        {
          time: ts,
          text: flourLotObj
            ? `Auto-deducted ${deductKg} ${flourLotObj.unit} from ${flourLotObj.id} (${Math.max(0, flourLotObj.qtyOnHand - deductKg)} ${flourLotObj.unit} remaining).`
            : `Launched on ${payload.station}.`,
        },
        ...created.events,
      ];

      setState((prev) => ({
        ...prev,
        bakeryBatches: [created, ...prev.bakeryBatches],
        bakerySettings: {
          ...prev.bakerySettings,
          nextSeq: effSeq + 1,
          lastSeqDate: todayISO,
        },
        bakeryLots: flourLotObj
          ? prev.bakeryLots.map((l) => {
              if (l.id !== flourLotObj.id) return l;
              const rem = Math.max(0, l.qtyOnHand - deductKg);
              return {
                ...l,
                qtyOnHand: rem,
                status: l.status === "QUARANTINE" ? "QUARANTINE" : rem < 80 ? "LOW" : l.status,
              };
            })
          : prev.bakeryLots,
        bakeryRecipes: prev.bakeryRecipes.map((r) =>
          r.id === payload.recipeId
            ? {
                ...r,
                recentBatches: [{ batchId: id, date: "Today", yield: `${payload.yieldTarget} ${created.unitLabel}`, qa: "BAKING" }, ...r.recentBatches],
              }
            : r,
        ),
      }));
      if (isQuarantined) {
        toast.warning(`Batch ${id} launched — WARNING: lot ${payload.flourLot} is QUARANTINED.`);
      } else if (isLow) {
        toast.warning(`Batch ${id} launched & deducted ${deductKg} kg from ${payload.flourLot} (LOW stock alert).`);
      } else {
        toast.success(`Batch ${id} launched on ${payload.station} · auto-deducted ${deductKg} kg from ${payload.flourLot}.`);
      }
      return created;
    },
    [state],
  );

  const startBakeryBatch = useCallback((batchId: string) => {
    setState((prev) => ({
      ...prev,
      bakeryBatches: prev.bakeryBatches.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: "BAKING",
              stage: "BAKING",
              elapsedMinutes: Math.max(1, b.elapsedMinutes),
              stageLog: b.stageLog.map((s, idx) =>
                idx === 0 ? { ...s, status: "DONE" } : idx === 2 ? { ...s, status: "ACTIVE" } : s,
              ),
              events: [{ time: nowHHMM(), text: `Batch started on ${b.station}.` }, ...b.events],
            }
          : b,
      ),
      bakeryOrders: prev.bakeryOrders.map((o) =>
        o.lineItems.some((li) => li.batchId === batchId)
          ? {
              ...o,
              status: o.status === "DISPATCHED" ? o.status : "IN_PRODUCTION",
              lineItems: o.lineItems.map((li) =>
                li.batchId === batchId ? { ...li, status: "IN_OVEN" as const } : li,
              ),
            }
          : o,
      ),
    }));
    toast.success(`${batchId} started — production run active.`);
  }, []);

  const startBulkFermentation = useCallback((batchId: string) => {
    setState((prev) => ({
      ...prev,
      bakeryBatches: prev.bakeryBatches.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: "PROOFING",
              stage: "BULK_FERMENT",
              stageLog: b.stageLog.map((s, idx) =>
                idx === 0 ? { ...s, status: "DONE" } : idx === 1 ? { ...s, status: "ACTIVE" } : s,
              ),
              events: [{ time: nowHHMM(), text: `Moved to Bulk Fermentation & Retard schedule.` }, ...b.events],
            }
          : b,
      ),
      bakeryOrders: prev.bakeryOrders.map((o) =>
        o.lineItems.some((li) => li.batchId === batchId)
          ? {
              ...o,
              lineItems: o.lineItems.map((li) =>
                li.batchId === batchId ? { ...li, status: "PROOFING" as const } : li,
              ),
            }
          : o,
      ),
    }));
    toast.success(`${batchId} moved to Bulk Fermentation.`);
  }, []);

  const logDamperVent = useCallback((batchId: string) => {
    const ts = nowHHMM();
    setState((prev) => ({
      ...prev,
      bakeryBatches: prev.bakeryBatches.map((b) =>
        b.id === batchId
          ? {
              ...b,
              steamPct: Math.max(0, b.steamPct - 35),
              damperVented: true,
              stageLog: b.stageLog.map((s) =>
                s.status === "ACTIVE"
                  ? {
                      ...s,
                      reading: `Damper vent open (${ts})`,
                      checkedBy: prev.user.name,
                      timestamp: ts,
                    }
                  : s,
              ),
              events: [{ time: ts, text: "Damper vent logged. Steam exhaust active." }, ...b.events],
            }
          : b,
      ),
    }));
    toast.success(`Damper vent logged on ${batchId}. Steam exhaust active.`);
  }, []);

  const setBakeryBatchTemplate = useCallback((batchId: string, template: BakeryProductTemplate) => {
    const ts = nowHHMM();
    const def = PRODUCT_TEMPLATES[template];
    setState((prev) => ({
      ...prev,
      bakeryBatches: prev.bakeryBatches.map((b) => {
        if (b.id !== batchId) return b;
        const recipe = prev.bakeryRecipes.find((r) => r.id === b.recipeId);
        return {
          ...b,
          productTemplate: template,
          finalCheck: {
            holdingMode: b.finalCheck?.holdingMode ?? def.defaultHolding,
            bestBefore: b.finalCheck?.bestBefore ?? b.bestBefore,
            ...b.finalCheck,
          },
          stageLog: def.buildStages({
            station: b.station,
            flourLot: b.flourLot,
            priority: b.priority,
            window: b.window,
            bakeTempC: b.targetTempC,
            bakeMinutes: b.totalMinutes,
            steamSeconds: b.steamPulseSec,
            coldProofHours: recipe?.coldProofHours ?? 12,
            hydrationPct: b.hydrationPct,
          }),
          events: [{ time: ts, text: `Checklist template set to ${def.label}.` }, ...b.events],
        };
      }),
    }));
    toast.success(`Template switched to ${def.label}.`);
  }, []);

  const updateBakeryBatchStage = useCallback(
    (
      batchId: string,
      stageIndex: number,
      patch: { reading?: string; status?: "DONE" | "ACTIVE" | "QUEUED" | "PENDING" },
    ) => {
      const ts = nowHHMM();
      setState((prev) => ({
        ...prev,
        bakeryBatches: prev.bakeryBatches.map((b) => {
          if (b.id !== batchId) return b;
          const nextStages = b.stageLog.map((s, idx) => {
            if (idx !== stageIndex) return s;
            return {
              ...s,
              reading: patch.reading !== undefined ? patch.reading : s.reading,
              status: patch.status !== undefined ? patch.status : s.status,
              checkedBy: prev.user.name,
              timestamp: ts,
            };
          });
          // If marked DONE, promote the next QUEUED stage to ACTIVE automatically
          if (patch.status === "DONE" && stageIndex + 1 < nextStages.length && nextStages[stageIndex + 1].status === "QUEUED") {
            nextStages[stageIndex + 1] = { ...nextStages[stageIndex + 1], status: "ACTIVE" };
          }
          const targetStage = b.stageLog[stageIndex]?.stage ?? `Stage ${stageIndex + 1}`;
          const evText =
            patch.status === "DONE"
              ? `${targetStage} checked off${patch.reading ? `: ${patch.reading}` : ""}.`
              : `${targetStage} reading updated: ${patch.reading ?? nextStages[stageIndex]?.reading ?? ""}.`;
          return {
            ...b,
            stageLog: nextStages,
            events: [{ time: ts, text: evText }, ...b.events],
          };
        }),
      }));
    },
    [],
  );

  const verifyBakeryManifestItem = useCallback(
    (
      batchId: string,
      index: number,
      patch: { checked?: boolean; actualLotId?: string; actualQty?: number },
    ) => {
      const ts = nowHHMM();
      setState((prev) => ({
        ...prev,
        bakeryBatches: prev.bakeryBatches.map((b) => {
          if (b.id !== batchId) return b;
          const nextManifest = b.manifest.map((m, idx) => {
            if (idx !== index) return m;
            return {
              ...m,
              ...patch,
              verifiedBy: prev.user.name,
              verifiedAt: ts,
            };
          });
          const item = b.manifest[index];
          const logText =
            patch.checked === true
              ? `Verified ${item?.name ?? "ingredient"} (${patch.actualLotId ?? item?.actualLotId ?? item?.lotRef}${patch.actualQty !== undefined ? ` · ${patch.actualQty}` : ""}).`
              : `Updated lot/weight record for ${item?.name ?? "ingredient"}.`;
          return {
            ...b,
            manifest: nextManifest,
            events: patch.checked === true ? [{ time: ts, text: logText }, ...b.events] : b.events,
          };
        }),
      }));
    },
    [],
  );

  const updateBakeryFinalCheck = useCallback((batchId: string, patch: Partial<BakeryFinalCheck>) => {
    const ts = nowHHMM();
    setState((prev) => ({
      ...prev,
      bakeryBatches: prev.bakeryBatches.map((b) => {
        if (b.id !== batchId) return b;
        const merged: BakeryFinalCheck = {
          holdingMode: b.finalCheck?.holdingMode ?? "AMBIENT",
          bestBefore: b.finalCheck?.bestBefore ?? b.bestBefore,
          ...b.finalCheck,
          ...patch,
          checkedBy: prev.user.name,
          checkedAt: ts,
        };
        return {
          ...b,
          bestBefore: merged.bestBefore || b.bestBefore,
          finalCheck: merged,
          events: [
            {
              time: ts,
              text: `Final check saved (${merged.holdingMode}${merged.coreTempC !== undefined ? ` · ${merged.coreTempC}°C core` : ""}${merged.avgUnitWeightG !== undefined ? ` · ${merged.avgUnitWeightG}g avg` : ""} · BB ${merged.bestBefore}).`,
            },
            ...b.events,
          ],
        };
      }),
    }));
    toast.success(`Final check & shelf-life label saved for ${batchId}.`);
  }, []);

  const pauseBakeryBatch = useCallback((batchId: string, reason?: string) => {
    const ts = nowHHMM();
    const note = reason?.trim() || "Line hold / schedule adjustment";
    setState((prev) => ({
      ...prev,
      bakeryBatches: prev.bakeryBatches.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: "PAUSED",
              pausedReason: note,
              events: [{ time: ts, text: `Batch paused: ${note}.` }, ...b.events],
            }
          : b,
      ),
    }));
    toast.warning(`${batchId} paused.`);
  }, []);

  const resumeBakeryBatch = useCallback((batchId: string) => {
    const ts = nowHHMM();
    setState((prev) => ({
      ...prev,
      bakeryBatches: prev.bakeryBatches.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: b.stage === "QUEUED" ? "QUEUED" : b.stage === "PROOFING" || b.stage === "BULK_FERMENT" ? "PROOFING" : "BAKING",
              pausedReason: undefined,
              events: [{ time: ts, text: "Batch resumed into active production." }, ...b.events],
            }
          : b,
      ),
    }));
    toast.success(`${batchId} resumed.`);
  }, []);

  const cancelBakeryBatch = useCallback((batchId: string, reason: string) => {
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      toast.error("Please enter a short reason to cancel this batch.");
      return;
    }
    const ts = nowHHMM();
    setState((prev) => ({
      ...prev,
      bakeryBatches: prev.bakeryBatches.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: "CANCELLED",
              cancelReason: trimmed,
              events: [{ time: ts, text: `Batch CANCELLED by ${prev.user.name}: ${trimmed}.` }, ...b.events],
            }
          : b,
      ),
    }));
    toast.warning(`${batchId} cancelled.`);
  }, []);

  const duplicateBakeryBatch = useCallback(
    (batchId: string): BakeryBatch | null => {
      const src = state.bakeryBatches.find((b) => b.id === batchId);
      if (!src) return null;
      const recipe = state.bakeryRecipes.find((r) => r.id === src.recipeId);
      const todayISO = toISOShortDate();
      const effSeq = resolveEffectiveSequence(state.bakerySettings);
      const newId = formatBakeryBatchCode(state.bakerySettings, {
        recipe: recipe ?? { id: src.recipeId, name: src.product },
        wave: src.wave,
        seqOverride: effSeq,
      });
      const ts = nowHHMM();
      const dup: BakeryBatch = {
        ...src,
        id: newId,
        status: "QUEUED",
        stage: "QUEUED",
        yieldDone: 0,
        elapsedMinutes: 0,
        damperVented: false,
        qaSignedBy: undefined,
        pausedReason: undefined,
        cancelReason: undefined,
        splitFromBatchId: undefined,
        scrapRework: [],
        manifest: src.manifest.map((m) => ({
          name: m.name,
          lotRef: m.lotRef,
          qty: m.qty,
        })),
        stageLog: src.stageLog.map((s, idx) => ({
          stage: s.stage,
          window: s.window,
          reading: idx === 0 ? `Duplicated from ${src.id}` : "Pending",
          status: idx === 0 ? "ACTIVE" : "QUEUED",
        })),
        finalCheck: {
          holdingMode: src.finalCheck?.holdingMode ?? "AMBIENT",
          bestBefore: src.bestBefore,
        },
        events: [{ time: ts, text: `Duplicated from ${src.id} by ${state.user.name}.` }],
      };
      setState((prev) => ({
        ...prev,
        bakeryBatches: [dup, ...prev.bakeryBatches],
        bakerySettings: {
          ...prev.bakerySettings,
          nextSeq: effSeq + 1,
          lastSeqDate: todayISO,
        },
      }));
      toast.success(`Duplicated ${src.id} as ${newId}.`);
      return dup;
    },
    [state.bakeryBatches, state.bakeryRecipes, state.bakerySettings, state.user.name],
  );

  const splitBakeryBatch = useCallback(
    (batchId: string, splitQty: number, station?: string): BakeryBatch | null => {
      const src = state.bakeryBatches.find((b) => b.id === batchId);
      if (!src) return null;
      const qty = Math.floor(Number(splitQty));
      if (qty <= 0 || qty >= src.yieldTarget) {
        toast.error(`Split quantity must be between 1 and ${src.yieldTarget - 1} ${src.unitLabel}.`);
        return null;
      }
      const recipe = state.bakeryRecipes.find((r) => r.id === src.recipeId);
      const todayISO = toISOShortDate();
      const effSeq = resolveEffectiveSequence(state.bakerySettings);
      const childId = formatBakeryBatchCode(state.bakerySettings, {
        recipe: recipe ?? { id: src.recipeId, name: src.product },
        wave: src.wave,
        seqOverride: effSeq,
      });
      const childFactor = qty / src.yieldTarget;
      const parentRemaining = src.yieldTarget - qty;
      const parentFactor = parentRemaining / src.yieldTarget;
      const ts = nowHHMM();

      const child: BakeryBatch = {
        ...src,
        id: childId,
        station: station || src.station,
        yieldTarget: qty,
        yieldDone: 0,
        doughWeightKg: Number((src.doughWeightKg * childFactor).toFixed(1)),
        splitFromBatchId: src.id,
        status: src.status === "CANCELLED" ? "QUEUED" : src.status === "RELEASED" ? "QUEUED" : src.status,
        qaSignedBy: undefined,
        scrapRework: [],
        manifest: src.manifest.map((m) => ({
          name: m.name,
          lotRef: m.lotRef,
          qty: scaleQtyString(m.qty, childFactor),
        })),
        stageLog: src.stageLog.map((s) => ({ ...s })),
        finalCheck: {
          holdingMode: src.finalCheck?.holdingMode ?? "AMBIENT",
          bestBefore: src.bestBefore,
        },
        events: [
          { time: ts, text: `Split from parent ${src.id} (${qty} ${src.unitLabel} assigned to ${station || src.station}).` },
        ],
      };

      setState((prev) => ({
        ...prev,
        bakeryBatches: [
          child,
          ...prev.bakeryBatches.map((b) =>
            b.id !== src.id
              ? b
              : {
                  ...b,
                  yieldTarget: parentRemaining,
                  yieldDone: Math.min(b.yieldDone, parentRemaining),
                  doughWeightKg: Number((b.doughWeightKg * parentFactor).toFixed(1)),
                  manifest: b.manifest.map((m) => ({
                    ...m,
                    qty: scaleQtyString(m.qty, parentFactor),
                  })),
                  events: [
                    { time: ts, text: `Split ${qty} ${b.unitLabel} to child batch ${childId} (${parentRemaining} remaining).` },
                    ...b.events,
                  ],
                },
          ),
        ],
        bakerySettings: {
          ...prev.bakerySettings,
          nextSeq: effSeq + 1,
          lastSeqDate: todayISO,
        },
      }));
      toast.success(`Split ${qty} ${src.unitLabel} into new batch ${childId}.`);
      return child;
    },
    [state.bakeryBatches, state.bakeryRecipes, state.bakerySettings],
  );

  const unloadBatchToQa = useCallback((batchId: string) => {
    const ts = nowHHMM();
    setState((prev) => {
      const target = prev.bakeryBatches.find((b) => b.id === batchId);
      if (!target) return prev;
      const exists = prev.bakeryQa.some((q) => q.batchId === batchId);
      const newQa: BakeryQaCheck[] = !exists
        ? [
            {
              id: `BQA-${batchId.replace(/[^0-9]/g, "") || Date.now().toString().slice(-4)}`,
              batchId,
              recipeId: target.recipeId,
              product: target.product,
              baker: target.baker,
              station: target.station,
              yieldLabel: `${target.yieldTarget} ${target.unitLabel}`,
              flourLot: target.flourLot,
              butterLot: target.butterLot,
              bestBefore: target.bestBefore,
              unloadedAt: ts,
              coolingMinutes: 0,
              coreTempC: 34.2,
              targetCoreTempC: 35.0,
              avgWeightLabel: "Pending sample",
              allergenBadge: `${(target.allergens[0] ?? "WHEAT").toUpperCase()} · CHECK`,
              allergens: target.allergens,
              inspector: "S. Chen (QA Manager)",
              status: "QA_HOLD",
              checks: [
                { id: "n1", title: "1. Core Internal Temperature (Cooling Gate)", detail: "Probe center after 25 min ambient cooling.", spec: "Target <35 °C", measured: "34.2 °C", passed: true },
                { id: "n2", title: "2. Average Unit Weight Verification (n=12)", detail: "Sample across rack decks.", spec: "±2.5% tolerance", measured: "Pending", passed: null },
                { id: "n3", title: "3. Crust Color & Bake Score", detail: "Visual & internal crumb check.", spec: "≥ 8.0 / 10", measured: "Pending", passed: null },
                { id: "n4", title: "4. Allergen Declaration & Line Clearance", detail: `Apply ${target.allergens.join(", ")} labels.`, spec: "VERIFIED", measured: "Pending", passed: null },
                { id: "n5", title: "5. Metal Detection CCP-3 Scan", detail: "Confirm test wand & zero rejects.", spec: "0 Rejects", measured: "Pending", passed: null },
              ],
              timeline: [
                { label: "Auto-routed to CCP-2 QA Gate", time: ts },
                { label: `Unloaded from ${target.station}`, time: ts },
              ],
              notes: "Unloaded from oven and routed directly to Post-Bake QA Gate.",
            },
            ...prev.bakeryQa,
          ]
        : prev.bakeryQa;

      return {
        ...prev,
        bakeryBatches: prev.bakeryBatches.map((b) =>
          b.id === batchId
            ? {
                ...b,
                status: "QA_HOLD",
                stage: "QA_HOLD",
                yieldDone: b.yieldTarget,
                events: [{ time: ts, text: "Unloaded and routed to Post-Bake QA Gate (CCP-2)." }, ...b.events],
              }
            : b,
        ),
        bakeryQa: newQa,
        bakeryOrders: prev.bakeryOrders.map((o) =>
          o.lineItems.some((li) => li.batchId === batchId)
            ? {
                ...o,
                status: o.status === "DISPATCHED" ? o.status : "QA_PENDING",
                lineItems: o.lineItems.map((li) =>
                  li.batchId === batchId ? { ...li, status: "QA_HOLD" as const } : li,
                ),
              }
            : o,
        ),
      };
    });
    toast.success(`Batch ${batchId} unloaded and routed to Post-Bake QA Gate.`);
  }, []);

  const toggleBakeryQaCheck = useCallback((qaId: string, checkId: string) => {
    setState((prev) => ({
      ...prev,
      bakeryQa: prev.bakeryQa.map((q) =>
        q.id === qaId || q.batchId === qaId
          ? {
              ...q,
              checks: q.checks.map((c) =>
                c.id === checkId
                  ? { ...c, passed: c.passed === true ? false : true }
                  : c,
              ),
            }
          : q,
      ),
    }));
  }, []);

  const setBakeryQaDisposition = useCallback(
    (qaId: string, status: BakeryQaCheck["status"], notes: string, inspector?: string) => {
      const ts = nowHHMM();
      setState((prev) => {
        const target = prev.bakeryQa.find((q) => q.id === qaId || q.batchId === qaId);
        if (!target) return prev;
        const signer = inspector ?? target.inspector;
        return {
          ...prev,
          bakeryQa: prev.bakeryQa.map((q) =>
            q.id === target.id
              ? {
                  ...q,
                  status,
                  inspector: signer,
                  notes: notes || q.notes,
                  timeline: [{ label: `${status === "RELEASED" ? "Approved & Released" : "Hold Escalated"} (${signer})`, time: ts }, ...q.timeline],
                }
              : q,
          ),
          bakeryBatches: prev.bakeryBatches.map((b) =>
            b.id === target.batchId
              ? {
                  ...b,
                  status: status === "RELEASED" ? "RELEASED" : "QA_HOLD",
                  stage: status === "RELEASED" ? "RELEASED" : "QA_HOLD",
                  qaSignedBy: status === "RELEASED" ? signer.split(" (")[0] : undefined,
                  events: [{ time: ts, text: `QA ${status} by ${signer}.` }, ...b.events],
                }
              : b,
          ),
          bakeryRoutes:
            status === "RELEASED"
              ? prev.bakeryRoutes.map((r) =>
                  r.blockingBatchId === target.batchId
                    ? { ...r, status: "LOADING", blockingBatchId: undefined, qaGateNote: "All Batches Cleared" }
                    : r,
                )
              : prev.bakeryRoutes,
          bakeryOrders:
            status === "RELEASED"
              ? prev.bakeryOrders.map((o) => {
                  if (!o.lineItems.some((li) => li.batchId === target.batchId)) return o;
                  const nextItems = o.lineItems.map((li) =>
                    li.batchId === target.batchId ? { ...li, status: "RELEASED" as const } : li,
                  );
                  const allReleased = nextItems.every((li) => li.status === "RELEASED" || li.status === "READY");
                  return {
                    ...o,
                    lineItems: nextItems,
                    status: allReleased && o.status !== "DISPATCHED" ? "QA_RELEASED" : o.status,
                  };
                })
              : prev.bakeryOrders,
        };
      });
      toast.success(
        status === "RELEASED"
          ? "Batch approved and released for packing & route loading."
          : "QA hold escalated — dispatch remains blocked.",
      );
    },
    [],
  );

  const createBakeryRecipe = useCallback(
    (recipe: Omit<BakeryRecipe, "recentBatches" | "revision" | "updatedAt" | "updatedBy">) => {
      setState((prev) => ({
        ...prev,
        bakeryRecipes: [
          {
            ...recipe,
            revision: 1,
            updatedAt: "Dec 21, 2026",
            updatedBy: prev.user.name,
            recentBatches: [],
          },
          ...prev.bakeryRecipes,
        ],
      }));
      toast.success(`Recipe ${recipe.id} (${recipe.name}) created as Revision 1.`);
    },
    [],
  );

  const updateBakeryRecipe = useCallback((recipe: BakeryRecipe) => {
    const nextRev = recipe.revision + 1;
    setState((prev) => ({
      ...prev,
      bakeryRecipes: prev.bakeryRecipes.map((r) =>
        r.id === recipe.id ? { ...recipe, revision: nextRev, updatedAt: "Dec 21, 2026", updatedBy: prev.user.name } : r,
      ),
    }));
    toast.success(`Recipe formula changes saved to Revision ${nextRev}.`);
  }, []);

  const receiveBakeryLot = useCallback((lot: BakeryIngredientLot) => {
    setState((prev) => ({ ...prev, bakeryLots: [lot, ...prev.bakeryLots] }));
    toast.success(`Received lot ${lot.id} (${lot.qtyOnHand} ${lot.unit}).`);
  }, []);

  const adjustBakeryLotQty = useCallback((lotId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      bakeryLots: prev.bakeryLots.map((l) => {
        if (l.id !== lotId) return l;
        const nextQty = Math.max(0, Math.round((l.qtyOnHand + delta) * 100) / 100);
        const lowThreshold = l.category === "INCLUSION" || l.category === "YEAST" ? 2 : 80;
        const nextStatus =
          l.status === "QUARANTINE"
            ? l.status
            : nextQty < lowThreshold
              ? ("LOW" as const)
              : l.status === "LOW"
                ? ("RELEASED" as const)
                : l.status;
        return { ...l, qtyOnHand: nextQty, status: nextStatus };
      }),
    }));
  }, []);

  const updateBakeryLotStatus = useCallback((lotId: string, status: BakeryIngredientLot["status"]) => {
    setState((prev) => ({
      ...prev,
      bakeryLots: prev.bakeryLots.map((l) => (l.id === lotId ? { ...l, status } : l)),
    }));
    toast.info(`Lot ${lotId} marked ${status.replace(/_/g, " ")}.`);
  }, []);

  const updateBakeryRouteOrderStatus = useCallback(
    (routeId: string, orderId: string, status: "LOADED" | "PACKING" | "DELIVERED") => {
      setState((prev) => ({
        ...prev,
        bakeryRoutes: prev.bakeryRoutes.map((r) =>
          r.id === routeId
            ? { ...r, orders: r.orders.map((o) => (o.orderId === orderId ? { ...o, status } : o)) }
            : r,
        ),
      }));
      toast.success(`${orderId} marked ${status}`);
    },
    [],
  );

  const adjustRouteCrates = useCallback((routeId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      bakeryRoutes: prev.bakeryRoutes.map((r) =>
        r.id === routeId
          ? { ...r, cratesLoaded: Math.min(r.cratesTotal, Math.max(0, r.cratesLoaded + delta)) }
          : r,
      ),
    }));
  }, []);

  const dispatchBakeryRoute = useCallback((routeId: string) => {
    const ts = nowHHMM();
    setState((prev) => ({
      ...prev,
      bakeryRoutes: prev.bakeryRoutes.map((r) =>
        r.id === routeId
          ? {
              ...r,
              status: "DISPATCHED",
              departedAt: ts,
              departure: `Departed ${ts}`,
              cratesLoaded: r.cratesTotal,
              orders: r.orders.map((o) => ({ ...o, status: "DELIVERED" })),
            }
          : r,
      ),
    }));
    toast.success(`Route ${routeId} dispatched at ${ts}.`);
  }, []);

  const saveBakerySettings = useCallback((bakerySettings: BakerySettingsState) => {
    setState((prev) => ({ ...prev, bakerySettings }));
    toast.success("Bakery settings updated.");
  }, []);

  return (
    <ScaceContext.Provider
      value={{
        ...state,
        nav,
        commandOpen,
        setCommandOpen,
        navigate,
        switchFacility,
        setBranch,
        setUserRole,
        updateConnection,
        signInUser,
        resetDemoData,
        api,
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
        formatBakeryBatchId,
        updateBakeryOrderStatus,
        addBakeryOrderLineItem,
        updateBakeryOrderLineItem,
        removeBakeryOrderLineItem,
        queueOrderLineItem,
        queueAllOrderLineItems,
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

export function useScace() {
  const ctx = useContext(ScaceContext);
  if (!ctx) throw new Error("useScace must be used within ScaceProvider");
  return ctx;
}
