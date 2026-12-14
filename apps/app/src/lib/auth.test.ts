import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_STORAGE_KEYS,
  type AuthSession,
  clearStoredSession,
  createAuthenticatedScaceClient,
  getApiBaseUrl,
  getAppUrl,
  getAuthPortalUrl,
  getCustomerAuthDomain,
  getOAuthClientId,
  getPublicApiBaseUrl,
  getRuntimeConfig,
  getStoredSession,
  getTenantAppDomain,
  handleOAuthCallback,
  initiateOAuthSignIn,
  isSessionExpired,
  refreshSession,
  saveStoredSession,
  signOut,
  subscribeAuthSessionChanges,
  syncSessionProfile,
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
    expect(retrieved?.tokens.accessToken).toBe('access_tok_xyz');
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
        ...validSession.tokens,
        expiresAt: Date.now() + 30000, // 30 seconds in future (within 60s buffer)
      },
    };
    expect(isSessionExpired(expiringSoonSession, 60000)).toBe(true);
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
    expect(result.session.tokens.accessToken).toBe('live_access_token_123');
    expect(result.session.tokens.refreshToken).toBe('live_refresh_token_456');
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
    expect(refreshed.tokens.accessToken).toBe('rotated_access_token');
    expect(refreshed.tokens.refreshToken).toBe('rotated_refresh_token');
    expect(getStoredSession()?.tokens.accessToken).toBe('rotated_access_token');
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
    expect(getStoredSession()?.tokens.accessToken).toBe('fresh_access_token');
    expect(getStoredSession()?.tokens.refreshToken).toBe('fresh_refresh_token');
  });
});
