import {
  buildOAuthAuthorizeUrl,
  createPkceChallenge,
  createScaceClient,
  exchangeOAuthAuthorizationCode,
  isScaceApiError,
  type OAuthTokenResponse,
  type PasswordOtpStartResult,
  refreshOAuthAccessToken,
  revokeOAuthToken,
  type ScaceAuthConfig,
  type ScaceSdk,
} from '@scace/sdk';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  avatarUrl?: string | null;
  role?: string;
  platformRole?: string;
  isSystemAdmin?: boolean;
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

export type AuthSessionMethod = 'oauth2' | 'cookie' | 'bearer';

export interface TenantAccessError {
  slug: string;
  status: 'not_found' | 'forbidden';
  message: string;
}

export interface ProfileLoadError {
  message: string;
  statusCode?: number;
  timestamp: number;
}

export interface AuthSession {
  authMethod?: AuthSessionMethod;
  user: AuthUser;
  tokens?: AuthTokens;
  organization?: AuthOrganization | null;
  organizations: AuthOrganization[];
  permissions?: Record<string, string[]> | null;
  tenantAccessError?: TenantAccessError | null;
  emailVerificationRequired?: boolean;
  profileLoadError?: ProfileLoadError | null;
  apiBaseUrl: string;
  authPortalUrl: string;
}

export function extractProfileLoadError(err: unknown): ProfileLoadError {
  const statusCode = isScaceApiError(err) ? err.statusCode : undefined;
  let message = 'Unable to load your account profile and organizations. Please try again.';
  if (err instanceof Error && err.message.trim().length > 0) {
    message = err.message.trim();
  } else if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string' &&
    (err as { message: string }).message.trim().length > 0
  ) {
    message = (err as { message: string }).message.trim();
  }
  return {
    message,
    ...(typeof statusCode === 'number' ? { statusCode } : {}),
    timestamp: Date.now(),
  };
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

export const TENANT_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
export const RESERVED_TENANT_SLUGS = new Set<string>([
  'www',
  'api',
  'auth',
  'app',
  'docs',
  'admin',
  'mcp',
  'oauth',
  'mail',
  'cdn',
  'status',
  'support',
  'billing',
  'help',
  'assets',
  'static',
  'staging',
  'dev',
  'test',
  'localhost',
  'scace',
  'root',
  'system',
  'customers',
]);

export function isValidTenantSlug(rawSlug: string | null | undefined): boolean {
  if (!rawSlug) return false;
  const clean = rawSlug.trim().toLowerCase();
  return TENANT_SLUG_REGEX.test(clean) && !RESERVED_TENANT_SLUGS.has(clean);
}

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

function isViteDevProxyRuntime(): boolean {
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? ((import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env ??
        {})
      : {};
  const procEnv = typeof process !== 'undefined' && process.env ? process.env : {};
  const isDev = metaEnv.DEV === true || metaEnv.DEV === 'true';
  const isTest =
    Boolean(metaEnv.VITEST) ||
    metaEnv.MODE === 'test' ||
    procEnv.NODE_ENV === 'test' ||
    Boolean(procEnv.VITEST);
  return isDev && !isTest;
}

export function shouldUseSameOriginProxy(
  configuredApiBaseUrl: string,
  tenantAppDomain: string,
  options?: { enableLocalDevProxy?: boolean },
): boolean {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return false;
  }
  const hostname = (window.location.hostname || '').trim().toLowerCase();
  const origin = window.location.origin;
  if (!hostname || !/^https?:\/\//i.test(origin)) {
    return false;
  }
  const isLoopback = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  const enableLocalDevProxy = options?.enableLocalDevProxy ?? isViteDevProxyRuntime();

  // Keep direct default behavior for jsdom/unit tests and real Scace tenant hosts.
  if (
    (isLoopback && !enableLocalDevProxy) ||
    hostname === tenantAppDomain ||
    hostname.endsWith(`.${tenantAppDomain}`) ||
    hostname === 'scace.io' ||
    hostname.endsWith('.scace.io')
  ) {
    return false;
  }
  try {
    const apiHost = new URL(configuredApiBaseUrl).hostname.toLowerCase();
    return apiHost !== hostname;
  } catch {
    return false;
  }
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

      const resolvedApiBaseUrl =
        publicApiUrl === DEFAULT_API_URL && shouldUseSameOriginProxy(publicApiUrl, tenantAppDomain)
          ? window.location.origin
          : publicApiUrl;

      return {
        apiUrl,
        publicApiUrl: resolvedApiBaseUrl,
        apiBaseUrl: resolvedApiBaseUrl,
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

  const resolvedFallbackApiBaseUrl =
    publicApiUrl === DEFAULT_API_URL && shouldUseSameOriginProxy(publicApiUrl, tenantAppDomain)
      ? window.location.origin
      : publicApiUrl;

  return {
    apiUrl,
    publicApiUrl: resolvedFallbackApiBaseUrl,
    apiBaseUrl: resolvedFallbackApiBaseUrl,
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

export function extractTenantSlugFromHostname(
  rawHostOrUrl?: string | null,
  tenantAppDomain = getTenantAppDomain(),
): string | null {
  if (!rawHostOrUrl || typeof rawHostOrUrl !== 'string') {
    return null;
  }
  const firstSegment = rawHostOrUrl.split(',')[0]?.trim();
  if (!firstSegment || firstSegment === 'null') {
    return null;
  }

  let hostname = firstSegment;
  if (/^https?:\/\//i.test(firstSegment)) {
    try {
      hostname = new URL(firstSegment).hostname;
    } catch {
      return null;
    }
  } else {
    hostname = firstSegment.split('/')[0]?.split(':')[0] ?? '';
  }

  const normalizedDomain = normalizeDomainHost(tenantAppDomain, TENANT_APP_DOMAIN).split(':')[0];
  if (!normalizedDomain) {
    return null;
  }

  const lowerHost = hostname.trim().toLowerCase();
  const suffix = `.${normalizedDomain}`;
  if (!lowerHost.endsWith(suffix)) {
    return null;
  }

  const label = lowerHost.slice(0, -suffix.length);
  if (!label || label.includes('.')) {
    return null;
  }
  return isValidTenantSlug(label) ? label : null;
}

export function getCurrentTenantSlug(tenantAppDomain = getTenantAppDomain()): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return extractTenantSlugFromHostname(
    window.location?.hostname || window.location?.host || '',
    tenantAppDomain,
  );
}

export function buildTenantAppOrigin(slug: string, tenantAppDomain = getTenantAppDomain()): string {
  const cleanSlug = slug.trim().toLowerCase();
  if (!isValidTenantSlug(cleanSlug)) {
    throw new Error(`Invalid or reserved tenant organization slug: "${slug}".`);
  }
  const cleanDomain = normalizeDomainHost(tenantAppDomain, TENANT_APP_DOMAIN);
  const hostWithoutPort = cleanDomain.split(':')[0] ?? cleanDomain;
  const isLoopback = hostWithoutPort === 'localhost' || hostWithoutPort === '127.0.0.1';
  const currentProto =
    typeof window !== 'undefined' && window.location?.protocol === 'http:' ? 'http:' : 'https:';
  const protocol = isLoopback ? currentProto : 'https:';
  return `${protocol}//${cleanSlug}.${cleanDomain}`;
}

export function buildTenantAppUrl(
  slug: string,
  destinationPath = '/',
  tenantAppDomain = getTenantAppDomain(),
): string {
  const origin = buildTenantAppOrigin(slug, tenantAppDomain);
  const safePath =
    destinationPath.startsWith('/') &&
    !destinationPath.startsWith('//') &&
    !destinationPath.startsWith('/\\')
      ? destinationPath
      : '/';
  return `${origin}${safePath}`;
}

export function buildSafeAuthPortalUrl(path = '/', redirectTo?: string | null): string {
  const portalBase = getAuthPortalUrl();
  const safePath =
    path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\') ? path : '/';
  const target = new URL(safePath, portalBase);

  if (redirectTo) {
    const trimmed = redirectTo.trim();
    if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) {
      target.searchParams.set('redirectTo', trimmed);
    } else {
      try {
        const parsedRedirect = new URL(trimmed);
        const tenantDomain = getTenantAppDomain().split(':')[0] ?? TENANT_APP_DOMAIN;
        const isAllowedHttpLocal =
          parsedRedirect.protocol === 'http:' &&
          (parsedRedirect.hostname === 'localhost' || parsedRedirect.hostname === '127.0.0.1');
        const isAllowedTenantHttps =
          parsedRedirect.protocol === 'https:' &&
          (parsedRedirect.hostname === tenantDomain ||
            extractTenantSlugFromHostname(parsedRedirect.hostname, tenantDomain) !== null);
        if (isAllowedHttpLocal || isAllowedTenantHttps) {
          target.searchParams.set('redirectTo', parsedRedirect.toString());
        }
      } catch {
        // Ignore unsafe redirect targets
      }
    }
  }

  return target.toString();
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

export function isSessionAuthenticated(session: AuthSession | null | undefined): boolean {
  if (!session?.user?.id) return false;
  if (session.tenantAccessError || session.emailVerificationRequired || session.profileLoadError) {
    return false;
  }
  if (session.authMethod === 'cookie') return true;
  return Boolean(session.tokens?.accessToken);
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
  if (typeof localStorage !== 'undefined') {
    try {
      if (session.authMethod === 'cookie' || !session.tokens?.accessToken) {
        // Cookie sessions use the HttpOnly .scace.io session cookie as source of truth
        localStorage.removeItem(AUTH_STORAGE_KEYS.session);
      } else {
        localStorage.setItem(AUTH_STORAGE_KEYS.session, JSON.stringify(session));
      }
      if (session.organization?.id) {
        localStorage.setItem(AUTH_STORAGE_KEYS.activeOrgId, session.organization.id);
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEYS.activeOrgId);
      }
    } catch (err) {
      console.error('Failed to save Scace ERP auth session to localStorage:', err);
    }
  }
  notifySessionListeners(session);
}

export function clearStoredSession(): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEYS.session);
      localStorage.removeItem(AUTH_STORAGE_KEYS.activeOrgId);
    } catch {}
  }
  notifySessionListeners(null);
}

export function isSessionExpired(session: AuthSession, bufferMs = 60000): boolean {
  if (session?.authMethod === 'cookie') return false;
  if (!session?.tokens?.expiresAt) return true;
  return Date.now() + bufferMs >= session.tokens.expiresAt;
}

interface RawMeResponse {
  user?: {
    id?: string;
    name?: string;
    email?: string;
    emailVerified?: boolean;
    image?: string | null;
    role?: string;
    platformRole?: string;
    isSystemAdmin?: boolean;
  };
  activeOrganizationId?: string | null;
  activePermissions?: Record<string, string[]> | null;
  requestedOrganization?: {
    slug: string;
    organizationId: string | null;
    name?: string;
    status: 'authorized' | 'not_found' | 'forbidden';
  } | null;
  authContext?: {
    organizationId?: string | null;
    requestedOrganizationSlug?: string | null;
    slugResolutionStatus?: 'resolved' | 'not_found' | null;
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

export function prioritizeActiveOrganization(
  organizations: AuthOrganization[],
  activeOrganization: AuthOrganization | null | undefined,
): AuthOrganization[] {
  if (!activeOrganization?.id) {
    return organizations;
  }
  const activeEntry =
    organizations.find((org) => org.id === activeOrganization.id) ?? activeOrganization;
  return [activeEntry, ...organizations.filter((org) => org.id !== activeOrganization.id)];
}

function hydrateIdentityFromMe(
  meRes: RawMeResponse | null | undefined,
  options?: {
    tenantSlug?: string | null;
    fallback?: {
      user?: AuthUser;
      organization?: AuthOrganization | null;
      organizations?: AuthOrganization[];
      permissions?: Record<string, string[]> | null;
    };
  },
): {
  user: AuthUser;
  organization: AuthOrganization | null;
  organizations: AuthOrganization[];
  permissions?: Record<string, string[]> | null;
  tenantAccessError: TenantAccessError | null;
  emailVerificationRequired: boolean;
} {
  const fallback = options?.fallback;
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

  const tenantSlug = options?.tenantSlug ?? getCurrentTenantSlug();
  const requestedOrg = meRes?.requestedOrganization ?? null;

  let activeOrg: AuthOrganization | null = null;
  let tenantAccessError: TenantAccessError | null = null;

  if (requestedOrg) {
    if (requestedOrg.status === 'authorized') {
      activeOrg =
        orgList.find(
          (o) =>
            (requestedOrg.organizationId && o.id === requestedOrg.organizationId) ||
            o.slug.toLowerCase() === requestedOrg.slug.toLowerCase(),
        ) ??
        (requestedOrg.organizationId
          ? {
              id: requestedOrg.organizationId,
              name: requestedOrg.name || requestedOrg.slug,
              slug: requestedOrg.slug,
              logoUrl: null,
            }
          : null);
    } else if (requestedOrg.status === 'not_found') {
      tenantAccessError = {
        slug: requestedOrg.slug,
        status: 'not_found',
        message: `Workspace "${requestedOrg.slug}" was not found.`,
      };
    } else {
      tenantAccessError = {
        slug: requestedOrg.slug,
        status: 'forbidden',
        message: `Your account does not have access to workspace "${requestedOrg.slug}".`,
      };
    }
  } else if (tenantSlug) {
    const matched = orgList.find((o) => o.slug.toLowerCase() === tenantSlug.toLowerCase()) ?? null;
    if (matched) {
      activeOrg = matched;
    } else if (meRes) {
      const slugNotFound = meRes.authContext?.slugResolutionStatus === 'not_found';
      tenantAccessError = {
        slug: tenantSlug,
        status: slugNotFound ? 'not_found' : 'forbidden',
        message: slugNotFound
          ? `Workspace "${tenantSlug}" was not found.`
          : `Your account does not have access to workspace "${tenantSlug}".`,
      };
    }
  } else {
    const activeId =
      meRes?.authContext?.organizationId ??
      meRes?.activeOrganizationId ??
      meRes?.session?.activeOrganizationId ??
      fallback?.organization?.id ??
      null;

    activeOrg = (activeId ? orgList.find((o) => o.id === activeId) : null) ?? orgList[0] ?? null;
  }

  const matchingRawOrg = activeOrg ? rawOrgs.find((o) => o.id === activeOrg.id) : undefined;

  const resolvedRole =
    matchingRawOrg?.role ||
    meRes?.user?.role ||
    meRes?.user?.platformRole ||
    fallback?.user?.role ||
    'Member';

  const emailVerificationRequired = meRes?.user?.emailVerified === false;

  const userProfile: AuthUser = meRes?.user?.id
    ? {
        id: meRes.user.id,
        name: meRes.user.name || meRes.user.email || 'Scace User',
        email: meRes.user.email || '',
        ...(typeof meRes.user.emailVerified === 'boolean'
          ? { emailVerified: meRes.user.emailVerified }
          : {}),
        avatarUrl: meRes.user.image ?? fallback?.user?.avatarUrl ?? null,
        role: resolvedRole,
        ...(meRes.user.platformRole ? { platformRole: meRes.user.platformRole } : {}),
        ...(typeof meRes.user.isSystemAdmin === 'boolean'
          ? { isSystemAdmin: meRes.user.isSystemAdmin }
          : {}),
      }
    : (fallback?.user ?? {
        id: 'user_unknown',
        name: 'Authenticated User',
        email: '',
      });

  const orderedOrgs = prioritizeActiveOrganization(orgList, activeOrg);
  const permissions =
    meRes && 'activePermissions' in meRes
      ? (meRes.activePermissions ?? null)
      : fallback?.permissions;

  return {
    user: userProfile,
    organization: activeOrg,
    organizations: orderedOrgs,
    ...(permissions !== undefined ? { permissions } : {}),
    tenantAccessError,
    emailVerificationRequired,
  };
}

export type CookieSessionProbeResult =
  | { status: 'ok'; session: AuthSession }
  | { status: 'unauthenticated'; session: null }
  | { status: 'error'; session: null; error: unknown };

export async function probeCookieSessionWithStatus(options?: {
  fetchFn?: typeof globalThis.fetch;
  apiBaseUrl?: string;
  authPortalUrl?: string;
  tenantSlug?: string | null;
}): Promise<CookieSessionProbeResult> {
  const runtimeCfg = getRuntimeConfig();
  const apiBaseUrl = options?.apiBaseUrl || runtimeCfg.apiBaseUrl;
  const authPortalUrl = options?.authPortalUrl || runtimeCfg.authPortalUrl;
  const tenantSlug =
    options?.tenantSlug !== undefined ? options.tenantSlug : getCurrentTenantSlug();
  const fetchImpl = options?.fetchFn ?? globalThis.fetch;

  // Check Better Auth's session endpoint first because it returns HTTP 200 (null)
  // when signed out, avoiding a noisy HTTP 401 console error from /api/v1/me.
  try {
    const sessionRes = await fetchImpl(`${apiBaseUrl}/api/auth/get-session`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(tenantSlug ? { 'X-Organization-Slug': tenantSlug } : {}),
      },
    });
    if (sessionRes.status === 401 || sessionRes.status === 403) {
      return { status: 'unauthenticated', session: null };
    }
    if (sessionRes.ok) {
      if (sessionRes.status === 204) {
        return { status: 'unauthenticated', session: null };
      }
      const sessionBody = (await sessionRes.json().catch(() => null)) as {
        session?: { id?: string } | null;
        user?: { id?: string } | null;
      } | null;
      if (!sessionBody?.user?.id && !sessionBody?.session?.id) {
        return { status: 'unauthenticated', session: null };
      }
    } else if (sessionRes.status !== 404 && sessionRes.status !== 405) {
      return {
        status: 'error',
        session: null,
        error: new Error(`Session check returned HTTP ${sessionRes.status}`),
      };
    }
  } catch (err) {
    console.warn('Cookie SSO session probe did not establish a session:', err);
    return { status: 'error', session: null, error: err };
  }

  const client = createScaceClient({
    baseUrl: apiBaseUrl,
    auth: {
      type: 'cookie',
      credentials: 'include',
    },
    ...(tenantSlug ? { organizationSlug: tenantSlug } : {}),
    fetch: options?.fetchFn,
  });

  try {
    const meRes = (await client.auth.me()) as RawMeResponse;
    if (!meRes?.user?.id) {
      return { status: 'unauthenticated', session: null };
    }

    const identity = hydrateIdentityFromMe(meRes, { tenantSlug });
    const session: AuthSession = {
      authMethod: 'cookie',
      user: identity.user,
      organization: identity.organization,
      organizations: identity.organizations,
      ...(identity.permissions !== undefined ? { permissions: identity.permissions } : {}),
      tenantAccessError: identity.tenantAccessError,
      emailVerificationRequired: identity.emailVerificationRequired,
      apiBaseUrl,
      authPortalUrl,
    };

    saveStoredSession(session);
    return { status: 'ok', session };
  } catch (err) {
    if (isScaceApiError(err) && (err.statusCode === 401 || err.statusCode === 403)) {
      return { status: 'unauthenticated', session: null };
    }
    console.warn('Cookie SSO session probe did not establish a session:', err);
    return { status: 'error', session: null, error: err };
  }
}

export async function probeCookieSession(options?: {
  fetchFn?: typeof globalThis.fetch;
  apiBaseUrl?: string;
  authPortalUrl?: string;
  tenantSlug?: string | null;
}): Promise<AuthSession | null> {
  const result = await probeCookieSessionWithStatus(options);
  return result.session;
}

export async function switchSessionOrganization(
  session: AuthSession,
  organizationId: string,
  fetchFn?: typeof globalThis.fetch,
): Promise<AuthSession> {
  const targetOrg = session.organizations.find((o) => o.id === organizationId) ?? null;
  const targetSession: AuthSession = {
    ...session,
    organization: targetOrg,
    tenantAccessError: null,
  };
  const client = createAuthenticatedScaceClient(targetSession, fetchFn);
  await client.auth.setActiveOrganization({ organizationId });

  const tenantSlug = getCurrentTenantSlug();
  const meRes = (await client.auth.me()) as RawMeResponse;
  const latestSession = session.authMethod === 'cookie' ? session : (getStoredSession() ?? session);
  const identity = hydrateIdentityFromMe(meRes, {
    tenantSlug,
    fallback: {
      user: latestSession.user,
      organization: targetOrg ?? latestSession.organization,
      organizations: latestSession.organizations,
    },
  });

  const updated: AuthSession = {
    ...latestSession,
    authMethod: session.authMethod,
    user: identity.user,
    organization: identity.organization,
    organizations: identity.organizations,
    ...(identity.permissions !== undefined
      ? { permissions: identity.permissions }
      : { permissions: undefined }),
    tenantAccessError: identity.tenantAccessError,
    emailVerificationRequired: identity.emailVerificationRequired,
    profileLoadError: null,
  };
  saveStoredSession(updated);
  return updated;
}

export async function switchCookieOrganization(
  session: AuthSession,
  organizationId: string,
  fetchFn?: typeof globalThis.fetch,
): Promise<AuthSession> {
  return switchSessionOrganization({ ...session, authMethod: 'cookie' }, organizationId, fetchFn);
}

export function sanitizeErpReturnPath(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') {
    return '/';
  }
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/';
  }
  const pathOnly = trimmed.split('?')[0]?.split('#')[0] ?? '/';
  if (pathOnly === '/sign-in' || pathOnly === '/callback') {
    return '/';
  }
  return trimmed;
}

export async function completeDirectAuthSession(options: {
  token: string;
  expiresAt?: string | number | null;
  fallbackUser?: {
    id: string;
    name: string;
    email: string;
    emailVerified?: boolean;
    image?: string | null;
  } | null;
  activeOrganizationId?: string | null;
  apiBaseUrl?: string;
  authPortalUrl?: string;
  fetchFn?: typeof globalThis.fetch;
}): Promise<AuthSession> {
  const runtimeCfg = getRuntimeConfig();
  const apiBaseUrl = options.apiBaseUrl || runtimeCfg.apiBaseUrl;
  const authPortalUrl = options.authPortalUrl || runtimeCfg.authPortalUrl;
  const tenantSlug = getCurrentTenantSlug();

  const parsedExpiresAt =
    typeof options.expiresAt === 'number' && Number.isFinite(options.expiresAt)
      ? options.expiresAt
      : typeof options.expiresAt === 'string' && !Number.isNaN(Date.parse(options.expiresAt))
        ? Date.parse(options.expiresAt)
        : Date.now() + 7 * 24 * 60 * 60 * 1000;

  const client = createScaceClient({
    baseUrl: apiBaseUrl,
    auth: {
      type: 'bearer',
      token: options.token,
    },
    ...(tenantSlug ? { organizationSlug: tenantSlug } : {}),
    fetch: options.fetchFn,
  });

  const fallbackUser: AuthUser | undefined = options.fallbackUser?.id
    ? {
        id: options.fallbackUser.id,
        name: options.fallbackUser.name || options.fallbackUser.email || 'Scace User',
        email: options.fallbackUser.email || '',
        ...(typeof options.fallbackUser.emailVerified === 'boolean'
          ? { emailVerified: options.fallbackUser.emailVerified }
          : {}),
        avatarUrl: options.fallbackUser.image ?? null,
      }
    : undefined;

  let meRes: RawMeResponse | null = null;
  let profileLoadError: ProfileLoadError | null = null;
  try {
    meRes = (await client.auth.me()) as RawMeResponse;
  } catch (err) {
    if (isScaceApiError(err) && (err.statusCode === 401 || err.statusCode === 403)) {
      throw new Error(
        err.message || 'Sign-in succeeded, but the API rejected the session profile lookup.',
      );
    }
    try {
      meRes = (await client.auth.me()) as RawMeResponse;
    } catch (retryErr) {
      profileLoadError = extractProfileLoadError(retryErr);
      console.warn(
        'Could not fetch /api/v1/me after direct ERP sign-in; keeping session token for retry:',
        retryErr,
      );
    }
  }

  const identity = hydrateIdentityFromMe(meRes, {
    tenantSlug,
    fallback: {
      user: fallbackUser,
      organization: null,
    },
  });

  if (
    !profileLoadError &&
    identity.organization?.id &&
    !identity.tenantAccessError &&
    !meRes?.activeOrganizationId &&
    !meRes?.session?.activeOrganizationId
  ) {
    await client.auth
      .setActiveOrganization({ organizationId: identity.organization.id })
      .catch(() => undefined);
  }

  const session: AuthSession = {
    authMethod: 'bearer',
    user: identity.user,
    tokens: {
      accessToken: options.token,
      expiresAt: parsedExpiresAt,
      tokenType: 'Bearer',
      scope: 'session',
    },
    organization: profileLoadError ? null : identity.organization,
    organizations: profileLoadError ? [] : identity.organizations,
    ...(identity.permissions !== undefined ? { permissions: identity.permissions } : {}),
    tenantAccessError: identity.tenantAccessError,
    emailVerificationRequired: identity.emailVerificationRequired,
    profileLoadError,
    apiBaseUrl,
    authPortalUrl,
  };

  saveStoredSession(session);
  return session;
}

export async function startPasswordOtpSignIn(options: {
  email: string;
  password: string;
  rememberMe?: boolean;
  apiBaseUrl?: string;
  fetchFn?: typeof globalThis.fetch;
}): Promise<PasswordOtpStartResult> {
  const runtimeCfg = getRuntimeConfig();
  const apiBaseUrl = options.apiBaseUrl || runtimeCfg.apiBaseUrl;
  const tenantSlug = getCurrentTenantSlug();
  const client = createScaceClient({
    baseUrl: apiBaseUrl,
    ...(tenantSlug ? { organizationSlug: tenantSlug } : {}),
    fetch: options.fetchFn,
  });

  return client.auth.startPasswordOtpSignIn(
    {
      email: options.email.trim(),
      password: options.password,
      rememberMe: options.rememberMe ?? true,
    },
    {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'ScaceSdk',
        ...(tenantSlug ? { 'X-Organization-Slug': tenantSlug } : {}),
      },
    },
  );
}

export async function resendPasswordOtp(options: {
  challengeId: string;
  email: string;
  apiBaseUrl?: string;
  fetchFn?: typeof globalThis.fetch;
}): Promise<PasswordOtpStartResult> {
  const runtimeCfg = getRuntimeConfig();
  const apiBaseUrl = options.apiBaseUrl || runtimeCfg.apiBaseUrl;
  const tenantSlug = getCurrentTenantSlug();
  const client = createScaceClient({
    baseUrl: apiBaseUrl,
    ...(tenantSlug ? { organizationSlug: tenantSlug } : {}),
    fetch: options.fetchFn,
  });

  return client.auth.resendPasswordOtp(
    {
      challengeId: options.challengeId,
      email: options.email.trim(),
    },
    {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'ScaceSdk',
        ...(tenantSlug ? { 'X-Organization-Slug': tenantSlug } : {}),
      },
    },
  );
}

export async function verifyPasswordOtpAndHydrate(options: {
  challengeId: string;
  email: string;
  otp: string;
  rememberMe?: boolean;
  apiBaseUrl?: string;
  authPortalUrl?: string;
  fetchFn?: typeof globalThis.fetch;
}): Promise<AuthSession> {
  const runtimeCfg = getRuntimeConfig();
  const apiBaseUrl = options.apiBaseUrl || runtimeCfg.apiBaseUrl;
  const authPortalUrl = options.authPortalUrl || runtimeCfg.authPortalUrl;
  const tenantSlug = getCurrentTenantSlug();
  const client = createScaceClient({
    baseUrl: apiBaseUrl,
    ...(tenantSlug ? { organizationSlug: tenantSlug } : {}),
    fetch: options.fetchFn,
  });

  const verified = await client.auth.verifyPasswordOtp(
    {
      challengeId: options.challengeId.trim(),
      email: options.email.trim(),
      otp: options.otp.replace(/\D/g, ''),
      rememberMe: options.rememberMe ?? true,
    },
    {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'ScaceSdk',
        ...(tenantSlug ? { 'X-Organization-Slug': tenantSlug } : {}),
      },
    },
  );

  return completeDirectAuthSession({
    token: verified.token,
    expiresAt: verified.expiresAt,
    fallbackUser: verified.user,
    activeOrganizationId: verified.activeOrganizationId,
    apiBaseUrl,
    authPortalUrl,
    fetchFn: options.fetchFn,
  });
}

export async function sendSignInEmailOtp(options: {
  email: string;
  apiBaseUrl?: string;
  fetchFn?: typeof globalThis.fetch;
}): Promise<{ success: boolean }> {
  const runtimeCfg = getRuntimeConfig();
  const apiBaseUrl = options.apiBaseUrl || runtimeCfg.apiBaseUrl;
  const tenantSlug = getCurrentTenantSlug();
  const client = createScaceClient({
    baseUrl: apiBaseUrl,
    ...(tenantSlug ? { organizationSlug: tenantSlug } : {}),
    fetch: options.fetchFn,
  });

  return client.auth.sendVerificationOtp(
    {
      email: options.email.trim(),
      type: 'sign-in',
    },
    {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'ScaceSdk',
        ...(tenantSlug ? { 'X-Organization-Slug': tenantSlug } : {}),
      },
    },
  );
}

export async function verifySignInEmailOtpAndHydrate(options: {
  email: string;
  otp: string;
  apiBaseUrl?: string;
  authPortalUrl?: string;
  fetchFn?: typeof globalThis.fetch;
}): Promise<AuthSession> {
  const runtimeCfg = getRuntimeConfig();
  const apiBaseUrl = options.apiBaseUrl || runtimeCfg.apiBaseUrl;
  const authPortalUrl = options.authPortalUrl || runtimeCfg.authPortalUrl;
  const tenantSlug = getCurrentTenantSlug();
  const client = createScaceClient({
    baseUrl: apiBaseUrl,
    ...(tenantSlug ? { organizationSlug: tenantSlug } : {}),
    fetch: options.fetchFn,
  });

  const result = await client.auth.signInWithEmailOtp(
    {
      email: options.email.trim(),
      otp: options.otp.replace(/\D/g, ''),
    },
    {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'ScaceSdk',
        ...(tenantSlug ? { 'X-Organization-Slug': tenantSlug } : {}),
      },
    },
  );

  if (result?.token) {
    const resultWithOrg = result as {
      activeOrganizationId?: string | null;
      session?: { activeOrganizationId?: string | null; expiresAt?: string | number | null } | null;
    };
    return completeDirectAuthSession({
      token: result.token,
      expiresAt: resultWithOrg.session?.expiresAt ?? null,
      fallbackUser: result.user,
      activeOrganizationId:
        resultWithOrg.activeOrganizationId ?? resultWithOrg.session?.activeOrganizationId ?? null,
      apiBaseUrl,
      authPortalUrl,
      fetchFn: options.fetchFn,
    });
  }

  const cookieProbe = await probeCookieSessionWithStatus({
    apiBaseUrl,
    authPortalUrl,
    tenantSlug,
    fetchFn: options.fetchFn,
  });
  if (cookieProbe.status === 'ok') {
    return cookieProbe.session;
  }
  if (cookieProbe.status === 'error') {
    throw new Error(extractProfileLoadError(cookieProbe.error).message);
  }

  throw new Error('Verification succeeded, but an active session could not be established.');
}

export async function requestPasswordResetEmail(options: {
  email: string;
  apiBaseUrl?: string;
  authPortalUrl?: string;
  fetchFn?: typeof globalThis.fetch;
}): Promise<{ status: boolean; message?: string }> {
  const runtimeCfg = getRuntimeConfig();
  const apiBaseUrl = options.apiBaseUrl || runtimeCfg.apiBaseUrl;
  const authPortalUrl = options.authPortalUrl || runtimeCfg.authPortalUrl;
  const client = createScaceClient({
    baseUrl: apiBaseUrl,
    fetch: options.fetchFn,
  });

  return client.auth.requestPasswordReset(
    {
      email: options.email.trim(),
      redirectTo: `${authPortalUrl}/reset-password`,
    },
    {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'ScaceSdk',
      },
    },
  );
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

  const tenantSlug = extractTenantSlugFromHostname(pending.redirectUri) ?? getCurrentTenantSlug();

  const client = createScaceClient({
    baseUrl: pending.apiBaseUrl,
    auth: {
      type: 'bearer',
      token: tokenResponse.access_token,
    },
    ...(tenantSlug ? { organizationSlug: tenantSlug } : {}),
    fetch: fetchFn,
  });

  let identity: {
    user: AuthUser;
    organization: AuthOrganization | null;
    organizations: AuthOrganization[];
    permissions?: Record<string, string[]> | null;
    tenantAccessError: TenantAccessError | null;
    emailVerificationRequired: boolean;
  } = {
    user: {
      id: 'user_unknown',
      name: 'Authenticated User',
      email: '',
    },
    organization: null,
    organizations: [],
    tenantAccessError: null,
    emailVerificationRequired: false,
  };

  let profileLoadError: ProfileLoadError | null = null;
  try {
    const meRes = (await client.auth.me()) as RawMeResponse;
    identity = hydrateIdentityFromMe(meRes, { tenantSlug });
  } catch (err) {
    if (isScaceApiError(err) && (err.statusCode === 401 || err.statusCode === 403)) {
      throw new Error(
        err.message || 'Sign-in succeeded, but the API rejected the session profile lookup.',
      );
    }
    try {
      const retryMeRes = (await client.auth.me()) as RawMeResponse;
      identity = hydrateIdentityFromMe(retryMeRes, { tenantSlug });
    } catch (retryErr) {
      profileLoadError = extractProfileLoadError(retryErr);
      console.warn(
        'Could not fetch /api/v1/me after token exchange; keeping token for retry:',
        retryErr,
      );
    }
  }

  const session: AuthSession = {
    authMethod: 'oauth2',
    user: identity.user,
    tokens: {
      accessToken: tokenResponse.access_token,
      refreshToken: tokenResponse.refresh_token,
      expiresAt: Date.now() + Math.max(60, tokenResponse.expires_in) * 1000,
      tokenType: tokenResponse.token_type || 'Bearer',
      scope: tokenResponse.scope || '',
    },
    organization: profileLoadError ? null : identity.organization,
    organizations: profileLoadError ? [] : identity.organizations,
    ...(identity.permissions !== undefined ? { permissions: identity.permissions } : {}),
    tenantAccessError: identity.tenantAccessError,
    emailVerificationRequired: identity.emailVerificationRequired,
    profileLoadError,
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
  const tenantSlug = getCurrentTenantSlug();
  const client = createAuthenticatedScaceClient(session, fetchFn);
  const meRes = (await client.auth.me()) as RawMeResponse;
  const latestSession = session.authMethod === 'cookie' ? session : (getStoredSession() ?? session);
  const identity = hydrateIdentityFromMe(meRes, {
    tenantSlug,
    fallback: {
      user: latestSession.user,
      organization: latestSession.organization,
      organizations: latestSession.organizations,
      permissions: latestSession.permissions,
    },
  });

  const updated: AuthSession = {
    ...latestSession,
    user: identity.user,
    organization: identity.organization,
    organizations: identity.organizations,
    ...(identity.permissions !== undefined ? { permissions: identity.permissions } : {}),
    tenantAccessError: identity.tenantAccessError,
    emailVerificationRequired: identity.emailVerificationRequired,
    profileLoadError: null,
  };
  saveStoredSession(updated);
  return updated;
}

export async function refreshSession(
  session: AuthSession,
  fetchFn?: typeof globalThis.fetch,
): Promise<AuthSession> {
  if (session.authMethod === 'cookie') {
    const cookieSession = await probeCookieSession({
      fetchFn,
      apiBaseUrl: session.apiBaseUrl,
      authPortalUrl: session.authPortalUrl,
    });
    if (!cookieSession) {
      throw new Error('Cookie session is no longer active.');
    }
    return cookieSession;
  }

  if (!session.tokens?.refreshToken) {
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
    authMethod: 'oauth2',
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
  const apiBaseUrl = current?.apiBaseUrl || getApiBaseUrl();

  if (
    current?.authMethod !== 'bearer' &&
    (current?.tokens?.refreshToken || current?.tokens?.accessToken)
  ) {
    const tokenToRevoke = current.tokens.refreshToken || current.tokens.accessToken;
    const clientId = getOAuthClientId();
    try {
      await revokeOAuthToken({
        apiBaseUrl,
        clientId,
        token: tokenToRevoke,
        tokenTypeHint: current.tokens.refreshToken ? 'refresh_token' : 'access_token',
        fetch: fetchFn,
      });
    } catch (err) {
      console.warn('Token revocation request failed during sign out:', err);
    }
  }

  try {
    if (current?.authMethod === 'bearer' && current.tokens?.accessToken) {
      const bearerClient = createScaceClient({
        baseUrl: apiBaseUrl,
        auth: {
          type: 'bearer',
          token: current.tokens.accessToken,
        },
        fetch: fetchFn,
      });
      await bearerClient.auth.signOut({
        credentials: 'include',
        headers: {
          'X-Requested-With': 'ScaceSdk',
        },
      });
    } else {
      const cookieClient = createScaceClient({
        baseUrl: apiBaseUrl,
        auth: {
          type: 'cookie',
          credentials: 'include',
        },
        fetch: fetchFn,
      });
      await cookieClient.auth.signOut();
    }
  } catch (err) {
    if (current?.authMethod === 'cookie' || current?.authMethod === 'bearer') {
      console.warn('Better Auth sign-out request failed:', err);
    }
  }

  clearStoredSession();
}

export function createAuthenticatedScaceClient(
  session: AuthSession,
  fetchFn?: typeof globalThis.fetch,
): ScaceSdk {
  const tenantSlug = getCurrentTenantSlug() ?? session.organization?.slug ?? undefined;

  const authConfig: ScaceAuthConfig =
    session.authMethod === 'cookie' || !session.tokens?.accessToken
      ? {
          type: 'cookie',
          credentials: 'include',
        }
      : session.tokens.refreshToken
        ? {
            type: 'oauth2Bearer',
            accessToken: session.tokens.accessToken,
            refreshToken: session.tokens.refreshToken,
            clientId: getOAuthClientId(),
            onTokenRefreshed: (tokens) => {
              const latest = getStoredSession() ?? session;
              const next: AuthSession = {
                ...latest,
                authMethod: 'oauth2',
                tokens: {
                  accessToken: tokens.accessToken,
                  refreshToken: tokens.refreshToken || latest.tokens?.refreshToken,
                  expiresAt: Date.now() + Math.max(60, tokens.expiresIn ?? 3600) * 1000,
                  tokenType: tokens.tokenType || latest.tokens?.tokenType || 'Bearer',
                  scope: tokens.scope || latest.tokens?.scope || '',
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
    ...(tenantSlug ? { organizationSlug: tenantSlug } : {}),
    fetch: fetchFn,
  });
}
