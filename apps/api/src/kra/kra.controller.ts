import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import {
  KraDocumentType,
  KraEnvironment,
  KraFailureMode,
  KraProviderType,
  KraSubmissionStatus,
} from "@scace/db";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { KraComplianceService } from "./kra-compliance.service.js";
import { KraConfigService } from "./kra-config.service.js";
import { KraPlatformService } from "./kra-platform.service.js";

const upsertOrgKraConfigSchema = z.object({
  isEnabled: z.boolean().optional(),
  provider: z
    .enum([
      KraProviderType.DIRECT_ETIMS,
      KraProviderType.DIGITAX,
      KraProviderType.CUSTOM_REST,
    ])
    .optional(),
  environment: z
    .enum([KraEnvironment.SANDBOX, KraEnvironment.PRODUCTION])
    .optional(),
  failureMode: z
    .enum([KraFailureMode.ASYNC_RETRY, KraFailureMode.STRICT_BLOCK])
    .optional(),
  autoSyncItems: z.boolean().optional(),
  autoSyncStock: z.boolean().optional(),
  kraPin: z.string().trim().max(32).nullable().optional(),
  taxpayerName: z.string().trim().max(200).nullable().optional(),
  defaultBranchId: z.string().trim().min(2).max(4).optional(),
  deviceSerialNumber: z.string().trim().max(120).nullable().optional(),
  cmcKey: z.string().trim().max(512).nullable().optional(),
  apiKey: z.string().trim().max(512).nullable().optional(),
  apiSecret: z.string().trim().max(512).nullable().optional(),
  customEndpointUrl: z.string().trim().url().max(500).nullable().optional(),
  customWebhookSecret: z.string().trim().max(512).nullable().optional(),
});

const upsertBranchesSchema = z.object({
  branches: z
    .array(
      z.object({
        locationId: z.string().trim().min(1).nullable().optional(),
        branchId: z.string().trim().min(2).max(4),
        branchName: z.string().trim().max(120).nullable().optional(),
        deviceSerialNumber: z.string().trim().max(120).nullable().optional(),
        cmcKey: z.string().trim().max(512).nullable().optional(),
      }),
    )
    .min(1)
    .max(50),
});

const listSubmissionsQuerySchema = z.object({
  documentType: z
    .enum([
      KraDocumentType.ITEM_REGISTRATION,
      KraDocumentType.SALES_INVOICE,
      KraDocumentType.POS_RECEIPT,
      KraDocumentType.CREDIT_NOTE_INVOICE_VOID,
      KraDocumentType.CREDIT_NOTE_RECEIPT_REFUND,
      KraDocumentType.STOCK_MOVEMENT,
    ])
    .optional(),
  status: z
    .enum([
      KraSubmissionStatus.PENDING,
      KraSubmissionStatus.QUEUED,
      KraSubmissionStatus.SUBMITTING,
      KraSubmissionStatus.FISCALIZED,
      KraSubmissionStatus.FAILED_RETRYABLE,
      KraSubmissionStatus.FAILED_PERMANENT,
      KraSubmissionStatus.SKIPPED,
    ])
    .optional(),
  search: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const initTestSchema = z.object({
  branchId: z.string().trim().min(2).max(4).optional(),
});

const bulkSyncItemsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

@Controller("api/v1/kra")
@RequireActiveOrganization()
export class KraController {
  constructor(
    @Inject(KraPlatformService)
    private readonly platformService: KraPlatformService,
    @Inject(KraConfigService)
    private readonly configService: KraConfigService,
    @Inject(KraComplianceService)
    private readonly complianceService: KraComplianceService,
  ) {}

  @Get("entitlement")
  @RequiredOrgPermissions({ kra: ["read"] })
  async getEntitlement(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.platformService.resolveOrganizationEntitlement(
      tenant.organizationId,
    );
  }

  @Get("config")
  @RequiredOrgPermissions({ kra: ["read"] })
  async getConfig(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.configService.getOrganizationKraStatus(tenant.organizationId);
  }

  @Put("config")
  @RequiredOrgPermissions({ kra: ["configure"] })
  async upsertConfig(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = upsertOrgKraConfigSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid KRA organization configuration payload.",
        issues: parsed.error.issues,
      });
    }
    return this.configService.upsertOrganizationConfig(
      tenant.organizationId,
      parsed.data,
      tenant.userId,
    );
  }

  @Put("branches")
  @RequiredOrgPermissions({ kra: ["configure"] })
  async upsertBranches(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = upsertBranchesSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid KRA branch unit mapping payload.",
        issues: parsed.error.issues,
      });
    }
    return this.configService.upsertBranches(
      tenant.organizationId,
      parsed.data.branches,
    );
  }

  @Post("initialize")
  @RequiredOrgPermissions({ kra: ["configure"] })
  async initializeAndTest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = initTestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid KRA initialize payload.",
        issues: parsed.error.issues,
      });
    }
    return this.configService.initializeAndTestConnection(
      tenant.organizationId,
      parsed.data.branchId,
    );
  }

  @Post("test")
  @RequiredOrgPermissions({ kra: ["configure"] })
  async testConnection(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = initTestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid KRA connection test payload.",
        issues: parsed.error.issues,
      });
    }
    return this.configService.initializeAndTestConnection(
      tenant.organizationId,
      parsed.data.branchId,
    );
  }

  @Post("items/:itemId/sync")
  @RequiredOrgPermissions({ kra: ["sync"] })
  async syncItem(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("itemId") itemId: string,
  ) {
    return this.complianceService.syncItem(
      tenant.organizationId,
      itemId,
      tenant.userId,
    );
  }

  @Post("items/sync-pending")
  @RequiredOrgPermissions({ kra: ["sync"] })
  async syncPendingItems(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = bulkSyncItemsSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid bulk item sync payload.",
        issues: parsed.error.issues,
      });
    }
    return this.complianceService.syncPendingItemsBulk(
      tenant.organizationId,
      parsed.data.limit,
      tenant.userId,
    );
  }

  @Get("submissions")
  @RequiredOrgPermissions({ kra: ["read"] })
  async listSubmissions(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listSubmissionsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid KRA submissions query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.complianceService.listSubmissions(
      tenant.organizationId,
      parsed.data,
    );
  }

  @Post("submissions/:submissionId/retry")
  @RequiredOrgPermissions({ kra: ["retry"] })
  async retrySubmission(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("submissionId") submissionId: string,
  ) {
    return this.complianceService.retrySubmission(
      tenant.organizationId,
      submissionId,
      tenant.userId,
    );
  }

  @Post("submissions/retry-pending")
  @RequiredOrgPermissions({ kra: ["retry"] })
  async retryAllPending(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
  ) {
    return this.complianceService.retryAllPending(
      tenant.organizationId,
      tenant.userId,
    );
  }
}
