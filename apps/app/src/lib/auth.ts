import {
  buildOAuthAuthorizeUrl,
  createPkceChallenge,
  createScaceClient,
  exchangeOAuthAuthorizationCode,
  type OAuthTokenResponse,
  refreshOAuthAccessToken,
  revokeOAuthToken,
  type ScaceAuthConfig,
  type ScaceSdk,
} from '@scace/sdk';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  role?: string;
}

export interface AuthOrganization {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // Unix timestamp in milliseconds
  tokenType: string;
  scope: string;
}

export interface AuthSession {
  user: AuthUser;
  tokens: AuthTokens;
  organization?: AuthOrganization | null;
  organizations: AuthOrganization[];
  apiBaseUrl: string;
  authPortalUrl: string;
}

export interface PendingPkcePayload {
  codeVerifier: string;
  state: string;
  redirectUri: string;
  returnPath: string;
  apiBaseUrl: string;
  authPortalUrl: string;
  createdAt: number;
}

export const AUTH_STORAGE_KEYS = {
  session: 'scace_erp_auth_session_v1',
  pkcePending: 'scace_erp_pkce_pending_v1',
  activeOrgId: 'scace_erp_active_org_id_v1',
} as const;

export const DEFAULT_API_URL = 'https://api.scace.io';
export const DEFAULT_AUTH_PORTAL_URL = 'https://auth.scace.io';
export const TENANT_APP_DOMAIN = 'app.scace.io';
export const CUSTOMER_AUTH_DOMAIN = 'customers.auth.scace.io';

export interface ErpRuntimeConfig {
  apiUrl: string;
  publicApiUrl: string;
  apiBaseUrl: string;
  authPortalUrl: string;
  appUrl: string;
  tenantAppDomain: string;
  customerAuthDomain: string;
  oauthClientId: string;
  sentryDsn?: string;
  sentryEnvironment?: string;
  sentryTracesSampleRate?: number;
  posthogKey?: string;
  posthogHost?: string;
}

function stripMatchingOuterQuotes(raw: string | undefined | null): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeServiceUrl(raw: string | undefined | null, fallback: string): string {
  const trimmed = stripMatchingOuterQuotes(raw);
  if (!trimmed) {
    return fallback;
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

function normalizeDomainHost(raw: string | undefined | null, fallback: string): string {
  const trimmed = stripMatchingOuterQuotes(raw);
  if (!trimmed) {
    return fallback;
  }
  return (
    trimmed
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .toLowerCase() || fallback
  );
}

export function getRuntimeConfig(): ErpRuntimeConfig {
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {})
      : {};

  if (typeof window !== 'undefined') {
    const winCfg = (
      window as unknown as {
        __SCACE_RUNTIME_CONFIG__?: Partial<ErpRuntimeConfig>;
      }
    ).__SCACE_RUNTIME_CONFIG__;

    if (
      winCfg &&
      (winCfg.apiBaseUrl ||
        winCfg.publicApiUrl ||
        winCfg.apiUrl ||
        winCfg.authPortalUrl ||
        winCfg.appUrl ||
        winCfg.tenantAppDomain ||
        winCfg.customerAuthDomain ||
        winCfg.oauthClientId)
    ) {
      const apiUrl = normalizeServiceUrl(
        winCfg.apiUrl ||
          winCfg.publicApiUrl ||
          winCfg.apiBaseUrl ||
          metaEnv.VITE_SCACE_API_URL ||
          metaEnv.VITE_API_URL,
        DEFAULT_API_URL,
      );
      const publicApiUrl = normalizeServiceUrl(
        winCfg.publicApiUrl ||
          winCfg.apiBaseUrl ||
          metaEnv.VITE_SCACE_PUBLIC_API_URL ||
          metaEnv.VITE_SCACE_API_URL ||
          metaEnv.VITE_API_URL ||
          winCfg.apiUrl,
        apiUrl,
      );
      const tenantAppDomain = normalizeDomainHost(
        winCfg.tenantAppDomain || metaEnv.VITE_TENANT_APP_DOMAIN,
        TENANT_APP_DOMAIN,
      );
      const customerAuthDomain = normalizeDomainHost(
        winCfg.customerAuthDomain || metaEnv.VITE_CUSTOMER_AUTH_DOMAIN,
        CUSTOMER_AUTH_DOMAIN,
      );
      const appUrl = normalizeServiceUrl(
        winCfg.appUrl || metaEnv.VITE_APP_URL,
        `https://${tenantAppDomain}`,
      );

      return {
        apiUrl,
        publicApiUrl,
        apiBaseUrl: publicApiUrl,
        authPortalUrl: normalizeServiceUrl(
          winCfg.authPortalUrl || metaEnv.VITE_SCACE_AUTH_URL || metaEnv.VITE_AUTH_PORTAL_URL,
          DEFAULT_AUTH_PORTAL_URL,
        ),
        appUrl,
        tenantAppDomain,
        customerAuthDomain,
        oauthClientId:
          stripMatchingOuterQuotes(
            winCfg.oauthClientId || metaEnv.VITE_SCACE_OAUTH_CLIENT_ID || 'scace_erp',
          ) || 'scace_erp',
        ...(winCfg.sentryDsn ? { sentryDsn: winCfg.sentryDsn } : {}),
        ...(winCfg.sentryEnvironment ? { sentryEnvironment: winCfg.sentryEnvironment } : {}),
        ...(typeof winCfg.sentryTracesSampleRate === 'number'
          ? { sentryTracesSampleRate: winCfg.sentryTracesSampleRate }
          : {}),
        ...(winCfg.posthogKey ? { posthogKey: winCfg.posthogKey } : {}),
        ...(winCfg.posthogHost ? { posthogHost: winCfg.posthogHost } : {}),
      };
    }
  }

  const procEnv = typeof process !== 'undefined' && process.env ? process.env : {};

  const apiUrl = normalizeServiceUrl(
    procEnv.SCACE_API_URL ||
      procEnv.API_URL ||
      procEnv.VITE_SCACE_API_URL ||
      procEnv.VITE_API_URL ||
      procEnv.SCACE_API_BASE_URL ||
      metaEnv.VITE_SCACE_API_URL ||
      metaEnv.VITE_API_URL,
    DEFAULT_API_URL,
  );
  const publicApiRaw =
    procEnv.SCACE_PUBLIC_API_URL ||
    procEnv.PUBLIC_API_URL ||
    procEnv.VITE_SCACE_PUBLIC_API_URL ||
    procEnv.VITE_SCACE_API_URL ||
    procEnv.VITE_API_URL ||
    procEnv.SCACE_API_BASE_URL ||
    metaEnv.VITE_SCACE_PUBLIC_API_URL ||
    metaEnv.VITE_SCACE_API_URL ||
    metaEnv.VITE_API_URL ||
    '';
  const publicApiUrl = stripMatchingOuterQuotes(publicApiRaw)
    ? normalizeServiceUrl(publicApiRaw, apiUrl)
    : apiUrl;

  const tenantAppDomain = normalizeDomainHost(
    procEnv.SCACE_TENANT_APP_DOMAIN || procEnv.TENANT_APP_DOMAIN || metaEnv.VITE_TENANT_APP_DOMAIN,
    TENANT_APP_DOMAIN,
  );
  const customerAuthDomain = normalizeDomainHost(
    procEnv.SCACE_CUSTOMER_AUTH_DOMAIN ||
      procEnv.CUSTOMER_AUTH_DOMAIN ||
      metaEnv.VITE_CUSTOMER_AUTH_DOMAIN,
    CUSTOMER_AUTH_DOMAIN,
  );
  const appUrl = normalizeServiceUrl(
    procEnv.SCACE_APP_URL ||
      procEnv.VITE_SCACE_APP_URL ||
      procEnv.VITE_APP_URL ||
      metaEnv.VITE_SCACE_APP_URL ||
      metaEnv.VITE_APP_URL,
    `https://${tenantAppDomain}`,
  );

  const sentryDsn = stripMatchingOuterQuotes(
    procEnv.VITE_SENTRY_DSN || procEnv.SENTRY_DSN || metaEnv.VITE_SENTRY_DSN,
  );
  const sentryEnvironment = stripMatchingOuterQuotes(
    procEnv.VITE_SENTRY_ENVIRONMENT ||
      procEnv.SENTRY_ENVIRONMENT ||
      metaEnv.VITE_SENTRY_ENVIRONMENT ||
      procEnv.NODE_ENV ||
      metaEnv.MODE ||
      'production',
  );
  const rawSampleRate = Number.parseFloat(
    stripMatchingOuterQuotes(
      procEnv.VITE_SENTRY_TRACES_SAMPLE_RATE ||
        procEnv.SENTRY_TRACES_SAMPLE_RATE ||
        metaEnv.VITE_SENTRY_TRACES_SAMPLE_RATE ||
        '1.0',
    ) || '1.0',
  );
  const posthogKey = stripMatchingOuterQuotes(
    procEnv.VITE_POSTHOG_KEY ||
      procEnv.POSTHOG_API_KEY ||
      procEnv.POSTHOG_PROJECT_TOKEN ||
      metaEnv.VITE_POSTHOG_KEY,
  );
  const posthogHost = normalizeServiceUrl(
    procEnv.VITE_POSTHOG_HOST || procEnv.POSTHOG_HOST || metaEnv.VITE_POSTHOG_HOST,
    'https://us.i.posthog.com',
  );

  return {
    apiUrl,
    publicApiUrl,
    apiBaseUrl: publicApiUrl,
    authPortalUrl: normalizeServiceUrl(
      procEnv.SCACE_AUTH_URL ||
        procEnv.SCACE_AUTH_PORTAL_URL ||
        procEnv.AUTH_PORTAL_URL ||
        procEnv.SCACE_AUTH_BASE_URL ||
        procEnv.VITE_SCACE_AUTH_URL ||
        procEnv.VITE_AUTH_PORTAL_URL ||
        metaEnv.VITE_SCACE_AUTH_URL ||
        metaEnv.VITE_AUTH_PORTAL_URL,
      DEFAULT_AUTH_PORTAL_URL,
    ),
    appUrl,
    tenantAppDomain,
    customerAuthDomain,
    oauthClientId:
      stripMatchingOuterQuotes(
        procEnv.SCACE_OAUTH_CLIENT_ID ||
          procEnv.VITE_SCACE_OAUTH_CLIENT_ID ||
          metaEnv.VITE_SCACE_OAUTH_CLIENT_ID ||
          'scace_erp',
      ) || 'scace_erp',
    ...(sentryDsn ? { sentryDsn } : {}),
    sentryEnvironment: sentryEnvironment || 'production',
    sentryTracesSampleRate: Number.isFinite(rawSampleRate)
      ? Math.min(1, Math.max(0, rawSampleRate))
      : 1.0,
    ...(posthogKey ? { posthogKey } : {}),
    posthogHost,
  };
}

export function getApiBaseUrl(): string {
  return getRuntimeConfig().apiBaseUrl;
}

export function getPublicApiBaseUrl(): string {
  return getRuntimeConfig().publicApiUrl;
}

export function getAuthPortalUrl(): string {
  return getRuntimeConfig().authPortalUrl;
}

export function getAppUrl(): string {
  return getRuntimeConfig().appUrl;
}

export function getTenantAppDomain(): string {
  return getRuntimeConfig().tenantAppDomain;
}

export function getCustomerAuthDomain(): string {
  return getRuntimeConfig().customerAuthDomain;
}

export function getOAuthClientId(): string {
  return getRuntimeConfig().oauthClientId;
}

export function getOAuthRedirectUri(): string {
  if (typeof window === 'undefined') {
    return 'http://localhost:3000/callback';
  }
  return `${window.location.origin}/callback`;
}

type AuthSessionListener = (session: AuthSession | null) => void;
const sessionListeners = new Set<AuthSessionListener>();

function notifySessionListeners(session: AuthSession | null): void {
  for (const listener of sessionListeners) {
    try {
      listener(session);
    } catch (err) {
      console.error('Auth session listener error:', err);
    }
  }
}

export function subscribeAuthSessionChanges(listener: AuthSessionListener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function getStoredSession(): AuthSession | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEYS.session);
    if (!raw) return null;
    const session = JSON.parse(raw) as AuthSession;
    if (!session?.tokens?.accessToken || !session?.user?.id) return null;
    return session;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: AuthSession): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(AUTH_STORAGE_KEYS.session, JSON.stringify(session));
    if (session.organization?.id) {
      localStorage.setItem(AUTH_STORAGE_KEYS.activeOrgId, session.organization.id);
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEYS.activeOrgId);
    }
    notifySessionListeners(session);
  } catch (err) {
    console.error('Failed to save Scace ERP auth session to localStorage:', err);
  }
}

export function clearStoredSession(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(AUTH_STORAGE_KEYS.session);
    localStorage.removeItem(AUTH_STORAGE_KEYS.activeOrgId);
    notifySessionListeners(null);
  } catch {}
}

export function isSessionExpired(session: AuthSession, bufferMs = 60000): boolean {
  if (!session?.tokens?.expiresAt) return true;
  return Date.now() + bufferMs >= session.tokens.expiresAt;
}

interface RawMeResponse {
  user?: {
    id?: string;
    name?: string;
    email?: string;
    image?: string | null;
    role?: string;
    platformRole?: string;
  };
  activeOrganizationId?: string | null;
  authContext?: {
    organizationId?: string | null;
  } | null;
  session?: {
    activeOrganizationId?: string | null;
  } | null;
  organizations?: Array<{
    id: string;
    name: string;
    slug: string;
    logo?: string | null;
    role?: string;
  }>;
}

function hydrateIdentityFromMe(
  meRes: RawMeResponse | null | undefined,
  fallback?: {
    user?: AuthUser;
    organization?: AuthOrganization | null;
    organizations?: AuthOrganization[];
  },
): {
  user: AuthUser;
  organization: AuthOrganization | null;
  organizations: AuthOrganization[];
} {
  const rawOrgs = Array.isArray(meRes?.organizations) ? meRes.organizations : [];
  const orgList: AuthOrganization[] =
    rawOrgs.length > 0
      ? rawOrgs.map((o) => ({
          id: o.id,
          name: o.name,
          slug: o.slug,
          logoUrl: o.logo ?? null,
        }))
      : (fallback?.organizations ?? []);

  const activeId =
    meRes?.authContext?.organizationId ??
    meRes?.activeOrganizationId ??
    meRes?.session?.activeOrganizationId ??
    fallback?.organization?.id ??
    null;

  const activeOrg =
    (activeId ? orgList.find((o) => o.id === activeId) : null) ?? orgList[0] ?? null;
  const matchingRawOrg = activeOrg ? rawOrgs.find((o) => o.id === activeOrg.id) : undefined;

  const resolvedRole =
    matchingRawOrg?.role ||
    meRes?.user?.role ||
    meRes?.user?.platformRole ||
    fallback?.user?.role ||
    'Member';

  const userProfile: AuthUser = meRes?.user?.id
    ? {
        id: meRes.user.id,
        name: meRes.user.name || meRes.user.email || 'Scace User',
        email: meRes.user.email || '',
        avatarUrl: meRes.user.image ?? fallback?.user?.avatarUrl ?? null,
        role: resolvedRole,
      }
    : (fallback?.user ?? {
        id: 'user_unknown',
        name: 'Authenticated User',
        email: '',
      });

  return {
    user: userProfile,
    organization: activeOrg,
    organizations: orgList,
  };
}

export async function initiateOAuthSignIn(options?: {
  destinationPath?: string;
  organizationId?: string;
  apiBaseUrl?: string;
  authPortalUrl?: string;
  clientId?: string;
}): Promise<string> {
  const apiBaseUrl = options?.apiBaseUrl || getApiBaseUrl();
  const authPortalUrl = options?.authPortalUrl || getAuthPortalUrl();
  const clientId = options?.clientId || getOAuthClientId();
  const redirectUri = getOAuthRedirectUri();
  const returnPath =
    options?.destinationPath ||
    (typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/');

  const pkce = await createPkceChallenge();

  const pendingPayload: PendingPkcePayload = {
    codeVerifier: pkce.codeVerifier,
    state: pkce.state,
    redirectUri,
    returnPath: returnPath.startsWith('/callback') ? '/' : returnPath,
    apiBaseUrl,
    authPortalUrl,
    createdAt: Date.now(),
  };

  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(AUTH_STORAGE_KEYS.pkcePending, JSON.stringify(pendingPayload));
  }

  return buildOAuthAuthorizeUrl({
    authPortalUrl,
    clientId,
    redirectUri,
    codeChallenge: pkce.codeChallenge,
    state: pkce.state,
    scope: 'openid profile email offline_access',
    organizationId: options?.organizationId,
  });
}

export async function handleOAuthCallback(
  params: URLSearchParams,
  fetchFn?: typeof globalThis.fetch,
): Promise<{ session: AuthSession; returnPath: string }> {
  const oauthError = params.get('error');
  if (oauthError) {
    const errorDescription =
      params.get('error_description') || `OAuth authorization failed: ${oauthError}`;
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(AUTH_STORAGE_KEYS.pkcePending);
    }
    throw new Error(errorDescription);
  }

  const code = params.get('code')?.trim();
  const state = params.get('state')?.trim();

  if (!code || !state) {
    throw new Error('Missing authorization code or state parameter in OAuth callback.');
  }

  let pending: PendingPkcePayload | null = null;
  if (typeof sessionStorage !== 'undefined') {
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEYS.pkcePending);
    if (raw) {
      try {
        pending = JSON.parse(raw) as PendingPkcePayload;
      } catch {}
    }
  }

  if (!pending || pending.state !== state) {
    throw new Error('Invalid or expired OAuth state parameter. Please initiate sign-in again.');
  }

  const clientId = getOAuthClientId();
  const tokenResponse: OAuthTokenResponse = await exchangeOAuthAuthorizationCode({
    apiBaseUrl: pending.apiBaseUrl,
    clientId,
    code,
    redirectUri: pending.redirectUri,
    codeVerifier: pending.codeVerifier,
    fetch: fetchFn,
  });

  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(AUTH_STORAGE_KEYS.pkcePending);
  }

  const client = createScaceClient({
    baseUrl: pending.apiBaseUrl,
    auth: {
      type: 'bearer',
      token: tokenResponse.access_token,
    },
    fetch: fetchFn,
  });

  let identity: {
    user: AuthUser;
    organization: AuthOrganization | null;
    organizations: AuthOrganization[];
  } = {
    user: {
      id: 'user_unknown',
      name: 'Authenticated User',
      email: '',
    },
    organization: null,
    organizations: [],
  };

  try {
    const meRes = (await client.auth.me()) as RawMeResponse;
    identity = hydrateIdentityFromMe(meRes);
  } catch (err) {
    console.warn('Could not fetch /api/v1/me after token exchange, using token identity:', err);
  }

  const session: AuthSession = {
    user: identity.user,
    tokens: {
      accessToken: tokenResponse.access_token,
      refreshToken: tokenResponse.refresh_token,
      expiresAt: Date.now() + Math.max(60, tokenResponse.expires_in) * 1000,
      tokenType: tokenResponse.token_type || 'Bearer',
      scope: tokenResponse.scope || '',
    },
    organization: identity.organization,
    organizations: identity.organizations,
    apiBaseUrl: pending.apiBaseUrl,
    authPortalUrl: pending.authPortalUrl,
  };

  saveStoredSession(session);
  return { session, returnPath: pending.returnPath || '/' };
}

export async function syncSessionProfile(
  session: AuthSession,
  fetchFn?: typeof globalThis.fetch,
): Promise<AuthSession> {
  const client = createAuthenticatedScaceClient(session, fetchFn);
  const meRes = (await client.auth.me()) as RawMeResponse;
  const latestSession = getStoredSession() ?? session;
  const identity = hydrateIdentityFromMe(meRes, {
    user: latestSession.user,
    organization: latestSession.organization,
    organizations: latestSession.organizations,
  });

  const updated: AuthSession = {
    ...latestSession,
    user: identity.user,
    organization: identity.organization,
    organizations: identity.organizations,
  };
  saveStoredSession(updated);
  return updated;
}

export async function refreshSession(
  session: AuthSession,
  fetchFn?: typeof globalThis.fetch,
): Promise<AuthSession> {
  if (!session.tokens.refreshToken) {
    throw new Error('Cannot refresh token: no refresh token available in session.');
  }

  const clientId = getOAuthClientId();
  const tokenResponse: OAuthTokenResponse = await refreshOAuthAccessToken({
    apiBaseUrl: session.apiBaseUrl,
    clientId,
    refreshToken: session.tokens.refreshToken,
    fetch: fetchFn,
  });

  const updatedSession: AuthSession = {
    ...session,
    tokens: {
      accessToken: tokenResponse.access_token,
      refreshToken: tokenResponse.refresh_token || session.tokens.refreshToken,
      expiresAt: Date.now() + Math.max(60, tokenResponse.expires_in) * 1000,
      tokenType: tokenResponse.token_type || session.tokens.tokenType,
      scope: tokenResponse.scope || session.tokens.scope,
    },
  };

  saveStoredSession(updatedSession);
  return updatedSession;
}

export async function signOut(
  session?: AuthSession | null,
  fetchFn?: typeof globalThis.fetch,
): Promise<void> {
  const current = session || getStoredSession();
  if (current?.tokens?.refreshToken || current?.tokens?.accessToken) {
    const tokenToRevoke = current.tokens.refreshToken || current.tokens.accessToken;
    const clientId = getOAuthClientId();
    try {
      await revokeOAuthToken({
        apiBaseUrl: current.apiBaseUrl,
        clientId,
        token: tokenToRevoke,
        tokenTypeHint: current.tokens.refreshToken ? 'refresh_token' : 'access_token',
        fetch: fetchFn,
      });
    } catch (err) {
      console.warn('Token revocation request failed during sign out:', err);
    }
  }

  clearStoredSession();
}

export function createAuthenticatedScaceClient(
  session: AuthSession,
  fetchFn?: typeof globalThis.fetch,
): ScaceSdk {
  const authConfig: ScaceAuthConfig = session.tokens.refreshToken
    ? {
        type: 'oauth2Bearer',
        accessToken: session.tokens.accessToken,
        refreshToken: session.tokens.refreshToken,
        clientId: getOAuthClientId(),
        onTokenRefreshed: (tokens) => {
          const latest = getStoredSession() ?? session;
          const next: AuthSession = {
            ...latest,
            tokens: {
              accessToken: tokens.accessToken,
              refreshToken: tokens.refreshToken || latest.tokens.refreshToken,
              expiresAt: Date.now() + Math.max(60, tokens.expiresIn ?? 3600) * 1000,
              tokenType: tokens.tokenType || latest.tokens.tokenType || 'Bearer',
              scope: tokens.scope || latest.tokens.scope || '',
            },
          };
          saveStoredSession(next);
        },
        onAuthInvalid: () => {
          clearStoredSession();
        },
      }
    : {
        type: 'bearer',
        token: session.tokens.accessToken,
      };

  return createScaceClient({
    baseUrl: session.apiBaseUrl,
    auth: authConfig,
    organizationId: session.organization?.id,
    fetch: fetchFn,
  });
}
