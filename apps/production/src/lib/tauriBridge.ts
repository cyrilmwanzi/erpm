export interface TauriProxyRequestPayload {
  method: string;
  path: string;
  headers?: Record<string, string>;
  body?: string | null;
  org_id?: string | null;
  org_slug?: string | null;
  location_id?: string | null;
  skip_auth?: boolean;
  timeout_ms?: number;
}

export interface TauriProxyResponsePayload {
  ok: boolean;
  status: number;
  status_text: string;
  headers: Record<string, string>;
  body: string;
  error?: string | null;
}

export interface DesktopInfo {
  version: string;
  os: string;
  arch: string;
  api_base_url: string;
  has_session: boolean;
  is_provisioned?: boolean;
  has_checkin?: boolean;
}

export interface DesktopDeviceContext {
  device?: {
    id: string;
    name: string;
    deviceCode?: string | null;
    deviceType?: string;
    organizationId?: string;
    locationId?: string | null;
    workCenterId?: string | null;
    idleTimeoutMinutes?: number | null;
    requireUserCheckIn?: boolean;
  };
  branch?: {
    id: string;
    name: string;
    code?: string;
  } | null;
  workCenter?: {
    id: string;
    name: string;
    code?: string;
  } | null;
  requireUserCheckIn?: boolean;
}

export interface DesktopDeviceStatus {
  provisioned: boolean;
  has_checkin: boolean;
  api_base_url: string;
  context: DesktopDeviceContext | null;
}

export interface DesktopOperatorCheckInResult {
  checkInSession?: {
    id: string;
    status?: string;
    checkedInAt?: string;
    expiresAt?: string;
  };
  expiresAt?: string;
  device?: DesktopDeviceContext["device"];
  branch?: DesktopDeviceContext["branch"];
  workCenter?: DesktopDeviceContext["workCenter"];
  operator?: {
    staffId?: string;
    displayName?: string;
    employeeCode?: string | null;
    jobTitle?: string | null;
    role?: string | null;
    email?: string | null;
    userId?: string;
    memberId?: string;
  };
}

export type TauriInvokeFn = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

export interface ProductionRuntimeConfig {
  apiUrl?: string;
  publicApiUrl?: string;
  apiBaseUrl?: string;
  authPortalUrl?: string;
  appUrl?: string;
  oauthClientId?: string;
  sentryDsn?: string;
  sentryEnvironment?: string;
  sentryTracesSampleRate?: number;
  posthogKey?: string;
  posthogHost?: string;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
    __SCACE_PRODUCTION_RUNTIME_CONFIG__?: ProductionRuntimeConfig;
    __SCACE_RUNTIME_CONFIG__?: ProductionRuntimeConfig;
  }
}

export const DEFAULT_SCACE_API_URL = "https://api.scace.io";
export const DEFAULT_SCACE_AUTH_URL = "https://auth.scace.io";
export const DEFAULT_WEB_OAUTH_CLIENT_ID = "scace_production_web";

export function getRuntimeProductionConfig(): ProductionRuntimeConfig | null {
  if (typeof window === "undefined") return null;
  const cfg = window.__SCACE_PRODUCTION_RUNTIME_CONFIG__ ?? window.__SCACE_RUNTIME_CONFIG__;
  if (!cfg || typeof cfg !== "object") return null;
  return cfg;
}

export function getDefaultWebApiBaseUrl(): string {
  const cfg = getRuntimeProductionConfig();
  const envUrl =
    typeof import.meta !== "undefined" &&
    typeof (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_SCACE_API_URL === "string"
      ? (import.meta as { env: Record<string, string | undefined> }).env.VITE_SCACE_API_URL?.trim() || ""
      : "";
  const raw =
    cfg?.publicApiUrl?.trim() ||
    cfg?.apiBaseUrl?.trim() ||
    cfg?.apiUrl?.trim() ||
    envUrl;
  if (raw) {
    return normalizeApiBaseUrl(raw);
  }
  return DEFAULT_SCACE_API_URL;
}

export function getDefaultScaceAuthUrl(): string {
  const cfg = getRuntimeProductionConfig();
  const envMeta =
    typeof import.meta !== "undefined"
      ? (import.meta as { env?: Record<string, string | undefined> }).env
      : undefined;
  const raw =
    cfg?.authPortalUrl?.trim() ||
    envMeta?.VITE_SCACE_AUTH_URL?.trim() ||
    envMeta?.VITE_AUTH_PORTAL_URL?.trim() ||
    "";
  if (raw) {
    return normalizeApiBaseUrl(raw);
  }
  return DEFAULT_SCACE_AUTH_URL;
}

export function getWebOAuthClientId(): string {
  const cfg = getRuntimeProductionConfig();
  const envMeta =
    typeof import.meta !== "undefined"
      ? (import.meta as { env?: Record<string, string | undefined> }).env
      : undefined;
  const raw =
    cfg?.oauthClientId?.trim() ||
    envMeta?.VITE_SCACE_OAUTH_CLIENT_ID?.trim() ||
    "";
  return raw || DEFAULT_WEB_OAUTH_CLIENT_ID;
}

const ALLOWED_CLIENT_HEADERS = new Set([
  "accept",
  "content-type",
  "x-organization-id",
  "x-organization-slug",
  "x-location-id",
  "x-request-id",
  "x-requested-with",
  "x-device-checkin-token",
  "if-none-match",
  "if-match",
]);

const PUBLIC_UNAUTH_PATHS = [
  "/api/v1/health",
  "/api/auth/ok",
  "/api/v1/auth/erp/sign-in/password-otp/start",
  "/api/v1/auth/erp/sign-in/password-otp/resend",
  "/api/v1/auth/erp/sign-in/password-otp/verify",
  "/api/auth/sign-in/email",
  "/api/auth/sign-in/email-otp",
  "/api/auth/sign-in/social",
  "/api/v1/devices/initialize",
];

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

function isLoopbackHost(host: string): boolean {
  const lower = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return lower === "localhost" || lower === "127.0.0.1" || lower === "::1";
}

function isBlockedMetadataHost(host: string): boolean {
  const stripped = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return (
    stripped === "0.0.0.0" ||
    stripped === "::" ||
    stripped.startsWith("169.254.")
  );
}

/**
 * Strips legacy path suffixes (e.g. /v4/production, /v4/bakery, /api/v1) so the SDK
 * always targets the canonical API origin.
 */
export function normalizeApiBaseUrl(raw: string): string {
  const trimmed = (raw || DEFAULT_SCACE_API_URL).trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch {
    return trimmed
      .replace(/\/v4\/(production|bakery)$/i, "")
      .replace(/\/api\/v1$/i, "")
      .replace(/\/+$/, "");
  }
}

export function validateApiBaseUrl(
  raw: string,
): { ok: true; normalized: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Server address cannot be empty." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Enter a valid server address." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Credentials inside the server address are not allowed." };
  }
  if (parsed.search || parsed.hash) {
    return { ok: false, error: "Server address must not include query parameters or hashes." };
  }
  if (isBlockedMetadataHost(parsed.hostname)) {
    return { ok: false, error: "This server address is not permitted." };
  }
  if (parsed.protocol === "https:") {
    return { ok: true, normalized: parsed.origin };
  }
  if (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname)) {
    return { ok: true, normalized: parsed.origin };
  }
  return {
    ok: false,
    error: "A secure connection is required for remote servers.",
  };
}

function isPublicPath(pathname: string): boolean {
  return PUBLIC_UNAUTH_PATHS.some((p) => pathname === p);
}

async function getTauriInvoke(): Promise<TauriInvokeFn> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke as TauriInvokeFn;
}

export interface TransportContext {
  baseUrl: string;
  orgId?: string;
  orgSlug?: string;
  branchId?: string;
}

/**
 * Builds a standards-compliant `fetch` adapter that routes every `@scace/sdk` request
 * through the Tauri v2 Rust `api_proxy` command on desktop (with OS keyring auth injection),
 * or delegates to standard `globalThis.fetch` in web preview mode.
 */
export function createScaceFetchAdapter(
  getContext: () => TransportContext,
  options?: {
    invoker?: TauriInvokeFn;
    forceTauri?: boolean;
  },
): typeof globalThis.fetch {
  const useTauri = options?.forceTauri ?? isTauriDesktop();

  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (!useTauri) {
      return globalThis.fetch(input, init);
    }

    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const parsedUrl = new URL(rawUrl);
    const relativePath = `${parsedUrl.pathname}${parsedUrl.search}`;

    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const rawHeaders = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    const safeHeaders: Record<string, string> = {};
    rawHeaders.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (ALLOWED_CLIENT_HEADERS.has(lower)) {
        safeHeaders[lower] = value;
      }
    });

    let serializedBody: string | null = null;
    if (init?.body !== undefined && init?.body !== null) {
      if (typeof init.body === "string") {
        serializedBody = init.body;
      } else if (init.body instanceof URLSearchParams) {
        serializedBody = init.body.toString();
      } else if (init.body instanceof ArrayBuffer || ArrayBuffer.isView(init.body)) {
        const bytes =
          init.body instanceof ArrayBuffer
            ? new Uint8Array(init.body)
            : new Uint8Array(init.body.buffer, init.body.byteOffset, init.body.byteLength);
        serializedBody = new TextDecoder().decode(bytes);
      } else {
        serializedBody = String(init.body);
      }
    }

    const ctx = getContext();
    const invoker = options?.invoker ?? (await getTauriInvoke());
    const proxyRes = await invoker<TauriProxyResponsePayload>("api_proxy", {
      request: {
        method,
        path: relativePath,
        headers: safeHeaders,
        body: serializedBody,
        org_id: safeHeaders["x-organization-id"] ?? (ctx.orgId || null),
        org_slug: safeHeaders["x-organization-slug"] ?? (ctx.orgSlug || null),
        location_id: safeHeaders["x-location-id"] ?? (ctx.branchId || null),
        skip_auth: isPublicPath(parsedUrl.pathname),
      } satisfies TauriProxyRequestPayload,
    });

    const responseHeaders = new Headers();
    for (const [k, v] of Object.entries(proxyRes.headers ?? {})) {
      if (k.trim()) {
        responseHeaders.set(k, v);
      }
    }

    const emptyBodyStatus =
      proxyRes.status === 204 || proxyRes.status === 205 || proxyRes.status === 304;

    return new Response(emptyBodyStatus ? null : proxyRes.body, {
      status: proxyRes.status,
      statusText: proxyRes.status_text || (proxyRes.ok ? "OK" : "Error"),
      headers: responseHeaders,
    });
  }) as typeof globalThis.fetch;
}

export async function getDesktopInfo(): Promise<DesktopInfo | null> {
  if (!isTauriDesktop()) return null;
  const invoke = await getTauriInvoke();
  return invoke<DesktopInfo>("desktop_info");
}

export async function getDesktopApiBaseUrl(): Promise<string | null> {
  if (!isTauriDesktop()) return null;
  const invoke = await getTauriInvoke();
  return invoke<string>("config_get_api_base_url");
}

export async function setDesktopApiBaseUrl(url: string): Promise<string> {
  const checked = validateApiBaseUrl(url);
  if (!checked.ok) {
    throw new Error(checked.error);
  }
  if (!isTauriDesktop()) {
    return checked.normalized;
  }
  const invoke = await getTauriInvoke();
  return invoke<string>("config_set_api_base_url", { url: checked.normalized });
}

export async function hasDesktopSession(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  const invoke = await getTauriInvoke();
  return invoke<boolean>("auth_has_session");
}

export async function setDesktopSessionToken(token: string): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  const invoke = await getTauriInvoke();
  return invoke<boolean>("auth_set_session_token", { token });
}

export async function clearDesktopSession(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  const invoke = await getTauriInvoke();
  return invoke<boolean>("auth_clear_session");
}

export async function saveDesktopCredential(key: string, secretValue: string): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  const invoke = await getTauriInvoke();
  return invoke<boolean>("vault_set_secret", { key, value: secretValue });
}

export async function hasDesktopCredential(key: string): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  const invoke = await getTauriInvoke();
  return invoke<boolean>("vault_has_secret", { key });
}

export async function deleteDesktopCredential(key: string): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  const invoke = await getTauriInvoke();
  return invoke<boolean>("vault_delete_secret", { key });
}

function parseDeviceContext(raw: string | null | undefined): DesktopDeviceContext | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DesktopDeviceContext;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export async function getDesktopDeviceStatus(): Promise<DesktopDeviceStatus> {
  if (!isTauriDesktop()) {
    return {
      provisioned: false,
      has_checkin: false,
      api_base_url: getDefaultWebApiBaseUrl(),
      context: null,
    };
  }
  const invoke = await getTauriInvoke();
  const res = await invoke<{
    provisioned: boolean;
    has_checkin: boolean;
    api_base_url: string;
    context_json?: string | null;
  }>("device_get_status");
  return {
    provisioned: Boolean(res.provisioned),
    has_checkin: Boolean(res.has_checkin),
    api_base_url: res.api_base_url || getDefaultWebApiBaseUrl(),
    context: parseDeviceContext(res.context_json),
  };
}

export async function initializeDesktopDevice(payload: {
  setupCredential: string;
  name?: string;
}): Promise<DesktopDeviceContext> {
  if (!isTauriDesktop()) {
    throw new Error("Setup tokens are only available in the desktop app.");
  }
  const invoke = await getTauriInvoke();
  const rawContext = await invoke<string>("device_initialize", {
    request: {
      setup_credential: payload.setupCredential.trim(),
      name: payload.name?.trim() || null,
    },
  });
  return parseDeviceContext(rawContext) ?? {};
}

export async function checkInDesktopOperator(payload: {
  pin?: string;
  badgeCode?: string;
  employeeCode?: string;
  staffId?: string;
}): Promise<DesktopOperatorCheckInResult> {
  if (!isTauriDesktop()) {
    throw new Error("PIN sign-in is only available on provisioned desktop stations.");
  }
  const invoke = await getTauriInvoke();
  const raw = await invoke<string>("device_check_in", {
    request: {
      pin: payload.pin?.trim() || null,
      badge_code: payload.badgeCode?.trim() || null,
      employee_code: payload.employeeCode?.trim() || null,
      staff_id: payload.staffId?.trim() || null,
    },
  });
  try {
    return JSON.parse(raw) as DesktopOperatorCheckInResult;
  } catch {
    return {};
  }
}

export async function checkOutDesktopOperator(reason?: string): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  const invoke = await getTauriInvoke();
  return invoke<boolean>("device_check_out", { reason: reason ?? "Operator signed out" });
}

export async function unpairDesktopDevice(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  const invoke = await getTauriInvoke();
  return invoke<boolean>("device_unpair");
}
