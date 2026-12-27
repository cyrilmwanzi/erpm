import {
  buildOAuthAuthorizeUrl,
  createPkceChallenge,
  createScaceClient as createOfficialScaceClient,
  exchangeOAuthAuthorizationCode,
  isScaceApiError,
  refreshOAuthAccessToken,
  revokeOAuthToken,
  ScaceApiError,
  type ScaceAuthConfig,
  type ScaceOAuth2TokenSet,
  type ScaceSdk,
} from '@scace/sdk';
import type { ScaceWebOAuthSession } from '@/src/types/pos';

export {
  buildOAuthAuthorizeUrl,
  createPkceChallenge,
  exchangeOAuthAuthorizationCode,
  isScaceApiError,
  refreshOAuthAccessToken,
  revokeOAuthToken,
  ScaceApiError,
};

export interface ScacePosRuntimeConfig {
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
    __SCACE_POS_RUNTIME_CONFIG__?: Partial<ScacePosRuntimeConfig>;
    __SCACE_RUNTIME_CONFIG__?: Partial<ScacePosRuntimeConfig>;
  }
}

function normalizeConfigUrl(raw?: string): string {
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

export function getRuntimePosConfig(): Partial<ScacePosRuntimeConfig> | undefined {
  if (typeof window !== 'undefined') {
    return window.__SCACE_POS_RUNTIME_CONFIG__ ?? window.__SCACE_RUNTIME_CONFIG__;
  }
  return undefined;
}

export function getDefaultScaceApiUrl(): string {
  const cfg = getRuntimePosConfig();
  return (
    normalizeConfigUrl(cfg?.publicApiUrl) ||
    normalizeConfigUrl(cfg?.apiBaseUrl) ||
    normalizeConfigUrl(cfg?.apiUrl) ||
    normalizeConfigUrl(import.meta.env.VITE_SCACE_API_URL) ||
    'https://api.scace.io'
  );
}

export function getDefaultScaceAuthUrl(): string {
  const cfg = getRuntimePosConfig();
  return (
    normalizeConfigUrl(cfg?.authPortalUrl) ||
    normalizeConfigUrl(import.meta.env.VITE_SCACE_AUTH_URL) ||
    'https://auth.scace.io'
  );
}

export function getWebOAuthClientId(): string {
  const cfg = getRuntimePosConfig();
  const fromRuntime = typeof cfg?.oauthClientId === 'string' ? cfg.oauthClientId.trim() : '';
  const fromEnv =
    typeof import.meta.env.VITE_SCACE_OAUTH_CLIENT_ID === 'string'
      ? import.meta.env.VITE_SCACE_OAUTH_CLIENT_ID.trim()
      : '';
  return fromRuntime || fromEnv || 'scace_pos_web';
}

export const DEFAULT_SCACE_API_URL = getDefaultScaceApiUrl();
export const DEFAULT_SCACE_AUTH_URL = getDefaultScaceAuthUrl();
export const WEB_OAUTH_CLIENT_ID = getWebOAuthClientId();
export const WEB_OAUTH_SCOPE = '';

export const BROWSER_STORAGE_KEYS = {
  apiBaseUrl: 'scace_pos_api_base_url',
  authPortalUrl: 'scace_pos_auth_portal_url',
  webOAuthSession: 'scace_pos_web_oauth_session',
  webPkcePending: 'scace_pos_web_pkce_pending',
  selectedOrgId: 'scace_pos_selected_org_id',
  deviceCredential: 'scace_pos_device_credential',
  browserHardwareId: 'scace_pos_browser_hw_id',
  boundLocationId: 'scace_pos_bound_location_id',
  checkInToken: 'scace_pos_checkin_token',
  connectionMode: 'scace_pos_connection_mode',
} as const;

export function buildSdkApiError(params: {
  statusCode: number;
  code: string;
  message: string;
  error?: string;
  requestId?: string | null;
  issues?: unknown;
  path?: string;
}): ScaceApiError {
  return new ScaceApiError({
    envelope: {
      statusCode: params.statusCode,
      error: params.error ?? (params.statusCode >= 500 ? 'Internal Server Error' : 'Error'),
      code: params.code,
      message: params.message,
      requestId: params.requestId ?? null,
      sentryEventId: null,
      timestamp: new Date().toISOString(),
      path: params.path ?? '',
      ...(Array.isArray(params.issues) ? { issues: params.issues } : {}),
    },
  });
}

export function normalizeScaceError(err: unknown): ScaceApiError {
  if (isScaceApiError(err)) {
    return err;
  }
  if (typeof err === 'object' && err !== null && 'code' in err && 'message' in err) {
    const raw = err as {
      statusCode?: unknown;
      code?: unknown;
      message?: unknown;
      requestId?: unknown;
      issues?: unknown;
    };
    return buildSdkApiError({
      statusCode: Number(raw.statusCode ?? 0),
      code: String(raw.code ?? 'API_ERROR'),
      message: String(raw.message ?? 'Unexpected Scace API error.'),
      requestId: typeof raw.requestId === 'string' ? raw.requestId : null,
      issues: raw.issues,
    });
  }
  return buildSdkApiError({
    statusCode: 0,
    code: 'NETWORK_ERROR',
    message: err instanceof Error ? err.message : 'Unable to reach Scace API.',
  });
}

export interface ScaceSafeResult<T> {
  ok: boolean;
  data?: T;
  error?: ScaceApiError;
}

export interface ScaceClientOptions {
  baseUrl: string;
  timeoutMs?: number;
  onError?: (error: ScaceApiError) => void | Promise<void>;
}

export type PosScaceClient = ScaceSdk & {
  setBaseUrl: (nextUrl: string) => void;
  getBaseUrl: () => string;
  setBoundLocationId: (locationId?: string) => void;
  getAuthType: () => ScaceAuthConfig['type'];
};

export function createScaceClient(options: ScaceClientOptions): PosScaceClient {
  let baseUrl = (options.baseUrl || DEFAULT_SCACE_API_URL).trim().replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? 30_000;
  let authConfig: ScaceAuthConfig = { type: 'none' };
  let organizationId: string | undefined;
  let locationId: string | undefined;
  let checkInToken: string | undefined;

  const instantiate = (url: string): ScaceSdk => {
    const sdk = createOfficialScaceClient({
      baseUrl: url,
      timeoutMs,
      auth: authConfig,
      organizationId,
      locationId,
      onError: options.onError,
    });
    if (checkInToken) {
      sdk.setDeviceCheckInToken(checkInToken);
    }
    return sdk;
  };

  let inner: ScaceSdk = instantiate(baseUrl);

  const setBaseUrl = (nextUrl: string) => {
    const normalized = nextUrl.trim().replace(/\/+$/, '');
    if (normalized && normalized !== baseUrl) {
      baseUrl = normalized;
      inner = instantiate(baseUrl);
    }
  };

  const getBaseUrl = () => baseUrl;

  const setAuth = (nextAuth: ScaceAuthConfig) => {
    authConfig = nextAuth;
    inner.setAuth(nextAuth);
  };

  const setBearerToken = (token: string) => {
    setAuth({ type: 'bearer', token });
  };

  const setOAuthTokens = (
    accessToken: string,
    opts: {
      refreshToken?: string;
      clientId: string;
      tokenEndpoint?: string;
      onTokenRefreshed?: (tokens: ScaceOAuth2TokenSet) => void | Promise<void>;
      onAuthInvalid?: () => void | Promise<void>;
    },
  ) => {
    setAuth({
      type: 'oauth2Bearer',
      accessToken,
      refreshToken: opts.refreshToken,
      clientId: opts.clientId,
      tokenEndpoint: opts.tokenEndpoint,
      onTokenRefreshed: opts.onTokenRefreshed,
      onAuthInvalid: opts.onAuthInvalid,
    });
  };

  const setCustomerToken: ScaceSdk['setCustomerToken'] = (token, opts) => {
    setAuth({
      type: 'customerBearer',
      token,
      refreshToken: opts?.refreshToken,
      useCookieRefresh: opts?.useCookieRefresh,
      onTokenRefreshed: opts?.onTokenRefreshed,
    });
  };

  const setPat = (token: string) => {
    setAuth({ type: 'pat', token });
  };

  const setDeviceCredential = (credential?: string, nextCheckInToken?: string) => {
    const trimmed = credential?.trim();
    if (!trimmed) {
      checkInToken = undefined;
      authConfig = { type: 'none' };
      inner.clearAuth();
      inner.setDeviceCheckInToken(undefined);
      return;
    }
    if (nextCheckInToken !== undefined) {
      checkInToken = nextCheckInToken?.trim() || undefined;
    }
    authConfig = { type: 'deviceCredential', credential: trimmed, checkInToken };
    inner.setDeviceCredential(trimmed, checkInToken);
  };

  const setDeviceCheckInToken = (token: string | undefined) => {
    checkInToken = token?.trim() || undefined;
    if (authConfig.type === 'deviceCredential') {
      authConfig = { ...authConfig, checkInToken };
    }
    inner.setDeviceCheckInToken(checkInToken);
  };

  const clearAuth = () => {
    checkInToken = undefined;
    authConfig = { type: 'none' };
    inner.clearAuth();
    inner.setDeviceCheckInToken(undefined);
  };

  const setOrganizationId = (nextOrgId: string | undefined) => {
    organizationId = nextOrgId?.trim() || undefined;
    inner.setOrganizationId(organizationId);
  };

  const setLocationId = (nextLocId: string | undefined) => {
    locationId = nextLocId?.trim() || undefined;
    inner.setLocationId(locationId);
  };

  return new Proxy({} as PosScaceClient, {
    get(_target, prop) {
      switch (prop) {
        case 'setBaseUrl':
          return setBaseUrl;
        case 'getBaseUrl':
          return getBaseUrl;
        case 'setAuth':
          return setAuth;
        case 'setBearerToken':
          return setBearerToken;
        case 'setOAuthTokens':
          return setOAuthTokens;
        case 'setCustomerToken':
          return setCustomerToken;
        case 'setPat':
          return setPat;
        case 'setDeviceCredential':
          return setDeviceCredential;
        case 'setDeviceCheckInToken':
          return setDeviceCheckInToken;
        case 'clearAuth':
          return clearAuth;
        case 'setOrganizationId':
          return setOrganizationId;
        case 'setLocationId':
        case 'setBoundLocationId':
          return setLocationId;
        case 'getAuthType':
          return () => authConfig.type;
        case 'devices':
          return new Proxy(inner.devices, {
            get(devTarget, devProp) {
              if (devProp === 'getCurrentContext') {
                return () => {
                  if (authConfig.type === 'none') {
                    const missingErr = buildSdkApiError({
                      statusCode: 401,
                      error: 'Unauthorized',
                      code: 'DEVICE_NOT_INITIALIZED',
                      message:
                        'Terminal is not paired. Initialize with a setup token, setup code, or device code first.',
                      path: '/api/v1/devices/current',
                    });
                    void options.onError?.(missingErr);
                    return Promise.reject(missingErr);
                  }
                  return devTarget.getCurrentContext();
                };
              }
              return Reflect.get(devTarget, devProp);
            },
          });
        default: {
          const val = Reflect.get(inner, prop);
          return typeof val === 'function' ? val.bind(inner) : val;
        }
      }
    },
  });
}

let sessionExpiredListener: ((err: ScaceApiError) => void) | null = null;

export function onScaceSessionExpired(listener: ((err: ScaceApiError) => void) | null) {
  sessionExpiredListener = listener;
}

export function getStoredBrowserApiUrl(): string {
  const defaultApiUrl = getDefaultScaceApiUrl();
  if (typeof localStorage === 'undefined') return defaultApiUrl;
  return (
    localStorage.getItem(BROWSER_STORAGE_KEYS.apiBaseUrl)?.trim().replace(/\/+$/, '') ||
    defaultApiUrl
  );
}

export function setStoredBrowserApiUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '') || getDefaultScaceApiUrl();
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(BROWSER_STORAGE_KEYS.apiBaseUrl, normalized);
  }
  scaceSdk.setBaseUrl(normalized);
  return normalized;
}

export function getStoredAuthPortalUrl(): string {
  const defaultAuthUrl = getDefaultScaceAuthUrl();
  if (typeof localStorage === 'undefined') return defaultAuthUrl;
  return (
    localStorage.getItem(BROWSER_STORAGE_KEYS.authPortalUrl)?.trim().replace(/\/+$/, '') ||
    defaultAuthUrl
  );
}

export function setStoredAuthPortalUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '') || getDefaultScaceAuthUrl();
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(BROWSER_STORAGE_KEYS.authPortalUrl, normalized);
  }
  return normalized;
}

export const scaceSdk = createScaceClient({
  baseUrl: getStoredBrowserApiUrl(),
  timeoutMs: 30_000,
  onError: (err) => {
    const authType = scaceSdk.getAuthType();
    if (authType === 'deviceCredential') {
      if (
        err.statusCode === 401 ||
        (err.statusCode === 403 && err.code === 'DEVICE_CHECKIN_REQUIRED')
      ) {
        scaceSdk.setDeviceCheckInToken(undefined);
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem(BROWSER_STORAGE_KEYS.checkInToken);
        }
        sessionExpiredListener?.(err);
      }
      return;
    }

    if ((authType === 'oauth2Bearer' || authType === 'bearer') && err.statusCode === 401) {
      clearWebOAuthSession();
      sessionExpiredListener?.(err);
    }
  },
});

export function getStoredWebOAuthSession(): ScaceWebOAuthSession | null {
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(BROWSER_STORAGE_KEYS.webOAuthSession);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ScaceWebOAuthSession;
    if (!parsed || typeof parsed.accessToken !== 'string' || !parsed.accessToken.trim()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function persistWebOAuthSession(session: ScaceWebOAuthSession): void {
  if (session.apiBaseUrl) {
    setStoredBrowserApiUrl(session.apiBaseUrl);
  }
  if (session.authPortalUrl) {
    setStoredAuthPortalUrl(session.authPortalUrl);
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(BROWSER_STORAGE_KEYS.webOAuthSession, JSON.stringify(session));
    if (session.organizationId) {
      localStorage.setItem(BROWSER_STORAGE_KEYS.selectedOrgId, session.organizationId);
    }
    if (session.locationId) {
      localStorage.setItem(BROWSER_STORAGE_KEYS.boundLocationId, session.locationId);
    }
  }
  applyWebOAuthSessionToSdk(session);
}

function applyWebOAuthSessionToSdk(session: ScaceWebOAuthSession): void {
  if (session.apiBaseUrl) {
    scaceSdk.setBaseUrl(session.apiBaseUrl);
  }
  if (session.authKind === 'bearer') {
    scaceSdk.setBearerToken(session.accessToken);
  } else {
    scaceSdk.setOAuthTokens(session.accessToken, {
      refreshToken: session.refreshToken,
      clientId: getWebOAuthClientId(),
      onTokenRefreshed: (tokens) => {
        const current = getStoredWebOAuthSession() ?? session;
        const updated: ScaceWebOAuthSession = {
          ...current,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken ?? current.refreshToken,
          expiresAtMs: tokens.expiresIn ? Date.now() + tokens.expiresIn * 1000 : current.expiresAtMs,
        };
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(BROWSER_STORAGE_KEYS.webOAuthSession, JSON.stringify(updated));
        }
      },
      onAuthInvalid: () => {
        clearWebOAuthSession();
        sessionExpiredListener?.(
          buildSdkApiError({
            statusCode: 401,
            error: 'Unauthorized',
            code: 'OAUTH_SESSION_EXPIRED',
            message: 'Your Scace sign-in session expired. Please sign in again.',
          }),
        );
      },
    });
  }
  const orgId =
    session.organizationId ??
    (typeof localStorage !== 'undefined'
      ? localStorage.getItem(BROWSER_STORAGE_KEYS.selectedOrgId)
      : null);
  const locId =
    session.locationId ??
    (typeof localStorage !== 'undefined'
      ? localStorage.getItem(BROWSER_STORAGE_KEYS.boundLocationId)
      : null);
  scaceSdk.setOrganizationId(orgId || undefined);
  scaceSdk.setLocationId(locId || undefined);
}

export function restoreWebOAuthSession(): ScaceWebOAuthSession | null {
  scaceSdk.setBaseUrl(getStoredBrowserApiUrl());
  const session = getStoredWebOAuthSession();
  if (!session) return null;
  applyWebOAuthSessionToSdk(session);
  return session;
}

export function persistSelectedWebOrganization(organizationId: string | null | undefined): void {
  const normalized = organizationId?.trim() || null;
  if (typeof localStorage !== 'undefined') {
    if (normalized) {
      localStorage.setItem(BROWSER_STORAGE_KEYS.selectedOrgId, normalized);
    } else {
      localStorage.removeItem(BROWSER_STORAGE_KEYS.selectedOrgId);
    }
  }
  const existing = getStoredWebOAuthSession();
  if (existing) {
    const next: ScaceWebOAuthSession = { ...existing, organizationId: normalized };
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BROWSER_STORAGE_KEYS.webOAuthSession, JSON.stringify(next));
    }
  }
  scaceSdk.setOrganizationId(normalized || undefined);
}

export function persistSelectedWebBranch(locationId: string | null | undefined): void {
  const normalized = locationId?.trim() || null;
  if (typeof localStorage !== 'undefined') {
    if (normalized) {
      localStorage.setItem(BROWSER_STORAGE_KEYS.boundLocationId, normalized);
    } else {
      localStorage.removeItem(BROWSER_STORAGE_KEYS.boundLocationId);
    }
  }
  const existing = getStoredWebOAuthSession();
  if (existing) {
    const next: ScaceWebOAuthSession = { ...existing, locationId: normalized };
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BROWSER_STORAGE_KEYS.webOAuthSession, JSON.stringify(next));
    }
  }
  scaceSdk.setLocationId(normalized || undefined);
}

export function clearWebOAuthSession(options?: { revokeRemote?: boolean }): void {
  const existing = getStoredWebOAuthSession();
  if (options?.revokeRemote && existing) {
    if (existing.authKind === 'bearer') {
      void scaceSdk.auth.signOut().catch(() => {});
    } else {
      const apiBaseUrl = existing.apiBaseUrl || getStoredBrowserApiUrl();
      const token = existing.refreshToken || existing.accessToken;
      const hint = existing.refreshToken ? 'refresh_token' : 'access_token';
      void revokeOAuthToken({
        apiBaseUrl,
        token,
        tokenTypeHint: hint,
        clientId: getWebOAuthClientId(),
      }).catch(() => {});
    }
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(BROWSER_STORAGE_KEYS.webOAuthSession);
    localStorage.removeItem(BROWSER_STORAGE_KEYS.selectedOrgId);
    localStorage.removeItem(BROWSER_STORAGE_KEYS.boundLocationId);
  }
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(BROWSER_STORAGE_KEYS.webPkcePending);
  }
  scaceSdk.clearAuth();
  scaceSdk.setOrganizationId(undefined);
  scaceSdk.setLocationId(undefined);
}

interface PendingPkceState {
  codeVerifier: string;
  state: string;
  redirectUri: string;
  apiBaseUrl: string;
  authPortalUrl: string;
  organizationId?: string | null;
}

export function getWebOAuthRedirectUri(): string {
  if (typeof window === 'undefined') return 'http://localhost:3000/';
  return `${window.location.origin}/`;
}

export async function startWebOAuthSignIn(params?: {
  apiBaseUrl?: string;
  authPortalUrl?: string;
  organizationId?: string;
}): Promise<string> {
  const apiBaseUrl = setStoredBrowserApiUrl(params?.apiBaseUrl || getStoredBrowserApiUrl());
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
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(BROWSER_STORAGE_KEYS.webPkcePending, JSON.stringify(pending));
  }

  return buildOAuthAuthorizeUrl({
    authPortalUrl,
    clientId: getWebOAuthClientId(),
    redirectUri,
    codeChallenge: pkce.codeChallenge,
    state: pkce.state,
    ...(WEB_OAUTH_SCOPE ? { scope: WEB_OAUTH_SCOPE } : {}),
    organizationId: params?.organizationId,
  });
}

export function hasPendingWebOAuthCallback(search = typeof window !== 'undefined' ? window.location.search : ''): boolean {
  if (!search) return false;
  const params = new URLSearchParams(search);
  return params.has('code') || params.has('error');
}

export async function completeWebOAuthCallback(
  search = typeof window !== 'undefined' ? window.location.search : '',
): Promise<ScaceWebOAuthSession> {
  const params = new URLSearchParams(search);
  const oauthError = params.get('error');
  if (oauthError) {
    const description = params.get('error_description') || `Authorization error: ${oauthError}`;
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(BROWSER_STORAGE_KEYS.webPkcePending);
    }
    throw buildSdkApiError({
      statusCode: 400,
      error: 'OAuthError',
      code: oauthError.toUpperCase(),
      message: description,
    });
  }

  const code = params.get('code')?.trim();
  const state = params.get('state')?.trim();
  if (!code || !state) {
    throw buildSdkApiError({
      statusCode: 400,
      error: 'OAuthError',
      code: 'OAUTH_CALLBACK_INVALID',
      message: 'Missing authorization code or state parameter in OAuth callback.',
    });
  }

  const rawPending =
    typeof sessionStorage !== 'undefined'
      ? sessionStorage.getItem(BROWSER_STORAGE_KEYS.webPkcePending)
      : null;
  if (!rawPending) {
    throw buildSdkApiError({
      statusCode: 400,
      error: 'OAuthError',
      code: 'OAUTH_PKCE_STATE_MISSING',
      message: 'Sign-in session state expired. Please click Sign in with Scace Auth again.',
    });
  }

  const pending = JSON.parse(rawPending) as PendingPkceState;
  if (pending.state !== state) {
    throw buildSdkApiError({
      statusCode: 400,
      error: 'OAuthError',
      code: 'OAUTH_STATE_MISMATCH',
      message: 'OAuth state mismatch. Please restart sign-in.',
    });
  }

  const tokenRes = await exchangeOAuthAuthorizationCode({
    apiBaseUrl: pending.apiBaseUrl,
    clientId: getWebOAuthClientId(),
    code,
    redirectUri: pending.redirectUri,
    codeVerifier: pending.codeVerifier,
  });

  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(BROWSER_STORAGE_KEYS.webPkcePending);
  }

  const callbackOrgId = params.get('organization_id')?.trim() || pending.organizationId || null;
  const callbackLocationId = params.get('location_id')?.trim() || null;

  const session: ScaceWebOAuthSession = {
    authKind: 'oauth2',
    accessToken: tokenRes.access_token,
    refreshToken: tokenRes.refresh_token,
    expiresAtMs: tokenRes.expires_in ? Date.now() + tokenRes.expires_in * 1000 : undefined,
    tokenOrganizationId: callbackOrgId,
    organizationId: callbackOrgId,
    locationId: callbackLocationId,
    apiBaseUrl: pending.apiBaseUrl,
    authPortalUrl: pending.authPortalUrl,
  };
  persistWebOAuthSession(session);
  return session;
}

export function restoreBrowserDeviceAuth(): boolean {
  if (typeof localStorage === 'undefined') return false;
  const savedUrl = getStoredBrowserApiUrl();
  scaceSdk.setBaseUrl(savedUrl);

  const credential = localStorage.getItem(BROWSER_STORAGE_KEYS.deviceCredential);
  if (!credential) return false;

  const checkInToken =
    typeof sessionStorage !== 'undefined'
      ? (sessionStorage.getItem(BROWSER_STORAGE_KEYS.checkInToken) ?? undefined)
      : undefined;
  const boundLoc = localStorage.getItem(BROWSER_STORAGE_KEYS.boundLocationId) ?? undefined;
  scaceSdk.setDeviceCredential(credential, checkInToken);
  scaceSdk.setLocationId(boundLoc);
  return true;
}

export function getOrCreateBrowserHardwareId(): string {
  if (typeof localStorage === 'undefined') return 'browser:ephemeral';
  let hardwareId = localStorage.getItem(BROWSER_STORAGE_KEYS.browserHardwareId);
  if (!hardwareId) {
    const uuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    hardwareId = `browser:${uuid}`;
    localStorage.setItem(BROWSER_STORAGE_KEYS.browserHardwareId, hardwareId);
  }
  return hardwareId;
}

export function persistBrowserPairing(params: {
  apiBaseUrl: string;
  credential: string;
  locationId?: string | null;
}) {
  const normalizedUrl = params.apiBaseUrl.trim().replace(/\/+$/, '') || DEFAULT_SCACE_API_URL;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(BROWSER_STORAGE_KEYS.apiBaseUrl, normalizedUrl);
    localStorage.setItem(BROWSER_STORAGE_KEYS.deviceCredential, params.credential);
    if (params.locationId) {
      localStorage.setItem(BROWSER_STORAGE_KEYS.boundLocationId, params.locationId);
      scaceSdk.setLocationId(params.locationId);
    }
  }
  scaceSdk.setBaseUrl(normalizedUrl);
  scaceSdk.setDeviceCredential(params.credential, undefined);
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(BROWSER_STORAGE_KEYS.checkInToken);
  }
}

export function persistBrowserCheckInToken(checkInToken: string) {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(BROWSER_STORAGE_KEYS.checkInToken, checkInToken);
  }
  scaceSdk.setDeviceCheckInToken(checkInToken);
}

export function clearBrowserCheckInToken() {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(BROWSER_STORAGE_KEYS.checkInToken);
  }
  scaceSdk.setDeviceCheckInToken(undefined);
}

export function clearBrowserPairing() {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(BROWSER_STORAGE_KEYS.deviceCredential);
    localStorage.removeItem(BROWSER_STORAGE_KEYS.boundLocationId);
  }
  clearBrowserCheckInToken();
  scaceSdk.clearAuth();
  scaceSdk.setLocationId(undefined);
}
