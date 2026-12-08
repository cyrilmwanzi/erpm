import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { usePostHog } from "@posthog/react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  PasswordField,
} from "../components/AuthLayout.js";
import {
  formatAuthError,
  getBrowserSdk,
  posthogEnabled,
  sanitizeEcommerceRedirectUrl,
  sanitizeRedirectUrl,
  savePendingAuthFlow,
  slugifyOrganizationName,
  suiteToFeatures,
  type FormattedAuthError,
  type SuiteSelection,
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
    meta: [{ title: "Sign Up — Scace Auth" }],
  }),
  component: SignUpPage,
});

function SignUpPage() {
  const search = Route.useSearch();
  const safeRedirectTo = sanitizeRedirectUrl(search.redirectTo);
  const navigate = useNavigate();
  const posthog = usePostHog();

  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [suite, setSuite] = useState<SuiteSelection>("full");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  const derivedSlug = slugifyOrganizationName(organizationName) || "scace-workspace";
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
    const cleanOrgName = organizationName.trim();

    try {
      const sdk = getBrowserSdk();
      const origin = typeof window !== "undefined" ? window.location.origin : "";

      const result = await sdk.auth.signUpWithEmail(
        {
          name: fullName.trim(),
          email: cleanEmail,
          password,
          callbackURL: `${origin}/workspaces`,
        },
        { autoApplyToken: true },
      );

      if (posthogEnabled) {
        posthog.capture("user_signed_up", { suite });
      }

      if (result.user?.emailVerified && result.token) {
        const suffix = Math.random().toString(36).slice(2, 6);
        const org = await sdk.auth.createOrganization({
          name: cleanOrgName,
          slug: `${derivedSlug}-${suffix}`,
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
        pendingOrganization: {
          name: cleanOrgName,
          slug: derivedSlug,
          suite,
        },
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
          redirectTo: safeRedirectTo,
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
      panelSubtitle="Identity & Access"
      panelTitle="Provision your organization in under two minutes."
      panelDescription="Start with a unified workspace, invite your branch managers, and activate ERP, POS, or Production modules on demand."
      panelFooterLeft="14-DAY FULL SUITE TRIAL"
      panelFooterRight="No card required"
      formMaxWidthClass="max-w-[460px]"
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
                Role-Based Access Control
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Granular policies per branch, warehouse &amp; POS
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
                Instant Team Invites
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Onboard cashiers, supervisors &amp; QA leads via link
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              currency_exchange
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                Local-Ready Billing &amp; M-Pesa
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Pre-configured for Ksh currency &amp; STK Push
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
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container transition-colors duration-100"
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
          <span className="font-mono text-mono-sm">REGION: KE-NAIROBI-1</span>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Create your organization
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Set up your admin profile and primary Scace workspace.
        </p>
      </div>

      <AuthErrorAlert error={error} />

      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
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
              htmlFor="signup-org"
              className="font-label text-label-md text-light-on-surface"
            >
              Organization Name
            </label>
            <input
              id="signup-org"
              type="text"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="Vektor Operations Ltd"
              autoComplete="organization"
              required
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none transition-colors duration-100"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="signup-email"
              className="font-label text-label-md text-light-on-surface"
            >
              Work Email
            </label>
            {organizationName.trim().length > 0 ? (
              <span className="font-mono text-[11px] text-light-on-surface-variant">
                slug: {derivedSlug}
              </span>
            ) : null}
          </div>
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

        <div className="flex flex-col gap-1.5">
          <span className="font-label text-label-md text-light-on-surface">
            Modules to Enable
          </span>
          <div className="grid grid-cols-3 gap-gutter-sm">
            {(
              [
                { id: "full", label: "Full Suite" },
                { id: "erp", label: "ERP Only" },
                { id: "pos", label: "POS Only" },
              ] as const
            ).map((option) => {
              const selected = suite === option.id;
              return (
                <label
                  key={option.id}
                  className={`flex items-center gap-2 px-3 py-2 rounded border cursor-pointer transition-colors duration-100 ${
                    selected
                      ? "border-light-primary bg-light-surface-container-lowest"
                      : "border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container"
                  }`}
                >
                  <input
                    type="radio"
                    name="suite"
                    checked={selected}
                    onChange={() => setSuite(option.id)}
                    className="text-light-primary focus:ring-0"
                  />
                  <span className="font-label text-label-md text-light-on-surface">
                    {option.label}
                  </span>
                </label>
              );
            })}
          </div>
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
          className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 mt-1 transition-colors duration-100 cursor-pointer"
        >
          <span className="font-label text-label-lg">
            {submitting
              ? "Provisioning Workspace..."
              : "Create Workspace & Continue"}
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
