import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authLib from '@/lib/auth';
import { Route } from './callback';

const mockNavigate = vi.fn();
const mockSetSession = vi.fn();
const mockSignIn = vi.fn();

vi.mock('@tanstack/react-router', async () => {
  const actual = await vi.importActual('@tanstack/react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    setSession: mockSetSession,
    signIn: mockSignIn,
    session: null,
    user: null,
    organization: null,
    organizations: [],
    isLoading: false,
    isAuthenticated: false,
    signOut: vi.fn(),
    switchOrganization: vi.fn(),
  }),
}));

describe('OAuth Callback Route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders processing state and completes callback redirect on valid credentials', async () => {
    const Component = Route.options.component;
    if (!Component) throw new Error('Missing component');
    const handleCallbackSpy = vi.spyOn(authLib, 'handleOAuthCallback').mockResolvedValueOnce({
      session: {
        user: { id: 'u1', name: 'Test User', email: 'test@scace.test' },
        tokens: {
          accessToken: 'test_token',
          expiresAt: Date.now() + 3600000,
          tokenType: 'Bearer',
          scope: 'openid',
        },
        organizations: [],
        apiBaseUrl: 'https://api.scace.io',
        authPortalUrl: 'https://auth.scace.io',
      },
      returnPath: '/inventory',
    });

    render(<Component />);
    expect(screen.getByText(/Authenticating session.../i)).toBeInTheDocument();

    await waitFor(() => {
      expect(handleCallbackSpy).toHaveBeenCalled();
      expect(mockSetSession).toHaveBeenCalled();
      expect(screen.getByText(/Sign in verified/i)).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/inventory' });
    });
  });

  it('renders error state and retry options when callback fails', async () => {
    const Component = Route.options.component;
    if (!Component) throw new Error('Missing component');
    vi.spyOn(authLib, 'handleOAuthCallback').mockRejectedValueOnce(
      new Error('Invalid authorization code parameter'),
    );

    render(<Component />);

    await waitFor(() => {
      expect(screen.getByText(/Authentication Error/i)).toBeInTheDocument();
      expect(screen.getByText(/Invalid authorization code parameter/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
    });
  });
});
