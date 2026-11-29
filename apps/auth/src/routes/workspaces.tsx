import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";
import {
  formatAuthError,
  getBrowserSdk,
  sanitizeRedirectUrl,
  slugifyOrganizationName,
  type FormattedAuthError,
} from "../lib/api.js";

interface WorkspaceMembership {
  memberId: string;
  role: string;
  id: string;
  name: string;
  slug: string;
  logo?: string | null;
}

interface MeProfile {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    platformRole: string;
    isSystemAdmin: boolean;
  };
  activeOrganizationId: string | null;
  organizations: WorkspaceMembership[];
}

export const Route = createFileRoute("/workspaces")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { redirectTo?: string } => ({
    redirectTo:
      typeof search.redirectTo === "string"
        ? sanitizeRedirectUrl(search.redirectTo)
        : undefined,
  }),
  head: () => ({
    meta: [{ title: "Workspaces — Scace Auth" }],
  }),
  component: WorkspacesPage,
});

function WorkspacesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  async function loadProfile() {
    setLoading(true);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      const me = (await sdk.auth.me()) as MeProfile;
      setProfile(me);
    } catch (err) {
      const formatted = formatAuthError(err);
      if (formatted.statusCode === 401) {
        await navigate({
          to: "/sign-in",
          search: search.redirectTo ? { redirectTo: search.redirectTo } : {},
        });
        return;
      }
      setError(formatted);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProfile();
  }, []);

  async function handleSwitchOrganization(orgId: string) {
    setSwitchingOrgId(orgId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.setActiveOrganization({ organizationId: orgId });
      await loadProfile();
      if (search.redirectTo) {
        window.location.assign(search.redirectTo);
        return;
      }
      setStatusMessage("Active workspace updated.");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSwitchingOrgId(null);
    }
  }

  async function handleCreateOrganization(e: FormEvent) {
    e.preventDefault();
    const cleanName = newOrgName.trim();
    if (!cleanName) return;

    setCreatingOrg(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      const suffix = Math.random().toString(36).slice(2, 6);
      const created = await sdk.auth.createOrganization({
        name: cleanName,
        slug: `${slugifyOrganizationName(cleanName)}-${suffix}`,
      });
      if (created?.id) {
        await sdk.auth.setActiveOrganization({ organizationId: created.id });
      }
      setNewOrgName("");
      setShowCreateForm(false);
      await loadProfile();
      setStatusMessage(`Workspace "${cleanName}" provisioned and activated.`);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.signOut();
    } catch {
      // ignore signOut errors and navigate cleanly
    } finally {
      setSigningOut(false);
      await navigate({ to: "/sign-in", search: {} });
    }
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Active Identity & Workspaces"
      panelTitle="Select your active operations workspace."
      panelDescription="Your active organization scopes ERP ledgers, inventory warehouses, POS registers, and OAuth2 authorizations."
      panelFooterLeft="MULTI-TENANT RBAC · SESSION ACTIVE"
      formMaxWidthClass="max-w-[520px]"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Signed In User
            </span>
            <span className="font-label text-label-md text-light-on-primary truncate">
              {profile?.user.name || "Loading..."}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Email
            </span>
            <span className="font-mono text-mono-sm text-light-on-primary truncate">
              {profile?.user.email || "—"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Verification Status
            </span>
            <span className="font-label text-label-sm text-light-on-primary">
              {profile?.user.emailVerified ? "Verified" : "Pending Verification"}
            </span>
          </div>
        </div>
      }
      topBar={
        <div className="flex items-center gap-gutter-sm">
          <Link
            to="/oauth/device"
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md transition-colors duration-100"
          >
            Authorize Device
          </Link>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md cursor-pointer disabled:opacity-60"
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
          <Link
            to="/accept-invite"
            className="font-label text-label-sm text-light-primary hover:underline"
          >
            Join another organization via invite
          </Link>
        </>
      }
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-lg text-light-on-surface">
            Your Workspaces
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Switch organization context or launch your target application.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap cursor-pointer"
        >
          {showCreateForm ? "Cancel" : "New Workspace"}
        </button>
      </div>

      {statusMessage ? (
        <AuthStatusBanner
          tone="success"
          icon="check_circle"
          message={statusMessage}
        />
      ) : null}

      <AuthErrorAlert error={error} />

      {showCreateForm ? (
        <form
          onSubmit={handleCreateOrganization}
          className="p-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-sm"
        >
          <label
            htmlFor="new-workspace-name"
            className="font-label text-label-md text-light-on-surface"
          >
            Organization Name
          </label>
          <div className="flex gap-2">
            <input
              id="new-workspace-name"
              type="text"
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="Acme Logistics Kenya"
              required
              className="flex-1 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
            <button
              type="submit"
              disabled={creatingOrg}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md disabled:opacity-60 cursor-pointer"
            >
              {creatingOrg ? "Creating..." : "Create"}
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <div className="flex flex-col gap-2">
          <div className="h-16 rounded-md border border-light-outline-variant bg-light-surface-container-low animate-pulse" />
          <div className="h-16 rounded-md border border-light-outline-variant bg-light-surface-container-low animate-pulse" />
        </div>
      ) : profile && profile.organizations.length > 0 ? (
        <div className="flex flex-col gap-gutter-sm">
          {profile.organizations.map((org) => {
            const isActive = profile.activeOrganizationId === org.id;
            const isSwitching = switchingOrgId === org.id;
            return (
              <div
                key={org.id}
                className={`p-gutter-md rounded-md border flex items-center justify-between gap-3 transition-colors duration-100 ${
                  isActive
                    ? "border-light-primary bg-light-surface-container-lowest"
                    : "border-light-outline-variant bg-light-surface-container-low"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-title text-title-md text-light-on-surface truncate">
                      {org.name}
                    </p>
                    {isActive ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-success-container text-on-success-container font-label text-label-sm">
                        Active
                      </span>
                    ) : null}
                  </div>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5 truncate">
                    {org.slug} · role: {org.role}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isSwitching}
                  onClick={() => void handleSwitchOrganization(org.id)}
                  className={`px-3 py-1.5 rounded font-label text-label-md whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                    isActive
                      ? "border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container"
                      : "bg-light-primary text-light-on-primary hover:bg-light-primary-container"
                  }`}
                >
                  {isSwitching
                    ? "Switching..."
                    : isActive
                      ? search.redirectTo
                        ? "Continue"
                        : "Refresh"
                      : "Activate"}
                </button>
              </div>
            );
          })}
        </div>
      ) : !loading ? (
        <div className="p-gutter-lg rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-3">
          <p className="font-title text-title-md text-light-on-surface">
            No organizations found
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Create a new organization workspace above or accept an organization invite to begin.
          </p>
        </div>
      ) : null}

      {search.redirectTo && profile?.activeOrganizationId ? (
        <a
          href={search.redirectTo}
          className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container flex items-center justify-center gap-2"
        >
          <span className="font-label text-label-lg">Continue to Destination</span>
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </a>
      ) : null}
    </AuthSplitLayout>
  );
}
