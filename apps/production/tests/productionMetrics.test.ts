import test from "node:test";
import assert from "node:assert/strict";
import {
  computeBakeryBatchCosting,
  computeBakeryShortageBoard,
  computeFactoryBatchCosting,
  computeFactoryShortageBoard,
  formatCurrency,
} from "../src/lib/productionMetrics.ts";
import { getRolePermissions } from "../src/lib/permissions.ts";
import { hashToNav, navToHash } from "../src/lib/routing.ts";
import {
  INITIAL_BAKERY_BATCHES,
  INITIAL_BAKERY_LOTS,
  INITIAL_BAKERY_ORDERS,
  INITIAL_BAKERY_RECIPES,
  INITIAL_FACTORY_BATCHES,
  INITIAL_FACTORY_ORDERS,
  INITIAL_LOTS,
  INITIAL_SPECS,
} from "../src/data/mockData.ts";

test("computeFactoryBatchCosting computes yield, scrap, rework, and total cost", () => {
  const batch = INITIAL_FACTORY_BATCHES.find((b) => b.id === "BCH-4091");
  assert.ok(batch);

  const metrics = computeFactoryBatchCosting(batch, INITIAL_SPECS, INITIAL_LOTS);
  assert.equal(metrics.scrapUnits, 2);
  assert.equal(metrics.reworkUnits, 3);
  assert.ok(metrics.yieldPct < 100 && metrics.yieldPct > 90);
  assert.ok(metrics.materialCost > 0);
  assert.ok(metrics.laborCost > 0);
  assert.ok(metrics.overheadCost > 0);
  assert.equal(metrics.scrapCost, 27.6);
  assert.equal(metrics.reworkCost, 14.5);
  assert.ok(metrics.totalCost > metrics.materialCost);
  assert.ok(metrics.costPerGoodUnit > 0);
  assert.equal(formatCurrency(metrics.totalCost).startsWith("$"), true);
});

test("computeBakeryBatchCosting computes yield, scrap, rework, and ingredient costing", () => {
  const batch = INITIAL_BAKERY_BATCHES.find((b) => b.id === "BAK-4091");
  assert.ok(batch);

  const metrics = computeBakeryBatchCosting(batch, INITIAL_BAKERY_RECIPES, INITIAL_BAKERY_LOTS);
  assert.equal(metrics.scrapUnits, 6);
  assert.equal(metrics.reworkUnits, 4);
  assert.ok(metrics.yieldPct < 100 && metrics.yieldPct > 95);
  assert.ok(metrics.materialCost > 0);
  assert.ok(metrics.laborCost > 0);
  assert.equal(metrics.scrapCost, 9.8);
  assert.equal(metrics.reworkCost, 4.2);
  assert.ok(metrics.totalCost > metrics.materialCost);
  assert.ok(metrics.costPerGoodUnit > 0);
});

test("consolidated shortage boards aggregate open demand across orders", () => {
  const fShortages = computeFactoryShortageBoard(INITIAL_FACTORY_ORDERS, INITIAL_SPECS, INITIAL_LOTS);
  const boltIssue = fShortages.find((s) => s.sku === "FAS-M6-SS");
  assert.ok(boltIssue);
  assert.equal(boltIssue.status, "SHORTFALL");
  assert.ok(boltIssue.deficitQty >= 300);
  assert.ok(boltIssue.estimatedShortageCost > 0);
  assert.ok(boltIssue.impactedOrders.some((o) => o.orderId === "ORD-7719"));

  const bShortages = computeBakeryShortageBoard(
    INITIAL_BAKERY_ORDERS,
    INITIAL_BAKERY_RECIPES,
    INITIAL_BAKERY_LOTS,
  );
  const vanillaIssue = bShortages.find((s) => s.matchedLotId === "LOT-VAN-112");
  assert.ok(vanillaIssue);
  assert.equal(vanillaIssue.status, "SHORTFALL");
  assert.ok(vanillaIssue.deficitQty > 0);
  assert.ok(vanillaIssue.impactedOrders.some((o) => o.orderId === "BKO-4406"));

  const pistachioIssue = bShortages.find((s) => s.matchedLotId === "LOT-PST-077");
  assert.ok(pistachioIssue);
  assert.equal(pistachioIssue.status, "SHORTFALL");
});

test("only SUPERVISOR role may override raw material shortfalls", () => {
  assert.equal(getRolePermissions("SUPERVISOR").overrideShortage, true);
  assert.equal(getRolePermissions("PLANNER").overrideShortage, false);
  assert.equal(getRolePermissions("QA_MANAGER").overrideShortage, false);
  assert.equal(getRolePermissions("OPERATOR").overrideShortage, false);
  assert.equal(getRolePermissions("READ_ONLY").overrideShortage, false);
});

test("shortage board routes round-trip via hash URL", () => {
  assert.equal(navToHash({ route: "f-shortages" }), "#/f/shortages");
  assert.deepEqual(hashToNav("#/f/shortages"), { route: "f-shortages" });
  assert.equal(navToHash({ route: "b-shortages" }), "#/b/shortages");
  assert.deepEqual(hashToNav("#/b/shortages"), { route: "b-shortages" });
});
