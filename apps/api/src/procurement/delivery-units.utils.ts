import { BadRequestException } from "@nestjs/common";

export interface BulkQuantityInput {
  packQty?: number;
  looseBaseQty?: number;
  baseQty?: number;
}

export interface NormalizedBulkQuantity {
  unitsPerPack: number;
  packQty: number;
  looseBaseQty: number;
  totalBaseQty: number;
  packEquivalentCeil: number;
  formattedSummary: string;
}

export function normalizeBulkQuantity(
  input: BulkQuantityInput,
  options: {
    unitsPerPack: number;
    packLabel?: string | null;
    baseLabel?: string | null;
    allowZero?: boolean;
    fieldLabel?: string;
  },
): NormalizedBulkQuantity {
  const unitsPerPack = Math.max(1, Math.trunc(options.unitsPerPack || 1));
  const packLabel = (options.packLabel || "pack").trim();
  const baseLabel = (options.baseLabel || "unit").trim();
  const fieldLabel = options.fieldLabel ?? "quantity";

  const hasPackOrLoose =
    input.packQty !== undefined || input.looseBaseQty !== undefined;
  const hasBase = input.baseQty !== undefined;

  if (!hasPackOrLoose && !hasBase) {
    if (options.allowZero) {
      return {
        unitsPerPack,
        packQty: 0,
        looseBaseQty: 0,
        totalBaseQty: 0,
        packEquivalentCeil: 0,
        formattedSummary: `0 ${baseLabel}`,
      };
    }
    throw new BadRequestException(
      `Must provide packQty/looseBaseQty or baseQty for ${fieldLabel}.`,
    );
  }

  let totalBaseQty: number;
  let packQty: number;
  let looseBaseQty: number;

  if (hasPackOrLoose) {
    const rawPack = input.packQty ?? 0;
    const rawLoose = input.looseBaseQty ?? 0;
    if (!Number.isInteger(rawPack) || rawPack < 0) {
      throw new BadRequestException(
        `packQty for ${fieldLabel} must be a non-negative integer.`,
      );
    }
    if (!Number.isInteger(rawLoose) || rawLoose < 0) {
      throw new BadRequestException(
        `looseBaseQty for ${fieldLabel} must be a non-negative integer.`,
      );
    }

    totalBaseQty = rawPack * unitsPerPack + rawLoose;
    if (hasBase) {
      if (!Number.isInteger(input.baseQty) || (input.baseQty ?? 0) < 0) {
        throw new BadRequestException(
          `baseQty for ${fieldLabel} must be a non-negative integer.`,
        );
      }
      if (input.baseQty !== totalBaseQty) {
        throw new BadRequestException(
          `Ambiguous ${fieldLabel}: packQty (${rawPack}) x ${unitsPerPack} + looseBaseQty (${rawLoose}) = ${totalBaseQty}, which does not match baseQty (${input.baseQty}).`,
        );
      }
    }

    // Preserve explicit pack+loose breakdown if loose < unitsPerPack, otherwise normalize cleanly
    if (rawLoose < unitsPerPack) {
      packQty = rawPack;
      looseBaseQty = rawLoose;
    } else {
      packQty = Math.floor(totalBaseQty / unitsPerPack);
      looseBaseQty = totalBaseQty % unitsPerPack;
    }
  } else {
    const rawBase = input.baseQty ?? 0;
    if (!Number.isInteger(rawBase) || rawBase < 0) {
      throw new BadRequestException(
        `baseQty for ${fieldLabel} must be a non-negative integer.`,
      );
    }
    totalBaseQty = rawBase;
    packQty = unitsPerPack > 1 ? Math.floor(totalBaseQty / unitsPerPack) : totalBaseQty;
    looseBaseQty = unitsPerPack > 1 ? totalBaseQty % unitsPerPack : 0;
  }

  if (!options.allowZero && totalBaseQty <= 0) {
    throw new BadRequestException(
      `${fieldLabel} must be greater than 0 base units.`,
    );
  }

  const packEquivalentCeil =
    totalBaseQty === 0 ? 0 : Math.ceil(totalBaseQty / unitsPerPack);

  return {
    unitsPerPack,
    packQty,
    looseBaseQty,
    totalBaseQty,
    packEquivalentCeil,
    formattedSummary: formatBulkUnitSummary(
      totalBaseQty,
      unitsPerPack,
      packLabel,
      baseLabel,
      packQty,
      looseBaseQty,
    ),
  };
}

export function decomposeBaseToBulk(
  baseQty: number,
  unitsPerPack: number,
  packLabel?: string | null,
  baseLabel?: string | null,
): NormalizedBulkQuantity {
  const safeBase = Math.max(0, Math.trunc(baseQty));
  const safeUpp = Math.max(1, Math.trunc(unitsPerPack || 1));
  const packQty = safeUpp > 1 ? Math.floor(safeBase / safeUpp) : safeBase;
  const looseBaseQty = safeUpp > 1 ? safeBase % safeUpp : 0;
  const pLabel = (packLabel || "pack").trim();
  const bLabel = (baseLabel || "unit").trim();

  return {
    unitsPerPack: safeUpp,
    packQty,
    looseBaseQty,
    totalBaseQty: safeBase,
    packEquivalentCeil: safeBase === 0 ? 0 : Math.ceil(safeBase / safeUpp),
    formattedSummary: formatBulkUnitSummary(
      safeBase,
      safeUpp,
      pLabel,
      bLabel,
      packQty,
      looseBaseQty,
    ),
  };
}

export function formatBulkUnitSummary(
  totalBaseQty: number,
  unitsPerPack: number,
  packLabel: string,
  baseLabel: string,
  packQty: number,
  looseBaseQty: number,
): string {
  if (unitsPerPack <= 1) {
    return `${totalBaseQty} ${baseLabel}`;
  }
  const parts: string[] = [];
  if (packQty > 0) {
    parts.push(`${packQty} ${packLabel} (${unitsPerPack}/${packLabel})`);
  }
  if (looseBaseQty > 0 || parts.length === 0) {
    parts.push(`${looseBaseQty} ${baseLabel}`);
  }
  return `${parts.join(" + ")} = ${totalBaseQty} ${baseLabel}`;
}

export function computeBaseUnitValueCents(
  packOrOrderedUnitCostCents: number,
  unitsPerPack: number,
  baseQty: number,
): number {
  if (baseQty <= 0 || packOrOrderedUnitCostCents <= 0) {
    return 0;
  }
  const safeUpp = Math.max(1, Math.trunc(unitsPerPack || 1));
  return Math.round((packOrOrderedUnitCostCents * baseQty) / safeUpp);
}

export function computePoLineCapacity(line: {
  orderedQty: number;
  orderedBaseQty: number;
  unitsPerPack: number;
  acceptedBaseQty: number;
  creditedClaimBaseQty: number;
  quarantinedBaseQty: number;
}, pendingStagedBaseQty: number) {
  const safeUpp = Math.max(1, line.unitsPerPack || 1);
  const effectiveOrderedBaseQty =
    line.orderedBaseQty > 0 ? line.orderedBaseQty : line.orderedQty * safeUpp;
  const committedBaseQty =
    line.acceptedBaseQty +
    line.creditedClaimBaseQty +
    line.quarantinedBaseQty +
    Math.max(0, pendingStagedBaseQty);
  const openBaseQty = Math.max(0, effectiveOrderedBaseQty - committedBaseQty);

  return {
    effectiveOrderedBaseQty,
    committedBaseQty,
    openBaseQty,
  };
}

export interface DecimalBulkQuantityInput {
  packQty?: string | number;
  looseBaseQty?: string | number;
  baseQty?: string | number;
}

export interface NormalizedDecimalBulkQuantity {
  conversionFactorDecimal: string;
  packQtyDecimal: string;
  looseBaseQtyDecimal: string;
  totalBaseQtyDecimal: string;
  formattedSummary: string;
}

export function normalizeDecimalBulkQuantity(
  input: DecimalBulkQuantityInput,
  options: {
    conversionFactor: string | number;
    packLabel?: string | null;
    baseLabel?: string | null;
    allowZero?: boolean;
    allowDecimals?: boolean;
    fieldLabel?: string;
  },
): NormalizedDecimalBulkQuantity {
  const SCALE = 1_000_000n;
  const toMicro = (v: string | number | undefined): bigint => {
    const raw = String(v ?? "0").trim();
    const norm = /[eE]/.test(raw) ? Number(raw).toFixed(6) : raw;
    const match = norm.match(/^([+-])?(\d+)(?:\.(\d+))?$/);
    if (!match) {
      throw new BadRequestException(
        `Invalid decimal quantity "${raw}" for ${options.fieldLabel ?? "quantity"}.`,
      );
    }
    const sign = match[1] === "-" ? -1n : 1n;
    const intP = BigInt(match[2] ?? "0");
    const frac = (match[3] ?? "").padEnd(7, "0");
    const keep = BigInt(frac.slice(0, 6));
    const roundUp = Number(frac[6] ?? "0") >= 5 ? 1n : 0n;
    return sign * (intP * SCALE + keep + roundUp);
  };
  const fmt = (micro: bigint): string => {
    const neg = micro < 0n;
    const abs = neg ? -micro : micro;
    const i = abs / SCALE;
    const f = (abs % SCALE).toString().padStart(6, "0").replace(/0+$/, "");
    return `${neg ? "-" : ""}${f ? `${i}.${f}` : `${i}`}`;
  };
  const mul = (a: bigint, b: bigint): bigint =>
    (a * b + SCALE / 2n) / SCALE;

  const factorMicro = toMicro(options.conversionFactor);
  if (factorMicro <= 0n) {
    throw new BadRequestException("Conversion factor must be greater than zero.");
  }

  const packLabel = (options.packLabel || "pack").trim();
  const baseLabel = (options.baseLabel || "unit").trim();
  const fieldLabel = options.fieldLabel ?? "quantity";

  const hasPackOrLoose =
    input.packQty !== undefined || input.looseBaseQty !== undefined;
  const hasBase = input.baseQty !== undefined;

  if (!hasPackOrLoose && !hasBase) {
    if (options.allowZero) {
      return {
        conversionFactorDecimal: fmt(factorMicro),
        packQtyDecimal: "0",
        looseBaseQtyDecimal: "0",
        totalBaseQtyDecimal: "0",
        formattedSummary: `0 ${baseLabel}`,
      };
    }
    throw new BadRequestException(
      `Must provide packQty/looseBaseQty or baseQty for ${fieldLabel}.`,
    );
  }

  let totalBaseMicro = 0n;
  let packMicro = 0n;
  let looseMicro = 0n;

  if (hasPackOrLoose) {
    packMicro = toMicro(input.packQty ?? 0);
    looseMicro = toMicro(input.looseBaseQty ?? 0);
    if (packMicro < 0n || looseMicro < 0n) {
      throw new BadRequestException(
        `Quantities for ${fieldLabel} must be non-negative.`,
      );
    }
    if (!options.allowDecimals && packMicro % SCALE !== 0n) {
      throw new BadRequestException(
        `packQty for ${fieldLabel} (${packLabel}) requires a whole number.`,
      );
    }
    totalBaseMicro = mul(packMicro, factorMicro) + looseMicro;
  } else {
    totalBaseMicro = toMicro(input.baseQty ?? 0);
    if (totalBaseMicro < 0n) {
      throw new BadRequestException(
        `baseQty for ${fieldLabel} must be non-negative.`,
      );
    }
    if (factorMicro > SCALE) {
      packMicro = (totalBaseMicro / factorMicro) * SCALE;
      looseMicro = totalBaseMicro - mul(packMicro, factorMicro);
    } else {
      packMicro = totalBaseMicro;
      looseMicro = 0n;
    }
  }

  if (!options.allowZero && totalBaseMicro <= 0n) {
    throw new BadRequestException(
      `${fieldLabel} must be greater than 0 base units.`,
    );
  }

  const parts: string[] = [];
  if (factorMicro === SCALE) {
    parts.push(`${fmt(totalBaseMicro)} ${baseLabel}`);
  } else {
    if (packMicro > 0n) {
      parts.push(`${fmt(packMicro)} ${packLabel} (${fmt(factorMicro)}/${packLabel})`);
    }
    if (looseMicro > 0n || parts.length === 0) {
      parts.push(`${fmt(looseMicro)} ${baseLabel}`);
    }
  }

  return {
    conversionFactorDecimal: fmt(factorMicro),
    packQtyDecimal: fmt(packMicro),
    looseBaseQtyDecimal: fmt(looseMicro),
    totalBaseQtyDecimal: fmt(totalBaseMicro),
    formattedSummary:
      factorMicro === SCALE
        ? `${fmt(totalBaseMicro)} ${baseLabel}`
        : `${parts.join(" + ")} = ${fmt(totalBaseMicro)} ${baseLabel}`,
  };
}

