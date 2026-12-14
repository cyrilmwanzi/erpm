import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_STORAGE_KEYS,
  type AuthSession,
  clearStoredSession,
  createAuthenticatedScaceClient,
  getApiBaseUrl,
  getAuthPortalUrl,
  getOAuthClientId,
  getStoredSession,
  handleOAuthCallback,
  initiateOAuthSignIn,
  isSessionExpired,
  refreshSession,
  saveStoredSession,
  signOut,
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

  it('resolves default API, Auth Portal, and OAuth client ID endpoints', () => {
    expect(getApiBaseUrl()).toBe('https://api.scace.io');
    expect(getAuthPortalUrl()).toBe('https://auth.scace.io');
    expect(getOAuthClientId()).toBe('scace_erp');
  });

  it('prefers injected window.__SCACE_RUNTIME_CONFIG__ endpoints over defaults', () => {
    const win = window as unknown as { __SCACE_RUNTIME_CONFIG__?: Record<string, string> };
    win.__SCACE_RUNTIME_CONFIG__ = {
      apiBaseUrl: 'https://api.scace.test/',
      authPortalUrl: 'https://auth.scace.test/',
      oauthClientId: 'scace_erp_custom',
    };
    try {
      expect(getApiBaseUrl()).toBe('https://api.scace.test');
      expect(getAuthPortalUrl()).toBe('https://auth.scace.test');
      expect(getOAuthClientId()).toBe('scace_erp_custom');
    } finally {
      delete win.__SCACE_RUNTIME_CONFIG__;
    }
  });

  it('correctly saves, retrieves, and clears stored sessions', () => {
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

    clearStoredSession();
    expect(getStoredSession()).toBeNull();
    expect(localStorage.getItem(AUTH_STORAGE_KEYS.activeOrgId)).toBeNull();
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

  it('handles OAuth callback, exchanges code, and hydrates user and organizations', async () => {
    const mockState = 'test_state_123456';
    sessionStorage.setItem(
      AUTH_STORAGE_KEYS.pkcePending,
      JSON.stringify({
        codeVerifier: 'test_verifier_abcdef',
        state: mockState,
        redirectUri: 'http://localhost:3000/callback',
        returnPath: '/inventory',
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
            access_token: 'new_access_token_123',
            refresh_token: 'new_refresh_token_456',
            expires_in: 3600,
            scope: 'openid profile email offline_access',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/v1/auth/me') || url.includes('/me')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'user_live_999',
              name: 'Sarah Connor',
              email: 'sarah@skynet-resistance.org',
              image: 'https://avatar.test/sarah.png',
              role: 'Director',
            },
            session: {
              activeOrganizationId: 'org_resistance',
            },
            organizations: [
              {
                id: 'org_resistance',
                name: 'Tech Resistance',
                slug: 'tech-resistance',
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
    expect(result.returnPath).toBe('/inventory');
    expect(result.session.tokens.accessToken).toBe('new_access_token_123');
    expect(result.session.tokens.refreshToken).toBe('new_refresh_token_456');
    expect(result.session.user.id).toBe('user_live_999');
    expect(result.session.user.name).toBe('Sarah Connor');
    expect(result.session.organization?.name).toBe('Tech Resistance');

    // Verifies pending state was cleaned up
    expect(sessionStorage.getItem(AUTH_STORAGE_KEYS.pkcePending)).toBeNull();
    // Verifies session was saved to localStorage
    expect(getStoredSession()?.user.id).toBe('user_live_999');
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

  it('creates an authenticated ScaceSdk client instance bound to session and organization', () => {
    const session: AuthSession = {
      user: { id: 'u1', name: 'User', email: 'u@test.com' },
      tokens: {
        accessToken: 'bearer_token_xyz',
        expiresAt: Date.now() + 3600000,
        tokenType: 'Bearer',
        scope: 'openid',
      },
      organization: {
        id: 'org_123',
        name: 'Test Org',
        slug: 'test-org',
      },
      organizations: [],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    const client = createAuthenticatedScaceClient(session);
    expect(client).toBeDefined();
    expect(typeof client.auth.me).toBe('function');
  });
});
