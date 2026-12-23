import type { FacilityMode, NavState, RouteId } from "@/src/types/scace";

const ROUTE_TO_PATH: Record<RouteId, string> = {
  setup: "/setup",
  signin: "/signin",

  // Factory
  "f-command": "/f/command",
  "f-orders": "/f/orders",
  "f-order-detail": "/f/orders",
  "f-dispatch": "/f/dispatch",
  "f-operator": "/f/operator",
  "f-task-detail": "/f/operator",
  "f-qa": "/f/qa",
  "f-qa-detail": "/f/qa",
  "f-batches": "/f/batches",
  "f-batch-detail": "/f/batches",
  "f-engineering": "/f/engineering",
  "f-spec-detail": "/f/engineering",
  "f-inventory": "/f/inventory",
  "f-lot-detail": "/f/inventory",
  "f-shortages": "/f/shortages",
  "f-fulfillment": "/f/fulfillment",
  "f-fulfillment-detail": "/f/fulfillment",
  "f-approvals": "/f/approvals",
  "f-approval-detail": "/f/approvals",
  "f-workflows": "/f/workflows",
  "f-workflow-detail": "/f/workflows",
  "f-settings": "/f/settings",

  // Bakery
  "b-command": "/b/command",
  "b-orders": "/b/orders",
  "b-order-detail": "/b/orders",
  "b-schedule": "/b/schedule",
  "b-station": "/b/station",
  "b-qa": "/b/qa",
  "b-qa-detail": "/b/qa",
  "b-batches": "/b/batches",
  "b-batch-detail": "/b/batches",
  "b-new-batch": "/b/batches/new",
  "b-recipes": "/b/recipes",
  "b-recipe-detail": "/b/recipes",
  "b-create-recipe": "/b/recipes/new",
  "b-inventory": "/b/inventory",
  "b-shortages": "/b/shortages",
  "b-fulfillment": "/b/fulfillment",
  "b-approvals": "/b/approvals",
  "b-approval-detail": "/b/approvals",
  "b-workflows": "/b/workflows",
  "b-workflow-detail": "/b/workflows",
  "b-settings": "/b/settings",

  // Fallback
  "not-found": "/not-found",
};

const DETAIL_MAP: Record<string, RouteId> = {
  "/f/orders": "f-order-detail",
  "/f/operator": "f-task-detail",
  "/f/qa": "f-qa-detail",
  "/f/batches": "f-batch-detail",
  "/f/engineering": "f-spec-detail",
  "/f/inventory": "f-lot-detail",
  "/f/fulfillment": "f-fulfillment-detail",
  "/f/approvals": "f-approval-detail",
  "/f/workflows": "f-workflow-detail",
  "/b/orders": "b-order-detail",
  "/b/qa": "b-qa-detail",
  "/b/batches": "b-batch-detail",
  "/b/recipes": "b-recipe-detail",
  "/b/approvals": "b-approval-detail",
  "/b/workflows": "b-workflow-detail",
};

const EXACT_MAP: Record<string, RouteId> = {
  "/setup": "setup",
  "/signin": "signin",
  "/login": "signin",
  "/not-found": "not-found",
  "/f": "f-command",
  "/f/command": "f-command",
  "/f/orders": "f-orders",
  "/f/dispatch": "f-dispatch",
  "/f/operator": "f-operator",
  "/f/qa": "f-qa",
  "/f/batches": "f-batches",
  "/f/engineering": "f-engineering",
  "/f/inventory": "f-inventory",
  "/f/shortages": "f-shortages",
  "/f/fulfillment": "f-fulfillment",
  "/f/approvals": "f-approvals",
  "/f/workflows": "f-workflows",
  "/f/settings": "f-settings",
  "/b": "b-command",
  "/b/command": "b-command",
  "/b/orders": "b-orders",
  "/b/schedule": "b-schedule",
  "/b/station": "b-station",
  "/b/qa": "b-qa",
  "/b/batches": "b-batches",
  "/b/batches/new": "b-new-batch",
  "/b/recipes": "b-recipes",
  "/b/recipes/new": "b-create-recipe",
  "/b/inventory": "b-inventory",
  "/b/shortages": "b-shortages",
  "/b/fulfillment": "b-fulfillment",
  "/b/approvals": "b-approvals",
  "/b/workflows": "b-workflows",
  "/b/settings": "b-settings",
};

const DETAIL_ROUTE_SET = new Set<RouteId>(Object.values(DETAIL_MAP));

export function isPublicRoute(route: RouteId): boolean {
  return route === "setup" || route === "signin";
}

export function getRouteFacility(route: RouteId): FacilityMode | null {
  if (route.startsWith("b-")) return "bakery";
  if (route.startsWith("f-")) return "factory";
  return null;
}

export function getDefaultRouteForFacility(mode: FacilityMode): RouteId {
  return mode === "bakery" ? "b-command" : "f-command";
}

export function isDetailRoute(route: RouteId): boolean {
  return DETAIL_ROUTE_SET.has(route);
}

export function navToHash(nav: NavState): string {
  const base = ROUTE_TO_PATH[nav.route] ?? "/not-found";
  if (
    nav.entityId &&
    nav.route !== "b-new-batch" &&
    nav.route !== "b-create-recipe" &&
    nav.route !== "setup" &&
    nav.route !== "signin" &&
    nav.route !== "not-found"
  ) {
    return `#${base}/${encodeURIComponent(nav.entityId)}`;
  }
  return `#${base}`;
}

export function hashToNav(rawHash: string): NavState | null {
  const clean = rawHash.replace(/^#/, "").trim();
  if (!clean || clean === "/") return null;
  const withoutQuery = clean.split("?")[0] ?? clean;
  const normalized = withoutQuery.replace(/\/+$/, "") || "/";
  const path = normalized.startsWith("/") ? normalized : `/${normalized}`;

  if (EXACT_MAP[path]) {
    return { route: EXACT_MAP[path] };
  }

  const segments = path.split("/").filter(Boolean);
  if (segments.length >= 3) {
    const parent = `/${segments[0]}/${segments[1]}`;
    let entityId = "";
    try {
      entityId = decodeURIComponent(segments.slice(2).join("/"));
    } catch {
      return null;
    }
    const detailRoute = DETAIL_MAP[parent];
    if (detailRoute && entityId) {
      return { route: detailRoute, entityId };
    }
  }

  return null;
}
