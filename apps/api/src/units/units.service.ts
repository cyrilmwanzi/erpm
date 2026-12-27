import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  Prisma,
  RepackOrderStatus,
  StockMovementType,
  UnitDimension,
} from "@scace/db";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import {
  computeUnitPriceCents,
  divMicro,
  findConversionFactor,
  hasFractionalPart,
  microToDecimalString,
  microToNumber,
  mulMicro,
  parseDecimalToMicro,
  roundMicro,
  SCALE_FACTOR,
  type UnitPriceSource,
} from "./units.math.js";
import {
  DEFAULT_SYSTEM_CONVERSIONS,
  DEFAULT_SYSTEM_UNITS,
} from "./units.seed.js";

function toDecimalStr(value: unknown, fallback = "1"): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "object" && value !== null && "toString" in value) {
    return String((value as { toString(): string }).toString());
  }
  return String(value);
}

function serializeUnit(u: {
  id: string;
  code: string;
  name: string;
  symbol: string;
  dimension: UnitDimension;
  allowDecimals: boolean;
  decimalPlaces: number;
  isBaseForDimension: boolean;
  isSystem: boolean;
  isActive: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: u.id,
    code: u.code,
    name: u.name,
    symbol: u.symbol,
    dimension: u.dimension,
    allowDecimals: u.allowDecimals,
    decimalPlaces: u.decimalPlaces,
    isBaseForDimension: u.isBaseForDimension,
    isSystem: u.isSystem,
    isActive: u.isActive,
    notes: u.notes,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  };
}

@Injectable()
export class UnitsService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  async ensureDefaultUnits(organizationId: string) {
    const existingCount = await this.prismaService.raw.unitOfMeasure.count({
      where: { organizationId },
    });
    if (existingCount > 0) {
      return;
    }

    await this.prismaService.raw.unitOfMeasure.createMany({
      data: DEFAULT_SYSTEM_UNITS.map((u) => ({
        organizationId,
        code: u.code,
        name: u.name,
        symbol: u.symbol,
        dimension: u.dimension,
        allowDecimals: u.allowDecimals,
        decimalPlaces: u.decimalPlaces,
        isBaseForDimension: u.isBaseForDimension,
        isSystem: true,
        isActive: true,
      })),
      skipDuplicates: true,
    });

    const units = await this.prismaService.raw.unitOfMeasure.findMany({
      where: { organizationId },
      select: { id: true, code: true },
    });
    const byCode = new Map(units.map((u) => [u.code, u.id]));

    const conversionRows = DEFAULT_SYSTEM_CONVERSIONS.flatMap((c) => {
      const fromUnitId = byCode.get(c.fromCode);
      const toUnitId = byCode.get(c.toCode);
      if (!fromUnitId || !toUnitId) return [];
      return [
        {
          organizationId,
          fromUnitId,
          toUnitId,
          factor: new Prisma.Decimal(c.factor),
          isExact: c.isExact,
          notes: c.notes ?? null,
          isActive: true,
        },
      ];
    });

    if (conversionRows.length > 0) {
      await this.prismaService.raw.unitConversion.createMany({
        data: conversionRows,
        skipDuplicates: true,
      });
    }
  }

  async listUnits(
    tenant: AuthenticatedOrganization,
    query: {
      dimension?: UnitDimension;
      search?: string;
      includeInactive?: boolean;
    },
  ) {
    await this.ensureDefaultUnits(tenant.organizationId);
    const units = await this.prismaService.raw.unitOfMeasure.findMany({
      where: {
        organizationId: tenant.organizationId,
        ...(query.dimension ? { dimension: query.dimension } : {}),
        ...(query.includeInactive ? {} : { isActive: true }),
        ...(query.search
          ? {
              OR: [
                { code: { contains: query.search, mode: "insensitive" } },
                { name: { contains: query.search, mode: "insensitive" } },
                { symbol: { contains: query.search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ dimension: "asc" }, { isBaseForDimension: "desc" }, { code: "asc" }],
    });
    return { units: units.map(serializeUnit) };
  }

  async createUnit(
    tenant: AuthenticatedOrganization,
    input: {
      code: string;
      name: string;
      symbol: string;
      dimension: UnitDimension;
      allowDecimals?: boolean;
      decimalPlaces?: number;
      isBaseForDimension?: boolean;
      notes?: string | null;
    },
  ) {
    await this.ensureDefaultUnits(tenant.organizationId);
    const code = input.code.trim().toUpperCase();
    const existing = await this.prismaService.raw.unitOfMeasure.findUnique({
      where: {
        organizationId_code: { organizationId: tenant.organizationId, code },
      },
    });
    if (existing) {
      throw new ConflictException(`Unit with code "${code}" already exists.`);
    }

    const allowDecimals = input.allowDecimals ?? false;
    const decimalPlaces = allowDecimals
      ? Math.max(0, Math.min(6, input.decimalPlaces ?? 3))
      : 0;

    const unit = await this.prismaService.raw.unitOfMeasure.create({
      data: {
        organizationId: tenant.organizationId,
        code,
        name: input.name.trim(),
        symbol: input.symbol.trim(),
        dimension: input.dimension,
        allowDecimals,
        decimalPlaces,
        isBaseForDimension: input.isBaseForDimension ?? false,
        isSystem: false,
        isActive: true,
        notes: input.notes?.trim() || null,
      },
    });
    return { unit: serializeUnit(unit) };
  }

  async updateUnit(
    tenant: AuthenticatedOrganization,
    unitId: string,
    input: {
      name?: string;
      symbol?: string;
      dimension?: UnitDimension;
      allowDecimals?: boolean;
      decimalPlaces?: number;
      isBaseForDimension?: boolean;
      isActive?: boolean;
      notes?: string | null;
    },
  ) {
    const existing = await this.prismaService.raw.unitOfMeasure.findFirst({
      where: { id: unitId, organizationId: tenant.organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Unit of measure not found.");
    }

    const allowDecimals = input.allowDecimals ?? existing.allowDecimals;
    const decimalPlaces = allowDecimals
      ? Math.max(0, Math.min(6, input.decimalPlaces ?? existing.decimalPlaces))
      : 0;

    const updated = await this.prismaService.raw.unitOfMeasure.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.symbol !== undefined ? { symbol: input.symbol.trim() } : {}),
        ...(input.dimension !== undefined ? { dimension: input.dimension } : {}),
        allowDecimals,
        decimalPlaces,
        ...(input.isBaseForDimension !== undefined
          ? { isBaseForDimension: input.isBaseForDimension }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.notes !== undefined
          ? { notes: input.notes ? input.notes.trim() : null }
          : {}),
      },
    });
    return { unit: serializeUnit(updated) };
  }

  async listConversions(
    tenant: AuthenticatedOrganization,
    query: { includeInactive?: boolean; dimension?: UnitDimension },
  ) {
    await this.ensureDefaultUnits(tenant.organizationId);
    const rows = await this.prismaService.raw.unitConversion.findMany({
      where: {
        organizationId: tenant.organizationId,
        ...(query.includeInactive ? {} : { isActive: true }),
        ...(query.dimension
          ? {
              fromUnit: { dimension: query.dimension },
            }
          : {}),
      },
      include: {
        fromUnit: true,
        toUnit: true,
      },
      orderBy: [{ fromUnit: { dimension: "asc" } }, { fromUnit: { code: "asc" } }],
    });

    return {
      conversions: rows.map((r) => ({
        id: r.id,
        fromUnitId: r.fromUnitId,
        toUnitId: r.toUnitId,
        fromUnit: serializeUnit(r.fromUnit),
        toUnit: serializeUnit(r.toUnit),
        factor: Number(toDecimalStr(r.factor)),
        factorDecimal: toDecimalStr(r.factor),
        isExact: r.isExact,
        notes: r.notes,
        isActive: r.isActive,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    };
  }

  async upsertConversion(
    tenant: AuthenticatedOrganization,
    input: {
      fromUnitId: string;
      toUnitId: string;
      factor: string | number;
      isExact?: boolean;
      notes?: string | null;
      isActive?: boolean;
    },
  ) {
    await this.ensureDefaultUnits(tenant.organizationId);
    if (input.fromUnitId === input.toUnitId) {
      throw new BadRequestException("Source and target units must be different.");
    }

    const factorMicro = parseDecimalToMicro(input.factor);
    if (factorMicro <= 0n) {
      throw new BadRequestException("Conversion factor must be greater than zero.");
    }

    const [fromUnit, toUnit] = await Promise.all([
      this.prismaService.raw.unitOfMeasure.findFirst({
        where: { id: input.fromUnitId, organizationId: tenant.organizationId },
      }),
      this.prismaService.raw.unitOfMeasure.findFirst({
        where: { id: input.toUnitId, organizationId: tenant.organizationId },
      }),
    ]);
    if (!fromUnit || !toUnit) {
      throw new NotFoundException("Source or target unit was not found.");
    }
    if (
      fromUnit.dimension !== toUnit.dimension &&
      fromUnit.dimension !== UnitDimension.PACK &&
      toUnit.dimension !== UnitDimension.PACK
    ) {
      throw new BadRequestException(
        `Cannot create an org-wide rule between ${fromUnit.dimension} (${fromUnit.code}) and ${toUnit.dimension} (${toUnit.code}). Define product-specific unit overrides on the item instead.`,
      );
    }

    const factorStr = microToDecimalString(factorMicro, 6);
    const saved = await this.prismaService.raw.unitConversion.upsert({
      where: {
        organizationId_fromUnitId_toUnitId: {
          organizationId: tenant.organizationId,
          fromUnitId: fromUnit.id,
          toUnitId: toUnit.id,
        },
      },
      create: {
        organizationId: tenant.organizationId,
        fromUnitId: fromUnit.id,
        toUnitId: toUnit.id,
        factor: new Prisma.Decimal(factorStr),
        isExact: input.isExact ?? true,
        notes: input.notes?.trim() || null,
        isActive: input.isActive ?? true,
      },
      update: {
        factor: new Prisma.Decimal(factorStr),
        isExact: input.isExact ?? true,
        notes: input.notes !== undefined ? input.notes?.trim() || null : undefined,
        isActive: input.isActive ?? true,
      },
      include: { fromUnit: true, toUnit: true },
    });

    return {
      conversion: {
        id: saved.id,
        fromUnitId: saved.fromUnitId,
        toUnitId: saved.toUnitId,
        fromUnit: serializeUnit(saved.fromUnit),
        toUnit: serializeUnit(saved.toUnit),
        factor: Number(toDecimalStr(saved.factor)),
        factorDecimal: toDecimalStr(saved.factor),
        isExact: saved.isExact,
        notes: saved.notes,
        isActive: saved.isActive,
        createdAt: saved.createdAt.toISOString(),
        updatedAt: saved.updatedAt.toISOString(),
      },
    };
  }

  async deleteConversion(tenant: AuthenticatedOrganization, conversionId: string) {
    const existing = await this.prismaService.raw.unitConversion.findFirst({
      where: { id: conversionId, organizationId: tenant.organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Conversion rule not found.");
    }
    await this.prismaService.raw.unitConversion.delete({
      where: { id: existing.id },
    });
    return { deleted: true, id: existing.id };
  }

  private async resolveUnitRef(
    organizationId: string,
    ref: { id?: string; code?: string },
  ) {
    if (ref.id) {
      return this.prismaService.raw.unitOfMeasure.findFirst({
        where: { id: ref.id, organizationId },
      });
    }
    if (ref.code) {
      return this.prismaService.raw.unitOfMeasure.findFirst({
        where: {
          organizationId,
          code: { equals: ref.code.trim(), mode: "insensitive" },
        },
      });
    }
    return null;
  }

  async convertQuantity(
    tenant: AuthenticatedOrganization,
    input: {
      quantity: string | number;
      fromUnitId?: string;
      fromUnitCode?: string;
      toUnitId?: string;
      toUnitCode?: string;
      itemId?: string;
    },
  ) {
    await this.ensureDefaultUnits(tenant.organizationId);
    const qtyMicro = parseDecimalToMicro(input.quantity);
    if (qtyMicro < 0n) {
      throw new BadRequestException("Quantity must be non-negative.");
    }

    const [fromUnit, toUnit] = await Promise.all([
      this.resolveUnitRef(tenant.organizationId, {
        id: input.fromUnitId,
        code: input.fromUnitCode,
      }),
      this.resolveUnitRef(tenant.organizationId, {
        id: input.toUnitId,
        code: input.toUnitCode,
      }),
    ]);

    if (!fromUnit || !toUnit) {
      throw new NotFoundException("Source or target unit was not found.");
    }

    const orgRules = await this.prismaService.raw.unitConversion.findMany({
      where: { organizationId: tenant.organizationId, isActive: true },
    });
    const edges = orgRules.map((r) => ({
      fromUnitId: r.fromUnitId,
      toUnitId: r.toUnitId,
      factorMicro: parseDecimalToMicro(toDecimalStr(r.factor)),
      isExact: r.isExact,
    }));

    // Product-specific bridge edges from ItemPack override org defaults when itemId is supplied
    if (input.itemId) {
      const item = await this.prismaService.raw.item.findFirst({
        where: { id: input.itemId, organizationId: tenant.organizationId },
        include: { packs: { where: { isActive: true } } },
      });
      if (item?.baseUnitId) {
        for (const pack of item.packs) {
          if (!pack.unitId) continue;
          const factorMicro = parseDecimalToMicro(
            toDecimalStr(pack.conversionFactorDecimal, String(pack.unitsPerPack || 1)),
          );
          if (factorMicro > 0n) {
            edges.unshift({
              fromUnitId: pack.unitId,
              toUnitId: item.baseUnitId,
              factorMicro,
              isExact: true,
            });
          }
        }
      }
    }

    const path = findConversionFactor(fromUnit.id, toUnit.id, edges);
    if (!path) {
      throw new BadRequestException(
        `No conversion path found from ${fromUnit.code} (${fromUnit.dimension}) to ${toUnit.code} (${toUnit.dimension}). Add a conversion rule or a product-specific unit override.`,
      );
    }

    const rawResultMicro = mulMicro(qtyMicro, path.factorMicro);
    const roundedResultMicro = roundMicro(rawResultMicro, toUnit.decimalPlaces);

    return {
      inputQuantity: microToNumber(qtyMicro),
      inputQuantityDecimal: microToDecimalString(qtyMicro, 6),
      fromUnit: serializeUnit(fromUnit),
      toUnit: serializeUnit(toUnit),
      factor: microToNumber(path.factorMicro),
      factorDecimal: microToDecimalString(path.factorMicro, 6),
      resultQuantity: microToNumber(roundedResultMicro),
      resultQuantityDecimal: microToDecimalString(
        roundedResultMicro,
        toUnit.decimalPlaces,
      ),
      exactResultDecimal: microToDecimalString(rawResultMicro, 6),
      isExact: path.isExact,
    };
  }

  async getItemUnits(tenant: AuthenticatedOrganization, itemId: string) {
    await this.ensureDefaultUnits(tenant.organizationId);
    const item = await this.prismaService.raw.item.findFirst({
      where: { id: itemId, organizationId: tenant.organizationId },
      include: {
        baseUnit: true,
        defaultPurchaseUnit: true,
        defaultSalesUnit: true,
        defaultProductionUnit: true,
        packs: {
          include: { unit: true },
          orderBy: [{ isActive: "desc" }, { conversionFactorDecimal: "asc" }, { code: "asc" }],
        },
      },
    });
    if (!item) {
      throw new NotFoundException("Catalog item not found.");
    }

    const effectiveBasePriceCents =
      item.salePriceOverrideCents ?? item.salePriceCents;
    const effectiveCostCents =
      item.costPriceOverrideCents ?? item.costPriceCents;

    return {
      itemId: item.id,
      sku: item.sku,
      name: item.name,
      unitOfMeasure: item.unitOfMeasure,
      baseSalePriceCents: effectiveBasePriceCents,
      baseCostPriceCents: effectiveCostCents,
      baseUnit: item.baseUnit ? serializeUnit(item.baseUnit) : null,
      defaultPurchaseUnit: item.defaultPurchaseUnit
        ? serializeUnit(item.defaultPurchaseUnit)
        : null,
      defaultSalesUnit: item.defaultSalesUnit
        ? serializeUnit(item.defaultSalesUnit)
        : null,
      defaultProductionUnit: item.defaultProductionUnit
        ? serializeUnit(item.defaultProductionUnit)
        : null,
      packs: item.packs.map((p) => {
        const factorStr = toDecimalStr(
          p.conversionFactorDecimal,
          String(p.unitsPerPack || 1),
        );
        const factorMicro = parseDecimalToMicro(factorStr);
        const salePricing = computeUnitPriceCents({
          basePriceCents: effectiveBasePriceCents,
          conversionFactorMicro: factorMicro,
          overridePriceCents: p.salePriceCents,
        });
        const costPricing = computeUnitPriceCents({
          basePriceCents: effectiveCostCents,
          conversionFactorMicro: factorMicro,
          overridePriceCents: p.costPriceCents,
        });
        return {
          id: p.id,
          code: p.code,
          name: p.name,
          unitOfMeasure: p.unitOfMeasure,
          unitId: p.unitId,
          unit: p.unit ? serializeUnit(p.unit) : null,
          unitsPerPack: p.unitsPerPack,
          conversionFactor: microToNumber(factorMicro),
          conversionFactorDecimal: factorStr,
          allowDecimals: p.allowDecimals,
          minOrderQtyDecimal: p.minOrderQtyDecimal
            ? toDecimalStr(p.minOrderQtyDecimal)
            : null,
          stepQtyDecimal: p.stepQtyDecimal ? toDecimalStr(p.stepQtyDecimal) : null,
          barcode: p.barcode,
          packSku: p.packSku,
          salePriceCents: p.salePriceCents,
          effectiveSalePriceCents: salePricing.unitPriceCents,
          autoCalculatedSalePriceCents: salePricing.autoCalculatedPriceCents,
          salePriceSource: salePricing.priceSource,
          costPriceCents: p.costPriceCents,
          effectiveCostPriceCents: costPricing.unitPriceCents,
          autoCalculatedCostPriceCents: costPricing.autoCalculatedPriceCents,
          isSellable: p.isSellable,
          isPurchasable: p.isPurchasable,
          isProducible: p.isProducible,
          isConsumable: p.isConsumable,
          isDefaultSalesPack: p.isDefaultSalesPack,
          isDefaultPurchasePack: p.isDefaultPurchasePack,
          isActive: p.isActive,
        };
      }),
    };
  }

  async updateItemUnitSettings(
    tenant: AuthenticatedOrganization,
    itemId: string,
    input: {
      baseUnitId?: string | null;
      defaultPurchaseUnitId?: string | null;
      defaultSalesUnitId?: string | null;
      defaultProductionUnitId?: string | null;
    },
  ) {
    const item = await this.prismaService.raw.item.findFirst({
      where: { id: itemId, organizationId: tenant.organizationId },
    });
    if (!item) {
      throw new NotFoundException("Catalog item not found.");
    }

    let nextUnitLabel = item.unitOfMeasure;
    if (input.baseUnitId) {
      const baseUnit = await this.prismaService.raw.unitOfMeasure.findFirst({
        where: { id: input.baseUnitId, organizationId: tenant.organizationId },
      });
      if (!baseUnit) {
        throw new NotFoundException("Selected base unit not found.");
      }
      nextUnitLabel = baseUnit.symbol;
    }

    await this.prismaService.raw.item.update({
      where: { id: item.id },
      data: {
        ...(input.baseUnitId !== undefined
          ? { baseUnitId: input.baseUnitId, unitOfMeasure: nextUnitLabel }
          : {}),
        ...(input.defaultPurchaseUnitId !== undefined
          ? { defaultPurchaseUnitId: input.defaultPurchaseUnitId }
          : {}),
        ...(input.defaultSalesUnitId !== undefined
          ? { defaultSalesUnitId: input.defaultSalesUnitId }
          : {}),
        ...(input.defaultProductionUnitId !== undefined
          ? { defaultProductionUnitId: input.defaultProductionUnitId }
          : {}),
      },
    });

    return this.getItemUnits(tenant, itemId);
  }

  async upsertItemUnitPack(
    tenant: AuthenticatedOrganization,
    itemId: string,
    input: {
      id?: string;
      code: string;
      name: string;
      unitId?: string | null;
      unitOfMeasure?: string;
      conversionFactor: string | number;
      allowDecimals?: boolean;
      minOrderQty?: string | number | null;
      stepQty?: string | number | null;
      barcode?: string | null;
      packSku?: string | null;
      salePriceCents?: number | null;
      costPriceCents?: number | null;
      isSellable?: boolean;
      isPurchasable?: boolean;
      isProducible?: boolean;
      isConsumable?: boolean;
      isDefaultSalesPack?: boolean;
      isDefaultPurchasePack?: boolean;
      isActive?: boolean;
    },
  ) {
    const item = await this.prismaService.raw.item.findFirst({
      where: { id: itemId, organizationId: tenant.organizationId },
    });
    if (!item) {
      throw new NotFoundException("Catalog item not found.");
    }

    const factorMicro = parseDecimalToMicro(input.conversionFactor);
    if (factorMicro <= 0n) {
      throw new BadRequestException("Conversion factor must be greater than zero.");
    }

    let unitSymbol = input.unitOfMeasure?.trim() || "pack";
    let allowDecimals = input.allowDecimals ?? false;
    if (input.unitId) {
      const unit = await this.prismaService.raw.unitOfMeasure.findFirst({
        where: { id: input.unitId, organizationId: tenant.organizationId },
      });
      if (!unit) {
        throw new NotFoundException("Linked unit of measure not found.");
      }
      if (!input.unitOfMeasure) unitSymbol = unit.symbol;
      if (input.allowDecimals === undefined) allowDecimals = unit.allowDecimals;
    }

    const code = input.code.trim().toUpperCase();
    const factorStr = microToDecimalString(factorMicro, 6);
    const intUnitsPerPack = Math.max(1, Math.round(microToNumber(factorMicro)));

    await this.prismaService.raw.$transaction(async (tx) => {
      if (input.isDefaultSalesPack) {
        await tx.itemPack.updateMany({
          where: { organizationId: tenant.organizationId, itemId },
          data: { isDefaultSalesPack: false },
        });
      }
      if (input.isDefaultPurchasePack) {
        await tx.itemPack.updateMany({
          where: { organizationId: tenant.organizationId, itemId },
          data: { isDefaultPurchasePack: false },
        });
      }

      const dataPayload = {
        code,
        name: input.name.trim(),
        unitId: input.unitId ?? null,
        unitOfMeasure: unitSymbol,
        unitsPerPack: intUnitsPerPack,
        conversionFactorDecimal: new Prisma.Decimal(factorStr),
        allowDecimals,
        minOrderQtyDecimal:
          input.minOrderQty !== undefined && input.minOrderQty !== null
            ? new Prisma.Decimal(
                microToDecimalString(parseDecimalToMicro(input.minOrderQty), 6),
              )
            : null,
        stepQtyDecimal:
          input.stepQty !== undefined && input.stepQty !== null
            ? new Prisma.Decimal(
                microToDecimalString(parseDecimalToMicro(input.stepQty), 6),
              )
            : null,
        barcode: input.barcode !== undefined ? input.barcode?.trim() || null : undefined,
        packSku: input.packSku !== undefined ? input.packSku?.trim() || null : undefined,
        salePriceCents:
          input.salePriceCents !== undefined ? input.salePriceCents : undefined,
        costPriceCents:
          input.costPriceCents !== undefined ? input.costPriceCents : undefined,
        isSellable: input.isSellable ?? true,
        isPurchasable: input.isPurchasable ?? true,
        isProducible: input.isProducible ?? false,
        isConsumable: input.isConsumable ?? true,
        isDefaultSalesPack: input.isDefaultSalesPack ?? false,
        isDefaultPurchasePack: input.isDefaultPurchasePack ?? false,
        isActive: input.isActive ?? true,
      };

      if (input.id) {
        const existing = await tx.itemPack.findFirst({
          where: { id: input.id, organizationId: tenant.organizationId, itemId },
        });
        if (!existing) {
          throw new NotFoundException("Item unit/pack override not found.");
        }
        await tx.itemPack.update({
          where: { id: existing.id },
          data: dataPayload,
        });
      } else {
        await tx.itemPack.upsert({
          where: {
            organizationId_itemId_code: {
              organizationId: tenant.organizationId,
              itemId,
              code,
            },
          },
          create: {
            organizationId: tenant.organizationId,
            itemId,
            ...dataPayload,
          },
          update: dataPayload,
        });
      }
    });

    return this.getItemUnits(tenant, itemId);
  }

  async deleteItemUnitPack(
    tenant: AuthenticatedOrganization,
    itemId: string,
    packId: string,
  ) {
    const existing = await this.prismaService.raw.itemPack.findFirst({
      where: { id: packId, organizationId: tenant.organizationId, itemId },
    });
    if (!existing) {
      throw new NotFoundException("Item unit/pack not found.");
    }
    await this.prismaService.raw.itemPack.update({
      where: { id: existing.id },
      data: { isActive: false },
    });
    return this.getItemUnits(tenant, itemId);
  }

  async resolveUnitPrice(
    tenant: AuthenticatedOrganization,
    input: {
      itemId: string;
      packId?: string | null;
      unitId?: string | null;
      quantity?: string | number;
      priceBookId?: string | null;
    },
  ): Promise<{
    itemId: string;
    packId: string | null;
    unitId: string | null;
    unitLabel: string;
    conversionFactor: number;
    conversionFactorDecimal: string;
    quantityDecimal: string;
    baseEquivalentQtyDecimal: string;
    unitPriceCents: number;
    autoCalculatedPriceCents: number;
    priceSource: UnitPriceSource;
    allowDecimals: boolean;
  }> {
    const item = await this.prismaService.raw.item.findFirst({
      where: { id: input.itemId, organizationId: tenant.organizationId },
      include: {
        baseUnit: true,
        packs: { where: { isActive: true }, include: { unit: true } },
      },
    });
    if (!item) {
      throw new NotFoundException("Catalog item not found.");
    }

    const basePriceCents = item.salePriceOverrideCents ?? item.salePriceCents;
    let pack = input.packId
      ? item.packs.find((p) => p.id === input.packId) ?? null
      : null;
    if (!pack && input.unitId) {
      pack = item.packs.find((p) => p.unitId === input.unitId) ?? null;
    }

    let factorMicro = SCALE_FACTOR;
    let allowDecimals = item.baseUnit?.allowDecimals ?? false;
    let unitLabel = item.baseUnit?.symbol ?? item.unitOfMeasure;
    let unitId = input.unitId ?? item.baseUnitId ?? null;

    if (pack) {
      factorMicro = parseDecimalToMicro(
        toDecimalStr(pack.conversionFactorDecimal, String(pack.unitsPerPack || 1)),
      );
      allowDecimals = pack.allowDecimals;
      unitLabel = pack.unit?.symbol ?? pack.unitOfMeasure;
      unitId = pack.unitId ?? unitId;
    } else if (input.unitId && item.baseUnitId && input.unitId !== item.baseUnitId) {
      const converted = await this.convertQuantity(tenant, {
        quantity: 1,
        fromUnitId: input.unitId,
        toUnitId: item.baseUnitId,
        itemId: item.id,
      });
      factorMicro = parseDecimalToMicro(converted.factorDecimal);
      allowDecimals = converted.fromUnit.allowDecimals;
      unitLabel = converted.fromUnit.symbol;
    }

    const qtyMicro = parseDecimalToMicro(input.quantity ?? 1);
    if (!allowDecimals && hasFractionalPart(qtyMicro)) {
      throw new BadRequestException(
        `Unit "${unitLabel}" requires a whole-number quantity.`,
      );
    }

    let priceBookUnitPriceCents: number | null = null;
    if (input.priceBookId && pack) {
      const rule = await this.prismaService.raw.priceRule.findFirst({
        where: {
          organizationId: tenant.organizationId,
          priceBookId: input.priceBookId,
          itemId: item.id,
          packId: pack.id,
          isActive: true,
        },
        orderBy: [{ priority: "asc" }],
      });
      if (rule) {
        priceBookUnitPriceCents = rule.baseUnitPriceCents;
      }
    }

    const pricing = computeUnitPriceCents({
      basePriceCents,
      conversionFactorMicro: factorMicro,
      overridePriceCents: pack?.salePriceCents ?? null,
      priceBookUnitPriceCents,
    });

    const baseQtyMicro = mulMicro(qtyMicro, factorMicro);

    return {
      itemId: item.id,
      packId: pack?.id ?? null,
      unitId,
      unitLabel,
      conversionFactor: microToNumber(factorMicro),
      conversionFactorDecimal: microToDecimalString(factorMicro, 6),
      quantityDecimal: microToDecimalString(qtyMicro, 6),
      baseEquivalentQtyDecimal: microToDecimalString(baseQtyMicro, 6),
      unitPriceCents: pricing.unitPriceCents,
      autoCalculatedPriceCents: pricing.autoCalculatedPriceCents,
      priceSource: pricing.priceSource,
      allowDecimals,
    };
  }

  async lookupByBarcode(tenant: AuthenticatedOrganization, barcode: string) {
    const clean = barcode.trim();
    if (!clean) {
      throw new BadRequestException("Barcode cannot be empty.");
    }

    const pack = await this.prismaService.raw.itemPack.findFirst({
      where: {
        organizationId: tenant.organizationId,
        barcode: clean,
        isActive: true,
      },
      include: {
        unit: true,
        item: { include: { baseUnit: true } },
      },
    });
    if (pack) {
      const factorMicro = parseDecimalToMicro(
        toDecimalStr(pack.conversionFactorDecimal, String(pack.unitsPerPack || 1)),
      );
      const basePriceCents =
        pack.item.salePriceOverrideCents ?? pack.item.salePriceCents;
      const pricing = computeUnitPriceCents({
        basePriceCents,
        conversionFactorMicro: factorMicro,
        overridePriceCents: pack.salePriceCents,
      });
      return {
        matchType: "PACK" as const,
        itemId: pack.itemId,
        sku: pack.packSku ?? pack.item.sku,
        name: `${pack.item.name} (${pack.name})`,
        packId: pack.id,
        unitId: pack.unitId,
        unitLabel: pack.unit?.symbol ?? pack.unitOfMeasure,
        conversionFactor: microToNumber(factorMicro),
        conversionFactorDecimal: microToDecimalString(factorMicro, 6),
        allowDecimals: pack.allowDecimals,
        unitPriceCents: pricing.unitPriceCents,
        autoCalculatedPriceCents: pricing.autoCalculatedPriceCents,
        priceSource: pricing.priceSource,
      };
    }

    const item = await this.prismaService.raw.item.findFirst({
      where: {
        organizationId: tenant.organizationId,
        barcode: clean,
      },
      include: { baseUnit: true },
    });
    if (!item) {
      throw new NotFoundException(`No item or pack found with barcode "${clean}".`);
    }
    const basePriceCents = item.salePriceOverrideCents ?? item.salePriceCents;
    return {
      matchType: "ITEM" as const,
      itemId: item.id,
      sku: item.sku,
      name: item.name,
      packId: null,
      unitId: item.baseUnitId,
      unitLabel: item.baseUnit?.symbol ?? item.unitOfMeasure,
      conversionFactor: 1,
      conversionFactorDecimal: "1",
      allowDecimals: item.baseUnit?.allowDecimals ?? false,
      unitPriceCents: basePriceCents,
      autoCalculatedPriceCents: basePriceCents,
      priceSource: "AUTO_CALCULATED_FALLBACK" as const,
    };
  }

  async listRepackOrders(
    tenant: AuthenticatedOrganization,
    query: { locationId?: string; status?: RepackOrderStatus },
  ) {
    const orders = await this.prismaService.raw.repackOrder.findMany({
      where: {
        organizationId: tenant.organizationId,
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        location: { select: { id: true, name: true, code: true } },
        sourceItem: { select: { id: true, sku: true, name: true, unitOfMeasure: true } },
        sourcePack: { select: { id: true, code: true, name: true, unitOfMeasure: true } },
        sourceUnit: { select: { id: true, code: true, symbol: true } },
        sourceLot: { select: { id: true, lotNumber: true, expiresAt: true } },
        lines: {
          include: {
            targetItem: { select: { id: true, sku: true, name: true, unitOfMeasure: true } },
            targetPack: { select: { id: true, code: true, name: true, unitOfMeasure: true } },
            targetUnit: { select: { id: true, code: true, symbol: true } },
            targetLot: { select: { id: true, lotNumber: true, expiresAt: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return {
      repackOrders: orders.map((o) => ({
        ...o,
        sourceQtyDecimal: toDecimalStr(o.sourceQtyDecimal),
        sourceBaseQtyDecimal: toDecimalStr(o.sourceBaseQtyDecimal),
        lossBaseQtyDecimal: toDecimalStr(o.lossBaseQtyDecimal),
        lines: o.lines.map((l) => ({
          ...l,
          expectedQtyDecimal: toDecimalStr(l.expectedQtyDecimal),
          actualQtyDecimal: toDecimalStr(l.actualQtyDecimal),
          conversionFactorDecimal: toDecimalStr(l.conversionFactorDecimal),
          baseEquivalentDecimal: toDecimalStr(l.baseEquivalentDecimal),
        })),
      })),
    };
  }

  async createAndPostRepackOrder(
    tenant: AuthenticatedOrganization,
    input: {
      locationId: string;
      sourceItemId: string;
      sourcePackId?: string | null;
      sourceUnitId?: string | null;
      sourceLotId?: string | null;
      sourceQty: string | number;
      lossBaseQty?: string | number;
      lossReasonCode?: string | null;
      notes?: string | null;
      lines: Array<{
        targetItemId: string;
        targetPackId?: string | null;
        targetUnitId?: string | null;
        targetLotNumber?: string | null;
        expectedQty?: string | number;
        actualQty: string | number;
        conversionFactor?: string | number;
      }>;
    },
  ) {
    if (!input.lines.length) {
      throw new BadRequestException("At least one repack output line is required.");
    }

    const sourceQtyMicro = parseDecimalToMicro(input.sourceQty);
    if (sourceQtyMicro <= 0n) {
      throw new BadRequestException("Source quantity must be greater than zero.");
    }

    const location = await this.prismaService.raw.location.findFirst({
      where: { id: input.locationId, organizationId: tenant.organizationId },
    });
    if (!location) {
      throw new NotFoundException("Location not found.");
    }

    const sourceItem = await this.prismaService.raw.item.findFirst({
      where: { id: input.sourceItemId, organizationId: tenant.organizationId },
      include: { baseUnit: true, packs: true },
    });
    if (!sourceItem) {
      throw new NotFoundException("Source item not found.");
    }

    let sourceFactorMicro = SCALE_FACTOR;
    let sourceUnitCode = sourceItem.baseUnit?.symbol ?? sourceItem.unitOfMeasure;
    if (input.sourcePackId) {
      const pack = sourceItem.packs.find((p) => p.id === input.sourcePackId);
      if (!pack) throw new NotFoundException("Source pack not found.");
      sourceFactorMicro = parseDecimalToMicro(
        toDecimalStr(pack.conversionFactorDecimal, String(pack.unitsPerPack || 1)),
      );
      sourceUnitCode = pack.unitOfMeasure;
    } else if (input.sourceUnitId && sourceItem.baseUnitId && input.sourceUnitId !== sourceItem.baseUnitId) {
      const conv = await this.convertQuantity(tenant, {
        quantity: 1,
        fromUnitId: input.sourceUnitId,
        toUnitId: sourceItem.baseUnitId,
        itemId: sourceItem.id,
      });
      sourceFactorMicro = parseDecimalToMicro(conv.factorDecimal);
      sourceUnitCode = conv.fromUnit.symbol;
    }

    const sourceBaseQtyMicro = mulMicro(sourceQtyMicro, sourceFactorMicro);
    const lossBaseQtyMicro = parseDecimalToMicro(input.lossBaseQty ?? 0);
    if (lossBaseQtyMicro < 0n) {
      throw new BadRequestException("Loss quantity cannot be negative.");
    }

    const repackNumber = `RPK-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

    const created = await this.prismaService.raw.$transaction(async (tx) => {
      // Load/validate source lot cost and stock balance
      let sourceLot = input.sourceLotId
        ? await tx.stockLot.findFirst({
            where: {
              id: input.sourceLotId,
              organizationId: tenant.organizationId,
              itemId: sourceItem.id,
              locationId: location.id,
            },
          })
        : null;

      if (input.sourceLotId && !sourceLot) {
        throw new NotFoundException("Selected source lot was not found at this location.");
      }

      const sourceBalance = await tx.stockBalance.findFirst({
        where: {
          organizationId: tenant.organizationId,
          itemId: sourceItem.id,
          locationId: location.id,
        },
      });
      const currentBalanceMicro = sourceBalance
        ? parseDecimalToMicro(
            toDecimalStr(sourceBalance.onHandQtyDecimal, String(sourceBalance.onHandQty)),
          )
        : 0n;

      if (!sourceItem.allowNegativeStock && currentBalanceMicro < sourceBaseQtyMicro) {
        throw new BadRequestException(
          `Insufficient stock for ${sourceItem.sku}: have ${microToDecimalString(currentBalanceMicro, 3)}, need ${microToDecimalString(sourceBaseQtyMicro, 3)} ${sourceItem.unitOfMeasure}.`,
        );
      }

      const sourceBaseUnitCostCents =
        sourceLot?.unitCostCents ||
        sourceItem.costPriceOverrideCents ||
        sourceItem.costPriceCents ||
        0;
      const sourceTotalCostCents = Number(
        (mulMicro(BigInt(sourceBaseUnitCostCents) * SCALE_FACTOR, sourceBaseQtyMicro) +
          SCALE_FACTOR / 2n) /
          SCALE_FACTOR,
      );

      // Deduct source balance
      const nextSourceBalanceMicro = currentBalanceMicro - sourceBaseQtyMicro;
      if (sourceBalance) {
        await tx.stockBalance.update({
          where: { id: sourceBalance.id },
          data: {
            onHandQtyDecimal: new Prisma.Decimal(
              microToDecimalString(nextSourceBalanceMicro, 6),
            ),
            onHandQty: Math.round(microToNumber(nextSourceBalanceMicro)),
          },
        });
      } else {
        await tx.stockBalance.create({
          data: {
            organizationId: tenant.organizationId,
            itemId: sourceItem.id,
            locationId: location.id,
            onHandQtyDecimal: new Prisma.Decimal(
              microToDecimalString(nextSourceBalanceMicro, 6),
            ),
            onHandQty: Math.round(microToNumber(nextSourceBalanceMicro)),
          },
        });
      }

      if (sourceLot) {
        const lotBalanceMicro = parseDecimalToMicro(
          toDecimalStr(sourceLot.onHandQtyDecimal, String(sourceLot.onHandQty)),
        );
        const nextLotMicro = lotBalanceMicro - sourceBaseQtyMicro;
        if (!sourceItem.allowNegativeStock && nextLotMicro < 0n) {
          throw new BadRequestException(
            `Insufficient stock in lot ${sourceLot.lotNumber}.`,
          );
        }
        sourceLot = await tx.stockLot.update({
          where: { id: sourceLot.id },
          data: {
            onHandQtyDecimal: new Prisma.Decimal(microToDecimalString(nextLotMicro, 6)),
            onHandQty: Math.round(microToNumber(nextLotMicro)),
            consumedQty: {
              increment: new Prisma.Decimal(
                microToDecimalString(sourceBaseQtyMicro, 4),
              ),
            },
          },
        });
      }

      // Compute target line base equivalents and allocate cost across net output
      const preparedLines = [];
      let totalOutputBaseMicro = 0n;
      for (const line of input.lines) {
        const targetItem = await tx.item.findFirst({
          where: { id: line.targetItemId, organizationId: tenant.organizationId },
          include: { packs: true, baseUnit: true },
        });
        if (!targetItem) {
          throw new NotFoundException(`Target item "${line.targetItemId}" not found.`);
        }
        const actualQtyMicro = parseDecimalToMicro(line.actualQty);
        if (actualQtyMicro <= 0n) {
          throw new BadRequestException("Target actual quantity must be greater than zero.");
        }
        const expectedQtyMicro = parseDecimalToMicro(line.expectedQty ?? line.actualQty);

        let targetFactorMicro = SCALE_FACTOR;
        if (line.conversionFactor !== undefined) {
          targetFactorMicro = parseDecimalToMicro(line.conversionFactor);
        } else if (line.targetPackId) {
          const tp = targetItem.packs.find((p) => p.id === line.targetPackId);
          if (tp) {
            targetFactorMicro = parseDecimalToMicro(
              toDecimalStr(tp.conversionFactorDecimal, String(tp.unitsPerPack || 1)),
            );
          }
        }
        if (targetFactorMicro <= 0n) {
          throw new BadRequestException("Target conversion factor must be greater than zero.");
        }

        const baseEquivMicro = mulMicro(actualQtyMicro, targetFactorMicro);
        totalOutputBaseMicro += baseEquivMicro;
        preparedLines.push({
          raw: line,
          targetItem,
          actualQtyMicro,
          expectedQtyMicro,
          targetFactorMicro,
          baseEquivMicro,
        });
      }

      const lossCostCents =
        sourceBaseQtyMicro > 0n && lossBaseQtyMicro > 0n
          ? Number(
              (BigInt(sourceTotalCostCents) * lossBaseQtyMicro + sourceBaseQtyMicro / 2n) /
                sourceBaseQtyMicro,
            )
          : 0;
      const allocatableCostCents = Math.max(0, sourceTotalCostCents - lossCostCents);

      const order = await tx.repackOrder.create({
        data: {
          organizationId: tenant.organizationId,
          repackNumber,
          locationId: location.id,
          status: RepackOrderStatus.POSTED,
          sourceItemId: sourceItem.id,
          sourcePackId: input.sourcePackId ?? null,
          sourceUnitId: input.sourceUnitId ?? sourceItem.baseUnitId ?? null,
          sourceLotId: sourceLot?.id ?? null,
          sourceQtyDecimal: new Prisma.Decimal(microToDecimalString(sourceQtyMicro, 6)),
          sourceBaseQtyDecimal: new Prisma.Decimal(
            microToDecimalString(sourceBaseQtyMicro, 6),
          ),
          sourceUnitCostCents: sourceBaseUnitCostCents,
          sourceTotalCostCents,
          lossBaseQtyDecimal: new Prisma.Decimal(
            microToDecimalString(lossBaseQtyMicro, 6),
          ),
          lossReasonCode: input.lossReasonCode?.trim() || null,
          lossCostCents,
          notes: input.notes?.trim() || null,
          postedAt: new Date(),
          postedByUserId: tenant.userId,
          createdByUserId: tenant.userId,
        },
      });

      await tx.stockMovement.create({
        data: {
          organizationId: tenant.organizationId,
          itemId: sourceItem.id,
          locationId: location.id,
          type: StockMovementType.REPACK_OUT,
          quantityDelta: -Math.round(microToNumber(sourceBaseQtyMicro)),
          balanceAfter: Math.round(microToNumber(nextSourceBalanceMicro)),
          quantityDeltaDecimal: new Prisma.Decimal(
            `-${microToDecimalString(sourceBaseQtyMicro, 6)}`,
          ),
          balanceAfterDecimal: new Prisma.Decimal(
            microToDecimalString(nextSourceBalanceMicro, 6),
          ),
          enteredQtyDecimal: new Prisma.Decimal(microToDecimalString(sourceQtyMicro, 6)),
          unitId: input.sourceUnitId ?? sourceItem.baseUnitId ?? null,
          unitCode: sourceUnitCode,
          stockLotId: sourceLot?.id ?? null,
          referenceType: "REPACK_ORDER",
          referenceId: order.id,
          reason: `Repack ${repackNumber} source deduction`,
          actorUserId: tenant.userId,
        },
      });

      if (lossBaseQtyMicro > 0n) {
        await tx.stockMovement.create({
          data: {
            organizationId: tenant.organizationId,
            itemId: sourceItem.id,
            locationId: location.id,
            type: StockMovementType.CONVERSION_LOSS,
            quantityDelta: 0,
            balanceAfter: Math.round(microToNumber(nextSourceBalanceMicro)),
            quantityDeltaDecimal: new Prisma.Decimal(
              `-${microToDecimalString(lossBaseQtyMicro, 6)}`,
            ),
            balanceAfterDecimal: new Prisma.Decimal(
              microToDecimalString(nextSourceBalanceMicro, 6),
            ),
            unitId: sourceItem.baseUnitId ?? null,
            unitCode: sourceItem.unitOfMeasure,
            stockLotId: sourceLot?.id ?? null,
            referenceType: "REPACK_ORDER",
            referenceId: order.id,
            reason: input.lossReasonCode?.trim() || "Repack shrinkage/loss",
            actorUserId: tenant.userId,
          },
        });
      }

      for (const item of preparedLines) {
        const allocatedCostCents =
          totalOutputBaseMicro > 0n
            ? Number(
                (BigInt(allocatableCostCents) * item.baseEquivMicro +
                  totalOutputBaseMicro / 2n) /
                  totalOutputBaseMicro,
              )
            : 0;
        const unitCostCents =
          item.baseEquivMicro > 0n
            ? Number(
                (divMicro(
                  BigInt(allocatedCostCents) * SCALE_FACTOR,
                  item.baseEquivMicro,
                ) +
                  SCALE_FACTOR / 2n) /
                  SCALE_FACTOR,
              )
            : 0;

        const lotNumber =
          item.raw.targetLotNumber?.trim() ||
          `${repackNumber}-${item.targetItem.sku}`.slice(0, 64);

        const targetLot = await tx.stockLot.create({
          data: {
            organizationId: tenant.organizationId,
            itemId: item.targetItem.id,
            locationId: location.id,
            parentLotId: sourceLot?.id ?? null,
            lotNumber,
            batchCode: repackNumber,
            manufacturedAt: sourceLot?.manufacturedAt ?? new Date(),
            expiresAt: sourceLot?.expiresAt ?? null,
            onHandQty: Math.round(microToNumber(item.baseEquivMicro)),
            onHandQtyDecimal: new Prisma.Decimal(
              microToDecimalString(item.baseEquivMicro, 6),
            ),
            initialQty: new Prisma.Decimal(
              microToDecimalString(item.baseEquivMicro, 4),
            ),
            unitCostCents,
          },
        });

        const existingTargetBalance = await tx.stockBalance.findFirst({
          where: {
            organizationId: tenant.organizationId,
            itemId: item.targetItem.id,
            locationId: location.id,
          },
        });
        const prevTargetMicro = existingTargetBalance
          ? parseDecimalToMicro(
              toDecimalStr(
                existingTargetBalance.onHandQtyDecimal,
                String(existingTargetBalance.onHandQty),
              ),
            )
          : 0n;
        const nextTargetMicro = prevTargetMicro + item.baseEquivMicro;

        if (existingTargetBalance) {
          await tx.stockBalance.update({
            where: { id: existingTargetBalance.id },
            data: {
              onHandQtyDecimal: new Prisma.Decimal(
                microToDecimalString(nextTargetMicro, 6),
              ),
              onHandQty: Math.round(microToNumber(nextTargetMicro)),
            },
          });
        } else {
          await tx.stockBalance.create({
            data: {
              organizationId: tenant.organizationId,
              itemId: item.targetItem.id,
              locationId: location.id,
              onHandQtyDecimal: new Prisma.Decimal(
                microToDecimalString(nextTargetMicro, 6),
              ),
              onHandQty: Math.round(microToNumber(nextTargetMicro)),
            },
          });
        }

        await tx.stockMovement.create({
          data: {
            organizationId: tenant.organizationId,
            itemId: item.targetItem.id,
            locationId: location.id,
            type: StockMovementType.REPACK_IN,
            quantityDelta: Math.round(microToNumber(item.baseEquivMicro)),
            balanceAfter: Math.round(microToNumber(nextTargetMicro)),
            quantityDeltaDecimal: new Prisma.Decimal(
              microToDecimalString(item.baseEquivMicro, 6),
            ),
            balanceAfterDecimal: new Prisma.Decimal(
              microToDecimalString(nextTargetMicro, 6),
            ),
            enteredQtyDecimal: new Prisma.Decimal(
              microToDecimalString(item.actualQtyMicro, 6),
            ),
            unitId: item.raw.targetUnitId ?? item.targetItem.baseUnitId ?? null,
            unitCode: item.targetItem.unitOfMeasure,
            stockLotId: targetLot.id,
            referenceType: "REPACK_ORDER",
            referenceId: order.id,
            reason: `Repack ${repackNumber} output`,
            actorUserId: tenant.userId,
          },
        });

        await tx.repackOrderLine.create({
          data: {
            organizationId: tenant.organizationId,
            repackOrderId: order.id,
            targetItemId: item.targetItem.id,
            targetPackId: item.raw.targetPackId ?? null,
            targetUnitId: item.raw.targetUnitId ?? item.targetItem.baseUnitId ?? null,
            targetLotId: targetLot.id,
            targetLotNumber: lotNumber,
            expectedQtyDecimal: new Prisma.Decimal(
              microToDecimalString(item.expectedQtyMicro, 6),
            ),
            actualQtyDecimal: new Prisma.Decimal(
              microToDecimalString(item.actualQtyMicro, 6),
            ),
            conversionFactorDecimal: new Prisma.Decimal(
              microToDecimalString(item.targetFactorMicro, 6),
            ),
            baseEquivalentDecimal: new Prisma.Decimal(
              microToDecimalString(item.baseEquivMicro, 6),
            ),
            allocatedCostCents,
            unitCostCents,
          },
        });
      }

      return tx.repackOrder.findUniqueOrThrow({
        where: { id: order.id },
        include: {
          location: { select: { id: true, name: true, code: true } },
          sourceItem: { select: { id: true, sku: true, name: true, unitOfMeasure: true } },
          sourceLot: { select: { id: true, lotNumber: true, expiresAt: true } },
          lines: {
            include: {
              targetItem: { select: { id: true, sku: true, name: true, unitOfMeasure: true } },
              targetLot: { select: { id: true, lotNumber: true, expiresAt: true } },
            },
          },
        },
      });
    });

    return {
      repackOrder: {
        ...created,
        sourceQtyDecimal: toDecimalStr(created.sourceQtyDecimal),
        sourceBaseQtyDecimal: toDecimalStr(created.sourceBaseQtyDecimal),
        lossBaseQtyDecimal: toDecimalStr(created.lossBaseQtyDecimal),
        lines: created.lines.map((l) => ({
          ...l,
          expectedQtyDecimal: toDecimalStr(l.expectedQtyDecimal),
          actualQtyDecimal: toDecimalStr(l.actualQtyDecimal),
          conversionFactorDecimal: toDecimalStr(l.conversionFactorDecimal),
          baseEquivalentDecimal: toDecimalStr(l.baseEquivalentDecimal),
        })),
      },
    };
  }
}
