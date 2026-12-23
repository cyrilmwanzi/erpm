import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authLib from '@/lib/auth';
import { Route } from './sign-in';

const mockNavigate = vi.fn();
const mockSetSession = vi.fn();
const mockSignIn = vi.fn();
const mockRetryCookieSession = vi.fn();

const mockAuthState: Record<string, unknown> = {
  session: null,
  user: null,
  organization: null,
  organizations: [],
  tenantSlug: null,
  isLoading: false,
  isAuthenticated: false,
  signIn: mockSignIn,
  signOut: vi.fn(),
  setSession: mockSetSession,
  switchOrganization: vi.fn(),
  retryCookieSession: mockRetryCookieSession,
};

vi.mock('@tanstack/react-router', async () => {
  const actual = await vi.importActual('@tanstack/react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockAuthState,
}));

describe('ERP /sign-in Route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.session = null;
    mockAuthState.user = null;
    mockAuthState.organization = null;
    mockAuthState.organizations = [];
    mockAuthState.tenantSlug = null;
    mockAuthState.isLoading = false;
    mockAuthState.isAuthenticated = false;
    window.history.replaceState({}, '', '/sign-in');
  });

  it('defaults to Password + OTP sign-in and completes two-step verification', async () => {
    const Component = Route.options.component;
    if (!Component) throw new Error('Missing component');

    const startSpy = vi.spyOn(authLib, 'startPasswordOtpSignIn').mockResolvedValueOnce({
      challengeId: 'chl_erp_1',
      email: 'ops@scace.io',
      expiresInSeconds: 600,
      resendCooldownSeconds: 30,
      rememberMe: true,
    });

    const verifiedSession: authLib.AuthSession = {
      authMethod: 'bearer',
      user: {
        id: 'u_ops_1',
        name: 'Ops Lead',
        email: 'ops@scace.io',
        emailVerified: true,
        role: 'owner',
      },
      tokens: {
        accessToken: 'sess_tok_erp_1',
        expiresAt: Date.now() + 86_400_000,
        tokenType: 'Bearer',
        scope: 'session',
      },
      organization: {
        id: 'org_main',
        name: 'Main Operations',
        slug: 'main-ops',
      },
      organizations: [
        {
          id: 'org_main',
          name: 'Main Operations',
          slug: 'main-ops',
        },
      ],
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };

    const verifySpy = vi
      .spyOn(authLib, 'verifyPasswordOtpAndHydrate')
      .mockResolvedValueOnce(verifiedSession);

    window.history.replaceState({}, '', '/sign-in?redirectTo=%2Finventory');
    render(<Component />);

    expect(
      screen.getByRole('heading', { name: /Sign in with Password & OTP/i }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Work Email/i), {
      target: { value: 'ops@scace.io' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'CorrectHorseBatteryStaple!1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Verification/i }));

    await waitFor(() => {
      expect(startSpy).toHaveBeenCalledWith({
        email: 'ops@scace.io',
        password: 'CorrectHorseBatteryStaple!1',
        rememberMe: true,
      });
    });

    expect(
      await screen.findByRole('heading', { name: /Enter Verification Code/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('ops@scace.io')).toBeInTheDocument();

    const firstDigit = screen.getByLabelText(/Digit 1 of 6/i);
    fireEvent.change(firstDigit, { target: { value: '739204' } });

    fireEvent.click(screen.getByRole('button', { name: /Verify & Sign In/i }));

    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledWith({
        challengeId: 'chl_erp_1',
        email: 'ops@scace.io',
        otp: '739204',
        rememberMe: true,
      });
      expect(mockSetSession).toHaveBeenCalledWith(verifiedSession);
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/inventory' });
    });
  });

  it('displays credential errors without advancing to OTP step', async () => {
    const Component = Route.options.component;
    if (!Component) throw new Error('Missing component');

    vi.spyOn(authLib, 'startPasswordOtpSignIn').mockRejectedValueOnce(
      new Error('Invalid email or password.'),
    );

    render(<Component />);

    fireEvent.change(screen.getByLabelText(/Work Email/i), {
      target: { value: 'ops@scace.io' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'wrong-pass' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Verification/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password.');
    });
    expect(
      screen.queryByRole('heading', { name: /Enter Verification Code/i }),
    ).not.toBeInTheDocument();
  });

  it('supports switching to passwordless Email OTP sign-in and Scace Auth SSO', async () => {
    const Component = Route.options.component;
    if (!Component) throw new Error('Missing component');

    const sendOtpSpy = vi
      .spyOn(authLib, 'sendSignInEmailOtp')
      .mockResolvedValueOnce({ success: true });
    mockSignIn.mockResolvedValueOnce(undefined);

    render(<Component />);

    fireEvent.click(screen.getByRole('button', { name: /Sign in with Email OTP only/i }));
    expect(screen.getByRole('heading', { name: /Sign in with Email Code/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Work Email/i), {
      target: { value: 'clerk@scace.io' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send 6-Digit Sign-In Code/i }));

    await waitFor(() => {
      expect(sendOtpSpy).toHaveBeenCalledWith({ email: 'clerk@scace.io' });
      expect(screen.getByRole('heading', { name: /Enter Sign-In Code/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Sign in with Scace Auth SSO/i }));
    expect(mockSignIn).toHaveBeenCalledWith({ destinationPath: '/' });
  });

  it('replaces a filled OTP digit without shifting neighbors and guards against double submit', async () => {
    const Component = Route.options.component;
    if (!Component) throw new Error('Missing component');

    vi.spyOn(authLib, 'startPasswordOtpSignIn').mockResolvedValueOnce({
      challengeId: 'chl_replace_1',
      email: 'ops@scace.io',
      expiresInSeconds: 600,
      resendCooldownSeconds: 30,
      rememberMe: true,
    });

    let resolveVerify!: (value: authLib.AuthSession) => void;
    const verifySpy = vi.spyOn(authLib, 'verifyPasswordOtpAndHydrate').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveVerify = resolve;
        }),
    );

    render(<Component />);

    fireEvent.change(screen.getByLabelText(/Work Email/i), {
      target: { value: 'ops@scace.io' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'CorrectHorseBatteryStaple!1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Verification/i }));

    await screen.findByRole('heading', { name: /Enter Verification Code/i });

    fireEvent.change(screen.getByLabelText(/Digit 1 of 6/i), {
      target: { value: '123456' },
    });
    // Typing '9' into Digit 2 (currently '2') produces '29' — only Digit 2 should change.
    fireEvent.change(screen.getByLabelText(/Digit 2 of 6/i), {
      target: { value: '29' },
    });

    expect((screen.getByLabelText(/Digit 1 of 6/i) as HTMLInputElement).value).toBe('1');
    expect((screen.getByLabelText(/Digit 2 of 6/i) as HTMLInputElement).value).toBe('9');
    expect((screen.getByLabelText(/Digit 3 of 6/i) as HTMLInputElement).value).toBe('3');

    const submitButton = screen.getByRole('button', { name: /Verify & Sign In/i });
    const form = submitButton.closest('form');
    if (!form) throw new Error('Expected OTP form');
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledTimes(1);
      expect(verifySpy).toHaveBeenCalledWith({
        challengeId: 'chl_replace_1',
        email: 'ops@scace.io',
        otp: '193456',
        rememberMe: true,
      });
    });

    const degradedSession: authLib.AuthSession = {
      authMethod: 'bearer',
      user: { id: 'u1', name: 'Ops', email: 'ops@scace.io', emailVerified: true },
      tokens: {
        accessToken: 'tok_retry',
        expiresAt: Date.now() + 60_000,
        tokenType: 'Bearer',
        scope: 'session',
      },
      organization: null,
      organizations: [],
      profileLoadError: {
        message: 'Temporary API outage (503).',
        statusCode: 503,
        timestamp: Date.now(),
      },
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    };
    resolveVerify(degradedSession);

    await waitFor(() => {
      expect(mockSetSession).toHaveBeenCalledWith(degradedSession);
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
