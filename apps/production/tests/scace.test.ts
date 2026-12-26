import test from "node:test";
import assert from "node:assert/strict";
import {
  getDefaultRouteForFacility,
  getRouteFacility,
  hashToNav,
  isPublicRoute,
  navToHash,
} from "../src/lib/routing.ts";
import {
  getRolePermissions,
  inferRoleKeyFromServerPermissions,
  inferRoleKeyFromTitle,
  resolveUserPermissions,
} from "../src/lib/permissions.ts";
import {
  createScaceFetchAdapter,
  normalizeApiBaseUrl,
  validateApiBaseUrl,
  type TauriProxyRequestPayload,
} from "../src/lib/tauriBridge.ts";
import {
  extractList,
  mapBatchesToBakery,
  mapBatchesToFactory,
  mapLotsToBakery,
  mapLotsToFactory,
} from "../src/lib/apiMappers.ts";
import { formatTime } from "../src/lib/utils.ts";

test("routing round-trips shared, factory, bakery, and governance routes", () => {
  assert.equal(navToHash({ route: "setup" }), "#/setup");
  assert.deepEqual(hashToNav("#/setup"), { route: "setup" });

  assert.equal(navToHash({ route: "signin" }), "#/signin");
  assert.deepEqual(hashToNav("#/signin"), { route: "signin" });
  assert.deepEqual(hashToNav("#/login"), { route: "signin" });

  assert.equal(navToHash({ route: "f-batch-detail", entityId: "BCH-2612-001" }), "#/f/batches/BCH-2612-001");
  assert.deepEqual(hashToNav("#/f/batches/BCH-2612-001"), {
    route: "f-batch-detail",
    entityId: "BCH-2612-001",
  });

  assert.equal(navToHash({ route: "b-recipe-detail", entityId: "RCP-SRD-04" }), "#/b/recipes/RCP-SRD-04");
  assert.deepEqual(hashToNav("#/b/recipes/RCP-SRD-04"), {
    route: "b-recipe-detail",
    entityId: "RCP-SRD-04",
  });

  assert.equal(navToHash({ route: "b-approvals" }), "#/b/approvals");
  assert.deepEqual(hashToNav("#/b/approvals/"), { route: "b-approvals" });
  assert.equal(navToHash({ route: "b-approval-detail", entityId: "APR-9" }), "#/b/approvals/APR-9");
  assert.deepEqual(hashToNav("#/b/approvals/APR-9?tab=diff"), {
    route: "b-approval-detail",
    entityId: "APR-9",
  });

  assert.equal(navToHash({ route: "b-workflows" }), "#/b/workflows");
  assert.deepEqual(hashToNav("#/b/workflows"), { route: "b-workflows" });
  assert.equal(navToHash({ route: "b-workflow-detail", entityId: "WF-02" }), "#/b/workflows/WF-02");
  assert.deepEqual(hashToNav("#/b/workflows/WF-02"), {
    route: "b-workflow-detail",
    entityId: "WF-02",
  });

  assert.equal(navToHash({ route: "b-new-batch" }), "#/b/batches/new");
  assert.deepEqual(hashToNav("#/b/batches/new"), { route: "b-new-batch" });

  assert.equal(isPublicRoute("setup"), true);
  assert.equal(isPublicRoute("signin"), true);
  assert.equal(isPublicRoute("f-batches"), false);
  assert.equal(getRouteFacility("b-approvals"), "bakery");
  assert.equal(getRouteFacility("f-approvals"), "factory");
  assert.equal(getDefaultRouteForFacility("bakery"), "b-command");
  assert.equal(getDefaultRouteForFacility("factory"), "f-command");

  assert.equal(hashToNav("#/nonexistent/route"), null);
  assert.equal(hashToNav("#/f/batches/%E0%A4%A"), null);
});

test("RBAC permissions enforce role boundaries and server permission overrides", () => {
  const sup = getRolePermissions("SUPERVISOR");
  assert.equal(sup.signQa, true);
  assert.equal(sup.launchBatch, true);
  assert.equal(sup.editSettings, true);
  assert.equal(sup.quarantineLot, true);

  const qa = getRolePermissions("QA_MANAGER");
  assert.equal(qa.signQa, true);
  assert.equal(qa.quarantineLot, true);
  assert.equal(qa.launchBatch, false);
  assert.equal(qa.dispatch, false);

  const op = getRolePermissions("OPERATOR");
  assert.equal(op.executeStation, true);
  assert.equal(op.signQa, false);
  assert.equal(op.editSpecs, false);

  const ro = getRolePermissions("READ_ONLY");
  assert.equal(ro.executeStation, false);
  assert.equal(ro.signQa, false);
  assert.equal(ro.manageInventory, false);

  const resolvedFromServer = resolveUserPermissions({
    roleKey: "READ_ONLY",
    permissions: {
      production: ["qc"],
      inventory: ["manageExpiry"],
      workflow: ["manage"],
    },
  });
  assert.equal(resolvedFromServer.signQa, true);
  assert.equal(resolvedFromServer.quarantineLot, true);
  assert.equal(resolvedFromServer.approveGovernance, true);
  assert.equal(resolvedFromServer.launchBatch, false);
  assert.equal(resolvedFromServer.editSettings, false);

  assert.equal(
    inferRoleKeyFromServerPermissions("MEMBER", { organizationSettings: ["update"] }),
    "SUPERVISOR",
  );
  assert.equal(
    inferRoleKeyFromServerPermissions("MEMBER", { production: ["qc"] }),
    "QA_MANAGER",
  );
  assert.equal(inferRoleKeyFromServerPermissions("MEMBER", { production: ["update"] }), "OPERATOR");
  assert.equal(inferRoleKeyFromServerPermissions("VIEWER", {}), "READ_ONLY");

  assert.equal(inferRoleKeyFromTitle("QA & Food Safety Manager"), "QA_MANAGER");
  assert.equal(inferRoleKeyFromTitle("Production Planner"), "PLANNER");
  assert.equal(inferRoleKeyFromTitle("Line Baker"), "OPERATOR");
  assert.equal(inferRoleKeyFromTitle("Auditor"), "READ_ONLY");
  assert.equal(inferRoleKeyFromTitle("Head Baker"), "SUPERVISOR");
});

test("API base URL validation enforces HTTPS remote hosts and loopback HTTP only", () => {
  assert.equal(normalizeApiBaseUrl("https://api.scace.io/api/v1/"), "https://api.scace.io");
  assert.equal(normalizeApiBaseUrl("http://localhost:3001/"), "http://localhost:3001");

  assert.equal(validateApiBaseUrl("https://api.scace.io").ok, true);
  assert.equal(validateApiBaseUrl("https://staging.example.com:8443").ok, true);
  assert.equal(validateApiBaseUrl("http://localhost:3001").ok, true);
  assert.equal(validateApiBaseUrl("http://127.0.0.1:4000").ok, true);
  assert.equal(validateApiBaseUrl("http://[::1]:4000").ok, true);

  assert.equal(validateApiBaseUrl("http://api.scace.io").ok, false);
  assert.equal(validateApiBaseUrl("https://user:pass@api.scace.io").ok, false);
  assert.equal(validateApiBaseUrl("https://api.scace.io?debug=1").ok, false);
  assert.equal(validateApiBaseUrl("https://api.scace.io#hash").ok, false);
  assert.equal(validateApiBaseUrl("ftp://api.scace.io").ok, false);
  assert.equal(validateApiBaseUrl("http://169.254.169.254").ok, false);
});

test("createScaceFetchAdapter routes through Tauri api_proxy with allowlisted headers", async () => {
  const captured: Array<{ cmd: string; payload: TauriProxyRequestPayload }> = [];

  const fetchAdapter = createScaceFetchAdapter(
    () => ({
      baseUrl: "https://api.scace.io",
      orgId: "org_123",
      orgSlug: "acme-bake",
      branchId: "loc_456",
    }),
    {
      forceTauri: true,
      invoker: async <T>(cmd: string, args?: Record<string, unknown>) => {
        const payload = (args as { request: TauriProxyRequestPayload }).request;
        captured.push({ cmd, payload });
        return {
          ok: true,
          status: 200,
          status_text: "OK",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ data: [{ id: "b1" }] }),
        } as T;
      },
    },
  );

  const res = await fetchAdapter("https://api.scace.io/api/v1/production/batches?limit=10", {
    method: "GET",
    headers: {
      Authorization: "Bearer spoofed",
      Cookie: "session=spoofed",
      Accept: "application/json",
    },
  });

  assert.equal(res.status, 200);
  const body = (await res.json()) as { data: Array<{ id: string }> };
  assert.equal(body.data[0].id, "b1");

  assert.equal(captured.length, 1);
  assert.equal(captured[0].cmd, "api_proxy");
  const req = captured[0].payload;
  assert.equal(req.method, "GET");
  assert.equal(req.path, "/api/v1/production/batches?limit=10");
  assert.equal(req.skip_auth, false);
  assert.equal(req.org_id, "org_123");
  assert.equal(req.org_slug, "acme-bake");
  assert.equal(req.location_id, "loc_456");
  assert.equal(req.headers?.["authorization"], undefined);
  assert.equal(req.headers?.["cookie"], undefined);

  await fetchAdapter("https://api.scace.io/api/v1/health", { method: "GET" });
  assert.equal(captured[1].payload.skip_auth, true);
});

test("apiMappers normalize unified production envelopes for Factory and Bakery views", () => {
  assert.equal(extractList({ items: [{ id: 1 }] }).length, 1);
  assert.equal(extractList({ data: [{ id: 1 }, { id: 2 }] }).length, 2);
  assert.equal(extractList(null).length, 0);

  const rawBatches = [
    {
      id: "batch_01",
      batchNumber: "BCH-2612-001",
      productName: "Country Sourdough",
      status: "IN_PROGRESS",
      plannedOutputQty: 120,
      actualOutputQty: 118,
      unit: "loaves",
      bom: { code: "BOM-SRD-01", name: "Country Sourdough" },
      workCenter: { name: "Deck Oven 1" },
    },
  ];
  const factoryBatches = mapBatchesToFactory(rawBatches);
  assert.equal(factoryBatches.length, 1);
  assert.equal(factoryBatches[0].id, "batch_01");
  assert.equal(factoryBatches[0].outputTarget, 120);

  const bakeryBatches = mapBatchesToBakery(rawBatches);
  assert.equal(bakeryBatches.length, 1);
  assert.equal(bakeryBatches[0].id, "batch_01");
  assert.equal(bakeryBatches[0].yieldTarget, 120);

  const rawLots = [
    {
      id: "lot_01",
      lotNumber: "LOT-FLR-884",
      productName: "Organic Bread Flour",
      item: { id: "item_flr_1", sku: "FLR-ORG", name: "Organic Bread Flour", unitOfMeasure: "kg" },
      location: { id: "loc_main", code: "BAK-1", name: "Main Bakery" },
      onHandQty: 450,
      unit: "kg",
      status: "AVAILABLE",
    },
  ];
  const fLot = mapLotsToFactory(rawLots)[0];
  const bLot = mapLotsToBakery(rawLots)[0];
  assert.equal(fLot.qtyOnHand, 450);
  assert.equal(fLot.itemId, "item_flr_1");
  assert.equal(fLot.locationId, "loc_main");
  assert.equal(bLot.qtyOnHand, 450);
  assert.equal(bLot.itemId, "item_flr_1");
  assert.equal(bLot.locationId, "loc_main");

  const metaBatches = [
    {
      id: "batch_meta_01",
      batchNumber: "BCH-2612-002",
      name: "Custom Chassis",
      status: "PLANNED",
      plannedOutputQty: 10,
      metadata: {
        orderId: "ord_99",
        station: "CNC-02",
        operator: "op_maya",
        baker: "baker_leo",
      },
    },
  ];
  const mappedFactoryMeta = mapBatchesToFactory(metaBatches)[0];
  assert.equal(mappedFactoryMeta.orderId, "ord_99");
  assert.equal(mappedFactoryMeta.station, "CNC-02");
  assert.equal(mappedFactoryMeta.operator, "op_maya");

  const mappedBakeryMeta = mapBatchesToBakery(metaBatches)[0];
  assert.equal(mappedBakeryMeta.orderId, "ord_99");
  assert.equal(mappedBakeryMeta.source, "ord_99");
  assert.equal(mappedBakeryMeta.station, "CNC-02");
  assert.equal(mappedBakeryMeta.baker, "baker_leo");
});

test("formatTime renders MM:SS reliably", () => {
  assert.equal(formatTime(0), "00:00");
  assert.equal(formatTime(65), "01:05");
  assert.equal(formatTime(600), "10:00");
});
