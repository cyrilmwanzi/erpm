import { ConflictException } from "@nestjs/common";
import { type Prisma } from "@scace/db";
import {
  SCALE_FACTOR,
  findConversionFactor,
  microToDecimalString,
  microToNumber,
  mulMicro,
  parseDecimalToMicro,
} from "../units/units.math.js";

export interface MaterialShortageItem {
  itemId: string;
  sku: string;
  name: string;
  locationId: string;
  locationCode: string;
  unitId: string | null;
  unitSymbol: string;
  baseUnitSymbol: string;
  conversionFactorDecimal: string;
  requiredQtyDecimal: string;
  requiredBaseQtyDecimal: string;
  scrapAllowanceBaseQtyDecimal: string;
  availableBaseQtyDecimal: string;
  shortageBaseQtyDecimal: string;
  shortageQtyDecimal: string;
  bomLineId: string | null;
  allowNegativeStock: boolean;
  trackInventory: boolean;
}

export interface EvaluatedBomMaterialLine {
  bomLineId: string;
  itemId: string;
  sku: string;
  name: string;
  unitId: string | null;
  unitSymbol: string;
  baseUnitSymbol: string;
  conversionFactorDecimal: string;
  netRequiredBaseMicro: bigint;
  scrapAllowanceBaseMicro: bigint;
  grossRequiredBaseMicro: bigint;
  availableBaseMicro: bigint;
  shortageBaseMicro: bigint;
  sufficient: boolean;
  trackInventory: boolean;
  allowNegativeStock: boolean;
  packId: string | null;
  unitsPerPack: number;
  issueMethod: string;
  subAssemblyStrategy: string;
  operationSequence: number | null;
}

export interface BomAvailabilityReport {
  ready: boolean;
  locationId: string;
  locationCode: string;
  bomId: string | null;
  plannedOutputQtyDecimal: string;
  scaleFactorDecimal: string;
  items: EvaluatedBomMaterialLine[];
  shortages: MaterialShortageItem[];
}

export function decimalLikeToMicro(
  decimalValue: unknown,
  intFallback?: number | null,
): bigint {
  if (decimalValue !== null && decimalValue !== undefined) {
    const str = String(decimalValue).trim();
    if (str.length > 0) {
      try {
        const parsed = parseDecimalToMicro(str);
        if (parsed !== 0n || !intFallback) {
          return parsed;
        }
      } catch {
        // Fall through to integer fallback below.
      }
    }
  }
  return BigInt(Math.round(intFallback ?? 0)) * SCALE_FACTOR;
}

export function microToIntFloor(micro: bigint): number {
  const neg = micro < 0n;
  const abs = neg ? -micro : micro;
  const val = Number(abs / SCALE_FACTOR);
  return neg ? -val : val;
}

export function microToIntCeil(micro: bigint): number {
  if (micro <= 0n) {
    return microToIntFloor(micro);
  }
  return Number((micro + SCALE_FACTOR - 1n) / SCALE_FACTOR);
}

export function microToIntRound(micro: bigint): number {
  const neg = micro < 0n;
  const abs = neg ? -micro : micro;
  const val = Number((abs + SCALE_FACTOR / 2n) / SCALE_FACTOR);
  return neg ? -val : val;
}

/**
 * Exact BigInt micro computation for BOM line scaling + scrap allowance (in basis points).
 * Example: 0.05 kg * scale 2.5 = 0.125 kg (never rounded up to 1 kg).
 */
export function computeScaledBomRequirementMicro(
  baseQtyMicro: bigint,
  scaleMicro: bigint,
  scrapBps: number,
): {
  netReqMicro: bigint;
  scrapAllowanceMicro: bigint;
  grossReqMicro: bigint;
} {
  const netReqMicro = mulMicro(baseQtyMicro, scaleMicro);
  const safeScrapBps = Math.max(0, Math.round(scrapBps || 0));
  const scrapAllowanceMicro =
    safeScrapBps > 0
      ? (netReqMicro * BigInt(safeScrapBps) + 5_000n) / 10_000n
      : 0n;
  const grossReqMicro = netReqMicro + scrapAllowanceMicro;
  return { netReqMicro, scrapAllowanceMicro, grossReqMicro };
}

export function computeRatioMicro(numeratorMicro: bigint, denominatorMicro: bigint): bigint {
  if (denominatorMicro === 0n) return SCALE_FACTOR;
  return (numeratorMicro * SCALE_FACTOR + denominatorMicro / 2n) / denominatorMicro;
}

export function computeLineCostCentsFromMicro(
  unitCostCents: number,
  qtyMicro: bigint,
): number {
  if (qtyMicro === 0n || unitCostCents === 0) return 0;
  const neg = qtyMicro < 0n;
  const abs = neg ? -qtyMicro : qtyMicro;
  const total = Number((BigInt(Math.round(unitCostCents)) * abs + SCALE_FACTOR / 2n) / SCALE_FACTOR);
  return neg ? -total : total;
}

export function getStockBalanceOnHandMicro(balance: {
  onHandQty?: number | null;
  onHandQtyDecimal?: unknown;
} | null | undefined): bigint {
  if (!balance) return 0n;
  return decimalLikeToMicro(balance.onHandQtyDecimal, balance.onHandQty ?? 0);
}

export function getStockBalanceReservedMicro(balance: {
  reservedQty?: number | null;
  reservedQtyDecimal?: unknown;
} | null | undefined): bigint {
  if (!balance) return 0n;
  return decimalLikeToMicro(balance.reservedQtyDecimal, balance.reservedQty ?? 0);
}

export function getStockBalanceAvailableMicro(balance: {
  onHandQty?: number | null;
  reservedQty?: number | null;
  onHandQtyDecimal?: unknown;
  reservedQtyDecimal?: unknown;
} | null | undefined): bigint {
  const available = getStockBalanceOnHandMicro(balance) - getStockBalanceReservedMicro(balance);
  return available > 0n ? available : 0n;
}

export function getStockLotOnHandMicro(lot: {
  onHandQty?: number | null;
  onHandQtyDecimal?: unknown;
} | null | undefined): bigint {
  if (!lot) return 0n;
  return decimalLikeToMicro(lot.onHandQtyDecimal, lot.onHandQty ?? 0);
}

export function getStockLotQuarantinedMicro(lot: {
  quarantinedQty?: number | null;
  quarantinedQtyDecimal?: unknown;
} | null | undefined): bigint {
  if (!lot) return 0n;
  return decimalLikeToMicro(lot.quarantinedQtyDecimal, lot.quarantinedQty ?? 0);
}

export function computeConsumptionVariance(params: {
  plannedBaseMicro: bigint;
  actualBaseMicro: bigint;
  unitCostCents: number;
}): {
  varianceBaseMicro: bigint;
  varianceBaseQtyDecimal: string;
  variancePercent: number;
  varianceCostCents: number;
} {
  const varianceBaseMicro = params.actualBaseMicro - params.plannedBaseMicro;
  const variancePercentRaw =
    params.plannedBaseMicro > 0n
      ? (microToNumber(varianceBaseMicro) / microToNumber(params.plannedBaseMicro)) * 100
      : params.actualBaseMicro > 0n
        ? 100
        : 0;
  const variancePercent = Math.round(variancePercentRaw * 10000) / 10000;
  const varianceCostCents = computeLineCostCentsFromMicro(
    params.unitCostCents,
    varianceBaseMicro,
  );
  return {
    varianceBaseMicro,
    varianceBaseQtyDecimal: microToDecimalString(varianceBaseMicro),
    variancePercent,
    varianceCostCents,
  };
}

export function throwInsufficientMaterialShortage(
  shortages: MaterialShortageItem[],
  contextLabel = "launch this production batch",
): never {
  const summary = shortages
    .slice(0, 4)
    .map(
      (s) =>
        `${s.sku} (need ${s.requiredBaseQtyDecimal} ${s.baseUnitSymbol}, available ${s.availableBaseQtyDecimal} ${s.baseUnitSymbol}, short ${s.shortageBaseQtyDecimal} ${s.baseUnitSymbol})`,
    )
    .join("; ");
  const extra = shortages.length > 4 ? ` (+${shortages.length - 4} more)` : "";
  throw new ConflictException({
    code: "INSUFFICIENT_MATERIAL_STOCK",
    message: `Cannot ${contextLabel} due to insufficient raw material stock: ${summary}${extra}.`,
    shortages,
  });
}

export async function resolveUnitFactorMicroForItemTx(
  tx: Prisma.TransactionClient,
  organizationId: string,
  fromUnitId: string | null | undefined,
  baseUnitToken: string,
): Promise<{
  unitId: string | null;
  unitSymbol: string;
  baseUnitSymbol: string;
  factorMicro: bigint;
  compatible: boolean;
}> {
  const units = await tx.unitOfMeasure.findMany({
    where: { organizationId, isActive: true },
    select: { id: true, code: true, symbol: true, name: true, dimension: true },
  });
  const token = (baseUnitToken || "").trim().toLowerCase();
  const baseUnit =
    units.find(
      (u) =>
        u.code.toLowerCase() === token ||
        u.symbol.toLowerCase() === token ||
        u.name.toLowerCase() === token,
    ) ?? null;
  const baseUnitSymbol = baseUnit?.symbol || baseUnitToken || "unit";

  if (!fromUnitId) {
    return {
      unitId: baseUnit?.id ?? null,
      unitSymbol: baseUnitSymbol,
      baseUnitSymbol,
      factorMicro: SCALE_FACTOR,
      compatible: true,
    };
  }

  const fromUnit = units.find((u) => u.id === fromUnitId) ?? null;
  if (!fromUnit) {
    return {
      unitId: fromUnitId,
      unitSymbol: baseUnitSymbol,
      baseUnitSymbol,
      factorMicro: SCALE_FACTOR,
      compatible: false,
    };
  }

  if (!baseUnit) {
    return {
      unitId: fromUnit.id,
      unitSymbol: fromUnit.symbol,
      baseUnitSymbol,
      factorMicro: SCALE_FACTOR,
      compatible: true,
    };
  }

  if (fromUnit.id === baseUnit.id) {
    return {
      unitId: fromUnit.id,
      unitSymbol: fromUnit.symbol,
      baseUnitSymbol: baseUnit.symbol,
      factorMicro: SCALE_FACTOR,
      compatible: true,
    };
  }

  if (fromUnit.dimension !== baseUnit.dimension) {
    return {
      unitId: fromUnit.id,
      unitSymbol: fromUnit.symbol,
      baseUnitSymbol: baseUnit.symbol,
      factorMicro: SCALE_FACTOR,
      compatible: false,
    };
  }

  const conversions = await tx.unitConversion.findMany({
    where: { organizationId, isActive: true },
    select: { fromUnitId: true, toUnitId: true, factor: true, isExact: true },
  });
  const edges = conversions.map((c) => ({
    fromUnitId: c.fromUnitId,
    toUnitId: c.toUnitId,
    factorMicro: parseDecimalToMicro(c.factor.toString()),
    isExact: c.isExact,
  }));
  const found = findConversionFactor(fromUnit.id, baseUnit.id, edges);
  if (found === null) {
    return {
      unitId: fromUnit.id,
      unitSymbol: fromUnit.symbol,
      baseUnitSymbol: baseUnit.symbol,
      factorMicro: SCALE_FACTOR,
      compatible: false,
    };
  }

  return {
    unitId: fromUnit.id,
    unitSymbol: fromUnit.symbol,
    baseUnitSymbol: baseUnit.symbol,
    factorMicro: found.factorMicro,
    compatible: true,
  };
}

export async function evaluateBomAvailabilityTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    locationId: string;
    locationCode: string;
    bomId: string;
    plannedOutputQtyDecimal: string | number;
  },
): Promise<BomAvailabilityReport> {
  const bom = await tx.billOfMaterial.findFirst({
    where: { id: params.bomId, organizationId: params.organizationId },
    include: {
      lines: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          componentItem: {
            select: {
              id: true,
              sku: true,
              name: true,
              unitOfMeasure: true,
              trackInventory: true,
              allowNegativeStock: true,
            },
          },
          unit: {
            select: { id: true, code: true, symbol: true, name: true },
          },
        },
      },
    },
  });

  const targetMicro = parseDecimalToMicro(params.plannedOutputQtyDecimal);
  if (!bom) {
    return {
      ready: true,
      locationId: params.locationId,
      locationCode: params.locationCode,
      bomId: null,
      plannedOutputQtyDecimal: microToDecimalString(targetMicro),
      scaleFactorDecimal: "1",
      items: [],
      shortages: [],
    };
  }

  const yieldMicro = BigInt(Math.max(1, bom.yieldQty)) * SCALE_FACTOR;
  const scaleMicro = computeRatioMicro(
    targetMicro > 0n ? targetMicro : yieldMicro,
    yieldMicro,
  );

  // Aggregate by itemId to detect cumulative shortages when a BOM lists the same raw material twice.
  const balances = await tx.stockBalance.findMany({
    where: {
      organizationId: params.organizationId,
      locationId: params.locationId,
      itemId: { in: bom.lines.map((l) => l.componentItemId) },
    },
  });
  const balMap = new Map(balances.map((b) => [b.itemId, b]));
  const runningRequiredByItem = new Map<string, bigint>();

  const items: EvaluatedBomMaterialLine[] = [];
  const shortages: MaterialShortageItem[] = [];

  for (const line of bom.lines) {
    const baseLineMicro = decimalLikeToMicro(
      line.baseQuantityDecimal,
      line.baseQuantity,
    );
    const { netReqMicro, scrapAllowanceMicro, grossReqMicro } =
      computeScaledBomRequirementMicro(baseLineMicro, scaleMicro, line.scrapBps);

    const factorMicro = decimalLikeToMicro(line.conversionFactorDecimal, 1);
    const bal = balMap.get(line.componentItemId);
    const availableTotalMicro = getStockBalanceAvailableMicro(bal);
    const prevRequired = runningRequiredByItem.get(line.componentItemId) ?? 0n;
    const remainingAvailForLine =
      availableTotalMicro > prevRequired ? availableTotalMicro - prevRequired : 0n;
    runningRequiredByItem.set(line.componentItemId, prevRequired + grossReqMicro);

    const shortageMicro =
      line.componentItem.trackInventory &&
      !line.componentItem.allowNegativeStock &&
      grossReqMicro > remainingAvailForLine
        ? grossReqMicro - remainingAvailForLine
        : 0n;

    const unitSymbol = line.unit?.symbol ?? line.componentItem.unitOfMeasure;
    const baseUnitSymbol = line.componentItem.unitOfMeasure;

    items.push({
      bomLineId: line.id,
      itemId: line.componentItemId,
      sku: line.componentItem.sku,
      name: line.componentItem.name,
      unitId: line.unitId ?? null,
      unitSymbol,
      baseUnitSymbol,
      conversionFactorDecimal: microToDecimalString(factorMicro),
      netRequiredBaseMicro: netReqMicro,
      scrapAllowanceBaseMicro: scrapAllowanceMicro,
      grossRequiredBaseMicro: grossReqMicro,
      availableBaseMicro: remainingAvailForLine,
      shortageBaseMicro: shortageMicro,
      sufficient: shortageMicro === 0n,
      trackInventory: line.componentItem.trackInventory,
      allowNegativeStock: line.componentItem.allowNegativeStock,
      packId: line.packId ?? null,
      unitsPerPack: line.unitsPerPack,
      issueMethod: line.issueMethod,
      subAssemblyStrategy: line.subAssemblyStrategy,
      operationSequence: line.operationSequence ?? null,
    });

    if (shortageMicro > 0n) {
      const safeFactor = factorMicro > 0n ? factorMicro : SCALE_FACTOR;
      const reqDisplayMicro = computeRatioMicro(grossReqMicro, safeFactor);
      const shortDisplayMicro = computeRatioMicro(shortageMicro, safeFactor);
      shortages.push({
        itemId: line.componentItemId,
        sku: line.componentItem.sku,
        name: line.componentItem.name,
        locationId: params.locationId,
        locationCode: params.locationCode,
        unitId: line.unitId ?? null,
        unitSymbol,
        baseUnitSymbol,
        conversionFactorDecimal: microToDecimalString(safeFactor),
        requiredQtyDecimal: microToDecimalString(reqDisplayMicro),
        requiredBaseQtyDecimal: microToDecimalString(grossReqMicro),
        scrapAllowanceBaseQtyDecimal: microToDecimalString(scrapAllowanceMicro),
        availableBaseQtyDecimal: microToDecimalString(remainingAvailForLine),
        shortageBaseQtyDecimal: microToDecimalString(shortageMicro),
        shortageQtyDecimal: microToDecimalString(shortDisplayMicro),
        bomLineId: line.id,
        allowNegativeStock: line.componentItem.allowNegativeStock,
        trackInventory: line.componentItem.trackInventory,
      });
    }
  }

  return {
    ready: shortages.length === 0,
    locationId: params.locationId,
    locationCode: params.locationCode,
    bomId: bom.id,
    plannedOutputQtyDecimal: microToDecimalString(targetMicro),
    scaleFactorDecimal: microToDecimalString(scaleMicro),
    items,
    shortages,
  };
}

export function serializeAvailabilityReport(report: BomAvailabilityReport) {
  return {
    ready: report.ready,
    locationId: report.locationId,
    locationCode: report.locationCode,
    bomId: report.bomId,
    plannedOutputQtyDecimal: report.plannedOutputQtyDecimal,
    scaleFactorDecimal: report.scaleFactorDecimal,
    shortages: report.shortages,
    items: report.items.map((item) => ({
      bomLineId: item.bomLineId,
      itemId: item.itemId,
      sku: item.sku,
      name: item.name,
      unitId: item.unitId,
      unitSymbol: item.unitSymbol,
      baseUnitSymbol: item.baseUnitSymbol,
      conversionFactorDecimal: item.conversionFactorDecimal,
      netRequiredBaseQtyDecimal: microToDecimalString(item.netRequiredBaseMicro),
      scrapAllowanceBaseQtyDecimal: microToDecimalString(item.scrapAllowanceBaseMicro),
      grossRequiredBaseQtyDecimal: microToDecimalString(item.grossRequiredBaseMicro),
      availableBaseQtyDecimal: microToDecimalString(item.availableBaseMicro),
      shortageBaseQtyDecimal: microToDecimalString(item.shortageBaseMicro),
      sufficient: item.sufficient,
      trackInventory: item.trackInventory,
      allowNegativeStock: item.allowNegativeStock,
      issueMethod: item.issueMethod,
      operationSequence: item.operationSequence,
    })),
  };
}
