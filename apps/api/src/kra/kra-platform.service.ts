import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  KraAvailabilityMode,
  KraEnvironment,
  KraProviderType,
  Prisma,
} from "@scace/db";
import { BillingEnforcementService } from "../billing/billing-enforcement.service.js";
import { getEnv } from "../config/env.js";
import { PrismaService } from "../database/prisma.service.js";
import { KraProviderRegistry } from "./kra-provider.registry.js";
import {
  encryptKraSecret,
  extractSecretLastFour,
  maskSecretLastFour,
  validateKraEndpointUrl,
} from "./kra-security.utils.js";

export interface UpdatePlatformKraConfigInput {
  availabilityMode?: KraAvailabilityMode;
  allowedProviders?: KraProviderType[];
  defaultProvider?: KraProviderType;
  defaultEnvironment?: KraEnvironment;
  platformApiKey?: string | null;
  platformEtimsBaseUrl?: string | null;
  platformDigitaxBaseUrl?: string | null;
  platformCustomRestUrl?: string | null;
  allowOrgCustomRest?: boolean;
}

export interface OrganizationKraEntitlement {
  platformAllowed: boolean;
  reason: string | null;
  availabilityMode: KraAvailabilityMode;
  planCode: string;
  planName: string;
  planAllowsKra: boolean;
  allowedProviders: KraProviderType[];
  defaultProvider: KraProviderType;
  defaultEnvironment: KraEnvironment;
  allowOrgCustomRest: boolean;
}

@Injectable()
export class KraPlatformService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(BillingEnforcementService)
    private readonly billingEnforcement: BillingEnforcementService,
    @Inject(KraProviderRegistry)
    private readonly providerRegistry: KraProviderRegistry,
  ) {}

  async ensurePlatformConfig() {
    const env = getEnv();
    const existing = await this.prismaService.raw.platformKraConfig.findUnique({
      where: { id: "default" },
    });
    if (existing) {
      return existing;
    }

    const envProviders = this.providerRegistry.getEnvEnabledProviders();
    const envDefault = this.providerRegistry.getEnvDefaultProvider();
    const defaultAvailability =
      env.KRA_GLOBAL_AVAILABILITY === "ALL_ORGS"
        ? KraAvailabilityMode.ALL_ORGS
        : KraAvailabilityMode.PLAN_GATED;

    return this.prismaService.raw.platformKraConfig.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        availabilityMode: defaultAvailability,
        allowedProviders: envProviders,
        defaultProvider: envDefault,
        defaultEnvironment: KraEnvironment.SANDBOX,
        allowOrgCustomRest: true,
      },
    });
  }

  getEffectiveAllowedProviders(
    platformAllowedProviders: KraProviderType[],
  ): KraProviderType[] {
    const envAllowed = new Set(this.providerRegistry.getEnvEnabledProviders());
    return platformAllowedProviders.filter((p) => envAllowed.has(p));
  }

  async getPlatformConfigStatus() {
    const env = getEnv();
    const config = await this.ensurePlatformConfig();
    const envEnabledProviders = this.providerRegistry.getEnvEnabledProviders();
    const envDefaultProvider = this.providerRegistry.getEnvDefaultProvider();
    const effectiveAllowedProviders = this.getEffectiveAllowedProviders(
      config.allowedProviders,
    );

    return {
      availabilityMode: config.availabilityMode,
      allowedProviders: config.allowedProviders,
      effectiveAllowedProviders,
      defaultProvider: effectiveAllowedProviders.includes(config.defaultProvider)
        ? config.defaultProvider
        : (effectiveAllowedProviders[0] ?? envDefaultProvider),
      defaultEnvironment: config.defaultEnvironment,
      allowOrgCustomRest: config.allowOrgCustomRest,
      hasPlatformApiKey: Boolean(config.platformApiKeyEncrypted),
      maskedPlatformApiKey: maskSecretLastFour(config.platformApiKeyLastFour),
      platformEtimsBaseUrl: config.platformEtimsBaseUrl,
      platformDigitaxBaseUrl: config.platformDigitaxBaseUrl,
      platformCustomRestUrl: config.platformCustomRestUrl,
      updatedAt: config.updatedAt,
      envConfig: {
        enabledProviders: envEnabledProviders,
        defaultProvider: envDefaultProvider,
        defaultAvailability: env.KRA_GLOBAL_AVAILABILITY,
        requestTimeoutMs: env.KRA_REQUEST_TIMEOUT_MS,
        allowPrivateUrls: env.KRA_ALLOW_PRIVATE_URLS,
        outboxWorkerEnabled: env.KRA_OUTBOX_WORKER_ENABLED,
        etimsSandboxUrl: env.KRA_ETIMS_SANDBOX_URL,
        etimsProdUrl: env.KRA_ETIMS_PROD_URL,
        digitaxBaseUrl: env.KRA_DIGITAX_BASE_URL,
        customRestDefaultUrl: env.KRA_CUSTOM_REST_DEFAULT_URL,
        hasEnvEtimsApiKey: Boolean(env.KRA_ETIMS_API_KEY),
        hasEnvDigitaxApiKey: Boolean(env.KRA_DIGITAX_PLATFORM_API_KEY),
      },
    };
  }

  async upsertPlatformConfig(
    input: UpdatePlatformKraConfigInput,
    actorUserId: string,
  ) {
    const env = getEnv();
    const current = await this.ensurePlatformConfig();
    const envAllowedSet = new Set(this.providerRegistry.getEnvEnabledProviders());

    const nextAllowedProviders = input.allowedProviders ?? current.allowedProviders;
    if (nextAllowedProviders.length === 0) {
      throw new BadRequestException(
        "At least one KRA integration provider must remain enabled.",
      );
    }
    for (const provider of nextAllowedProviders) {
      if (!envAllowedSet.has(provider)) {
        throw new BadRequestException(
          `Provider ${provider} is disabled in server environment configuration (KRA_ENABLED_PROVIDERS).`,
        );
      }
    }

    const nextDefaultProvider = input.defaultProvider ?? current.defaultProvider;
    const resolvedDefaultProvider = nextAllowedProviders.includes(
      nextDefaultProvider,
    )
      ? nextDefaultProvider
      : nextAllowedProviders[0]!;

    const validateOptionalUrl = (
      nextVal: string | null | undefined,
      prevVal: string | null,
    ): string | null => {
      if (nextVal === undefined) return prevVal;
      if (nextVal === null || nextVal.trim() === "") return null;
      return validateKraEndpointUrl(nextVal, env.KRA_ALLOW_PRIVATE_URLS, false);
    };

    let platformApiKeyEncrypted = current.platformApiKeyEncrypted;
    let platformApiKeyLastFour = current.platformApiKeyLastFour;
    if (input.platformApiKey !== undefined) {
      if (input.platformApiKey && input.platformApiKey.trim().length > 0) {
        const trimmed = input.platformApiKey.trim();
        platformApiKeyEncrypted = encryptKraSecret(trimmed);
        platformApiKeyLastFour = extractSecretLastFour(trimmed);
      } else {
        platformApiKeyEncrypted = null;
        platformApiKeyLastFour = null;
      }
    }

    await this.prismaService.raw.platformKraConfig.update({
      where: { id: "default" },
      data: {
        availabilityMode: input.availabilityMode ?? current.availabilityMode,
        allowedProviders: nextAllowedProviders,
        defaultProvider: resolvedDefaultProvider,
        defaultEnvironment: input.defaultEnvironment ?? current.defaultEnvironment,
        allowOrgCustomRest:
          input.allowOrgCustomRest ?? current.allowOrgCustomRest,
        platformApiKeyEncrypted,
        platformApiKeyLastFour,
        platformEtimsBaseUrl: validateOptionalUrl(
          input.platformEtimsBaseUrl,
          current.platformEtimsBaseUrl,
        ),
        platformDigitaxBaseUrl: validateOptionalUrl(
          input.platformDigitaxBaseUrl,
          current.platformDigitaxBaseUrl,
        ),
        platformCustomRestUrl: validateOptionalUrl(
          input.platformCustomRestUrl,
          current.platformCustomRestUrl,
        ),
        updatedByUserId: actorUserId,
      },
    });

    return this.getPlatformConfigStatus();
  }

  async resolveOrganizationEntitlement(
    organizationId: string,
  ): Promise<OrganizationKraEntitlement> {
    const [platformConfig, billing] = await Promise.all([
      this.ensurePlatformConfig(),
      this.billingEnforcement.evaluateOrganizationEntitlement(organizationId, {
        persistTransition: false,
      }),
    ]);

    const allowedProviders = this.getEffectiveAllowedProviders(
      platformConfig.allowedProviders,
    );
    const defaultProvider = allowedProviders.includes(
      platformConfig.defaultProvider,
    )
      ? platformConfig.defaultProvider
      : (allowedProviders[0] ?? this.providerRegistry.getEnvDefaultProvider());

    const planAllowsKra = Boolean(billing.features?.kraCompliance);

    if (allowedProviders.length === 0) {
      return {
        platformAllowed: false,
        reason:
          "No KRA providers are currently enabled on this server.",
        availabilityMode: platformConfig.availabilityMode,
        planCode: billing.planCode,
        planName: billing.planName,
        planAllowsKra,
        allowedProviders: [],
        defaultProvider,
        defaultEnvironment: platformConfig.defaultEnvironment,
        allowOrgCustomRest: platformConfig.allowOrgCustomRest,
      };
    }

    if (platformConfig.availabilityMode === KraAvailabilityMode.ALL_ORGS) {
      return {
        platformAllowed: true,
        reason: null,
        availabilityMode: platformConfig.availabilityMode,
        planCode: billing.planCode,
        planName: billing.planName,
        planAllowsKra,
        allowedProviders,
        defaultProvider,
        defaultEnvironment: platformConfig.defaultEnvironment,
        allowOrgCustomRest: platformConfig.allowOrgCustomRest,
      };
    }

    if (!planAllowsKra) {
      return {
        platformAllowed: false,
        reason: `KRA tax compliance is not included in the ${billing.planName} plan. Upgrade your billing plan or request a system administrator override.`,
        availabilityMode: platformConfig.availabilityMode,
        planCode: billing.planCode,
        planName: billing.planName,
        planAllowsKra: false,
        allowedProviders,
        defaultProvider,
        defaultEnvironment: platformConfig.defaultEnvironment,
        allowOrgCustomRest: platformConfig.allowOrgCustomRest,
      };
    }

    return {
      platformAllowed: true,
      reason: null,
      availabilityMode: platformConfig.availabilityMode,
      planCode: billing.planCode,
      planName: billing.planName,
      planAllowsKra: true,
      allowedProviders,
      defaultProvider,
      defaultEnvironment: platformConfig.defaultEnvironment,
      allowOrgCustomRest: platformConfig.allowOrgCustomRest,
    };
  }

  async listPlansWithKraFeature() {
    const plans = await this.prismaService.raw.billingPlan.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        isActive: true,
        isDefaultTrial: true,
        monthlyPriceCents: true,
        currency: true,
        features: true,
      },
    });

    return plans.map((plan) => {
      const featuresObj =
        plan.features && typeof plan.features === "object" && !Array.isArray(plan.features)
          ? (plan.features as Record<string, unknown>)
          : {};
      return {
        id: plan.id,
        code: plan.code,
        name: plan.name,
        isActive: plan.isActive,
        isDefaultTrial: plan.isDefaultTrial,
        monthlyPriceCents: plan.monthlyPriceCents,
        currency: plan.currency,
        kraCompliance: Boolean(featuresObj.kraCompliance),
      };
    });
  }

  async setPlanKraFeature(planId: string, enabled: boolean) {
    const plan = await this.prismaService.raw.billingPlan.findUnique({
      where: { id: planId },
    });
    if (!plan) {
      throw new NotFoundException("Billing plan not found.");
    }
    const existingFeatures =
      plan.features && typeof plan.features === "object" && !Array.isArray(plan.features)
        ? (plan.features as Record<string, unknown>)
        : {};

    await this.prismaService.raw.billingPlan.update({
      where: { id: planId },
      data: {
        features: {
          ...existingFeatures,
          kraCompliance: enabled,
        } as Prisma.InputJsonValue,
      },
    });

    const subs = await this.prismaService.raw.organizationSubscription.findMany({
      where: { planId },
      select: { organizationId: true },
    });
    await Promise.all(
      subs.map((sub) =>
        this.billingEnforcement.invalidateOrganizationCache(sub.organizationId),
      ),
    );

    return this.listPlansWithKraFeature();
  }

  async setOrganizationKraOverride(
    organizationId: string,
    allowed: boolean | null,
    reason?: string | null,
  ) {
    const org = await this.prismaService.raw.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!org) {
      throw new NotFoundException("Organization not found.");
    }

    const existing =
      await this.prismaService.raw.organizationBillingOverride.findUnique({
        where: { organizationId },
      });

    const existingFeatures =
      existing?.featureOverrides &&
      typeof existing.featureOverrides === "object" &&
      !Array.isArray(existing.featureOverrides)
        ? { ...(existing.featureOverrides as Record<string, boolean>) }
        : {};

    if (allowed === null) {
      delete existingFeatures.kraCompliance;
    } else {
      existingFeatures.kraCompliance = allowed;
    }

    if (existing) {
      await this.prismaService.raw.organizationBillingOverride.update({
        where: { organizationId },
        data: {
          isActive: true,
          featureOverrides: existingFeatures as Prisma.InputJsonValue,
          ...(reason !== undefined ? { reason } : {}),
        },
      });
    } else if (allowed !== null) {
      await this.prismaService.raw.organizationBillingOverride.create({
        data: {
          organizationId,
          isActive: true,
          featureOverrides: existingFeatures as Prisma.InputJsonValue,
          reason: reason ?? "KRA tax compliance access updated by system admin",
        },
      });
    }

    await this.billingEnforcement.invalidateOrganizationCache(organizationId);
    return this.resolveOrganizationEntitlement(organizationId);
  }

  async listOrganizationsKraStatus(params: {
    search?: string;
    limit: number;
    cursor?: string;
  }) {
    const platformConfig = await this.ensurePlatformConfig();
    const where: Prisma.OrganizationWhereInput = params.search
      ? {
          OR: [
            { name: { contains: params.search, mode: "insensitive" } },
            { slug: { contains: params.search, mode: "insensitive" } },
          ],
        }
      : {};

    const rows = await this.prismaService.raw.organization.findMany({
      where,
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        kraConfiguration: {
          select: {
            isEnabled: true,
            provider: true,
            environment: true,
            failureMode: true,
            kraPin: true,
            lastConnectionStatus: true,
            lastConnectionTestAt: true,
          },
        },
        subscription: {
          select: {
            plan: {
              select: { id: true, code: true, name: true, features: true },
            },
          },
        },
        billingOverride: {
          select: {
            isActive: true,
            featureOverrides: true,
          },
        },
      },
    });

    const hasMore = rows.length > params.limit;
    const slice = hasMore ? rows.slice(0, params.limit) : rows;
    const nextCursor = hasMore ? slice[slice.length - 1]!.id : null;

    const orgIds = slice.map((o) => o.id);
    const submissionCounts =
      orgIds.length > 0
        ? await this.prismaService.raw.kraComplianceSubmission.groupBy({
            by: ["organizationId", "status"],
            where: { organizationId: { in: orgIds } },
            _count: { _all: true },
          })
        : [];

    const countMap = new Map<
      string,
      { fiscalized: number; pending: number; failed: number }
    >();
    for (const row of submissionCounts) {
      const current = countMap.get(row.organizationId) ?? {
        fiscalized: 0,
        pending: 0,
        failed: 0,
      };
      if (row.status === "FISCALIZED") {
        current.fiscalized += row._count._all;
      } else if (
        row.status === "PENDING" ||
        row.status === "QUEUED" ||
        row.status === "SUBMITTING"
      ) {
        current.pending += row._count._all;
      } else if (
        row.status === "FAILED_RETRYABLE" ||
        row.status === "FAILED_PERMANENT"
      ) {
        current.failed += row._count._all;
      }
      countMap.set(row.organizationId, current);
    }

    return {
      items: slice.map((org) => {
        const planFeatures =
          org.subscription?.plan?.features &&
          typeof org.subscription.plan.features === "object" &&
          !Array.isArray(org.subscription.plan.features)
            ? (org.subscription.plan.features as Record<string, unknown>)
            : {};
        const overrideFeatures =
          org.billingOverride?.isActive &&
          org.billingOverride.featureOverrides &&
          typeof org.billingOverride.featureOverrides === "object" &&
          !Array.isArray(org.billingOverride.featureOverrides)
            ? (org.billingOverride.featureOverrides as Record<string, unknown>)
            : {};
        const explicitOverride =
          typeof overrideFeatures.kraCompliance === "boolean"
            ? overrideFeatures.kraCompliance
            : null;
        const planAllows =
          explicitOverride ?? Boolean(planFeatures.kraCompliance);
        const platformAllowed =
          platformConfig.availabilityMode === KraAvailabilityMode.ALL_ORGS ||
          planAllows;

        return {
          organizationId: org.id,
          name: org.name,
          slug: org.slug,
          planName: org.subscription?.plan?.name ?? "Default",
          planCode: org.subscription?.plan?.code ?? "STARTER",
          platformAllowed,
          overrideKraCompliance: explicitOverride,
          orgConfig: org.kraConfiguration
            ? {
                isEnabled: org.kraConfiguration.isEnabled,
                provider: org.kraConfiguration.provider,
                environment: org.kraConfiguration.environment,
                failureMode: org.kraConfiguration.failureMode,
                kraPin: org.kraConfiguration.kraPin,
                lastConnectionStatus: org.kraConfiguration.lastConnectionStatus,
                lastConnectionTestAt: org.kraConfiguration.lastConnectionTestAt,
              }
            : null,
          counts: countMap.get(org.id) ?? {
            fiscalized: 0,
            pending: 0,
            failed: 0,
          },
        };
      }),
      nextCursor,
    };
  }
}
