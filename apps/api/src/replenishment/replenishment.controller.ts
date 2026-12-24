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
import {
  ItemType,
  LowStockAlertSeverity,
  LowStockAlertStatus,
  ReplenishmentDraftScope,
  ReplenishmentDraftStatus,
} from "@scace/db";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { ReplenishmentService } from "./replenishment.service.js";

const itemTypeEnum = z.enum([
  ItemType.SELLABLE,
  ItemType.MERCH,
  ItemType.RAW_MATERIAL,
  ItemType.SERVICE,
  ItemType.CONSUMABLE,
]);

const lowStockStatusEnum = z.enum([
  LowStockAlertStatus.OPEN,
  LowStockAlertStatus.ACKNOWLEDGED,
  LowStockAlertStatus.RESOLVED,
  LowStockAlertStatus.DISMISSED,
]);

const lowStockSeverityEnum = z.enum([
  LowStockAlertSeverity.WARNING,
  LowStockAlertSeverity.CRITICAL,
]);

const draftScopeEnum = z.enum([
  ReplenishmentDraftScope.LOCATION,
  ReplenishmentDraftScope.ORGANIZATION,
]);

const draftStatusEnum = z.enum([
  ReplenishmentDraftStatus.DRAFT,
  ReplenishmentDraftStatus.CONVERTED,
  ReplenishmentDraftStatus.ARCHIVED,
]);

const updatePolicySchema = z.object({
  defaultReorderPoint: z.number().int().min(0).max(1_000_000).optional(),
  defaultTargetStockQty: z.number().int().min(0).max(10_000_000).nullable().optional(),
  scanIntervalMinutes: z.number().int().min(5).max(10080).optional(),
  isScannerActive: z.boolean().optional(),
});

const overrideThresholdSchema = z.object({
  itemId: z.string().trim().min(1),
  locationId: z.string().trim().min(1),
  reorderPointOverride: z.number().int().min(0).max(1_000_000).nullable().optional(),
  targetStockQtyOverride: z.number().int().min(0).max(10_000_000).nullable().optional(),
  lowStockAlertsEnabled: z.boolean().optional(),
});

const listThresholdsQuerySchema = z.object({
  locationId: z.string().trim().min(1).optional(),
  itemId: z.string().trim().min(1).optional(),
  lowStockOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

const listAlertsQuerySchema = z.object({
  status: lowStockStatusEnum.optional(),
  severity: lowStockSeverityEnum.optional(),
  locationId: z.string().trim().min(1).optional(),
  itemId: z.string().trim().min(1).optional(),
  itemType: itemTypeEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().trim().min(1).optional(),
});

const alertNotesSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

const createDraftSchema = z.object({
  title: z.string().trim().max(160).optional(),
  scope: draftScopeEnum.default(ReplenishmentDraftScope.ORGANIZATION),
  locationId: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  populateFromLowStock: z.boolean().optional(),
  lines: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        locationId: z.string().trim().min(1),
        orderQty: z.number().int().min(1).max(1_000_000),
        supplierId: z.string().trim().min(1).nullable().optional(),
        sourceAlertId: z.string().trim().min(1).nullable().optional(),
        notes: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .max(200)
    .optional(),
});

const updateDraftSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  status: draftStatusEnum.optional(),
});

const addDraftLineSchema = z.object({
  itemId: z.string().trim().min(1),
  locationId: z.string().trim().min(1),
  orderQty: z.number().int().min(1).max(1_000_000).optional(),
  supplierId: z.string().trim().min(1).nullable().optional(),
  sourceAlertId: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const updateDraftLineSchema = z.object({
  orderQty: z.number().int().min(1).max(1_000_000).optional(),
  supplierId: z.string().trim().min(1).nullable().optional(),
  unitCostCents: z.number().int().min(0).max(1_000_000_000).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const generatePosSchema = z.object({
  defaultLocationId: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  expectedAt: z.string().datetime().nullable().optional(),
});

@Controller("api/v1/inventory")
@RequireActiveOrganization()
export class ReplenishmentController {
  constructor(
    @Inject(ReplenishmentService)
    private readonly replenishmentService: ReplenishmentService,
  ) {}

  @Get("low-stock/policy")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async getPolicy(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.replenishmentService.getPolicy(tenant);
  }

  @Put("low-stock/policy")
  @RequiredOrgPermissions({ inventory: ["adjust"] })
  async updatePolicy(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = updatePolicySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid low-stock policy payload.",
        issues: parsed.error.issues,
      });
    }
    return this.replenishmentService.updatePolicy(tenant, parsed.data);
  }

  @Patch("low-stock/overrides")
  @RequiredOrgPermissions({ inventory: ["adjust"] })
  async upsertOverride(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = overrideThresholdSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid location threshold override payload.",
        issues: parsed.error.issues,
      });
    }
    return this.replenishmentService.upsertLocationThresholdOverride(
      tenant,
      parsed.data,
    );
  }

  @Get("low-stock/thresholds")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async listThresholds(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listThresholdsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid threshold query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.replenishmentService.listEffectiveThresholds(tenant, parsed.data);
  }

  @Get("low-stock/summary")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async getSummary(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query("locationId") locationId?: string,
  ) {
    return this.replenishmentService.getSummary(tenant, {
      locationId: locationId?.trim() || undefined,
    });
  }

  @Post("low-stock/scan")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async runScan(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.replenishmentService.runManualScan(tenant);
  }

  @Get("low-stock/alerts")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async listAlerts(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listAlertsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid low-stock alerts query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.replenishmentService.listAlerts(tenant, parsed.data);
  }

  @Post("low-stock/alerts/:alertId/acknowledge")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async acknowledgeAlert(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("alertId") alertId: string,
    @Body() body: unknown,
  ) {
    const parsed = alertNotesSchema.safeParse(body ?? {});
    return this.replenishmentService.updateAlertStatus(
      tenant,
      alertId,
      LowStockAlertStatus.ACKNOWLEDGED,
      parsed.success ? parsed.data.notes : undefined,
    );
  }

  @Post("low-stock/alerts/:alertId/resolve")
  @RequiredOrgPermissions({ inventory: ["adjust"] })
  async resolveAlert(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("alertId") alertId: string,
    @Body() body: unknown,
  ) {
    const parsed = alertNotesSchema.safeParse(body ?? {});
    return this.replenishmentService.updateAlertStatus(
      tenant,
      alertId,
      LowStockAlertStatus.RESOLVED,
      parsed.success ? parsed.data.notes : undefined,
    );
  }

  @Post("low-stock/alerts/:alertId/dismiss")
  @RequiredOrgPermissions({ inventory: ["adjust"] })
  async dismissAlert(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("alertId") alertId: string,
    @Body() body: unknown,
  ) {
    const parsed = alertNotesSchema.safeParse(body ?? {});
    return this.replenishmentService.updateAlertStatus(
      tenant,
      alertId,
      LowStockAlertStatus.DISMISSED,
      parsed.success ? parsed.data.notes : undefined,
    );
  }

  @Get("replenishment-drafts")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async listDrafts(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query("status") status?: ReplenishmentDraftStatus,
    @Query("scope") scope?: ReplenishmentDraftScope,
    @Query("locationId") locationId?: string,
  ) {
    return this.replenishmentService.listDrafts(tenant, {
      status,
      scope,
      locationId: locationId?.trim() || undefined,
    });
  }

  @Post("replenishment-drafts")
  @RequiredOrgPermissions({ purchaseOrder: ["create"] })
  async createDraft(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = createDraftSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid replenishment draft payload.",
        issues: parsed.error.issues,
      });
    }
    return this.replenishmentService.createDraft(tenant, parsed.data);
  }

  @Get("replenishment-drafts/:draftId")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async getDraft(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("draftId") draftId: string,
  ) {
    return this.replenishmentService.getDraft(tenant, draftId);
  }

  @Patch("replenishment-drafts/:draftId")
  @RequiredOrgPermissions({ purchaseOrder: ["create"] })
  async updateDraft(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("draftId") draftId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateDraftSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid replenishment draft update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.replenishmentService.updateDraft(tenant, draftId, parsed.data);
  }

  @Delete("replenishment-drafts/:draftId")
  @RequiredOrgPermissions({ purchaseOrder: ["create"] })
  async deleteDraft(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("draftId") draftId: string,
  ) {
    return this.replenishmentService.deleteDraft(tenant, draftId);
  }

  @Post("replenishment-drafts/:draftId/populate-low-stock")
  @RequiredOrgPermissions({ purchaseOrder: ["create"] })
  async populateDraft(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("draftId") draftId: string,
  ) {
    return this.replenishmentService.populateDraftFromLowStock(tenant, draftId);
  }

  @Post("replenishment-drafts/:draftId/lines")
  @RequiredOrgPermissions({ purchaseOrder: ["create"] })
  async addDraftLine(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("draftId") draftId: string,
    @Body() body: unknown,
  ) {
    const parsed = addDraftLineSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid draft line payload.",
        issues: parsed.error.issues,
      });
    }
    return this.replenishmentService.addOrUpdateDraftLine(
      tenant,
      draftId,
      parsed.data,
    );
  }

  @Patch("replenishment-drafts/:draftId/lines/:lineId")
  @RequiredOrgPermissions({ purchaseOrder: ["create"] })
  async updateDraftLine(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("draftId") draftId: string,
    @Param("lineId") lineId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateDraftLineSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid draft line update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.replenishmentService.updateDraftLine(
      tenant,
      draftId,
      lineId,
      parsed.data,
    );
  }

  @Delete("replenishment-drafts/:draftId/lines/:lineId")
  @RequiredOrgPermissions({ purchaseOrder: ["create"] })
  async deleteDraftLine(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("draftId") draftId: string,
    @Param("lineId") lineId: string,
  ) {
    return this.replenishmentService.deleteDraftLine(tenant, draftId, lineId);
  }

  @Post("replenishment-drafts/:draftId/preview-pos")
  @RequiredOrgPermissions({ purchaseOrder: ["create"] })
  async previewPos(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("draftId") draftId: string,
    @Body() body: unknown,
  ) {
    const parsed = generatePosSchema.safeParse(body ?? {});
    return this.replenishmentService.previewPurchaseOrders(
      tenant,
      draftId,
      parsed.success ? parsed.data.defaultLocationId : undefined,
    );
  }

  @Post("replenishment-drafts/:draftId/generate-pos")
  @RequiredOrgPermissions({ purchaseOrder: ["create"] })
  async generatePos(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("draftId") draftId: string,
    @Body() body: unknown,
  ) {
    const parsed = generatePosSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid generate purchase orders payload.",
        issues: parsed.error.issues,
      });
    }
    return this.replenishmentService.generatePurchaseOrders(
      tenant,
      draftId,
      parsed.data,
    );
  }
}
