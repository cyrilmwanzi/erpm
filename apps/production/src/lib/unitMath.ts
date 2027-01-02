import type {
  BakeryIngredientLot,
  CatalogItemSummary,
  InventoryLot,
  UnitConversionSummary,
  UnitOfMeasureSummary,
} from "@/src/types/scace";

export function findUnitByToken(
  token: string | null | undefined,
  units: UnitOfMeasureSummary[],
): UnitOfMeasureSummary | null {
  const norm = (token || "").trim().toLowerCase();
  if (!norm) return null;
  return (
    units.find((u) => u.code.trim().toLowerCase() === norm) ??
    units.find((u) => u.symbol.trim().toLowerCase() === norm) ??
    units.find((u) => u.name.trim().toLowerCase() === norm) ??
    null
  );
}

export function resolveUnitConversionFactor(
  fromUnitId: string | null | undefined,
  toUnitTokenOrId: string | null | undefined,
  units: UnitOfMeasureSummary[],
  conversions: UnitConversionSummary[],
): { factor: number; compatible: boolean; toUnit: UnitOfMeasureSummary | null } {
  if (!fromUnitId || !toUnitTokenOrId) {
    return { factor: 1, compatible: true, toUnit: null };
  }
  const fromUnit = units.find((u) => u.id === fromUnitId) ?? null;
  const toUnit =
    units.find((u) => u.id === toUnitTokenOrId) ??
    findUnitByToken(toUnitTokenOrId, units);

  if (!fromUnit) {
    return { factor: 1, compatible: true, toUnit };
  }
  if (!toUnit) {
    const token = toUnitTokenOrId.trim().toLowerCase();
    const matches =
      fromUnit.code.trim().toLowerCase() === token ||
      fromUnit.symbol.trim().toLowerCase() === token ||
      fromUnit.name.trim().toLowerCase() === token;
    return { factor: 1, compatible: matches, toUnit: null };
  }
  if (fromUnit.id === toUnit.id) {
    return { factor: 1, compatible: true, toUnit };
  }
  if (fromUnit.dimension !== toUnit.dimension) {
    return { factor: 0, compatible: false, toUnit };
  }

  const adj = new Map<string, Array<{ to: string; factor: number }>>();
  const push = (a: string, b: string, factor: number) => {
    if (!(factor > 0) || !Number.isFinite(factor)) return;
    const list = adj.get(a) ?? [];
    list.push({ to: b, factor });
    adj.set(a, list);
  };
  for (const edge of conversions) {
    if (edge.isActive === false || !(edge.factor > 0)) continue;
    push(edge.fromUnitId, edge.toUnitId, edge.factor);
    push(edge.toUnitId, edge.fromUnitId, 1 / edge.factor);
  }

  const visited = new Set<string>([fromUnit.id]);
  const queue: Array<{ id: string; factor: number }> = [{ id: fromUnit.id, factor: 1 }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const next of adj.get(cur.id) ?? []) {
      if (visited.has(next.to)) continue;
      const combined = cur.factor * next.factor;
      if (next.to === toUnit.id) {
        return { factor: combined, compatible: true, toUnit };
      }
      visited.add(next.to);
      queue.push({ id: next.to, factor: combined });
    }
  }
  return { factor: 0, compatible: false, toUnit };
}

export function getCompatibleUnitsForItem(
  item: CatalogItemSummary | null | undefined,
  units: UnitOfMeasureSummary[],
  conversions: UnitConversionSummary[],
): UnitOfMeasureSummary[] {
  if (!item || units.length === 0) return units;
  const baseUnit = findUnitByToken(item.unitOfMeasure, units);
  if (!baseUnit) return units;
  return units.filter((u) => {
    if (u.id === baseUnit.id) return true;
    if (u.dimension !== baseUnit.dimension) return false;
    return resolveUnitConversionFactor(u.id, baseUnit.id, units, conversions).compatible;
  });
}

export function formatQtyNumber(value: number, maxDecimals = 3): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Number(value.toFixed(maxDecimals));
  return String(rounded);
}

export function getItemAvailableStock(
  itemId: string | undefined,
  lots: Array<InventoryLot | BakeryIngredientLot>,
): number {
  if (!itemId) return 0;
  return lots.reduce((sum, lot) => {
    if (lot.itemId !== itemId) return sum;
    if ("status" in lot && lot.status === "QUARANTINE") return sum;
    const reserved = "qtyReserved" in lot ? lot.qtyReserved : 0;
    return sum + Math.max(0, lot.qtyOnHand - reserved);
  }, 0);
}
