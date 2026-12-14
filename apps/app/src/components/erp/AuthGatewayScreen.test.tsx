import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGatewayScreen } from './AuthGatewayScreen';

const mockSignIn = vi.fn();

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    session: null,
    user: null,
    organization: null,
    organizations: [],
    isLoading: false,
    isAuthenticated: false,
    signOut: vi.fn(),
    setSession: vi.fn(),
    switchOrganization: vi.fn(),
  }),
}));

describe('AuthGatewayScreen Component', () => {
  beforeEach(() => {
    mockSignIn.mockClear();
  });

  it('renders branding, value propositions, and sign-in button', () => {
    render(<AuthGatewayScreen />);

    expect(screen.getByText('Scace')).toBeInTheDocument();
    expect(screen.getByText('Operations ERP')).toBeInTheDocument();
    expect(
      screen.getByText(/Mission-critical inventory, procurement, and workforce operations/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign in with Scace Auth/i })).toBeInTheDocument();
    expect(screen.getByText(/OAuth 2.0 PKCE Protected/i)).toBeInTheDocument();
  });

  it('triggers signIn when Sign in with Scace Auth button is clicked', async () => {
    mockSignIn.mockResolvedValueOnce(undefined);
    render(<AuthGatewayScreen />);

    const button = screen.getByRole('button', { name: /Sign in with Scace Auth/i });
    fireEvent.click(button);

    expect(mockSignIn).toHaveBeenCalledTimes(1);
  });
});
