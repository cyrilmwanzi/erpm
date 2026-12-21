import { ScaceApiError } from '@scace/sdk';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authLib from '@/lib/auth';
import { AuthProvider, useAuth } from '@/lib/auth-context';

function Probe() {
  const { isLoading, isAuthenticated, user, organization, switchOrganization } = useAuth();
  if (isLoading) return <div>Loading Auth</div>;
  return (
    <div>
      <span data-testid="auth-status">{isAuthenticated ? 'authenticated' : 'signed-out'}</span>
      <span data-testid="user-role">{user?.role ?? 'none'}</span>
      <span data-testid="active-org">{organization?.id ?? 'none'}</span>
      <button type="button" onClick={() => void switchOrganization('org_2')}>
        Switch to Org 2
      </button>
    </div>
  );
}

describe('AuthProvider session verification and org switching', () => {
  const baseSession: authLib.AuthSession = {
    user: { id: 'u1', name: 'Alex', email: 'alex@scace.test', role: 'member' },
    tokens: {
      accessToken: 'tok_123',
      refreshToken: 'ref_123',
      expiresAt: Date.now() + 3600_000,
      tokenType: 'Bearer',
      scope: 'openid offline_access',
    },
    organization: { id: 'org_1', name: 'Org One', slug: 'org-1' },
    organizations: [
      { id: 'org_1', name: 'Org One', slug: 'org-1' },
      { id: 'org_2', name: 'Org Two', slug: 'org-2' },
    ],
    apiBaseUrl: 'https://api.scace.io',
    authPortalUrl: 'https://auth.scace.io',
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('hydrates live profile on startup and triggers PKCE re-auth when switching organizations', async () => {
    authLib.saveStoredSession(baseSession);

    const updatedSession: authLib.AuthSession = {
      ...baseSession,
      user: { ...baseSession.user, role: 'admin' },
    };
    vi.spyOn(authLib, 'probeCookieSessionWithStatus').mockResolvedValueOnce({
      status: 'unauthenticated',
      session: null,
    });
    const syncSpy = vi.spyOn(authLib, 'syncSessionProfile').mockResolvedValueOnce(updatedSession);
    const switchSpy = vi
      .spyOn(authLib, 'switchSessionOrganization')
      .mockRejectedValueOnce(new Error('Re-authorization required'));
    const initiateSpy = vi
      .spyOn(authLib, 'initiateOAuthSignIn')
      .mockResolvedValueOnce('https://auth.scace.io/oauth/consent?organization_id=org_2');

    const assignMock = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...window.location,
        pathname: '/items',
        search: '',
        assign: assignMock,
      },
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    });

    expect(syncSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('user-role')).toHaveTextContent('admin');
    expect(screen.getByTestId('active-org')).toHaveTextContent('org_1');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Org 2' }));

    await waitFor(() => {
      expect(switchSpy).toHaveBeenCalledWith(updatedSession, 'org_2');
      expect(initiateSpy).toHaveBeenCalledWith({
        organizationId: 'org_2',
        destinationPath: '/items',
      });
      expect(assignMock).toHaveBeenCalledWith(
        'https://auth.scace.io/oauth/consent?organization_id=org_2',
      );
    });
  });

  it('switches organizations in-place on apex app.scace.io for OAuth2 sessions without redirecting', async () => {
    const oauthSession: authLib.AuthSession = {
      ...baseSession,
      authMethod: 'oauth2',
    };
    authLib.saveStoredSession(oauthSession);

    const prevLocation = window.location;
    const assignMock = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...prevLocation,
        hostname: 'app.scace.io',
        host: 'app.scace.io',
        origin: 'https://app.scace.io',
        pathname: '/items',
        search: '',
        assign: assignMock,
      },
    });

    try {
      vi.spyOn(authLib, 'probeCookieSessionWithStatus').mockResolvedValueOnce({
        status: 'unauthenticated',
        session: null,
      });
      vi.spyOn(authLib, 'syncSessionProfile').mockResolvedValueOnce(oauthSession);
      const switchSpy = vi.spyOn(authLib, 'switchSessionOrganization').mockResolvedValueOnce({
        ...oauthSession,
        organization: { id: 'org_2', name: 'Org Two', slug: 'org-2' },
      });
      const initiateSpy = vi.spyOn(authLib, 'initiateOAuthSignIn');

      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
      });

      fireEvent.click(screen.getByRole('button', { name: 'Switch to Org 2' }));

      await waitFor(() => {
        expect(switchSpy).toHaveBeenCalledWith(oauthSession, 'org_2');
        expect(screen.getByTestId('active-org')).toHaveTextContent('org_2');
      });
      expect(initiateSpy).not.toHaveBeenCalled();
      expect(assignMock).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: prevLocation,
      });
    }
  });

  it('clears stored session on startup when /api/v1/me responds 401 and refresh fails', async () => {
    authLib.saveStoredSession(baseSession);
    vi.spyOn(authLib, 'probeCookieSessionWithStatus').mockResolvedValueOnce({
      status: 'unauthenticated',
      session: null,
    });
    vi.spyOn(authLib, 'syncSessionProfile').mockRejectedValueOnce(
      new ScaceApiError({
        envelope: {
          statusCode: 401,
          error: 'Unauthorized',
          code: 'UNAUTHORIZED',
          message: 'Unauthorized',
          requestId: null,
          sentryEventId: null,
          timestamp: new Date().toISOString(),
          path: '/api/v1/me',
        },
      }),
    );
    vi.spyOn(authLib, 'refreshSession').mockRejectedValueOnce(new Error('Refresh token revoked'));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('signed-out');
    });
    expect(authLib.getStoredSession()).toBeNull();
  });

  it('recovers from startup 401 by refreshing tokens once and retrying /api/v1/me', async () => {
    authLib.saveStoredSession(baseSession);
    const refreshedSession: authLib.AuthSession = {
      ...baseSession,
      tokens: {
        accessToken: 'tok_refreshed',
        refreshToken: 'ref_123',
        expiresAt: Date.now() + 3600_000,
        tokenType: 'Bearer',
        scope: 'openid offline_access',
      },
    };
    vi.spyOn(authLib, 'probeCookieSessionWithStatus').mockResolvedValueOnce({
      status: 'unauthenticated',
      session: null,
    });
    const syncSpy = vi
      .spyOn(authLib, 'syncSessionProfile')
      .mockRejectedValueOnce(
        new ScaceApiError({
          envelope: {
            statusCode: 401,
            error: 'Unauthorized',
            code: 'UNAUTHORIZED',
            message: 'Token expired',
            requestId: null,
            sentryEventId: null,
            timestamp: new Date().toISOString(),
            path: '/api/v1/me',
          },
        }),
      )
      .mockResolvedValueOnce({
        ...refreshedSession,
        user: { ...refreshedSession.user, role: 'owner' },
      });
    const refreshSpy = vi.spyOn(authLib, 'refreshSession').mockResolvedValueOnce(refreshedSession);

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    });
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(syncSpy).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('user-role')).toHaveTextContent('owner');
  });

  it('auto-authenticates using Better Auth cookie session when localStorage has no OAuth session', async () => {
    const cookieSession: authLib.AuthSession = {
      authMethod: 'cookie',
      user: { id: 'u_sso', name: 'SSO User', email: 'sso@scace.io', role: 'owner' },
      organization: { id: 'org_1', name: 'Org One', slug: 'org-1' },
      organizations: [
        { id: 'org_1', name: 'Org One', slug: 'org-1' },
        { id: 'org_2', name: 'Org Two', slug: 'org-2' },
      ],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    const probeSpy = vi.spyOn(authLib, 'probeCookieSessionWithStatus').mockResolvedValueOnce({
      status: 'ok',
      session: cookieSession,
    });
    const switchCookieSpy = vi.spyOn(authLib, 'switchCookieOrganization').mockResolvedValueOnce({
      ...cookieSession,
      organization: { id: 'org_2', name: 'Org Two', slug: 'org-2' },
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    });
    expect(probeSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('active-org')).toHaveTextContent('org_1');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Org 2' }));

    await waitFor(() => {
      expect(switchCookieSpy).toHaveBeenCalledWith(cookieSession, 'org_2');
      expect(screen.getByTestId('active-org')).toHaveTextContent('org_2');
    });
  });

  it('navigates directly to [target-slug].app.scace.io when switching organizations on a tenant subdomain', async () => {
    const cookieSession: authLib.AuthSession = {
      authMethod: 'cookie',
      user: { id: 'u_sso', name: 'SSO User', email: 'sso@scace.io', role: 'owner' },
      organization: { id: 'org_1', name: 'Org One', slug: 'org-1' },
      organizations: [
        { id: 'org_1', name: 'Org One', slug: 'org-1' },
        { id: 'org_2', name: 'Org Two', slug: 'org-2' },
      ],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    const prevLocation = window.location;
    const assignMock = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...prevLocation,
        hostname: 'org-1.app.scace.io',
        host: 'org-1.app.scace.io',
        origin: 'https://org-1.app.scace.io',
        pathname: '/items',
        search: '?tab=variants',
        assign: assignMock,
      },
    });

    try {
      vi.spyOn(authLib, 'probeCookieSessionWithStatus').mockResolvedValueOnce({
        status: 'ok',
        session: cookieSession,
      });

      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
      });

      fireEvent.click(screen.getByRole('button', { name: 'Switch to Org 2' }));

      await waitFor(() => {
        expect(assignMock).toHaveBeenCalledWith('https://org-2.app.scace.io/items?tab=variants');
      });
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: prevLocation,
      });
    }
  });

  it('prefers active Auth session cookie over an existing stale OAuth session in localStorage', async () => {
    const staleOAuth: authLib.AuthSession = {
      ...baseSession,
      authMethod: 'oauth2',
      user: { id: 'u_stale', name: 'Stale User', email: 'stale@scace.test', role: 'member' },
      tokens: {
        accessToken: 'stale_tok',
        refreshToken: 'stale_ref',
        expiresAt: Date.now() - 60_000,
        tokenType: 'Bearer',
        scope: 'openid',
      },
    };
    authLib.saveStoredSession(staleOAuth);

    const cookieSession: authLib.AuthSession = {
      authMethod: 'cookie',
      user: { id: 'u_cookie_live', name: 'Live User', email: 'live@scace.io', role: 'owner' },
      organization: { id: 'org_2', name: 'Org Two', slug: 'org-2' },
      organizations: [
        { id: 'org_2', name: 'Org Two', slug: 'org-2' },
        { id: 'org_1', name: 'Org One', slug: 'org-1' },
      ],
      apiBaseUrl: 'http://localhost:3000',
      authPortalUrl: 'https://auth.scace.io',
    };

    const probeSpy = vi.spyOn(authLib, 'probeCookieSessionWithStatus').mockResolvedValueOnce({
      status: 'ok',
      session: cookieSession,
    });
    const refreshSpy = vi.spyOn(authLib, 'refreshSession');
    const syncSpy = vi.spyOn(authLib, 'syncSessionProfile');

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    });

    expect(probeSpy).toHaveBeenCalledTimes(1);
    expect(refreshSpy).not.toHaveBeenCalled();
    expect(syncSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('user-role')).toHaveTextContent('owner');
    expect(screen.getByTestId('active-org')).toHaveTextContent('org_2');
  });

  it('silently logs in via cookie SSO when the browser tab regains focus', async () => {
    const cookieSession: authLib.AuthSession = {
      authMethod: 'cookie',
      user: { id: 'u_focus', name: 'Focus User', email: 'focus@scace.io', role: 'admin' },
      organization: { id: 'org_1', name: 'Org One', slug: 'org-1' },
      organizations: [{ id: 'org_1', name: 'Org One', slug: 'org-1' }],
      apiBaseUrl: 'http://localhost:3000',
      authPortalUrl: 'https://auth.scace.io',
    };

    const probeSpy = vi
      .spyOn(authLib, 'probeCookieSessionWithStatus')
      .mockResolvedValueOnce({ status: 'unauthenticated', session: null })
      .mockResolvedValueOnce({ status: 'ok', session: cookieSession });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('signed-out');
    });

    fireEvent.focus(window);

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    });

    expect(probeSpy).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('user-role')).toHaveTextContent('admin');
  });
});
