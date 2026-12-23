import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_STORAGE_KEYS,
  type AuthSession,
  buildSafeAuthPortalUrl,
  buildTenantAppOrigin,
  buildTenantAppUrl,
  clearStoredSession,
  completeDirectAuthSession,
  createAuthenticatedScaceClient,
  extractTenantSlugFromHostname,
  getApiBaseUrl,
  getAppUrl,
  getAuthPortalUrl,
  getCurrentTenantSlug,
  getCustomerAuthDomain,
  getOAuthClientId,
  getPublicApiBaseUrl,
  getRuntimeConfig,
  getStoredSession,
  getTenantAppDomain,
  handleOAuthCallback,
  initiateOAuthSignIn,
  isSessionAuthenticated,
  isSessionExpired,
  probeCookieSession,
  probeCookieSessionWithStatus,
  refreshSession,
  sanitizeErpReturnPath,
  saveStoredSession,
  shouldUseSameOriginProxy,
  signOut,
  subscribeAuthSessionChanges,
  switchCookieOrganization,
  switchSessionOrganization,
  syncSessionProfile,
  verifyPasswordOtpAndHydrate,
  verifySignInEmailOtpAndHydrate,
} from './auth';

describe('Scace ERP OAuth 2.0 PKCE Auth Service', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('resolves default API, Auth Portal, tenant domains, and OAuth client ID endpoints', () => {
    expect(getApiBaseUrl()).toBe('https://api.scace.io');
    expect(getPublicApiBaseUrl()).toBe('https://api.scace.io');
    expect(getAuthPortalUrl()).toBe('https://auth.scace.io');
    expect(getTenantAppDomain()).toBe('app.scace.io');
    expect(getCustomerAuthDomain()).toBe('customers.auth.scace.io');
    expect(getAppUrl()).toBe('https://app.scace.io');
    expect(getOAuthClientId()).toBe('scace_erp');
  });

  it('prefers injected window.__SCACE_RUNTIME_CONFIG__ endpoints and domains over defaults', () => {
    const win = window as unknown as { __SCACE_RUNTIME_CONFIG__?: Record<string, string> };
    win.__SCACE_RUNTIME_CONFIG__ = {
      apiUrl: 'http://api:3000',
      publicApiUrl: 'https://api.scace.test/',
      authPortalUrl: 'https://auth.scace.test/',
      tenantAppDomain: 'https://erp.acme.test/app',
      customerAuthDomain: 'id.acme.test',
      oauthClientId: 'scace_erp_custom',
    };
    try {
      expect(getRuntimeConfig().apiUrl).toBe('http://api:3000');
      expect(getApiBaseUrl()).toBe('https://api.scace.test');
      expect(getPublicApiBaseUrl()).toBe('https://api.scace.test');
      expect(getAuthPortalUrl()).toBe('https://auth.scace.test');
      expect(getTenantAppDomain()).toBe('erp.acme.test');
      expect(getCustomerAuthDomain()).toBe('id.acme.test');
      expect(getAppUrl()).toBe('https://erp.acme.test');
      expect(getOAuthClientId()).toBe('scace_erp_custom');
    } finally {
      delete win.__SCACE_RUNTIME_CONFIG__;
    }
  });

  it('routes default API URL through same-origin proxy on non-Scace preview hosts', () => {
    const prevLocation = window.location;
    const win = window as unknown as { __SCACE_RUNTIME_CONFIG__?: Record<string, string> };
    win.__SCACE_RUNTIME_CONFIG__ = {
      apiUrl: 'https://api.scace.io',
      publicApiUrl: 'https://api.scace.io',
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
      tenantAppDomain: 'app.scace.io',
    };
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...prevLocation,
        hostname: 'ais-dev-preview.europe-west3.run.app',
        host: 'ais-dev-preview.europe-west3.run.app',
        origin: 'https://ais-dev-preview.europe-west3.run.app',
        protocol: 'https:',
      },
    });
    try {
      expect(getApiBaseUrl()).toBe('https://ais-dev-preview.europe-west3.run.app');
      expect(getPublicApiBaseUrl()).toBe('https://ais-dev-preview.europe-west3.run.app');
      expect(getRuntimeConfig().apiUrl).toBe('https://api.scace.io');
    } finally {
      delete win.__SCACE_RUNTIME_CONFIG__;
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: prevLocation,
      });
    }
  });

  it('resolves runtime domains from server process.env after build without rebuild', () => {
    const prevEnv = {
      SCACE_API_URL: process.env.SCACE_API_URL,
      SCACE_PUBLIC_API_URL: process.env.SCACE_PUBLIC_API_URL,
      AUTH_PORTAL_URL: process.env.AUTH_PORTAL_URL,
      TENANT_APP_DOMAIN: process.env.TENANT_APP_DOMAIN,
      CUSTOMER_AUTH_DOMAIN: process.env.CUSTOMER_AUTH_DOMAIN,
      SCACE_APP_URL: process.env.SCACE_APP_URL,
      SCACE_OAUTH_CLIENT_ID: process.env.SCACE_OAUTH_CLIENT_ID,
    };
    process.env.SCACE_API_URL = 'http://api:3000';
    process.env.SCACE_PUBLIC_API_URL = 'https://api.acme.example/';
    process.env.AUTH_PORTAL_URL = 'https://auth.acme.example/';
    process.env.TENANT_APP_DOMAIN = 'apps.acme.example';
    process.env.CUSTOMER_AUTH_DOMAIN = 'customers.acme.example';
    process.env.SCACE_APP_URL = 'https://erp.acme.example/';
    process.env.SCACE_OAUTH_CLIENT_ID = 'acme_erp_client';

    try {
      const cfg = getRuntimeConfig();
      expect(cfg.apiUrl).toBe('http://api:3000');
      expect(cfg.publicApiUrl).toBe('https://api.acme.example');
      expect(cfg.apiBaseUrl).toBe('https://api.acme.example');
      expect(cfg.authPortalUrl).toBe('https://auth.acme.example');
      expect(cfg.tenantAppDomain).toBe('apps.acme.example');
      expect(cfg.customerAuthDomain).toBe('customers.acme.example');
      expect(cfg.appUrl).toBe('https://erp.acme.example');
      expect(cfg.oauthClientId).toBe('acme_erp_client');
    } finally {
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it('correctly saves, retrieves, and clears stored sessions and notifies subscribers', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAuthSessionChanges(listener);

    const dummySession: AuthSession = {
      user: {
        id: 'user_123',
        name: 'Jane Doe',
        email: 'jane@scace.test',
        role: 'Admin',
      },
      tokens: {
        accessToken: 'access_tok_xyz',
        refreshToken: 'refresh_tok_xyz',
        expiresAt: Date.now() + 3600000,
        tokenType: 'Bearer',
        scope: 'openid profile email offline_access',
      },
      organization: {
        id: 'org_abc',
        name: 'Acme Retail',
        slug: 'acme-retail',
      },
      organizations: [
        {
          id: 'org_abc',
          name: 'Acme Retail',
          slug: 'acme-retail',
        },
      ],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    saveStoredSession(dummySession);
    const retrieved = getStoredSession();
    expect(retrieved).not.toBeNull();
    expect(retrieved?.user.id).toBe('user_123');
    expect(retrieved?.tokens?.accessToken).toBe('access_tok_xyz');
    expect(localStorage.getItem(AUTH_STORAGE_KEYS.activeOrgId)).toBe('org_abc');
    expect(listener).toHaveBeenCalledWith(dummySession);

    clearStoredSession();
    expect(getStoredSession()).toBeNull();
    expect(localStorage.getItem(AUTH_STORAGE_KEYS.activeOrgId)).toBeNull();
    expect(listener).toHaveBeenCalledWith(null);
    unsubscribe();
  });

  it('evaluates session expiration with buffer window', () => {
    const validSession: AuthSession = {
      user: { id: 'u1', name: 'User', email: 'u@test.com' },
      tokens: {
        accessToken: 'tok',
        expiresAt: Date.now() + 120000, // 2 minutes in future
        tokenType: 'Bearer',
        scope: 'openid',
      },
      organizations: [],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    expect(isSessionExpired(validSession, 60000)).toBe(false);

    const expiringSoonSession: AuthSession = {
      ...validSession,
      tokens: {
        accessToken: 'tok',
        tokenType: 'Bearer',
        scope: 'openid',
        expiresAt: Date.now() + 30000, // 30 seconds in future (within 60s buffer)
      },
    };
    expect(isSessionExpired(expiringSoonSession, 60000)).toBe(true);
    expect(isSessionExpired({ ...validSession, authMethod: 'cookie', tokens: undefined })).toBe(
      false,
    );
  });

  it('generates valid PKCE challenge and authorization consent URL in initiateOAuthSignIn', async () => {
    const authUrl = await initiateOAuthSignIn({
      destinationPath: '/orders/ORD-101',
      organizationId: 'org_main',
    });

    expect(authUrl).toContain('https://auth.scace.io/oauth/consent');
    expect(authUrl).toContain('response_type=code');
    expect(authUrl).toContain('client_id=scace_erp');
    expect(authUrl).toContain('code_challenge=');
    expect(authUrl).toContain('code_challenge_method=S256');
    expect(authUrl).toContain('organization_id=org_main');

    const pendingRaw = sessionStorage.getItem(AUTH_STORAGE_KEYS.pkcePending);
    expect(pendingRaw).not.toBeNull();
    const pending = JSON.parse(pendingRaw || '{}');
    expect(pending.returnPath).toBe('/orders/ORD-101');
    expect(pending.codeVerifier).toBeDefined();
    expect(pending.state).toBeDefined();
  });

  it('handles OAuth callback, exchanges code, and hydrates live /api/v1/me user, role, and organizations', async () => {
    const mockState = 'test_state_live_me';
    sessionStorage.setItem(
      AUTH_STORAGE_KEYS.pkcePending,
      JSON.stringify({
        codeVerifier: 'test_verifier_abcdef',
        state: mockState,
        redirectUri: 'http://localhost:3000/callback',
        returnPath: '/items',
        apiBaseUrl: 'https://api.scace.io',
        authPortalUrl: 'https://auth.scace.io',
        createdAt: Date.now(),
      }),
    );

    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/v1/oauth/token')) {
        return new Response(
          JSON.stringify({
            token_type: 'Bearer',
            access_token: 'live_access_token_123',
            refresh_token: 'live_refresh_token_456',
            expires_in: 3600,
            scope: 'openid profile email offline_access',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'user_live_999',
              name: 'Sarah Connor',
              email: 'sarah@skynet-resistance.org',
              platformRole: 'user',
            },
            activeOrganizationId: 'org_resistance',
            authContext: {
              organizationId: 'org_resistance',
            },
            organizations: [
              {
                id: 'org_other',
                name: 'Other Org',
                slug: 'other-org',
                logo: null,
                role: 'member',
              },
              {
                id: 'org_resistance',
                name: 'Tech Resistance',
                slug: 'tech-resistance',
                logo: 'https://cdn.test/org.png',
                role: 'owner',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const params = new URLSearchParams({
      code: 'auth_code_xyz',
      state: mockState,
    });

    const result = await handleOAuthCallback(params, mockFetch);
    expect(result.returnPath).toBe('/items');
    expect(result.session.tokens?.accessToken).toBe('live_access_token_123');
    expect(result.session.tokens?.refreshToken).toBe('live_refresh_token_456');
    expect(result.session.user.id).toBe('user_live_999');
    expect(result.session.user.role).toBe('owner');
    expect(result.session.organization?.id).toBe('org_resistance');
    expect(result.session.organization?.name).toBe('Tech Resistance');
    expect(result.session.organization?.logoUrl).toBe('https://cdn.test/org.png');
    expect(result.session.organizations).toHaveLength(2);

    expect(sessionStorage.getItem(AUTH_STORAGE_KEYS.pkcePending)).toBeNull();
    expect(getStoredSession()?.organization?.id).toBe('org_resistance');
  });

  it('rejects callback with invalid or mismatched state parameter', async () => {
    sessionStorage.setItem(
      AUTH_STORAGE_KEYS.pkcePending,
      JSON.stringify({
        codeVerifier: 'verifier',
        state: 'legitimate_state',
        redirectUri: 'http://localhost:3000/callback',
        returnPath: '/',
        apiBaseUrl: 'https://api.scace.io',
        authPortalUrl: 'https://auth.scace.io',
      }),
    );

    const params = new URLSearchParams({
      code: 'auth_code',
      state: 'attacker_forged_state',
    });

    await expect(handleOAuthCallback(params)).rejects.toThrow(
      /Invalid or expired OAuth state parameter/i,
    );
  });

  it('refreshes expired session and rotates tokens', async () => {
    const sessionToRefresh: AuthSession = {
      user: { id: 'u1', name: 'User', email: 'u@test.com' },
      tokens: {
        accessToken: 'old_access_token',
        refreshToken: 'valid_refresh_token',
        expiresAt: Date.now() - 5000,
        tokenType: 'Bearer',
        scope: 'openid',
      },
      organizations: [],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          token_type: 'Bearer',
          access_token: 'rotated_access_token',
          refresh_token: 'rotated_refresh_token',
          expires_in: 7200,
          scope: 'openid',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const refreshed = await refreshSession(sessionToRefresh, mockFetch);
    expect(refreshed.tokens?.accessToken).toBe('rotated_access_token');
    expect(refreshed.tokens?.refreshToken).toBe('rotated_refresh_token');
    expect(getStoredSession()?.tokens?.accessToken).toBe('rotated_access_token');
  });

  it('syncs updated profile and organization metadata via syncSessionProfile', async () => {
    const initialSession: AuthSession = {
      user: { id: 'u1', name: 'Old Name', email: 'u@test.com', role: 'member' },
      tokens: {
        accessToken: 'valid_tok',
        expiresAt: Date.now() + 3600000,
        tokenType: 'Bearer',
        scope: 'openid',
      },
      organization: { id: 'org_1', name: 'Old Org Name', slug: 'old-org' },
      organizations: [{ id: 'org_1', name: 'Old Org Name', slug: 'old-org' }],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { id: 'u1', name: 'Updated Name', email: 'u@test.com' },
          activeOrganizationId: 'org_1',
          organizations: [
            { id: 'org_1', name: 'Updated Flagship Org', slug: 'flagship', role: 'admin' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const synced = await syncSessionProfile(initialSession, mockFetch);
    expect(synced.user.name).toBe('Updated Name');
    expect(synced.user.role).toBe('admin');
    expect(synced.organization?.name).toBe('Updated Flagship Org');
    expect(getStoredSession()?.organization?.name).toBe('Updated Flagship Org');
  });

  it('revokes tokens and clears localStorage during signOut', async () => {
    const session: AuthSession = {
      user: { id: 'u1', name: 'User', email: 'u@test.com' },
      tokens: {
        accessToken: 'access_to_revoke',
        refreshToken: 'refresh_to_revoke',
        expiresAt: Date.now() + 3600000,
        tokenType: 'Bearer',
        scope: 'openid',
      },
      organizations: [],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    saveStoredSession(session);
    expect(getStoredSession()).not.toBeNull();

    const mockFetch = vi.fn().mockResolvedValue(new Response('', { status: 200 }));
    await signOut(session, mockFetch);

    expect(getStoredSession()).toBeNull();
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/oauth/revoke'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('auto-refreshes expired OAuth tokens via SDK oauth2Bearer and persists rotated session', async () => {
    const session: AuthSession = {
      user: { id: 'u1', name: 'User', email: 'u@test.com' },
      tokens: {
        accessToken: 'stale_access_token',
        refreshToken: 'valid_refresh_token',
        expiresAt: Date.now() + 3600000,
        tokenType: 'Bearer',
        scope: 'openid offline_access',
      },
      organization: {
        id: 'org_123',
        name: 'Test Org',
        slug: 'test-org',
      },
      organizations: [{ id: 'org_123', name: 'Test Org', slug: 'test-org' }],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };
    saveStoredSession(session);

    let meAttempts = 0;
    const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes('/api/v1/me')) {
        meAttempts += 1;
        if (meAttempts === 1) {
          return new Response(JSON.stringify({ message: 'Expired token' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const headers = new Headers(init?.headers);
        expect(headers.get('Authorization')).toBe('Bearer fresh_access_token');
        expect(headers.get('X-Organization-Id')).toBe('org_123');
        return new Response(
          JSON.stringify({
            user: { id: 'u1', name: 'User', email: 'u@test.com' },
            activeOrganizationId: 'org_123',
            organizations: [{ id: 'org_123', name: 'Test Org', slug: 'test-org', role: 'admin' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/api/v1/oauth/token')) {
        return new Response(
          JSON.stringify({
            token_type: 'Bearer',
            access_token: 'fresh_access_token',
            refresh_token: 'fresh_refresh_token',
            expires_in: 3600,
            scope: 'openid offline_access',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({}), { status: 200 });
    });

    const client = createAuthenticatedScaceClient(session, mockFetch);
    const me = await client.auth.me();
    expect(me.user.id).toBe('u1');
    expect(getStoredSession()?.tokens?.accessToken).toBe('fresh_access_token');
    expect(getStoredSession()?.tokens?.refreshToken).toBe('fresh_refresh_token');
  });

  it('extracts valid tenant slugs from [slug].app.scace.io and rejects apex, nested, and reserved hosts', () => {
    expect(extractTenantSlugFromHostname('acme-retail.app.scace.io', 'app.scace.io')).toBe(
      'acme-retail',
    );
    expect(extractTenantSlugFromHostname('https://Acme.app.scace.io/items', 'app.scace.io')).toBe(
      'acme',
    );
    expect(extractTenantSlugFromHostname('app.scace.io', 'app.scace.io')).toBeNull();
    expect(extractTenantSlugFromHostname('auth.app.scace.io', 'app.scace.io')).toBeNull();
    expect(extractTenantSlugFromHostname('www.app.scace.io', 'app.scace.io')).toBeNull();
    expect(extractTenantSlugFromHostname('a.b.app.scace.io', 'app.scace.io')).toBeNull();
    expect(extractTenantSlugFromHostname('evil.example.com', 'app.scace.io')).toBeNull();

    expect(buildTenantAppOrigin('acme-retail', 'app.scace.io')).toBe(
      'https://acme-retail.app.scace.io',
    );
    expect(buildTenantAppUrl('acme-retail', '/items?tab=variants', 'app.scace.io')).toBe(
      'https://acme-retail.app.scace.io/items?tab=variants',
    );
    expect(buildTenantAppUrl('acme-retail', '//evil.com', 'app.scace.io')).toBe(
      'https://acme-retail.app.scace.io/',
    );
    expect(() => buildTenantAppOrigin('auth', 'app.scace.io')).toThrow(/Invalid or reserved/i);

    const safeRedirect = buildSafeAuthPortalUrl(
      '/sign-in',
      'https://acme-retail.app.scace.io/orders',
    );
    expect(safeRedirect).toBe(
      'https://auth.scace.io/sign-in?redirectTo=https%3A%2F%2Facme-retail.app.scace.io%2Forders',
    );

    const blockedRedirect = buildSafeAuthPortalUrl('/sign-in', 'https://evil.example.com/steal');
    expect(blockedRedirect).toBe('https://auth.scace.io/sign-in');
  });

  it('probes Better Auth cookie session across [slug].app.scace.io and resolves requested tenant organization', async () => {
    const prevLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...prevLocation,
        hostname: 'beta-hub.app.scace.io',
        host: 'beta-hub.app.scace.io',
        origin: 'https://beta-hub.app.scace.io',
      },
    });

    try {
      expect(getCurrentTenantSlug()).toBe('beta-hub');

      const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        expect(init?.credentials).toBe('include');
        const headers = new Headers(init?.headers);
        expect(headers.get('X-Organization-Slug')).toBe('beta-hub');
        expect(headers.get('Authorization')).toBeNull();
        if (url === 'https://api.scace.io/api/auth/get-session') {
          return new Response(
            JSON.stringify({
              session: { id: 'sess_1' },
              user: { id: 'u_cookie_1' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        expect(url).toBe('https://api.scace.io/api/v1/me');
        return new Response(
          JSON.stringify({
            user: {
              id: 'u_cookie_1',
              name: 'Morgan Lee',
              email: 'morgan@scace.io',
              emailVerified: true,
            },
            activeOrganizationId: 'org_alpha',
            requestedOrganization: {
              slug: 'beta-hub',
              organizationId: 'org_beta',
              name: 'Beta Hub Operations',
              status: 'authorized',
            },
            organizations: [
              { id: 'org_alpha', name: 'Alpha HQ', slug: 'alpha-hq', role: 'member' },
              { id: 'org_beta', name: 'Beta Hub Operations', slug: 'beta-hub', role: 'admin' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });

      const session = await probeCookieSession({ fetchFn: mockFetch });
      expect(session).not.toBeNull();
      expect(session?.authMethod).toBe('cookie');
      expect(session?.organization?.id).toBe('org_beta');
      expect(session?.organization?.slug).toBe('beta-hub');
      expect(session?.user.role).toBe('admin');
      expect(isSessionAuthenticated(session)).toBe(true);
      expect(getStoredSession()).toBeNull();
      expect(localStorage.getItem(AUTH_STORAGE_KEYS.activeOrgId)).toBe('org_beta');
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: prevLocation,
      });
    }
  });

  it('gates unauthorized or nonexistent [slug].app.scace.io tenants without falling back to another org', async () => {
    const mockFetch = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            user: {
              id: 'u_cookie_2',
              name: 'Samira',
              email: 'samira@scace.io',
              emailVerified: true,
            },
            activeOrganizationId: 'org_alpha',
            requestedOrganization: {
              slug: 'secret-corp',
              organizationId: null,
              status: 'forbidden',
            },
            organizations: [{ id: 'org_alpha', name: 'Alpha HQ', slug: 'alpha-hq', role: 'owner' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    );

    const session = await probeCookieSession({
      fetchFn: mockFetch,
      tenantSlug: 'secret-corp',
    });
    expect(session).not.toBeNull();
    expect(session?.organization).toBeNull();
    expect(session?.tenantAccessError).toEqual({
      slug: 'secret-corp',
      status: 'forbidden',
      message: 'Your account does not have access to workspace "secret-corp".',
    });
    expect(isSessionAuthenticated(session)).toBe(false);
  });

  it('configures cookie SDK client with credentials include, tenant headers, CSRF header on mutations, and cookie sign-out', async () => {
    const cookieSession: AuthSession = {
      authMethod: 'cookie',
      user: { id: 'u_cookie', name: 'Cookie User', email: 'cookie@scace.io' },
      organization: { id: 'org_beta', name: 'Beta Hub', slug: 'beta-hub' },
      organizations: [{ id: 'org_beta', name: 'Beta Hub', slug: 'beta-hub' }],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    const requests: Array<{
      url: string;
      method: string;
      credentials?: RequestCredentials;
      headers: Headers;
    }> = [];
    const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      requests.push({
        url,
        method: (init?.method || 'GET').toUpperCase(),
        credentials: init?.credentials,
        headers: new Headers(init?.headers),
      });
      return new Response(JSON.stringify({ status: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const sdk = createAuthenticatedScaceClient(cookieSession, mockFetch);
    await sdk.auth.setActiveOrganization({ organizationId: 'org_beta' });
    await signOut(cookieSession, mockFetch);

    expect(requests.length).toBeGreaterThanOrEqual(2);
    const setActiveReq = requests[0];
    expect(setActiveReq).toBeDefined();
    expect(setActiveReq?.credentials).toBe('include');
    expect(setActiveReq?.headers.get('X-Organization-Id')).toBe('org_beta');
    expect(setActiveReq?.headers.get('X-Organization-Slug')).toBe('beta-hub');
    expect(setActiveReq?.headers.get('X-Requested-With')).toBe('ScaceSdk');
    expect(setActiveReq?.headers.get('Authorization')).toBeNull();

    const signOutReq = requests.find((req) => req.url.includes('/api/auth/sign-out'));
    expect(signOutReq).toBeDefined();
    expect(signOutReq?.method).toBe('POST');
    expect(signOutReq?.credentials).toBe('include');
  });

  it('sends target organization headers without stale prior org headers when switching cookie organizations', async () => {
    const cookieSession: AuthSession = {
      authMethod: 'cookie',
      user: { id: 'u_cookie', name: 'Cookie User', email: 'cookie@scace.io' },
      organization: { id: 'org_1', name: 'Org One', slug: 'org-1' },
      organizations: [
        { id: 'org_1', name: 'Org One', slug: 'org-1' },
        { id: 'org_2', name: 'Org Two', slug: 'org-2' },
      ],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    const captured: Array<{ url: string; headers: Headers }> = [];
    const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      captured.push({ url, headers: new Headers(init?.headers) });
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'u_cookie',
              name: 'Cookie User',
              email: 'cookie@scace.io',
              emailVerified: true,
            },
            activeOrganizationId: 'org_2',
            organizations: [
              { id: 'org_1', name: 'Org One', slug: 'org-1', role: 'owner' },
              { id: 'org_2', name: 'Org Two', slug: 'org-2', role: 'admin' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ status: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const updated = await switchCookieOrganization(cookieSession, 'org_2', mockFetch);
    expect(updated.authMethod).toBe('cookie');
    expect(updated.organization?.id).toBe('org_2');
    expect(updated.organizations[0]?.id).toBe('org_2');
    expect(updated.organizations[1]?.id).toBe('org_1');
    expect(captured.length).toBeGreaterThanOrEqual(2);

    const setActiveReq = captured[0];
    expect(setActiveReq?.headers.get('X-Organization-Id')).toBe('org_2');
    expect(setActiveReq?.headers.get('X-Organization-Slug')).toBe('org-2');
    expect(setActiveReq?.headers.get('X-Organization-Id')).not.toBe('org_1');

    const meReq = captured.find((req) => req.url.includes('/api/v1/me'));
    expect(meReq?.headers.get('X-Organization-Id')).toBe('org_2');
    expect(meReq?.headers.get('X-Organization-Slug')).toBe('org-2');
  });

  it('switches organizations in-place for OAuth2 sessions while preserving tokens', async () => {
    const oauthSession: AuthSession = {
      authMethod: 'oauth2',
      user: { id: 'u_oauth', name: 'OAuth User', email: 'oauth@scace.io' },
      tokens: {
        accessToken: 'acc_token_1',
        refreshToken: 'ref_token_1',
        expiresAt: Date.now() + 3600_000,
        tokenType: 'Bearer',
        scope: 'openid profile email offline_access',
      },
      organization: { id: 'org_1', name: 'Org One', slug: 'org-1' },
      organizations: [
        { id: 'org_1', name: 'Org One', slug: 'org-1' },
        { id: 'org_2', name: 'Org Two', slug: 'org-2' },
      ],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };
    saveStoredSession(oauthSession);

    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'u_oauth',
              name: 'OAuth User',
              email: 'oauth@scace.io',
              emailVerified: true,
            },
            activeOrganizationId: 'org_2',
            organizations: [
              { id: 'org_1', name: 'Org One', slug: 'org-1', role: 'member' },
              { id: 'org_2', name: 'Org Two', slug: 'org-2', role: 'owner' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ status: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const updated = await switchSessionOrganization(oauthSession, 'org_2', mockFetch);
    expect(updated.authMethod).toBe('oauth2');
    expect(updated.organization?.id).toBe('org_2');
    expect(updated.organizations[0]?.id).toBe('org_2');
    expect(updated.organizations[1]?.id).toBe('org_1');
    expect(updated.tokens?.accessToken).toBe('acc_token_1');
    expect(updated.tokens?.refreshToken).toBe('ref_token_1');
    expect(getStoredSession()?.organization?.id).toBe('org_2');
  });

  it('enables same-origin proxy on loopback when local dev proxy flag is active', () => {
    const prevLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...prevLocation,
        hostname: 'localhost',
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        protocol: 'http:',
      },
    });
    try {
      expect(shouldUseSameOriginProxy('https://api.scace.io', 'app.scace.io')).toBe(false);
      expect(
        shouldUseSameOriginProxy('https://api.scace.io', 'app.scace.io', {
          enableLocalDevProxy: true,
        }),
      ).toBe(true);
      expect(
        shouldUseSameOriginProxy('http://localhost:3000', 'app.scace.io', {
          enableLocalDevProxy: true,
        }),
      ).toBe(false);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: prevLocation,
      });
    }
  });

  it('reports ok, unauthenticated, and error states from probeCookieSessionWithStatus and clears stale OAuth session on ok', async () => {
    saveStoredSession({
      authMethod: 'oauth2',
      user: { id: 'u_old', name: 'Old User', email: 'old@scace.io' },
      tokens: {
        accessToken: 'stale_access',
        refreshToken: 'stale_refresh',
        expiresAt: Date.now() - 60_000,
        tokenType: 'Bearer',
        scope: 'openid',
      },
      organization: { id: 'org_old', name: 'Old Org', slug: 'old-org' },
      organizations: [{ id: 'org_old', name: 'Old Org', slug: 'old-org' }],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    });

    const okFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/api/auth/get-session')) {
        return new Response(
          JSON.stringify({ session: { id: 'sess_ok' }, user: { id: 'u_cookie' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          user: { id: 'u_cookie', name: 'Cookie User', email: 'cookie@scace.io' },
          activeOrganizationId: 'org_2',
          organizations: [
            { id: 'org_1', name: 'Org One', slug: 'org-1', role: 'member' },
            { id: 'org_2', name: 'Org Two', slug: 'org-2', role: 'owner' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const okResult = await probeCookieSessionWithStatus({
      fetchFn: okFetch,
      apiBaseUrl: 'http://localhost:3000',
    });
    expect(okResult.status).toBe('ok');
    expect(okResult.session?.authMethod).toBe('cookie');
    expect(okResult.session?.user.id).toBe('u_cookie');
    expect(okResult.session?.organizations[0]?.id).toBe('org_2');
    expect(getStoredSession()).toBeNull();
    expect(localStorage.getItem(AUTH_STORAGE_KEYS.session)).toBeNull();

    const unauthFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ session: null, user: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const unauthResult = await probeCookieSessionWithStatus({ fetchFn: unauthFetch });
    expect(unauthResult.status).toBe('unauthenticated');
    expect(unauthResult.session).toBeNull();
    expect(unauthFetch).toHaveBeenCalledTimes(1);
    expect(String(unauthFetch.mock.calls[0]?.[0])).toContain('/api/auth/get-session');

    const errorFetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const errorResult = await probeCookieSessionWithStatus({ fetchFn: errorFetch });
    expect(errorResult.status).toBe('error');
    expect(errorResult.session).toBeNull();
  });

  it('sanitizes return paths and blocks external or auth-loop redirects', () => {
    expect(sanitizeErpReturnPath('/orders/ORD-100?tab=lines')).toBe('/orders/ORD-100?tab=lines');
    expect(sanitizeErpReturnPath('//evil.example/steal')).toBe('/');
    expect(sanitizeErpReturnPath('https://evil.example/phish')).toBe('/');
    expect(sanitizeErpReturnPath('/sign-in?redirectTo=/orders')).toBe('/');
    expect(sanitizeErpReturnPath('/callback?code=abc')).toBe('/');
    expect(sanitizeErpReturnPath('')).toBe('/');
  });

  it('verifies Password + OTP login, persists bearer session, switches orgs, and calls Better Auth sign-out without OAuth revocation', async () => {
    const requests: Array<{
      url: string;
      method: string;
      headers: Headers;
      credentials?: RequestCredentials;
    }> = [];

    const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      requests.push({
        url,
        method: (init?.method || 'GET').toUpperCase(),
        headers: new Headers(init?.headers),
        credentials: init?.credentials,
      });

      if (url.includes('/api/v1/auth/erp/sign-in/password-otp/verify')) {
        return new Response(
          JSON.stringify({
            token: 'ba_session_tok_987',
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            user: {
              id: 'u_erp_1',
              name: 'Nadia Patel',
              email: 'nadia@acme.io',
              emailVerified: true,
              image: null,
            },
            activeOrganizationId: 'org_1',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/api/v1/me')) {
        const reqHeaders = new Headers(init?.headers);
        const requestedOrgId = reqHeaders.get('X-Organization-Id');
        return new Response(
          JSON.stringify({
            user: {
              id: 'u_erp_1',
              name: 'Nadia Patel',
              email: 'nadia@acme.io',
              emailVerified: true,
            },
            activeOrganizationId: requestedOrgId || 'org_1',
            organizations: [
              { id: 'org_1', name: 'Acme HQ', slug: 'acme-hq', role: 'owner' },
              { id: 'org_2', name: 'Acme Annex', slug: 'acme-annex', role: 'admin' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const session = await verifyPasswordOtpAndHydrate({
      challengeId: 'chl_123',
      email: 'nadia@acme.io',
      otp: '482910',
      rememberMe: true,
      apiBaseUrl: 'https://api.scace.io',
      fetchFn: mockFetch,
    });

    expect(session.authMethod).toBe('bearer');
    expect(session.tokens?.accessToken).toBe('ba_session_tok_987');
    expect(session.organization?.id).toBe('org_1');
    expect(session.user.role).toBe('owner');
    expect(isSessionAuthenticated(session)).toBe(true);
    expect(isSessionExpired(session)).toBe(false);
    expect(getStoredSession()?.tokens?.accessToken).toBe('ba_session_tok_987');

    const switched = await switchSessionOrganization(session, 'org_2', mockFetch);
    expect(switched.authMethod).toBe('bearer');
    expect(switched.organization?.id).toBe('org_2');
    expect(switched.user.role).toBe('admin');

    await signOut(switched, mockFetch);
    expect(getStoredSession()).toBeNull();
    expect(requests.some((r) => r.url.includes('/api/v1/oauth/revoke'))).toBe(false);
    const signOutReq = requests.find((r) => r.url.includes('/api/auth/sign-out'));
    expect(signOutReq).toBeDefined();
    expect(signOutReq?.headers.get('Authorization')).toBe('Bearer ba_session_tok_987');
    expect(signOutReq?.credentials).toBe('include');
  });

  it('hydrates bearer session on passwordless Email OTP verification', async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/auth/sign-in/email-otp')) {
        return new Response(
          JSON.stringify({
            token: 'otp_session_tok_456',
            user: {
              id: 'u_otp_1',
              name: 'Tariq Mensah',
              email: 'tariq@acme.io',
              emailVerified: true,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'u_otp_1',
              name: 'Tariq Mensah',
              email: 'tariq@acme.io',
              emailVerified: true,
            },
            activeOrganizationId: 'org_main',
            organizations: [{ id: 'org_main', name: 'Main Branch', slug: 'main', role: 'manager' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ status: true }), { status: 200 });
    });

    const session = await verifySignInEmailOtpAndHydrate({
      email: 'tariq@acme.io',
      otp: '904321',
      apiBaseUrl: 'https://api.scace.io',
      fetchFn: mockFetch,
    });

    expect(session.authMethod).toBe('bearer');
    expect(session.tokens?.accessToken).toBe('otp_session_tok_456');
    expect(session.organization?.slug).toBe('main');
    expect(session.user.role).toBe('manager');
  });

  it('preserves bearer token and sets profileLoadError on /api/v1/me 500 instead of blank org placeholder', async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({ message: 'Internal server error while loading profile.' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const session = await completeDirectAuthSession({
      token: 'tok_me_500',
      fallbackUser: {
        id: 'u_500',
        name: 'Jordan Lee',
        email: 'jordan@acme.io',
        emailVerified: true,
      },
      activeOrganizationId: 'org_real_id',
      apiBaseUrl: 'https://api.scace.io',
      fetchFn: mockFetch,
    });

    expect(session.tokens?.accessToken).toBe('tok_me_500');
    expect(session.organization).toBeNull();
    expect(session.organizations).toEqual([]);
    expect(session.profileLoadError?.statusCode).toBe(500);
    expect(session.profileLoadError?.message).toMatch(/Internal server error/i);
    expect(isSessionAuthenticated(session)).toBe(false);
    expect(getStoredSession()?.tokens?.accessToken).toBe('tok_me_500');
  });
});
