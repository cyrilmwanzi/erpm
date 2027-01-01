import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import {
  KraEnvironment,
  KraFailureMode,
  KraProviderType,
  KraSubmissionStatus,
} from "@scace/db";
import { getEnv } from "../config/env.js";
import { PrismaService } from "../database/prisma.service.js";
import { KraPlatformService } from "./kra-platform.service.js";
import { KraProviderRegistry } from "./kra-provider.registry.js";
import type { KraAdapterContext } from "./kra-provider.types.js";
import {
  decryptKraSecret,
  encryptKraSecret,
  extractSecretLastFour,
  maskSecretLastFour,
  normalizeAndValidateKraPin,
  normalizeBranchId,
  validateKraEndpointUrl,
} from "./kra-security.utils.js";

export interface UpsertOrgKraConfigInput {
  isEnabled?: boolean;
  provider?: KraProviderType;
  environment?: KraEnvironment;
  failureMode?: KraFailureMode;
  autoSyncItems?: boolean;
  autoSyncStock?: boolean;
  kraPin?: string | null;
  taxpayerName?: string | null;
  defaultBranchId?: string;
  deviceSerialNumber?: string | null;
  cmcKey?: string | null;
  apiKey?: string | null;
  apiSecret?: string | null;
  customEndpointUrl?: string | null;
  customWebhookSecret?: string | null;
}

export interface UpsertKraBranchInput {
  locationId?: string | null;
  branchId: string;
  branchName?: string | null;
  deviceSerialNumber?: string | null;
  cmcKey?: string | null;
}

@Injectable()
export class KraConfigService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(KraPlatformService)
    private readonly platformService: KraPlatformService,
    @Inject(KraProviderRegistry)
    private readonly providerRegistry: KraProviderRegistry,
  ) {}

  private sanitizeConfig(
    config: NonNullable<
      Awaited<
        ReturnType<PrismaService["raw"]["kraConfiguration"]["findUnique"]>
      >
    > | null,
  ) {
    if (!config) return null;
    return {
      id: config.id,
      organizationId: config.organizationId,
      isEnabled: config.isEnabled,
      provider: config.provider,
      environment: config.environment,
      failureMode: config.failureMode,
      autoSyncItems: config.autoSyncItems,
      autoSyncStock: config.autoSyncStock,
      kraPin: config.kraPin,
      taxpayerName: config.taxpayerName,
      defaultBranchId: config.defaultBranchId,
      deviceSerialNumber: config.deviceSerialNumber,
      hasCmcKey: Boolean(config.cmcKeyEncrypted),
      maskedCmcKey: maskSecretLastFour(config.cmcKeyLastFour),
      hasApiKey: Boolean(config.apiKeyEncrypted),
      maskedApiKey: maskSecretLastFour(config.apiKeyLastFour),
      hasApiSecret: Boolean(config.apiSecretEncrypted),
      maskedApiSecret: maskSecretLastFour(config.apiSecretLastFour),
      customEndpointUrl: config.customEndpointUrl,
      hasCustomWebhookSecret: Boolean(config.customWebhookSecretEncrypted),
      maskedCustomWebhookSecret: maskSecretLastFour(
        config.customWebhookSecretLastFour,
      ),
      lastInitializedAt: config.lastInitializedAt,
      lastConnectionTestAt: config.lastConnectionTestAt,
      lastConnectionStatus: config.lastConnectionStatus,
      lastConnectionError: config.lastConnectionError,
      createdAt: config.createdAt,
      updatedAt: config.updatedAt,
    };
  }

  async getOrganizationKraStatus(organizationId: string) {
    const [entitlement, config, branches, countsRaw] = await Promise.all([
      this.platformService.resolveOrganizationEntitlement(organizationId),
      this.prismaService.raw.kraConfiguration.findUnique({
        where: { organizationId },
      }),
      this.prismaService.raw.kraBranchUnit.findMany({
        where: { organizationId },
        orderBy: [{ branchId: "asc" }],
        include: {
          location: {
            select: { id: true, name: true, code: true, type: true },
          },
        },
      }),
      this.prismaService.raw.kraComplianceSubmission.groupBy({
        by: ["status"],
        where: { organizationId },
        _count: { _all: true },
      }),
    ]);

    const stats = {
      fiscalized: 0,
      pending: 0,
      failed: 0,
      total: 0,
    };
    for (const row of countsRaw) {
      stats.total += row._count._all;
      if (row.status === KraSubmissionStatus.FISCALIZED) {
        stats.fiscalized += row._count._all;
      } else if (
        row.status === KraSubmissionStatus.PENDING ||
        row.status === KraSubmissionStatus.QUEUED ||
        row.status === KraSubmissionStatus.SUBMITTING
      ) {
        stats.pending += row._count._all;
      } else if (
        row.status === KraSubmissionStatus.FAILED_RETRYABLE ||
        row.status === KraSubmissionStatus.FAILED_PERMANENT
      ) {
        stats.failed += row._count._all;
      }
    }

    return {
      entitlement,
      config: this.sanitizeConfig(config),
      branches: branches.map((b) => ({
        id: b.id,
        locationId: b.locationId,
        locationName: b.location?.name ?? null,
        locationCode: b.location?.code ?? null,
        branchId: b.branchId,
        branchName: b.branchName,
        deviceSerialNumber: b.deviceSerialNumber,
        sdcId: b.sdcId,
        mrcNo: b.mrcNo,
        hasCmcKey: Boolean(b.cmcKeyEncrypted),
        maskedCmcKey: maskSecretLastFour(b.cmcKeyLastFour),
        lastInvoiceSequence: b.lastInvoiceSequence,
        lastReceiptSequence: b.lastReceiptSequence,
        isInitialized: b.isInitialized,
        lastInitializedAt: b.lastInitializedAt,
      })),
      stats,
    };
  }

  async upsertOrganizationConfig(
    organizationId: string,
    input: UpsertOrgKraConfigInput,
    actorUserId: string,
  ) {
    const env = getEnv();
    const entitlement =
      await this.platformService.resolveOrganizationEntitlement(organizationId);
    const existing = await this.prismaService.raw.kraConfiguration.findUnique({
      where: { organizationId },
    });

    const nextEnabled =
      input.isEnabled !== undefined ? input.isEnabled : (existing?.isEnabled ?? false);

    if (nextEnabled && !entitlement.platformAllowed) {
      throw new ForbiddenException(
        entitlement.reason ??
          "KRA compliance is not enabled for this organization. Ask a system administrator to allow it.",
      );
    }

    const nextProvider =
      input.provider ?? existing?.provider ?? entitlement.defaultProvider;
    if (!entitlement.allowedProviders.includes(nextProvider)) {
      throw new BadRequestException(
        `Provider ${nextProvider} is not enabled by platform administrators.`,
      );
    }
    if (
      nextProvider === KraProviderType.CUSTOM_REST &&
      !entitlement.allowOrgCustomRest
    ) {
      throw new BadRequestException(
        "Custom REST adapter configuration is disabled by platform administrators.",
      );
    }

    const nextEnv =
      input.environment ?? existing?.environment ?? entitlement.defaultEnvironment;

    let nextKraPin = existing?.kraPin ?? null;
    if (input.kraPin !== undefined) {
      nextKraPin =
        input.kraPin && input.kraPin.trim().length > 0
          ? normalizeAndValidateKraPin(input.kraPin)
          : null;
    }

    if (nextEnabled && !nextKraPin) {
      throw new BadRequestException(
        "Enabling KRA compliance requires a valid organization KRA PIN.",
      );
    }

    const nextBranchId = normalizeBranchId(
      input.defaultBranchId ?? existing?.defaultBranchId ?? "00",
    );

    let nextCustomUrl = existing?.customEndpointUrl ?? null;
    if (input.customEndpointUrl !== undefined) {
      nextCustomUrl =
        input.customEndpointUrl && input.customEndpointUrl.trim().length > 0
          ? validateKraEndpointUrl(
              input.customEndpointUrl,
              env.KRA_ALLOW_PRIVATE_URLS,
              nextEnv === KraEnvironment.PRODUCTION,
            )
          : null;
    }

    const resolveSecret = (
      incoming: string | null | undefined,
      prevEncrypted: string | null | undefined,
      prevLastFour: string | null | undefined,
    ) => {
      if (incoming === undefined) {
        return {
          encrypted: prevEncrypted ?? null,
          lastFour: prevLastFour ?? null,
        };
      }
      if (incoming === null || incoming.trim().length === 0) {
        return { encrypted: null, lastFour: null };
      }
      const trimmed = incoming.trim();
      return {
        encrypted: encryptKraSecret(trimmed),
        lastFour: extractSecretLastFour(trimmed),
      };
    };

    const cmc = resolveSecret(
      input.cmcKey,
      existing?.cmcKeyEncrypted,
      existing?.cmcKeyLastFour,
    );
    const apiKey = resolveSecret(
      input.apiKey,
      existing?.apiKeyEncrypted,
      existing?.apiKeyLastFour,
    );
    const apiSecret = resolveSecret(
      input.apiSecret,
      existing?.apiSecretEncrypted,
      existing?.apiSecretLastFour,
    );
    const customWebhookSecret = resolveSecret(
      input.customWebhookSecret,
      existing?.customWebhookSecretEncrypted,
      existing?.customWebhookSecretLastFour,
    );

    if (
      nextEnabled &&
      nextProvider === KraProviderType.CUSTOM_REST &&
      nextEnv === KraEnvironment.PRODUCTION &&
      !nextCustomUrl
    ) {
      throw new BadRequestException(
        "Production Custom REST compliance requires an endpoint URL.",
      );
    }

    const saved = await this.prismaService.raw.kraConfiguration.upsert({
      where: { organizationId },
      create: {
        organizationId,
        isEnabled: nextEnabled,
        provider: nextProvider,
        environment: nextEnv,
        failureMode: input.failureMode ?? KraFailureMode.ASYNC_RETRY,
        autoSyncItems: input.autoSyncItems ?? true,
        autoSyncStock: input.autoSyncStock ?? true,
        kraPin: nextKraPin,
        taxpayerName:
          input.taxpayerName !== undefined
            ? input.taxpayerName?.trim() || null
            : null,
        defaultBranchId: nextBranchId,
        deviceSerialNumber:
          input.deviceSerialNumber !== undefined
            ? input.deviceSerialNumber?.trim() || null
            : null,
        cmcKeyEncrypted: cmc.encrypted,
        cmcKeyLastFour: cmc.lastFour,
        apiKeyEncrypted: apiKey.encrypted,
        apiKeyLastFour: apiKey.lastFour,
        apiSecretEncrypted: apiSecret.encrypted,
        apiSecretLastFour: apiSecret.lastFour,
        customEndpointUrl: nextCustomUrl,
        customWebhookSecretEncrypted: customWebhookSecret.encrypted,
        customWebhookSecretLastFour: customWebhookSecret.lastFour,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
      },
      update: {
        isEnabled: nextEnabled,
        provider: nextProvider,
        environment: nextEnv,
        failureMode: input.failureMode ?? existing?.failureMode,
        autoSyncItems: input.autoSyncItems ?? existing?.autoSyncItems,
        autoSyncStock: input.autoSyncStock ?? existing?.autoSyncStock,
        kraPin: nextKraPin,
        taxpayerName:
          input.taxpayerName !== undefined
            ? input.taxpayerName?.trim() || null
            : existing?.taxpayerName,
        defaultBranchId: nextBranchId,
        deviceSerialNumber:
          input.deviceSerialNumber !== undefined
            ? input.deviceSerialNumber?.trim() || null
            : existing?.deviceSerialNumber,
        cmcKeyEncrypted: cmc.encrypted,
        cmcKeyLastFour: cmc.lastFour,
        apiKeyEncrypted: apiKey.encrypted,
        apiKeyLastFour: apiKey.lastFour,
        apiSecretEncrypted: apiSecret.encrypted,
        apiSecretLastFour: apiSecret.lastFour,
        customEndpointUrl: nextCustomUrl,
        customWebhookSecretEncrypted: customWebhookSecret.encrypted,
        customWebhookSecretLastFour: customWebhookSecret.lastFour,
        updatedByUserId: actorUserId,
      },
    });

    await this.prismaService.raw.kraBranchUnit.upsert({
      where: {
        organizationId_branchId: {
          organizationId,
          branchId: nextBranchId,
        },
      },
      create: {
        organizationId,
        kraConfigurationId: saved.id,
        branchId: nextBranchId,
        branchName: "Head Office",
        deviceSerialNumber: saved.deviceSerialNumber,
      },
      update: {
        ...(saved.deviceSerialNumber
          ? { deviceSerialNumber: saved.deviceSerialNumber }
          : {}),
      },
    });

    return this.getOrganizationKraStatus(organizationId);
  }

  async upsertBranches(
    organizationId: string,
    branches: UpsertKraBranchInput[],
  ) {
    const config = await this.prismaService.raw.kraConfiguration.findUnique({
      where: { organizationId },
    });
    if (!config) {
      throw new BadRequestException(
        "Save your KRA organization configuration before mapping branches.",
      );
    }

    for (const item of branches) {
      const branchId = normalizeBranchId(item.branchId);
      if (item.locationId) {
        const loc = await this.prismaService.raw.location.findFirst({
          where: { id: item.locationId, organizationId },
          select: { id: true },
        });
        if (!loc) {
          throw new BadRequestException(
            `Location ${item.locationId} does not belong to this organization.`,
          );
        }
      }

      const existingByBranch =
        await this.prismaService.raw.kraBranchUnit.findUnique({
          where: {
            organizationId_branchId: { organizationId, branchId },
          },
        });

      let cmcEncrypted = existingByBranch?.cmcKeyEncrypted ?? null;
      let cmcLastFour = existingByBranch?.cmcKeyLastFour ?? null;
      if (item.cmcKey !== undefined) {
        if (item.cmcKey && item.cmcKey.trim().length > 0) {
          const trimmed = item.cmcKey.trim();
          cmcEncrypted = encryptKraSecret(trimmed);
          cmcLastFour = extractSecretLastFour(trimmed);
        } else {
          cmcEncrypted = null;
          cmcLastFour = null;
        }
      }

      await this.prismaService.raw.kraBranchUnit.upsert({
        where: {
          organizationId_branchId: { organizationId, branchId },
        },
        create: {
          organizationId,
          kraConfigurationId: config.id,
          locationId: item.locationId ?? null,
          branchId,
          branchName: item.branchName?.trim() || null,
          deviceSerialNumber: item.deviceSerialNumber?.trim() || null,
          cmcKeyEncrypted: cmcEncrypted,
          cmcKeyLastFour: cmcLastFour,
        },
        update: {
          locationId:
            item.locationId !== undefined ? item.locationId : undefined,
          branchName:
            item.branchName !== undefined
              ? item.branchName?.trim() || null
              : undefined,
          deviceSerialNumber:
            item.deviceSerialNumber !== undefined
              ? item.deviceSerialNumber?.trim() || null
              : undefined,
          cmcKeyEncrypted: cmcEncrypted,
          cmcKeyLastFour: cmcLastFour,
        },
      });
    }

    return this.getOrganizationKraStatus(organizationId);
  }

  async resolveBranchForLocation(
    organizationId: string,
    locationId?: string | null,
  ) {
    const config = await this.prismaService.raw.kraConfiguration.findUnique({
      where: { organizationId },
    });
    const fallbackBranchId = config?.defaultBranchId ?? "00";

    if (locationId) {
      const byLocation = await this.prismaService.raw.kraBranchUnit.findUnique({
        where: { organizationId_locationId: { organizationId, locationId } },
      });
      if (byLocation) {
        return byLocation;
      }
    }

    const byDefault = await this.prismaService.raw.kraBranchUnit.findUnique({
      where: {
        organizationId_branchId: {
          organizationId,
          branchId: fallbackBranchId,
        },
      },
    });
    if (byDefault) return byDefault;

    if (!config) return null;
    return this.prismaService.raw.kraBranchUnit.create({
      data: {
        organizationId,
        kraConfigurationId: config.id,
        branchId: fallbackBranchId,
        branchName: "Head Office",
        deviceSerialNumber: config.deviceSerialNumber,
      },
    });
  }

  async buildAdapterContext(
    organizationId: string,
    branchIdOverride?: string | null,
  ): Promise<{
    config: NonNullable<
      Awaited<
        ReturnType<PrismaService["raw"]["kraConfiguration"]["findUnique"]>
      >
    >;
    context: KraAdapterContext;
  }> {
    const env = getEnv();
    const [platformConfig, orgConfig, org] = await Promise.all([
      this.platformService.ensurePlatformConfig(),
      this.prismaService.raw.kraConfiguration.findUnique({
        where: { organizationId },
      }),
      this.prismaService.raw.organization.findUnique({
        where: { id: organizationId },
        select: { name: true },
      }),
    ]);

    if (!orgConfig) {
      throw new BadRequestException("KRA configuration has not been set up.");
    }
    if (!orgConfig.kraPin) {
      throw new BadRequestException("Organization KRA PIN is not configured.");
    }

    const branchId = normalizeBranchId(
      branchIdOverride ?? orgConfig.defaultBranchId,
    );
    const branchUnit = await this.prismaService.raw.kraBranchUnit.findUnique({
      where: { organizationId_branchId: { organizationId, branchId } },
    });

    const safeDecrypt = (cipher: string | null | undefined) => {
      if (!cipher) return null;
      try {
        return decryptKraSecret(cipher);
      } catch {
        return null;
      }
    };

    const orgApiKey = safeDecrypt(orgConfig.apiKeyEncrypted);
    const platformApiKey = safeDecrypt(platformConfig.platformApiKeyEncrypted);
    const envProviderKey =
      orgConfig.provider === KraProviderType.DIGITAX
        ? env.KRA_DIGITAX_PLATFORM_API_KEY
        : orgConfig.provider === KraProviderType.DIRECT_ETIMS
          ? env.KRA_ETIMS_API_KEY
          : null;

    const baseUrlOverride =
      orgConfig.provider === KraProviderType.DIRECT_ETIMS
        ? platformConfig.platformEtimsBaseUrl
        : orgConfig.provider === KraProviderType.DIGITAX
          ? platformConfig.platformDigitaxBaseUrl
          : platformConfig.platformCustomRestUrl;

    return {
      config: orgConfig,
      context: {
        organizationId,
        provider: orgConfig.provider,
        environment: orgConfig.environment,
        kraPin: orgConfig.kraPin,
        taxpayerName: orgConfig.taxpayerName ?? org?.name ?? "Taxpayer",
        branchId,
        deviceSerialNumber:
          branchUnit?.deviceSerialNumber ?? orgConfig.deviceSerialNumber ?? null,
        cmcKey:
          safeDecrypt(branchUnit?.cmcKeyEncrypted) ??
          safeDecrypt(orgConfig.cmcKeyEncrypted),
        apiKey: orgApiKey ?? platformApiKey ?? envProviderKey,
        apiSecret: safeDecrypt(orgConfig.apiSecretEncrypted),
        customEndpointUrl: orgConfig.customEndpointUrl,
        customWebhookSecret: safeDecrypt(
          orgConfig.customWebhookSecretEncrypted,
        ),
        baseUrlOverride,
        requestTimeoutMs: env.KRA_REQUEST_TIMEOUT_MS,
        allowPrivateUrls: env.KRA_ALLOW_PRIVATE_URLS,
      },
    };
  }

  async initializeAndTestConnection(
    organizationId: string,
    branchIdInput?: string,
  ) {
    const entitlement =
      await this.platformService.resolveOrganizationEntitlement(organizationId);
    if (!entitlement.platformAllowed) {
      throw new ForbiddenException(
        entitlement.reason ?? "KRA compliance is not permitted on this plan.",
      );
    }

    const { config, context } = await this.buildAdapterContext(
      organizationId,
      branchIdInput,
    );
    if (!entitlement.allowedProviders.includes(context.provider)) {
      throw new BadRequestException(
        `Provider ${context.provider} is disabled by platform policy.`,
      );
    }

    const adapter = this.providerRegistry.getAdapter(context.provider);
    const deviceSerialNumber =
      context.deviceSerialNumber ??
      `SCACE-${organizationId.slice(-6).toUpperCase()}-${context.branchId}`;

    try {
      const result = await adapter.testAndInitDevice(context, {
        branchId: context.branchId,
        deviceSerialNumber,
      });

      const cmcEncrypted = result.cmcKey
        ? encryptKraSecret(result.cmcKey)
        : undefined;
      const cmcLastFour = result.cmcKey
        ? extractSecretLastFour(result.cmcKey)
        : undefined;

      await this.prismaService.raw.$transaction(async (tx) => {
        await tx.kraConfiguration.update({
          where: { id: config.id },
          data: {
            lastInitializedAt: new Date(),
            lastConnectionTestAt: new Date(),
            lastConnectionStatus: "OK",
            lastConnectionError: null,
            ...(cmcEncrypted
              ? {
                  cmcKeyEncrypted: cmcEncrypted,
                  cmcKeyLastFour: cmcLastFour,
                }
              : {}),
          },
        });
        await tx.kraBranchUnit.upsert({
          where: {
            organizationId_branchId: {
              organizationId,
              branchId: context.branchId,
            },
          },
          create: {
            organizationId,
            kraConfigurationId: config.id,
            branchId: context.branchId,
            deviceSerialNumber,
            sdcId: result.sdcId,
            mrcNo: result.mrcNo,
            isInitialized: true,
            lastInitializedAt: new Date(),
            ...(cmcEncrypted
              ? {
                  cmcKeyEncrypted: cmcEncrypted,
                  cmcKeyLastFour: cmcLastFour,
                }
              : {}),
          },
          update: {
            deviceSerialNumber,
            sdcId: result.sdcId,
            mrcNo: result.mrcNo,
            isInitialized: true,
            lastInitializedAt: new Date(),
            ...(cmcEncrypted
              ? {
                  cmcKeyEncrypted: cmcEncrypted,
                  cmcKeyLastFour: cmcLastFour,
                }
              : {}),
          },
        });
      });

      return {
        ok: true,
        provider: context.provider,
        environment: context.environment,
        mode: result.mode,
        branchId: result.branchId,
        sdcId: result.sdcId,
        mrcNo: result.mrcNo,
        detail: result.detail,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "KRA connection check failed.";
      await this.prismaService.raw.kraConfiguration.update({
        where: { id: config.id },
        data: {
          lastConnectionTestAt: new Date(),
          lastConnectionStatus: "ERROR",
          lastConnectionError: message.slice(0, 500),
        },
      });
      throw new BadRequestException(message);
    }
  }
}
