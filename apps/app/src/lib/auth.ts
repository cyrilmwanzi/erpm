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

export interface ErpRuntimeConfig {
  apiBaseUrl: string;
  authPortalUrl: string;
  oauthClientId: string;
}

function normalizeServiceUrl(raw: string | undefined, fallback: string): string {
  const trimmed =
    typeof raw === 'string'
      ? raw
          .trim()
          .replace(/^["']+|["']+$/g, '')
          .trim()
      : '';
  if (!trimmed) {
    return fallback;
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

export function getRuntimeConfig(): ErpRuntimeConfig {
  if (typeof window !== 'undefined') {
    const winCfg = (
      window as unknown as {
        __SCACE_RUNTIME_CONFIG__?: Partial<ErpRuntimeConfig> & {
          apiUrl?: string;
        };
      }
    ).__SCACE_RUNTIME_CONFIG__;

    if (
      winCfg &&
      (winCfg.apiBaseUrl || winCfg.apiUrl || winCfg.authPortalUrl || winCfg.oauthClientId)
    ) {
      const metaEnv = import.meta.env ?? {};
      return {
        apiBaseUrl: normalizeServiceUrl(
          winCfg.apiBaseUrl || winCfg.apiUrl || metaEnv.VITE_SCACE_API_URL,
          'https://api.scace.io',
        ),
        authPortalUrl: normalizeServiceUrl(
          winCfg.authPortalUrl || metaEnv.VITE_SCACE_AUTH_URL,
          'https://auth.scace.io',
        ),
        oauthClientId:
          (winCfg.oauthClientId || metaEnv.VITE_SCACE_OAUTH_CLIENT_ID || 'scace_erp').trim() ||
          'scace_erp',
      };
    }
  }

  const procEnv = typeof process !== 'undefined' && process.env ? process.env : {};
  const metaEnv = import.meta.env ?? {};

  return {
    apiBaseUrl: normalizeServiceUrl(
      procEnv.SCACE_API_URL ||
        procEnv.API_URL ||
        procEnv.VITE_SCACE_API_URL ||
        metaEnv.VITE_SCACE_API_URL,
      'https://api.scace.io',
    ),
    authPortalUrl: normalizeServiceUrl(
      procEnv.SCACE_AUTH_URL ||
        procEnv.SCACE_AUTH_PORTAL_URL ||
        procEnv.AUTH_PORTAL_URL ||
        procEnv.VITE_SCACE_AUTH_URL ||
        metaEnv.VITE_SCACE_AUTH_URL,
      'https://auth.scace.io',
    ),
    oauthClientId:
      (
        procEnv.SCACE_OAUTH_CLIENT_ID ||
        procEnv.VITE_SCACE_OAUTH_CLIENT_ID ||
        metaEnv.VITE_SCACE_OAUTH_CLIENT_ID ||
        'scace_erp'
      ).trim() || 'scace_erp',
  };
}

export function getApiBaseUrl(): string {
  return getRuntimeConfig().apiBaseUrl;
}

export function getAuthPortalUrl(): string {
  return getRuntimeConfig().authPortalUrl;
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
