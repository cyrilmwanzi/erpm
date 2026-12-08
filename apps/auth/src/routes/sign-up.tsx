import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { usePostHog } from "@posthog/react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  PasswordField,
} from "../components/AuthLayout.js";
import {
  clearPendingAuthFlow,
  formatAuthError,
  getBrowserSdk,
  posthogEnabled,
  sanitizeEcommerceRedirectUrl,
  sanitizeRedirectUrl,
  savePendingAuthFlow,
  type FormattedAuthError,
} from "../lib/api.js";
import { resolveHostCustomerPortalSlug } from "../lib/customer-server.js";

export const Route = createFileRoute("/sign-up")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { redirectTo?: string; state?: string } => ({
    redirectTo:
      typeof search.redirectTo === "string" &&
      search.redirectTo.trim().length > 0 &&
      search.redirectTo.trim().length <= 2048
        ? search.redirectTo.trim()
        : undefined,
    state:
      typeof search.state === "string" && search.state.trim().length > 0
        ? search.state.trim().slice(0, 512)
        : undefined,
  }),
  beforeLoad: async ({ search }) => {
    const hostSlug = await resolveHostCustomerPortalSlug();
    if (hostSlug) {
      const ecommerceRedirect = sanitizeEcommerceRedirectUrl(search.redirectTo);
      throw redirect({
        to: "/",
        search: {
          mode: "sign-up",
          ...(ecommerceRedirect ? { redirectTo: ecommerceRedirect } : {}),
          ...(search.state ? { state: search.state } : {}),
        },
      });
    }
  },
  head: () => ({
    meta: [{ title: "Create Account — Scace Auth" }],
  }),
  component: SignUpPage,
});

function SignUpPage() {
  const search = Route.useSearch();
  const safeRedirectTo = sanitizeRedirectUrl(search.redirectTo);
  const navigate = useNavigate();
  const posthog = usePostHog();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  const passwordHasSymbolOrNumber = /[\d\W_]/.test(password);
  const passwordValid = password.length >= 12 && passwordHasSymbolOrNumber;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!passwordValid) {
      setError({
        message:
          "Password must be at least 12 characters and include a number or symbol.",
        needsEmailVerification: false,
      });
      return;
    }

    setSubmitting(true);
    const cleanEmail = email.trim().toLowerCase();

    try {
      const sdk = getBrowserSdk();
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const postSignupPath = safeRedirectTo
        ? `/create-organization?onboarding=signup&redirectTo=${encodeURIComponent(safeRedirectTo)}`
        : "/create-organization?onboarding=signup";

      const result = await sdk.auth.signUpWithEmail(
        {
          name: fullName.trim(),
          email: cleanEmail,
          password,
          callbackURL: `${origin}${postSignupPath}`,
        },
        { autoApplyToken: true },
      );

      if (posthogEnabled) {
        posthog.capture("user_signed_up", { suite });
      }

      if (result.user?.emailVerified && result.token) {
        clearPendingAuthFlow();
        await navigate({
          to: "/create-organization",
          search: {
            onboarding: "signup",
            ...(safeRedirectTo ? { redirectTo: safeRedirectTo } : {}),
          },
        });
        if (org?.id) {
          await sdk.auth.setActiveOrganization({ organizationId: org.id });
          sdk.setOrganizationId(org.id);
          if (posthogEnabled) {
            posthog.capture("organization_created", {
              source: "sign_up",
              suite,
            });
          }
          try {
            await sdk.organizations.updateSettings({
              features: suiteToFeatures(suite),
            });
          } catch {
            // Non-fatal
          }
        }
        if (safeRedirectTo) {
          window.location.assign(safeRedirectTo);
          return;
        }
        await navigate({ to: "/workspaces", search: {} });
        return;
      }

      savePendingAuthFlow({
        email: cleanEmail,
        mode: "email-verification",
        redirectTo: safeRedirectTo,
        nextStep: "create-organization",
      });

      await sdk.auth.sendVerificationOtp({
        email: cleanEmail,
        type: "email-verification",
      });

      await navigate({
        to: "/verify-otp",
        search: {
          email: cleanEmail,
          mode: "email-verification",
          ...(safeRedirectTo ? { redirectTo: safeRedirectTo } : {}),
        },
      });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Step 1 of 2 · Account Setup"
      panelTitle="Create your Scace account, then launch your organization."
      panelDescription="Verify your personal credentials first. Immediately after sign-up, you will set up your organization workspace, domain slug, and operational modules."
      panelFooterLeft="14-DAY FULL SUITE TRIAL"
      panelFooterRight="No card required"
      formMaxWidthClass="max-w-[440px]"
      panelBody={
        <div className="flex flex-col gap-gutter-sm pt-2">
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              verified_user
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                1. Personal Identity &amp; OTP Verification
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Register once with passwordless OTP &amp; passkey support
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              apartment
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                2. Dedicated Organization Workspace
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Reserve your app.scace.io subdomain, currency &amp; modules
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              group_add
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                3. Team Roles &amp; Branch Access
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Invite cashiers, supervisors &amp; QA leads across apps
              </p>
            </div>
          </div>
        </div>
      }
      topBar={
        <>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Already have an account?
          </span>
          <Link
            to="/sign-in"
            search={safeRedirectTo ? { redirectTo: safeRedirectTo } : {}}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            <span className="font-label text-label-md">Sign In</span>
          </Link>
        </>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            By signing up you agree to Scace Terms &amp; DPA
          </span>
          <Link
            to="/accept-invite"
            className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
          >
            Have an invite code?
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
          Step 1 of 2 · Account Credentials
        </span>
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Create your account
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Set up your login credentials first — you&apos;ll create your organization next.
        </p>
      </div>

      <AuthErrorAlert error={error} />

      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="signup-name"
            className="font-label text-label-md text-light-on-surface"
          >
            Full Name
          </label>
          <input
            id="signup-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Marcus Vance"
            autoComplete="name"
            required
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none transition-colors duration-100"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="signup-email"
            className="font-label text-label-md text-light-on-surface"
          >
            Work Email
          </label>
          <input
            id="signup-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="marcus.vance@vektor.co.ke"
            autoComplete="email"
            required
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none transition-colors duration-100"
          />
        </div>

        <PasswordField
          id="signup-password"
          label="Create Password"
          value={password}
          onChange={setPassword}
          placeholder="••••••••••••"
          autoComplete="new-password"
          minLength={12}
          showPassword={showPassword}
          onToggleShow={() => setShowPassword((prev) => !prev)}
          hint="Minimum 12 characters with a symbol or number"
        />

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 mt-1 whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer"
        >
          <span className="font-label text-label-lg">
            {submitting ? "Creating Account..." : "Create Account & Continue"}
          </span>
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </button>
      </form>
    </AuthSplitLayout>
  );
}
