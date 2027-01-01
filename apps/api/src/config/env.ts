import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";
import {
  DEFAULT_ANDROID_PACKAGE_NAME,
  parseAndroidAdditionalAssetLinks,
  parseFingerprintList,
  type AdditionalAndroidAssetLinkEntry,
} from "../auth/android-assetlinks.utils.js";
import { parseConfiguredOriginsList } from "../auth/trusted-origins.utils.js";

function findRootEnvPath(startDir: string): string | null {
  let dir = startDir;
  for (let i = 0; i < 8; i += 1) {
    if (
      existsSync(resolve(dir, "turbo.json")) ||
      existsSync(resolve(dir, "bun.lock"))
    ) {
      return resolve(dir, ".env");
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function applyEnvFile(filePath: string | null | undefined): void {
  if (!filePath) return;
  const resolved = resolve(filePath);
  if (!existsSync(resolved)) return;
  try {
    const parsed = dotenv.parse(readFileSync(resolved, "utf8"));
    for (const [key, value] of Object.entries(parsed)) {
      const current = process.env[key];
      if (current === undefined || current.trim() === "") {
        if (value.trim() !== "") {
          process.env[key] = value;
        }
      }
    }
  } catch {
    // Ignore unreadable optional .env files
  }
}

export function loadRuntimeEnvFiles(): void {
  const explicitEnvFile =
    process.env.ENV_FILE?.trim() || process.env.SCACE_ENV_FILE?.trim();
  const rootEnvPath = findRootEnvPath(dirname(fileURLToPath(import.meta.url)));
  const candidates = [
    explicitEnvFile,
    resolve(process.cwd(), ".env"),
    rootEnvPath,
    resolve(process.cwd(), "../../.env"),
  ];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (!candidate) continue;
    const normalized = resolve(candidate);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    applyEnvFile(normalized);
  }
}

loadRuntimeEnvFiles();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().min(1).default("0.0.0.0"),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://scace:scace_dev_password@localhost:5432/scace_db?schema=public"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  REDIS_KEY_PREFIX: z.string().default("scace:"),
  BETTER_AUTH_SECRET: z.string().optional(),
  BETTER_AUTH_URL: z.string().url().optional(),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default(
      "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3001,http://localhost:5173,https://auth.scace.io",
    ),
  BETTER_AUTH_CORS: z.string().optional(),
  BETTER_AUTH_TRUSTED_ORIGINS: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z
    .string()
    .trim()
    .min(1)
    .default("Scace <onboarding@resend.dev>"),
  RUSTFS_ENDPOINT: z.string().url().default("http://localhost:9000"),
  RUSTFS_PUBLIC_ENDPOINT: z.string().url().optional(),
  RUSTFS_REGION: z.string().trim().min(1).default("us-east-1"),
  RUSTFS_ACCESS_KEY: z.string().optional(),
  RUSTFS_SECRET_KEY: z.string().optional(),
  RUSTFS_BUCKET_PREFIX: z
    .string()
    .trim()
    .min(2)
    .max(24)
    .regex(/^[a-z0-9-]+$/)
    .default("scace-org-"),
  STORAGE_DEFAULT_QUOTA_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(1_073_741_824),
  STORAGE_MAX_FILE_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(104_857_600),
  STORAGE_PRESIGN_EXPIRES_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(3600)
    .default(900),
  CRM_ENCRYPTION_KEY: z.string().optional(),
  CRM_ALLOW_PRIVATE_URLS: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  CRM_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(60000)
    .default(10000),
  CUSTOMERMATES_BASE_URL: z.string().url().optional(),
  CUSTOMERMATES_PROVISIONING_API_KEY: z.string().optional(),
  CUSTOMERMATES_WEBHOOK_SECRET: z.string().optional(),
  CUSTOMERMATES_AUTO_PROVISION: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  CUSTOMERMATES_SANDBOX_MODE: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  CUSTOMERMATES_WORKSPACE_SLUG_PREFIX: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .regex(/^[a-z0-9-]+$/)
    .default("scace-"),
  APP_URL: z.string().url().optional(),
  AUTH_PORTAL_URL: z.string().url().optional(),
  POS_APP_URL: z.string().url().optional(),
  PRODUCTION_APP_URL: z.string().url().optional(),
  TENANT_APP_DOMAIN: z.string().trim().min(1).default("app.scace.io"),
  CUSTOMER_AUTH_DOMAIN: z
    .string()
    .trim()
    .min(1)
    .default("customers.auth.scace.io"),
  AUTH_COOKIE_DOMAIN: z.string().optional(),
  AUTH_TOKEN_ENCRYPTION_KEY: z.string().optional(),
  OAUTH_ISSUER_URL: z.string().url().optional(),
  OAUTH_ACCESS_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(86400)
    .default(900),
  OAUTH_REFRESH_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(300)
    .max(31536000)
    .default(2592000),
  CUSTOMER_AUTH_JWT_SECRET: z.string().optional(),
  CUSTOMER_ACCESS_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(3600)
    .default(900),
  CUSTOMER_REFRESH_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(300)
    .max(31536000)
    .default(2592000),
  CUSTOMER_OTP_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(120)
    .max(1800)
    .default(600),
  AUTH_ALLOWED_REDIRECT_ORIGINS: z.string().optional(),
  CUSTOMER_ALLOWED_REDIRECT_ORIGINS: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional(),
  MICROSOFT_OAUTH_CLIENT_ID: z.string().optional(),
  MICROSOFT_OAUTH_CLIENT_SECRET: z.string().optional(),
  MICROSOFT_OAUTH_TENANT_ID: z.string().default("common"),
  GITHUB_OAUTH_CLIENT_ID: z.string().optional(),
  GITHUB_OAUTH_CLIENT_SECRET: z.string().optional(),
  OIDC_SSO_CLIENT_ID: z.string().optional(),
  OIDC_SSO_CLIENT_SECRET: z.string().optional(),
  OIDC_SSO_ISSUER_URL: z.string().url().optional(),
  SENTRY_DSN: z.string().optional(),
  SENTRY_ENVIRONMENT: z.string().optional(),
  SENTRY_RELEASE: z.string().optional(),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(1.0),
  SENTRY_CAPTURE_4XX: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  POSTHOG_API_KEY: z.string().optional(),
  POSTHOG_PROJECT_TOKEN: z.string().optional(),
  POSTHOG_HOST: z.string().url().default("https://us.i.posthog.com"),
  POSTHOG_PERSONAL_API_KEY: z.string().optional(),
  POSTHOG_ENABLED: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  PAYMENTS_ENCRYPTION_KEY: z.string().optional(),
  MPESA_PUBLIC_CALLBACK_BASE_URL: z.string().url().optional(),
  MPESA_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(60000)
    .default(15000),
  KRA_ENCRYPTION_KEY: z.string().optional(),
  KRA_ENABLED_PROVIDERS: z.string().default("DIRECT_ETIMS,DIGITAX,CUSTOM_REST"),
  KRA_DEFAULT_PROVIDER: z
    .enum(["DIRECT_ETIMS", "DIGITAX", "CUSTOM_REST"])
    .default("DIGITAX"),
  KRA_GLOBAL_AVAILABILITY: z
    .enum(["ALL_ORGS", "PLAN_GATED"])
    .default("PLAN_GATED"),
  KRA_ALLOW_PRIVATE_URLS: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  KRA_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(60000)
    .default(15000),
  KRA_OUTBOX_WORKER_ENABLED: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  KRA_ETIMS_SANDBOX_URL: z
    .string()
    .url()
    .default("https://etims-api-sbx.kra.go.ke"),
  KRA_ETIMS_PROD_URL: z.string().url().default("https://etims-api.kra.go.ke"),
  KRA_ETIMS_API_KEY: z.string().optional(),
  KRA_DIGITAX_BASE_URL: z.string().url().default("https://api.digitax.tech"),
  KRA_DIGITAX_PLATFORM_API_KEY: z.string().optional(),
  KRA_CUSTOM_REST_DEFAULT_URL: z.string().url().optional(),
  COMMUNICATION_WEBHOOK_ENCRYPTION_KEY: z.string().optional(),
  COMMUNICATION_ALLOW_PRIVATE_WEBHOOKS: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  COMMUNICATION_WEBHOOK_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(30000)
    .default(10000),
  EXPIRY_SCANNER_ENABLED: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  REPORT_SCHEDULER_ENABLED: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  OUTBOX_DISPATCHER_ENABLED: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  SYSTEM_ADMIN_EMAILS: z.string().optional(),
  BILLING_DEFAULT_TRIAL_DAYS: z.coerce.number().int().min(0).max(365).default(14),
  BILLING_DEFAULT_GRACE_DAYS: z.coerce.number().int().min(0).max(90).default(7),
  BILLING_AUTO_PROVISION_TRIAL: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  BILLING_ENFORCEMENT_ENABLED: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  BILLING_ENCRYPTION_KEY: z.string().optional(),
  ANDROID_APP_PACKAGE_NAME: z
    .string()
    .trim()
    .min(1)
    .default(DEFAULT_ANDROID_PACKAGE_NAME),
  ANDROID_APP_SHA256_FINGERPRINTS: z.string().optional(),
  ANDROID_ADDITIONAL_ASSET_LINKS: z.string().optional(),
  PASSKEY_RP_ID: z.string().optional(),
  PASSKEY_RP_NAME: z.string().trim().min(1).default("Scace"),
  PASSKEY_ALLOWED_ORIGINS: z.string().optional(),
  TEMPORAL_ENABLED: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  TEMPORAL_ADDRESS: z.string().optional(),
  TEMPORAL_NAMESPACE: z.string().trim().min(1).default("default"),
  TEMPORAL_TASK_QUEUE: z.string().trim().min(1).default("scace-org-workflows"),
  TEMPORAL_TLS_ENABLED: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  TEMPORAL_SERVER_NAME_OVERRIDE: z.string().optional(),
  TEMPORAL_API_KEY: z.string().optional(),
  TEMPORAL_CLIENT_CERT_PEM: z.string().optional(),
  TEMPORAL_CLIENT_CERT_PATH: z.string().optional(),
  TEMPORAL_CLIENT_KEY_PEM: z.string().optional(),
  TEMPORAL_CLIENT_KEY_PATH: z.string().optional(),
  TEMPORAL_ROOT_CA_PEM: z.string().optional(),
  TEMPORAL_ROOT_CA_PATH: z.string().optional(),
  TEMPORAL_EMBEDDED_WORKER_ENABLED: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  TEMPORAL_CONNECT_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(500)
    .max(30000)
    .default(3000),
  TEMPORAL_MAX_CONCURRENT_ACTIVITIES: z.coerce
    .number()
    .int()
    .min(1)
    .max(500)
    .default(25),
  TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS: z.coerce
    .number()
    .int()
    .min(1)
    .max(500)
    .default(25),
  FCM_ENABLED: z
    .string()
    .optional()
    .transform((v) =>
      v === undefined || v.trim() === ""
        ? undefined
        : v.trim().toLowerCase() === "true" || v.trim() === "1",
    ),
  FCM_PROJECT_ID: z.string().optional(),
  FCM_SERVICE_ACCOUNT_JSON: z.string().optional(),
  FCM_SERVICE_ACCOUNT_PATH: z.string().optional(),
});

export type AppEnv = Omit<
  z.infer<typeof envSchema>,
  | "BETTER_AUTH_SECRET"
  | "BETTER_AUTH_URL"
  | "CORS_ALLOWED_ORIGINS"
  | "BETTER_AUTH_CORS"
  | "BETTER_AUTH_TRUSTED_ORIGINS"
  | "RESEND_API_KEY"
  | "RUSTFS_ACCESS_KEY"
  | "RUSTFS_SECRET_KEY"
  | "RUSTFS_PUBLIC_ENDPOINT"
  | "CRM_ENCRYPTION_KEY"
  | "CRM_ALLOW_PRIVATE_URLS"
  | "CUSTOMERMATES_BASE_URL"
  | "CUSTOMERMATES_PROVISIONING_API_KEY"
  | "CUSTOMERMATES_WEBHOOK_SECRET"
  | "CUSTOMERMATES_AUTO_PROVISION"
  | "CUSTOMERMATES_SANDBOX_MODE"
  | "APP_URL"
  | "AUTH_PORTAL_URL"
  | "POS_APP_URL"
  | "PRODUCTION_APP_URL"
  | "AUTH_COOKIE_DOMAIN"
  | "AUTH_TOKEN_ENCRYPTION_KEY"
  | "OAUTH_ISSUER_URL"
  | "GOOGLE_OAUTH_CLIENT_ID"
  | "GOOGLE_OAUTH_CLIENT_SECRET"
  | "MICROSOFT_OAUTH_CLIENT_ID"
  | "MICROSOFT_OAUTH_CLIENT_SECRET"
  | "GITHUB_OAUTH_CLIENT_ID"
  | "GITHUB_OAUTH_CLIENT_SECRET"
  | "OIDC_SSO_CLIENT_ID"
  | "OIDC_SSO_CLIENT_SECRET"
  | "OIDC_SSO_ISSUER_URL"
  | "SENTRY_DSN"
  | "SENTRY_ENVIRONMENT"
  | "SENTRY_RELEASE"
  | "SENTRY_CAPTURE_4XX"
  | "POSTHOG_API_KEY"
  | "POSTHOG_PROJECT_TOKEN"
  | "POSTHOG_PERSONAL_API_KEY"
  | "POSTHOG_ENABLED"
  | "PAYMENTS_ENCRYPTION_KEY"
  | "MPESA_PUBLIC_CALLBACK_BASE_URL"
  | "SYSTEM_ADMIN_EMAILS"
  | "BILLING_AUTO_PROVISION_TRIAL"
  | "BILLING_ENFORCEMENT_ENABLED"
  | "BILLING_ENCRYPTION_KEY"
  | "CUSTOMER_AUTH_JWT_SECRET"
  | "AUTH_ALLOWED_REDIRECT_ORIGINS"
  | "CUSTOMER_ALLOWED_REDIRECT_ORIGINS"
  | "ANDROID_APP_SHA256_FINGERPRINTS"
  | "ANDROID_ADDITIONAL_ASSET_LINKS"
  | "PASSKEY_RP_ID"
  | "PASSKEY_ALLOWED_ORIGINS"
  | "TEMPORAL_ENABLED"
  | "TEMPORAL_ADDRESS"
  | "TEMPORAL_TLS_ENABLED"
  | "TEMPORAL_SERVER_NAME_OVERRIDE"
  | "TEMPORAL_API_KEY"
  | "TEMPORAL_CLIENT_CERT_PEM"
  | "TEMPORAL_CLIENT_CERT_PATH"
  | "TEMPORAL_CLIENT_KEY_PEM"
  | "TEMPORAL_CLIENT_KEY_PATH"
  | "TEMPORAL_ROOT_CA_PEM"
  | "TEMPORAL_ROOT_CA_PATH"
  | "TEMPORAL_EMBEDDED_WORKER_ENABLED"
  | "FCM_ENABLED"
  | "FCM_PROJECT_ID"
  | "FCM_SERVICE_ACCOUNT_JSON"
  | "FCM_SERVICE_ACCOUNT_PATH"
  | "KRA_ENCRYPTION_KEY"
  | "KRA_ENABLED_PROVIDERS"
  | "KRA_ALLOW_PRIVATE_URLS"
  | "KRA_OUTBOX_WORKER_ENABLED"
  | "KRA_ETIMS_API_KEY"
  | "KRA_DIGITAX_PLATFORM_API_KEY"
  | "KRA_CUSTOM_REST_DEFAULT_URL"
> & {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  CORS_ALLOWED_ORIGINS: string[];
  BETTER_AUTH_CORS: string[];
  BETTER_AUTH_TRUSTED_ORIGINS: string[];
  RESEND_API_KEY: string | null;
  RUSTFS_ACCESS_KEY: string | null;
  RUSTFS_SECRET_KEY: string | null;
  RUSTFS_PUBLIC_ENDPOINT: string;
  CRM_ENCRYPTION_KEY: string | null;
  CRM_ALLOW_PRIVATE_URLS: boolean;
  CUSTOMERMATES_BASE_URL: string | null;
  CUSTOMERMATES_PROVISIONING_API_KEY: string | null;
  CUSTOMERMATES_WEBHOOK_SECRET: string | null;
  CUSTOMERMATES_AUTO_PROVISION: boolean;
  CUSTOMERMATES_SANDBOX_MODE: boolean;
  CUSTOMERMATES_WORKSPACE_SLUG_PREFIX: string;
  APP_URL: string;
  AUTH_PORTAL_URL: string;
  POS_APP_URL: string;
  PRODUCTION_APP_URL: string;
  AUTH_COOKIE_DOMAIN: string | null;
  AUTH_TOKEN_ENCRYPTION_KEY: string | null;
  OAUTH_ISSUER_URL: string;
  GOOGLE_OAUTH_CLIENT_ID: string | null;
  GOOGLE_OAUTH_CLIENT_SECRET: string | null;
  MICROSOFT_OAUTH_CLIENT_ID: string | null;
  MICROSOFT_OAUTH_CLIENT_SECRET: string | null;
  GITHUB_OAUTH_CLIENT_ID: string | null;
  GITHUB_OAUTH_CLIENT_SECRET: string | null;
  OIDC_SSO_CLIENT_ID: string | null;
  OIDC_SSO_CLIENT_SECRET: string | null;
  OIDC_SSO_ISSUER_URL: string | null;
  SENTRY_DSN: string | null;
  SENTRY_ENVIRONMENT: string;
  SENTRY_RELEASE: string | null;
  SENTRY_CAPTURE_4XX: boolean;
  POSTHOG_API_KEY: string | null;
  POSTHOG_PERSONAL_API_KEY: string | null;
  POSTHOG_ENABLED: boolean;
  PAYMENTS_ENCRYPTION_KEY: string | null;
  MPESA_PUBLIC_CALLBACK_BASE_URL: string;
  KRA_ENCRYPTION_KEY: string | null;
  KRA_ENABLED_PROVIDERS: ("DIRECT_ETIMS" | "DIGITAX" | "CUSTOM_REST")[];
  KRA_DEFAULT_PROVIDER: "DIRECT_ETIMS" | "DIGITAX" | "CUSTOM_REST";
  KRA_GLOBAL_AVAILABILITY: "ALL_ORGS" | "PLAN_GATED";
  KRA_ALLOW_PRIVATE_URLS: boolean;
  KRA_REQUEST_TIMEOUT_MS: number;
  KRA_OUTBOX_WORKER_ENABLED: boolean;
  KRA_ETIMS_SANDBOX_URL: string;
  KRA_ETIMS_PROD_URL: string;
  KRA_ETIMS_API_KEY: string | null;
  KRA_DIGITAX_BASE_URL: string;
  KRA_DIGITAX_PLATFORM_API_KEY: string | null;
  KRA_CUSTOM_REST_DEFAULT_URL: string | null;
  SYSTEM_ADMIN_EMAILS: string[];
  BILLING_AUTO_PROVISION_TRIAL: boolean;
  BILLING_ENFORCEMENT_ENABLED: boolean;
  BILLING_ENCRYPTION_KEY: string | null;
  CUSTOMER_AUTH_JWT_SECRET: string | null;
  AUTH_ALLOWED_REDIRECT_ORIGINS: string[];
  CUSTOMER_ALLOWED_REDIRECT_ORIGINS: string[];
  ANDROID_APP_PACKAGE_NAME: string;
  ANDROID_APP_SHA256_FINGERPRINTS: string[];
  ANDROID_ADDITIONAL_ASSET_LINKS: AdditionalAndroidAssetLinkEntry[];
  PASSKEY_RP_ID: string | null;
  PASSKEY_RP_NAME: string;
  PASSKEY_ALLOWED_ORIGINS: string[];
  TEMPORAL_ENABLED: boolean;
  TEMPORAL_ADDRESS: string | null;
  TEMPORAL_NAMESPACE: string;
  TEMPORAL_TASK_QUEUE: string;
  TEMPORAL_TLS_ENABLED: boolean;
  TEMPORAL_SERVER_NAME_OVERRIDE: string | null;
  TEMPORAL_API_KEY: string | null;
  TEMPORAL_CLIENT_CERT_PEM: string | null;
  TEMPORAL_CLIENT_CERT_PATH: string | null;
  TEMPORAL_CLIENT_KEY_PEM: string | null;
  TEMPORAL_CLIENT_KEY_PATH: string | null;
  TEMPORAL_ROOT_CA_PEM: string | null;
  TEMPORAL_ROOT_CA_PATH: string | null;
  TEMPORAL_EMBEDDED_WORKER_ENABLED: boolean;
  TEMPORAL_CONNECT_TIMEOUT_MS: number;
  TEMPORAL_MAX_CONCURRENT_ACTIVITIES: number;
  TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS: number;
  FCM_ENABLED: boolean;
  FCM_PROJECT_ID: string | null;
  FCM_SERVICE_ACCOUNT_JSON: string | null;
  FCM_SERVICE_ACCOUNT_PATH: string | null;
};

let cachedEnv: AppEnv | null = null;
const ephemeralDevSecret = randomBytes(32).toString("hex");

function trimOptional(val: string | undefined): string | null {
  return val && val.trim().length > 0 ? val.trim() : null;
}

const UNQUOTE_ENV_KEYS = new Set<string>([
  "APP_URL",
  "BETTER_AUTH_URL",
  "AUTH_PORTAL_URL",
  "POS_APP_URL",
  "PRODUCTION_APP_URL",
  "OAUTH_ISSUER_URL",
  "TENANT_APP_DOMAIN",
  "CUSTOMER_AUTH_DOMAIN",
  "AUTH_COOKIE_DOMAIN",
  "CORS_ALLOWED_ORIGINS",
  "BETTER_AUTH_CORS",
  "BETTER_AUTH_TRUSTED_ORIGINS",
  "AUTH_ALLOWED_REDIRECT_ORIGINS",
  "CUSTOMER_ALLOWED_REDIRECT_ORIGINS",
  "PASSKEY_ALLOWED_ORIGINS",
  "PASSKEY_RP_ID",
  "RUSTFS_ENDPOINT",
  "RUSTFS_PUBLIC_ENDPOINT",
  "POSTHOG_HOST",
  "CRM_ENCRYPTION_KEY",
  "CUSTOMERMATES_BASE_URL",
  "CUSTOMERMATES_PROVISIONING_API_KEY",
  "CUSTOMERMATES_WEBHOOK_SECRET",
  "MPESA_PUBLIC_CALLBACK_BASE_URL",
  "KRA_ETIMS_SANDBOX_URL",
  "KRA_ETIMS_PROD_URL",
  "KRA_DIGITAX_BASE_URL",
  "KRA_CUSTOM_REST_DEFAULT_URL",
  "OIDC_SSO_ISSUER_URL",
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
]);

function stripMatchingOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeProcessEnv(
  rawEnv: NodeJS.ProcessEnv,
): Record<string, string | undefined> {
  const normalized: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(rawEnv)) {
    if (typeof value !== "string") {
      normalized[key] = value;
      continue;
    }
    const candidate = UNQUOTE_ENV_KEYS.has(key)
      ? stripMatchingOuterQuotes(value)
      : value;
    if (candidate.trim() === "") {
      normalized[key] = undefined;
    } else {
      normalized[key] = candidate;
    }
  }
  return normalized;
}

export function resetEnvCacheForTesting(): void {
  cachedEnv = null;
}

export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  loadRuntimeEnvFiles();
  const parsed = envSchema.parse(normalizeProcessEnv(process.env));
  const nginxPort = process.env.NGINX_PORT ? Number(process.env.NGINX_PORT) : undefined;
  const resolvedPort =
    nginxPort && parsed.PORT === nginxPort
      ? Number(process.env.DEFAULT_APP_PORT || 3000)
      : parsed.PORT;

  if (
    parsed.NODE_ENV === "production" &&
    (!parsed.BETTER_AUTH_SECRET || parsed.BETTER_AUTH_SECRET.length < 32)
  ) {
    console.warn(
      "[AI Studio] BETTER_AUTH_SECRET not configured (>=32 chars) — using ephemeral fallback secret. Set BETTER_AUTH_SECRET in your environment so sessions and emailed verification links do not fail with 401 INVALID_TOKEN across restarts or replicas.",
    );
  }

  const resendApiKey = trimOptional(parsed.RESEND_API_KEY);

  if (parsed.NODE_ENV === "production") {
    if (!resendApiKey) {
      console.warn(
        "[AI Studio] RESEND_API_KEY not configured in production — transactional email delivery (verification links, OTPs, invitations) will fail until configured.",
      );
    } else if (/@resend\.dev\b/i.test(parsed.RESEND_FROM_EMAIL)) {
      console.warn(
        "[AI Studio] RESEND_FROM_EMAIL uses resend.dev in production — Resend only delivers sandbox emails to your own Resend account email until you configure a verified custom domain.",
      );
    }
  }

  const rustfsAccessKey = trimOptional(parsed.RUSTFS_ACCESS_KEY);
  const rustfsSecretKey = trimOptional(parsed.RUSTFS_SECRET_KEY);

  const allowedOrigins = parseConfiguredOriginsList(parsed.CORS_ALLOWED_ORIGINS);
  const parsedBetterAuthCors = parseConfiguredOriginsList(parsed.BETTER_AUTH_CORS);
  const betterAuthCors =
    parsedBetterAuthCors.length > 0 ? parsedBetterAuthCors : allowedOrigins;
  const betterAuthTrustedOrigins = parseConfiguredOriginsList(
    parsed.BETTER_AUTH_TRUSTED_ORIGINS,
  );

  const crmEncryptionKey = trimOptional(parsed.CRM_ENCRYPTION_KEY);
  const explicitAppUrl =
    trimOptional(parsed.APP_URL)?.replace(/\/+$/, "") ?? null;
  const explicitBetterAuthUrl =
    trimOptional(parsed.BETTER_AUTH_URL)?.replace(/\/+$/, "") ?? null;
  const betterAuthUrl =
    explicitBetterAuthUrl ?? explicitAppUrl ?? "http://localhost:3000";
  const appUrl = explicitAppUrl ?? betterAuthUrl;
  const oauthIssuerUrl = (
    trimOptional(parsed.OAUTH_ISSUER_URL) ?? appUrl
  ).replace(/\/+$/, "");

  if (parsed.NODE_ENV === "production") {
    try {
      const issuerHost = new URL(oauthIssuerUrl).hostname
        .toLowerCase()
        .replace(/^\[|\]$/g, "");
      if (
        issuerHost === "localhost" ||
        issuerHost.endsWith(".localhost") ||
        issuerHost === "127.0.0.1" ||
        issuerHost === "::1" ||
        issuerHost === "0.0.0.0"
      ) {
        console.warn(
          `[AI Studio] OAUTH_ISSUER_URL resolves to loopback origin (${oauthIssuerUrl}) in production — set OAUTH_ISSUER_URL (e.g. https://api.scace.io) so OAuth/MCP clients can discover and register against your public API origin.`,
        );
      }
    } catch {
      // Zod already validates URL format above
    }
  }

  cachedEnv = {
    ...parsed,
    PORT: resolvedPort,
    HOST: parsed.HOST,
    BETTER_AUTH_SECRET:
      parsed.BETTER_AUTH_SECRET && parsed.BETTER_AUTH_SECRET.length > 0
        ? parsed.BETTER_AUTH_SECRET
        : ephemeralDevSecret,
    BETTER_AUTH_URL: betterAuthUrl,
    CORS_ALLOWED_ORIGINS: allowedOrigins,
    BETTER_AUTH_CORS: betterAuthCors,
    BETTER_AUTH_TRUSTED_ORIGINS: betterAuthTrustedOrigins,
    RESEND_API_KEY: resendApiKey,
    RUSTFS_ACCESS_KEY: rustfsAccessKey,
    RUSTFS_SECRET_KEY: rustfsSecretKey,
    RUSTFS_PUBLIC_ENDPOINT: parsed.RUSTFS_PUBLIC_ENDPOINT ?? parsed.RUSTFS_ENDPOINT,
    CRM_ENCRYPTION_KEY: crmEncryptionKey,
    CRM_ALLOW_PRIVATE_URLS: parsed.CRM_ALLOW_PRIVATE_URLS ?? false,
    CUSTOMERMATES_BASE_URL: trimOptional(parsed.CUSTOMERMATES_BASE_URL)?.replace(/\/+$/, "") ?? null,
    CUSTOMERMATES_PROVISIONING_API_KEY: trimOptional(parsed.CUSTOMERMATES_PROVISIONING_API_KEY),
    CUSTOMERMATES_WEBHOOK_SECRET: trimOptional(parsed.CUSTOMERMATES_WEBHOOK_SECRET),
    CUSTOMERMATES_AUTO_PROVISION: parsed.CUSTOMERMATES_AUTO_PROVISION ?? true,
    CUSTOMERMATES_SANDBOX_MODE: parsed.CUSTOMERMATES_SANDBOX_MODE ?? false,
    CUSTOMERMATES_WORKSPACE_SLUG_PREFIX: parsed.CUSTOMERMATES_WORKSPACE_SLUG_PREFIX,
    APP_URL: appUrl,
    AUTH_PORTAL_URL: (
      trimOptional(parsed.AUTH_PORTAL_URL) ?? "https://auth.scace.io"
    ).replace(/\/+$/, ""),
    POS_APP_URL: (
      trimOptional(parsed.POS_APP_URL) ?? "http://localhost:5173"
    ).replace(/\/+$/, ""),
    PRODUCTION_APP_URL: (
      trimOptional(parsed.PRODUCTION_APP_URL) ?? "https://production.scace.io"
    ).replace(/\/+$/, ""),
    AUTH_COOKIE_DOMAIN: trimOptional(parsed.AUTH_COOKIE_DOMAIN),
    AUTH_TOKEN_ENCRYPTION_KEY: trimOptional(parsed.AUTH_TOKEN_ENCRYPTION_KEY),
    OAUTH_ISSUER_URL: oauthIssuerUrl,
    GOOGLE_OAUTH_CLIENT_ID: trimOptional(parsed.GOOGLE_OAUTH_CLIENT_ID),
    GOOGLE_OAUTH_CLIENT_SECRET: trimOptional(parsed.GOOGLE_OAUTH_CLIENT_SECRET),
    MICROSOFT_OAUTH_CLIENT_ID: trimOptional(parsed.MICROSOFT_OAUTH_CLIENT_ID),
    MICROSOFT_OAUTH_CLIENT_SECRET: trimOptional(parsed.MICROSOFT_OAUTH_CLIENT_SECRET),
    GITHUB_OAUTH_CLIENT_ID: trimOptional(parsed.GITHUB_OAUTH_CLIENT_ID),
    GITHUB_OAUTH_CLIENT_SECRET: trimOptional(parsed.GITHUB_OAUTH_CLIENT_SECRET),
    OIDC_SSO_CLIENT_ID: trimOptional(parsed.OIDC_SSO_CLIENT_ID),
    OIDC_SSO_CLIENT_SECRET: trimOptional(parsed.OIDC_SSO_CLIENT_SECRET),
    OIDC_SSO_ISSUER_URL: trimOptional(parsed.OIDC_SSO_ISSUER_URL),
    SENTRY_DSN: trimOptional(parsed.SENTRY_DSN),
    SENTRY_ENVIRONMENT:
      trimOptional(parsed.SENTRY_ENVIRONMENT) ?? parsed.NODE_ENV,
    SENTRY_RELEASE: trimOptional(parsed.SENTRY_RELEASE),
    SENTRY_CAPTURE_4XX: parsed.SENTRY_CAPTURE_4XX ?? true,
    POSTHOG_API_KEY:
      trimOptional(parsed.POSTHOG_API_KEY) ??
      trimOptional(parsed.POSTHOG_PROJECT_TOKEN),
    POSTHOG_HOST: parsed.POSTHOG_HOST.replace(/\/+$/, ""),
    POSTHOG_PERSONAL_API_KEY: trimOptional(parsed.POSTHOG_PERSONAL_API_KEY),
    POSTHOG_ENABLED:
      (parsed.POSTHOG_ENABLED ?? true) &&
      (trimOptional(parsed.POSTHOG_API_KEY) ??
        trimOptional(parsed.POSTHOG_PROJECT_TOKEN)) !== null,
    PAYMENTS_ENCRYPTION_KEY: trimOptional(parsed.PAYMENTS_ENCRYPTION_KEY),
    MPESA_PUBLIC_CALLBACK_BASE_URL: (
      trimOptional(parsed.MPESA_PUBLIC_CALLBACK_BASE_URL) ?? appUrl
    ).replace(/\/+$/, ""),
    MPESA_REQUEST_TIMEOUT_MS: parsed.MPESA_REQUEST_TIMEOUT_MS,
    KRA_ENCRYPTION_KEY: trimOptional(parsed.KRA_ENCRYPTION_KEY),
    KRA_ENABLED_PROVIDERS: parsed.KRA_ENABLED_PROVIDERS.split(",")
      .map((item) => item.trim().toUpperCase())
      .filter(
        (item): item is "DIRECT_ETIMS" | "DIGITAX" | "CUSTOM_REST" =>
          item === "DIRECT_ETIMS" ||
          item === "DIGITAX" ||
          item === "CUSTOM_REST",
      ),
    KRA_DEFAULT_PROVIDER: parsed.KRA_DEFAULT_PROVIDER,
    KRA_GLOBAL_AVAILABILITY: parsed.KRA_GLOBAL_AVAILABILITY,
    KRA_ALLOW_PRIVATE_URLS: parsed.KRA_ALLOW_PRIVATE_URLS ?? false,
    KRA_REQUEST_TIMEOUT_MS: parsed.KRA_REQUEST_TIMEOUT_MS,
    KRA_OUTBOX_WORKER_ENABLED: parsed.KRA_OUTBOX_WORKER_ENABLED ?? true,
    KRA_ETIMS_SANDBOX_URL: parsed.KRA_ETIMS_SANDBOX_URL.replace(/\/+$/, ""),
    KRA_ETIMS_PROD_URL: parsed.KRA_ETIMS_PROD_URL.replace(/\/+$/, ""),
    KRA_ETIMS_API_KEY: trimOptional(parsed.KRA_ETIMS_API_KEY),
    KRA_DIGITAX_BASE_URL: parsed.KRA_DIGITAX_BASE_URL.replace(/\/+$/, ""),
    KRA_DIGITAX_PLATFORM_API_KEY: trimOptional(
      parsed.KRA_DIGITAX_PLATFORM_API_KEY,
    ),
    KRA_CUSTOM_REST_DEFAULT_URL:
      trimOptional(parsed.KRA_CUSTOM_REST_DEFAULT_URL)?.replace(/\/+$/, "") ??
      null,
    SYSTEM_ADMIN_EMAILS: (parsed.SYSTEM_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.length > 0),
    BILLING_DEFAULT_TRIAL_DAYS: parsed.BILLING_DEFAULT_TRIAL_DAYS,
    BILLING_DEFAULT_GRACE_DAYS: parsed.BILLING_DEFAULT_GRACE_DAYS,
    BILLING_AUTO_PROVISION_TRIAL: parsed.BILLING_AUTO_PROVISION_TRIAL ?? true,
    BILLING_ENFORCEMENT_ENABLED: parsed.BILLING_ENFORCEMENT_ENABLED ?? true,
    BILLING_ENCRYPTION_KEY: trimOptional(parsed.BILLING_ENCRYPTION_KEY),
    CUSTOMER_AUTH_JWT_SECRET: trimOptional(parsed.CUSTOMER_AUTH_JWT_SECRET),
    AUTH_ALLOWED_REDIRECT_ORIGINS: parseConfiguredOriginsList(
      parsed.AUTH_ALLOWED_REDIRECT_ORIGINS,
    ),
    CUSTOMER_ALLOWED_REDIRECT_ORIGINS: parseConfiguredOriginsList(
      parsed.CUSTOMER_ALLOWED_REDIRECT_ORIGINS,
    ),
    ANDROID_APP_PACKAGE_NAME: parsed.ANDROID_APP_PACKAGE_NAME,
    ANDROID_APP_SHA256_FINGERPRINTS: parseFingerprintList(
      parsed.ANDROID_APP_SHA256_FINGERPRINTS,
    ),
    ANDROID_ADDITIONAL_ASSET_LINKS: parseAndroidAdditionalAssetLinks(
      parsed.ANDROID_ADDITIONAL_ASSET_LINKS,
    ),
    PASSKEY_RP_ID: trimOptional(parsed.PASSKEY_RP_ID),
    PASSKEY_RP_NAME: parsed.PASSKEY_RP_NAME,
    PASSKEY_ALLOWED_ORIGINS: parseConfiguredOriginsList(
      parsed.PASSKEY_ALLOWED_ORIGINS,
    ),
    TEMPORAL_ENABLED:
      parsed.TEMPORAL_ENABLED ??
      (trimOptional(parsed.TEMPORAL_ADDRESS) !== null &&
        parsed.NODE_ENV !== "test"),
    TEMPORAL_ADDRESS: trimOptional(parsed.TEMPORAL_ADDRESS),
    TEMPORAL_NAMESPACE: parsed.TEMPORAL_NAMESPACE,
    TEMPORAL_TASK_QUEUE: parsed.TEMPORAL_TASK_QUEUE,
    TEMPORAL_TLS_ENABLED:
      parsed.TEMPORAL_TLS_ENABLED ??
      (trimOptional(parsed.TEMPORAL_API_KEY) !== null ||
        trimOptional(parsed.TEMPORAL_CLIENT_CERT_PEM) !== null ||
        trimOptional(parsed.TEMPORAL_CLIENT_CERT_PATH) !== null),
    TEMPORAL_SERVER_NAME_OVERRIDE: trimOptional(
      parsed.TEMPORAL_SERVER_NAME_OVERRIDE,
    ),
    TEMPORAL_API_KEY: trimOptional(parsed.TEMPORAL_API_KEY),
    TEMPORAL_CLIENT_CERT_PEM: trimOptional(parsed.TEMPORAL_CLIENT_CERT_PEM),
    TEMPORAL_CLIENT_CERT_PATH: trimOptional(parsed.TEMPORAL_CLIENT_CERT_PATH),
    TEMPORAL_CLIENT_KEY_PEM: trimOptional(parsed.TEMPORAL_CLIENT_KEY_PEM),
    TEMPORAL_CLIENT_KEY_PATH: trimOptional(parsed.TEMPORAL_CLIENT_KEY_PATH),
    TEMPORAL_ROOT_CA_PEM: trimOptional(parsed.TEMPORAL_ROOT_CA_PEM),
    TEMPORAL_ROOT_CA_PATH: trimOptional(parsed.TEMPORAL_ROOT_CA_PATH),
    TEMPORAL_EMBEDDED_WORKER_ENABLED:
      parsed.TEMPORAL_EMBEDDED_WORKER_ENABLED ?? true,
    TEMPORAL_CONNECT_TIMEOUT_MS: parsed.TEMPORAL_CONNECT_TIMEOUT_MS,
    TEMPORAL_MAX_CONCURRENT_ACTIVITIES:
      parsed.TEMPORAL_MAX_CONCURRENT_ACTIVITIES,
    TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS:
      parsed.TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS,
    FCM_ENABLED:
      parsed.FCM_ENABLED ??
      (trimOptional(parsed.FCM_SERVICE_ACCOUNT_JSON) !== null ||
        trimOptional(parsed.FCM_SERVICE_ACCOUNT_PATH) !== null),
    FCM_PROJECT_ID: trimOptional(parsed.FCM_PROJECT_ID),
    FCM_SERVICE_ACCOUNT_JSON: trimOptional(parsed.FCM_SERVICE_ACCOUNT_JSON),
    FCM_SERVICE_ACCOUNT_PATH: trimOptional(parsed.FCM_SERVICE_ACCOUNT_PATH),
  };

  return cachedEnv;
}
