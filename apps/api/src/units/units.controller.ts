import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { RepackOrderStatus, UnitDimension } from "@scace/db";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { UnitsService } from "./units.service.js";

const unitDimensionEnum = z.enum([
  UnitDimension.COUNT,
  UnitDimension.WEIGHT,
  UnitDimension.VOLUME,
  UnitDimension.LENGTH,
  UnitDimension.AREA,
  UnitDimension.TIME,
  UnitDimension.PACK,
]);

const numericOrString = z.union([
  z.number().finite(),
  z.string().trim().min(1).max(32),
]);

const createUnitSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .regex(/^[A-Za-z0-9_]+$/, "Unit code may only contain letters, numbers, and underscores."),
  name: z.string().trim().min(1).max(80),
  symbol: z.string().trim().min(1).max(16),
  dimension: unitDimensionEnum,
  allowDecimals: z.boolean().optional(),
  decimalPlaces: z.number().int().min(0).max(6).optional(),
  isBaseForDimension: z.boolean().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const updateUnitSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  symbol: z.string().trim().min(1).max(16).optional(),
  dimension: unitDimensionEnum.optional(),
  allowDecimals: z.boolean().optional(),
  decimalPlaces: z.number().int().min(0).max(6).optional(),
  isBaseForDimension: z.boolean().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const upsertConversionSchema = z.object({
  fromUnitId: z.string().trim().min(1),
  toUnitId: z.string().trim().min(1),
  factor: numericOrString,
  isExact: z.boolean().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
});

const convertQuerySchema = z.object({
  quantity: numericOrString,
  fromUnitId: z.string().trim().min(1).optional(),
  fromUnitCode: z.string().trim().min(1).optional(),
  toUnitId: z.string().trim().min(1).optional(),
  toUnitCode: z.string().trim().min(1).optional(),
  itemId: z.string().trim().min(1).optional(),
});

const updateItemUnitsSchema = z.object({
  baseUnitId: z.string().trim().min(1).nullable().optional(),
  defaultPurchaseUnitId: z.string().trim().min(1).nullable().optional(),
  defaultSalesUnitId: z.string().trim().min(1).nullable().optional(),
  defaultProductionUnitId: z.string().trim().min(1).nullable().optional(),
});

const upsertItemUnitPackSchema = z.object({
  id: z.string().trim().min(1).optional(),
  code: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/, "Pack code may only contain letters, numbers, dots, underscores, and hyphens."),
  name: z.string().trim().min(1).max(120),
  unitId: z.string().trim().min(1).nullable().optional(),
  unitOfMeasure: z.string().trim().min(1).max(32).optional(),
  conversionFactor: numericOrString,
  allowDecimals: z.boolean().optional(),
  minOrderQty: numericOrString.nullable().optional(),
  stepQty: numericOrString.nullable().optional(),
  barcode: z.string().trim().max(80).nullable().optional(),
  packSku: z.string().trim().max(80).nullable().optional(),
  salePriceCents: z.number().int().min(0).max(2_000_000_000).nullable().optional(),
  costPriceCents: z.number().int().min(0).max(2_000_000_000).nullable().optional(),
  isSellable: z.boolean().optional(),
  isPurchasable: z.boolean().optional(),
  isProducible: z.boolean().optional(),
  isConsumable: z.boolean().optional(),
  isDefaultSalesPack: z.boolean().optional(),
  isDefaultPurchasePack: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const resolvePriceSchema = z.object({
  itemId: z.string().trim().min(1),
  packId: z.string().trim().min(1).nullable().optional(),
  unitId: z.string().trim().min(1).nullable().optional(),
  quantity: numericOrString.optional(),
  priceBookId: z.string().trim().min(1).nullable().optional(),
});

const createRepackOrderSchema = z.object({
  locationId: z.string().trim().min(1),
  sourceItemId: z.string().trim().min(1),
  sourcePackId: z.string().trim().min(1).nullable().optional(),
  sourceUnitId: z.string().trim().min(1).nullable().optional(),
  sourceLotId: z.string().trim().min(1).nullable().optional(),
  sourceQty: numericOrString,
  lossBaseQty: numericOrString.optional(),
  lossReasonCode: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  lines: z
    .array(
      z.object({
        targetItemId: z.string().trim().min(1),
        targetPackId: z.string().trim().min(1).nullable().optional(),
        targetUnitId: z.string().trim().min(1).nullable().optional(),
        targetLotNumber: z.string().trim().max(64).nullable().optional(),
        expectedQty: numericOrString.optional(),
        actualQty: numericOrString,
        conversionFactor: numericOrString.optional(),
      }),
    )
    .min(1)
    .max(50),
});

@Controller("api/v1/units")
@RequireActiveOrganization()
export class UnitsController {
  constructor(
    @Inject(UnitsService) private readonly unitsService: UnitsService,
  ) {}

  @Get()
  @RequiredOrgPermissions({ item: ["read"] })
  async listUnits(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query("dimension") dimension?: string,
    @Query("search") search?: string,
    @Query("includeInactive") includeInactive?: string,
  ) {
    const dimParsed = dimension
      ? unitDimensionEnum.safeParse(dimension.toUpperCase())
      : null;
    if (dimParsed && !dimParsed.success) {
      throw new BadRequestException("Invalid unit dimension filter.");
    }
    return this.unitsService.listUnits(tenant, {
      dimension: dimParsed?.success ? dimParsed.data : undefined,
      search: search?.trim() || undefined,
      includeInactive: includeInactive === "true",
    });
  }

  @Post()
  @RequiredOrgPermissions({ item: ["create"] })
  async createUnit(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = createUnitSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid unit definition payload.",
        issues: parsed.error.issues,
      });
    }
    return this.unitsService.createUnit(tenant, parsed.data);
  }

  @Patch(":unitId")
  @RequiredOrgPermissions({ item: ["update"] })
  async updateUnit(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("unitId") unitId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateUnitSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid unit update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.unitsService.updateUnit(tenant, unitId, parsed.data);
  }

  @Get("conversions")
  @RequiredOrgPermissions({ item: ["read"] })
  async listConversions(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query("dimension") dimension?: string,
    @Query("includeInactive") includeInactive?: string,
  ) {
    const dimParsed = dimension
      ? unitDimensionEnum.safeParse(dimension.toUpperCase())
      : null;
    if (dimParsed && !dimParsed.success) {
      throw new BadRequestException("Invalid dimension filter.");
    }
    return this.unitsService.listConversions(tenant, {
      dimension: dimParsed?.success ? dimParsed.data : undefined,
      includeInactive: includeInactive === "true",
    });
  }

  @Post("conversions")
  @RequiredOrgPermissions({ item: ["create"] })
  async upsertConversion(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = upsertConversionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid conversion rule payload.",
        issues: parsed.error.issues,
      });
    }
    return this.unitsService.upsertConversion(tenant, parsed.data);
  }

  @Delete("conversions/:conversionId")
  @RequiredOrgPermissions({ item: ["update"] })
  async deleteConversion(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("conversionId") conversionId: string,
  ) {
    return this.unitsService.deleteConversion(tenant, conversionId);
  }

  @Post("convert")
  @RequiredOrgPermissions({ item: ["read"] })
  async convertQuantity(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = convertQuerySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid unit conversion payload.",
        issues: parsed.error.issues,
      });
    }
    return this.unitsService.convertQuantity(tenant, parsed.data);
  }

  @Post("resolve-price")
  @RequiredOrgPermissions({ item: ["read"] })
  async resolveUnitPrice(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = resolvePriceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid unit price resolution payload.",
        issues: parsed.error.issues,
      });
    }
    return this.unitsService.resolveUnitPrice(tenant, parsed.data);
  }

  @Get("barcode/:barcode")
  @RequiredOrgPermissions({ item: ["read"] })
  async lookupBarcode(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("barcode") barcode: string,
  ) {
    return this.unitsService.lookupByBarcode(tenant, barcode);
  }

  @Get("items/:itemId")
  @RequiredOrgPermissions({ item: ["read"] })
  async getItemUnits(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("itemId") itemId: string,
  ) {
    return this.unitsService.getItemUnits(tenant, itemId);
  }

  @Put("items/:itemId/settings")
  @RequiredOrgPermissions({ item: ["update"] })
  async updateItemUnitSettings(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("itemId") itemId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateItemUnitsSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid item unit settings payload.",
        issues: parsed.error.issues,
      });
    }
    return this.unitsService.updateItemUnitSettings(tenant, itemId, parsed.data);
  }

  @Post("items/:itemId/packs")
  @RequiredOrgPermissions({ item: ["update"] })
  async upsertItemUnitPack(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("itemId") itemId: string,
    @Body() body: unknown,
  ) {
    const parsed = upsertItemUnitPackSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid item unit/pack payload.",
        issues: parsed.error.issues,
      });
    }
    return this.unitsService.upsertItemUnitPack(tenant, itemId, parsed.data);
  }

  @Delete("items/:itemId/packs/:packId")
  @RequiredOrgPermissions({ item: ["update"] })
  async deleteItemUnitPack(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("itemId") itemId: string,
    @Param("packId") packId: string,
  ) {
    return this.unitsService.deleteItemUnitPack(tenant, itemId, packId);
  }
}

@Controller("api/v1/repack-orders")
@RequireActiveOrganization()
export class RepackOrdersController {
  constructor(
    @Inject(UnitsService) private readonly unitsService: UnitsService,
  ) {}

  @Get()
  @RequiredOrgPermissions({ item: ["read"] })
  async listRepackOrders(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query("locationId") locationId?: string,
    @Query("status") status?: string,
  ) {
    const statusParsed = status
      ? z
          .enum([
            RepackOrderStatus.DRAFT,
            RepackOrderStatus.POSTED,
            RepackOrderStatus.CANCELLED,
          ])
          .safeParse(status.toUpperCase())
      : null;
    if (statusParsed && !statusParsed.success) {
      throw new BadRequestException("Invalid repack order status filter.");
    }
    return this.unitsService.listRepackOrders(tenant, {
      locationId: locationId?.trim() || undefined,
      status: statusParsed?.success ? statusParsed.data : undefined,
    });
  }

  @Post()
  @RequiredOrgPermissions({ item: ["update"] })
  async createRepackOrder(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = createRepackOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid repack order payload.",
        issues: parsed.error.issues,
      });
    }
    return this.unitsService.createAndPostRepackOrder(tenant, parsed.data);
  }
}
