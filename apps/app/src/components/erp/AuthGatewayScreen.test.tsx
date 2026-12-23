import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGatewayScreen } from './AuthGatewayScreen';

const mockSignIn = vi.fn();
const mockSignOut = vi.fn();
const mockSwitchOrganization = vi.fn();
const mockRetryCookieSession = vi.fn();
const mockRetryProfileLoad = vi.fn();

const mockAuthState: Record<string, unknown> = {
  signIn: mockSignIn,
  session: null,
  user: null,
  organization: null,
  organizations: [],
  tenantSlug: null,
  isLoading: false,
  isAuthenticated: false,
  signOut: mockSignOut,
  setSession: vi.fn(),
  switchOrganization: mockSwitchOrganization,
  retryCookieSession: mockRetryCookieSession,
  retryProfileLoad: mockRetryProfileLoad,
};

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockAuthState,
}));

describe('AuthGatewayScreen Component', () => {
  beforeEach(() => {
    mockSignIn.mockClear();
    mockSignOut.mockClear();
    mockSwitchOrganization.mockClear();
    mockRetryCookieSession.mockClear();
    mockRetryProfileLoad.mockClear();
    mockAuthState.session = null;
    mockAuthState.user = null;
    mockAuthState.organization = null;
    mockAuthState.organizations = [];
    mockAuthState.tenantSlug = null;
    mockAuthState.isAuthenticated = false;
  });

  it('renders branding, value propositions, and sign-in button', () => {
    render(<AuthGatewayScreen />);

    expect(screen.getByText('Scace')).toBeInTheDocument();
    expect(screen.getByText('Operations ERP')).toBeInTheDocument();
    expect(
      screen.getByText(/Mission-critical inventory, procurement, and workforce operations/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign in with Scace Auth/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Use Portal Session/i })).toBeInTheDocument();
    expect(screen.getByText(/OAuth 2.0 PKCE Protected/i)).toBeInTheDocument();
  });

  it('triggers signIn when Sign in with Scace Auth button is clicked', async () => {
    mockSignIn.mockResolvedValueOnce(undefined);
    render(<AuthGatewayScreen />);

    const button = screen.getByRole('button', { name: /Sign in with Scace Auth/i });
    fireEvent.click(button);

    expect(mockSignIn).toHaveBeenCalledTimes(1);
  });

  it('displays tenant subdomain context and checks portal cookie session on click', async () => {
    mockAuthState.tenantSlug = 'acme-retail';
    mockRetryCookieSession.mockResolvedValueOnce(null);

    render(<AuthGatewayScreen />);

    expect(screen.getByText('acme-retail.app.scace.io')).toBeInTheDocument();
    expect(screen.getByText(/Tenant Workspace · acme-retail\.app\.scace\.io/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Use Portal Session/i }));
    expect(mockRetryCookieSession).toHaveBeenCalledTimes(1);
  });

  it('renders authorized workspace switch links when signed-in user lacks access to a tenant subdomain', () => {
    mockAuthState.tenantSlug = 'restricted-org';
    mockAuthState.organizations = [{ id: 'org_1', name: 'Acme Retail', slug: 'acme-retail' }];
    mockAuthState.session = {
      authMethod: 'cookie',
      user: { id: 'u1', name: 'Morgan', email: 'morgan@scace.io' },
      organization: null,
      organizations: mockAuthState.organizations,
      tenantAccessError: {
        slug: 'restricted-org',
        status: 'forbidden',
        message: 'Your account does not have access to workspace "restricted-org".',
      },
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    render(<AuthGatewayScreen />);

    expect(screen.getByText('Workspace Access Denied')).toBeInTheDocument();
    const orgLink = screen.getByRole('link', { name: /Acme Retail/i });
    expect(orgLink).toHaveAttribute('href', 'https://acme-retail.app.scace.io/');
    expect(screen.getByRole('button', { name: /Sign Out/i })).toBeInTheDocument();
  });

  it('switches authorized workspaces in-place on apex app.scace.io instead of linking to subdomains', () => {
    mockAuthState.tenantSlug = null;
    mockAuthState.organizations = [{ id: 'org_1', name: 'Acme Retail', slug: 'acme-retail' }];
    mockAuthState.session = {
      authMethod: 'oauth2',
      user: { id: 'u1', name: 'Morgan', email: 'morgan@scace.io', emailVerified: false },
      organization: null,
      organizations: mockAuthState.organizations,
      emailVerificationRequired: true,
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };
    mockSwitchOrganization.mockResolvedValueOnce(undefined);

    render(<AuthGatewayScreen />);

    const workspaceButton = screen.getByRole('button', { name: /Acme Retail/i });
    expect(screen.queryByRole('link', { name: /Acme Retail/i })).not.toBeInTheDocument();
    fireEvent.click(workspaceButton);

    expect(mockSwitchOrganization).toHaveBeenCalledWith('org_1');
  });

  it('shows real profile load error and Retry button instead of Create Organization', () => {
    mockAuthState.organizations = [];
    mockAuthState.session = {
      authMethod: 'bearer',
      user: { id: 'u1', name: 'Morgan', email: 'morgan@scace.io', emailVerified: true },
      tokens: {
        accessToken: 'tok_retry',
        expiresAt: Date.now() + 60_000,
        tokenType: 'Bearer',
        scope: 'session',
      },
      organization: null,
      organizations: [],
      profileLoadError: {
        message: 'Database temporarily unavailable (HTTP 503).',
        statusCode: 503,
        timestamp: Date.now(),
      },
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };
    mockRetryProfileLoad.mockResolvedValueOnce(null);

    render(<AuthGatewayScreen />);

    expect(screen.getByText('Unable to Load Your Profile')).toBeInTheDocument();
    expect(screen.getByText('Database temporarily unavailable (HTTP 503).')).toBeInTheDocument();
    expect(screen.queryByText('No Active Organization')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Create Organization/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Retry$/i }));
    expect(mockRetryProfileLoad).toHaveBeenCalledTimes(1);
  });
});
