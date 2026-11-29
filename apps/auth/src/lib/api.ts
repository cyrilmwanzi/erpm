import {
  createScaceClient,
  isScaceApiError,
  type EmailOtpType,
  type ScaceSdk,
} from "@scace/sdk";

export const FALLBACK_API_URL = "https://auth.scace.io";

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

export function resolveConfiguredFallbackUrl(): string {
  const metaEnv =
    typeof import.meta !== "undefined"
      ? ((import.meta as unknown as { env?: Record<string, string | undefined> })
          .env ?? {})
      : {};
  return normalizeApiBaseUrl(
    metaEnv.VITE_API_URL || metaEnv.SCACE_API_URL || resolveServerApiUrl(),
  );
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
  if (isScaceApiError(error)) {
    const lower = error.message.toLowerCase();
    const needsVerification =
      error.statusCode === 403 &&
      (lower.includes("verify") ||
        lower.includes("verified") ||
        error.code === "FORBIDDEN");

    const issueSummary =
      error.issues && error.issues.length > 0
        ? ` (${error.issues
            .map((i) => (i.path ? `${i.path}: ${i.message}` : i.message))
            .join("; ")})`
        : "";

    return {
      message: `${error.message}${issueSummary}`,
      code: error.code,
      statusCode: error.statusCode,
      requestId: error.requestId ?? undefined,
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

    const fallbackOrigin = new URL(resolveConfiguredFallbackUrl()).origin;
    const allowedOrigins = new Set<string>([
      fallbackOrigin,
      "https://auth.scace.io",
      "https://app.scace.io",
      "https://erp.scace.io",
      "https://pos.scace.io",
      "http://localhost:3000",
      "http://localhost:3001",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3001",
    ]);

    if (typeof window !== "undefined" && window.location?.origin) {
      allowedOrigins.add(window.location.origin);
    }

    if (allowedOrigins.has(parsed.origin)) {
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
    .slice(0, 40);
  return base || "scace-workspace";
}

export function suiteToFeatures(suite: SuiteSelection): {
  erp: boolean;
  pos: boolean;
  production: boolean;
} {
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
