import type {
  BakeryIngredientLot,
  BakeryOrderLineItem,
  BakeryRecipe,
  EngineeringSpec,
  FactoryOrderLineItem,
  InventoryLot,
} from "../types/scace.ts";

export type MaterialAvailabilityStatus =
  | "SUFFICIENT"
  | "LOW_STOCK"
  | "SHORTFALL"
  | "QUARANTINE_ONLY"
  | "MISSING_LOT"
  | "UTILITY";

export interface MaterialRequirement {
  key: string;
  name: string;
  spec?: string;
  sku?: string;
  requiredQty: number;
  availableQty: number;
  remainingQty: number;
  deficitQty: number;
  unit: string;
  matchedLotId?: string;
  matchedLotIds: string[];
  quarantinedLotIds: string[];
  status: MaterialAvailabilityStatus;
  allergen?: string;
  usedByItems?: string[];
}

export interface ItemMaterialCheckResult {
  foundFormula: boolean;
  formulaId: string;
  formulaName?: string;
  requirements: MaterialRequirement[];
  overallStatus: "SUFFICIENT" | "LOW_STOCK" | "SHORTFALL" | "MISSING_FORMULA";
  shortfallCount: number;
  lowStockCount: number;
  quarantinedCount: number;
  missingCount: number;
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "with",
  "for",
  "from",
  "grade",
  "fine",
  "pure",
  "fresh",
  "cold",
  "warm",
  "organic",
  "whole",
  "dedicated",
  "nut-free",
  "zone",
  "allergen",
]);

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/**
 * Deterministic token-overlap matching between a recipe ingredient name/spec and inventory lot names.
 * Prefers stronger matches so "Cake Flour T45" matches "Cake Flour T45" rather than "Dark Rye Flour".
 */
function findMatchingBakeryLots(ingredientName: string, spec: string, lots: BakeryIngredientLot[]): BakeryIngredientLot[] {
  const ingLower = ingredientName.toLowerCase();
  const ingTokens = normalizeTokens(ingredientName);
  const specTokens = normalizeTokens(spec);

  const scored = lots
    .map((lot) => {
      const lotLower = lot.ingredient.toLowerCase();
      const lotTokens = normalizeTokens(lot.ingredient);
      const lotSpecTokens = normalizeTokens(lot.labSpec);

      if (lotLower === ingLower) return { lot, score: 100 };

      let score = 0;
      if (lotLower.includes(ingLower) || ingLower.includes(lotLower)) score += 12;

      for (const t of ingTokens) {
        if (lotTokens.includes(t) || lotTokens.some((lt) => t.length >= 4 && lt.startsWith(t))) score += 4;
        else if (lotSpecTokens.includes(t)) score += 2;
      }
      for (const t of specTokens) {
        if (lotTokens.includes(t) || lotSpecTokens.includes(t)) score += 1;
      }

      // Guard against matching unrelated flour/butter/sugar varieties
      if (ingLower.includes("rye") && !lotLower.includes("rye")) score = 0;
      if (ingLower.includes("cake flour") && lotLower.includes("rye")) score = 0;
      if (ingLower.includes("pistachio") && !lotLower.includes("pistachio")) score = 0;
      if (ingLower.includes("vanilla") && !lotLower.includes("vanilla")) score = 0;
      if (ingLower.includes("lemon") && !lotLower.includes("lemon")) score = 0;
      if ((ingLower.includes("valrhona") || ingLower.includes("chocolate") || ingLower.includes("couverture")) &&
          !(lotLower.includes("chocolate") || lotLower.includes("valrhona") || lotLower.includes("couverture"))) {
        score = 0;
      }
      if (ingLower.includes("egg") && !lotLower.includes("egg")) score = 0;
      if (ingLower.includes("sugar") && !lotLower.includes("sugar")) score = 0;
      if (/\bsalt\b/.test(ingLower) && !/\bsalt\b/.test(lotLower)) score = 0;
      if (ingLower.includes("olive oil") && !lotLower.includes("olive")) score = 0;
      if (ingLower.includes("yeast") && !lotLower.includes("yeast")) score = 0;
      if (ingLower.includes("milk") && !lotLower.includes("milk")) score = 0;
      if (ingLower.includes("butter") && !ingLower.includes("butterfat") && !lotLower.includes("butter")) score = 0;
      if (ingLower.includes("sesame") && !lotLower.includes("sesame")) score = 0;

      return { lot, score };
    })
    .filter((entry) => entry.score >= 4)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return [];

  // Keep only the strongest match tier so e.g. Cake Flour doesn't accidentally pull Bread Flour
  const bestScore = scored[0].score;
  const threshold = Math.max(4, bestScore - 3);
  return scored.filter((s) => s.score >= threshold).map((s) => s.lot);
}

function isWaterOrCultureUtility(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.includes("filtered water") || lower.includes("liquid levain") || lower.includes("poolish");
}

function roundQty(val: number): number {
  return Math.round(val * 100) / 100;
}

export function parseQtyValue(raw: string): { amount: number; unit: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^([0-9]*\.?[0-9]+)\s*(.*)$/);
  if (!match) return { amount: 0, unit: "u" };
  return {
    amount: Number.parseFloat(match[1]) || 0,
    unit: (match[2] || "u").trim(),
  };
}

function summarizeStatus(
  foundFormula: boolean,
  formulaId: string,
  formulaName: string | undefined,
  requirements: MaterialRequirement[],
): ItemMaterialCheckResult {
  if (!foundFormula) {
    return {
      foundFormula: false,
      formulaId,
      requirements: [],
      overallStatus: "MISSING_FORMULA",
      shortfallCount: 0,
      lowStockCount: 0,
      quarantinedCount: 0,
      missingCount: 0,
    };
  }

  let shortfallCount = 0;
  let lowStockCount = 0;
  let quarantinedCount = 0;
  let missingCount = 0;

  for (const r of requirements) {
    if (r.status === "SHORTFALL" || r.status === "QUARANTINE_ONLY") shortfallCount += 1;
    if (r.status === "QUARANTINE_ONLY") quarantinedCount += 1;
    if (r.status === "LOW_STOCK") lowStockCount += 1;
    if (r.status === "MISSING_LOT") {
      missingCount += 1;
      shortfallCount += 1;
    }
  }

  const overallStatus =
    shortfallCount > 0 ? "SHORTFALL" : lowStockCount > 0 ? "LOW_STOCK" : "SUFFICIENT";

  return {
    foundFormula: true,
    formulaId,
    formulaName,
    requirements,
    overallStatus,
    shortfallCount,
    lowStockCount,
    quarantinedCount,
    missingCount,
  };
}

function evaluateAvailability(
  requiredQty: number,
  usableLots: { id: string; qtyOnHand: number; unit: string }[],
  quarantinedLots: { id: string }[],
  fallbackUnit: string,
): {
  availableQty: number;
  remainingQty: number;
  deficitQty: number;
  unit: string;
  matchedLotId?: string;
  matchedLotIds: string[];
  quarantinedLotIds: string[];
  status: MaterialAvailabilityStatus;
} {
  const quarantinedLotIds = quarantinedLots.map((l) => l.id);

  if (usableLots.length === 0 && quarantinedLots.length > 0) {
    return {
      availableQty: 0,
      remainingQty: 0,
      deficitQty: roundQty(requiredQty),
      unit: fallbackUnit,
      matchedLotId: quarantinedLotIds[0],
      matchedLotIds: [],
      quarantinedLotIds,
      status: "QUARANTINE_ONLY",
    };
  }

  if (usableLots.length === 0) {
    return {
      availableQty: 0,
      remainingQty: 0,
      deficitQty: roundQty(requiredQty),
      unit: fallbackUnit,
      matchedLotIds: [],
      quarantinedLotIds,
      status: "MISSING_LOT",
    };
  }

  const availableQty = roundQty(usableLots.reduce((sum, l) => sum + Math.max(0, l.qtyOnHand), 0));
  const remainingQty = roundQty(Math.max(0, availableQty - requiredQty));
  const deficitQty = roundQty(Math.max(0, requiredQty - availableQty));
  const unit = usableLots[0].unit || fallbackUnit;
  const matchedLotIds = usableLots.map((l) => l.id);

  let status: MaterialAvailabilityStatus = "SUFFICIENT";
  if (deficitQty > 0) {
    status = "SHORTFALL";
  } else if (remainingQty <= Math.max(requiredQty * 0.25, 2)) {
    status = "LOW_STOCK";
  }

  return {
    availableQty,
    remainingQty,
    deficitQty,
    unit,
    matchedLotId: matchedLotIds[0],
    matchedLotIds,
    quarantinedLotIds,
    status,
  };
}

export function checkBakeryItemMaterials(
  item: Pick<BakeryOrderLineItem, "recipeId" | "qty" | "name">,
  recipes: BakeryRecipe[],
  lots: BakeryIngredientLot[],
): ItemMaterialCheckResult {
  const recipe = recipes.find((r) => r.id === item.recipeId);
  if (!recipe) {
    return summarizeStatus(false, item.recipeId, undefined, []);
  }

  const scale = Math.max(0, item.qty) / Math.max(1, recipe.defaultYield);

  const requirements: MaterialRequirement[] = recipe.ingredients.map((ing) => {
    const requiredQty = roundQty(ing.weightKg * scale);
    const defaultUnit = ing.name.toLowerCase().includes("milk") || ing.name.toLowerCase().includes("water") || ing.name.toLowerCase().includes("oil")
      ? "L"
      : "kg";

    if (isWaterOrCultureUtility(ing.name)) {
      return {
        key: `utility:${ing.name.toLowerCase()}`,
        name: ing.name,
        spec: ing.spec,
        requiredQty,
        availableQty: requiredQty,
        remainingQty: requiredQty,
        deficitQty: 0,
        unit: defaultUnit,
        matchedLotIds: [],
        quarantinedLotIds: [],
        status: "UTILITY",
        allergen: ing.allergen,
      };
    }

    const matched = findMatchingBakeryLots(ing.name, ing.spec, lots);
    const usable = matched.filter((l) => l.status !== "QUARANTINE");
    const quarantined = matched.filter((l) => l.status === "QUARANTINE");
    const evalRes = evaluateAvailability(requiredQty, usable, quarantined, defaultUnit);

    return {
      key: evalRes.matchedLotId ?? `ing:${ing.name.toLowerCase()}`,
      name: ing.name,
      spec: ing.spec,
      requiredQty,
      ...evalRes,
      allergen: ing.allergen,
    };
  });

  return summarizeStatus(true, recipe.id, recipe.name, requirements);
}

/**
 * Aggregates raw material requirements across all unqueued bakery order line items
 * so shared ingredients (like butter or cake flour) reveal combined shortfalls.
 */
export function checkBakeryOrderAggregateMaterials(
  lineItems: BakeryOrderLineItem[],
  recipes: BakeryRecipe[],
  lots: BakeryIngredientLot[],
): ItemMaterialCheckResult {
  const unqueued = lineItems.filter((li) => !li.batchId && li.status === "NOT_QUEUED");
  const agg = new Map<string, MaterialRequirement & { usableLotIds: Set<string>; quarLotIds: Set<string> }>();

  for (const item of unqueued) {
    const check = checkBakeryItemMaterials(item, recipes, lots);
    for (const req of check.requirements) {
      if (req.status === "UTILITY") continue;
      const existing = agg.get(req.key);
      if (existing) {
        existing.requiredQty = roundQty(existing.requiredQty + req.requiredQty);
        existing.usedByItems = Array.from(new Set([...(existing.usedByItems ?? []), item.name]));
        req.matchedLotIds.forEach((id) => existing.usableLotIds.add(id));
        req.quarantinedLotIds.forEach((id) => existing.quarLotIds.add(id));
      } else {
        agg.set(req.key, {
          ...req,
          usedByItems: [item.name],
          usableLotIds: new Set(req.matchedLotIds),
          quarLotIds: new Set(req.quarantinedLotIds),
        });
      }
    }
  }

  const requirements: MaterialRequirement[] = Array.from(agg.values()).map((entry) => {
    const usable = lots.filter((l) => entry.usableLotIds.has(l.id));
    const quarantined = lots.filter((l) => entry.quarLotIds.has(l.id));
    const evalRes = evaluateAvailability(entry.requiredQty, usable, quarantined, entry.unit);
    return {
      key: entry.key,
      name: entry.name,
      spec: entry.spec,
      requiredQty: entry.requiredQty,
      ...evalRes,
      allergen: entry.allergen,
      usedByItems: entry.usedByItems,
    };
  });

  return summarizeStatus(true, "ORDER_AGGREGATE", "Combined Unqueued Demand", requirements);
}

export function checkFactoryItemMaterials(
  item: Pick<FactoryOrderLineItem, "specId" | "qty" | "name">,
  specs: EngineeringSpec[],
  lots: InventoryLot[],
): ItemMaterialCheckResult {
  const spec = specs.find((s) => s.id === item.specId);
  if (!spec) {
    return summarizeStatus(false, item.specId, undefined, []);
  }

  const requirements: MaterialRequirement[] = spec.bom.map((bomLine) => {
    const parsed = parseQtyValue(bomLine.qtyPerUnit);
    const requiredQty = roundQty(parsed.amount * Math.max(0, item.qty));

    const matched = lots.filter(
      (l) =>
        l.sku.toLowerCase() === bomLine.sku.toLowerCase() ||
        l.material.toLowerCase() === bomLine.material.toLowerCase(),
    );
    const usable = matched.filter((l) => l.status !== "QUARANTINE");
    const quarantined = matched.filter((l) => l.status === "QUARANTINE");
    const evalRes = evaluateAvailability(requiredQty, usable, quarantined, parsed.unit);

    return {
      key: bomLine.sku,
      name: bomLine.material,
      sku: bomLine.sku,
      spec: bomLine.lotClass,
      requiredQty,
      ...evalRes,
    };
  });

  return summarizeStatus(true, spec.id, spec.name, requirements);
}

export function checkFactoryOrderAggregateMaterials(
  lineItems: FactoryOrderLineItem[],
  specs: EngineeringSpec[],
  lots: InventoryLot[],
): ItemMaterialCheckResult {
  const unqueued = lineItems.filter((li) => !li.batchId && li.status === "NOT_QUEUED");
  const agg = new Map<string, MaterialRequirement & { usableLotIds: Set<string>; quarLotIds: Set<string> }>();

  for (const item of unqueued) {
    const check = checkFactoryItemMaterials(item, specs, lots);
    for (const req of check.requirements) {
      const existing = agg.get(req.key);
      if (existing) {
        existing.requiredQty = roundQty(existing.requiredQty + req.requiredQty);
        existing.usedByItems = Array.from(new Set([...(existing.usedByItems ?? []), item.name]));
        req.matchedLotIds.forEach((id) => existing.usableLotIds.add(id));
        req.quarantinedLotIds.forEach((id) => existing.quarLotIds.add(id));
      } else {
        agg.set(req.key, {
          ...req,
          usedByItems: [item.name],
          usableLotIds: new Set(req.matchedLotIds),
          quarLotIds: new Set(req.quarantinedLotIds),
        });
      }
    }
  }

  const requirements: MaterialRequirement[] = Array.from(agg.values()).map((entry) => {
    const usable = lots.filter((l) => entry.usableLotIds.has(l.id));
    const quarantined = lots.filter((l) => entry.quarLotIds.has(l.id));
    const evalRes = evaluateAvailability(entry.requiredQty, usable, quarantined, entry.unit);
    return {
      key: entry.key,
      name: entry.name,
      sku: entry.sku,
      spec: entry.spec,
      requiredQty: entry.requiredQty,
      ...evalRes,
      usedByItems: entry.usedByItems,
    };
  });

  return summarizeStatus(true, "ORDER_AGGREGATE", "Combined Unqueued BOM", requirements);
}
