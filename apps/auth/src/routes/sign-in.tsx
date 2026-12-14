import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import {
  browserSupportsWebAuthn,
  startAuthentication,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { useEffect, useState, type FormEvent } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
  PasswordField,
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
  type PendingAuthFlow,
} from "../lib/api.js";
import { resolveHostCustomerPortalSlug } from "../lib/customer-server.js";

interface PublicSsoProvider {
  providerKey: string;
  providerType: string;
  displayName: string;
  scope: string;
  organizationId: string | null;
  authUrlEndpoint: string;
  callbackUrl: string;
}

export const Route = createFileRoute("/sign-in")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    redirectTo?: string;
    state?: string;
    reset?: "success";
    verified?: "success";
    email?: string;
    next?: "create-organization";
    error?: string;
    error_description?: string;
  } => ({
    redirectTo: extractRedirectSearchParam(search),
    state:
      typeof search.state === "string" && search.state.trim().length > 0
        ? search.state.trim().slice(0, 512)
        : undefined,
    reset: search.reset === "success" ? "success" : undefined,
    verified: search.verified === "success" ? "success" : undefined,
    email: typeof search.email === "string" ? search.email : undefined,
    next: search.next === "create-organization" ? "create-organization" : undefined,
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
      const ecommerceRedirect = sanitizeEcommerceRedirectUrl(search.redirectTo);
      throw redirect({
        to: "/",
        search: {
          mode: "sign-in",
          ...(ecommerceRedirect ? { redirectTo: ecommerceRedirect } : {}),
          ...(search.state ? { state: search.state } : {}),
        },
      });
    }
  },
  head: () => ({
    meta: [{ title: "Sign In — Scace Auth" }],
  }),
  component: SignInPage,
});

function SignInPage() {
  const search = Route.useSearch();
  const safeRedirectTo = sanitizeRedirectUrl(search.redirectTo);
  const navigate = useNavigate();

  const [email, setEmail] = useState(search.email ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [passkeySigningIn, setPasskeySigningIn] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [sendingVerificationLink, setSendingVerificationLink] = useState(false);
  const [verificationLinkNotice, setVerificationLinkNotice] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<FormattedAuthError | null>(() =>
    search.error
      ? {
          message:
            search.error_description ||
            `Authentication failed (${search.error}). Please try again.`,
          code: search.error,
          needsEmailVerification: false,
        }
      : null,
  );

  const [ssoOpen, setSsoOpen] = useState(false);
  const [ssoLookupInput, setSsoLookupInput] = useState("");
  const [ssoLoading, setSsoLoading] = useState(false);
  const [ssoProviders, setSsoProviders] = useState<PublicSsoProvider[]>([]);
  const [ssoFetched, setSsoFetched] = useState(false);
  const [ssoError, setSsoError] = useState<FormattedAuthError | null>(null);

  async function navigateAfterAuth(
    sdk: ReturnType<typeof getBrowserSdk>,
    pendingFlow: PendingAuthFlow | null,
    effectiveRedirect?: string,
  ) {
    let acceptedOrCreated = false;
    if (pendingFlow) {
      try {
        const onboarding = await completePendingOnboarding(sdk, pendingFlow);
        acceptedOrCreated = Boolean(
          onboarding.acceptedInvitationOrgId || onboarding.createdOrgId,
        );
        clearPendingAuthFlow();
      } catch {
        // Non-fatal if invite was already accepted or invalid; workspaces handles pending invites
      }
    }

    const wantsCreateOrg =
      search.next === "create-organization" ||
      pendingFlow?.nextStep === "create-organization";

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
      window.location.assign(effectiveRedirect);
      return;
    }

    await navigate({
      to: "/workspaces",
      search: {},
    });
  }

  useEffect(() => {
    let cancelled = false;
    const sdk = getBrowserSdk();
    sdk.auth
      .getSession()
      .then(async (session: { user?: { id?: string } } | null) => {
        if (cancelled || !session?.user?.id) return;
        const pendingFlow = loadPendingAuthFlow();
        const effectiveRedirect = safeRedirectTo ?? pendingFlow?.redirectTo;
        await navigateAfterAuth(sdk, pendingFlow, effectiveRedirect);
      })
      .catch(() => {
        // Ignore anonymous session check failure
      });
    return () => {
      cancelled = true;
    };
  }, [navigate, safeRedirectTo, search.next]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setVerificationLinkNotice(null);
    setSubmitting(true);

    try {
      const sdk = getBrowserSdk();
      const portalOrigin = resolveCurrentPortalOrigin();
      const emailCallbackUrl = safeRedirectTo
        ? `${portalOrigin}/callback?redirectTo=${encodeURIComponent(safeRedirectTo)}`
        : `${portalOrigin}/callback`;
      await sdk.auth.signInWithEmail(
        {
          email: email.trim(),
          password,
          rememberMe,
          callbackURL: emailCallbackUrl,
        },
        { autoApplyToken: true },
      );

      const pendingFlow = loadPendingAuthFlow();
      const effectiveRedirect = safeRedirectTo ?? pendingFlow?.redirectTo;

      await navigateAfterAuth(sdk, pendingFlow, effectiveRedirect);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStartEmailOtp(type: "email-verification" | "sign-in") {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError({
        message: "Enter your work email address first to receive a verification code.",
        needsEmailVerification: false,
      });
      return;
    }

    setSendingOtp(true);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      const existingFlow = loadPendingAuthFlow();
      const preservedNextStep =
        search.next === "create-organization"
          ? "create-organization"
          : existingFlow?.nextStep;

      await sdk.auth.sendVerificationOtp({
        email: cleanEmail,
        type,
      });
      savePendingAuthFlow({
        email: cleanEmail,
        mode: type,
        redirectTo: safeRedirectTo ?? existingFlow?.redirectTo,
        nextStep: preservedNextStep,
        rememberMe,
      });
      await navigate({
        to: "/verify-otp",
        search: {
          email: cleanEmail,
          mode: type,
          redirectTo: safeRedirectTo ?? existingFlow?.redirectTo,
          ...(preservedNextStep === "create-organization"
            ? { next: "create-organization" as const }
            : {}),
        },
      });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleResendVerificationLink() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError({
        message: "Enter your work email address first to receive a verification link.",
        needsEmailVerification: false,
      });
      return;
    }

    setSendingVerificationLink(true);
    setVerificationLinkNotice(null);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      const portalOrigin = resolveCurrentPortalOrigin();
      const existingFlow = loadPendingAuthFlow();
      const preservedNextStep =
        search.next === "create-organization"
          ? "create-organization"
          : existingFlow?.nextStep;
      const effectiveRedirect = safeRedirectTo ?? existingFlow?.redirectTo;

      const callbackParams = new URLSearchParams();
      if (preservedNextStep === "create-organization") {
        callbackParams.set("next", "create-organization");
      }
      if (effectiveRedirect) {
        callbackParams.set("redirectTo", effectiveRedirect);
      }
      const suffix = callbackParams.toString()
        ? `?${callbackParams.toString()}`
        : "";

      await sdk.auth.sendVerificationEmail({
        email: cleanEmail,
        callbackURL: `${portalOrigin}/callback${suffix}`,
      });
      setVerificationLinkNotice(
        `Verification email (link and 6-digit code) sent to ${cleanEmail}. Check your inbox to verify your email.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSendingVerificationLink(false);
    }
  }

  async function handlePasskeySignIn() {
    setError(null);
    if (!browserSupportsWebAuthn()) {
      setError({
        message:
          "Passkeys are not supported in this browser. Sign in with your email password or 6-digit Email OTP instead.",
        needsEmailVerification: false,
      });
      return;
    }

    setPasskeySigningIn(true);
    try {
      const sdk = getBrowserSdk();
      const authOptions = await sdk.auth.generatePasskeyAuthenticationOptions();
      const credential = await startAuthentication({
        optionsJSON: authOptions as unknown as PublicKeyCredentialRequestOptionsJSON,
      });
      await sdk.auth.verifyPasskeyAuthentication(
        {
          response: credential as unknown as Record<string, unknown>,
        },
        { autoApplyToken: true },
      );

      const pendingFlow = loadPendingAuthFlow();
      const effectiveRedirect = safeRedirectTo ?? pendingFlow?.redirectTo;

      await navigateAfterAuth(sdk, pendingFlow, effectiveRedirect);
    } catch (err) {
      if (
        err instanceof Error &&
        (err.name === "NotAllowedError" || err.name === "AbortError")
      ) {
        setError({
          message:
            "Passkey sign-in was cancelled or timed out. Try again or sign in with Email / OTP.",
          needsEmailVerification: false,
        });
      } else {
        setError(formatAuthError(err));
      }
    } finally {
      setPasskeySigningIn(false);
    }
  }

  async function handleDiscoverSso(e?: FormEvent) {
    e?.preventDefault();
    setSsoLoading(true);
    setSsoError(null);
    try {
      const sdk = getBrowserSdk();
      const raw = ssoLookupInput.trim() || email.trim();
      const emailDomain = raw.includes("@") ? raw.split("@")[1] : undefined;
      const orgSlug =
        raw && !raw.includes("@") ? raw.toLowerCase().replace(/\s+/g, "-") : undefined;

      const res = await sdk.auth.sso.listPublicProviders({
        ...(emailDomain ? { emailDomain } : {}),
        ...(orgSlug ? { orgSlug } : {}),
      });
      setSsoProviders(res.providers ?? []);
      setSsoFetched(true);
    } catch (err) {
      setSsoError(formatAuthError(err));
    } finally {
      setSsoLoading(false);
    }
  }

  async function handleStartSsoProvider(provider: PublicSsoProvider) {
    setSsoError(null);
    try {
      const sdk = getBrowserSdk();
      const portalOrigin = resolveCurrentPortalOrigin();
      const redirectAfter = safeRedirectTo
        ? `${portalOrigin}/callback?redirectTo=${encodeURIComponent(safeRedirectTo)}`
        : `${portalOrigin}/callback`;
      const res = await sdk.auth.sso.getAuthorizationUrl(provider.providerKey, {
        ...(provider.organizationId ? { organizationId: provider.organizationId } : {}),
        mode: "redirect",
        redirectAfter,
      });
      if (res.url) {
        window.location.assign(res.url);
      }
    } catch (err) {
      setSsoError(formatAuthError(err));
    }
  }

  async function handleSocialProvider(provider: "google" | "microsoft" | "github") {
    setSsoError(null);
    try {
      const sdk = getBrowserSdk();
      const portalOrigin = resolveCurrentPortalOrigin();
      const callbackQuery = new URLSearchParams();
      if (safeRedirectTo) {
        callbackQuery.set("redirectTo", safeRedirectTo);
      }
      if (search.next) {
        callbackQuery.set("next", search.next);
      }
      const querySuffix = callbackQuery.toString() ? `?${callbackQuery.toString()}` : "";
      const callbackURL = `${portalOrigin}/callback${querySuffix}`;
      const errorCallbackURL = `${portalOrigin}/callback${querySuffix}`;
      const res = await sdk.auth.signInSocial({
        provider,
        callbackURL,
        errorCallbackURL,
      });
      if (res.url) {
        window.location.assign(res.url);
      }
    } catch (err) {
      setSsoError(formatAuthError(err));
    }
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Identity & Access"
      panelTitle="One sign-in for your entire operations suite."
      panelDescription="Centralized authentication, role-based permissions, and branch session controls across ERP, POS, and Production."
      panelFooterLeft="SSO · SAML 2.0 · MFA"
      panelBody={
        <div className="flex flex-col gap-gutter-sm pt-2">
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              apps
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                Vektor ERP
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Inventory, procurement, HR &amp; ledger
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              point_of_sale
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                Scace POS
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Counter sales, M-Pesa &amp; branch receiving
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              precision_manufacturing
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                Vektor Production
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                BOMs, live batches &amp; quality control
              </p>
            </div>
          </div>
        </div>
      }
      topBar={
        <>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            New to Scace?
          </span>
          <Link
            to="/sign-up"
            search={safeRedirectTo ? { redirectTo: safeRedirectTo } : {}}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            <span className="font-label text-label-md">Create Account</span>
          </Link>
        </>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <div className="flex items-center gap-gutter-md">
            <Link
              to="/mcp"
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
            >
              Authenticate MCP Agent
            </Link>
            <Link
              to="/accept-invite"
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
            >
              Have an invite code?
            </Link>
            <span className="font-body text-body-sm whitespace-nowrap shrink-0">
              Security &amp; Privacy
            </span>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Sign in to Scace
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Enter your work credentials to continue to your workspace.
        </p>
      </div>

      {search.reset === "success" ? (
        <AuthStatusBanner
          tone="success"
          icon="check_circle"
          message="Your password has been updated. Sign in with your new credentials."
        />
      ) : null}

      {search.verified === "success" ? (
        <AuthStatusBanner
          tone="success"
          icon="verified_user"
          message={
            search.next === "create-organization"
              ? "Your email is verified. Sign in to create your organization."
              : "Your email is verified. Sign in to continue to your workspace."
          }
        />
      ) : null}

      {verificationLinkNotice ? (
        <AuthStatusBanner
          tone="success"
          icon="mark_email_read"
          message={verificationLinkNotice}
        />
      ) : null}

      <AuthErrorAlert
        error={error}
        action={
          error?.needsEmailVerification ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={sendingOtp || sendingVerificationLink}
                onClick={() => void handleStartEmailOtp("email-verification")}
                className="inline-flex items-center gap-1.5 font-label text-label-sm underline hover:opacity-80 disabled:opacity-50 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  pin
                </span>
                {sendingOtp
                  ? "Sending verification code..."
                  : "Verify with 6-digit OTP"}
              </button>
              <button
                type="button"
                disabled={sendingOtp || sendingVerificationLink}
                onClick={() => void handleResendVerificationLink()}
                className="inline-flex items-center gap-1.5 font-label text-label-sm underline hover:opacity-80 disabled:opacity-50 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  mark_email_read
                </span>
                {sendingVerificationLink
                  ? "Sending verification link..."
                  : "Resend verification link"}
              </button>
            </div>
          ) : null
        }
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="signin-email"
            className="font-label text-label-md text-light-on-surface"
          >
            Work Email
          </label>
          <input
            id="signin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.co.ke"
            autoComplete="email"
            required
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none transition-colors duration-100"
          />
        </div>

        <PasswordField
          id="signin-password"
          label="Password"
          value={password}
          onChange={setPassword}
          placeholder="••••••••••••"
          autoComplete="current-password"
          showPassword={showPassword}
          onToggleShow={() => setShowPassword((prev) => !prev)}
          labelRight={
            <Link
              to="/forgot-password"
              search={email.trim() ? { email: email.trim() } : {}}
              className="font-label text-label-sm text-light-primary hover:underline"
            >
              Forgot password?
            </Link>
          }
        />

        <div className="flex items-center justify-between py-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-light-outline-variant text-light-primary focus:ring-0"
            />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Keep this device trusted for 30 days
            </span>
          </label>
          <button
            type="button"
            disabled={sendingOtp}
            onClick={() => void handleStartEmailOtp("sign-in")}
            className="font-label text-label-sm text-light-primary hover:underline disabled:opacity-50"
          >
            {sendingOtp ? "Sending..." : "Use Email OTP"}
          </button>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
        >
          <span className="font-label text-label-lg">
            {submitting ? "Signing In..." : "Sign In to Workspace"}
          </span>
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </button>
      </form>

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-light-outline-variant" />
        <span className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
          Or continue with
        </span>
        <div className="h-px flex-1 bg-light-outline-variant" />
      </div>

      <div className="flex flex-col gap-gutter-sm">
        <button
          type="button"
          disabled={passkeySigningIn}
          onClick={() => void handlePasskeySignIn()}
          className="w-full py-2 px-3 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container disabled:opacity-60 flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
        >
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            passkey
          </span>
          <span className="font-label text-label-md">
            {passkeySigningIn ? "Waiting for Passkey..." : "Sign in with Passkey"}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              const next = !ssoOpen;
              setSsoOpen(next);
              if (next && !ssoFetched) {
                void handleDiscoverSso();
              }
            }}
            className="py-2 px-3 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              domain
            </span>
            <span className="font-label text-label-md">Enterprise SSO</span>
          </button>
          <Link
            to="/oauth/device"
            className="py-2 px-3 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container flex items-center justify-center gap-2 transition-colors duration-100"
          >
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              dialpad
            </span>
            <span className="font-label text-label-md">POS Terminal PIN</span>
          </Link>
        </div>
      </div>

      {ssoOpen ? (
        <div className="p-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-title text-title-md text-light-on-surface">
                Enterprise SSO &amp; Identity Providers
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Lookup your organization domain or workspace slug.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSsoOpen(false)}
              className="text-light-on-surface-variant hover:text-light-on-surface p-1"
              aria-label="Close SSO panel"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <form onSubmit={handleDiscoverSso} className="flex gap-2">
            <input
              type="text"
              value={ssoLookupInput}
              onChange={(e) => setSsoLookupInput(e.target.value)}
              placeholder="Work email or org slug (e.g. vektor-ops)"
              className="flex-1 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            />
            <button
              type="submit"
              disabled={ssoLoading}
              className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {ssoLoading ? "Checking..." : "Find SSO"}
            </button>
          </form>

          <AuthErrorAlert error={ssoError} />

          {ssoProviders.length > 0 ? (
            <div className="flex flex-col gap-2">
              {ssoProviders.map((provider) => (
                <button
                  key={`${provider.organizationId ?? "platform"}-${provider.providerKey}`}
                  type="button"
                  onClick={() => void handleStartSsoProvider(provider)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <p className="font-label text-label-md text-light-on-surface">
                      {provider.displayName}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {provider.scope
                        ? `${provider.scope} · ${provider.providerType}`
                        : provider.providerType}
                    </p>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    open_in_new
                  </span>
                </button>
              ))}
            </div>
          ) : ssoFetched && !ssoLoading ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">
              No custom OIDC/Entra SSO providers matched. You can sign in with work credentials, Email OTP, or standard OAuth below:
            </p>
          ) : null}

          <div className="grid grid-cols-3 gap-2">
            {(["google", "microsoft", "github"] as const).map((provider) => (
              <button
                key={provider}
                type="button"
                onClick={() => void handleSocialProvider(provider)}
                className="py-1.5 px-2 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-on-surface capitalize cursor-pointer"
              >
                {provider}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </AuthSplitLayout>
  );
}
