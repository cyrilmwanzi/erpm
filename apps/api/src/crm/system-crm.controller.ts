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
  Req,
} from "@nestjs/common";
import { CrmProvisioningStatus } from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentSystemAdmin,
  RequireSystemAdmin,
  type AuthenticatedSystemAdmin,
} from "../billing/billing.decorators.js";
import { PrismaService } from "../database/prisma.service.js";
import { CrmConnectionService } from "./crm-connection.service.js";
import { PlatformCrmService } from "./platform-crm.service.js";

const upsertPlatformCrmSchema = z.object({
  isEnabled: z.boolean().optional(),
  autoProvisionOnOrgCreate: z.boolean().optional(),
  baseUrl: z.string().trim().url().max(500).nullable().optional(),
  provisioningApiKey: z.string().trim().min(8).max(512).nullable().optional(),
  webhookSecret: z.string().trim().min(8).max(512).nullable().optional(),
  defaultSandboxMode: z.boolean().optional(),
  workspaceSlugPrefix: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
});

const listPlatformOrgCrmQuerySchema = z.object({
  search: z.string().trim().min(1).max(120).optional(),
  status: z
    .enum([
      CrmProvisioningStatus.NOT_PROVISIONED,
      CrmProvisioningStatus.PENDING,
      CrmProvisioningStatus.PROVISIONED,
      CrmProvisioningStatus.FAILED,
    ])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

@Controller("api/v1/system/crm")
@RequireSystemAdmin()
export class SystemCrmController {
  constructor(
    @Inject(PlatformCrmService)
    private readonly platformCrmService: PlatformCrmService,
    @Inject(CrmConnectionService)
    private readonly crmConnectionService: CrmConnectionService,
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  @Get()
  async getPlatformConfig() {
    return this.platformCrmService.getPlatformConfigStatus();
  }

  @Put()
  async upsertPlatformConfig(
    @CurrentSystemAdmin() admin: AuthenticatedSystemAdmin,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = upsertPlatformCrmSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid platform CustomerMates configuration payload.",
        issues: parsed.error.issues,
      });
    }
    return this.platformCrmService.upsertPlatformConfig(
      parsed.data,
      admin.userId,
      req.ip,
    );
  }

  @Post("test")
  async testPlatformConnection(
    @CurrentSystemAdmin() admin: AuthenticatedSystemAdmin,
  ) {
    return this.platformCrmService.testPlatformConnection(admin.userId);
  }

  @Get("organizations")
  async listOrganizationProvisioningStates(@Query() query: unknown) {
    const parsed = listPlatformOrgCrmQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid organization CRM query parameters.",
        issues: parsed.error.issues,
      });
    }

    const { search, status, limit, cursor } = parsed.data;
    const andConditions: Array<Record<string, unknown>> = [];
    if (search) {
      andConditions.push({
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { slug: { contains: search, mode: "insensitive" } },
        ],
      });
    }
    if (status === CrmProvisioningStatus.NOT_PROVISIONED) {
      andConditions.push({
        OR: [
          { crmConnection: { is: null } },
          { crmConnection: { is: { provisioningStatus: CrmProvisioningStatus.NOT_PROVISIONED } } },
        ],
      });
    } else if (status) {
      andConditions.push({ crmConnection: { is: { provisioningStatus: status } } });
    }
    const where: Record<string, unknown> =
      andConditions.length > 0 ? { AND: andConditions } : {};

    const rows = await this.prismaService.raw.organization.findMany({
      where,
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        createdAt: true,
        crmConnection: {
          select: {
            id: true,
            connectionMode: true,
            provisioningStatus: true,
            workspaceId: true,
            externalWorkspaceSlug: true,
            usesPlatformApiKey: true,
            isEnabled: true,
            sandboxMode: true,
            provisionedAt: true,
            lastProvisionAttemptAt: true,
            lastProvisionError: true,
          },
        },
      },
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

    return {
      items: items.map((org) => ({
        organizationId: org.id,
        organizationName: org.name,
        organizationSlug: org.slug,
        createdAt: org.createdAt,
        provisioningStatus:
          org.crmConnection?.provisioningStatus ??
          CrmProvisioningStatus.NOT_PROVISIONED,
        connectionMode: org.crmConnection?.connectionMode ?? null,
        workspaceId: org.crmConnection?.workspaceId ?? null,
        externalWorkspaceSlug:
          org.crmConnection?.externalWorkspaceSlug ?? null,
        usesPlatformApiKey: org.crmConnection?.usesPlatformApiKey ?? true,
        isEnabled: org.crmConnection?.isEnabled ?? false,
        sandboxMode: org.crmConnection?.sandboxMode ?? false,
        provisionedAt: org.crmConnection?.provisionedAt ?? null,
        lastProvisionAttemptAt:
          org.crmConnection?.lastProvisionAttemptAt ?? null,
        lastProvisionError: org.crmConnection?.lastProvisionError ?? null,
      })),
      nextCursor,
    };
  }

  @Post("organizations/:organizationId/provision")
  async provisionOrganizationWorkspace(
    @CurrentSystemAdmin() admin: AuthenticatedSystemAdmin,
    @Param("organizationId") organizationId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.crmConnectionService.provisionOrganizationWorkspace(
      organizationId,
      {
        actorUserId: admin.userId,
        forceRetry: true,
        ipAddress: req.ip,
        throwIfUnconfigured: true,
        throwOnError: true,
      },
    );
  }

  @Post("provision-missing")
  async provisionMissingWorkspaces(
    @CurrentSystemAdmin() admin: AuthenticatedSystemAdmin,
    @Req() req: FastifyRequest,
  ) {
    return this.crmConnectionService.provisionMissingWorkspaces(
      admin.userId,
      req.ip,
    );
  }
}
