import { BadRequestException } from "@nestjs/common";

export interface OptionValueDeltaSource {
  optionId: string;
  optionValueId: string;
  optionCode?: string;
  optionName?: string;
  valueCode?: string;
  valueLabel?: string;
  swatchHex?: string | null;
  orgPriceDeltaCents?: number | null;
  orgPriceDeltaBps?: number | null;
  orgCostDeltaCents?: number | null;
  orgCostDeltaBps?: number | null;
  orgWeightDeltaGrams?: number | null;
  templatePriceDeltaCents?: number | null;
  templatePriceDeltaBps?: number | null;
  templateCostDeltaCents?: number | null;
  templateCostDeltaBps?: number | null;
  templateWeightDeltaGrams?: number | null;
}

export interface ResolvedAttributeDelta {
  optionId: string;
  optionValueId: string;
  optionCode?: string;
  optionName?: string;
  valueCode?: string;
  valueLabel?: string;
  swatchHex?: string | null;
  priceDeltaCents: number;
  priceDeltaBps: number;
  costDeltaCents: number;
  costDeltaBps: number;
  weightDeltaGrams: number;
  source: "TEMPLATE_OVERRIDE" | "OPTION_DEFAULT" | "NONE";
}

export type VariantPriceSource =
  | "OVERRIDE"
  | "DELTA_CALC"
  | "INHERITED"
  | "CUSTOM";

export interface VariantDeltaTotals {
  saleFlatDeltaCents: number;
  saleBpsDelta: number;
  costFlatDeltaCents: number;
  costBpsDelta: number;
  weightDeltaGrams: number;
  hasAnyPriceDelta: boolean;
  hasAnyCostDelta: boolean;
  hasAnyWeightDelta: boolean;
  attributeDeltas: ResolvedAttributeDelta[];
}

export interface VariantPricingBreakdown {
  inheritParentPricing: boolean;
  templateBaseSaleCents: number;
  templateBaseCostCents: number;
  templateBaseWeightGrams: number | null;
  saleFlatDeltaCents: number;
  saleBpsDelta: number;
  costFlatDeltaCents: number;
  costBpsDelta: number;
  weightDeltaGrams: number;
  calculatedSalePriceCents: number;
  calculatedCostPriceCents: number;
  calculatedWeightGrams: number | null;
  salePriceCents: number;
  costPriceCents: number;
  salePriceSource: VariantPriceSource;
  costPriceSource: VariantPriceSource;
  salePriceInherited: boolean;
  costPriceInherited: boolean;
  isOutOfSyncWithDeltas: boolean;
  attributeDeltas: ResolvedAttributeDelta[];
}

export function normalizeBarcode(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateSafeImageUrl(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > 1024) {
    throw new BadRequestException("Image URL must be 1024 characters or fewer.");
  }
  // Allow clean root-relative paths
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestException(
      "Image URL must be a valid http://, https://, or root-relative path.",
    );
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new BadRequestException(
      "Image URL must use http:// or https:// protocol.",
    );
  }
  return parsed.toString();
}

export function resolveEffectiveVariantDeltas(
  sources: OptionValueDeltaSource[],
): VariantDeltaTotals {
  let saleFlatDeltaCents = 0;
  let saleBpsDelta = 0;
  let costFlatDeltaCents = 0;
  let costBpsDelta = 0;
  let weightDeltaGrams = 0;

  const attributeDeltas: ResolvedAttributeDelta[] = sources.map((src) => {
    const hasTplOverride =
      src.templatePriceDeltaCents !== null &&
      src.templatePriceDeltaCents !== undefined ||
      src.templatePriceDeltaBps !== null &&
      src.templatePriceDeltaBps !== undefined ||
      src.templateCostDeltaCents !== null &&
      src.templateCostDeltaCents !== undefined ||
      src.templateCostDeltaBps !== null &&
      src.templateCostDeltaBps !== undefined ||
      src.templateWeightDeltaGrams !== null &&
      src.templateWeightDeltaGrams !== undefined;

    const priceDeltaCents =
      src.templatePriceDeltaCents ?? src.orgPriceDeltaCents ?? 0;
    const priceDeltaBps =
      src.templatePriceDeltaBps ?? src.orgPriceDeltaBps ?? 0;
    const costDeltaCents =
      src.templateCostDeltaCents ?? src.orgCostDeltaCents ?? 0;
    const costDeltaBps =
      src.templateCostDeltaBps ?? src.orgCostDeltaBps ?? 0;
    const wDelta =
      src.templateWeightDeltaGrams ?? src.orgWeightDeltaGrams ?? 0;

    saleFlatDeltaCents += priceDeltaCents;
    saleBpsDelta += priceDeltaBps;
    costFlatDeltaCents += costDeltaCents;
    costBpsDelta += costDeltaBps;
    weightDeltaGrams += wDelta;

    const hasAnyValue =
      priceDeltaCents !== 0 ||
      priceDeltaBps !== 0 ||
      costDeltaCents !== 0 ||
      costDeltaBps !== 0 ||
      wDelta !== 0;

    return {
      optionId: src.optionId,
      optionValueId: src.optionValueId,
      optionCode: src.optionCode,
      optionName: src.optionName,
      valueCode: src.valueCode,
      valueLabel: src.valueLabel,
      swatchHex: src.swatchHex ?? null,
      priceDeltaCents,
      priceDeltaBps,
      costDeltaCents,
      costDeltaBps,
      weightDeltaGrams: wDelta,
      source: hasTplOverride
        ? "TEMPLATE_OVERRIDE"
        : hasAnyValue
          ? "OPTION_DEFAULT"
          : "NONE",
    };
  });

  return {
    saleFlatDeltaCents,
    saleBpsDelta,
    costFlatDeltaCents,
    costBpsDelta,
    weightDeltaGrams,
    hasAnyPriceDelta: saleFlatDeltaCents !== 0 || saleBpsDelta !== 0,
    hasAnyCostDelta: costFlatDeltaCents !== 0 || costBpsDelta !== 0,
    hasAnyWeightDelta: weightDeltaGrams !== 0,
    attributeDeltas,
  };
}

export function computeDeltaAdjustedPriceCents(
  basePriceCents: number,
  flatDeltaCents: number,
  bpsDelta: number,
): number {
  const pctAdjustment = Math.round((basePriceCents * bpsDelta) / 10_000);
  return Math.max(0, basePriceCents + flatDeltaCents + pctAdjustment);
}

export function computeDeltaAdjustedWeightGrams(
  baseWeightGrams: number | null | undefined,
  weightDeltaGrams: number,
): number | null {
  if (baseWeightGrams === null || baseWeightGrams === undefined) {
    return weightDeltaGrams !== 0 ? Math.max(0, weightDeltaGrams) : null;
  }
  return Math.max(0, baseWeightGrams + weightDeltaGrams);
}

export function buildTemplateDeltaLookup(
  templateOptions: Array<{
    optionId: string;
    allowedValues: Array<{
      optionValueId: string;
      priceDeltaCents: number | null;
      priceDeltaBps: number | null;
      costDeltaCents: number | null;
      costDeltaBps: number | null;
      weightDeltaGrams: number | null;
    }>;
  }>,
): Map<
  string,
  {
    priceDeltaCents: number | null;
    priceDeltaBps: number | null;
    costDeltaCents: number | null;
    costDeltaBps: number | null;
    weightDeltaGrams: number | null;
  }
> {
  const map = new Map<
    string,
    {
      priceDeltaCents: number | null;
      priceDeltaBps: number | null;
      costDeltaCents: number | null;
      costDeltaBps: number | null;
      weightDeltaGrams: number | null;
    }
  >();
  for (const tplOpt of templateOptions) {
    for (const av of tplOpt.allowedValues) {
      map.set(`${tplOpt.optionId}:${av.optionValueId}`, {
        priceDeltaCents: av.priceDeltaCents,
        priceDeltaBps: av.priceDeltaBps,
        costDeltaCents: av.costDeltaCents,
        costDeltaBps: av.costDeltaBps,
        weightDeltaGrams: av.weightDeltaGrams,
      });
    }
  }
  return map;
}

export function computeVariantPricingBreakdown(params: {
  templateBaseSaleCents: number;
  templateBaseCostCents: number;
  templateBaseWeightGrams?: number | null;
  variantSalePriceCents: number;
  variantCostPriceCents: number;
  inheritParentPricing: boolean;
  salePriceOverrideCents: number | null;
  costPriceOverrideCents: number | null;
  deltaTotals: VariantDeltaTotals;
}): VariantPricingBreakdown {
  const {
    templateBaseSaleCents,
    templateBaseCostCents,
    templateBaseWeightGrams = null,
    variantSalePriceCents,
    variantCostPriceCents,
    inheritParentPricing,
    salePriceOverrideCents,
    costPriceOverrideCents,
    deltaTotals,
  } = params;

  const calculatedSalePriceCents = computeDeltaAdjustedPriceCents(
    templateBaseSaleCents,
    deltaTotals.saleFlatDeltaCents,
    deltaTotals.saleBpsDelta,
  );
  const calculatedCostPriceCents = computeDeltaAdjustedPriceCents(
    templateBaseCostCents,
    deltaTotals.costFlatDeltaCents,
    deltaTotals.costBpsDelta,
  );
  const calculatedWeightGrams = computeDeltaAdjustedWeightGrams(
    templateBaseWeightGrams,
    deltaTotals.weightDeltaGrams,
  );

  let salePriceCents: number;
  let salePriceSource: VariantPriceSource;
  if (salePriceOverrideCents !== null) {
    salePriceCents = salePriceOverrideCents;
    salePriceSource = "OVERRIDE";
  } else if (inheritParentPricing) {
    salePriceCents = calculatedSalePriceCents;
    salePriceSource = deltaTotals.hasAnyPriceDelta ? "DELTA_CALC" : "INHERITED";
  } else {
    salePriceCents = variantSalePriceCents;
    salePriceSource = "CUSTOM";
  }

  let costPriceCents: number;
  let costPriceSource: VariantPriceSource;
  if (costPriceOverrideCents !== null) {
    costPriceCents = costPriceOverrideCents;
    costPriceSource = "OVERRIDE";
  } else if (inheritParentPricing) {
    costPriceCents = calculatedCostPriceCents;
    costPriceSource = deltaTotals.hasAnyCostDelta ? "DELTA_CALC" : "INHERITED";
  } else {
    costPriceCents = variantCostPriceCents;
    costPriceSource = "CUSTOM";
  }

  const isOutOfSyncWithDeltas =
    inheritParentPricing &&
    ((salePriceOverrideCents === null &&
      variantSalePriceCents !== calculatedSalePriceCents) ||
      (costPriceOverrideCents === null &&
        variantCostPriceCents !== calculatedCostPriceCents));

  return {
    inheritParentPricing,
    templateBaseSaleCents,
    templateBaseCostCents,
    templateBaseWeightGrams,
    saleFlatDeltaCents: deltaTotals.saleFlatDeltaCents,
    saleBpsDelta: deltaTotals.saleBpsDelta,
    costFlatDeltaCents: deltaTotals.costFlatDeltaCents,
    costBpsDelta: deltaTotals.costBpsDelta,
    weightDeltaGrams: deltaTotals.weightDeltaGrams,
    calculatedSalePriceCents,
    calculatedCostPriceCents,
    calculatedWeightGrams,
    salePriceCents,
    costPriceCents,
    salePriceSource,
    costPriceSource,
    salePriceInherited: inheritParentPricing && salePriceOverrideCents === null,
    costPriceInherited: inheritParentPricing && costPriceOverrideCents === null,
    isOutOfSyncWithDeltas,
    attributeDeltas: deltaTotals.attributeDeltas,
  };
}
