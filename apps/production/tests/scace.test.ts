import test from "node:test";
import assert from "node:assert/strict";
import { hashToNav, navToHash } from "../src/lib/routing.ts";
import { getRolePermissions, inferRoleKeyFromTitle } from "../src/lib/permissions.ts";
import { createScaceApiClient } from "../src/lib/scaceApi.ts";
import { formatTime } from "../src/lib/utils.ts";
import type { ConnectionConfig } from "../src/types/scace.ts";

test("routing round-trips shared, factory, and bakery routes", () => {
  assert.equal(navToHash({ route: "setup" }), "#/setup");
  assert.deepEqual(hashToNav("#/setup"), { route: "setup" });

  assert.equal(navToHash({ route: "signin" }), "#/signin");
  assert.deepEqual(hashToNav("#/signin"), { route: "signin" });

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

  assert.equal(navToHash({ route: "b-new-batch" }), "#/b/batches/new");
  assert.deepEqual(hashToNav("#/b/batches/new"), { route: "b-new-batch" });

  assert.equal(hashToNav("#/nonexistent/route"), null);
});

test("RBAC permissions enforce role boundaries", () => {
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

  assert.equal(inferRoleKeyFromTitle("QA & Food Safety Manager"), "QA_MANAGER");
  assert.equal(inferRoleKeyFromTitle("Production Planner"), "PLANNER");
  assert.equal(inferRoleKeyFromTitle("Line Baker"), "OPERATOR");
  assert.equal(inferRoleKeyFromTitle("Auditor"), "READ_ONLY");
  assert.equal(inferRoleKeyFromTitle("Head Baker"), "SUPERVISOR");
});

test("typed scaceApi client resolves mock envelopes cleanly without network I/O", async () => {
  const config: ConnectionConfig = {
    baseUrl: "https://api.scace.io/v4/production",
    facilityMode: "factory",
    orgId: "ORG-SCACE-MFG-01",
    branchId: "BR-NYC-01",
    branchName: "Newark Plant",
    tlsPinning: true,
    mockMode: true,
    schemaVersion: "v4.2",
    lastCheckedAt: "2026-12-21T00:00:00.000Z",
  };
  const api = createScaceApiClient(() => config);

  const health = await api.health();
  assert.equal(health.ok, true);
  assert.equal(health.status, 200);
  assert.equal(health.source, "mock");

  const orders = await api.factory.listOrders();
  assert.equal(orders.ok, true);

  const recall = await api.recall.traceLot("bakery", "LOT-FLR-882");
  assert.equal(recall.ok, true);
});

test("formatTime renders MM:SS reliably", () => {
  assert.equal(formatTime(0), "00:00");
  assert.equal(formatTime(65), "01:05");
  assert.equal(formatTime(600), "10:00");
});
