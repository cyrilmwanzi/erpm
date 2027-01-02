import {
  buildOAuthAuthorizeUrl,
  createPkceChallenge,
  createScaceClient,
  exchangeOAuthAuthorizationCode,
  isScaceApiError,
  revokeOAuthToken,
  type ScaceOAuth2TokenSet,
  type ScaceSdk,
} from "@scace/sdk";
import {
  createScaceFetchAdapter,
  getDefaultScaceAuthUrl,
  getDefaultWebApiBaseUrl,
  getWebOAuthClientId,
  isTauriDesktop,
  normalizeApiBaseUrl,
  type TauriInvokeFn,
} from "@/src/lib/tauriBridge";
import type { ConnectionConfig } from "@/src/types/scace";

export const WEB_SESSION_TOKEN_KEY = "scace_production_web_session_token_v1";
export const WEB_OAUTH_SESSION_KEY = "scace_production_web_oauth_session_v1";
export const WEB_PKCE_PENDING_KEY = "scace_production_web_pkce_pending_v1";
export const WEB_AUTH_PORTAL_URL_KEY = "scace_production_auth_portal_url_v1";

export interface ProductionWebOAuthSession {
  authKind: "oauth2" | "bearer";
  accessToken: string;
  refreshToken?: string;
  expiresAtMs?: number;
  organizationId?: string | null;
  locationId?: string | null;
  apiBaseUrl: string;
  authPortalUrl?: string;
}

interface PendingPkceState {
  codeVerifier: string;
  state: string;
  redirectUri: string;
  apiBaseUrl: string;
  authPortalUrl: string;
  organizationId?: string | null;
}

/**
 * Web preview Bearer token cache backed by Web Storage:
 * - Persists to `localStorage` when `rememberMe` is true (survives tab close and reload).
 * - Persists to `sessionStorage` when `rememberMe` is false (survives reload in the same tab).
 * On Tauri desktop builds, credentials stay strictly inside the Rust OS keyring proxy.
 */
let webMemorySessionToken: string | null = null;
let webMemoryOAuthSession: ProductionWebOAuthSession | null = null;

function getSafeStorage(kind: "local" | "session"): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function readStoredWebToken(): string | null {
  if (isTauriDesktop()) return null;
  for (const kind of ["local", "session"] as const) {
    try {
      const val = getSafeStorage(kind)?.getItem(WEB_SESSION_TOKEN_KEY);
      if (val && val.trim()) {
        return val.trim();
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return null;
}

function removeStoredWebToken(kind: "local" | "session"): void {
  try {
    getSafeStorage(kind)?.removeItem(WEB_SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function setWebSessionToken(token: string | null, rememberMe = true): void {
  const normalized = token && token.trim() ? token.trim() : null;
  webMemorySessionToken = normalized;
  if (isTauriDesktop()) return;

  if (!normalized) {
    removeStoredWebToken("local");
    removeStoredWebToken("session");
    return;
  }

  const primary: "local" | "session" = rememberMe ? "local" : "session";
  const secondary: "local" | "session" = rememberMe ? "session" : "local";
  removeStoredWebToken(secondary);
  try {
    getSafeStorage(primary)?.setItem(WEB_SESSION_TOKEN_KEY, normalized);
  } catch {
    // Keep in-memory token active even if Web Storage is unavailable
  }
}

export function getWebSessionToken(): string | null {
  if (isTauriDesktop()) return null;
  const oauth = getStoredWebOAuthSession();
  if (oauth?.accessToken) return oauth.accessToken;
  if (webMemorySessionToken) return webMemorySessionToken;
  const stored = readStoredWebToken();
  if (stored) {
    webMemorySessionToken = stored;
  }
  return webMemorySessionToken;
}

export function hasWebSessionToken(): boolean {
  return Boolean(getStoredWebOAuthSession()?.accessToken || getWebSessionToken());
}

export function clearWebSessionToken(): void {
  webMemorySessionToken = null;
  removeStoredWebToken("local");
  removeStoredWebToken("session");
}

export function getStoredAuthPortalUrl(): string {
  try {
    const raw = getSafeStorage("local")?.getItem(WEB_AUTH_PORTAL_URL_KEY);
    if (raw && raw.trim()) {
      return normalizeApiBaseUrl(raw);
    }
  } catch {
    // ignore
  }
  return getDefaultScaceAuthUrl();
}

export function setStoredAuthPortalUrl(url: string): string {
  const normalized = normalizeApiBaseUrl(url || getDefaultScaceAuthUrl());
  try {
    getSafeStorage("local")?.setItem(WEB_AUTH_PORTAL_URL_KEY, normalized);
  } catch {
    // ignore
  }
  return normalized;
}

export function getStoredWebOAuthSession(): ProductionWebOAuthSession | null {
  if (isTauriDesktop()) return null;
  if (webMemoryOAuthSession) return webMemoryOAuthSession;
  try {
    const raw = getSafeStorage("local")?.getItem(WEB_OAUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProductionWebOAuthSession;
    if (!parsed || typeof parsed !== "object" || !parsed.accessToken) return null;
    webMemoryOAuthSession = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function persistWebOAuthSession(session: ProductionWebOAuthSession): void {
  if (isTauriDesktop()) return;
  webMemoryOAuthSession = session;
  webMemorySessionToken = session.accessToken;
  try {
    getSafeStorage("local")?.setItem(WEB_OAUTH_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage failures
  }
}

export function updateWebOAuthSessionContext(patch: {
  organizationId?: string | null;
  locationId?: string | null;
}): void {
  const existing = getStoredWebOAuthSession();
  if (!existing) return;
  const next: ProductionWebOAuthSession = {
    ...existing,
    ...(patch.organizationId !== undefined ? { organizationId: patch.organizationId } : {}),
    ...(patch.locationId !== undefined ? { locationId: patch.locationId } : {}),
  };
  persistWebOAuthSession(next);
}

export function clearWebOAuthSession(options?: { revokeRemote?: boolean }): void {
  const existing = getStoredWebOAuthSession();
  if (options?.revokeRemote && existing && existing.authKind === "oauth2") {
    const apiBaseUrl = existing.apiBaseUrl || getDefaultWebApiBaseUrl();
    const token = existing.refreshToken || existing.accessToken;
    const hint = existing.refreshToken ? "refresh_token" : "access_token";
    void revokeOAuthToken({
      apiBaseUrl,
      token,
      tokenTypeHint: hint,
      clientId: getWebOAuthClientId(),
    }).catch(() => undefined);
  }
  webMemoryOAuthSession = null;
  clearWebSessionToken();
  try {
    getSafeStorage("local")?.removeItem(WEB_OAUTH_SESSION_KEY);
  } catch {
    // ignore
  }
  try {
    getSafeStorage("session")?.removeItem(WEB_PKCE_PENDING_KEY);
  } catch {
    // ignore
  }
}

export function getWebOAuthRedirectUri(): string {
  if (typeof window === "undefined") return "http://localhost:3000/";
  return `${window.location.origin}/`;
}

export async function startWebOAuthSignIn(params?: {
  apiBaseUrl?: string;
  authPortalUrl?: string;
  organizationId?: string;
}): Promise<string> {
  const apiBaseUrl = normalizeApiBaseUrl(params?.apiBaseUrl || getDefaultWebApiBaseUrl());
  const authPortalUrl = setStoredAuthPortalUrl(params?.authPortalUrl || getStoredAuthPortalUrl());
  const redirectUri = getWebOAuthRedirectUri();
  const pkce = await createPkceChallenge();

  const pending: PendingPkceState = {
    codeVerifier: pkce.codeVerifier,
    state: pkce.state,
    redirectUri,
    apiBaseUrl,
    authPortalUrl,
    organizationId: params?.organizationId?.trim() || null,
  };
  try {
    getSafeStorage("session")?.setItem(WEB_PKCE_PENDING_KEY, JSON.stringify(pending));
  } catch {
    // ignore
  }

  return buildOAuthAuthorizeUrl({
    authPortalUrl,
    clientId: getWebOAuthClientId(),
    redirectUri,
    codeChallenge: pkce.codeChallenge,
    state: pkce.state,
    organizationId: params?.organizationId,
  });
}

export function hasPendingWebOAuthCallback(
  search = typeof window !== "undefined" ? window.location.search : "",
): boolean {
  if (!search) return false;
  const params = new URLSearchParams(search);
  return params.has("code") || params.has("error");
}

export async function completeWebOAuthCallback(
  search = typeof window !== "undefined" ? window.location.search : "",
): Promise<ProductionWebOAuthSession> {
  const params = new URLSearchParams(search);
  const oauthError = params.get("error");
  if (oauthError) {
    try {
      getSafeStorage("session")?.removeItem(WEB_PKCE_PENDING_KEY);
    } catch {
      // ignore
    }
    throw new Error(params.get("error_description") || `Authorization error: ${oauthError}`);
  }

  const code = params.get("code")?.trim();
  const state = params.get("state")?.trim();
  if (!code || !state) {
    throw new Error("Missing authorization code or state in sign-in callback.");
  }

  const rawPending = getSafeStorage("session")?.getItem(WEB_PKCE_PENDING_KEY);
  if (!rawPending) {
    throw new Error("Sign-in session expired. Please click Sign in with Scace Auth again.");
  }

  const pending = JSON.parse(rawPending) as PendingPkceState;
  if (pending.state !== state) {
    throw new Error("Sign-in state mismatch. Please restart sign-in.");
  }

  const tokenRes = await exchangeOAuthAuthorizationCode({
    apiBaseUrl: pending.apiBaseUrl,
    clientId: getWebOAuthClientId(),
    code,
    redirectUri: pending.redirectUri,
    codeVerifier: pending.codeVerifier,
  });

  try {
    getSafeStorage("session")?.removeItem(WEB_PKCE_PENDING_KEY);
  } catch {
    // ignore
  }

  const callbackOrgId = params.get("organization_id")?.trim() || pending.organizationId || null;
  const callbackLocationId = params.get("location_id")?.trim() || null;

  const session: ProductionWebOAuthSession = {
    authKind: "oauth2",
    accessToken: tokenRes.access_token,
    refreshToken: tokenRes.refresh_token,
    expiresAtMs: tokenRes.expires_in ? Date.now() + tokenRes.expires_in * 1000 : undefined,
    organizationId: callbackOrgId,
    locationId: callbackLocationId,
    apiBaseUrl: pending.apiBaseUrl,
    authPortalUrl: pending.authPortalUrl,
  };
  persistWebOAuthSession(session);
  return session;
}

export function applyWebOAuthSessionToClient(
  client: ScaceSdk,
  session: ProductionWebOAuthSession,
  onAuthInvalid?: () => void,
): void {
  if (session.authKind === "oauth2") {
    client.setAuth({
      type: "oauth2Bearer",
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      clientId: getWebOAuthClientId(),
      onTokenRefreshed: (tokens: ScaceOAuth2TokenSet) => {
        const current = getStoredWebOAuthSession() ?? session;
        persistWebOAuthSession({
          ...current,
          authKind: "oauth2",
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token ?? current.refreshToken,
          expiresAtMs: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : current.expiresAtMs,
        });
      },
      onAuthInvalid: () => {
        clearWebOAuthSession();
        onAuthInvalid?.();
      },
    });
  } else {
    client.setBearerToken(session.accessToken);
  }
  if (session.organizationId) {
    client.setOrganizationId(session.organizationId);
  }
  if (session.locationId) {
    client.setLocationId(session.locationId);
  }
}

export function extractApiErrorMessage(err: unknown, fallback = "API request failed."): string {
  if (isScaceApiError(err)) {
    const base = err.message || fallback;
    if (err.requestId) {
      return `${base} (ref: ${err.requestId})`;
    }
    return base;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export interface LiveScaceClientOptions {
  onUnauthorized?: (path: string) => void;
  invoker?: TauriInvokeFn;
  forceTauri?: boolean;
}

/**
 * Creates a live, typed `@scace/sdk` client routed transparently through:
 * - Tauri v2 Rust `api_proxy` with OS keyring session injection on desktop.
 * - Standard `fetch` with Auth Portal OAuth2 PKCE (with refresh rotation) or fallback bearer token on web.
 */
export function createScaceApiClient(
  getConfig: () => ConnectionConfig,
  options?: LiveScaceClientOptions,
): ScaceSdk {
  const cfg = getConfig();
  const baseUrl = normalizeApiBaseUrl(cfg.baseUrl);
  const usingTauri = options?.forceTauri ?? isTauriDesktop();

  const fetchAdapter = createScaceFetchAdapter(
    () => {
      const current = getConfig();
      return {
        baseUrl: normalizeApiBaseUrl(current.baseUrl),
        orgId: current.orgId || undefined,
        orgSlug: current.orgSlug || undefined,
        branchId: current.branchId || undefined,
      };
    },
    {
      invoker: options?.invoker,
      forceTauri: usingTauri,
    },
  );

  const existingOAuth = !usingTauri ? getStoredWebOAuthSession() : null;

  return createScaceClient({
    baseUrl,
    fetch: fetchAdapter,
    organizationId: cfg.orgId || undefined,
    organizationSlug: cfg.orgSlug || undefined,
    locationId: cfg.branchId || undefined,
    timeoutMs: 30_000,
    auth: usingTauri
      ? { type: "none" }
      : existingOAuth?.authKind === "oauth2"
        ? {
            type: "oauth2Bearer",
            accessToken: existingOAuth.accessToken,
            refreshToken: existingOAuth.refreshToken,
            clientId: getWebOAuthClientId(),
            onTokenRefreshed: (tokens: ScaceOAuth2TokenSet) => {
              const current = getStoredWebOAuthSession() ?? existingOAuth;
              persistWebOAuthSession({
                ...current,
                authKind: "oauth2",
                accessToken: tokens.access_token,
                refreshToken: tokens.refresh_token ?? current.refreshToken,
                expiresAtMs: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : current.expiresAtMs,
              });
            },
            onAuthInvalid: () => {
              clearWebOAuthSession();
              options?.onUnauthorized?.("oauth2-refresh");
            },
          }
        : {
            type: "custom",
            getHeaders: (): Record<string, string> => {
              const token = getWebSessionToken();
              if (!token) return {};
              return { Authorization: `Bearer ${token}` };
            },
          },
    onError: (err) => {
      if (
        err.statusCode === 401 &&
        !err.path.startsWith("/api/v1/auth/erp/") &&
        !err.path.startsWith("/api/auth/") &&
        !err.path.startsWith("/api/v1/health") &&
        !err.path.startsWith("/api/v1/oauth/")
      ) {
        options?.onUnauthorized?.(err.path);
      }
    },
  });
}
