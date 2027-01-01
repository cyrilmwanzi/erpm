import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  PreconditionFailedException,
} from "@nestjs/common";
import {
  CrmConnectionMode,
  CrmProvider,
  CrmProvisioningStatus,
  type Prisma,
} from "@scace/db";
import { getEnv } from "../config/env.js";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import {
  decryptCrmSecret,
  encryptCrmSecret,
  maskSecretTail,
  validateCustomerMatesBaseUrl,
} from "./crm-security.utils.js";
import {
  CustomerMatesClient,
  type CustomerMatesConnectionContext,
} from "./customermates.client.js";
import {
  PlatformCrmService,
  SANDBOX_CUSTOMERMATES_BASE_URL,
} from "./platform-crm.service.js";

export interface UpsertCrmConnectionInput {
  baseUrl: string;
  workspaceId?: string | null;
  apiKey?: string;
  webhookSecret?: string | null;
  isEnabled?: boolean;
  sandboxMode?: boolean;
}

export interface ProvisionOrganizationWorkspaceOptions {
  actorUserId?: string | null;
  forceRetry?: boolean;
  overrideCustom?: boolean;
  ipAddress?: string;
  throwIfUnconfigured?: boolean;
  throwOnError?: boolean;
}

export interface ProvisionWorkspaceOutcome {
  provisioned: boolean;
  status:
    | "PROVISIONED"
    | "ALREADY_PROVISIONED"
    | "SKIPPED_CUSTOM_OVERRIDE"
    | "PLATFORM_UNCONFIGURED"
    | "FAILED";
  organizationId: string;
  workspaceId: string | null;
  externalWorkspaceSlug: string | null;
  detail: string;
  connection: Record<string, unknown> | null;
}

@Injectable()
export class CrmConnectionService {
  private readonly inFlightProvisions = new Map<
    string,
    Promise<ProvisionWorkspaceOutcome>
  >();

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(CustomerMatesClient)
    private readonly customerMatesClient: CustomerMatesClient,
    @Optional()
    @Inject(PlatformCrmService)
    private readonly platformCrmService?: PlatformCrmService,
  ) {}

  private buildDeterministicWorkspaceSlug(
    organizationId: string,
    organizationSlug: string | null | undefined,
    prefix: string,
  ): string {
    const cleanPrefix = (prefix || "scace-")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+/, "");
    const rawCore =
      organizationSlug && organizationSlug.trim().length > 0
        ? organizationSlug.trim().toLowerCase()
        : organizationId.toLowerCase();
    const cleanCore = rawCore
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const combined = `${cleanPrefix}${cleanCore || "workspace"}`
      .replace(/-{2,}/g, "-")
      .replace(/-+$/, "");
    return combined.slice(0, 64) || `scace-${organizationId.slice(-8).toLowerCase()}`;
  }

  private serializeConnection(
    organizationId: string,
    conn: {
      id: string;
      provider: CrmProvider;
      connectionMode: CrmConnectionMode;
      provisioningStatus: CrmProvisioningStatus;
      baseUrl: string;
      workspaceId: string | null;
      externalWorkspaceSlug: string | null;
      usesPlatformApiKey: boolean;
      apiKeyLast4: string | null;
      webhookSecretEncrypted: string | null;
      isEnabled: boolean;
      sandboxMode: boolean;
      provisionedAt: Date | null;
      lastProvisionAttemptAt: Date | null;
      lastProvisionError: string | null;
      lastTestedAt: Date | null;
      lastTestStatus: string | null;
      lastTestMessage: string | null;
      createdAt: Date;
      updatedAt: Date;
    },
    platformMeta?: {
      platformConfigured: boolean;
      platformEnabled: boolean;
      autoProvisionEnabled: boolean;
      platformBaseUrl: string | null;
      platformHasWebhookSecret: boolean;
    },
  ) {
    const apiKeyMasked = conn.apiKeyLast4
      ? `****${conn.apiKeyLast4}`
      : conn.usesPlatformApiKey
        ? "platform-managed"
        : null;

    return {
      configured: conn.provisioningStatus === CrmProvisioningStatus.PROVISIONED,
      id: conn.id,
      organizationId,
      provider: conn.provider,
      connectionMode: conn.connectionMode,
      provisioningStatus: conn.provisioningStatus,
      baseUrl:
        conn.connectionMode === CrmConnectionMode.PLATFORM_MANAGED &&
        platformMeta?.platformBaseUrl
          ? platformMeta.platformBaseUrl
          : conn.baseUrl,
      workspaceId: conn.workspaceId,
      externalWorkspaceSlug: conn.externalWorkspaceSlug,
      usesPlatformApiKey: conn.usesPlatformApiKey,
      apiKeyMasked,
      hasWebhookSecret: Boolean(
        conn.webhookSecretEncrypted ||
          (conn.connectionMode === CrmConnectionMode.PLATFORM_MANAGED &&
            platformMeta?.platformHasWebhookSecret),
      ),
      webhookCallbackPath: `/api/v1/crm/webhooks/${organizationId}`,
      isEnabled: conn.isEnabled,
      sandboxMode: conn.sandboxMode,
      provisionedAt: conn.provisionedAt,
      lastProvisionAttemptAt: conn.lastProvisionAttemptAt,
      lastProvisionError: conn.lastProvisionError,
      lastTestedAt: conn.lastTestedAt,
      lastTestStatus: conn.lastTestStatus,
      lastTestMessage: conn.lastTestMessage,
      createdAt: conn.createdAt,
      updatedAt: conn.updatedAt,
      platformConfigured: platformMeta?.platformConfigured ?? false,
      platformEnabled: platformMeta?.platformEnabled ?? false,
      autoProvisionEnabled: platformMeta?.autoProvisionEnabled ?? false,
      canProvision:
        Boolean(platformMeta?.platformConfigured && platformMeta?.platformEnabled) &&
        conn.connectionMode !== CrmConnectionMode.CUSTOM_OVERRIDE,
      canResetToPlatform:
        Boolean(platformMeta?.platformConfigured && platformMeta?.platformEnabled) &&
        conn.connectionMode === CrmConnectionMode.CUSTOM_OVERRIDE,
    };
  }

  private async getPlatformMetadata() {
    if (!this.platformCrmService) {
      return {
        platformConfigured: false,
        platformEnabled: false,
        autoProvisionEnabled: false,
        platformBaseUrl: null as string | null,
        platformHasWebhookSecret: false,
      };
    }
    const runtime = await this.platformCrmService.resolveEffectiveRuntimeConfig();
    return {
      platformConfigured: runtime.configured,
      platformEnabled: runtime.isEnabled,
      autoProvisionEnabled: runtime.autoProvisionOnOrgCreate,
      platformBaseUrl: runtime.baseUrl,
      platformHasWebhookSecret: Boolean(runtime.webhookSecret),
    };
  }

  async getConnectionStatus(tenant: AuthenticatedOrganization) {
    const [conn, platformMeta] = await Promise.all([
      this.prismaService.scoped.crmConnection.findFirst({
        where: { organizationId: tenant.organizationId },
      }),
      this.getPlatformMetadata(),
    ]);

    if (!conn) {
      return {
        configured: false,
        organizationId: tenant.organizationId,
        provider: CrmProvider.CUSTOMERMATES,
        connectionMode: CrmConnectionMode.PLATFORM_MANAGED,
        provisioningStatus: CrmProvisioningStatus.NOT_PROVISIONED,
        baseUrl: platformMeta.platformBaseUrl,
        workspaceId: null,
        externalWorkspaceSlug: null,
        usesPlatformApiKey: true,
        apiKeyMasked: null,
        hasWebhookSecret: platformMeta.platformHasWebhookSecret,
        webhookCallbackPath: `/api/v1/crm/webhooks/${tenant.organizationId}`,
        isEnabled: false,
        sandboxMode: false,
        provisionedAt: null,
        lastProvisionAttemptAt: null,
        lastProvisionError: null,
        platformConfigured: platformMeta.platformConfigured,
        platformEnabled: platformMeta.platformEnabled,
        autoProvisionEnabled: platformMeta.autoProvisionEnabled,
        canProvision:
          platformMeta.platformConfigured && platformMeta.platformEnabled,
        canResetToPlatform: false,
      };
    }

    return this.serializeConnection(tenant.organizationId, conn, platformMeta);
  }

  async provisionOrganizationWorkspace(
    organizationId: string,
    options: ProvisionOrganizationWorkspaceOptions = {},
  ): Promise<ProvisionWorkspaceOutcome> {
    const existingFlight = this.inFlightProvisions.get(organizationId);
    if (existingFlight) {
      return existingFlight;
    }

    const work = this.executeProvisionOrganizationWorkspace(
      organizationId,
      options,
    ).finally(() => {
      this.inFlightProvisions.delete(organizationId);
    });

    this.inFlightProvisions.set(organizationId, work);
    return work;
  }

  private async executeProvisionOrganizationWorkspace(
    organizationId: string,
    options: ProvisionOrganizationWorkspaceOptions,
  ): Promise<ProvisionWorkspaceOutcome> {
    const existing = await this.prismaService.raw.crmConnection.findFirst({
      where: { organizationId },
    });

    const platformMeta = await this.getPlatformMetadata();

    if (
      existing &&
      existing.connectionMode === CrmConnectionMode.CUSTOM_OVERRIDE &&
      !options.overrideCustom
    ) {
      return {
        provisioned: false,
        status: "SKIPPED_CUSTOM_OVERRIDE",
        organizationId,
        workspaceId: existing.workspaceId,
        externalWorkspaceSlug: existing.externalWorkspaceSlug,
        detail:
          "Organization uses a custom CustomerMates override; skipping platform provisioning.",
        connection: this.serializeConnection(organizationId, existing, platformMeta),
      };
    }

    if (
      existing &&
      existing.connectionMode === CrmConnectionMode.PLATFORM_MANAGED &&
      existing.provisioningStatus === CrmProvisioningStatus.PROVISIONED &&
      !options.forceRetry
    ) {
      return {
        provisioned: true,
        status: "ALREADY_PROVISIONED",
        organizationId,
        workspaceId: existing.workspaceId,
        externalWorkspaceSlug: existing.externalWorkspaceSlug,
        detail: "CustomerMates workspace is already provisioned for this organization.",
        connection: this.serializeConnection(organizationId, existing, platformMeta),
      };
    }

    const runtime = this.platformCrmService
      ? await this.platformCrmService.resolveEffectiveRuntimeConfig()
      : null;

    if (!runtime || !runtime.configured || !runtime.isEnabled || !runtime.baseUrl || !runtime.apiKey) {
      const msg =
        "Single-instance CustomerMates is not configured or enabled on this platform.";
      if (options.throwIfUnconfigured) {
        throw new PreconditionFailedException(msg);
      }
      return {
        provisioned: false,
        status: "PLATFORM_UNCONFIGURED",
        organizationId,
        workspaceId: existing?.workspaceId ?? null,
        externalWorkspaceSlug: existing?.externalWorkspaceSlug ?? null,
        detail: msg,
        connection: existing
          ? this.serializeConnection(organizationId, existing, platformMeta)
          : null,
      };
    }

    const org = await this.prismaService.raw.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, slug: true },
    });

    if (!org) {
      throw new NotFoundException(`Organization ${organizationId} not found.`);
    }

    let ownerEmail: string | null = null;
    let ownerUserId: string | null = options.actorUserId ?? null;
    if (this.prismaService.raw.member?.findFirst) {
      const ownerMember = await this.prismaService.raw.member.findFirst({
        where: { organizationId, role: { in: ["owner", "admin"] } },
        select: {
          userId: true,
          user: { select: { email: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      if (ownerMember) {
        ownerUserId = ownerUserId ?? ownerMember.userId;
        ownerEmail = ownerMember.user?.email ?? null;
      }
    }

    const workspaceSlug =
      existing?.externalWorkspaceSlug ||
      this.buildDeterministicWorkspaceSlug(
        org.id,
        org.slug,
        runtime.workspaceSlugPrefix,
      );

    const attemptTime = new Date();
    const pendingRow = existing
      ? await this.prismaService.raw.crmConnection.update({
          where: { id: existing.id },
          data: {
            connectionMode: CrmConnectionMode.PLATFORM_MANAGED,
            provisioningStatus: CrmProvisioningStatus.PENDING,
            baseUrl: runtime.baseUrl,
            externalWorkspaceSlug: workspaceSlug,
            sandboxMode: runtime.defaultSandboxMode,
            lastProvisionAttemptAt: attemptTime,
            lastProvisionError: null,
            ...(options.actorUserId ? { updatedByUserId: options.actorUserId } : {}),
          },
        })
      : await this.prismaService.raw.crmConnection.create({
          data: {
            organizationId,
            provider: CrmProvider.CUSTOMERMATES,
            connectionMode: CrmConnectionMode.PLATFORM_MANAGED,
            provisioningStatus: CrmProvisioningStatus.PENDING,
            baseUrl: runtime.baseUrl,
            workspaceId: null,
            externalWorkspaceSlug: workspaceSlug,
            usesPlatformApiKey: true,
            apiKeyEncrypted: null,
            apiKeyLast4: null,
            webhookSecretEncrypted: null,
            isEnabled: false,
            sandboxMode: runtime.defaultSandboxMode,
            lastProvisionAttemptAt: attemptTime,
            createdByUserId: options.actorUserId ?? null,
            updatedByUserId: options.actorUserId ?? null,
          },
        });

    try {
      const provisioned = await this.customerMatesClient.provisionWorkspace(
        {
          organizationId,
          baseUrl: runtime.baseUrl,
          workspaceId: null,
          apiKey: runtime.apiKey,
          sandboxMode: runtime.defaultSandboxMode,
        },
        {
          organizationId: org.id,
          organizationName: org.name,
          organizationSlug: org.slug,
          workspaceSlug,
          ownerEmail,
          ownerUserId,
        },
      );

      const mintedApiKeyEncrypted = provisioned.apiKey
        ? encryptCrmSecret(provisioned.apiKey)
        : null;
      const mintedApiKeyLast4 = provisioned.apiKey
        ? maskSecretTail(provisioned.apiKey)
        : null;
      const mintedWebhookEncrypted = provisioned.webhookSecret
        ? encryptCrmSecret(provisioned.webhookSecret)
        : existing?.webhookSecretEncrypted ?? null;

      const completedAt = new Date();
      const saved = await this.prismaService.raw.$transaction(async (tx) => {
        const updated = await tx.crmConnection.update({
          where: { id: pendingRow.id },
          data: {
            connectionMode: CrmConnectionMode.PLATFORM_MANAGED,
            provisioningStatus: CrmProvisioningStatus.PROVISIONED,
            baseUrl: runtime.baseUrl!,
            workspaceId: provisioned.workspaceId,
            externalWorkspaceSlug: provisioned.workspaceSlug,
            usesPlatformApiKey: provisioned.usesPlatformApiKey,
            apiKeyEncrypted: mintedApiKeyEncrypted,
            apiKeyLast4: mintedApiKeyLast4,
            webhookSecretEncrypted: mintedWebhookEncrypted,
            isEnabled: true,
            sandboxMode: runtime.defaultSandboxMode,
            provisionedAt: existing?.provisionedAt ?? completedAt,
            lastProvisionAttemptAt: attemptTime,
            lastProvisionError: null,
            lastTestedAt: completedAt,
            lastTestStatus: "ok",
            lastTestMessage: provisioned.detail.slice(0, 500),
            ...(options.actorUserId ? { updatedByUserId: options.actorUserId } : {}),
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: options.actorUserId ?? null,
            action: options.overrideCustom
              ? "crm.connection.reset_managed"
              : "crm.workspace.provisioned",
            resourceType: "CrmConnection",
            resourceId: updated.id,
            metadata: {
              connectionMode: updated.connectionMode,
              workspaceId: updated.workspaceId,
              externalWorkspaceSlug: updated.externalWorkspaceSlug,
              usesPlatformApiKey: updated.usesPlatformApiKey,
              mode: provisioned.mode,
              detail: provisioned.detail,
            } as Prisma.InputJsonValue,
            ipAddress: options.ipAddress ?? null,
          },
        });

        return updated;
      });

      return {
        provisioned: true,
        status: "PROVISIONED",
        organizationId,
        workspaceId: saved.workspaceId,
        externalWorkspaceSlug: saved.externalWorkspaceSlug,
        detail: provisioned.detail,
        connection: this.serializeConnection(organizationId, saved, platformMeta),
      };
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : "CustomerMates provisioning failed.";
      const failed = await this.prismaService.raw.$transaction(async (tx) => {
        const updated = await tx.crmConnection.update({
          where: { id: pendingRow.id },
          data: {
            provisioningStatus: CrmProvisioningStatus.FAILED,
            lastProvisionAttemptAt: attemptTime,
            lastProvisionError: errorMsg.slice(0, 500),
            lastTestStatus: "error",
            lastTestMessage: errorMsg.slice(0, 500),
            ...(options.actorUserId ? { updatedByUserId: options.actorUserId } : {}),
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: options.actorUserId ?? null,
            action: "crm.workspace.provision_failed",
            resourceType: "CrmConnection",
            resourceId: updated.id,
            metadata: {
              error: errorMsg.slice(0, 500),
              externalWorkspaceSlug: workspaceSlug,
            } as Prisma.InputJsonValue,
            ipAddress: options.ipAddress ?? null,
          },
        });

        return updated;
      });

      if (options.throwOnError) {
        throw error;
      }

      return {
        provisioned: false,
        status: "FAILED",
        organizationId,
        workspaceId: failed.workspaceId,
        externalWorkspaceSlug: failed.externalWorkspaceSlug,
        detail: errorMsg,
        connection: this.serializeConnection(organizationId, failed, platformMeta),
      };
    }
  }

  async provisionMissingWorkspaces(actorUserId: string, ipAddress?: string) {
    const runtime = this.platformCrmService
      ? await this.platformCrmService.resolveEffectiveRuntimeConfig()
      : null;

    if (!runtime || !runtime.configured || !runtime.isEnabled) {
      throw new PreconditionFailedException(
        "Single-instance CustomerMates must be configured and enabled before batch provisioning.",
      );
    }

    const stalePendingCutoff = new Date(Date.now() - 5 * 60 * 1000);
    const candidateOrgs = await this.prismaService.raw.organization.findMany({
      where: {
        OR: [
          { crmConnection: { is: null } },
          {
            crmConnection: {
              is: {
                connectionMode: CrmConnectionMode.PLATFORM_MANAGED,
                provisioningStatus: {
                  in: [
                    CrmProvisioningStatus.NOT_PROVISIONED,
                    CrmProvisioningStatus.FAILED,
                  ],
                },
              },
            },
          },
          {
            crmConnection: {
              is: {
                connectionMode: CrmConnectionMode.PLATFORM_MANAGED,
                provisioningStatus: CrmProvisioningStatus.PENDING,
                lastProvisionAttemptAt: { lt: stalePendingCutoff },
              },
            },
          },
        ],
      },
      select: { id: true, name: true, slug: true },
      orderBy: { createdAt: "asc" },
    });

    const results: Array<{
      organizationId: string;
      organizationName: string;
      status: string;
      workspaceId: string | null;
      detail: string;
    }> = [];
    let provisionedCount = 0;
    let failedCount = 0;

    for (const org of candidateOrgs) {
      const outcome = await this.provisionOrganizationWorkspace(org.id, {
        actorUserId,
        forceRetry: true,
        ipAddress,
        throwIfUnconfigured: false,
        throwOnError: false,
      });
      if (outcome.provisioned) {
        provisionedCount += 1;
      } else {
        failedCount += 1;
      }
      results.push({
        organizationId: org.id,
        organizationName: org.name,
        status: outcome.status,
        workspaceId: outcome.workspaceId,
        detail: outcome.detail,
      });
    }

    return {
      totalCandidates: candidateOrgs.length,
      provisionedCount,
      failedCount,
      results,
    };
  }

  async resetToManagedConnection(
    tenant: AuthenticatedOrganization,
    ipAddress?: string,
  ) {
    return this.provisionOrganizationWorkspace(tenant.organizationId, {
      actorUserId: tenant.userId,
      forceRetry: true,
      overrideCustom: true,
      ipAddress,
      throwIfUnconfigured: true,
      throwOnError: true,
    });
  }

  async upsertConnection(
    tenant: AuthenticatedOrganization,
    input: UpsertCrmConnectionInput,
    ipAddress?: string,
  ) {
    const env = getEnv();
    const sandboxMode = Boolean(input.sandboxMode);
    const cleanBaseUrl = validateCustomerMatesBaseUrl(
      input.baseUrl,
      env.CRM_ALLOW_PRIVATE_URLS,
      sandboxMode,
    );
    const platformMeta = await this.getPlatformMetadata();

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.crmConnection.findFirst({
        where: { organizationId: tenant.organizationId },
      });

      const apiKeyPlain = input.apiKey?.trim();
      if (
        (!existing || !existing.apiKeyEncrypted) &&
        (!apiKeyPlain || apiKeyPlain.length < 8)
      ) {
        throw new BadRequestException(
          "apiKey (minimum 8 characters) is required when configuring a custom CustomerMates connection.",
        );
      }

      const apiKeyEncrypted = apiKeyPlain
        ? encryptCrmSecret(apiKeyPlain)
        : existing!.apiKeyEncrypted!;
      const apiKeyLast4 = apiKeyPlain
        ? maskSecretTail(apiKeyPlain)
        : existing!.apiKeyLast4!;

      let webhookSecretEncrypted = existing?.webhookSecretEncrypted ?? null;
      if (input.webhookSecret !== undefined) {
        if (input.webhookSecret === null || input.webhookSecret.trim().length === 0) {
          webhookSecretEncrypted = null;
        } else {
          webhookSecretEncrypted = encryptCrmSecret(input.webhookSecret.trim());
        }
      }

      const saved = existing
        ? await tx.crmConnection.update({
            where: { id: existing.id },
            data: {
              connectionMode: CrmConnectionMode.CUSTOM_OVERRIDE,
              provisioningStatus: CrmProvisioningStatus.PROVISIONED,
              baseUrl: cleanBaseUrl,
              workspaceId:
                input.workspaceId !== undefined
                  ? input.workspaceId?.trim() || null
                  : existing.workspaceId,
              usesPlatformApiKey: false,
              apiKeyEncrypted,
              apiKeyLast4,
              webhookSecretEncrypted,
              isEnabled: input.isEnabled ?? existing.isEnabled,
              sandboxMode:
                input.sandboxMode !== undefined
                  ? input.sandboxMode
                  : existing.sandboxMode,
              lastProvisionError: null,
              updatedByUserId: tenant.userId,
            },
          })
        : await tx.crmConnection.create({
            data: {
              organizationId: tenant.organizationId,
              provider: CrmProvider.CUSTOMERMATES,
              connectionMode: CrmConnectionMode.CUSTOM_OVERRIDE,
              provisioningStatus: CrmProvisioningStatus.PROVISIONED,
              baseUrl: cleanBaseUrl,
              workspaceId: input.workspaceId?.trim() || null,
              usesPlatformApiKey: false,
              apiKeyEncrypted,
              apiKeyLast4,
              webhookSecretEncrypted,
              isEnabled: input.isEnabled ?? true,
              sandboxMode,
              provisionedAt: new Date(),
              createdByUserId: tenant.userId,
              updatedByUserId: tenant.userId,
            },
          });

      await tx.auditLog.create({
        data: {
          organizationId: tenant.organizationId,
          actorUserId: tenant.userId,
          action: "crm.connection.updated",
          resourceType: "CrmConnection",
          resourceId: saved.id,
          metadata: {
            connectionMode: saved.connectionMode,
            baseUrl: saved.baseUrl,
            workspaceId: saved.workspaceId,
            isEnabled: saved.isEnabled,
            sandboxMode: saved.sandboxMode,
            rotatedApiKey: Boolean(apiKeyPlain),
            hasWebhookSecret: Boolean(saved.webhookSecretEncrypted),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.serializeConnection(tenant.organizationId, saved, platformMeta);
    });
  }

  async testConnection(tenant: AuthenticatedOrganization, ipAddress?: string) {
    let ctx: CustomerMatesConnectionContext;
    try {
      ctx = await this.resolveActiveConnection(tenant.organizationId, true);
    } catch (error) {
      const conn = await this.prismaService.raw.crmConnection.findFirst({
        where: { organizationId: tenant.organizationId },
      });
      const runtime = this.platformCrmService
        ? await this.platformCrmService.resolveEffectiveRuntimeConfig()
        : null;
      if (
        conn &&
        conn.connectionMode === CrmConnectionMode.PLATFORM_MANAGED &&
        runtime?.configured &&
        runtime.baseUrl &&
        runtime.apiKey
      ) {
        ctx = {
          organizationId: tenant.organizationId,
          baseUrl: runtime.baseUrl,
          workspaceId: conn.workspaceId ?? conn.externalWorkspaceSlug,
          apiKey: runtime.apiKey,
          sandboxMode: runtime.defaultSandboxMode,
        };
      } else {
        throw error;
      }
    }
    const probe = await this.customerMatesClient.pingWorkspace(ctx);
    const platformMeta = await this.getPlatformMetadata();

    const updated = await this.prismaService.raw.$transaction(async (tx) => {
      const conn = await tx.crmConnection.findFirst({
        where: { organizationId: tenant.organizationId },
      });
      if (!conn) {
        throw new NotFoundException("CustomerMates connection not found.");
      }

      const saved = await tx.crmConnection.update({
        where: { id: conn.id },
        data: {
          lastTestedAt: new Date(),
          lastTestStatus: probe.reachable ? "ok" : "error",
          lastTestMessage: probe.detail.slice(0, 500),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: tenant.organizationId,
          actorUserId: tenant.userId,
          action: "crm.connection.tested",
          resourceType: "CrmConnection",
          resourceId: saved.id,
          metadata: {
            reachable: probe.reachable,
            mode: probe.mode,
            detail: probe.detail,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return saved;
    });

    return {
      ...probe,
      connection: this.serializeConnection(
        tenant.organizationId,
        updated,
        platformMeta,
      ),
    };
  }

  async deleteConnection(tenant: AuthenticatedOrganization, ipAddress?: string) {
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.crmConnection.findFirst({
        where: { organizationId: tenant.organizationId },
      });
      if (!existing) {
        throw new NotFoundException("CustomerMates connection not configured.");
      }

      await tx.crmConnection.delete({ where: { id: existing.id } });

      await tx.auditLog.create({
        data: {
          organizationId: tenant.organizationId,
          actorUserId: tenant.userId,
          action: "crm.connection.deleted",
          resourceType: "CrmConnection",
          resourceId: existing.id,
          ipAddress: ipAddress ?? null,
        },
      });

      return { deleted: true, organizationId: tenant.organizationId };
    });
  }

  async resolveActiveConnection(
    organizationId: string,
    allowDisabled = false,
  ): Promise<CustomerMatesConnectionContext> {
    const conn = await this.prismaService.raw.crmConnection.findFirst({
      where: { organizationId },
    });

    if (!conn) {
      throw new PreconditionFailedException(
        "CustomerMates CRM workspace is not provisioned for this organization. Call POST /api/v1/crm/provision or configure /api/v1/crm/connection first.",
      );
    }

    if (conn.connectionMode === CrmConnectionMode.PLATFORM_MANAGED) {
      if (
        conn.provisioningStatus === CrmProvisioningStatus.FAILED ||
        conn.provisioningStatus === CrmProvisioningStatus.NOT_PROVISIONED ||
        (conn.provisioningStatus === CrmProvisioningStatus.PENDING &&
          !conn.workspaceId)
      ) {
        throw new PreconditionFailedException(
          `CustomerMates workspace provisioning is ${conn.provisioningStatus.toLowerCase()}. Retry POST /api/v1/crm/provision to activate.`,
        );
      }
    }

    if (!allowDisabled && !conn.isEnabled) {
      throw new PreconditionFailedException(
        "CustomerMates CRM integration is currently disabled for this organization.",
      );
    }

    if (conn.connectionMode === CrmConnectionMode.PLATFORM_MANAGED) {
      const runtime = this.platformCrmService
        ? await this.platformCrmService.resolveEffectiveRuntimeConfig()
        : null;

      if (!allowDisabled && runtime && !runtime.isEnabled) {
        throw new PreconditionFailedException(
          "Single-instance CustomerMates CRM is currently disabled at the platform level.",
        );
      }

      const resolvedBaseUrl =
        runtime?.baseUrl ??
        (conn.sandboxMode ? SANDBOX_CUSTOMERMATES_BASE_URL : conn.baseUrl);
      const apiKey =
        !conn.usesPlatformApiKey && conn.apiKeyEncrypted
          ? decryptCrmSecret(conn.apiKeyEncrypted)
          : runtime?.apiKey ??
            (conn.apiKeyEncrypted ? decryptCrmSecret(conn.apiKeyEncrypted) : null);

      if (!apiKey) {
        throw new PreconditionFailedException(
          "Platform CustomerMates API key is not configured.",
        );
      }

      return {
        organizationId,
        baseUrl: resolvedBaseUrl,
        workspaceId: conn.workspaceId ?? conn.externalWorkspaceSlug,
        apiKey,
        sandboxMode: runtime?.defaultSandboxMode ?? conn.sandboxMode,
      };
    }

    if (!conn.apiKeyEncrypted) {
      throw new PreconditionFailedException(
        "CustomerMates API key is missing for this organization.",
      );
    }

    const apiKey = decryptCrmSecret(conn.apiKeyEncrypted);

    return {
      organizationId,
      baseUrl: conn.baseUrl,
      workspaceId: conn.workspaceId,
      apiKey,
      sandboxMode: conn.sandboxMode,
    };
  }
}
