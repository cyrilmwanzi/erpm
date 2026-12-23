import test from "node:test";
import assert from "node:assert/strict";
import {
  checkBakeryItemMaterials,
  checkBakeryOrderAggregateMaterials,
  checkFactoryItemMaterials,
  checkFactoryOrderAggregateMaterials,
  parseQtyValue,
} from "../src/lib/materialCheck.ts";
import type {
  BakeryIngredientLot,
  BakeryOrderLineItem,
  BakeryRecipe,
  EngineeringSpec,
  FactoryOrderLineItem,
  InventoryLot,
} from "../src/types/scace.ts";

const TEST_BAKERY_LOTS: BakeryIngredientLot[] = [
  {
    id: "LOT-FLR-101",
    ingredient: "Cake Flour",
    category: "FLOUR",
    supplier: "Test Mill",
    labSpec: "8% protein",
    storage: "Dry A",
    qtyOnHand: 50,
    unit: "kg",
    bestBefore: "2027-06-01",
    allergen: "Wheat",
    unitCost: 2.0,
    status: "RELEASED",
  },
  {
    id: "LOT-BTR-102",
    ingredient: "Unsalted Butter",
    category: "DAIRY",
    supplier: "Test Creamery",
    labSpec: "82% fat",
    storage: "Chiller 1",
    qtyOnHand: 20,
    unit: "kg",
    bestBefore: "2027-02-01",
    allergen: "Dairy",
    unitCost: 6.5,
    status: "RELEASED",
  },
  {
    id: "LOT-VAN-103",
    ingredient: "Vanilla Extract",
    category: "INCLUSION",
    supplier: "Test Spice",
    labSpec: "Pure",
    storage: "Dry B",
    qtyOnHand: 0.3,
    unit: "L",
    bestBefore: "2027-12-01",
    allergen: "None",
    unitCost: 42.0,
    status: "RELEASED",
  },
];

const TEST_BAKERY_RECIPES: BakeryRecipe[] = [
  {
    id: "TEST-CAK-1",
    name: "Test Vanilla Cake",
    subtitle: "Layer sponge",
    category: "ENRICHED_PASTRY",
    revision: 1,
    updatedAt: "2026-12-01",
    updatedBy: "QA",
    hydrationPct: 60,
    unitWeightG: 800,
    bakedWeightG: 720,
    defaultYield: 10,
    yieldUnit: "cakes",
    shelfLifeHours: 72,
    bakeTempC: 175,
    bakeMinutes: 32,
    steamSeconds: 0,
    coldProofHours: 0,
    allergens: ["Wheat", "Dairy"],
    requireQaGate: true,
    qaRequirementNote: "Core temp check",
    status: "ACTIVE",
    ingredients: [
      { name: "Cake Flour", spec: "8% protein", bakersPct: 100, weightKg: 5.0, allergen: "Wheat" },
      { name: "Unsalted Butter", spec: "82% fat", bakersPct: 40, weightKg: 2.0, allergen: "Dairy" },
      { name: "Vanilla Extract", spec: "Pure", bakersPct: 4, weightKg: 0.2, allergen: "None" },
    ],
    processSteps: [],
    notes: "",
    recentBatches: [],
  },
];

const TEST_FACTORY_LOTS: InventoryLot[] = [
  {
    id: "LOT-AL-1",
    sku: "RAW-AL-6061",
    material: "Aluminum Plate 6061",
    supplier: "Test Metals",
    qtyOnHand: 500,
    qtyReserved: 0,
    unit: "kg",
    location: "Bay A",
    expiresIn: "365d",
    receivedAt: "2026-12-01",
    status: "AVAILABLE",
    allocations: [],
    coaRef: "COA-1",
    unitCost: 8.5,
  },
  {
    id: "LOT-FAS-1",
    sku: "FAS-M6-SS",
    material: "M6 Stainless Fastener",
    supplier: "Test Hardware",
    qtyOnHand: 180,
    qtyReserved: 0,
    unit: "pcs",
    location: "Bin B2",
    expiresIn: "999d",
    receivedAt: "2026-12-01",
    status: "LOW_STOCK",
    allocations: [],
    coaRef: "COA-2",
    unitCost: 0.25,
  },
];

const TEST_SPECS: EngineeringSpec[] = [
  {
    id: "TEST-SPEC-1",
    name: "Test Valve Housing",
    revision: "Rev A",
    category: "Assembly",
    status: "APPROVED",
    updatedAt: "2026-12-01",
    owner: "Engineering",
    tolerances: [],
    bom: [
      { sku: "RAW-AL-6061", material: "Aluminum Plate 6061", qtyPerUnit: "2 kg", lotClass: "FIFO" },
      { sku: "FAS-M6-SS", material: "M6 Stainless Fastener", qtyPerUnit: "4 pcs", lotClass: "FIFO" },
    ],
  },
];

test("parseQtyValue parses decimal, integer, and unit-less strings", () => {
  assert.deepEqual(parseQtyValue("1.50 kg"), { amount: 1.5, unit: "kg" });
  assert.deepEqual(parseQtyValue("4 pcs"), { amount: 4, unit: "pcs" });
  assert.deepEqual(parseQtyValue("0.20 L"), { amount: 0.2, unit: "L" });
  assert.deepEqual(parseQtyValue("invalid"), { amount: 0, unit: "u" });
});

test("checkBakeryItemMaterials detects shortfall and matches lots", () => {
  const vanillaItem: BakeryOrderLineItem = {
    id: "li-1",
    recipeId: "TEST-CAK-1",
    name: "Test Vanilla Cake",
    subtitle: "Layer sponge",
    qty: 24,
    unit: "cakes",
    targetStation: "Oven A",
    allergens: ["Wheat", "Dairy"],
    status: "NOT_QUEUED",
  };

  const result = checkBakeryItemMaterials(vanillaItem, TEST_BAKERY_RECIPES, TEST_BAKERY_LOTS);
  assert.equal(result.foundFormula, true);
  assert.equal(result.overallStatus, "SHORTFALL");

  const vanillaReq = result.requirements.find((r) => r.name.includes("Vanilla"));
  assert.ok(vanillaReq);
  assert.equal(vanillaReq.matchedLotId, "LOT-VAN-103");
  assert.equal(vanillaReq.requiredQty, 0.48);
  assert.equal(vanillaReq.availableQty, 0.3);
  assert.equal(vanillaReq.deficitQty, 0.18);
  assert.equal(vanillaReq.status, "SHORTFALL");

  const flourReq = result.requirements.find((r) => r.name.includes("Cake Flour"));
  assert.ok(flourReq);
  assert.equal(flourReq.matchedLotId, "LOT-FLR-101");
  assert.equal(flourReq.status, "SUFFICIENT");

  const butterReq = result.requirements.find((r) => r.name.includes("Butter"));
  assert.ok(butterReq);
  assert.equal(butterReq.matchedLotId, "LOT-BTR-102");
  assert.equal(butterReq.status, "SUFFICIENT");
});

test("checkBakeryOrderAggregateMaterials excludes quarantined lots", () => {
  const items: BakeryOrderLineItem[] = [
    {
      id: "li-1",
      recipeId: "TEST-CAK-1",
      name: "Test Vanilla Cake",
      subtitle: "Layer sponge",
      qty: 24,
      unit: "cakes",
      targetStation: "Oven A",
      allergens: ["Wheat", "Dairy"],
      status: "NOT_QUEUED",
    },
  ];

  const agg = checkBakeryOrderAggregateMaterials(items, TEST_BAKERY_RECIPES, TEST_BAKERY_LOTS);
  assert.equal(agg.overallStatus, "SHORTFALL");

  const quarantinedLots = TEST_BAKERY_LOTS.map((l) =>
    l.id === "LOT-FLR-101" ? { ...l, status: "QUARANTINE" as const } : l,
  );
  const qResult = checkBakeryItemMaterials(items[0], TEST_BAKERY_RECIPES, quarantinedLots);
  const qFlour = qResult.requirements.find((r) => r.name.includes("Cake Flour"));
  assert.ok(qFlour);
  assert.equal(qFlour.status, "QUARANTINE_ONLY");
  assert.equal(qFlour.availableQty, 0);
  assert.deepEqual(qFlour.quarantinedLotIds, ["LOT-FLR-101"]);
});

test("checkFactoryItemMaterials and aggregate BOM detect fastener shortfall and aluminum total", () => {
  const items: FactoryOrderLineItem[] = [
    {
      id: "fli-1",
      specId: "TEST-SPEC-1",
      name: "Test Valve Housing",
      subtitle: "Rev A",
      qty: 120,
      unit: "pcs",
      targetStation: "Station 1",
      status: "NOT_QUEUED",
    },
  ];

  const itemCheck = checkFactoryItemMaterials(items[0], TEST_SPECS, TEST_FACTORY_LOTS);
  assert.equal(itemCheck.foundFormula, true);
  assert.equal(itemCheck.overallStatus, "SHORTFALL");

  const agg = checkFactoryOrderAggregateMaterials(items, TEST_SPECS, TEST_FACTORY_LOTS);
  assert.equal(agg.overallStatus, "SHORTFALL");

  const fastener = agg.requirements.find((r) => r.sku === "FAS-M6-SS");
  assert.ok(fastener);
  assert.equal(fastener.requiredQty, 480);
  assert.equal(fastener.availableQty, 180);
  assert.equal(fastener.deficitQty, 300);
  assert.equal(fastener.status, "SHORTFALL");

  const aluminum = agg.requirements.find((r) => r.sku === "RAW-AL-6061");
  assert.ok(aluminum);
  assert.equal(aluminum.requiredQty, 240);

  const quarantinedFactoryLots = TEST_FACTORY_LOTS.map((l) =>
    l.sku === "RAW-AL-6061" ? { ...l, status: "QUARANTINE" as const } : l,
  );
  const qCheck = checkFactoryItemMaterials(items[0], TEST_SPECS, quarantinedFactoryLots);
  const qAl = qCheck.requirements.find((r) => r.sku === "RAW-AL-6061");
  assert.ok(qAl);
  assert.equal(qAl.status, "QUARANTINE_ONLY");
  assert.equal(qAl.availableQty, 0);
});
