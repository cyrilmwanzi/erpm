import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { usePostHog } from "@posthog/react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";
import {
  OrganizationCreatorForm,
  type CreatedOrganizationResult,
} from "../components/OrganizationCreatorForm.js";
import {
  buildTenantAppUrl,
  extractRedirectSearchParam,
  formatAuthError,
  getBrowserSdk,
  getTenantAppDomain,
  identifyStaffUser,
  posthogEnabled,
  resetPostHogIdentity,
  resolveCurrentPortalOrigin,
  sanitizeRedirectUrl,
  type FormattedAuthError,
  type MeProfile,
} from "../lib/api.js";

export const Route = createFileRoute("/workspaces")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { redirectTo?: string } => ({
    redirectTo: sanitizeRedirectUrl(extractRedirectSearchParam(search)),
  }),
  head: () => ({
    meta: [{ title: "Workspaces — Scace Auth" }],
  }),
  component: WorkspacesPage,
});

function WorkspacesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const posthog = usePostHog();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);
  const [processingInviteId, setProcessingInviteId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const [showCreateForm, setShowCreateForm] = useState(false);

  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(null);
  const [provisioningCrmOrgId, setProvisioningCrmOrgId] = useState<string | null>(null);
  const [batchProvisioningCrm, setBatchProvisioningCrm] = useState(false);

  async function loadProfile() {
    setLoading(true);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      const me = (await sdk.auth.me()) as MeProfile;
      setProfile(me);
      // Every staff sign-in path (password, OTP, passkey, SSO, social) lands here with a live session.
      identifyStaffUser(posthog, {
        id: me.user?.id,
        email: me.user?.email,
        name: me.user?.name,
        platformRole: me.user?.platformRole,
      });
      if (me.activeOrganizationId) {
        sdk.setOrganizationId(me.activeOrganizationId);
      }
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
      sdk.setOrganizationId(orgId);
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

  async function handleAcceptInvite(invitationId: string, organizationId: string) {
    setProcessingInviteId(invitationId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.invitations.acceptInvitation(invitationId);
      if (posthogEnabled) {
        posthog.capture("organization_invitation_accepted", {
          source: "workspaces",
        });
      }
      await sdk.auth.setActiveOrganization({ organizationId });
      sdk.setOrganizationId(organizationId);
      await loadProfile();
      if (search.redirectTo) {
        window.location.assign(search.redirectTo);
        return;
      }
      setStatusMessage("Organization invitation accepted and workspace activated.");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setProcessingInviteId(null);
    }
  }

  async function handleDeclineInvite(invitationId: string) {
    setProcessingInviteId(invitationId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.invitations.rejectInvitation(invitationId);
      if (posthogEnabled) {
        posthog.capture("organization_invitation_declined");
      }
      await loadProfile();
      setStatusMessage("Organization invitation declined.");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setProcessingInviteId(null);
    }
  }

  async function handleOrganizationCreated(result: CreatedOrganizationResult) {
    await loadProfile();
    setStatusMessage(
      `Workspace "${result.organization.name}" provisioned at ${result.tenantUrl}.`,
    );
  }

  async function handleSendInvitation(e: FormEvent) {
    e.preventDefault();
    if (!profile?.activeOrganizationId) return;

    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) return;

    setSendingInvite(true);
    setError(null);
    setStatusMessage(null);
    setCreatedInviteUrl(null);
    try {
      const sdk = getBrowserSdk({ organizationId: profile.activeOrganizationId });
      const created = (await sdk.organizations.createInvitation({
        email: cleanEmail,
        role: inviteRole,
        resend: true,
      })) as { id?: string };

      if (posthogEnabled) {
        posthog.capture("organization_invitation_sent", { role: inviteRole });
      }

      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const origin = resolveCurrentPortalOrigin();
      if (created?.id) {
        setCreatedInviteUrl(`${origin}/accept-invite/${encodeURIComponent(created.id)}`);
      }
      setInviteEmail("");
      setStatusMessage(`Invitation sent to ${cleanEmail}.`);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSendingInvite(false);
    }
  }

  async function handleCopyInviteUrl() {
    if (!createdInviteUrl) return;
    try {
      await navigator.clipboard.writeText(createdInviteUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    if (posthogEnabled) {
      posthog.capture("user_signed_out");
    }
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.signOut();
    } catch {
      // ignore signOut errors and navigate cleanly
    } finally {
      resetPostHogIdentity(posthog);
      setSigningOut(false);
      await navigate({ to: "/sign-in", search: {} });
    }
  }

  const activeMembership =
    profile?.organizations.find((o) => o.id === profile.activeOrganizationId) ??
    null;
  const canInviteMembers =
    activeMembership !== null &&
    (activeMembership.role.includes("owner") ||
      activeMembership.role.includes("admin"));
  const pendingInvites = profile?.pendingInvitations ?? [];
  const hasUnprovisionedCrm = Boolean(
    profile?.crmPlatformConfigured &&
      profile?.organizations.some(
        (org) =>
          org.crmWorkspace?.connectionMode !== "CUSTOM_OVERRIDE" &&
          org.crmWorkspace?.provisioningStatus !== "PROVISIONED",
      ),
  );

  async function handleProvisionCrmWorkspace(orgId: string, orgName: string) {
    setProvisioningCrmOrgId(orgId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk({ organizationId: orgId });
      await sdk.auth.setActiveOrganization({ organizationId: orgId });
      sdk.setOrganizationId(orgId);
      const res = (await sdk.crm.provisionWorkspace({ forceRetry: true })) as {
        externalWorkspaceSlug?: string | null;
        workspaceId?: string | null;
      };
      await loadProfile();
      setStatusMessage(
        `CustomerMates CRM workspace provisioned for "${orgName}" (${res.externalWorkspaceSlug || res.workspaceId || "active"}).`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setProvisioningCrmOrgId(null);
    }
  }

  async function handleProvisionMissingCrms() {
    setBatchProvisioningCrm(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      const res = (await sdk.systemCrm.provisionMissingWorkspaces()) as {
        provisionedCount?: number;
        failedCount?: number;
        totalCandidates?: number;
      };
      await loadProfile();
      setStatusMessage(
        `Provisioned ${res.provisionedCount ?? 0} of ${res.totalCandidates ?? 0} CustomerMates workspace(s)${
          res.failedCount ? ` (${res.failedCount} failed)` : ""
        }.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBatchProvisioningCrm(false);
    }
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Active Identity & Workspaces"
      panelTitle="Select your active operations workspace."
      panelDescription="Your active organization scopes ERP ledgers, inventory warehouses, POS registers, MCP agents, and OAuth2 authorizations."
      panelFooterLeft="MULTI-TENANT RBAC · SESSION ACTIVE"
      formMaxWidthClass="max-w-[540px]"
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
        <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
          <Link
            to="/mcp"
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            MCP Agents
          </Link>
          <Link
            to="/oauth/device"
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            Authorize Device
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
          <Link
            to="/accept-invite"
            className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
          >
            Join another organization via invite
          </Link>
        </>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-lg text-light-on-surface">
            Your Workspaces
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Switch organization context, accept pending invites, or launch your destination.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {profile?.user.isSystemAdmin && hasUnprovisionedCrm ? (
            <button
              type="button"
              disabled={batchProvisioningCrm}
              onClick={() => void handleProvisionMissingCrms()}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {batchProvisioningCrm ? "Provisioning CRMs..." : "Sync Missing CRMs"}
            </button>
          ) : null}
          {canInviteMembers ? (
            <button
              type="button"
              onClick={() => setShowInviteForm((prev) => !prev)}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showInviteForm ? "Close Invite" : "Invite Member"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
            className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showCreateForm ? "Cancel" : "New Workspace"}
          </button>
        </div>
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
        <div className="p-gutter-lg rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Create a new organization
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Reserve your {getTenantAppDomain()} subdomain and launch your tenant workspace.
              </p>
            </div>
            <Link
              to="/create-organization"
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
            >
              Open full setup page
            </Link>
          </div>
          <OrganizationCreatorForm
            autoNavigate={true}
            onSuccess={(result) => void handleOrganizationCreated(result)}
            onCancel={() => setShowCreateForm(false)}
          />
        </div>
      ) : null}

      {showInviteForm && activeMembership ? (
        <form
          onSubmit={handleSendInvitation}
          className="p-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-light-on-surface">
              Invite teammate to {activeMembership.name}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.co.ke"
              required
              className="sm:col-span-2 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
            <select
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(e.target.value === "admin" ? "admin" : "member")
              }
              className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              <option value="member">member</option>
              <option value="admin">admin</option>
            </select>
          </div>
          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={sendingInvite}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              {sendingInvite ? "Sending Invite..." : "Send Invitation"}
            </button>
          </div>
          {createdInviteUrl ? (
            <div className="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-light-on-surface truncate">
                {createdInviteUrl}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyInviteUrl()}
                className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedInvite ? "Copied" : "Copy Link"}
              </button>
            </div>
          ) : null}
        </form>
      ) : null}

      {/* Pending Organization Invitations */}
      {!loading && pendingInvites.length > 0 ? (
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-title text-title-md text-light-on-surface">
              Pending Organization Invitations
            </h3>
            <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
              {pendingInvites.length} waiting
            </span>
          </div>
          {pendingInvites.map((inv) => {
            const isBusy = processingInviteId === inv.id;
            return (
              <div
                key={inv.id}
                className="p-gutter-md rounded-md border border-light-primary/40 bg-info-container/30 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-title text-title-md text-light-on-surface truncate">
                    {inv.organization.name}
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5 truncate">
                    role: {inv.role} · invited by {inv.inviter.name}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDeclineInvite(inv.id)}
                    className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void handleAcceptInvite(inv.id, inv.organization.id)
                    }
                    className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {isBusy ? "Joining..." : "Accept Invite"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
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
            const isProvisioningCrm = provisioningCrmOrgId === org.id;
            const isOrgAdmin =
              org.role.includes("owner") || org.role.includes("admin");
            const crmStatus = org.crmWorkspace?.provisioningStatus ?? "NOT_PROVISIONED";
            const crmSlug =
              org.crmWorkspace?.externalWorkspaceSlug ||
              org.crmWorkspace?.workspaceId;
            const canProvisionCrm =
              Boolean(profile.crmPlatformConfigured) &&
              isOrgAdmin &&
              org.crmWorkspace?.connectionMode !== "CUSTOM_OVERRIDE" &&
              crmStatus !== "PROVISIONED";
            const tenantUrl = buildTenantAppUrl(org.slug);
            return (
              <div
                key={org.id}
                className={`p-gutter-md rounded-md border flex flex-wrap items-center justify-between gap-3 transition-colors duration-100 ${
                  isActive
                    ? "border-light-primary bg-light-surface-container-lowest"
                    : "border-light-outline-variant bg-light-surface-container-low"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-title text-title-md text-light-on-surface truncate">
                      {org.name}
                    </p>
                    {isActive ? (
                      <span className="font-label text-label-sm text-success whitespace-nowrap shrink-0">
                        · Active
                      </span>
                    ) : null}
                  </div>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5 truncate">
                    {org.slug}.{getTenantAppDomain()} · role: {org.role}
                  </p>
                  {profile.crmPlatformConfigured || crmStatus !== "NOT_PROVISIONED" ? (
                    <p
                      className={`font-mono text-[11px] mt-0.5 truncate tabular-nums ${
                        crmStatus === "PROVISIONED"
                          ? "text-success"
                          : crmStatus === "FAILED"
                            ? "text-light-error"
                            : "text-warning"
                      }`}
                    >
                      CRM:{" "}
                      {crmStatus === "PROVISIONED"
                        ? `Active${crmSlug ? ` (${crmSlug})` : ""}`
                        : crmStatus === "PENDING"
                          ? "Provisioning..."
                          : crmStatus === "FAILED"
                            ? "Provisioning Failed"
                            : "Not Provisioned"}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canProvisionCrm ? (
                    <button
                      type="button"
                      disabled={isProvisioningCrm}
                      onClick={() =>
                        void handleProvisionCrmWorkspace(org.id, org.name)
                      }
                      className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 transition-colors duration-100"
                    >
                      {isProvisioningCrm
                        ? "Provisioning..."
                        : crmStatus === "FAILED"
                          ? "Retry CRM"
                          : "Provision CRM"}
                    </button>
                  ) : null}
                  <a
                    href={tenantUrl}
                    className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
                  >
                    Open App
                  </a>
                  <button
                    type="button"
                    disabled={isSwitching}
                    onClick={() => void handleSwitchOrganization(org.id)}
                    className={`px-3 py-1.5 rounded font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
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
            Create your organization workspace with a custom {getTenantAppDomain()} subdomain or accept an invite to begin.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              to="/create-organization"
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
            >
              Create Organization
            </Link>
            <Link
              to="/accept-invite"
              className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0"
            >
              Accept Invite
            </Link>
          </div>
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
