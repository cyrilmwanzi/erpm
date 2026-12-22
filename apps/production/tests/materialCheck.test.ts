import test from "node:test";
import assert from "node:assert/strict";
import {
  checkBakeryItemMaterials,
  checkBakeryOrderAggregateMaterials,
  checkFactoryItemMaterials,
  checkFactoryOrderAggregateMaterials,
  parseQtyValue,
} from "../src/lib/materialCheck.ts";
import {
  INITIAL_BAKERY_LOTS,
  INITIAL_BAKERY_ORDERS,
  INITIAL_BAKERY_RECIPES,
  INITIAL_LOTS,
  INITIAL_FACTORY_ORDERS,
  INITIAL_SPECS,
} from "../src/data/mockData.ts";

test("parseQtyValue parses decimal, integer, and unit-less strings", () => {
  assert.deepEqual(parseQtyValue("1.50 kg"), { amount: 1.5, unit: "kg" });
  assert.deepEqual(parseQtyValue("4 pcs"), { amount: 4, unit: "pcs" });
  assert.deepEqual(parseQtyValue("0.20 L"), { amount: 0.2, unit: "L" });
  assert.deepEqual(parseQtyValue("invalid"), { amount: 0, unit: "u" });
});

test("checkBakeryItemMaterials detects Vanilla Cake shortfall and matches pastry lots", () => {
  const order = INITIAL_BAKERY_ORDERS.find((o) => o.id === "BKO-4406");
  assert.ok(order?.lineItems);

  const vanillaItem = order.lineItems.find((li) => li.recipeId === "RCP-CAK-06");
  assert.ok(vanillaItem);

  const result = checkBakeryItemMaterials(vanillaItem, INITIAL_BAKERY_RECIPES, INITIAL_BAKERY_LOTS);
  assert.equal(result.foundFormula, true);
  assert.equal(result.overallStatus, "SHORTFALL");

  const vanillaReq = result.requirements.find((r) => r.name.includes("Vanilla"));
  assert.ok(vanillaReq);
  assert.equal(vanillaReq.matchedLotId, "LOT-VAN-112");
  assert.equal(vanillaReq.requiredQty, 0.48);
  assert.equal(vanillaReq.availableQty, 0.3);
  assert.equal(vanillaReq.deficitQty, 0.18);
  assert.equal(vanillaReq.status, "SHORTFALL");

  const flourReq = result.requirements.find((r) => r.name.includes("Cake Flour"));
  assert.ok(flourReq);
  assert.equal(flourReq.matchedLotId, "LOT-CAK-301");
  assert.equal(flourReq.status, "SUFFICIENT");

  const butterReq = result.requirements.find((r) => r.name.includes("Butter"));
  assert.ok(butterReq);
  assert.equal(butterReq.matchedLotId, "LOT-BTR-219");
  assert.equal(butterReq.status, "SUFFICIENT");

  const chocItem = order.lineItems.find((li) => li.recipeId === "RCP-CAK-01");
  assert.ok(chocItem);
  const chocResult = checkBakeryItemMaterials(chocItem, INITIAL_BAKERY_RECIPES, INITIAL_BAKERY_LOTS);
  assert.equal(chocResult.foundFormula, true);
  assert.equal(chocResult.shortfallCount, 0);
});

test("checkBakeryOrderAggregateMaterials flags combined shortfalls and excludes quarantined lots", () => {
  const order = INITIAL_BAKERY_ORDERS.find((o) => o.id === "BKO-4406");
  assert.ok(order?.lineItems);

  const agg = checkBakeryOrderAggregateMaterials(
    order.lineItems,
    INITIAL_BAKERY_RECIPES,
    INITIAL_BAKERY_LOTS,
  );
  assert.equal(agg.overallStatus, "SHORTFALL");

  const vanillaAgg = agg.requirements.find((r) => r.matchedLotId === "LOT-VAN-112");
  assert.ok(vanillaAgg);
  assert.equal(vanillaAgg.status, "SHORTFALL");

  const pistachioAgg = agg.requirements.find((r) => r.matchedLotId === "LOT-PST-077");
  assert.ok(pistachioAgg);
  assert.equal(pistachioAgg.status, "SHORTFALL");

  const quarantinedLots = INITIAL_BAKERY_LOTS.map((l) =>
    l.id === "LOT-CAK-301" ? { ...l, status: "QUARANTINE" as const } : l,
  );
  const vanillaItem = order.lineItems.find((li) => li.recipeId === "RCP-CAK-06");
  assert.ok(vanillaItem);
  const qResult = checkBakeryItemMaterials(vanillaItem, INITIAL_BAKERY_RECIPES, quarantinedLots);
  const qFlour = qResult.requirements.find((r) => r.name.includes("Cake Flour"));
  assert.ok(qFlour);
  assert.equal(qFlour.status, "QUARANTINE_ONLY");
  assert.equal(qFlour.availableQty, 0);
  assert.deepEqual(qFlour.quarantinedLotIds, ["LOT-CAK-301"]);
});

test("checkFactoryItemMaterials and aggregate BOM detect ORD-7719 fastener shortfall and aluminum total", () => {
  const order = INITIAL_FACTORY_ORDERS.find((o) => o.id === "ORD-7719");
  assert.ok(order?.lineItems);

  const primary = order.lineItems.find((li) => li.specId === "ENG-440-D");
  assert.ok(primary);
  const itemCheck = checkFactoryItemMaterials(primary, INITIAL_SPECS, INITIAL_LOTS);
  assert.equal(itemCheck.foundFormula, true);
  assert.equal(itemCheck.overallStatus, "SHORTFALL");

  const agg = checkFactoryOrderAggregateMaterials(
    order.lineItems,
    INITIAL_SPECS,
    INITIAL_LOTS,
  );
  assert.equal(agg.overallStatus, "SHORTFALL");

  const fastener = agg.requirements.find((r) => r.sku === "FAS-M6-SS");
  assert.ok(fastener);
  assert.equal(fastener.requiredQty, 480);
  assert.equal(fastener.availableQty, 180);
  assert.equal(fastener.deficitQty, 300);
  assert.equal(fastener.status, "SHORTFALL");

  const aluminum = agg.requirements.find((r) => r.sku === "RAW-AL-6061");
  assert.ok(aluminum);
  assert.equal(aluminum.requiredQty, 244);

  const quarantinedFactoryLots = INITIAL_LOTS.map((l) =>
    l.sku === "RAW-AL-6061" ? { ...l, status: "QUARANTINE" as const } : l,
  );
  const qCheck = checkFactoryItemMaterials(primary, INITIAL_SPECS, quarantinedFactoryLots);
  const qAl = qCheck.requirements.find((r) => r.sku === "RAW-AL-6061");
  assert.ok(qAl);
  assert.equal(qAl.status, "QUARANTINE_ONLY");
  assert.equal(qAl.availableQty, 0);
});
