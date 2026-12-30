import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";
import {
  OrganizationCreatorForm,
  type OrganizationCreatorSummary,
} from "../components/OrganizationCreatorForm.js";
import {
  extractRedirectSearchParam,
  formatAuthError,
  getBrowserSdk,
  getTenantAppDomain,
  sanitizeRedirectUrl,
  type FormattedAuthError,
  type MeProfile,
} from "../lib/api.js";

export const Route = createFileRoute("/create-organization")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    name?: string;
    redirectTo?: string;
    onboarding?: "signup";
  } => ({
    name:
      typeof search.name === "string" && search.name.trim().length > 0
        ? search.name.trim().slice(0, 100)
        : undefined,
    redirectTo: sanitizeRedirectUrl(extractRedirectSearchParam(search)),
    onboarding: search.onboarding === "signup" ? "signup" : undefined,
  }),
  head: () => ({
    meta: [{ title: "Create Organization — Scace Auth" }],
  }),
  component: CreateOrganizationPage,
});

function formatEnabledModulesList(summary: OrganizationCreatorSummary | null): string {
  if (!summary) return "ERP · POS · Production";
  const labels: string[] = [];
  if (summary.features.erp) labels.push("Scace ERP");
  if (summary.features.pos) labels.push("Scace POS");
  if (summary.features.production) labels.push("Scace Production");
  return labels.length > 0 ? labels.join(" · ") : "None";
}

function CreateOrganizationPage() {
  const search = Route.useSearch();
  const safeRedirectTo = sanitizeRedirectUrl(search.redirectTo);
  const isSignupOnboarding = search.onboarding === "signup";
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<FormattedAuthError | null>(null);
  const [summary, setSummary] = useState<OrganizationCreatorSummary | null>(null);
  const tenantAppDomain = getTenantAppDomain();

  const handleSummaryChange = useCallback(
    (next: OrganizationCreatorSummary) => {
      setSummary(next);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    async function verifySession() {
      setLoading(true);
      setError(null);
      try {
        const sdk = getBrowserSdk();
        const me = (await sdk.auth.me()) as MeProfile;
        if (cancelled) return;
        setProfile(me);
      } catch (err) {
        if (cancelled) return;
        const formatted = formatAuthError(err);
        if (formatted.statusCode === 401) {
          const returnPath = safeRedirectTo
            ? `/create-organization?redirectTo=${encodeURIComponent(safeRedirectTo)}`
            : "/create-organization";
          await navigate({
            to: "/sign-in",
            search: {
              redirectTo: returnPath,
              ...(isSignupOnboarding ? { next: "create-organization" as const } : {}),
            },
          });
          return;
        }
        setError(formatted);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void verifySession();
    return () => {
      cancelled = true;
    };
  }, [isSignupOnboarding, navigate, safeRedirectTo]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.signOut();
    } catch {
      // Ignore sign-out errors
    } finally {
      setSigningOut(false);
      await navigate({ to: "/sign-in", search: {} });
    }
  }

  return (
    <AuthSplitLayout
      panelSubtitle={
        isSignupOnboarding
          ? "Step 2 of 2 · Organization Setup"
          : "Tenant Provisioning"
      }
      panelTitle="Launch your dedicated Scace organization workspace."
      panelDescription={`Create your organization, configure operational modules and regional defaults, and open your workspace on ${tenantAppDomain} immediately.`}
      panelFooterLeft="MULTI-TENANT ISOLATION · 14-DAY TRIAL"
      formMaxWidthClass="max-w-[540px]"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Organization
            </span>
            <span className="font-label text-label-md text-light-on-primary truncate">
              {summary?.name || "Untitled Organization"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Workspace URL
            </span>
            <span className="font-mono text-mono-sm text-light-on-primary truncate">
              {summary?.tenantUrl || `https://${tenantAppDomain}`}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Modules
            </span>
            <span className="font-label text-label-sm text-light-on-primary truncate">
              {formatEnabledModulesList(summary)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Regional Defaults
            </span>
            <span className="font-mono text-mono-sm text-light-on-primary tabular-nums truncate">
              {summary
                ? `${summary.defaultCurrency} · ${summary.timezone}`
                : "KES · Africa/Nairobi"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-primary/40">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Owner Account
            </span>
            <span className="font-mono text-mono-sm text-light-on-primary truncate">
              {profile?.user.email || "Verifying session..."}
            </span>
          </div>
        </div>
      }
      topBar={
        <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
          <Link
            to="/workspaces"
            search={safeRedirectTo ? { redirectTo: safeRedirectTo } : {}}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            Workspaces
          </Link>
          <Link
            to="/mcp"
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            MCP Agents
          </Link>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {signingOut ? "Signing Out..." : "Sign Out"}
          </button>
        </div>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <div className="flex items-center gap-gutter-md">
            <Link
              to="/workspaces"
              search={safeRedirectTo ? { redirectTo: safeRedirectTo } : {}}
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
            >
              Switch Existing Workspace
            </Link>
            <Link
              to="/accept-invite"
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
            >
              Join via Invite
            </Link>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        {isSignupOnboarding ? (
          <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
            Step 2 of 2 · Organization Setup
          </span>
        ) : null}
        <h2 className="font-headline text-headline-lg text-light-on-surface text-balance">
          Create your organization
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Configure your workspace name, unique slug, modules, currency, and timezone.
        </p>
      </div>

      {isSignupOnboarding && profile ? (
        <AuthStatusBanner
          tone="success"
          icon="verified_user"
          message={`Welcome, ${profile.user.name}. Your account (${profile.user.email}) is active — create your organization below to get started.`}
        />
      ) : null}

      <AuthErrorAlert error={error} />

      {loading ? (
        <div className="flex flex-col gap-3">
          <div className="h-11 rounded border border-light-outline-variant bg-light-surface-container-low animate-pulse" />
          <div className="h-11 rounded border border-light-outline-variant bg-light-surface-container-low animate-pulse" />
          <div className="h-28 rounded border border-light-outline-variant bg-light-surface-container-low animate-pulse" />
          <div className="h-11 rounded border border-light-outline-variant bg-light-surface-container-low animate-pulse" />
        </div>
      ) : (
        <OrganizationCreatorForm
          initialName={search.name ?? ""}
          autoNavigate={true}
          redirectTo={safeRedirectTo}
          cancelLabel={isSignupOnboarding ? "Skip for now" : "Cancel"}
          onSummaryChange={handleSummaryChange}
          onCancel={() =>
            void navigate({
              to: "/workspaces",
              search: safeRedirectTo ? { redirectTo: safeRedirectTo } : {},
            })
          }
        />
      )}
    </AuthSplitLayout>
  );
}
