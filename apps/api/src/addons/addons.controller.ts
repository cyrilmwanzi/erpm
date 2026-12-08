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
  Req,
} from "@nestjs/common";
import { AddonChargeScope, AddonSelectionMode } from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { AddonsService } from "./addons.service.js";

const selectionModeEnum = z.enum([
  AddonSelectionMode.SINGLE,
  AddonSelectionMode.MULTIPLE,
]);

const chargeScopeEnum = z.enum([
  AddonChargeScope.PER_UNIT,
  AddonChargeScope.FLAT_PER_LINE,
]);

const addonOptionSchema = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500).nullable().optional(),
  priceDeltaCents: z.number().int().min(0).max(100_000_000).optional(),
  chargeScope: chargeScopeEnum.optional(),
  maxQuantity: z.number().int().min(1).max(100).optional(),
  componentItemId: z.string().trim().min(1).nullable().optional(),
  componentPackId: z.string().trim().min(1).nullable().optional(),
  componentQuantity: z.number().int().min(1).max(100_000).optional(),
  scrapBps: z.number().int().min(0).max(50_000).optional(),
  operationSequence: z.number().int().min(1).max(10_000).nullable().optional(),
  productionInstructions: z.string().trim().max(500).nullable().optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

const createAddonGroupSchema = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500).nullable().optional(),
  selectionMode: selectionModeEnum.optional(),
  minSelections: z.number().int().min(0).max(100).optional(),
  maxSelections: z.number().int().min(1).max(100).nullable().optional(),
  isRequired: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
  options: z.array(addonOptionSchema).max(100).optional(),
});

const updateAddonGroupSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  selectionMode: selectionModeEnum.optional(),
  minSelections: z.number().int().min(0).max(100).optional(),
  maxSelections: z.number().int().min(1).max(100).nullable().optional(),
  isRequired: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

const updateAddonOptionSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  priceDeltaCents: z.number().int().min(0).max(100_000_000).optional(),
  chargeScope: chargeScopeEnum.optional(),
  maxQuantity: z.number().int().min(1).max(100).optional(),
  componentItemId: z.string().trim().min(1).nullable().optional(),
  componentPackId: z.string().trim().min(1).nullable().optional(),
  componentQuantity: z.number().int().min(1).max(100_000).optional(),
  scrapBps: z.number().int().min(0).max(50_000).optional(),
  operationSequence: z.number().int().min(1).max(10_000).nullable().optional(),
  productionInstructions: z.string().trim().max(500).nullable().optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

const listAddonGroupsQuerySchema = z.object({
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  search: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().trim().min(1).optional(),
});

const optionOverrideSchema = z.object({
  addonOptionId: z.string().trim().min(1),
  isEnabled: z.boolean().optional(),
  isDefaultOverride: z.boolean().nullable().optional(),
  priceDeltaCentsOverride: z.number().int().min(0).max(100_000_000).nullable().optional(),
  chargeScopeOverride: chargeScopeEnum.nullable().optional(),
  maxQuantityOverride: z.number().int().min(1).max(100).nullable().optional(),
  componentQuantityOverride: z.number().int().min(1).max(100_000).nullable().optional(),
  productionInstructionsOverride: z.string().trim().max(500).nullable().optional(),
  sortOrderOverride: z.number().int().min(0).max(10_000).nullable().optional(),
});

const itemBindingBaseSchema = z.object({
  isEnabled: z.boolean().optional(),
  isRequiredOverride: z.boolean().nullable().optional(),
  selectionModeOverride: selectionModeEnum.nullable().optional(),
  minSelectionsOverride: z.number().int().min(0).max(100).nullable().optional(),
  maxSelectionsOverride: z.number().int().min(1).max(100).nullable().optional(),
  includedFreeSelections: z.number().int().min(0).max(100).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
  optionOverrides: z.array(optionOverrideSchema).max(100).optional(),
});

const setItemAddonGroupsSchema = z.object({
  groups: z
    .array(
      itemBindingBaseSchema.extend({
        addonGroupId: z.string().trim().min(1),
      }),
    )
    .max(50),
});

export const addonSelectionInputSchema = z.object({
  addonOptionId: z.string().trim().min(1).optional(),
  addonGroupId: z.string().trim().min(1).optional(),
  groupCode: z.string().trim().min(1).max(64).optional(),
  optionCode: z.string().trim().min(1).max(64).optional(),
  quantity: z.number().int().min(1).max(100).optional(),
  customNote: z.string().trim().max(300).nullable().optional(),
});

@Controller("api/v1/addons")
@RequireActiveOrganization()
export class AddonsController {
  constructor(
    @Inject(AddonsService) private readonly addonsService: AddonsService,
  ) {}

  @Post("groups")
  @RequiredOrgPermissions({ item: ["create"] })
  async createGroup(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createAddonGroupSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid addon group payload.",
        issues: parsed.error.issues,
      });
    }
    return this.addonsService.createGroup(tenant, parsed.data, req.ip);
  }

  @Get("groups")
  @RequiredOrgPermissions({ item: ["read"] })
  async listGroups(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = listAddonGroupsQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid addon group list query.",
        issues: parsed.error.issues,
      });
    }
    return this.addonsService.listGroups(tenant, parsed.data);
  }

  @Get("groups/:groupId")
  @RequiredOrgPermissions({ item: ["read"] })
  async getGroup(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("groupId") groupId: string,
  ) {
    return this.addonsService.getGroup(tenant, groupId);
  }

  @Patch("groups/:groupId")
  @RequiredOrgPermissions({ item: ["update"] })
  async updateGroup(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("groupId") groupId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateAddonGroupSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid addon group update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.addonsService.updateGroup(tenant, groupId, parsed.data, req.ip);
  }

  @Delete("groups/:groupId")
  @RequiredOrgPermissions({ item: ["update"] })
  async deleteGroup(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("groupId") groupId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.addonsService.deleteGroup(tenant, groupId, req.ip);
  }

  @Post("groups/:groupId/options")
  @RequiredOrgPermissions({ item: ["update"] })
  async addOption(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("groupId") groupId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = addonOptionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid addon option payload.",
        issues: parsed.error.issues,
      });
    }
    return this.addonsService.addOption(tenant, groupId, parsed.data, req.ip);
  }

  @Patch("groups/:groupId/options/:optionId")
  @RequiredOrgPermissions({ item: ["update"] })
  async updateOption(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("groupId") groupId: string,
    @Param("optionId") optionId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateAddonOptionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid addon option update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.addonsService.updateOption(
      tenant,
      groupId,
      optionId,
      parsed.data,
      req.ip,
    );
  }

  @Delete("groups/:groupId/options/:optionId")
  @RequiredOrgPermissions({ item: ["update"] })
  async deleteOption(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("groupId") groupId: string,
    @Param("optionId") optionId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.addonsService.deleteOption(tenant, groupId, optionId, req.ip);
  }

  @Get("items/:itemId")
  @RequiredOrgPermissions({ item: ["read"] })
  async getItemAddons(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("itemId") itemId: string,
    @Query("includeDisabled") includeDisabled?: string,
  ) {
    return this.addonsService.getEffectiveItemAddons(
      tenant,
      itemId,
      includeDisabled === "true",
    );
  }

  @Put("items/:itemId")
  @RequiredOrgPermissions({ item: ["update"] })
  async setItemAddonGroups(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("itemId") itemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = setItemAddonGroupsSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid item addon configuration payload.",
        issues: parsed.error.issues,
      });
    }
    return this.addonsService.setItemAddonGroups(
      tenant,
      itemId,
      parsed.data.groups,
      req.ip,
    );
  }

  @Put("items/:itemId/groups/:groupId")
  @RequiredOrgPermissions({ item: ["update"] })
  async upsertItemAddonGroup(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("itemId") itemId: string,
    @Param("groupId") groupId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = itemBindingBaseSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid item addon group override payload.",
        issues: parsed.error.issues,
      });
    }
    return this.addonsService.upsertItemAddonGroup(
      tenant,
      itemId,
      { ...parsed.data, addonGroupId: groupId },
      req.ip,
    );
  }

  @Delete("items/:itemId/groups/:groupId")
  @RequiredOrgPermissions({ item: ["update"] })
  async removeItemAddonGroup(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("itemId") itemId: string,
    @Param("groupId") groupId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.addonsService.removeItemAddonGroup(
      tenant,
      itemId,
      groupId,
      req.ip,
    );
  }
}
