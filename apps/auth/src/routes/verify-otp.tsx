import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";
import {
  clearPendingAuthFlow,
  completePendingOnboarding,
  detectClientDeviceLabel,
  extractRedirectSearchParam,
  formatAuthError,
  getBrowserSdk,
  loadPendingAuthFlow,
  resolveCurrentPortalOrigin,
  sanitizeEcommerceRedirectUrl,
  sanitizeRedirectUrl,
  type FormattedAuthError,
  type MeProfile,
  type PendingAuthFlow,
} from "../lib/api.js";
import { resolveHostCustomerPortalSlug } from "../lib/customer-server.js";

export const Route = createFileRoute("/verify-otp")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    email?: string;
    mode?: "sign-in" | "email-verification" | "forget-password";
    redirectTo?: string;
    next?: "create-organization";
    deliveryError?: string;
  } => ({
    email: typeof search.email === "string" ? search.email : undefined,
    mode:
      search.mode === "sign-in" ||
      search.mode === "email-verification" ||
      search.mode === "forget-password"
        ? search.mode
        : undefined,
    redirectTo: extractRedirectSearchParam(search),
    next: search.next === "create-organization" ? "create-organization" : undefined,
    deliveryError:
      typeof search.deliveryError === "string" &&
      search.deliveryError.trim().length > 0
        ? search.deliveryError.trim().slice(0, 400)
        : undefined,
  }),
  beforeLoad: async ({ search }) => {
    const hostSlug = await resolveHostCustomerPortalSlug();
    if (hostSlug) {
      const ecommerceRedirect = sanitizeEcommerceRedirectUrl(search.redirectTo);
      throw redirect({
        to: "/",
        search: {
          mode: "otp-verify",
          ...(ecommerceRedirect ? { redirectTo: ecommerceRedirect } : {}),
        },
      });
    }
  },
  head: () => ({
    meta: [{ title: "Two-Factor Verification — Scace Auth" }],
  }),
  component: VerifyOtpPage,
});

function VerifyOtpPage() {
  const search = Route.useSearch();
  const safeRedirectTo = sanitizeRedirectUrl(search.redirectTo);
  const navigate = useNavigate();

  const [pendingFlow, setPendingFlow] = useState<PendingAuthFlow | null>(null);
  const [email, setEmail] = useState(search.email ?? "");
  const [mode, setMode] = useState<"email-verification" | "sign-in">(
    search.mode === "sign-in" ? "sign-in" : "email-verification",
  );
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [trustBrowser, setTrustBrowser] = useState(true);
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [resendingLink, setResendingLink] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(() =>
    search.deliveryError
      ? {
          message: `Account created, but sending the verification email failed: ${search.deliveryError}`,
          needsEmailVerification: true,
        }
      : null,
  );
  const [deviceLabel, setDeviceLabel] = useState("Web Browser");

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const submitInFlightRef = useRef(false);

  useEffect(() => {
    setDeviceLabel(detectClientDeviceLabel());
    const stored = loadPendingAuthFlow();
    if (stored) {
      setPendingFlow(stored);
      if (!search.email && stored.email) {
        setEmail(stored.email);
      }
      if (!search.mode && (stored.mode === "sign-in" || stored.mode === "email-verification")) {
        setMode(stored.mode);
      }
    }
    inputRefs.current[0]?.focus();
  }, [search.email, search.mode]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const code = digits.join("");
  const targetEmail = email.trim().toLowerCase();
  const redirectTarget = safeRedirectTo ?? pendingFlow?.redirectTo;

  function handleDigitChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const existing = digits[index] ?? "";
      // Replacing a filled single slot by typing a new digit yields length 2 (old + new or new + old)
      if (cleaned.length === 2 && existing.length === 1) {
        const replacement = cleaned[0] === existing ? cleaned[1]! : cleaned[0]!;
        setDigits((prev) => {
          const next = [...prev];
          next[index] = replacement;
          return next;
        });
        if (index < 5) {
          inputRefs.current[index + 1]?.focus();
        }
        return;
      }

      const chars = cleaned.slice(0, 6).split("");
      setDigits(() =>
        Array.from({ length: 6 }, (_, i) => chars[i] ?? ""),
      );
      const focusIdx = Math.min(5, Math.max(0, chars.length - 1));
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });

    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    const chars = pasted.slice(0, 6).split("");
    setDigits(() =>
      Array.from({ length: 6 }, (_, idx) => chars[idx] ?? ""),
    );
    const focusIdx = Math.min(5, Math.max(0, chars.length - 1));
    inputRefs.current[focusIdx]?.focus();
  }

  async function handleResend() {
    if (!targetEmail) {
      setError({
        message: "Enter your work email address to resend a 6-digit OTP.",
        needsEmailVerification: false,
      });
      return;
    }

    setResending(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.sendVerificationOtp({
        email: targetEmail,
        type: mode,
      });
      setCooldown(30);
      setStatusMessage(`A new 6-digit code was sent to ${targetEmail}.`);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setResending(false);
    }
  }

  async function handleResendVerificationLink() {
    if (!targetEmail) {
      setError({
        message: "Enter your work email address to resend a verification link.",
        needsEmailVerification: false,
      });
      return;
    }

    setResendingLink(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      const portalOrigin = resolveCurrentPortalOrigin();
      const activeFlow = pendingFlow ?? loadPendingAuthFlow();
      const wantsCreateOrg =
        search.next === "create-organization" ||
        activeFlow?.nextStep === "create-organization";
      const callbackParams = new URLSearchParams();
      if (wantsCreateOrg) {
        callbackParams.set("next", "create-organization");
      }
      if (redirectTarget) {
        callbackParams.set("redirectTo", redirectTarget);
      }
      const suffix = callbackParams.toString()
        ? `?${callbackParams.toString()}`
        : "";

      await sdk.auth.sendVerificationEmail({
        email: targetEmail,
        callbackURL: `${portalOrigin}/callback${suffix}`,
      });
      setCooldown(30);
      setStatusMessage(
        `A verification email (link and 6-digit code) was sent to ${targetEmail}. Click the link in your inbox or enter your 6-digit code below.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setResendingLink(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    if (submitInFlightRef.current) {
      return;
    }
    setError(null);
    setStatusMessage(null);

    if (!targetEmail) {
      setError({
        message: "Account email is missing. Return to Sign In and try again.",
        needsEmailVerification: false,
      });
      return;
    }

    if (code.length !== 6) {
      setError({
        message: "Enter all 6 digits of your verification code.",
        needsEmailVerification: false,
      });
      return;
    }

    submitInFlightRef.current = true;
    setSubmitting(true);
    try {
      const sdk = getBrowserSdk();
      const activeFlow = pendingFlow ?? loadPendingAuthFlow();
      const wantsCreateOrg =
        search.next === "create-organization" ||
        activeFlow?.nextStep === "create-organization";

      if (mode === "sign-in") {
        await sdk.auth.signInWithEmailOtp(
          {
            email: targetEmail,
            otp: code,
          },
          { autoApplyToken: true },
        );
      } else {
        const res = await sdk.auth.verifyEmailOtp(
          {
            email: targetEmail,
            otp: code,
          },
          { autoApplyToken: true },
        );
        if (!res.token) {
          // Email verified; if no session token was returned, verify whether session exists
          const session = await sdk.auth.getSession().catch(() => null);
          if (!session?.user?.id) {
            await navigate({
              to: "/sign-in",
              search: {
                verified: "success",
                email: targetEmail,
                ...(wantsCreateOrg && !activeFlow?.pendingInvitationId
                  ? { next: "create-organization" as const }
                  : {}),
                ...(redirectTarget ? { redirectTo: redirectTarget } : {}),
              },
            });
            return;
          }
        }
      }

      const onboardingResult = await completePendingOnboarding(sdk, activeFlow);
      const acceptedOrCreated = Boolean(
        onboardingResult.acceptedInvitationOrgId || onboardingResult.createdOrgId,
      );
      clearPendingAuthFlow();

      if (wantsCreateOrg && !acceptedOrCreated) {
        await navigate({
          to: "/create-organization",
          search: {
            onboarding: "signup",
            ...(redirectTarget ? { redirectTo: redirectTarget } : {}),
          },
        });
        return;
      }

      if (mode === "email-verification" && !acceptedOrCreated) {
        const me = (await sdk.auth.me().catch(() => null)) as MeProfile | null;
        if (
          me &&
          me.organizations.length === 0 &&
          (me.pendingInvitations?.length ?? 0) === 0
        ) {
          await navigate({
            to: "/create-organization",
            search: {
              onboarding: "signup",
              ...(redirectTarget ? { redirectTo: redirectTarget } : {}),
            },
          });
          return;
        }
      }

      if (redirectTarget) {
        window.location.assign(redirectTarget);
        return;
      }

      await navigate({ to: "/workspaces", search: {} });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Two-Factor Verification"
      panelTitle="Verify it's you before entering the workspace."
      panelDescription="Email OTP verification protects financial ledgers, M-Pesa settlement settings, and production batch approvals."
      panelFooterLeft="EMAIL OTP · MFA · SESSION GUARD"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Account
            </span>
            <span className="font-mono text-mono-sm text-light-on-primary truncate">
              {targetEmail || "Not specified"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Verification Channel
            </span>
            <span className="font-body text-body-sm text-light-on-primary">
              {mode === "sign-in" ? "Sign-In Email OTP" : "Email Verification OTP"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Device
            </span>
            <span className="font-body text-body-sm text-light-on-primary">
              {deviceLabel}
            </span>
          </div>
        </div>
      }
      topBar={
        <Link
          to="/sign-in"
          className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container inline-flex items-center gap-1.5 transition-colors duration-100"
        >
          <span
            className="material-symbols-outlined text-[16px]"
            aria-hidden="true"
          >
            arrow_back
          </span>
          <span className="font-label text-label-md">Use Another Account</span>
        </Link>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <span className="font-label text-label-sm">
            6-Digit Email OTP Supported
          </span>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          {mode === "email-verification" ? "Verify your email" : "Enter 6-digit code"}
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
          {mode === "email-verification" ? (
            <>
              Enter the 6-digit verification code or click the verification link sent to{" "}
              <span className="font-mono text-light-on-surface whitespace-nowrap">
                {targetEmail || "your work email"}
              </span>
              .
            </>
          ) : (
            <>
              Enter the 6-digit verification code sent to{" "}
              <span className="font-mono text-light-on-surface whitespace-nowrap">
                {targetEmail || "your work email"}
              </span>
              .
            </>
          )}
        </p>
      </div>

      {statusMessage ? (
        <AuthStatusBanner
          tone="info"
          icon="mark_email_read"
          message={statusMessage}
        />
      ) : null}

      <AuthErrorAlert error={error} />

      <form onSubmit={handleVerify} className="flex flex-col gap-gutter-md">
        {!search.email && !pendingFlow?.email ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="otp-account-email"
              className="font-label text-label-md text-light-on-surface"
            >
              Work Email
            </label>
            <input
              id="otp-account-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="marcus.vance@Scace.co.ke"
              required
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
            />
          </div>
        ) : null}

        <div className="grid grid-cols-6 gap-2.5">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={6}
              value={digit}
              onChange={(e) => handleDigitChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={handlePaste}
              aria-label={`Digit ${index + 1}`}
              className={`h-12 text-center font-headline text-headline-md rounded border tabular-nums focus:outline-none transition-colors duration-100 ${
                digit
                  ? "border-light-primary bg-light-surface-container-lowest text-light-on-surface"
                  : "border-light-outline-variant bg-light-surface-container-low text-light-on-surface focus:border-light-primary focus:bg-light-surface-container-lowest"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between py-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={trustBrowser}
              onChange={(e) => setTrustBrowser(e.target.checked)}
              className="rounded border-light-outline-variant text-light-primary focus:ring-0"
            />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Trust this browser for 30 days
            </span>
          </label>
          <button
            type="button"
            disabled={cooldown > 0 || resending}
            onClick={() => void handleResend()}
            className="font-label text-label-sm text-light-primary hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
          >
            {resending
              ? "Sending..."
              : cooldown > 0
                ? `Resend Code (${cooldown}s)`
                : "Resend Code"}
          </button>
        </div>

        <button
          type="submit"
          disabled={submitting || code.length !== 6}
          className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
        >
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            verified_user
          </span>
          <span className="font-label text-label-lg">
            {submitting ? "Verifying Code..." : "Verify & Continue"}
          </span>
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-2">
        {mode === "email-verification" ? (
          <button
            type="button"
            disabled={cooldown > 0 || resendingLink}
            onClick={() => void handleResendVerificationLink()}
            className="font-label text-label-md text-light-primary hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
          >
            {resendingLink ? "Sending link..." : "Resend verification link"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            const nextMode =
              mode === "sign-in" ? "email-verification" : "sign-in";
            setMode(nextMode);
            setStatusMessage(
              nextMode === "sign-in"
                ? "Switched to passwordless Sign-In OTP mode. Click Resend Code if needed."
                : "Switched to Email Verification OTP mode.",
            );
          }}
          className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
        >
          {mode === "sign-in"
            ? "Switch to email verification code"
            : "Use sign-in Email OTP instead"}
        </button>
      </div>
    </AuthSplitLayout>
  );
}
