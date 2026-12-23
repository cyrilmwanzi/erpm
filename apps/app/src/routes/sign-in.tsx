import { createFileRoute, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import * as React from 'react';
import { AuthGatewayScreen } from '@/components/erp/AuthGatewayScreen';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  getTenantAppDomain,
  requestPasswordResetEmail,
  resendPasswordOtp,
  sanitizeErpReturnPath,
  sendSignInEmailOtp,
  startPasswordOtpSignIn,
  verifyPasswordOtpAndHydrate,
  verifySignInEmailOtpAndHydrate,
} from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';

export interface SignInSearchParams {
  redirectTo?: string;
  email?: string;
}

export const Route = createFileRoute('/sign-in')({
  validateSearch: (search: Record<string, unknown>): SignInSearchParams => ({
    redirectTo:
      typeof search.redirectTo === 'string' && search.redirectTo.trim().length > 0
        ? sanitizeErpReturnPath(search.redirectTo)
        : undefined,
    email:
      typeof search.email === 'string' && search.email.trim().length > 0
        ? search.email.trim().slice(0, 254)
        : undefined,
  }),
  component: ErpSignInPage,
});

type SignInMode = 'password-otp' | 'email-otp' | 'forgot-password';
type ChallengeStep = 'credentials' | 'otp';

const OTP_LENGTH = 6;

function readInitialSearchParams(): SignInSearchParams {
  if (typeof window === 'undefined') {
    return {};
  }
  const params = new URLSearchParams(window.location.search);
  const rawRedirect = params.get('redirectTo');
  const rawEmail = params.get('email');
  return {
    redirectTo: rawRedirect ? sanitizeErpReturnPath(rawRedirect) : undefined,
    email: rawEmail?.trim() ? rawEmail.trim().slice(0, 254) : undefined,
  };
}

function getFriendlyAuthError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return msg;
    }
  }
  return fallback;
}

function OtpDigitGroup({
  digits,
  onChange,
  disabled,
  autoFocusFirst,
}: {
  digits: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  autoFocusFirst?: boolean;
}) {
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);

  React.useEffect(() => {
    if (autoFocusFirst) {
      const firstInput = inputRefs.current[0];
      if (firstInput) {
        firstInput.focus();
      }
    }
  }, [autoFocusFirst]);

  const handleDigitChange = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      onChange(next);
      return;
    }

    const previousDigit = digits[index] ?? '';
    if (clean.length === 2 && previousDigit.length === 1) {
      if (clean[0] === previousDigit || clean[1] === previousDigit) {
        const replacement = clean[0] === previousDigit ? clean[1] : clean[0];
        const next = [...digits];
        next[index] = replacement ?? '';
        onChange(next);
        if (index < OTP_LENGTH - 1) {
          inputRefs.current[index + 1]?.focus();
        }
        return;
      }
    }

    if (clean.length > 1) {
      const next = [...digits];
      const chars = clean.slice(0, OTP_LENGTH).split('');
      for (let offset = 0; offset < chars.length && index + offset < OTP_LENGTH; offset += 1) {
        next[index + offset] = chars[offset] ?? '';
      }
      onChange(next);
      const focusIdx = Math.min(index + chars.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean;
    onChange(next);
    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        onChange(next);
        event.preventDefault();
        return;
      }
      if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        onChange(next);
        inputRefs.current[index - 1]?.focus();
        event.preventDefault();
      }
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
      event.preventDefault();
      return;
    }
    if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
      event.preventDefault();
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    event.preventDefault();
    const next = Array.from({ length: OTP_LENGTH }, (_, idx) => pasted[idx] ?? '');
    onChange(next);
    const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
    inputRefs.current[focusIdx]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
      {Array.from({ length: OTP_LENGTH }, (_, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={OTP_LENGTH}
          aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
          disabled={disabled}
          value={digits[index] ?? ''}
          onChange={(e) => handleDigitChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          className="h-11 w-full rounded-[4px] border border-input bg-surface-subtle text-center font-mono text-lg font-semibold tabular-nums text-foreground transition-colors outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-50"
        />
      ))}
    </div>
  );
}

export function ErpSignInPage() {
  const navigate = useNavigate();
  const {
    session,
    organizations,
    tenantSlug,
    isLoading,
    isAuthenticated,
    setSession,
    signIn: initiateOAuthPortalSignIn,
    retryCookieSession,
  } = useAuth();

  const initialSearch = React.useMemo(() => readInitialSearchParams(), []);
  const safeRedirectTo = sanitizeErpReturnPath(initialSearch.redirectTo);
  const tenantAppDomain = getTenantAppDomain();

  const [mode, setMode] = React.useState<SignInMode>('password-otp');
  const [step, setStep] = React.useState<ChallengeStep>('credentials');
  const [email, setEmail] = React.useState(initialSearch.email ?? '');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [rememberMe, setRememberMe] = React.useState(true);

  const [challengeId, setChallengeId] = React.useState<string | null>(null);
  const [challengeEmail, setChallengeEmail] = React.useState<string>('');
  const [otpDigits, setOtpDigits] = React.useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [resendCooldown, setResendCooldown] = React.useState(0);

  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [ssoSubmitting, setSsoSubmitting] = React.useState(false);
  const [checkingPortalSession, setCheckingPortalSession] = React.useState(false);

  const verifyInFlightRef = React.useRef(false);

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = React.useState<string | null>(null);
  const [resetSent, setResetSent] = React.useState(false);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const missingOrganization = Boolean(
    session && !session.profileLoadError && !session.organization && organizations.length === 0,
  );
  const hasAccessGate = Boolean(session && (!isAuthenticated || missingOrganization));

  React.useEffect(() => {
    if (!isLoading && isAuthenticated && !missingOrganization) {
      void navigate({ to: safeRedirectTo as '/' });
    }
  }, [isLoading, isAuthenticated, missingOrganization, navigate, safeRedirectTo]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-canvas p-4 text-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="size-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-xs font-mono text-muted-foreground">Authenticating Scace session...</p>
        </div>
      </div>
    );
  }

  if (hasAccessGate) {
    return <AuthGatewayScreen />;
  }

  if (isAuthenticated && !missingOrganization) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-canvas p-4 text-foreground">
        <div className="max-w-sm w-full bg-surface-base border border-border rounded-[6px] p-6 text-center space-y-4">
          <div className="size-10 rounded-full bg-status-success-bg text-status-success-fg mx-auto flex items-center justify-center">
            <CheckCircle2 className="size-5" />
          </div>
          <div className="space-y-1">
            <h1 className="font-headline text-lg font-semibold text-foreground">Session Active</h1>
            <p className="text-xs text-muted-foreground">
              Opening your Scace Operations ERP workspace...
            </p>
          </div>
          <Button
            type="button"
            className="w-full rounded-[4px]"
            onClick={() => void navigate({ to: safeRedirectTo as '/' })}
          >
            Continue to Workspace
          </Button>
        </div>
      </div>
    );
  }

  const otpCode = otpDigits.join('');

  const switchMode = (nextMode: SignInMode) => {
    setMode(nextMode);
    setStep('credentials');
    setChallengeId(null);
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setResendCooldown(0);
    setErrorMessage(null);
    setNoticeMessage(null);
    setResetSent(false);
  };

  const handlePasswordStepSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setNoticeMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Enter both your work email and password to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const challenge = await startPasswordOtpSignIn({
        email: trimmedEmail,
        password,
        rememberMe,
      });
      setChallengeId(challenge.challengeId);
      setChallengeEmail(challenge.email || trimmedEmail);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setResendCooldown(challenge.resendCooldownSeconds || 30);
      setStep('otp');
      setNoticeMessage(
        `A 6-digit verification code has been sent to ${challenge.email || trimmedEmail}.`,
      );
    } catch (err) {
      setErrorMessage(
        getFriendlyAuthError(err, 'Invalid email or password. Please verify your credentials.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPasswordOtpSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (verifyInFlightRef.current) return;
    setErrorMessage(null);

    if (!challengeId) {
      setErrorMessage('Your verification challenge has expired. Please sign in again.');
      setStep('credentials');
      return;
    }

    if (otpCode.length !== OTP_LENGTH) {
      setErrorMessage('Enter all 6 digits from your verification email.');
      return;
    }

    verifyInFlightRef.current = true;
    setSubmitting(true);
    try {
      const nextSession = await verifyPasswordOtpAndHydrate({
        challengeId,
        email: challengeEmail || email.trim(),
        otp: otpCode,
        rememberMe,
      });
      setSession(nextSession);
      if (!nextSession.profileLoadError) {
        await navigate({ to: safeRedirectTo as '/' });
      }
    } catch (err) {
      setErrorMessage(
        getFriendlyAuthError(
          err,
          'The verification code is invalid or expired. Try again or resend.',
        ),
      );
    } finally {
      verifyInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSendPasswordlessOtp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setNoticeMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Enter your work email address to receive a sign-in code.');
      return;
    }

    setSubmitting(true);
    try {
      await sendSignInEmailOtp({ email: trimmedEmail });
      setChallengeEmail(trimmedEmail);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setResendCooldown(30);
      setStep('otp');
      setNoticeMessage(`A 6-digit sign-in code has been sent to ${trimmedEmail}.`);
    } catch (err) {
      setErrorMessage(
        getFriendlyAuthError(err, 'Unable to send one-time sign-in code. Please try again.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPasswordlessOtp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (verifyInFlightRef.current) return;
    setErrorMessage(null);

    if (otpCode.length !== OTP_LENGTH) {
      setErrorMessage('Enter the 6-digit code sent to your email.');
      return;
    }

    verifyInFlightRef.current = true;
    setSubmitting(true);
    try {
      const nextSession = await verifySignInEmailOtpAndHydrate({
        email: challengeEmail || email.trim(),
        otp: otpCode,
      });
      setSession(nextSession);
      if (!nextSession.profileLoadError) {
        await navigate({ to: safeRedirectTo as '/' });
      }
    } catch (err) {
      setErrorMessage(
        getFriendlyAuthError(err, 'Invalid or expired sign-in code. Please check and retry.'),
      );
    } finally {
      verifyInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resending) return;
    setErrorMessage(null);
    setNoticeMessage(null);
    setResending(true);

    try {
      if (mode === 'password-otp') {
        if (!challengeId) {
          setStep('credentials');
          setErrorMessage('Challenge expired. Re-enter your password to receive a new code.');
          return;
        }
        const refreshed = await resendPasswordOtp({
          challengeId,
          email: challengeEmail || email.trim(),
        });
        setChallengeId(refreshed.challengeId);
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        setResendCooldown(refreshed.resendCooldownSeconds || 30);
        setNoticeMessage(
          `A fresh 6-digit verification code was sent to ${refreshed.email || challengeEmail}.`,
        );
      } else if (mode === 'email-otp') {
        const target = challengeEmail || email.trim();
        await sendSignInEmailOtp({ email: target });
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        setResendCooldown(30);
        setNoticeMessage(`A fresh 6-digit sign-in code was sent to ${target}.`);
      }
    } catch (err) {
      setErrorMessage(
        getFriendlyAuthError(err, 'Could not resend verification code. Please wait and retry.'),
      );
    } finally {
      setResending(false);
    }
  };

  const handleForgotPasswordSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setNoticeMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Enter the email address for your Scace account.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordResetEmail({ email: trimmedEmail });
      setResetSent(true);
      setNoticeMessage(
        `If an account exists for ${trimmedEmail}, password reset instructions have been sent.`,
      );
    } catch (err) {
      setErrorMessage(
        getFriendlyAuthError(err, 'Unable to initiate password reset right now. Try again.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuthPortalSignIn = async () => {
    setErrorMessage(null);
    setSsoSubmitting(true);
    try {
      await initiateOAuthPortalSignIn({ destinationPath: safeRedirectTo });
    } catch (err) {
      setErrorMessage(getFriendlyAuthError(err, 'Unable to redirect to Scace Auth SSO Portal.'));
      setSsoSubmitting(false);
    }
  };

  const handleRetryPortalSession = async () => {
    if (!retryCookieSession) return;
    setErrorMessage(null);
    setCheckingPortalSession(true);
    try {
      const next = await retryCookieSession();
      if (next) {
        await navigate({ to: safeRedirectTo as '/' });
      } else {
        setErrorMessage(
          'No active Scace Auth portal cookie session was detected. Sign in below to continue.',
        );
      }
    } catch (err) {
      setErrorMessage(getFriendlyAuthError(err, 'Unable to verify Scace Auth portal session.'));
    } finally {
      setCheckingPortalSession(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-surface-canvas text-foreground px-4 py-6 md:px-8">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4 py-1">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-[4px] bg-primary text-primary-foreground flex items-center justify-center font-headline text-base font-bold">
            S
          </div>
          <div>
            <span className="font-headline text-lg font-semibold tracking-tight text-foreground">
              Scace
            </span>
            <span className="ml-2 font-mono text-[11px] text-muted-foreground uppercase tracking-widest">
              Operations ERP
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground font-mono">
          {tenantSlug ? (
            <span className="hidden sm:inline text-foreground">
              {tenantSlug}.{tenantAppDomain}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <Lock className="size-3.5" />
            <span>Password + OTP Protected</span>
          </span>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto my-auto py-8 lg:py-12">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <section className="lg:col-span-6 space-y-6">
            <div className="space-y-2.5">
              <p className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">
                {tenantSlug
                  ? `Workspace · ${tenantSlug}.${tenantAppDomain}`
                  : 'Enterprise Operations Sign In'}
              </p>
              <h1 className="font-headline text-3xl sm:text-4xl font-bold tracking-tight text-foreground leading-[1.15]">
                Sign in to manage branches, inventory, and orders.
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Authenticate with your password and a 6-digit email verification code to launch your
                organization session with full API permissions.
              </p>
            </div>

            <div className="divide-y divide-border border-y border-border">
              <div className="py-3.5 flex items-start gap-3">
                <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-foreground">
                    Two-Step Password + OTP Verification
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Credentials are verified before issuing a single-use 6-digit code to your inbox.
                  </p>
                </div>
              </div>
              <div className="py-3.5 flex items-start gap-3">
                <CheckCircle2 className="size-4 text-status-success shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-foreground">
                    Organization-Scoped API Sessions
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Active workspace tenancy, branch permissions, and roles hydrate automatically.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="lg:col-span-6">
            <div className="bg-surface-base border border-border rounded-[6px] p-6 sm:p-8 shadow-sm space-y-6">
              {mode === 'password-otp' && step === 'credentials' ? (
                <>
                  <div className="space-y-1">
                    <h2 className="font-headline text-xl font-bold text-foreground">
                      Sign in with Password &amp; OTP
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Step 1 of 2 — Enter your credentials to receive a 6-digit verification code.
                    </p>
                  </div>

                  {errorMessage ? (
                    <div
                      role="alert"
                      className="p-3 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs"
                    >
                      {errorMessage}
                    </div>
                  ) : null}

                  <form onSubmit={handlePasswordStepSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="erp-signin-email" className="text-xs font-medium">
                        Work Email
                      </Label>
                      <Input
                        id="erp-signin-email"
                        type="email"
                        autoComplete="email"
                        required
                        placeholder="you@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={submitting}
                        className="h-10 rounded-[4px]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="erp-signin-password" className="text-xs font-medium">
                          Password
                        </Label>
                        <button
                          type="button"
                          onClick={() => switchMode('forgot-password')}
                          className="text-xs font-medium text-primary hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <Input
                          id="erp-signin-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          placeholder="Enter your password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          disabled={submitting}
                          className="h-10 rounded-[4px] pr-10"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <Checkbox
                        id="erp-remember-me"
                        checked={rememberMe}
                        onCheckedChange={(checked) => setRememberMe(Boolean(checked))}
                      />
                      <Label
                        htmlFor="erp-remember-me"
                        className="text-xs text-muted-foreground font-normal cursor-pointer"
                      >
                        Keep me signed in on this browser for 7 days
                      </Label>
                    </div>

                    <Button
                      type="submit"
                      disabled={submitting}
                      size="lg"
                      className="w-full h-10 rounded-[4px] font-medium gap-2"
                    >
                      {submitting ? (
                        <>
                          <span className="size-4 rounded-full border-2 border-primary-foreground border-t-transparent animate-spin" />
                          <span>Sending Verification Code...</span>
                        </>
                      ) : (
                        <>
                          <span>Continue to Verification</span>
                          <ArrowRight className="size-4" />
                        </>
                      )}
                    </Button>
                  </form>
                </>
              ) : null}

              {mode === 'password-otp' && step === 'otp' ? (
                <>
                  <div className="space-y-1">
                    <h2 className="font-headline text-xl font-bold text-foreground">
                      Enter Verification Code
                    </h2>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Step 2 of 2 — Enter the 6-digit code sent to{' '}
                      <span className="font-mono font-medium text-foreground">
                        {challengeEmail}
                      </span>
                      .
                    </p>
                  </div>

                  {noticeMessage ? (
                    <div className="p-3 rounded-[4px] bg-status-info-bg border border-status-info/30 text-status-info-fg text-xs">
                      {noticeMessage}
                    </div>
                  ) : null}

                  {errorMessage ? (
                    <div
                      role="alert"
                      className="p-3 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs"
                    >
                      {errorMessage}
                    </div>
                  ) : null}

                  <form onSubmit={handleVerifyPasswordOtpSubmit} className="space-y-5">
                    <div className="space-y-2">
                      <Label className="text-xs font-medium">6-Digit Email OTP</Label>
                      <OtpDigitGroup
                        digits={otpDigits}
                        onChange={setOtpDigits}
                        disabled={submitting}
                        autoFocusFirst
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={submitting || otpCode.length !== OTP_LENGTH}
                      size="lg"
                      className="w-full h-10 rounded-[4px] font-medium gap-2"
                    >
                      {submitting ? (
                        <>
                          <span className="size-4 rounded-full border-2 border-primary-foreground border-t-transparent animate-spin" />
                          <span>Verifying &amp; Signing In...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="size-4" />
                          <span>Verify &amp; Sign In</span>
                        </>
                      )}
                    </Button>

                    <div className="flex items-center justify-between gap-3 pt-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setStep('credentials');
                          setChallengeId(null);
                          setResendCooldown(0);
                          setOtpDigits(Array(OTP_LENGTH).fill(''));
                          setErrorMessage(null);
                          setNoticeMessage(null);
                        }}
                        className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <ArrowLeft className="size-3.5" />
                        <span>Back to password</span>
                      </button>

                      <button
                        type="button"
                        disabled={resendCooldown > 0 || resending}
                        onClick={() => void handleResendOtp()}
                        className="font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline tabular-nums cursor-pointer disabled:cursor-default"
                      >
                        {resending
                          ? 'Resending...'
                          : resendCooldown > 0
                            ? `Resend code in ${resendCooldown}s`
                            : 'Resend Code'}
                      </button>
                    </div>
                  </form>
                </>
              ) : null}

              {mode === 'email-otp' && step === 'credentials' ? (
                <>
                  <div className="space-y-1">
                    <h2 className="font-headline text-xl font-bold text-foreground">
                      Sign in with Email Code
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Receive a single-use 6-digit code in your inbox without typing a password.
                    </p>
                  </div>

                  {errorMessage ? (
                    <div
                      role="alert"
                      className="p-3 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs"
                    >
                      {errorMessage}
                    </div>
                  ) : null}

                  <form onSubmit={handleSendPasswordlessOtp} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="erp-otp-email" className="text-xs font-medium">
                        Work Email
                      </Label>
                      <Input
                        id="erp-otp-email"
                        type="email"
                        autoComplete="email"
                        required
                        placeholder="you@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={submitting}
                        className="h-10 rounded-[4px]"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={submitting}
                      size="lg"
                      className="w-full h-10 rounded-[4px] font-medium gap-2"
                    >
                      {submitting ? (
                        <>
                          <span className="size-4 rounded-full border-2 border-primary-foreground border-t-transparent animate-spin" />
                          <span>Sending Code...</span>
                        </>
                      ) : (
                        <>
                          <Mail className="size-4" />
                          <span>Send 6-Digit Sign-In Code</span>
                        </>
                      )}
                    </Button>
                  </form>
                </>
              ) : null}

              {mode === 'email-otp' && step === 'otp' ? (
                <>
                  <div className="space-y-1">
                    <h2 className="font-headline text-xl font-bold text-foreground">
                      Enter Sign-In Code
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Enter the 6-digit code sent to{' '}
                      <span className="font-mono font-medium text-foreground">
                        {challengeEmail}
                      </span>
                      .
                    </p>
                  </div>

                  {noticeMessage ? (
                    <div className="p-3 rounded-[4px] bg-status-info-bg border border-status-info/30 text-status-info-fg text-xs">
                      {noticeMessage}
                    </div>
                  ) : null}

                  {errorMessage ? (
                    <div
                      role="alert"
                      className="p-3 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs"
                    >
                      {errorMessage}
                    </div>
                  ) : null}

                  <form onSubmit={handleVerifyPasswordlessOtp} className="space-y-5">
                    <div className="space-y-2">
                      <Label className="text-xs font-medium">6-Digit Email OTP</Label>
                      <OtpDigitGroup
                        digits={otpDigits}
                        onChange={setOtpDigits}
                        disabled={submitting}
                        autoFocusFirst
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={submitting || otpCode.length !== OTP_LENGTH}
                      size="lg"
                      className="w-full h-10 rounded-[4px] font-medium gap-2"
                    >
                      {submitting ? (
                        <>
                          <span className="size-4 rounded-full border-2 border-primary-foreground border-t-transparent animate-spin" />
                          <span>Signing In...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="size-4" />
                          <span>Verify &amp; Sign In</span>
                        </>
                      )}
                    </Button>

                    <div className="flex items-center justify-between gap-3 pt-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setStep('credentials');
                          setChallengeId(null);
                          setResendCooldown(0);
                          setOtpDigits(Array(OTP_LENGTH).fill(''));
                          setErrorMessage(null);
                          setNoticeMessage(null);
                        }}
                        className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <ArrowLeft className="size-3.5" />
                        <span>Change email</span>
                      </button>

                      <button
                        type="button"
                        disabled={resendCooldown > 0 || resending}
                        onClick={() => void handleResendOtp()}
                        className="font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline tabular-nums cursor-pointer disabled:cursor-default"
                      >
                        {resending
                          ? 'Resending...'
                          : resendCooldown > 0
                            ? `Resend code in ${resendCooldown}s`
                            : 'Resend Code'}
                      </button>
                    </div>
                  </form>
                </>
              ) : null}

              {mode === 'forgot-password' ? (
                <>
                  <div className="space-y-1">
                    <h2 className="font-headline text-xl font-bold text-foreground">
                      Reset Password
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      We will send a password reset link to your registered work email.
                    </p>
                  </div>

                  {noticeMessage ? (
                    <div className="p-3 rounded-[4px] bg-status-success-bg border border-status-success/30 text-status-success-fg text-xs">
                      {noticeMessage}
                    </div>
                  ) : null}

                  {errorMessage ? (
                    <div
                      role="alert"
                      className="p-3 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs"
                    >
                      {errorMessage}
                    </div>
                  ) : null}

                  <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="erp-reset-email" className="text-xs font-medium">
                        Work Email
                      </Label>
                      <Input
                        id="erp-reset-email"
                        type="email"
                        autoComplete="email"
                        required
                        placeholder="you@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={submitting}
                        className="h-10 rounded-[4px]"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={submitting || resetSent}
                      size="lg"
                      className="w-full h-10 rounded-[4px] font-medium"
                    >
                      {submitting
                        ? 'Sending Reset Email...'
                        : resetSent
                          ? 'Reset Link Sent'
                          : 'Send Password Reset Link'}
                    </Button>
                  </form>
                </>
              ) : null}

              <div className="pt-4 border-t border-border space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  {mode === 'password-otp' ? (
                    <button
                      type="button"
                      onClick={() => switchMode('email-otp')}
                      className="text-primary font-medium hover:underline cursor-pointer"
                    >
                      Sign in with Email OTP only
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchMode('password-otp')}
                      className="text-primary font-medium hover:underline cursor-pointer"
                    >
                      Use Password + OTP sign-in
                    </button>
                  )}

                  {retryCookieSession ? (
                    <button
                      type="button"
                      disabled={checkingPortalSession}
                      onClick={() => void handleRetryPortalSession()}
                      className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <RefreshCw className="size-3" />
                      <span>
                        {checkingPortalSession ? 'Checking Portal...' : 'Use Active Portal Session'}
                      </span>
                    </button>
                  ) : null}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleOAuthPortalSignIn()}
                  disabled={ssoSubmitting}
                  className="w-full h-9 rounded-[4px] gap-2 text-xs"
                >
                  <Lock className="size-3.5" />
                  <span>
                    {ssoSubmitting ? 'Redirecting to Scace Auth...' : 'Sign in with Scace Auth SSO'}
                  </span>
                </Button>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto py-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>© 2026 Scace Inc. All rights reserved.</p>
        <p className="font-mono text-[11px]">Enterprise Resource Planning</p>
      </footer>
    </div>
  );
}
