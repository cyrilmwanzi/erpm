export const DECIMAL_SCALE = 6;
export const SCALE_FACTOR = 1_000_000n;

export type UnitPriceSource =
  | "PRICE_BOOK_UNIT"
  | "ITEM_UNIT_OVERRIDE"
  | "AUTO_CALCULATED_FALLBACK";

export function parseDecimalToMicro(input: string | number | null | undefined): bigint {
  if (input === null || input === undefined) {
    throw new Error("Quantity value is required.");
  }
  const raw = typeof input === "number" ? input.toString() : String(input).trim();
  if (!raw) {
    throw new Error("Quantity value cannot be empty.");
  }
  // Support scientific notation from JS numbers (e.g. 1e-6)
  const normalized = /[eE]/.test(raw)
    ? Number(raw).toFixed(DECIMAL_SCALE)
    : raw;

  const match = normalized.match(/^([+-])?(\d+)(?:\.(\d+))?$/);
  if (!match) {
    throw new Error(`Invalid decimal value: "${raw}".`);
  }
  const sign = match[1] === "-" ? -1n : 1n;
  const intPart = BigInt(match[2] ?? "0");
  const fracStr = (match[3] ?? "").padEnd(DECIMAL_SCALE + 1, "0");
  const keepFrac = BigInt(fracStr.slice(0, DECIMAL_SCALE));
  const roundDigit = Number(fracStr[DECIMAL_SCALE] ?? "0");
  let micro = intPart * SCALE_FACTOR + keepFrac;
  if (roundDigit >= 5) {
    micro += 1n;
  }
  return sign * micro;
}

export function microToDecimalString(micro: bigint, maxDecimals = DECIMAL_SCALE): string {
  const neg = micro < 0n;
  const abs = neg ? -micro : micro;
  const intPart = abs / SCALE_FACTOR;
  const fracRaw = (abs % SCALE_FACTOR).toString().padStart(DECIMAL_SCALE, "0");
  const safePlaces = Math.max(0, Math.min(DECIMAL_SCALE, maxDecimals));
  if (safePlaces === 0) {
    const roundUp = Number(fracRaw[0] ?? "0") >= 5 ? 1n : 0n;
    return `${neg && intPart + roundUp > 0n ? "-" : ""}${intPart + roundUp}`;
  }
  const trimmed = fracRaw.slice(0, safePlaces).replace(/0+$/, "");
  const out = trimmed.length > 0 ? `${intPart}.${trimmed}` : `${intPart}`;
  return neg && out !== "0" ? `-${out}` : out;
}

export function microToNumber(micro: bigint): number {
  return Number(micro) / 1_000_000;
}

export function roundMicro(micro: bigint, decimalPlaces: number): bigint {
  const places = Math.max(0, Math.min(DECIMAL_SCALE, Math.trunc(decimalPlaces)));
  if (places >= DECIMAL_SCALE) return micro;
  const step = 10n ** BigInt(DECIMAL_SCALE - places);
  const half = step / 2n;
  const neg = micro < 0n;
  const abs = neg ? -micro : micro;
  const rounded = ((abs + half) / step) * step;
  return neg ? -rounded : rounded;
}

export function mulMicro(a: bigint, b: bigint): bigint {
  const neg = (a < 0n) !== (b < 0n);
  const absA = a < 0n ? -a : a;
  const absB = b < 0n ? -b : b;
  const prod = absA * absB;
  const rounded = (prod + SCALE_FACTOR / 2n) / SCALE_FACTOR;
  return neg ? -rounded : rounded;
}

export function divMicro(a: bigint, b: bigint): bigint {
  if (b === 0n) {
    throw new Error("Division by zero in unit conversion.");
  }
  const neg = (a < 0n) !== (b < 0n);
  const absA = a < 0n ? -a : a;
  const absB = b < 0n ? -b : b;
  const scaled = absA * SCALE_FACTOR;
  const rounded = (scaled + absB / 2n) / absB;
  return neg ? -rounded : rounded;
}

export function hasFractionalPart(micro: bigint): boolean {
  return (micro < 0n ? -micro : micro) % SCALE_FACTOR !== 0n;
}

export function computeUnitPriceCents(params: {
  basePriceCents: number;
  conversionFactorMicro: bigint;
  overridePriceCents?: number | null;
  priceBookUnitPriceCents?: number | null;
}): {
  unitPriceCents: number;
  autoCalculatedPriceCents: number;
  priceSource: UnitPriceSource;
} {
  const baseCents = BigInt(Math.max(0, Math.round(params.basePriceCents)));
  const autoMicro = mulMicro(baseCents * SCALE_FACTOR, params.conversionFactorMicro);
  const autoCalculatedPriceCents = Number(
    (autoMicro + SCALE_FACTOR / 2n) / SCALE_FACTOR,
  );

  if (
    typeof params.priceBookUnitPriceCents === "number" &&
    Number.isFinite(params.priceBookUnitPriceCents) &&
    params.priceBookUnitPriceCents >= 0
  ) {
    return {
      unitPriceCents: Math.round(params.priceBookUnitPriceCents),
      autoCalculatedPriceCents,
      priceSource: "PRICE_BOOK_UNIT",
    };
  }

  if (
    typeof params.overridePriceCents === "number" &&
    Number.isFinite(params.overridePriceCents) &&
    params.overridePriceCents >= 0
  ) {
    return {
      unitPriceCents: Math.round(params.overridePriceCents),
      autoCalculatedPriceCents,
      priceSource: "ITEM_UNIT_OVERRIDE",
    };
  }

  return {
    unitPriceCents: autoCalculatedPriceCents,
    autoCalculatedPriceCents,
    priceSource: "AUTO_CALCULATED_FALLBACK",
  };
}

export function computeLineTotalCents(
  unitPriceCents: number,
  quantityMicro: bigint,
): number {
  const unitCents = BigInt(Math.max(0, Math.round(unitPriceCents)));
  const totalScaled = unitCents * quantityMicro;
  const neg = totalScaled < 0n;
  const abs = neg ? -totalScaled : totalScaled;
  const rounded = (abs + SCALE_FACTOR / 2n) / SCALE_FACTOR;
  return Number(neg ? -rounded : rounded);
}

export interface ConversionGraphEdge {
  fromUnitId: string;
  toUnitId: string;
  factorMicro: bigint;
  isExact: boolean;
}

export interface ConversionPathResult {
  factorMicro: bigint;
  isExact: boolean;
  pathUnitIds: string[];
}

export function findConversionFactor(
  fromUnitId: string,
  toUnitId: string,
  edges: ConversionGraphEdge[],
): ConversionPathResult | null {
  if (fromUnitId === toUnitId) {
    return {
      factorMicro: SCALE_FACTOR,
      isExact: true,
      pathUnitIds: [fromUnitId],
    };
  }

  const adj = new Map<
    string,
    Array<{ to: string; factorMicro: bigint; isExact: boolean }>
  >();

  const pushEdge = (
    from: string,
    to: string,
    factorMicro: bigint,
    isExact: boolean,
  ) => {
    if (factorMicro <= 0n) return;
    const list = adj.get(from) ?? [];
    list.push({ to, factorMicro, isExact });
    adj.set(from, list);
  };

  for (const edge of edges) {
    if (edge.factorMicro <= 0n) continue;
    pushEdge(edge.fromUnitId, edge.toUnitId, edge.factorMicro, edge.isExact);
    const inv = divMicro(SCALE_FACTOR, edge.factorMicro);
    if (inv > 0n) {
      pushEdge(edge.toUnitId, edge.fromUnitId, inv, edge.isExact);
    }
  }

  const visited = new Set<string>([fromUnitId]);
  const queue: Array<{
    unitId: string;
    factorMicro: bigint;
    isExact: boolean;
    path: string[];
  }> = [
    {
      unitId: fromUnitId,
      factorMicro: SCALE_FACTOR,
      isExact: true,
      path: [fromUnitId],
    },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbors = adj.get(current.unitId) ?? [];
    for (const next of neighbors) {
      if (visited.has(next.to)) continue;
      const combinedFactor = mulMicro(current.factorMicro, next.factorMicro);
      const combinedExact = current.isExact && next.isExact;
      const nextPath = [...current.path, next.to];
      if (next.to === toUnitId) {
        return {
          factorMicro: combinedFactor,
          isExact: combinedExact,
          pathUnitIds: nextPath,
        };
      }
      visited.add(next.to);
      queue.push({
        unitId: next.to,
        factorMicro: combinedFactor,
        isExact: combinedExact,
        path: nextPath,
      });
    }
  }

  return null;
}

export function formatUnitQuantity(
  micro: bigint,
  symbol: string,
  decimalPlaces = 3,
): string {
  return `${microToDecimalString(micro, decimalPlaces)} ${symbol}`.trim();
}
