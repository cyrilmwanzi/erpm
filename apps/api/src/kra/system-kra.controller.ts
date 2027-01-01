import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Put,
  Query,
} from "@nestjs/common";
import { KraAvailabilityMode, KraEnvironment, KraProviderType } from "@scace/db";
import { z } from "zod";
import {
  CurrentSystemAdmin,
  RequireSystemAdmin,
  type AuthenticatedSystemAdmin,
} from "../billing/billing.decorators.js";
import { KraPlatformService } from "./kra-platform.service.js";

const providerEnum = z.enum([
  KraProviderType.DIRECT_ETIMS,
  KraProviderType.DIGITAX,
  KraProviderType.CUSTOM_REST,
]);

const upsertPlatformKraSchema = z.object({
  availabilityMode: z
    .enum([KraAvailabilityMode.ALL_ORGS, KraAvailabilityMode.PLAN_GATED])
    .optional(),
  allowedProviders: z.array(providerEnum).min(1).optional(),
  defaultProvider: providerEnum.optional(),
  defaultEnvironment: z
    .enum([KraEnvironment.SANDBOX, KraEnvironment.PRODUCTION])
    .optional(),
  platformApiKey: z.string().trim().min(4).max(512).nullable().optional(),
  platformEtimsBaseUrl: z.string().trim().url().max(500).nullable().optional(),
  platformDigitaxBaseUrl: z.string().trim().url().max(500).nullable().optional(),
  platformCustomRestUrl: z.string().trim().url().max(500).nullable().optional(),
  allowOrgCustomRest: z.boolean().optional(),
});

const togglePlanKraSchema = z.object({
  kraCompliance: z.boolean(),
});

const toggleOrgOverrideSchema = z.object({
  kraCompliance: z.boolean().nullable(),
  reason: z.string().trim().max(500).nullable().optional(),
});

const listOrgsQuerySchema = z.object({
  search: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

@Controller("api/v1/system/kra")
@RequireSystemAdmin()
export class SystemKraController {
  constructor(
    @Inject(KraPlatformService)
    private readonly platformService: KraPlatformService,
  ) {}

  @Get()
  async getPlatformConfig() {
    return this.platformService.getPlatformConfigStatus();
  }

  @Put()
  async upsertPlatformConfig(
    @CurrentSystemAdmin() admin: AuthenticatedSystemAdmin,
    @Body() body: unknown,
  ) {
    const parsed = upsertPlatformKraSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid system KRA configuration payload.",
        issues: parsed.error.issues,
      });
    }
    return this.platformService.upsertPlatformConfig(parsed.data, admin.userId);
  }

  @Get("plans")
  async listPlansWithKraFeature() {
    return { items: await this.platformService.listPlansWithKraFeature() };
  }

  @Put("plans/:planId")
  async setPlanKraFeature(
    @Param("planId") planId: string,
    @Body() body: unknown,
  ) {
    const parsed = togglePlanKraSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid plan KRA compliance toggle payload.",
        issues: parsed.error.issues,
      });
    }
    return {
      items: await this.platformService.setPlanKraFeature(
        planId,
        parsed.data.kraCompliance,
      ),
    };
  }

  @Get("organizations")
  async listOrganizations(@Query() query: unknown) {
    const parsed = listOrgsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid organization KRA query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.platformService.listOrganizationsKraStatus(parsed.data);
  }

  @Put("organizations/:organizationId/override")
  async setOrganizationKraOverride(
    @Param("organizationId") organizationId: string,
    @Body() body: unknown,
  ) {
    const parsed = toggleOrgOverrideSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid organization KRA override payload.",
        issues: parsed.error.issues,
      });
    }
    return this.platformService.setOrganizationKraOverride(
      organizationId,
      parsed.data.kraCompliance,
      parsed.data.reason,
    );
  }
}
