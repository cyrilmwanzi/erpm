import {
  BadRequestException,
  Inject,
  Injectable,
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
import {
  decryptCrmSecret,
  encryptCrmSecret,
  maskSecretTail,
  validateCustomerMatesBaseUrl,
} from "./crm-security.utils.js";
import { CustomerMatesClient } from "./customermates.client.js";

export const SANDBOX_CUSTOMERMATES_BASE_URL = "https://sandbox.customermates.local";

export interface UpsertPlatformCrmConfigInput {
  isEnabled?: boolean;
  autoProvisionOnOrgCreate?: boolean;
  baseUrl?: string | null;
  provisioningApiKey?: string | null;
  webhookSecret?: string | null;
  defaultSandboxMode?: boolean;
  workspaceSlugPrefix?: string;
}

export interface EffectivePlatformCrmRuntimeConfig {
  configured: boolean;
  source: "database" | "environment" | "unconfigured";
  isEnabled: boolean;
  autoProvisionOnOrgCreate: boolean;
  baseUrl: string | null;
  apiKey: string | null;
  apiKeyLast4: string | null;
  webhookSecret: string | null;
  defaultSandboxMode: boolean;
  workspaceSlugPrefix: string;
}

@Injectable()
export class PlatformCrmService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(CustomerMatesClient)
    private readonly customerMatesClient: CustomerMatesClient,
  ) {}

  private normalizePrefix(raw?: string | null): string {
    const clean = (raw ?? "scace-")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+/, "");
    return clean.length > 0 ? clean.slice(0, 24) : "scace-";
  }

  private async findDbConfigRow() {
    const delegate = (
      this.prismaService.raw as unknown as {
        platformCrmConfig?: {
          findUnique?: (args: { where: { id: string } }) => Promise<{
            id: string;
            provider: CrmProvider;
            isEnabled: boolean;
            autoProvisionOnOrgCreate: boolean;
            baseUrl: string | null;
            provisioningApiKeyEncrypted: string | null;
            provisioningApiKeyLast4: string | null;
            webhookSecretEncrypted: string | null;
            defaultSandboxMode: boolean;
            workspaceSlugPrefix: string;
            lastTestedAt: Date | null;
            lastTestStatus: string | null;
            lastTestMessage: string | null;
            updatedByUserId: string | null;
            createdAt: Date;
            updatedAt: Date;
          } | null>;
        };
      }
    ).platformCrmConfig;

    if (!delegate || typeof delegate.findUnique !== "function") {
      return null;
    }
    return delegate.findUnique({ where: { id: "default" } });
  }

  async resolveEffectiveRuntimeConfig(): Promise<EffectivePlatformCrmRuntimeConfig> {
    const env = getEnv();
    const row = await this.findDbConfigRow();

    const envSandbox = env.CUSTOMERMATES_SANDBOX_MODE;
    const envBaseUrl =
      env.CUSTOMERMATES_BASE_URL ??
      (envSandbox ? SANDBOX_CUSTOMERMATES_BASE_URL : null);
    const envApiKey = env.CUSTOMERMATES_PROVISIONING_API_KEY;
    const envWebhookSecret = env.CUSTOMERMATES_WEBHOOK_SECRET;
    const envPrefix = this.normalizePrefix(env.CUSTOMERMATES_WORKSPACE_SLUG_PREFIX);

    if (row) {
      const defaultSandboxMode = row.defaultSandboxMode;
      const baseUrl =
        row.baseUrl ??
        env.CUSTOMERMATES_BASE_URL ??
        (defaultSandboxMode ? SANDBOX_CUSTOMERMATES_BASE_URL : null);
      const apiKey = row.provisioningApiKeyEncrypted
        ? decryptCrmSecret(row.provisioningApiKeyEncrypted)
        : envApiKey;
      const webhookSecret = row.webhookSecretEncrypted
        ? decryptCrmSecret(row.webhookSecretEncrypted)
        : envWebhookSecret;
      const configured = Boolean(baseUrl && (defaultSandboxMode || apiKey));

      return {
        configured,
        source: "database",
        isEnabled: row.isEnabled && configured,
        autoProvisionOnOrgCreate: row.autoProvisionOnOrgCreate,
        baseUrl,
        apiKey: apiKey ?? (defaultSandboxMode ? "sandbox-platform-key" : null),
        apiKeyLast4:
          row.provisioningApiKeyLast4 ??
          (apiKey ? maskSecretTail(apiKey) : null),
        webhookSecret: webhookSecret ?? null,
        defaultSandboxMode,
        workspaceSlugPrefix: this.normalizePrefix(
          row.workspaceSlugPrefix || envPrefix,
        ),
      };
    }

    const envConfigured = Boolean(envBaseUrl && (envSandbox || envApiKey));
    if (envConfigured) {
      return {
        configured: true,
        source: "environment",
        isEnabled: true,
        autoProvisionOnOrgCreate: env.CUSTOMERMATES_AUTO_PROVISION,
        baseUrl: envBaseUrl,
        apiKey: envApiKey ?? (envSandbox ? "sandbox-platform-key" : null),
        apiKeyLast4: envApiKey ? maskSecretTail(envApiKey) : null,
        webhookSecret: envWebhookSecret ?? null,
        defaultSandboxMode: envSandbox,
        workspaceSlugPrefix: envPrefix,
      };
    }

    return {
      configured: false,
      source: "unconfigured",
      isEnabled: false,
      autoProvisionOnOrgCreate: env.CUSTOMERMATES_AUTO_PROVISION,
      baseUrl: null,
      apiKey: null,
      apiKeyLast4: null,
      webhookSecret: null,
      defaultSandboxMode: envSandbox,
      workspaceSlugPrefix: envPrefix,
    };
  }

  async getPlatformConfigStatus() {
    const [runtime, row, totalOrganizations, grouped] = await Promise.all([
      this.resolveEffectiveRuntimeConfig(),
      this.findDbConfigRow(),
      this.prismaService.raw.organization?.count
        ? this.prismaService.raw.organization.count()
        : Promise.resolve(0),
      this.prismaService.raw.crmConnection?.groupBy
        ? this.prismaService.raw.crmConnection.groupBy({
            by: ["connectionMode", "provisioningStatus"],
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    let provisionedManagedCount = 0;
    let pendingManagedCount = 0;
    let failedManagedCount = 0;
    let customOverrideCount = 0;

    for (const entry of grouped) {
      if (entry.connectionMode === CrmConnectionMode.CUSTOM_OVERRIDE) {
        customOverrideCount += entry._count._all;
      } else if (entry.provisioningStatus === CrmProvisioningStatus.PROVISIONED) {
        provisionedManagedCount += entry._count._all;
      } else if (entry.provisioningStatus === CrmProvisioningStatus.PENDING) {
        pendingManagedCount += entry._count._all;
      } else if (entry.provisioningStatus === CrmProvisioningStatus.FAILED) {
        failedManagedCount += entry._count._all;
      }
    }

    const connectedCount =
      provisionedManagedCount + pendingManagedCount + failedManagedCount + customOverrideCount;
    const unprovisionedCount = Math.max(0, totalOrganizations - connectedCount);

    return {
      configured: runtime.configured,
      source: runtime.source,
      provider: CrmProvider.CUSTOMERMATES,
      isEnabled: runtime.isEnabled,
      autoProvisionOnOrgCreate: runtime.autoProvisionOnOrgCreate,
      baseUrl: runtime.baseUrl,
      hasProvisioningApiKey: Boolean(runtime.apiKey && runtime.apiKeyLast4),
      provisioningApiKeyMasked: runtime.apiKeyLast4
        ? `****${runtime.apiKeyLast4}`
        : null,
      hasWebhookSecret: Boolean(runtime.webhookSecret),
      defaultSandboxMode: runtime.defaultSandboxMode,
      workspaceSlugPrefix: runtime.workspaceSlugPrefix,
      lastTestedAt: row?.lastTestedAt ?? null,
      lastTestStatus: row?.lastTestStatus ?? null,
      lastTestMessage: row?.lastTestMessage ?? null,
      updatedAt: row?.updatedAt ?? null,
      stats: {
        totalOrganizations,
        provisionedManagedCount,
        pendingManagedCount,
        failedManagedCount,
        customOverrideCount,
        unprovisionedCount,
      },
    };
  }

  async upsertPlatformConfig(
    input: UpsertPlatformCrmConfigInput,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const env = getEnv();
    const existing = await this.findDbConfigRow();

    const defaultSandboxMode =
      input.defaultSandboxMode ??
      existing?.defaultSandboxMode ??
      env.CUSTOMERMATES_SANDBOX_MODE;

    const rawBaseUrl =
      input.baseUrl !== undefined
        ? input.baseUrl
        : existing?.baseUrl ?? env.CUSTOMERMATES_BASE_URL;

    let cleanBaseUrl: string | null = null;
    if (rawBaseUrl && rawBaseUrl.trim().length > 0) {
      cleanBaseUrl = validateCustomerMatesBaseUrl(
        rawBaseUrl,
        env.CRM_ALLOW_PRIVATE_URLS,
        defaultSandboxMode,
      );
    } else if (defaultSandboxMode) {
      cleanBaseUrl = SANDBOX_CUSTOMERMATES_BASE_URL;
    }

    const isEnabled =
      input.isEnabled ?? existing?.isEnabled ?? Boolean(cleanBaseUrl);

    if (isEnabled && !cleanBaseUrl && !defaultSandboxMode) {
      throw new BadRequestException(
        "baseUrl is required when enabling platform CustomerMates configuration.",
      );
    }

    let apiKeyEncrypted = existing?.provisioningApiKeyEncrypted ?? null;
    let apiKeyLast4 = existing?.provisioningApiKeyLast4 ?? null;
    if (input.provisioningApiKey !== undefined) {
      if (
        input.provisioningApiKey === null ||
        input.provisioningApiKey.trim().length === 0
      ) {
        apiKeyEncrypted = null;
        apiKeyLast4 = null;
      } else {
        const cleanKey = input.provisioningApiKey.trim();
        apiKeyEncrypted = encryptCrmSecret(cleanKey);
        apiKeyLast4 = maskSecretTail(cleanKey);
      }
    }

    if (
      isEnabled &&
      !defaultSandboxMode &&
      !apiKeyEncrypted &&
      !env.CUSTOMERMATES_PROVISIONING_API_KEY
    ) {
      throw new BadRequestException(
        "provisioningApiKey is required when enabling live platform CustomerMates mode.",
      );
    }

    let webhookSecretEncrypted = existing?.webhookSecretEncrypted ?? null;
    if (input.webhookSecret !== undefined) {
      if (
        input.webhookSecret === null ||
        input.webhookSecret.trim().length === 0
      ) {
        webhookSecretEncrypted = null;
      } else {
        webhookSecretEncrypted = encryptCrmSecret(input.webhookSecret.trim());
      }
    }

    const prefix = this.normalizePrefix(
      input.workspaceSlugPrefix ??
        existing?.workspaceSlugPrefix ??
        env.CUSTOMERMATES_WORKSPACE_SLUG_PREFIX,
    );

    const autoProvisionOnOrgCreate =
      input.autoProvisionOnOrgCreate ??
      existing?.autoProvisionOnOrgCreate ??
      env.CUSTOMERMATES_AUTO_PROVISION;

    await this.prismaService.raw.$transaction(async (tx) => {
      await tx.platformCrmConfig.upsert({
        where: { id: "default" },
        create: {
          id: "default",
          provider: CrmProvider.CUSTOMERMATES,
          isEnabled,
          autoProvisionOnOrgCreate,
          baseUrl: cleanBaseUrl,
          provisioningApiKeyEncrypted: apiKeyEncrypted,
          provisioningApiKeyLast4: apiKeyLast4,
          webhookSecretEncrypted,
          defaultSandboxMode,
          workspaceSlugPrefix: prefix,
          updatedByUserId: actorUserId,
        },
        update: {
          isEnabled,
          autoProvisionOnOrgCreate,
          baseUrl: cleanBaseUrl,
          provisioningApiKeyEncrypted: apiKeyEncrypted,
          provisioningApiKeyLast4: apiKeyLast4,
          webhookSecretEncrypted,
          defaultSandboxMode,
          workspaceSlugPrefix: prefix,
          updatedByUserId: actorUserId,
        },
      });

      const billingAuditDelegate = (
        tx as unknown as {
          platformBillingAuditLog?: {
            create?: (args: { data: Prisma.PlatformBillingAuditLogUncheckedCreateInput }) => Promise<unknown>;
          };
        }
      ).platformBillingAuditLog;

      if (billingAuditDelegate && typeof billingAuditDelegate.create === "function") {
        await billingAuditDelegate.create({
          data: {
            actorUserId,
            action: "platform.crm.config.updated",
            resourceType: "PlatformCrmConfig",
            resourceId: "default",
            metadata: {
              isEnabled,
              autoProvisionOnOrgCreate,
              baseUrl: cleanBaseUrl,
              defaultSandboxMode,
              workspaceSlugPrefix: prefix,
              rotatedApiKey: Boolean(input.provisioningApiKey),
              hasWebhookSecret: Boolean(webhookSecretEncrypted),
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });
      }
    });

    return this.getPlatformConfigStatus();
  }

  async testPlatformConnection(actorUserId?: string) {
    const runtime = await this.resolveEffectiveRuntimeConfig();
    if (!runtime.configured || !runtime.baseUrl || !runtime.apiKey) {
      throw new PreconditionFailedException(
        "Single-instance CustomerMates is not configured yet. Set CUSTOMERMATES_BASE_URL + CUSTOMERMATES_PROVISIONING_API_KEY or configure PUT /api/v1/system/crm first.",
      );
    }

    const probe = await this.customerMatesClient.pingWorkspace({
      organizationId: "platform-default",
      baseUrl: runtime.baseUrl,
      workspaceId: null,
      apiKey: runtime.apiKey,
      sandboxMode: runtime.defaultSandboxMode,
    });

    const existingRow = await this.findDbConfigRow();
    if (existingRow) {
      await this.prismaService.raw.platformCrmConfig.update({
        where: { id: "default" },
        data: {
          lastTestedAt: new Date(),
          lastTestStatus: probe.reachable ? "ok" : "error",
          lastTestMessage: probe.detail.slice(0, 500),
          ...(actorUserId ? { updatedByUserId: actorUserId } : {}),
        },
      });
    }

    return {
      ...probe,
      source: runtime.source,
      baseUrl: runtime.baseUrl,
      config: await this.getPlatformConfigStatus(),
    };
  }
}
