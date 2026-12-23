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
import type {
  BakeryBatch,
  BakeryIngredientLot,
  BakeryOrder,
  BakeryRecipe,
  EngineeringSpec,
  FactoryBatch,
  FactoryOrder,
  InventoryLot,
} from "../src/types/scace.ts";

const FACTORY_LOTS: InventoryLot[] = [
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

const FACTORY_SPECS: EngineeringSpec[] = [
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

const FACTORY_BATCH: FactoryBatch = {
  id: "TEST-BCH-1",
  orderId: "TEST-ORD-1",
  specId: "TEST-SPEC-1",
  product: "Test Valve Housing",
  station: "Work Center 1",
  operator: "Operator A",
  shift: "Shift A",
  window: "08:00–12:00",
  outputDone: 98,
  outputTarget: 100,
  progress: 98,
  status: "IN_PRODUCTION",
  priority: "NORMAL",
  lotsConsumed: [],
  operations: [],
  laborMinutes: 180,
  laborRatePerHour: 35,
  overheadCost: 45,
  scrapRework: [
    { id: "sr-1", type: "SCRAP", qty: 2, reason: "Burr", costImpact: 27.6, loggedBy: "Operator A", timestamp: "09:15" },
    { id: "sr-2", type: "REWORK", qty: 3, reason: "Re-torque", costImpact: 14.5, loggedBy: "Operator A", timestamp: "10:00" },
  ],
  events: [],
};

const FACTORY_ORDERS: FactoryOrder[] = [
  {
    id: "TEST-ORD-1",
    customer: "Test Customer",
    specId: "TEST-SPEC-1",
    product: "Test Valve Housing",
    qty: 120,
    unit: "pcs",
    dueDate: "2026-12-30",
    priority: "HIGH",
    status: "PENDING_REVIEW",
    branch: "Main",
    reservedLots: [],
    gates: [],
    notes: "",
    lineItems: [
      {
        id: "fli-1",
        specId: "TEST-SPEC-1",
        name: "Test Valve Housing",
        subtitle: "Rev A",
        qty: 120,
        unit: "pcs",
        targetStation: "Work Center 1",
        status: "NOT_QUEUED",
      },
    ],
  },
];

const BAKERY_LOTS: BakeryIngredientLot[] = [
  {
    id: "LOT-FLR-1",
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
    id: "LOT-VAN-1",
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

const BAKERY_RECIPES: BakeryRecipe[] = [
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
    allergens: ["Wheat"],
    requireQaGate: true,
    qaRequirementNote: "Core temp check",
    status: "ACTIVE",
    ingredients: [
      { name: "Cake Flour", spec: "8% protein", bakersPct: 100, weightKg: 5.0, allergen: "Wheat" },
      { name: "Vanilla Extract", spec: "Pure", bakersPct: 4, weightKg: 0.2, allergen: "None" },
    ],
    processSteps: [],
    notes: "",
    recentBatches: [],
  },
];

const BAKERY_BATCH: BakeryBatch = {
  id: "TEST-BAK-1",
  recipeId: "TEST-CAK-1",
  source: "STANDING",
  product: "Test Vanilla Cake",
  productTemplate: "CELEBRATION_CAKE",
  wave: "Morning (07:30)",
  window: "07:30–08:30",
  priority: "STANDARD",
  station: "Oven 1",
  baker: "Baker A",
  stage: "BAKING",
  tempC: 172,
  targetTempC: 175,
  steamPct: 0,
  steamPulseSec: 0,
  hydrationPct: 60,
  doughWeightKg: 160,
  totalMinutes: 32,
  elapsedMinutes: 20,
  yieldTarget: 200,
  yieldDone: 194,
  unitLabel: "cakes",
  status: "BAKING",
  allergens: ["Wheat"],
  flourLot: "LOT-FLR-1",
  bestBefore: "2027-01-02",
  ph: 5.5,
  coldRetardLabel: "None",
  laborMinutes: 120,
  laborRatePerHour: 28,
  overheadCost: 22,
  curve: [],
  stageLog: [],
  manifest: [],
  scrapRework: [
    { id: "bsr-1", type: "SCRAP", qty: 6, reason: "Cracked top", costImpact: 9.8, loggedBy: "Baker A", timestamp: "08:30" },
    { id: "bsr-2", type: "REWORK", qty: 4, reason: "Re-glaze", costImpact: 4.2, loggedBy: "Baker A", timestamp: "08:45" },
  ],
  events: [],
};

const BAKERY_ORDERS: BakeryOrder[] = [
  {
    id: "TEST-BKO-1",
    customer: "Test Cafe",
    routeId: "RT-1",
    channel: "WHOLESALE",
    deliveryWindow: "06:00",
    dropPeriod: "MORNING",
    itemCount: 1,
    totalUnits: 24,
    summaryItems: "Test Vanilla Cake",
    allergens: ["Wheat"],
    primaryStation: "Oven 1",
    leadBaker: "Baker A",
    status: "NEEDS_PRODUCTION",
    prepNotes: "",
    lineItems: [
      {
        id: "bli-1",
        recipeId: "TEST-CAK-1",
        name: "Test Vanilla Cake",
        subtitle: "Layer sponge",
        qty: 24,
        unit: "cakes",
        targetStation: "Oven 1",
        allergens: ["Wheat"],
        status: "NOT_QUEUED",
      },
    ],
  },
];

test("computeFactoryBatchCosting computes yield, scrap, rework, and total cost", () => {
  const metrics = computeFactoryBatchCosting(FACTORY_BATCH, FACTORY_SPECS, FACTORY_LOTS);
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
  const metrics = computeBakeryBatchCosting(BAKERY_BATCH, BAKERY_RECIPES, BAKERY_LOTS);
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
  const fShortages = computeFactoryShortageBoard(FACTORY_ORDERS, FACTORY_SPECS, FACTORY_LOTS);
  const boltIssue = fShortages.find((s) => s.sku === "FAS-M6-SS");
  assert.ok(boltIssue);
  assert.equal(boltIssue.status, "SHORTFALL");
  assert.ok(boltIssue.deficitQty >= 300);
  assert.ok(boltIssue.estimatedShortageCost > 0);
  assert.ok(boltIssue.impactedOrders.some((o) => o.orderId === "TEST-ORD-1"));

  const bShortages = computeBakeryShortageBoard(BAKERY_ORDERS, BAKERY_RECIPES, BAKERY_LOTS);
  const vanillaIssue = bShortages.find((s) => s.matchedLotId === "LOT-VAN-1");
  assert.ok(vanillaIssue);
  assert.equal(vanillaIssue.status, "SHORTFALL");
  assert.ok(vanillaIssue.deficitQty > 0);
  assert.ok(vanillaIssue.impactedOrders.some((o) => o.orderId === "TEST-BKO-1"));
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
