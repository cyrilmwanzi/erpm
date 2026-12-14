import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";
import {
  clearPendingAuthFlow,
  completePendingOnboarding,
  extractRedirectSearchParam,
  formatAuthError,
  getBrowserSdk,
  loadPendingAuthFlow,
  resolveCurrentPortalOrigin,
  sanitizeEcommerceRedirectUrl,
  sanitizeRedirectUrl,
  savePendingAuthFlow,
  type FormattedAuthError,
  type MeProfile,
} from "../lib/api.js";
import { resolveHostCustomerPortalSlug } from "../lib/customer-server.js";

export const Route = createFileRoute("/verify-email")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    token?: string;
    callbackURL?: string;
    next?: "create-organization";
    email?: string;
    error?: string;
    error_description?: string;
  } => ({
    token:
      typeof search.token === "string" && search.token.trim().length > 0
        ? search.token.trim()
        : undefined,
    callbackURL: extractRedirectSearchParam(search),
    next:
      search.next === "create-organization"
        ? "create-organization"
        : undefined,
    email:
      typeof search.email === "string" && search.email.trim().length > 0
        ? search.email.trim()
        : undefined,
    error:
      typeof search.error === "string" && search.error.trim().length > 0
        ? search.error.trim().slice(0, 200)
        : undefined,
    error_description:
      typeof search.error_description === "string" &&
      search.error_description.trim().length > 0
        ? search.error_description.trim().slice(0, 500)
        : undefined,
  }),
  beforeLoad: async ({ search }) => {
    const hostSlug = await resolveHostCustomerPortalSlug();
    if (hostSlug) {
      const ecommerceRedirect = sanitizeEcommerceRedirectUrl(search.callbackURL);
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
    meta: [{ title: "Verify Email — Scace Auth" }],
  }),
  component: VerifyEmailPage,
});

function formatVerificationQueryError(
  errorCode: string,
  description?: string,
): FormattedAuthError {
  if (description) {
    return {
      message: description,
      code: errorCode,
      needsEmailVerification: true,
    };
  }
  const normalized = errorCode.toLowerCase();
  if (normalized === "token_expired") {
    return {
      message:
        "This verification link has expired. Request a new verification link or 6-digit code below.",
      code: errorCode,
      needsEmailVerification: true,
    };
  }
  if (normalized === "invalid_token") {
    return {
      message:
        "This verification link is invalid or has already been used. Try signing in or request a new verification link below.",
      code: errorCode,
      needsEmailVerification: true,
    };
  }
  return {
    message: `Email verification failed (${errorCode}). Request a new link or 6-digit code below.`,
    code: errorCode,
    needsEmailVerification: true,
  };
}

function resolveCallbackDestination(rawCallback: string | undefined): {
  nextStep?: "create-organization";
  effectiveRedirect?: string;
} {
  const safeCallback = sanitizeRedirectUrl(rawCallback);
  if (!safeCallback) {
    return {};
  }

  try {
    const parsed = safeCallback.startsWith("/")
      ? new URL(safeCallback, "https://auth.scace.local")
      : new URL(safeCallback);

    if (
      parsed.pathname === "/callback" ||
      parsed.pathname === "/auth/callback"
    ) {
      const innerNext =
        parsed.searchParams.get("next") === "create-organization"
          ? "create-organization"
          : undefined;
      const innerRedirect = sanitizeRedirectUrl(
        parsed.searchParams.get("redirectTo") ??
          parsed.searchParams.get("callbackURL") ??
          undefined,
      );
      return {
        nextStep: innerNext,
        effectiveRedirect: innerRedirect,
      };
    }
  } catch {
    // Fallback to raw safeCallback
  }

  return { effectiveRedirect: safeCallback };
}

function VerifyEmailPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const [statusMessage, setStatusMessage] = useState(
    "Validating your verification link and activating your session...",
  );
  const [resendEmail, setResendEmail] = useState(search.email ?? "");
  const [resendingLink, setResendingLink] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(() => {
    if (search.error) {
      return formatVerificationQueryError(search.error, search.error_description);
    }
    if (!search.token) {
      return {
        message:
          "No verification token was found in this link. Enter your email below to request a new verification link or 6-digit code.",
        code: "MISSING_TOKEN",
        needsEmailVerification: true,
      };
    }
    return null;
  });

  useEffect(() => {
    const stored = loadPendingAuthFlow();
    if (!search.email && stored?.email) {
      setResendEmail(stored.email);
    }
  }, [search.email]);

  useEffect(() => {
    if (search.error || !search.token) {
      return;
    }

    let cancelled = false;

    async function verifyFromLink(token: string) {
      const sdk = getBrowserSdk();
      const pendingFlow = loadPendingAuthFlow();
      const callbackResolution = resolveCallbackDestination(
        search.callbackURL ?? pendingFlow?.redirectTo,
      );
      const wantsCreateOrg =
        search.next === "create-organization" ||
        callbackResolution.nextStep === "create-organization" ||
        pendingFlow?.nextStep === "create-organization";
      const effectiveRedirect = callbackResolution.effectiveRedirect;

      try {
        await sdk.auth.verifyEmail({ token });
        if (cancelled) return;

        setStatusMessage("Email verified. Checking your workspace session...");

        const session = (await sdk.auth.getSession().catch(() => null)) as {
          user?: { id?: string; emailVerified?: boolean };
        } | null;

        if (cancelled) return;

        if (!session?.user?.id) {
          clearPendingAuthFlow();
          await navigate({
            to: "/sign-in",
            search: {
              verified: "success",
              ...(wantsCreateOrg ? { next: "create-organization" as const } : {}),
              ...(effectiveRedirect ? { redirectTo: effectiveRedirect } : {}),
              ...(search.email ? { email: search.email } : {}),
            },
          });
          return;
        }

        let acceptedOrCreated = false;
        if (pendingFlow) {
          setStatusMessage("Email verified. Finalizing your workspace onboarding...");
          try {
            const onboarding = await completePendingOnboarding(sdk, pendingFlow);
            acceptedOrCreated = Boolean(
              onboarding.acceptedInvitationOrgId || onboarding.createdOrgId,
            );
            clearPendingAuthFlow();
          } catch {
            // Non-fatal: workspaces route surfaces pending invites
          }
        }

        if (cancelled) return;

        if (wantsCreateOrg && !acceptedOrCreated) {
          await navigate({
            to: "/create-organization",
            search: {
              onboarding: "signup",
              ...(effectiveRedirect ? { redirectTo: effectiveRedirect } : {}),
            },
          });
          return;
        }

        if (!acceptedOrCreated) {
          const me = (await sdk.auth.me().catch(() => null)) as MeProfile | null;
          if (cancelled) return;
          if (
            me &&
            me.organizations.length === 0 &&
            (me.pendingInvitations?.length ?? 0) === 0
          ) {
            await navigate({
              to: "/create-organization",
              search: {
                onboarding: "signup",
                ...(effectiveRedirect ? { redirectTo: effectiveRedirect } : {}),
              },
            });
            return;
          }
        }

        if (effectiveRedirect) {
          setStatusMessage("Email verified. Redirecting to your workspace...");
          window.location.assign(effectiveRedirect);
          return;
        }

        await navigate({ to: "/workspaces", search: {} });
      } catch (err) {
        if (!cancelled) {
          setError(formatAuthError(err));
        }
      }
    }

    void verifyFromLink(search.token);

    return () => {
      cancelled = true;
    };
  }, [navigate, search.callbackURL, search.email, search.error, search.next, search.token]);

  async function handleResendLink(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = resendEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setError({
        message: "Enter your work email address to resend a verification link.",
        needsEmailVerification: true,
      });
      return;
    }

    setResendingLink(true);
    setResendNotice(null);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      const portalOrigin = resolveCurrentPortalOrigin();
      const { nextStep, effectiveRedirect } = resolveCallbackDestination(
        search.callbackURL,
      );
      const callbackParams = new URLSearchParams();
      if (search.next === "create-organization" || nextStep === "create-organization") {
        callbackParams.set("next", "create-organization");
      }
      if (effectiveRedirect) {
        callbackParams.set("redirectTo", effectiveRedirect);
      }
      const callbackSuffix = callbackParams.toString()
        ? `?${callbackParams.toString()}`
        : "";

      await sdk.auth.sendVerificationEmail({
        email: cleanEmail,
        callbackURL: `${portalOrigin}/callback${callbackSuffix}`,
      });
      setResendNotice(
        `If an unverified account exists for ${cleanEmail}, a new verification email (link and 6-digit code) has been sent.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setResendingLink(false);
    }
  }

  async function handleSendOtpInstead() {
    const cleanEmail = resendEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setError({
        message: "Enter your work email address to send a 6-digit verification code.",
        needsEmailVerification: true,
      });
      return;
    }

    setSendingOtp(true);
    setResendNotice(null);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      const { nextStep, effectiveRedirect } = resolveCallbackDestination(
        search.callbackURL,
      );
      const preservedNext =
        search.next === "create-organization" || nextStep === "create-organization"
          ? "create-organization"
          : undefined;

      await sdk.auth.sendVerificationOtp({
        email: cleanEmail,
        type: "email-verification",
      });
      savePendingAuthFlow({
        email: cleanEmail,
        mode: "email-verification",
        redirectTo: effectiveRedirect,
        nextStep: preservedNext,
      });
      await navigate({
        to: "/verify-otp",
        search: {
          email: cleanEmail,
          mode: "email-verification",
          ...(effectiveRedirect ? { redirectTo: effectiveRedirect } : {}),
          ...(preservedNext ? { next: preservedNext } : {}),
        },
      });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSendingOtp(false);
    }
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Email Verification"
      panelTitle="Confirming your Scace identity."
      panelDescription="Verifying your email unlocks workspace creation, team invitations, and full ERP, POS, and Production access."
      panelFooterLeft="EMAIL LINK · 6-DIGIT OTP"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-3">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              mark_email_read
            </span>
            <p className="font-label text-label-lg text-light-on-primary">
              Verification Link Check
            </p>
          </div>
          <p className="font-body text-body-sm text-light-on-primary-container">
            You can always verify your email using either the clickable link or the 6-digit verification code sent to your inbox.
          </p>
        </div>
      }
      topBar={
        <Link
          to="/sign-in"
          className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
        >
          Back to Sign In
        </Link>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <Link
            to="/verify-otp"
            className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
          >
            Have a 6-digit code?
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          {error ? "Email verification incomplete" : "Verifying your email..."}
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          {error
            ? "Request a fresh verification link or verify with a 6-digit code."
            : statusMessage}
        </p>
      </div>

      {resendNotice ? (
        <AuthStatusBanner
          tone="success"
          icon="mark_email_read"
          message={resendNotice}
        />
      ) : null}

      {error ? (
        <>
          <AuthErrorAlert error={error} />
          <form onSubmit={handleResendLink} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="verify-resend-email"
                className="font-label text-label-md text-light-on-surface"
              >
                Work Email
              </label>
              <input
                id="verify-resend-email"
                type="email"
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="name@company.co.ke"
                required
                className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={resendingLink}
              className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                send
              </span>
              {resendingLink ? "Sending Link..." : "Resend Verification Link"}
            </button>

            <button
              type="button"
              disabled={sendingOtp}
              onClick={() => void handleSendOtpInstead()}
              className="w-full py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container disabled:opacity-60 font-label text-label-md transition-colors duration-100 cursor-pointer"
            >
              {sendingOtp
                ? "Sending 6-Digit Code..."
                : "Verify with 6-Digit OTP Instead"}
            </button>
          </form>
        </>
      ) : (
        <AuthStatusBanner
          tone="info"
          icon="sync"
          message={statusMessage}
        />
      )}
    </AuthSplitLayout>
  );
}
