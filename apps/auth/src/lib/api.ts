import {
  createScaceClient,
  isScaceApiError,
  ScaceApiError,
  type EmailOtpType,
  type ScaceSdk,
  type ValidationIssue,
} from "@scace/sdk";
import type { usePostHog } from "@posthog/react";

export const FALLBACK_API_URL = "https://auth.scace.io";
export const TENANT_APP_DOMAIN = "app.scace.io";
export const CUSTOMER_AUTH_DOMAIN = "customers.auth.scace.io";

export interface ScaceAuthRuntimeConfig {
  apiUrl: string;
  publicApiUrl: string;
  tenantAppDomain: string;
  customerAuthDomain: string;
  allowedRedirectOrigins: string[];
}

declare global {
  interface Window {
    __SCACE_RUNTIME_CONFIG__?: Partial<ScaceAuthRuntimeConfig>;
  }
}

export type SuiteSelection = "full" | "erp" | "pos";

export interface PendingAuthFlow {
  email: string;
  mode: EmailOtpType;
  redirectTo?: string;
  pendingOrganization?: {
    name: string;
    slug: string;
    suite: SuiteSelection;
  };
  pendingInvitationId?: string;
  pendingInvitationOrgId?: string;
  rememberMe?: boolean;
}

export interface WorkspaceMembership {
  memberId: string;
  role: string;
  id: string;
  name: string;
  slug: string;
  logo?: string | null;
}

export interface PendingOrganizationInvitation {
  id: string;
  status: string;
  expired?: boolean;
  expiresAt: string;
  role: string;
  email: string | null;
  emailMasked?: string;
  organization: {
    id: string;
    name: string;
    slug: string;
    logo?: string | null;
  };
  inviter: {
    name: string;
    email: string | null;
  };
  grantedApps: string[];
}

export interface MeProfile {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    platformRole: string;
    isSystemAdmin: boolean;
  };
  activeOrganizationId: string | null;
  organizations: WorkspaceMembership[];
  pendingInvitations?: PendingOrganizationInvitation[];
}

const PENDING_FLOW_STORAGE_KEY = "scace.auth.pending_flow";

export function normalizeApiBaseUrl(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return FALLBACK_API_URL;
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
}

export function resolveServerApiUrl(): string {
  if (typeof process !== "undefined" && process.env) {
    return normalizeApiBaseUrl(
      process.env.SCACE_API_URL ||
        process.env.API_URL ||
        process.env.VITE_API_URL,
    );
  }
  return FALLBACK_API_URL;
}

export function getRuntimeConfig(): ScaceAuthRuntimeConfig {
  if (typeof window !== "undefined") {
    const winCfg = window.__SCACE_RUNTIME_CONFIG__;
    const metaEnv =
      typeof import.meta !== "undefined"
        ? ((import.meta as unknown as { env?: Record<string, string | undefined> })
            .env ?? {})
        : {};
    const apiUrl = normalizeApiBaseUrl(
      winCfg?.apiUrl || metaEnv.VITE_API_URL || metaEnv.SCACE_API_URL,
    );
    const publicApiUrl = winCfg?.publicApiUrl?.trim()
      ? normalizeApiBaseUrl(winCfg.publicApiUrl)
      : apiUrl;
    const tenantAppDomain =
      winCfg?.tenantAppDomain?.trim() || TENANT_APP_DOMAIN;
    const customerAuthDomain =
      winCfg?.customerAuthDomain?.trim() || CUSTOMER_AUTH_DOMAIN;
    const allowedRedirectOrigins = Array.isArray(winCfg?.allowedRedirectOrigins)
      ? winCfg.allowedRedirectOrigins
      : [];
    return {
      apiUrl,
      publicApiUrl,
      tenantAppDomain,
      customerAuthDomain,
      allowedRedirectOrigins,
    };
  }

  const env = typeof process !== "undefined" ? process.env : {};
  const apiUrl = resolveServerApiUrl();
  const publicApiRaw =
    env.SCACE_PUBLIC_API_URL ||
    env.PUBLIC_API_URL ||
    env.VITE_API_URL ||
    "";
  const publicApiUrl = publicApiRaw.trim()
    ? normalizeApiBaseUrl(publicApiRaw)
    : apiUrl;
  const tenantAppDomain =
    (
      env.SCACE_TENANT_APP_DOMAIN ||
      env.TENANT_APP_DOMAIN ||
      TENANT_APP_DOMAIN
    ).trim() || TENANT_APP_DOMAIN;
  const customerAuthDomain =
    (
      env.SCACE_CUSTOMER_AUTH_DOMAIN ||
      env.CUSTOMER_AUTH_DOMAIN ||
      CUSTOMER_AUTH_DOMAIN
    ).trim() || CUSTOMER_AUTH_DOMAIN;
  const allowedRedirectOrigins = (
    env.AUTH_ALLOWED_REDIRECT_ORIGINS ||
    env.CORS_ALLOWED_ORIGINS ||
    ""
  )
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0 && v !== "*");

  return {
    apiUrl,
    publicApiUrl,
    tenantAppDomain,
    customerAuthDomain,
    allowedRedirectOrigins,
  };
}

export function getTenantAppDomain(): string {
  return getRuntimeConfig().tenantAppDomain;
}

export function getCustomerAuthDomain(): string {
  return getRuntimeConfig().customerAuthDomain;
}

export function resolveConfiguredFallbackUrl(): string {
  const cfg = getRuntimeConfig();
  return cfg.publicApiUrl || cfg.apiUrl;
}

export function resolveBrowserSdkBaseUrl(forceDirect = false): string {
  if (!forceDirect && typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return resolveConfiguredFallbackUrl();
}

let cachedBrowserSdk: ScaceSdk | null = null;
let cachedDirectSdk: ScaceSdk | null = null;

export function getBrowserSdk(options?: {
  direct?: boolean;
  organizationId?: string;
}): ScaceSdk {
  if (options?.direct) {
    if (!cachedDirectSdk) {
      cachedDirectSdk = createScaceClient({
        baseUrl: resolveConfiguredFallbackUrl(),
        auth: { type: "cookie", credentials: "include" },
        credentials: "include",
      });
    }
    if (options.organizationId !== undefined) {
      cachedDirectSdk.setOrganizationId(options.organizationId);
    }
    return cachedDirectSdk;
  }

  if (!cachedBrowserSdk) {
    cachedBrowserSdk = createScaceClient({
      baseUrl: resolveBrowserSdkBaseUrl(false),
      auth: { type: "cookie", credentials: "include" },
      credentials: "include",
    });
  }

  if (options?.organizationId !== undefined) {
    cachedBrowserSdk.setOrganizationId(options.organizationId);
  }

  return cachedBrowserSdk;
}

export function createServerSdk(cookieHeader?: string | null): ScaceSdk {
  const headers: Record<string, string> = {};
  if (cookieHeader && cookieHeader.trim().length > 0) {
    headers.cookie = cookieHeader;
  }
  return createScaceClient({
    baseUrl: resolveServerApiUrl(),
    auth: { type: "none" },
    headers,
  });
}

export interface FormattedAuthError {
  message: string;
  code?: string;
  statusCode?: number;
  requestId?: string;
  needsEmailVerification: boolean;
}

export function formatAuthError(error: unknown): FormattedAuthError {
  if (isScaceApiError(error) || error instanceof ScaceApiError) {
    const apiError = error as ScaceApiError;
    const lower = (apiError.message || "").toLowerCase();
    const needsVerification =
      apiError.statusCode === 403 &&
      (lower.includes("verify") ||
        lower.includes("verified") ||
        apiError.code === "FORBIDDEN");

    const issues = (apiError.issues || []) as ValidationIssue[];
    const issueSummary =
      issues.length > 0
        ? ` (${issues
            .map((i: ValidationIssue) => (i.path ? `${i.path}: ${i.message}` : i.message))
            .join("; ")})`
        : "";

    return {
      message: `${apiError.message || "Request failed"}${issueSummary}`,
      code: apiError.code,
      statusCode: apiError.statusCode,
      requestId: apiError.requestId ?? undefined,
      needsEmailVerification: needsVerification,
    };
  }

  if (error instanceof Error) {
    return {
      message: error.message,
      needsEmailVerification: false,
    };
  }

  return {
    message: "Authentication request failed. Please try again.",
    needsEmailVerification: false,
  };
}

// Runtime domain defaults are defined at top-level (TENANT_APP_DOMAIN, CUSTOMER_AUTH_DOMAIN)

export const TENANT_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

export const RESERVED_TENANT_SLUGS = new Set<string>([
  "www",
  "api",
  "auth",
  "app",
  "docs",
  "admin",
  "mcp",
  "oauth",
  "mail",
  "cdn",
  "status",
  "support",
  "billing",
  "help",
  "assets",
  "static",
  "staging",
  "dev",
  "test",
  "localhost",
  "scace",
  "root",
  "system",
  "customers",
]);

export type OrganizationModuleSelection = {
  erp: boolean;
  pos: boolean;
  production: boolean;
};

export interface CurrencyOption {
  code: string;
  label: string;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: "KES", label: "KES — Kenyan Shilling" },
  { code: "USD", label: "USD — US Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "UGX", label: "UGX — Ugandan Shilling" },
  { code: "TZS", label: "TZS — Tanzanian Shilling" },
  { code: "RWF", label: "RWF — Rwandan Franc" },
  { code: "NGN", label: "NGN — Nigerian Naira" },
  { code: "ZAR", label: "ZAR — South African Rand" },
  { code: "AED", label: "AED — UAE Dirham" },
  { code: "CAD", label: "CAD — Canadian Dollar" },
  { code: "AUD", label: "AUD — Australian Dollar" },
];

export const PRIORITY_TIMEZONE_OPTIONS: string[] = [
  "Africa/Nairobi",
  "Africa/Kampala",
  "Africa/Dar_es_Salaam",
  "Africa/Kigali",
  "Africa/Lagos",
  "Africa/Johannesburg",
  "Africa/Cairo",
  "UTC",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Dubai",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Asia/Singapore",
];

export function detectBrowserTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && resolved.trim().length > 0) {
      return resolved;
    }
  } catch {
    // Fallback if Intl timezone resolution is unavailable
  }
  return "Africa/Nairobi";
}

export function getTimezoneOptions(preferredTimezone?: string): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const pushUnique = (tz: string | undefined) => {
    const clean = tz?.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    ordered.push(clean);
  };

  pushUnique(preferredTimezone);
  for (const tz of PRIORITY_TIMEZONE_OPTIONS) {
    pushUnique(tz);
  }

  try {
    const intlObj = Intl as unknown as {
      supportedValuesOf?: (key: string) => string[];
    };
    if (typeof intlObj.supportedValuesOf === "function") {
      for (const tz of intlObj.supportedValuesOf("timeZone")) {
        pushUnique(tz);
      }
    }
  } catch {
    // Ignore unsupported Intl.supportedValuesOf environments
  }

  return ordered;
}

export function sanitizeSlugInput(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 48);
}

export function validateTenantSlug(rawSlug: string): {
  valid: boolean;
  reserved?: boolean;
  reason?: string;
  cleanSlug: string;
} {
  const cleanSlug = rawSlug.trim().toLowerCase();
  if (!cleanSlug) {
    return {
      valid: false,
      reason: "Enter a workspace slug (2–48 lowercase letters, numbers, or hyphens).",
      cleanSlug,
    };
  }
  if (cleanSlug.length < 2) {
    return {
      valid: false,
      reason: "Slug must be at least 2 characters long.",
      cleanSlug,
    };
  }
  if (cleanSlug.length > 48) {
    return {
      valid: false,
      reason: "Slug cannot exceed 48 characters.",
      cleanSlug,
    };
  }
  if (!TENANT_SLUG_REGEX.test(cleanSlug)) {
    return {
      valid: false,
      reason:
        "Use lowercase letters, numbers, and internal hyphens only (cannot start or end with a hyphen).",
      cleanSlug,
    };
  }
  if (RESERVED_TENANT_SLUGS.has(cleanSlug)) {
    return {
      valid: false,
      reserved: true,
      reason: `"${cleanSlug}" is a reserved Scace infrastructure subdomain.`,
      cleanSlug,
    };
  }
  return { valid: true, cleanSlug };
}

export function buildTenantAppUrl(slug: string): string {
  const tenantDomain = getTenantAppDomain();
  const validation = validateTenantSlug(slug);
  if (!validation.valid) {
    return `https://${tenantDomain}`;
  }
  return `https://${validation.cleanSlug}.${tenantDomain}`;
}

export function buildCustomerPortalUrl(slug: string, path = ""): string {
  const customerDomain = getCustomerAuthDomain();
  const validation = validateTenantSlug(slug);
  const cleanPath = path.startsWith("/") ? path : path ? `/${path}` : "";
  if (!validation.valid) {
    return `https://${customerDomain}${cleanPath}`;
  }
  return `https://${validation.cleanSlug}.${customerDomain}${cleanPath}`;
}

export function extractCustomerPortalSlugFromHost(
  hostOrUrl?: string | null,
): string | null {
  if (!hostOrUrl || typeof hostOrUrl !== "string") return null;
  const first = hostOrUrl.split(",")[0]?.trim();
  if (!first) return null;

  let hostname = first;
  if (/^https?:\/\//i.test(first)) {
    try {
      hostname = new URL(first).hostname;
    } catch {
      return null;
    }
  } else {
    hostname = first.split(":")[0] ?? "";
  }

  const lower = hostname.trim().toLowerCase();
  const suffix = `.${getCustomerAuthDomain()}`;
  if (!lower.endsWith(suffix)) {
    return null;
  }
  const label = lower.slice(0, -suffix.length);
  if (!label || label.includes(".")) {
    return null;
  }
  return validateTenantSlug(label).valid ? label : null;
}

export function sanitizeEcommerceRedirectUrl(
  raw?: string | null,
): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) {
      return undefined;
    }
    const protocol = parsed.protocol.toLowerCase();
    const host = parsed.hostname.toLowerCase();
    const isLocalhost = host === "localhost" || host === "127.0.0.1";
    if (protocol === "https:") {
      return parsed.toString();
    }
    if (protocol === "http:" && isLocalhost) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function isAllowedTenantOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    const host = parsed.hostname.toLowerCase();
    const suffix = `.${getTenantAppDomain()}`;
    if (!host.endsWith(suffix)) return false;
    const label = host.slice(0, -suffix.length);
    return validateTenantSlug(label).valid;
  } catch {
    return false;
  }
}

export function sanitizeRedirectUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return undefined;
    }
    if (parsed.username || parsed.password) {
      return undefined;
    }

    const cfg = getRuntimeConfig();
    const fallbackOrigin = new URL(resolveConfiguredFallbackUrl()).origin;
    const allowedOrigins = new Set<string>([
      fallbackOrigin,
      `https://${cfg.tenantAppDomain}`,
      "https://auth.scace.io",
      "https://app.scace.io",
      "https://erp.scace.io",
      "https://pos.scace.io",
      "http://localhost:3000",
      "http://localhost:3001",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3001",
      ...cfg.allowedRedirectOrigins,
    ]);

    if (typeof window !== "undefined" && window.location?.origin) {
      allowedOrigins.add(window.location.origin);
    }

    if (
      allowedOrigins.has(parsed.origin) ||
      isAllowedTenantOrigin(parsed.origin)
    ) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export function slugifyOrganizationName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "";
}

export function suiteToFeatures(suite: SuiteSelection): OrganizationModuleSelection {
  if (suite === "erp") {
    return { erp: true, pos: false, production: true };
  }
  if (suite === "pos") {
    return { erp: false, pos: true, production: false };
  }
  return { erp: true, pos: true, production: true };
}

export function savePendingAuthFlow(flow: PendingAuthFlow): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PENDING_FLOW_STORAGE_KEY, JSON.stringify(flow));
  } catch {
    // ignore storage errors
  }
}

export function loadPendingAuthFlow(): PendingAuthFlow | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_FLOW_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingAuthFlow;
  } catch {
    return null;
  }
}

export function clearPendingAuthFlow(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_FLOW_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function detectClientDeviceLabel(): string {
  if (typeof navigator === "undefined") {
    return "Web Browser";
  }
  const ua = navigator.userAgent;
  const browser = ua.includes("Edg/")
    ? "Edge"
    : ua.includes("Chrome/")
      ? "Chrome"
      : ua.includes("Firefox/")
        ? "Firefox"
        : ua.includes("Safari/")
          ? "Safari"
          : "Browser";
  const os = ua.includes("Linux")
    ? "Linux"
    : ua.includes("Mac OS")
      ? "macOS"
      : ua.includes("Windows")
        ? "Windows"
        : ua.includes("Android")
          ? "Android"
          : "Desktop";
  return `${browser} on ${os}`;
}

export function buildMcpAgentConfigSnippet(params: {
  apiUrl: string;
  organizationId: string;
  token: string;
  clientName?: string;
}): string {
  const serverKey = slugifyOrganizationName(params.clientName || "scace-erp");
  return JSON.stringify(
    {
      mcpServers: {
        [serverKey]: {
          url: `${params.apiUrl.replace(/\/+$/, "")}/mcp`,
          headers: {
            Authorization: `Bearer ${params.token}`,
            "X-Organization-Id": params.organizationId,
          },
        },
      },
    },
    null,
    2,
  );
}

export async function completePendingOnboarding(
  sdk: ScaceSdk,
  flow: PendingAuthFlow | null,
): Promise<{ acceptedInvitationOrgId?: string; createdOrgId?: string }> {
  if (!flow) {
    return {};
  }

  if (flow.pendingInvitationId) {
    const accepted = await sdk.invitations.acceptInvitation(
      flow.pendingInvitationId,
    );
    const orgId =
      (accepted &&
      typeof accepted === "object" &&
      "invitation" in accepted &&
      accepted.invitation &&
      typeof accepted.invitation === "object" &&
      "organizationId" in accepted.invitation &&
      typeof accepted.invitation.organizationId === "string"
        ? accepted.invitation.organizationId
        : undefined) ?? flow.pendingInvitationOrgId;
    if (orgId) {
      await sdk.auth.setActiveOrganization({ organizationId: orgId });
      sdk.setOrganizationId(orgId);
    }
    return { acceptedInvitationOrgId: orgId };
  }

  if (flow.pendingOrganization) {
    const suffix = Math.random().toString(36).slice(2, 6);
    const slug = `${flow.pendingOrganization.slug}-${suffix}`;
    const org = await sdk.auth.createOrganization({
      name: flow.pendingOrganization.name,
      slug,
    });
    if (org?.id) {
      await sdk.auth.setActiveOrganization({ organizationId: org.id });
      sdk.setOrganizationId(org.id);
      try {
        await sdk.organizations.updateSettings({
          features: suiteToFeatures(flow.pendingOrganization.suite),
        });
      } catch {
        // Non-fatal if settings defaults already apply
      }
      return { createdOrgId: org.id };
    }
  }

  return {};
}

type PostHogClient = ReturnType<typeof usePostHog>;

// PostHogProvider is only mounted when the project token is configured (see routes/__root.tsx),
// so identity calls must be guarded the same way.
export const posthogEnabled = Boolean(
  import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim(),
);

/**
 * Identify a staff user (Better Auth user). The distinct id is the stable user id,
 * the same one the API uses for its server-side events. Email and name are person
 * properties, never event properties.
 */
export function identifyStaffUser(
  posthog: PostHogClient,
  user:
    | { id?: string; email?: string; name?: string; platformRole?: string }
    | null
    | undefined,
): void {
  if (!posthogEnabled || !user?.id) return;
  // identify once per user: skip when this browser is already attributed to them
  if (posthog.get_distinct_id() === user.id) return;
  posthog.identify(user.id, {
    ...(user.email ? { email: user.email } : {}),
    ...(user.name ? { name: user.name } : {}),
    ...(user.platformRole ? { platform_role: user.platformRole } : {}),
    user_type: "staff",
  });
}

/**
 * Identify a customer-portal user. The distinct id is `customer:<customerId>`,
 * matching the API's server-side customer events.
 */
export function identifyCustomer(
  posthog: PostHogClient,
  session: {
    customer?: { id?: string; name?: string; code?: string };
    account?: { email?: string | null; phone?: string | null };
    organization?: { slug?: string };
  } | null,
): void {
  const customerId = session?.customer?.id;
  if (!posthogEnabled || !customerId) return;
  const distinctId = `customer:${customerId}`;
  if (posthog.get_distinct_id() === distinctId) return;
  posthog.identify(distinctId, {
    ...(session.customer?.name ? { name: session.customer.name } : {}),
    ...(session.customer?.code ? { customer_code: session.customer.code } : {}),
    ...(session.account?.email ? { email: session.account.email } : {}),
    ...(session.account?.phone ? { phone: session.account.phone } : {}),
    ...(session.organization?.slug
      ? { organization_slug: session.organization.slug }
      : {}),
    user_type: "customer",
  });
}

/** Reset on logout so the next visitor starts anonymous. */
export function resetPostHogIdentity(posthog: PostHogClient): void {
  if (!posthogEnabled) return;
  posthog.reset();
}
