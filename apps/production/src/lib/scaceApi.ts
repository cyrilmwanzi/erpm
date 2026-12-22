import { scaceProxyRequest, type ScaceApiResponse } from "@/src/lib/tauriBridge";
import type {
  ApprovalRequest,
  BakeryBatch,
  BakeryIngredientLot,
  BakeryOrder,
  BakeryQaCheck,
  BakeryRecipe,
  BakeryRoute,
  BakerySettingsState,
  ConnectionConfig,
  EngineeringSpec,
  FactoryBatch,
  FactoryOrder,
  FactorySettingsState,
  FulfillmentOrder,
  InventoryLot,
  QaInspection,
  WorkflowRule,
} from "@/src/types/scace";

export interface LotRecallSummary {
  lotId: string;
  facility: "factory" | "bakery";
  impactedBatchIds: string[];
  impactedOrderIds: string[];
  impactedQaIds: string[];
  impactedShipmentOrRouteIds: string[];
}

/**
 * Typed REST client contract matching api.scace.io (docs.scace.io).
 * Routes transparently through `scaceProxyRequest`:
 * - Mock mode (current default): zero network I/O, resolves typed envelopes locally.
 * - Tauri v2 desktop live mode: forwards strictly via Rust `api_proxy` with OS keyring auth.
 */
export function createScaceApiClient(getConfig: () => ConnectionConfig) {
  const req = <T,>(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    path: string,
    body?: unknown,
  ): Promise<ScaceApiResponse<T>> => scaceProxyRequest<T>({ method, path, body }, getConfig());

  return {
    health: () => req<{ status: string; version: string }>("GET", "/health"),

    factory: {
      listOrders: () => req<FactoryOrder[]>("GET", "/production/orders"),
      updateOrderStatus: (id: string, status: FactoryOrder["status"]) =>
        req<FactoryOrder>("PATCH", `/production/orders/${encodeURIComponent(id)}`, { status }),
      listBatches: () => req<FactoryBatch[]>("GET", "/production/batches"),
      createBatch: (payload: Partial<FactoryBatch>) =>
        req<FactoryBatch>("POST", "/production/batches", payload),
      updateBatch: (id: string, patch: Partial<FactoryBatch>) =>
        req<FactoryBatch>("PATCH", `/production/batches/${encodeURIComponent(id)}`, patch),
      listQa: () => req<QaInspection[]>("GET", "/production/qa"),
      commitQaDisposition: (qaId: string, status: QaInspection["status"], notes: string) =>
        req<QaInspection>("POST", `/production/qa/${encodeURIComponent(qaId)}/disposition`, { status, notes }),
      listSpecs: () => req<EngineeringSpec[]>("GET", "/production/specs"),
      saveSpec: (spec: EngineeringSpec) =>
        req<EngineeringSpec>("PUT", `/production/specs/${encodeURIComponent(spec.id)}`, spec),
      listLots: () => req<InventoryLot[]>("GET", "/production/inventory/lots"),
      receiveLot: (lot: InventoryLot) =>
        req<InventoryLot>("POST", "/production/inventory/lots", lot),
      adjustLot: (lotId: string, delta: number, reason?: string) =>
        req<InventoryLot>("POST", `/production/inventory/lots/${encodeURIComponent(lotId)}/adjust`, { delta, reason }),
      listFulfillments: () => req<FulfillmentOrder[]>("GET", "/production/fulfillment"),
      releaseShipment: (orderId: string) =>
        req<FulfillmentOrder>("POST", `/production/fulfillment/${encodeURIComponent(orderId)}/release`),
      listApprovals: () => req<ApprovalRequest[]>("GET", "/production/approvals"),
      decideApproval: (id: string, decision: "APPROVED" | "REJECTED") =>
        req<ApprovalRequest>("POST", `/production/approvals/${encodeURIComponent(id)}/decision`, { decision }),
      listWorkflows: () => req<WorkflowRule[]>("GET", "/production/workflows"),
      saveSettings: (settings: FactorySettingsState) =>
        req<FactorySettingsState>("PUT", "/production/settings", settings),
    },

    bakery: {
      listOrders: () => req<BakeryOrder[]>("GET", "/bakery/orders"),
      listBatches: () => req<BakeryBatch[]>("GET", "/bakery/batches"),
      createBatch: (payload: Partial<BakeryBatch>) =>
        req<BakeryBatch>("POST", "/bakery/batches", payload),
      logDamperVent: (batchId: string) =>
        req<BakeryBatch>("POST", `/bakery/batches/${encodeURIComponent(batchId)}/damper-vent`),
      unloadToQa: (batchId: string) =>
        req<BakeryQaCheck>("POST", `/bakery/batches/${encodeURIComponent(batchId)}/unload-qa`),
      listQa: () => req<BakeryQaCheck[]>("GET", "/bakery/qa"),
      commitQaDisposition: (qaId: string, status: BakeryQaCheck["status"], notes: string) =>
        req<BakeryQaCheck>("POST", `/bakery/qa/${encodeURIComponent(qaId)}/disposition`, { status, notes }),
      listRecipes: () => req<BakeryRecipe[]>("GET", "/bakery/recipes"),
      saveRecipe: (recipe: BakeryRecipe) =>
        req<BakeryRecipe>("PUT", `/bakery/recipes/${encodeURIComponent(recipe.id)}`, recipe),
      listLots: () => req<BakeryIngredientLot[]>("GET", "/bakery/inventory/lots"),
      receiveLot: (lot: BakeryIngredientLot) =>
        req<BakeryIngredientLot>("POST", "/bakery/inventory/lots", lot),
      listRoutes: () => req<BakeryRoute[]>("GET", "/bakery/routes"),
      dispatchRoute: (routeId: string) =>
        req<BakeryRoute>("POST", `/bakery/routes/${encodeURIComponent(routeId)}/dispatch`),
      saveSettings: (settings: BakerySettingsState) =>
        req<BakerySettingsState>("PUT", "/bakery/settings", settings),
    },

    recall: {
      traceLot: (facility: "factory" | "bakery", lotId: string) =>
        req<LotRecallSummary>("GET", `/${facility === "factory" ? "production" : "bakery"}/recall/${encodeURIComponent(lotId)}`),
      quarantineCascade: (facility: "factory" | "bakery", lotId: string, reason: string) =>
        req<LotRecallSummary>("POST", `/${facility === "factory" ? "production" : "bakery"}/recall/${encodeURIComponent(lotId)}/quarantine`, { reason }),
    },
  };
}
