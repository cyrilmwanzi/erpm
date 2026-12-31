import type {
  BakeryBatch,
  BakeryIngredientLot,
  BakeryOrder,
  BakeryRecipe,
  EngineeringSpec,
  FactoryBatch,
  FactoryOrder,
  InventoryLot,
  ScrapReworkEntry,
} from "../types/scace.ts";
import {
  checkBakeryItemMaterials,
  checkFactoryItemMaterials,
  parseQtyValue,
  type MaterialAvailabilityStatus,
} from "./materialCheck.ts";

export interface CostBreakdownLine {
  key: string;
  name: string;
  lotId?: string;
  qty: number;
  unit: string;
  unitCost: number;
  totalCost: number;
}

export interface BatchCostYieldMetrics {
  plannedYield: number;
  actualOutput: number;
  scrapUnits: number;
  reworkUnits: number;
  goodUnits: number;
  yieldPct: number;
  varianceUnits: number;
  materialCost: number;
  laborMinutes: number;
  laborRatePerHour: number;
  laborCost: number;
  overheadCost: number;
  scrapCost: number;
  reworkCost: number;
  totalCost: number;
  costPerGoodUnit: number;
  unitMaterialCost: number;
  breakdown: CostBreakdownLine[];
  scrapReworkLog: ScrapReworkEntry[];
}

export interface ConsolidatedShortageItem {
  key: string;
  name: string;
  sku?: string;
  unit: string;
  requiredQty: number;
  availableQty: number;
  deficitQty: number;
  remainingQty: number;
  unitCost: number;
  estimatedShortageCost: number;
  matchedLotId?: string;
  quarantinedLotIds: string[];
  status: Exclude<MaterialAvailabilityStatus, "UTILITY" | "SUFFICIENT">;
  impactedOrders: { orderId: string; customer: string; itemName: string; qty: number }[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function defaultFactoryUnitCost(lot?: Pick<InventoryLot, "unit" | "sku" | "unitCost">): number {
  if (lot && typeof lot.unitCost === "number" && lot.unitCost >= 0) return lot.unitCost;
  if (!lot) return 4.5;
  const sku = lot.sku.toLowerCase();
  if (sku.includes("al-6061") || sku.includes("billet")) return 6.8;
  if (sku.includes("ss") || sku.includes("fas-")) return 0.35;
  if (sku.includes("seal") || sku.includes("oring")) return 1.45;
  return lot.unit === "kg" ? 7.2 : 2.1;
}

export function defaultBakeryUnitCost(
  lot?: Pick<BakeryIngredientLot, "category" | "ingredient" | "unitCost">,
): number {
  if (lot && typeof lot.unitCost === "number" && lot.unitCost >= 0) return lot.unitCost;
  if (!lot) return 4.0;
  const name = lot.ingredient.toLowerCase();
  if (name.includes("vanilla")) return 185.0;
  if (name.includes("pistachio")) return 54.0;
  if (name.includes("valrhona") || name.includes("chocolate")) return 32.0;
  if (name.includes("butter")) return 11.4;
  if (name.includes("olive oil")) return 19.5;
  if (lot.category === "FLOUR") return 2.1;
  if (lot.category === "SWEETENER") return 2.6;
  if (lot.category === "DAIRY") return 4.4;
  if (lot.category === "YEAST") return 8.2;
  return 9.5;
}

export function formatCurrency(amount: number, currency = "USD"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const safeCode = currency && /^[A-Z]{3}$/i.test(currency) ? currency.toUpperCase() : "USD";
  const locale = safeCode === "KES" ? "en-KE" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: safeCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `$${safe.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

export function computeFactoryBatchCosting(
  batch: FactoryBatch,
  specs: EngineeringSpec[],
  lots: InventoryLot[],
): BatchCostYieldMetrics {
  const plannedYield = Math.max(1, batch.outputTarget);
  const log = batch.scrapRework ?? [];
  const scrapUnits = log.filter((e) => e.type === "SCRAP").reduce((s, e) => s + e.qty, 0);
  const reworkUnits = log.filter((e) => e.type === "REWORK").reduce((s, e) => s + e.qty, 0);

  const bomCheck = checkFactoryItemMaterials(
    { specId: batch.specId, qty: plannedYield, name: batch.product },
    specs,
    lots,
  );

  const breakdown: CostBreakdownLine[] = [];
  if (bomCheck.foundFormula && bomCheck.requirements.length > 0) {
    for (const req of bomCheck.requirements) {
      const matched = req.matchedLotId ? lots.find((l) => l.id === req.matchedLotId) : undefined;
      const unitCost = defaultFactoryUnitCost(matched);
      breakdown.push({
        key: req.key,
        name: req.name,
        lotId: req.matchedLotId,
        qty: req.requiredQty,
        unit: req.unit,
        unitCost,
        totalCost: round2(req.requiredQty * unitCost),
      });
    }
  } else {
    for (const lc of batch.lotsConsumed) {
      const parsed = parseQtyValue(lc.qty);
      const matched = lots.find((l) => l.id === lc.lotId);
      const unitCost = defaultFactoryUnitCost(matched);
      breakdown.push({
        key: lc.lotId,
        name: lc.material,
        lotId: lc.lotId,
        qty: parsed.amount,
        unit: parsed.unit,
        unitCost,
        totalCost: round2(parsed.amount * unitCost),
      });
    }
  }

  const materialCost = round2(breakdown.reduce((s, l) => s + l.totalCost, 0));
  const laborMinutes = batch.laborMinutes ?? Math.max(45, Math.round(plannedYield * 2.5));
  const laborRatePerHour = batch.laborRatePerHour ?? 48;
  const laborCost = round2((laborMinutes / 60) * laborRatePerHour);
  const overheadCost = round2(batch.overheadCost ?? Math.max(35, plannedYield * 0.85));
  const unitMaterialCost = round2(materialCost / plannedYield);

  const scrapCost = round2(
    log.filter((e) => e.type === "SCRAP").reduce((s, e) => s + (e.costImpact || e.qty * unitMaterialCost), 0),
  );
  const reworkCost = round2(
    log.filter((e) => e.type === "REWORK").reduce((s, e) => s + (e.costImpact || e.qty * (unitMaterialCost * 0.35)), 0),
  );

  const actualOutput = Math.max(0, batch.outputDone);
  const baselineDenominator = actualOutput + scrapUnits > 0 ? actualOutput + scrapUnits : plannedYield;
  const goodUnits = Math.max(0, actualOutput > 0 ? actualOutput : plannedYield - scrapUnits);
  const yieldBase = actualOutput > 0 ? actualOutput : Math.max(0, plannedYield - scrapUnits);
  const yieldPct = round2(
    Math.min(100, Math.max(0, (yieldBase / Math.max(1, baselineDenominator)) * 100)),
  );
  const varianceUnits = actualOutput > 0 ? actualOutput - plannedYield : -scrapUnits;

  const totalCost = round2(materialCost + laborCost + overheadCost + reworkCost);
  const costPerGoodUnit = round2(totalCost / Math.max(1, goodUnits));

  return {
    plannedYield,
    actualOutput,
    scrapUnits,
    reworkUnits,
    goodUnits,
    yieldPct,
    varianceUnits,
    materialCost,
    laborMinutes,
    laborRatePerHour,
    laborCost,
    overheadCost,
    scrapCost,
    reworkCost,
    totalCost,
    costPerGoodUnit,
    unitMaterialCost,
    breakdown,
    scrapReworkLog: log,
  };
}

export function computeBakeryBatchCosting(
  batch: BakeryBatch,
  recipes: BakeryRecipe[],
  lots: BakeryIngredientLot[],
): BatchCostYieldMetrics {
  const plannedYield = Math.max(1, batch.yieldTarget);
  const log = batch.scrapRework ?? [];
  const scrapUnits = log.filter((e) => e.type === "SCRAP").reduce((s, e) => s + e.qty, 0);
  const reworkUnits = log.filter((e) => e.type === "REWORK").reduce((s, e) => s + e.qty, 0);

  const matCheck = checkBakeryItemMaterials(
    { recipeId: batch.recipeId, qty: plannedYield, name: batch.product },
    recipes,
    lots,
  );

  const breakdown: CostBreakdownLine[] = [];
  if (matCheck.foundFormula && matCheck.requirements.length > 0) {
    for (const req of matCheck.requirements) {
      if (req.status === "UTILITY") continue;
      const matched = req.matchedLotId ? lots.find((l) => l.id === req.matchedLotId) : undefined;
      const unitCost = defaultBakeryUnitCost(matched);
      breakdown.push({
        key: req.key,
        name: req.name,
        lotId: req.matchedLotId,
        qty: req.requiredQty,
        unit: req.unit,
        unitCost,
        totalCost: round2(req.requiredQty * unitCost),
      });
    }
  } else {
    for (const m of batch.manifest) {
      if (m.lotRef === "UTILITY") continue;
      const parsed = parseQtyValue(m.qty);
      const matched = lots.find((l) => l.id === m.lotRef);
      const unitCost = defaultBakeryUnitCost(matched);
      breakdown.push({
        key: `${m.lotRef}-${m.name}`,
        name: m.name,
        lotId: m.lotRef !== "SHORTFALL" ? m.lotRef : undefined,
        qty: parsed.amount,
        unit: parsed.unit,
        unitCost,
        totalCost: round2(parsed.amount * unitCost),
      });
    }
  }

  const materialCost = round2(breakdown.reduce((s, l) => s + l.totalCost, 0));
  const laborMinutes = batch.laborMinutes ?? Math.max(30, Math.round(batch.totalMinutes * 0.65));
  const laborRatePerHour = batch.laborRatePerHour ?? 34;
  const laborCost = round2((laborMinutes / 60) * laborRatePerHour);
  const overheadCost = round2(batch.overheadCost ?? Math.max(18, batch.doughWeightKg * 0.45));
  const unitMaterialCost = round2(materialCost / plannedYield);

  const scrapCost = round2(
    log.filter((e) => e.type === "SCRAP").reduce((s, e) => s + (e.costImpact || e.qty * unitMaterialCost), 0),
  );
  const reworkCost = round2(
    log.filter((e) => e.type === "REWORK").reduce((s, e) => s + (e.costImpact || e.qty * (unitMaterialCost * 0.3)), 0),
  );

  const actualOutput = Math.max(0, batch.yieldDone);
  const baselineDenominator = actualOutput + scrapUnits > 0 ? actualOutput + scrapUnits : plannedYield;
  const goodUnits = Math.max(0, actualOutput > 0 ? actualOutput : plannedYield - scrapUnits);
  const yieldBase = actualOutput > 0 ? actualOutput : Math.max(0, plannedYield - scrapUnits);
  const yieldPct = round2(
    Math.min(100, Math.max(0, (yieldBase / Math.max(1, baselineDenominator)) * 100)),
  );
  const varianceUnits = actualOutput > 0 ? actualOutput - plannedYield : -scrapUnits;

  const totalCost = round2(materialCost + laborCost + overheadCost + reworkCost);
  const costPerGoodUnit = round2(totalCost / Math.max(1, goodUnits));

  return {
    plannedYield,
    actualOutput,
    scrapUnits,
    reworkUnits,
    goodUnits,
    yieldPct,
    varianceUnits,
    materialCost,
    laborMinutes,
    laborRatePerHour,
    laborCost,
    overheadCost,
    scrapCost,
    reworkCost,
    totalCost,
    costPerGoodUnit,
    unitMaterialCost,
    breakdown,
    scrapReworkLog: log,
  };
}

export function computeFactoryShortageBoard(
  orders: FactoryOrder[],
  specs: EngineeringSpec[],
  lots: InventoryLot[],
): ConsolidatedShortageItem[] {
  const agg = new Map<
    string,
    {
      name: string;
      sku?: string;
      unit: string;
      requiredQty: number;
      matchedLotIds: Set<string>;
      quarantinedLotIds: Set<string>;
      impactedOrders: { orderId: string; customer: string; itemName: string; qty: number }[];
    }
  >();

  for (const order of orders) {
    if (order.status === "DISPATCHED") continue;
    const items =
      order.lineItems && order.lineItems.length > 0
        ? order.lineItems.filter((li) => !li.batchId && li.status === "NOT_QUEUED")
        : [];
    for (const item of items) {
      const check = checkFactoryItemMaterials(item, specs, lots);
      for (const req of check.requirements) {
        const existing = agg.get(req.key);
        if (existing) {
          existing.requiredQty = round2(existing.requiredQty + req.requiredQty);
          req.matchedLotIds.forEach((id) => existing.matchedLotIds.add(id));
          req.quarantinedLotIds.forEach((id) => existing.quarantinedLotIds.add(id));
          existing.impactedOrders.push({
            orderId: order.id,
            customer: order.customer,
            itemName: item.name,
            qty: req.requiredQty,
          });
        } else {
          agg.set(req.key, {
            name: req.name,
            sku: req.sku,
            unit: req.unit,
            requiredQty: req.requiredQty,
            matchedLotIds: new Set(req.matchedLotIds),
            quarantinedLotIds: new Set(req.quarantinedLotIds),
            impactedOrders: [
              {
                orderId: order.id,
                customer: order.customer,
                itemName: item.name,
                qty: req.requiredQty,
              },
            ],
          });
        }
      }
    }
  }

  const results: ConsolidatedShortageItem[] = [];
  for (const [key, entry] of agg.entries()) {
    const usable = lots.filter((l) => entry.matchedLotIds.has(l.id) && l.status !== "QUARANTINE");
    const quarantined = lots.filter((l) => entry.quarantinedLotIds.has(l.id));
    const availableQty = round2(usable.reduce((s, l) => s + Math.max(0, l.qtyOnHand), 0));
    const deficitQty = round2(Math.max(0, entry.requiredQty - availableQty));
    const remainingQty = round2(Math.max(0, availableQty - entry.requiredQty));
    const primaryLot = usable[0] ?? quarantined[0];
    const unitCost = defaultFactoryUnitCost(primaryLot);

    let status: ConsolidatedShortageItem["status"] | null = null;
    if (usable.length === 0 && quarantined.length > 0) status = "QUARANTINE_ONLY";
    else if (usable.length === 0) status = "MISSING_LOT";
    else if (deficitQty > 0) status = "SHORTFALL";
    else if (remainingQty <= Math.max(entry.requiredQty * 0.25, 2)) status = "LOW_STOCK";

    if (!status) continue;
    results.push({
      key,
      name: entry.name,
      sku: entry.sku,
      unit: entry.unit,
      requiredQty: entry.requiredQty,
      availableQty,
      deficitQty,
      remainingQty,
      unitCost,
      estimatedShortageCost: round2(deficitQty * unitCost),
      matchedLotId: primaryLot?.id,
      quarantinedLotIds: quarantined.map((l) => l.id),
      status,
      impactedOrders: entry.impactedOrders,
    });
  }

  const severity = { QUARANTINE_ONLY: 0, MISSING_LOT: 1, SHORTFALL: 2, LOW_STOCK: 3 };
  return results.sort((a, b) => severity[a.status] - severity[b.status] || b.estimatedShortageCost - a.estimatedShortageCost);
}

export function computeBakeryShortageBoard(
  orders: BakeryOrder[],
  recipes: BakeryRecipe[],
  lots: BakeryIngredientLot[],
): ConsolidatedShortageItem[] {
  const agg = new Map<
    string,
    {
      name: string;
      unit: string;
      requiredQty: number;
      matchedLotIds: Set<string>;
      quarantinedLotIds: Set<string>;
      impactedOrders: { orderId: string; customer: string; itemName: string; qty: number }[];
    }
  >();

  for (const order of orders) {
    if (order.status === "DISPATCHED") continue;
    const items = order.lineItems.filter((li) => !li.batchId && li.status === "NOT_QUEUED");
    for (const item of items) {
      const check = checkBakeryItemMaterials(item, recipes, lots);
      for (const req of check.requirements) {
        if (req.status === "UTILITY") continue;
        const existing = agg.get(req.key);
        if (existing) {
          existing.requiredQty = round2(existing.requiredQty + req.requiredQty);
          req.matchedLotIds.forEach((id) => existing.matchedLotIds.add(id));
          req.quarantinedLotIds.forEach((id) => existing.quarantinedLotIds.add(id));
          existing.impactedOrders.push({
            orderId: order.id,
            customer: order.customer,
            itemName: item.name,
            qty: req.requiredQty,
          });
        } else {
          agg.set(req.key, {
            name: req.name,
            unit: req.unit,
            requiredQty: req.requiredQty,
            matchedLotIds: new Set(req.matchedLotIds),
            quarantinedLotIds: new Set(req.quarantinedLotIds),
            impactedOrders: [
              {
                orderId: order.id,
                customer: order.customer,
                itemName: item.name,
                qty: req.requiredQty,
              },
            ],
          });
        }
      }
    }
  }

  const results: ConsolidatedShortageItem[] = [];
  for (const [key, entry] of agg.entries()) {
    const usable = lots.filter((l) => entry.matchedLotIds.has(l.id) && l.status !== "QUARANTINE");
    const quarantined = lots.filter((l) => entry.quarantinedLotIds.has(l.id));
    const availableQty = round2(usable.reduce((s, l) => s + Math.max(0, l.qtyOnHand), 0));
    const deficitQty = round2(Math.max(0, entry.requiredQty - availableQty));
    const remainingQty = round2(Math.max(0, availableQty - entry.requiredQty));
    const primaryLot = usable[0] ?? quarantined[0];
    const unitCost = defaultBakeryUnitCost(primaryLot);

    let status: ConsolidatedShortageItem["status"] | null = null;
    if (usable.length === 0 && quarantined.length > 0) status = "QUARANTINE_ONLY";
    else if (usable.length === 0) status = "MISSING_LOT";
    else if (deficitQty > 0) status = "SHORTFALL";
    else if (remainingQty <= Math.max(entry.requiredQty * 0.25, 2)) status = "LOW_STOCK";

    if (!status) continue;
    results.push({
      key,
      name: entry.name,
      unit: entry.unit,
      requiredQty: entry.requiredQty,
      availableQty,
      deficitQty,
      remainingQty,
      unitCost,
      estimatedShortageCost: round2(deficitQty * unitCost),
      matchedLotId: primaryLot?.id,
      quarantinedLotIds: quarantined.map((l) => l.id),
      status,
      impactedOrders: entry.impactedOrders,
    });
  }

  const severity = { QUARANTINE_ONLY: 0, MISSING_LOT: 1, SHORTFALL: 2, LOW_STOCK: 3 };
  return results.sort((a, b) => severity[a.status] - severity[b.status] || b.estimatedShortageCost - a.estimatedShortageCost);
}
