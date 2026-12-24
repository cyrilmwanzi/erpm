import "../config/env.js";
import { disconnectPrisma, prisma, PlatformRole, type Prisma } from "@scace/db";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { passkey } from "@better-auth/passkey";
import { redisStorage } from "@better-auth/redis-storage";
import { betterAuth } from "better-auth";
import { bearer, emailOTP, genericOAuth, organization } from "better-auth/plugins";
import { Redis } from "ioredis";
import { provisionInitialTrialForOrganization } from "../billing/billing-bootstrap.service.js";
import { getEnv } from "../config/env.js";
import { emailDelivery } from "../email/email.service.js";
import { createRedisClientWithFallback, MockRedis } from "../redis/redis-mock.js";
import { deriveOrganizationBucketName } from "../storage/storage.utils.js";
import {
  resolvePasskeyOrigins,
  resolvePasskeyRpId,
} from "./android-assetlinks.utils.js";
import { ac, organizationRoles } from "./permissions.js";
import {
  deriveSiblingScacePortalOrigins,
  isOriginAllowedByTrustedEnv,
  resolveAuthCookieDomain,
  resolveBetterAuthTrustedOrigins,
  sanitizeAuthRedirectTarget,
  type BetterAuthTrustedOriginEnv,
} from "./trusted-origins.utils.js";

const PORTAL_PATH_PREFIXES = [
  "/callback",
  "/auth/callback",
  "/verify-email",
  "/verify-otp",
  "/create-organization",
  "/workspaces",
  "/sign-in",
  "/reset-password",
  "/accept-invite",
  "/oauth",
  "/mcp",
];

function isPortalCallbackPath(pathname: string): boolean {
  return PORTAL_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function resolvePortalBaseOrigin(
  runtimeEnv: BetterAuthTrustedOriginEnv,
  candidateCallbackUrl?: string | null,
): string {
  if (candidateCallbackUrl && /^https?:\/\//i.test(candidateCallbackUrl)) {
    try {
      const parsed = new URL(candidateCallbackUrl);
      const origin = parsed.origin.toLowerCase();
      if (
        isPortalCallbackPath(parsed.pathname) &&
        isOriginAllowedByTrustedEnv(origin, runtimeEnv)
      ) {
        return origin;
      }
    } catch {
      // Ignore malformed candidate callback URL
    }
  }

  const explicitPortal = process.env.AUTH_PORTAL_URL?.trim();
  if (explicitPortal) {
    return runtimeEnv.AUTH_PORTAL_URL.replace(/\/+$/, "");
  }

  const derivedAuthPortal = [
    ...deriveSiblingScacePortalOrigins(runtimeEnv.BETTER_AUTH_URL),
    ...deriveSiblingScacePortalOrigins(runtimeEnv.APP_URL),
  ].find((origin) => {
    try {
      return new URL(origin).hostname.startsWith("auth.");
    } catch {
      return false;
    }
  });
  if (derivedAuthPortal) {
    return derivedAuthPortal.replace(/\/+$/, "");
  }

  return (
    runtimeEnv.AUTH_PORTAL_URL ||
    runtimeEnv.APP_URL ||
    runtimeEnv.BETTER_AUTH_URL
  ).replace(/\/+$/, "");
}

export function buildPortalEmailVerificationUrl(params: {
  betterAuthUrl: string;
  token?: string | null;
  env?: BetterAuthTrustedOriginEnv;
}): string {
  const runtimeEnv = params.env ?? getEnv();
  let parsed: URL | null = null;
  try {
    parsed = new URL(params.betterAuthUrl);
  } catch {
    parsed = null;
  }

  const token = (params.token ?? parsed?.searchParams.get("token") ?? "").trim();
  if (!token) {
    return params.betterAuthUrl;
  }

  const rawCallback = parsed?.searchParams.get("callbackURL") ?? null;
  let safeCallback: string | null = null;
  if (rawCallback && rawCallback !== "/") {
    if (
      rawCallback.startsWith("/") &&
      !rawCallback.startsWith("//") &&
      !rawCallback.startsWith("/\\")
    ) {
      safeCallback = rawCallback;
    } else {
      safeCallback = sanitizeAuthRedirectTarget(rawCallback, runtimeEnv);
    }
  }

  const portalBase = resolvePortalBaseOrigin(runtimeEnv, safeCallback);
  const target = new URL("/verify-email", portalBase);
  target.searchParams.set("token", token);
  if (safeCallback) {
    target.searchParams.set("callbackURL", safeCallback);
  }
  return target.toString();
}

export function buildPortalPasswordResetUrl(params: {
  betterAuthUrl: string;
  token?: string | null;
  env?: BetterAuthTrustedOriginEnv;
}): string {
  const runtimeEnv = params.env ?? getEnv();
  let parsed: URL | null = null;
  try {
    parsed = new URL(params.betterAuthUrl);
  } catch {
    parsed = null;
  }

  const rawToken =
    params.token ?? parsed?.pathname.split("/").filter(Boolean).pop() ?? "";
  const token = rawToken.trim();
  if (!token) {
    return params.betterAuthUrl;
  }

  const rawCallback = parsed?.searchParams.get("callbackURL") ?? null;
  const safeCallback =
    rawCallback && rawCallback.trim().length > 0
      ? sanitizeAuthRedirectTarget(rawCallback, runtimeEnv)
      : null;

  if (safeCallback && /^https?:\/\//i.test(safeCallback)) {
    const target = new URL(safeCallback);
    target.searchParams.set("token", token);
    return target.toString();
  }

  const portalBase = resolvePortalBaseOrigin(runtimeEnv, safeCallback);
  const target = new URL("/reset-password", portalBase);
  target.searchParams.set("token", token);
  return target.toString();
}

const env = getEnv();
const authCookieDomain = resolveAuthCookieDomain(env);
const passkeyRpId = resolvePasskeyRpId(env);
const passkeyOrigins = resolvePasskeyOrigins(env);

export type OrganizationCreatedHookPayload = {
  organizationId: string;
  organizationName: string;
  organizationSlug: string | null;
  ownerUserId: string;
  ownerEmail: string;
};

const organizationCreatedHooks = new Set<
  (payload: OrganizationCreatedHookPayload) => Promise<void> | void
>();

export function registerOrganizationCreatedHook(
  hook: (payload: OrganizationCreatedHookPayload) => Promise<void> | void,
): () => void {
  organizationCreatedHooks.add(hook);
  return () => {
    organizationCreatedHooks.delete(hook);
  };
}

function createAuthRedisClient(): Redis {
  if (!process.env.REDIS_URL || process.env.REDIS_URL.trim().length === 0) {
    console.warn("[AI Studio] REDIS_URL not configured — using in-memory Redis mock for auth");
    return new MockRedis() as unknown as Redis;
  }

  return createRedisClientWithFallback(
    () =>
      new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: 2,
        connectTimeout: 5000,
        commandTimeout: 5000,
        retryStrategy: (times) => Math.min(times * 250, 5000),
        enableReadyCheck: true,
        lazyConnect: true,
      }),
    {
      label: "AuthRedis",
      reconnect: true,
      failWhenUnavailable: env.NODE_ENV === "production",
    },
  );
}

/**
 * Wraps Better Auth's Redis secondaryStorage so cached `verification:*` values
 * whose serialized ISO `expiresAt` timestamp has already passed are evicted
 * immediately instead of being returned to Better Auth (which compares
 * `expiresAt < new Date()` against strings and treats expired OTPs as invalid).
 */
export function createVerificationSafeSecondaryStorage<
  T extends {
    get: (key: string) => Promise<string | null>;
    delete: (key: string) => Promise<void>;
  },
>(storage: T): T {
  return {
    ...storage,
    async get(key: string): Promise<string | null> {
      const value = await storage.get(key);
      if (value && key.startsWith("verification:")) {
        try {
          const parsed = JSON.parse(value) as { expiresAt?: unknown };
          if (parsed && parsed.expiresAt !== undefined && parsed.expiresAt !== null) {
            const ts =
              typeof parsed.expiresAt === "number"
                ? parsed.expiresAt
                : Date.parse(String(parsed.expiresAt));
            if (Number.isFinite(ts) && ts <= Date.now()) {
              await storage.delete(key).catch(() => undefined);
              return null;
            }
          }
        } catch {
          // Leave non-JSON entries untouched
        }
      }
      return value;
    },
  };
}

export async function resolveSessionActiveOrganizationId(
  session: { userId: string; activeOrganizationId?: string | null },
  memberRepo: Pick<typeof prisma.member, "findFirst"> = prisma.member,
): Promise<string | null> {
  const requestedOrgId =
    typeof session.activeOrganizationId === "string"
      ? session.activeOrganizationId.trim()
      : "";

  if (requestedOrgId) {
    const validMembership = await memberRepo.findFirst({
      where: {
        userId: session.userId,
        organizationId: requestedOrgId,
      },
      select: { organizationId: true },
    });
    if (validMembership?.organizationId) {
      return validMembership.organizationId;
    }
  }

  const defaultMembership = await memberRepo.findFirst({
    where: { userId: session.userId },
    orderBy: { createdAt: "asc" },
    select: { organizationId: true },
  });

  return defaultMembership?.organizationId ?? null;
}

export const authRedisClient: Redis = createAuthRedisClient();

export async function closeAuthConnections(): Promise<void> {
  try {
    if (authRedisClient.status !== "end") {
      if (authRedisClient.status === "wait") {
        authRedisClient.disconnect();
      } else {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            authRedisClient.quit(),
            new Promise<void>((resolve) => {
              timer = setTimeout(resolve, 500);
              if (typeof timer.unref === "function") {
                timer.unref();
              }
            }),
          ]);
        } finally {
          if (timer) {
            clearTimeout(timer);
          }
        }
        if ((authRedisClient.status as string) !== "end") {
          authRedisClient.disconnect();
        }
      }
    }
  } catch {
    try {
      authRedisClient.disconnect();
    } catch {
      // ignore
    }
  }

  await disconnectPrisma();
}

async function invalidateMembershipCache(
  organizationId: string,
  userId: string,
): Promise<void> {
  try {
    if (authRedisClient.status === "wait") {
      await authRedisClient.connect();
    }
    await authRedisClient.del(
      `${env.REDIS_KEY_PREFIX}membership:${organizationId}:${userId}`,
    );
  } catch {
    // Non-fatal if Redis is unavailable during hook execution
  }
}

async function recordOrganizationAudit(params: {
  organizationId: string;
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId: params.organizationId,
        actorUserId: params.actorUserId ?? null,
        action: params.action,
        resourceType: params.resourceType,
        resourceId: params.resourceId ?? null,
        metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    console.warn(
      `[better-auth:audit] Failed to record ${params.action}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
}

const DEFAULT_WORKING_DAYS: Record<
  string,
  { enabled: boolean; start: string; end: string; breakMinutes: number }
> = {
  monday: { enabled: true, start: "09:00", end: "17:00", breakMinutes: 0 },
  tuesday: { enabled: true, start: "09:00", end: "17:00", breakMinutes: 0 },
  wednesday: { enabled: true, start: "09:00", end: "17:00", breakMinutes: 0 },
  thursday: { enabled: true, start: "09:00", end: "17:00", breakMinutes: 0 },
  friday: { enabled: true, start: "09:00", end: "17:00", breakMinutes: 0 },
  saturday: { enabled: false, start: "09:00", end: "17:00", breakMinutes: 0 },
  sunday: { enabled: false, start: "09:00", end: "17:00", breakMinutes: 0 },
};

function splitDisplayName(name: string, fallbackEmail: string): {
  firstName: string;
  lastName: string;
  displayName: string;
} {
  const cleaned = name.trim();
  if (cleaned.length > 0) {
    const parts = cleaned.split(/\s+/);
    const firstName = parts[0] ?? cleaned;
    const lastName = parts.length > 1 ? parts.slice(1).join(" ") : "-";
    return {
      firstName: firstName.slice(0, 80),
      lastName: lastName.slice(0, 80),
      displayName: cleaned.slice(0, 120),
    };
  }
  const local = fallbackEmail.split("@")[0] || "Staff";
  return {
    firstName: local.slice(0, 80),
    lastName: "-",
    displayName: local.slice(0, 120),
  };
}

async function ensureDefaultWorkScheduleId(
  organizationId: string,
): Promise<string | null> {
  try {
    const existing = await prisma.workSchedule.findFirst({
      where: { organizationId, isDefault: true, isActive: true },
      select: { id: true },
    });
    if (existing?.id) {
      return existing.id;
    }
    const created = await prisma.workSchedule.create({
      data: {
        organizationId,
        name: "Standard 40h Week",
        timezone: "UTC",
        weeklyCapacityMinutes: 2400,
        workingDays: DEFAULT_WORKING_DAYS as Prisma.InputJsonValue,
        isDefault: true,
        isActive: true,
      },
      select: { id: true },
    });
    return created?.id ?? null;
  } catch {
    return null;
  }
}

async function linkOrProvisionStaffForMember(params: {
  organizationId: string;
  memberId?: string | null;
  userId: string;
  email: string;
  name: string;
}): Promise<void> {
  try {
    let resolvedMemberId = params.memberId ?? null;
    if (!resolvedMemberId) {
      const dbMember = await prisma.member.findUnique({
        where: {
          organizationId_userId: {
            organizationId: params.organizationId,
            userId: params.userId,
          },
        },
        select: { id: true },
      });
      resolvedMemberId = dbMember?.id ?? null;
    }
    if (!resolvedMemberId) {
      return;
    }

    const alreadyLinked = await prisma.staffProfile.findFirst({
      where: {
        organizationId: params.organizationId,
        memberId: resolvedMemberId,
      },
      select: { id: true },
    });
    if (alreadyLinked) {
      return;
    }

    const normalizedEmail = params.email.trim().toLowerCase();
    const pendingByEmail = await prisma.staffProfile.findFirst({
      where: {
        organizationId: params.organizationId,
        workEmail: normalizedEmail,
      },
      select: { id: true, status: true, memberId: true },
    });

    if (pendingByEmail) {
      if (!pendingByEmail.memberId) {
        await prisma.staffProfile.update({
          where: { id: pendingByEmail.id },
          data: {
            memberId: resolvedMemberId,
            status:
              pendingByEmail.status === "PREBOARDING"
                ? "ACTIVE"
                : pendingByEmail.status,
          },
        });
      }
      return;
    }

    const defaultScheduleId = await ensureDefaultWorkScheduleId(
      params.organizationId,
    );
    const parsedName = splitDisplayName(params.name, normalizedEmail);

    await prisma.staffProfile.create({
      data: {
        organizationId: params.organizationId,
        memberId: resolvedMemberId,
        firstName: parsedName.firstName,
        lastName: parsedName.lastName,
        displayName: parsedName.displayName,
        workEmail: normalizedEmail,
        workScheduleId: defaultScheduleId,
        status: "ACTIVE",
        timezone: "UTC",
        weeklyCapacityMinutes: 2400,
        createdByUserId: params.userId,
      },
    });
  } catch (err) {
    console.warn(
      `[better-auth:staff] Failed to link staff profile: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
}

const isHttpsDeployment =
  env.APP_URL.startsWith("https://") ||
  env.BETTER_AUTH_URL.startsWith("https://");

const socialProviders: Record<string, Record<string, unknown>> = {};
if (env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET) {
  socialProviders.google = {
    clientId: env.GOOGLE_OAUTH_CLIENT_ID,
    clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET,
  };
}
if (env.MICROSOFT_OAUTH_CLIENT_ID && env.MICROSOFT_OAUTH_CLIENT_SECRET) {
  socialProviders.microsoft = {
    clientId: env.MICROSOFT_OAUTH_CLIENT_ID,
    clientSecret: env.MICROSOFT_OAUTH_CLIENT_SECRET,
    tenantId: env.MICROSOFT_OAUTH_TENANT_ID,
  };
}
if (env.GITHUB_OAUTH_CLIENT_ID && env.GITHUB_OAUTH_CLIENT_SECRET) {
  socialProviders.github = {
    clientId: env.GITHUB_OAUTH_CLIENT_ID,
    clientSecret: env.GITHUB_OAUTH_CLIENT_SECRET,
  };
}

const genericOAuthConfigs: Array<{
  providerId: string;
  clientId: string;
  clientSecret: string;
  discoveryUrl?: string;
  scopes?: string[];
}> = [];
if (
  env.OIDC_SSO_CLIENT_ID &&
  env.OIDC_SSO_CLIENT_SECRET &&
  env.OIDC_SSO_ISSUER_URL
) {
  genericOAuthConfigs.push({
    providerId: "enterprise-oidc",
    clientId: env.OIDC_SSO_CLIENT_ID,
    clientSecret: env.OIDC_SSO_CLIENT_SECRET,
    discoveryUrl: `${env.OIDC_SSO_ISSUER_URL.replace(/\/+$/, "")}/.well-known/openid-configuration`,
    scopes: ["openid", "profile", "email"],
  });
}

const EMAIL_DELIVERY_CRITICAL_PATHS = new Set([
  "/api/auth/sign-up/email",
  "/api/auth/email-otp/send-verification-otp",
  "/api/auth/send-verification-email",
  "/api/auth/request-password-reset",
  "/api/auth/forget-password",
  "/api/auth/email-otp/request-password-reset",
  "/api/auth/organization/invite-member",
]);

export async function issueEmailVerificationOtpSafe(
  getAuth: () =>
    | {
        api?: {
          createVerificationOTP?: (input: {
            body: { email: string; type: "email-verification" };
          }) => Promise<string>;
        };
      }
    | null
    | undefined,
  email: string,
): Promise<string | undefined> {
  try {
    const authInstance = getAuth();
    const otp = await authInstance?.api?.createVerificationOTP?.({
      body: {
        email: email.trim().toLowerCase(),
        type: "email-verification",
      },
    });
    return typeof otp === "string" && otp.trim().length > 0
      ? otp.trim()
      : undefined;
  } catch (err) {
    console.warn(
      `[better-auth:email-verification] Failed to issue companion OTP for ${email}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return undefined;
  }
}

export function normalizeForwardedProxyHeaders(
  headers: Record<string, string | string[] | undefined>,
): void {
  const rawProto = headers["x-forwarded-proto"];
  const protoCandidate = Array.isArray(rawProto) ? rawProto[0] : rawProto;
  if (typeof protoCandidate === "string" && (Array.isArray(rawProto) || protoCandidate.includes(","))) {
    const firstProto = protoCandidate.split(",")[0]?.trim().toLowerCase();
    if (firstProto === "http" || firstProto === "https") {
      headers["x-forwarded-proto"] = firstProto;
    }
  }

  const rawHost = headers["x-forwarded-host"];
  const hostCandidate = Array.isArray(rawHost) ? rawHost[0] : rawHost;
  if (typeof hostCandidate === "string" && (Array.isArray(rawHost) || hostCandidate.includes(","))) {
    const firstHost = hostCandidate.split(",")[0]?.trim();
    if (firstHost) {
      headers["x-forwarded-host"] = firstHost;
    }
  }
}

export function wrapAuthWithEmailDeliveryErrors<
  T extends { handler: (req: Request) => Promise<Response> },
>(authInstance: T): T {
  const rawHandler = authInstance.handler.bind(authInstance);
  authInstance.handler = async (request: Request): Promise<Response> => {
    const { result, deliveryError } =
      await emailDelivery.runWithDeliveryErrorCapture(() =>
        rawHandler(request),
      );

    if (deliveryError && result.ok) {
      let pathname = "";
      try {
        pathname = new URL(request.url).pathname.replace(/\/+$/, "");
      } catch {
        pathname = "";
      }
      if (EMAIL_DELIVERY_CRITICAL_PATHS.has(pathname)) {
        const headers = new Headers(result.headers);
        headers.delete("content-length");
        headers.set("content-type", "application/json");
        const status =
          deliveryError.code === "RESEND_NOT_CONFIGURED" ? 503 : 502;
        return new Response(
          JSON.stringify({
            code: deliveryError.code,
            message: deliveryError.message,
            ...(pathname === "/api/auth/sign-up/email"
              ? { userCreated: true }
              : {}),
          }),
          {
            status,
            statusText:
              status === 503 ? "Service Unavailable" : "Bad Gateway",
            headers,
          },
        );
      }
    }

    return result;
  };
  return authInstance;
}

export const auth = wrapAuthWithEmailDeliveryErrors(
  betterAuth({
    appName: "Scace",
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL || env.APP_URL,
  basePath: "/api/auth",
  trustedOrigins: () => resolveBetterAuthTrustedOrigins(getEnv()),
  advanced: isHttpsDeployment
    ? {
        trustedProxyHeaders: true,
        disableOriginCheck: false,
        disableCSRFCheck: false,
        useSecureCookies: true,
        ...(authCookieDomain
          ? {
              crossSubDomainCookies: {
                enabled: true,
                domain: authCookieDomain,
              },
            }
          : {}),
        defaultCookieAttributes: {
          sameSite: "none",
          secure: true,
          httpOnly: true,
        },
      }
    : {
        trustedProxyHeaders: true,
        disableOriginCheck: false,
        disableCSRFCheck: false,
        ...(authCookieDomain
          ? {
              crossSubDomainCookies: {
                enabled: true,
                domain: authCookieDomain,
              },
            }
          : {}),
      },
  ...(Object.keys(socialProviders).length > 0 ? { socialProviders } : {}),
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secondaryStorage: createVerificationSafeSecondaryStorage(
    redisStorage({
      client: authRedisClient,
      keyPrefix: "better-auth:",
    }),
  ),
  session: {
    storeSessionInDatabase: true,
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  verification: {
    storeInDatabase: true,
  },
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    requireEmailVerification: true,
    async onExistingUserSignUp({ user }, request) {
      if (user.emailVerified) {
        return;
      }
      let callbackURL: string | undefined;
      if (request) {
        try {
          const contentType = request.headers.get("content-type") ?? "";
          if (contentType.includes("application/json")) {
            const parsedBody = (await request.clone().json()) as {
              callbackURL?: unknown;
            };
            if (
              typeof parsedBody?.callbackURL === "string" &&
              parsedBody.callbackURL.trim().length > 0
            ) {
              callbackURL =
                sanitizeAuthRedirectTarget(
                  parsedBody.callbackURL.trim(),
                  getEnv(),
                ) ?? undefined;
            }
          }
        } catch {
          // Ignore malformed request body
        }
      }
      const forwardedHeaders = new Headers();
      const originHeader = request?.headers.get("origin");
      if (originHeader) forwardedHeaders.set("origin", originHeader);
      const hostHeader = request?.headers.get("host");
      if (hostHeader) forwardedHeaders.set("host", hostHeader);
      await auth.api.sendVerificationEmail({
        body: {
          email: user.email,
          ...(callbackURL ? { callbackURL } : {}),
        },
        headers: forwardedHeaders,
      });
    },
    async sendResetPassword({ user, url, token }) {
      const runtimeEnv = getEnv();
      const resetUrl = buildPortalPasswordResetUrl({
        betterAuthUrl: url,
        token,
        env: runtimeEnv,
      });
      await emailDelivery.sendPasswordResetEmail({
        to: user.email,
        userName: user.name,
        resetUrl,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    async sendVerificationEmail({ user, url, token }) {
      const runtimeEnv = getEnv();
      const verificationUrl = buildPortalEmailVerificationUrl({
        betterAuthUrl: url,
        token,
        env: runtimeEnv,
      });
      const otp =
        user.emailVerified === true
          ? undefined
          : await issueEmailVerificationOtpSafe(() => auth, user.email);
      await emailDelivery.sendVerificationEmail({
        to: user.email,
        userName: user.name,
        verificationUrl,
        ...(otp ? { otp, otpExpiresInMinutes: 10 } : {}),
      });
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          if (
            env.SYSTEM_ADMIN_EMAILS.includes(user.email.trim().toLowerCase())
          ) {
            try {
              await prisma.user.update({
                where: { id: user.id },
                data: { platformRole: PlatformRole.SYSTEM_ADMIN },
              });
            } catch {
              // Non-fatal if DB is offline mock
            }
          }
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const activeOrganizationId = await resolveSessionActiveOrganizationId(
            session as { userId: string; activeOrganizationId?: string | null },
          );

          return {
            data: {
              ...session,
              activeOrganizationId,
            },
          };
        },
      },
    },
  },
  plugins: [
    bearer(),
    passkey({
      rpID: passkeyRpId,
      rpName: env.PASSKEY_RP_NAME,
      origin: passkeyOrigins,
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
    }),
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      disableSignUp: true,
      sendVerificationOnSignUp: false,
      async sendVerificationOTP({ email, otp, type }) {
        await emailDelivery.sendEmailOtp({
          to: email,
          otp,
          type,
          expiresInMinutes: 10,
        });
      },
    }),
    ...(genericOAuthConfigs.length > 0
      ? [genericOAuth({ config: genericOAuthConfigs })]
      : []),
    organization({
      ac,
      roles: organizationRoles,
      allowUserToCreateOrganization: true,
      creatorRole: "owner",
      invitationExpiresIn: 60 * 60 * 48,
      cancelPendingInvitationsOnReInvite: true,
      requireEmailVerificationOnInvitation: true,
      async sendInvitationEmail(data) {
        const runtimeEnv = getEnv();
        const portalBase =
          runtimeEnv.AUTH_PORTAL_URL ||
          runtimeEnv.APP_URL ||
          runtimeEnv.BETTER_AUTH_URL;
        const acceptUrl = `${portalBase}/accept-invite/${encodeURIComponent(data.id)}`;

        await emailDelivery.sendOrganizationInvitationEmail({
          to: data.email,
          organizationName: data.organization.name,
          inviterName: data.inviter.user.name,
          inviterEmail: data.inviter.user.email,
          role: data.role,
          invitationId: data.id,
          acceptUrl,
          expiresAt: data.invitation.expiresAt,
        });
      },
      organizationHooks: {
        async afterCreateOrganization({ organization: org, user }) {
          const storageBucket = deriveOrganizationBucketName(
            org.id,
            env.RUSTFS_BUCKET_PREFIX,
          );
          await prisma.organizationSettings.upsert({
            where: { organizationId: org.id },
            update: {},
            create: {
              organizationId: org.id,
              defaultCurrency: "USD",
              timezone: "UTC",
              fiscalYearStartMonth: 1,
              storageBucket,
              storageQuotaBytes: BigInt(env.STORAGE_DEFAULT_QUOTA_BYTES),
            },
          });

          await ensureDefaultWorkScheduleId(org.id);
          await linkOrProvisionStaffForMember({
            organizationId: org.id,
            userId: user.id,
            email: user.email,
            name: user.name,
          });
          try {
            await provisionInitialTrialForOrganization(org.id, user.id, prisma);
          } catch (err) {
            console.warn(
              `[better-auth:billing] Failed to auto-provision trial for org ${org.id}: ${
                err instanceof Error ? err.message : String(err)
              }`,
            );
          }

          await recordOrganizationAudit({
            organizationId: org.id,
            actorUserId: user.id,
            action: "organization.created",
            resourceType: "Organization",
            resourceId: org.id,
            metadata: { name: org.name, slug: org.slug },
          });

          for (const hook of organizationCreatedHooks) {
            void Promise.resolve(
              hook({
                organizationId: org.id,
                organizationName: org.name,
                organizationSlug: org.slug ?? null,
                ownerUserId: user.id,
                ownerEmail: user.email,
              }),
            ).catch((hookErr) => {
              console.warn(
                `[better-auth:org-hook] Organization created hook failed for ${org.id}: ${
                  hookErr instanceof Error ? hookErr.message : String(hookErr)
                }`,
              );
            });
          }
        },

        async afterAddMember({ member, user, organization: org }) {
          await invalidateMembershipCache(org.id, user.id);
          await linkOrProvisionStaffForMember({
            organizationId: org.id,
            memberId: member.id,
            userId: user.id,
            email: user.email,
            name: user.name,
          });
          await recordOrganizationAudit({
            organizationId: org.id,
            actorUserId: user.id,
            action: "member.added",
            resourceType: "Member",
            resourceId: member.id,
            metadata: { userId: user.id, email: user.email, role: member.role },
          });
        },

        async afterUpdateMemberRole({
          member,
          previousRole,
          user,
          organization: org,
        }) {
          await invalidateMembershipCache(org.id, user.id);
          await recordOrganizationAudit({
            organizationId: org.id,
            actorUserId: user.id,
            action: "member.role.updated",
            resourceType: "Member",
            resourceId: member.id,
            metadata: {
              userId: user.id,
              previousRole,
              newRole: member.role,
            },
          });
        },

        async afterRemoveMember({ member, user, organization: org }) {
          await invalidateMembershipCache(org.id, user.id);
          try {
            await prisma.staffProfile.updateMany({
              where: {
                organizationId: org.id,
                memberId: member.id,
              },
              data: {
                memberId: null,
                status: "OFFBOARDED",
                offboardedAt: new Date(),
              },
            });
          } catch {
            // Non-fatal if offline mock or no linked staff record
          }
          await recordOrganizationAudit({
            organizationId: org.id,
            actorUserId: user.id,
            action: "member.removed",
            resourceType: "Member",
            resourceId: member.id,
            metadata: { userId: user.id, email: user.email, role: member.role },
          });
        },

        async afterCreateInvitation({ invitation, inviter, organization: org }) {
          await recordOrganizationAudit({
            organizationId: org.id,
            actorUserId: inviter.id,
            action: "invitation.created",
            resourceType: "Invitation",
            resourceId: invitation.id,
            metadata: {
              email: invitation.email,
              role: invitation.role,
              expiresAt: invitation.expiresAt.toISOString(),
            },
          });
        },

        async afterAcceptInvitation({
          invitation,
          member,
          user,
          organization: org,
        }) {
          await invalidateMembershipCache(org.id, user.id);
          await linkOrProvisionStaffForMember({
            organizationId: org.id,
            memberId: member.id,
            userId: user.id,
            email: user.email,
            name: user.name,
          });
          await recordOrganizationAudit({
            organizationId: org.id,
            actorUserId: user.id,
            action: "invitation.accepted",
            resourceType: "Invitation",
            resourceId: invitation.id,
            metadata: {
              memberId: member.id,
              email: invitation.email,
              role: member.role,
            },
          });
        },

        async afterCancelInvitation({
          invitation,
          cancelledBy,
          organization: org,
        }) {
          await recordOrganizationAudit({
            organizationId: org.id,
            actorUserId: cancelledBy.id,
            action: "invitation.cancelled",
            resourceType: "Invitation",
            resourceId: invitation.id,
            metadata: {
              email: invitation.email,
              role: invitation.role,
            },
          });
        },

        async afterRejectInvitation({ invitation, user, organization: org }) {
          await recordOrganizationAudit({
            organizationId: org.id,
            actorUserId: user.id,
            action: "invitation.rejected",
            resourceType: "Invitation",
            resourceId: invitation.id,
            metadata: {
              email: invitation.email,
              role: invitation.role,
            },
          });
        },
      },
    }),
  ],
  }),
);
