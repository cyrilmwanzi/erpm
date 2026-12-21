import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";
import {
  buildMcpAgentConfigSnippet,
  extractRedirectSearchParam,
  formatAuthError,
  getBrowserSdk,
  resolvePublicOAuthApiUrl,
  sanitizeRedirectUrl,
  slugifyOrganizationName,
  type FormattedAuthError,
  type MeProfile,
} from "../lib/api.js";

interface PatRecord {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: string[];
  expiresAt: string | null;
  revokedAt?: string | null;
  lastUsedAt?: string | null;
  createdAt: string;
}

interface CreatedPatResult extends PatRecord {
  token: string;
  warning?: string;
}

interface OAuthClientRecord {
  id: string;
  clientId: string;
  name: string;
  description: string | null;
  clientType: string;
  appCategory: string;
  status: "ACTIVE" | "SUSPENDED" | "REVOKED";
  clientSecretLast4: string | null;
  allowedGrantTypes: string[];
  redirectUris: string[];
  allowedScopes: string[];
  serviceRole: string;
  createdAt: string;
}

interface CreatedOAuthClientResult extends OAuthClientRecord {
  clientSecret?: string;
  warning?: string;
}

const PRESET_BUNDLES: Array<{
  id: string;
  label: string;
  description: string;
  match: (scope: string) => boolean;
}> = [
  {
    id: "readonly",
    label: "Read-Only Analyst",
    description: "Safe read-only access across items, stock, orders, and invoices",
    match: (scope) => scope.endsWith(":read"),
  },
  {
    id: "inventory",
    label: "Inventory & Catalog",
    description: "Manage catalog items, stock balances, lots, and warehouse transfers",
    match: (scope) =>
      scope.startsWith("item:") ||
      scope.startsWith("inventory:") ||
      scope.startsWith("warehouse:") ||
      scope.startsWith("category:"),
  },
  {
    id: "operations",
    label: "Full Operations",
    description: "Broad operational scopes available to your organization role",
    match: () => true,
  },
];

export const Route = createFileRoute("/mcp")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    redirectTo?: string;
    organizationId?: string;
    mode?: "pat" | "oauth";
  } => ({
    redirectTo: sanitizeRedirectUrl(extractRedirectSearchParam(search)),
    organizationId:
      typeof search.organizationId === "string" && search.organizationId.trim()
        ? search.organizationId.trim()
        : undefined,
    mode:
      search.mode === "oauth" || search.mode === "pat"
        ? search.mode
        : undefined,
  }),
  head: () => ({
    meta: [{ title: "MCP Agent Authentication — Scace Auth" }],
  }),
  component: McpAuthPage,
});

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface McpSearchState {
  redirectTo?: string;
  organizationId?: string;
  mode?: "pat" | "oauth";
}

function McpAuthPage() {
  const search = Route.useSearch() as McpSearchState;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);

  const [showCreateOrg, setShowCreateOrg] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [processingInviteId, setProcessingInviteId] = useState<string | null>(null);

  const [mode, setMode] = useState<"pat" | "oauth">(
    search.mode === "oauth" ? "oauth" : "pat",
  );

  // Scopes & existing credentials for active org
  const [availableScopes, setAvailableScopes] = useState<string[]>([]);
  const [pats, setPats] = useState<PatRecord[]>([]);
  const [oauthClients, setOauthClients] = useState<OAuthClientRecord[]>([]);
  const [orgResourcesLoading, setOrgResourcesLoading] = useState(false);
  const [orgResourceError, setOrgResourceError] = useState<FormattedAuthError | null>(
    null,
  );

  // PAT creation state
  const [patName, setPatName] = useState("Claude Desktop MCP");
  const [patExpiresDays, setPatExpiresDays] = useState<number>(90);
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    "item:read",
    "inventory:read",
    "order:read",
  ]);
  const [showAllScopes, setShowAllScopes] = useState(false);
  const [creatingPat, setCreatingPat] = useState(false);
  const [createdPat, setCreatedPat] = useState<CreatedPatResult | null>(null);
  const [revokingPatId, setRevokingPatId] = useState<string | null>(null);

  // OAuth 2.1 client creation state
  const [oauthClientProfile, setOauthClientProfile] = useState<
    "PUBLIC_PKCE" | "M2M_SERVICE"
  >("PUBLIC_PKCE");
  const [oauthClientName, setOauthClientName] = useState("Cursor MCP Agent");
  const [oauthRedirectUris, setOauthRedirectUris] = useState(
    "http://127.0.0.1:8787/callback, http://localhost:8080/callback",
  );
  const [oauthServiceRole, setOauthServiceRole] = useState<"member" | "admin">(
    "member",
  );
  const [creatingClient, setCreatingClient] = useState(false);
  const [createdClient, setCreatedClient] =
    useState<CreatedOAuthClientResult | null>(null);
  const [rotatingClientId, setRotatingClientId] = useState<string | null>(null);
  const [revokingClientId, setRevokingClientId] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  async function loadOrgCredentials(orgId: string) {
    setOrgResourcesLoading(true);
    setOrgResourceError(null);
    const sdk = getBrowserSdk({ organizationId: orgId });
    try {
      const [scopesResult, patsResult, clientsResult] = await Promise.allSettled([
        sdk.auth.pats.listScopes(),
        sdk.auth.pats.list(),
        sdk.auth.oauthClients.list(),
      ]);

      const failures: unknown[] = [];
      if (scopesResult.status === "fulfilled") {
        const scopes = Array.isArray(scopesResult.value?.scopes)
          ? (scopesResult.value.scopes as string[])
          : [];
        setAvailableScopes(scopes);
        if (scopes.length > 0) {
          setSelectedScopes((prev) => {
            const valid = prev.filter((s: string) => scopes.includes(s));
            return valid.length > 0
              ? valid
              : scopes.filter((s: string) => s.endsWith(":read")).slice(0, 8);
          });
        }
      } else {
        setAvailableScopes([]);
        failures.push(scopesResult.reason);
      }

      if (patsResult.status === "fulfilled") {
        setPats(
          Array.isArray(patsResult.value?.items)
            ? (patsResult.value.items as PatRecord[])
            : [],
        );
      } else {
        setPats([]);
        failures.push(patsResult.reason);
      }

      if (clientsResult.status === "fulfilled") {
        setOauthClients(
          Array.isArray(clientsResult.value?.items)
            ? (clientsResult.value.items as OAuthClientRecord[])
            : [],
        );
      } else {
        setOauthClients([]);
        failures.push(clientsResult.reason);
      }

      if (failures.length > 0) {
        setOrgResourceError(formatAuthError(failures[0]));
      }
    } catch (err) {
      setOrgResourceError(formatAuthError(err));
    } finally {
      setOrgResourcesLoading(false);
    }
  }

  async function loadSessionAndProfile(preferredOrgId?: string | null) {
    setLoading(true);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      const me = (await sdk.auth.me()) as MeProfile;
      setAuthenticated(true);
      setProfile(me);

      const candidateOrgId =
        preferredOrgId ??
        search.organizationId ??
        me.activeOrganizationId ??
        (me.organizations.length === 1 ? me.organizations[0]!.id : null);

      const resolvedOrg = me.organizations.find((o) => o.id === candidateOrgId);
      if (resolvedOrg) {
        if (me.activeOrganizationId !== resolvedOrg.id) {
          await sdk.auth.setActiveOrganization({ organizationId: resolvedOrg.id });
        }
        sdk.setOrganizationId(resolvedOrg.id);
        setSelectedOrgId(resolvedOrg.id);
        await loadOrgCredentials(resolvedOrg.id);
      } else {
        setSelectedOrgId(null);
      }
    } catch (err) {
      const formatted = formatAuthError(err);
      if (formatted.statusCode === 401) {
        setAuthenticated(false);
        setProfile(null);
        setSelectedOrgId(null);
      } else {
        setError(formatted);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSessionAndProfile();
  }, []);

  async function handleSelectOrganization(orgId: string) {
    setSwitchingOrgId(orgId);
    setError(null);
    setStatusMessage(null);
    setCreatedPat(null);
    setCreatedClient(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.setActiveOrganization({ organizationId: orgId });
      sdk.setOrganizationId(orgId);
      setSelectedOrgId(orgId);
      setProfile((prev) =>
        prev ? { ...prev, activeOrganizationId: orgId } : prev,
      );
      await loadOrgCredentials(orgId);
      setStatusMessage("Workspace activated for MCP agent credentials.");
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
      const baseSlug = slugifyOrganizationName(cleanName) || "scace-workspace";
      const created = await sdk.auth.createOrganization({
        name: cleanName,
        slug: `${baseSlug}-${suffix}`,
      });
      setNewOrgName("");
      setShowCreateOrg(false);
      await loadSessionAndProfile(created?.id ?? null);
      setStatusMessage(`Workspace "${cleanName}" created and selected.`);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleAcceptPendingInvite(invitationId: string, orgId: string) {
    setProcessingInviteId(invitationId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.invitations.acceptInvitation(invitationId);
      await sdk.auth.setActiveOrganization({ organizationId: orgId });
      sdk.setOrganizationId(orgId);
      await loadSessionAndProfile(orgId);
      setStatusMessage("Invitation accepted and workspace selected.");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setProcessingInviteId(null);
    }
  }

  async function handleRejectPendingInvite(invitationId: string) {
    setProcessingInviteId(invitationId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.invitations.rejectInvitation(invitationId);
      await loadSessionAndProfile(selectedOrgId);
      setStatusMessage("Invitation declined.");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setProcessingInviteId(null);
    }
  }

  function applyBundle(bundleId: string) {
    const bundle = PRESET_BUNDLES.find((b) => b.id === bundleId);
    if (!bundle) return;
    const matched = availableScopes.filter(bundle.match);
    setSelectedScopes(matched);
  }

  function toggleScope(scope: string) {
    setSelectedScopes((prev) =>
      prev.includes(scope)
        ? prev.filter((item) => item !== scope)
        : [...prev, scope],
    );
  }

  async function handleCreatePat(e: FormEvent) {
    e.preventDefault();
    if (!selectedOrgId) return;
    if (selectedScopes.length === 0) {
      setError({
        message: "Select at least one permission scope for your MCP agent token.",
        needsEmailVerification: false,
      });
      return;
    }

    setCreatingPat(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk({ organizationId: selectedOrgId });
      const created = (await sdk.auth.pats.create({
        name: patName.trim() || "MCP Agent Token",
        scopes: selectedScopes,
        expiresInDays: patExpiresDays,
      })) as CreatedPatResult;
      setCreatedPat(created);
      setStatusMessage("Scoped MCP agent token generated.");
      await loadOrgCredentials(selectedOrgId);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setCreatingPat(false);
    }
  }

  async function handleRevokePat(patId: string) {
    if (!selectedOrgId) return;
    setRevokingPatId(patId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk({ organizationId: selectedOrgId });
      await sdk.auth.pats.revoke(patId);
      setStatusMessage("Agent access token revoked.");
      await loadOrgCredentials(selectedOrgId);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setRevokingPatId(null);
    }
  }

  async function handleCreateOAuthClient(e: FormEvent) {
    e.preventDefault();
    if (!selectedOrgId) return;
    if (selectedScopes.length === 0) {
      setError({
        message: "Select at least one OAuth2 scope for your MCP client.",
        needsEmailVerification: false,
      });
      return;
    }

    setCreatingClient(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk({ organizationId: selectedOrgId });
      const redirectList = oauthRedirectUris
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const allowedScopes =
        oauthClientProfile === "PUBLIC_PKCE"
          ? Array.from(new Set(["openid", "profile", "offline_access", ...selectedScopes]))
          : selectedScopes;

      const created = (await sdk.auth.oauthClients.create({
        name: oauthClientName.trim() || "MCP OAuth Agent",
        clientType: oauthClientProfile,
        appCategory: "ERP_INTEGRATION",
        ...(oauthClientProfile === "PUBLIC_PKCE"
          ? { redirectUris: redirectList }
          : { serviceRole: oauthServiceRole }),
        allowedScopes,
      })) as CreatedOAuthClientResult;

      setCreatedClient(created);
      setStatusMessage("OAuth 2.1 MCP agent client registered.");
      await loadOrgCredentials(selectedOrgId);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setCreatingClient(false);
    }
  }

  async function handleRotateOAuthClientSecret(client: OAuthClientRecord) {
    if (!selectedOrgId) return;
    setRotatingClientId(client.clientId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk({ organizationId: selectedOrgId });
      const rotated = (await sdk.auth.oauthClients.rotateSecret(
        client.clientId,
      )) as { clientId?: string; clientSecret?: string };
      if (rotated?.clientSecret) {
        setCreatedClient({
          id: client.id,
          clientId: rotated.clientId || client.clientId,
          name: client.name,
          clientType: client.clientType,
          redirectUris: client.redirectUris,
          allowedScopes: client.allowedScopes,
          clientSecret: rotated.clientSecret,
        });
      }
      setStatusMessage("OAuth2 client secret rotated. Copy the new secret now.");
      await loadOrgCredentials(selectedOrgId);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setRotatingClientId(null);
    }
  }

  async function handleRevokeOAuthClient(clientId: string) {
    if (!selectedOrgId) return;
    setRevokingClientId(clientId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk({ organizationId: selectedOrgId });
      await sdk.auth.oauthClients.update(clientId, { status: "REVOKED" });
      setStatusMessage("OAuth2 agent client revoked.");
      await loadOrgCredentials(selectedOrgId);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setRevokingClientId(null);
    }
  }

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  }

  async function handleSignOut() {
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.signOut();
    } catch {
      // ignore
    }
    await navigate({
      to: "/sign-in",
      search: { redirectTo: "/mcp" },
    });
  }

  const activeOrg =
    profile?.organizations.find((o) => o.id === selectedOrgId) ?? null;
  const currentStep = !authenticated ? 1 : !activeOrg ? 2 : 3;
  const apiBaseUrl = resolvePublicOAuthApiUrl();
  const mcpRedirectTarget =
    typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}`
      : "/mcp";

  const displayedScopes = showAllScopes
    ? availableScopes
    : availableScopes.slice(0, 12);

  return (
    <AuthSplitLayout
      panelSubtitle="MCP & Agent Authentication"
      panelTitle="Connect AI agents to your operations workspace."
      panelDescription="Authenticate first, select an organization workspace, and provision scoped Personal Access Tokens or OAuth 2.1 PKCE credentials for MCP clients."
      panelFooterLeft="RFC 8414 · PKCE S256 · SCOPED PAT"
      formMaxWidthClass="max-w-[560px]"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-2">
            {[
              {
                step: 1,
                label: "Authenticate user session",
                detail: authenticated && profile ? profile.user.email : "Sign in required",
              },
              {
                step: 2,
                label: "Select organization workspace",
                detail: activeOrg ? `${activeOrg.name} (${activeOrg.role})` : "Choose or create org",
              },
              {
                step: 3,
                label: "Provision MCP credentials",
                detail: "Scoped PAT or OAuth 2.1 client",
              },
            ].map((item) => {
              const completed = currentStep > item.step;
              const active = currentStep === item.step;
              return (
                <div
                  key={item.step}
                  className="flex items-start gap-2.5 py-1"
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[11px] shrink-0 mt-0.5 tabular-nums ${
                      completed
                        ? "bg-success text-on-success"
                        : active
                          ? "bg-light-on-primary text-light-primary"
                          : "border border-light-outline text-light-on-primary-container"
                    }`}
                  >
                    {completed ? "✓" : item.step}
                  </span>
                  <div className="min-w-0">
                    <p className="font-label text-label-md text-light-on-primary">
                      {item.label}
                    </p>
                    <p className="font-body text-body-sm text-light-on-primary-container truncate">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-gutter-sm border-t border-light-outline flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-primary-container">
              OAuth 2.1 Discovery Endpoint
            </span>
            <span className="font-mono text-[11px] text-light-on-primary break-all">
              {apiBaseUrl}/.well-known/oauth-authorization-server
            </span>
          </div>
        </div>
      }
      topBar={
        <div className="flex items-center gap-gutter-sm">
          {authenticated ? (
            <>
              <Link
                to="/workspaces"
                className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
              >
                Workspaces
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Out
              </button>
            </>
          ) : (
            <Link
              to="/sign-in"
              search={{ redirectTo: mcpRedirectTarget }}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
            >
              Sign In
            </Link>
          )}
        </div>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <div className="flex items-center gap-gutter-md">
            <Link
              to="/accept-invite"
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
            >
              Organization Invites
            </Link>
            <Link
              to="/oauth/device"
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
            >
              Device Verification
            </Link>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          MCP Agent Authentication
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Issue tenant-isolated credentials for Claude Desktop, Cursor, or automated MCP integrations.
        </p>
      </div>

      {statusMessage ? (
        <AuthStatusBanner
          tone="success"
          icon="check_circle"
          message={statusMessage}
        />
      ) : null}

      <AuthErrorAlert error={error} />

      {loading ? (
        <div className="flex flex-col gap-2">
          <div className="h-20 rounded-md border border-light-outline-variant bg-light-surface-container-low animate-pulse" />
          <div className="h-20 rounded-md border border-light-outline-variant bg-light-surface-container-low animate-pulse" />
        </div>
      ) : !authenticated ? (
        <div className="p-gutter-lg rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-md">
          <div className="flex items-start gap-3">
            <span
              className="material-symbols-outlined text-[22px] text-light-primary shrink-0 mt-0.5"
              aria-hidden="true"
            >
              lock_person
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-title text-title-md text-light-on-surface">
                Sign in required before authenticating an MCP agent
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Sign in to your Scace account first, then pick the organization workspace whose inventory, orders, or ledger tools the agent may access.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <Link
              to="/sign-in"
              search={{ redirectTo: mcpRedirectTarget }}
              className="py-2.5 px-4 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <span className="font-label text-label-lg">Sign In to Continue</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
            <Link
              to="/sign-up"
              search={{ redirectTo: mcpRedirectTarget }}
              className="py-2.5 px-4 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <span className="font-label text-label-lg">Create Workspace</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Pending Organization Invitations */}
          {profile?.pendingInvitations && profile.pendingInvitations.length > 0 ? (
            <div className="p-gutter-md rounded-md border border-light-primary/40 bg-info-container/40 flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="font-label text-label-md text-light-on-surface">
                  Pending Organization Invitations ({profile.pendingInvitations.length})
                </p>
                <Link
                  to="/accept-invite"
                  className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
                >
                  View all invites
                </Link>
              </div>
              {profile.pendingInvitations.map((inv) => {
                const busy = processingInviteId === inv.id;
                return (
                  <div
                    key={inv.id}
                    className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-light-on-surface truncate">
                        {inv.organization.name}
                      </p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant truncate">
                        role: {inv.role} · invited by {inv.inviter.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRejectPendingInvite(inv.id)}
                        className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleAcceptPendingInvite(inv.id, inv.organization.id)
                        }
                        className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        {busy ? "Joining..." : "Accept & Select"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* Step 2: Organization Context Selection */}
          <div className="p-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-label text-label-md text-light-on-surface">
                  Target Organization Workspace
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Agent tokens and OAuth2 clients are strictly scoped to one workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateOrg((prev) => !prev)}
                className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                {showCreateOrg ? "Close" : "New Workspace"}
              </button>
            </div>

            {showCreateOrg ? (
              <form onSubmit={handleCreateOrganization} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  placeholder="Workspace name (e.g. Scace Nairobi)"
                  required
                  className="flex-1 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={creatingOrg}
                  className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {creatingOrg ? "Creating..." : "Create & Select"}
                </button>
              </form>
            ) : null}

            {profile && profile.organizations.length > 0 ? (
              <div className="flex flex-col gap-2 pt-1">
                {profile.organizations.map((org) => {
                  const isSelected = selectedOrgId === org.id;
                  const isSwitching = switchingOrgId === org.id;
                  return (
                    <div
                      key={org.id}
                      className={`px-3 py-2 rounded border flex items-center justify-between gap-3 ${
                        isSelected
                          ? "border-light-primary bg-light-surface-container-lowest"
                          : "border-light-outline-variant bg-light-surface-container-lowest/70"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-label text-label-md text-light-on-surface truncate">
                            {org.name}
                          </span>
                          {isSelected ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-success-container text-on-success-container font-label text-[11px] whitespace-nowrap shrink-0">
                              Selected
                            </span>
                          ) : null}
                        </div>
                        <p className="font-mono text-[11px] text-light-on-surface-variant truncate">
                          {org.slug} · role: {org.role}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isSwitching || isSelected}
                        onClick={() => void handleSelectOrganization(org.id)}
                        className={`px-3 py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 ${
                          isSelected
                            ? "border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant cursor-default"
                            : "bg-light-primary text-light-on-primary hover:bg-light-primary-container cursor-pointer disabled:opacity-60"
                        }`}
                      >
                        {isSwitching
                          ? "Selecting..."
                          : isSelected
                            ? "Active Org"
                            : "Select"}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                You do not belong to any organization yet. Create a workspace above or accept an invitation to continue.
              </p>
            )}
          </div>

          {/* Step 3: Credential Provisioning */}
          {activeOrg ? (
            <div className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-2 p-1 rounded-md border border-light-outline-variant bg-light-surface-container-low gap-1">
                <button
                  type="button"
                  onClick={() => setMode("pat")}
                  className={`py-2 px-3 rounded font-label text-label-md whitespace-nowrap cursor-pointer transition-colors duration-100 ${
                    mode === "pat"
                      ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                      : "text-light-on-surface-variant hover:text-light-on-surface"
                  }`}
                >
                  Agent Access Token (PAT)
                </button>
                <button
                  type="button"
                  onClick={() => setMode("oauth")}
                  className={`py-2 px-3 rounded font-label text-label-md whitespace-nowrap cursor-pointer transition-colors duration-100 ${
                    mode === "oauth"
                      ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                      : "text-light-on-surface-variant hover:text-light-on-surface"
                  }`}
                >
                  OAuth 2.1 Agent Client
                </button>
              </div>

              <AuthErrorAlert error={orgResourceError} />

              {/* Shared Scope Selector */}
              <div className="p-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-md text-light-on-surface">
                    Permission Scopes ({selectedScopes.length} selected)
                  </span>
                  {availableScopes.length > 12 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllScopes((prev) => !prev)}
                      className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {showAllScopes
                        ? "Show fewer scopes"
                        : `Show all ${availableScopes.length} scopes`}
                    </button>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PRESET_BUNDLES.map((bundle) => (
                    <button
                      key={bundle.id}
                      type="button"
                      onClick={() => applyBundle(bundle.id)}
                      className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-sm text-light-on-surface whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {bundle.label}
                    </button>
                  ))}
                </div>

                {orgResourcesLoading ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Loading workspace scopes...
                  </p>
                ) : availableScopes.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1">
                    {displayedScopes.map((scope) => {
                      const checked = selectedScopes.includes(scope);
                      return (
                        <label
                          key={scope}
                          className={`flex items-center gap-2 px-2 py-1.5 rounded border cursor-pointer text-left ${
                            checked
                              ? "border-light-primary bg-light-surface-container-lowest"
                              : "border-light-outline-variant bg-light-surface-container-lowest/50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleScope(scope)}
                            className="rounded border-light-outline-variant text-light-primary focus:ring-0 shrink-0"
                          />
                          <span className="font-mono text-[11px] text-light-on-surface truncate">
                            {scope}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    No API token scopes available for your role in {activeOrg.name}.
                  </p>
                )}
              </div>

              {mode === "pat" ? (
                <>
                  <form
                    onSubmit={handleCreatePat}
                    className="p-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex flex-col gap-gutter-md"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                      <div className="sm:col-span-2 flex flex-col gap-1">
                        <label
                          htmlFor="mcp-pat-name"
                          className="font-label text-label-md text-light-on-surface"
                        >
                          Agent Name
                        </label>
                        <input
                          id="mcp-pat-name"
                          type="text"
                          value={patName}
                          onChange={(e) => setPatName(e.target.value)}
                          placeholder="Claude Desktop MCP"
                          required
                          className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="mcp-pat-ttl"
                          className="font-label text-label-md text-light-on-surface"
                        >
                          Expiration
                        </label>
                        <select
                          id="mcp-pat-ttl"
                          value={patExpiresDays}
                          onChange={(e) => setPatExpiresDays(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        >
                          <option value={30}>30 days</option>
                          <option value={90}>90 days</option>
                          <option value={365}>365 days</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={creatingPat || selectedScopes.length === 0}
                      className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span
                        className="material-symbols-outlined text-[18px]"
                        aria-hidden="true"
                      >
                        key
                      </span>
                      <span className="font-label text-label-lg">
                        {creatingPat
                          ? "Generating Agent Token..."
                          : `Generate MCP Token for ${activeOrg.name}`}
                      </span>
                    </button>
                  </form>

                  {createdPat ? (
                    <div className="p-gutter-md rounded-md border border-light-primary bg-light-surface-container-lowest flex flex-col gap-gutter-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-light-on-surface">
                          One-Time Agent Token Ready
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyText("pat", createdPat.token)}
                          className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {copiedKey === "pat" ? "Copied Token" : "Copy Token"}
                        </button>
                      </div>
                      <p className="font-mono text-mono-sm text-light-on-surface bg-light-surface-container-low p-2.5 rounded border border-light-outline-variant break-all">
                        {createdPat.token}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Store this token now — it will not be shown again. Paste into your MCP client configuration:
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          mcp.json snippet
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void copyText(
                              "mcpjson",
                              buildMcpAgentConfigSnippet({
                                apiUrl: apiBaseUrl,
                                organizationId: activeOrg.id,
                                token: createdPat.token,
                                clientName: createdPat.name,
                              }),
                            )
                          }
                          className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {copiedKey === "mcpjson" ? "Copied Config" : "Copy mcp.json"}
                        </button>
                      </div>
                      <pre className="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-[11px] text-light-on-surface overflow-x-auto">
                        {buildMcpAgentConfigSnippet({
                          apiUrl: apiBaseUrl,
                          organizationId: activeOrg.id,
                          token: createdPat.token,
                          clientName: createdPat.name,
                        })}
                      </pre>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <h3 className="font-title text-title-md text-light-on-surface">
                        Issued Agent Access Tokens
                      </h3>
                      <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                        {pats.length} total
                      </span>
                    </div>

                    {pats.length === 0 ? (
                      <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low">
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          No personal access tokens issued for {activeOrg.name} yet.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {pats.map((pat) => {
                          const isRevoked = Boolean(pat.revokedAt);
                          const isRevoking = revokingPatId === pat.id;
                          return (
                            <div
                              key={pat.id}
                              className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-label text-label-md text-light-on-surface truncate">
                                    {pat.name}
                                  </span>
                                  {isRevoked ? (
                                    <span className="px-1.5 py-0.5 rounded bg-light-error-container text-light-on-error-container font-label text-[11px] whitespace-nowrap shrink-0">
                                      Revoked
                                    </span>
                                  ) : null}
                                </div>
                                <p className="font-mono text-[11px] text-light-on-surface-variant truncate tabular-nums">
                                  {pat.tokenPrefix}… · {pat.scopes.length} scopes · expires{" "}
                                  {formatShortDate(pat.expiresAt)}
                                </p>
                              </div>
                              {!isRevoked ? (
                                <button
                                  type="button"
                                  disabled={isRevoking}
                                  onClick={() => void handleRevokePat(pat.id)}
                                  className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:bg-light-error-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                                >
                                  {isRevoking ? "Revoking..." : "Revoke"}
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <form
                    onSubmit={handleCreateOAuthClient}
                    className="p-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex flex-col gap-gutter-md"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          {
                            id: "PUBLIC_PKCE",
                            label: "Interactive PKCE Client",
                            hint: "Authorization Code + Browser Consent",
                          },
                          {
                            id: "M2M_SERVICE",
                            label: "M2M Service Agent",
                            hint: "Client Credentials + Client Secret",
                          },
                        ] as const
                      ).map((opt) => (
                        <label
                          key={opt.id}
                          className={`p-2.5 rounded border cursor-pointer flex flex-col gap-0.5 ${
                            oauthClientProfile === opt.id
                              ? "border-light-primary bg-light-surface-container-low"
                              : "border-light-outline-variant bg-light-surface-container-lowest"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="oauthClientProfile"
                              checked={oauthClientProfile === opt.id}
                              onChange={() => setOauthClientProfile(opt.id)}
                            />
                            <span className="font-label text-label-md text-light-on-surface">
                              {opt.label}
                            </span>
                          </div>
                          <span className="font-body text-[11px] text-light-on-surface-variant pl-5">
                            {opt.hint}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="mcp-oauth-name"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        OAuth2 Client Name
                      </label>
                      <input
                        id="mcp-oauth-name"
                        type="text"
                        value={oauthClientName}
                        onChange={(e) => setOauthClientName(e.target.value)}
                        placeholder="Cursor MCP Agent"
                        required
                        className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                      />
                    </div>

                    {oauthClientProfile === "PUBLIC_PKCE" ? (
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="mcp-oauth-redirects"
                          className="font-label text-label-md text-light-on-surface"
                        >
                          Allowed Redirect URIs
                        </label>
                        <input
                          id="mcp-oauth-redirects"
                          type="text"
                          value={oauthRedirectUris}
                          onChange={(e) => setOauthRedirectUris(e.target.value)}
                          placeholder="http://127.0.0.1:8787/callback, https://..."
                          required
                          className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-body-sm text-light-on-surface focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="mcp-oauth-role"
                          className="font-label text-label-md text-light-on-surface"
                        >
                          Service Principal Role
                        </label>
                        <select
                          id="mcp-oauth-role"
                          value={oauthServiceRole}
                          onChange={(e) =>
                            setOauthServiceRole(
                              e.target.value === "admin" ? "admin" : "member",
                            )
                          }
                          className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        >
                          <option value="member">member</option>
                          <option value="admin">admin</option>
                        </select>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={creatingClient || selectedScopes.length === 0}
                      className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span
                        className="material-symbols-outlined text-[18px]"
                        aria-hidden="true"
                      >
                        hub
                      </span>
                      <span className="font-label text-label-lg">
                        {creatingClient
                          ? "Registering OAuth2 Client..."
                          : `Register OAuth 2.1 Client for ${activeOrg.name}`}
                      </span>
                    </button>
                  </form>

                  {createdClient ? (
                    <div className="p-gutter-md rounded-md border border-light-primary bg-light-surface-container-lowest flex flex-col gap-gutter-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-light-on-surface">
                          OAuth 2.1 Client Registered
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void copyText("clientId", createdClient.clientId)
                          }
                          className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {copiedKey === "clientId" ? "Copied ID" : "Copy Client ID"}
                        </button>
                      </div>
                      <p className="font-mono text-mono-sm text-light-on-surface bg-light-surface-container-low p-2 rounded border border-light-outline-variant break-all">
                        client_id: {createdClient.clientId}
                      </p>
                      {createdClient.clientSecret ? (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-label text-label-sm text-light-on-surface">
                              One-Time Client Secret
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void copyText(
                                  "clientSecret",
                                  createdClient.clientSecret!,
                                )
                              }
                              className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {copiedKey === "clientSecret"
                                ? "Copied Secret"
                                : "Copy Secret"}
                            </button>
                          </div>
                          <p className="font-mono text-mono-sm text-light-on-surface bg-light-surface-container-low p-2 rounded border border-light-outline-variant break-all">
                            {createdClient.clientSecret}
                          </p>
                          {createdClient.clientType === "M2M_SERVICE" ? (
                            <div className="flex flex-col gap-1 mt-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-label text-label-sm text-light-on-surface">
                                  Token Exchange Snippet (client_credentials)
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void copyText(
                                      "m2mCurl",
                                      `curl -X POST ${apiBaseUrl}/api/v1/oauth/token -H "Content-Type: application/x-www-form-urlencoded" -d "grant_type=client_credentials&client_id=${createdClient.clientId}&client_secret=${createdClient.clientSecret}"`,
                                    )
                                  }
                                  className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {copiedKey === "m2mCurl" ? "Copied cURL" : "Copy cURL"}
                                </button>
                              </div>
                              <p className="font-mono text-[11px] text-light-on-surface bg-light-surface-container-low p-2 rounded border border-light-outline-variant break-all">
                                {`curl -X POST ${apiBaseUrl}/api/v1/oauth/token -H "Content-Type: application/x-www-form-urlencoded" -d "grant_type=client_credentials&client_id=${createdClient.clientId}&client_secret=${createdClient.clientSecret}"`}
                              </p>
                              <p className="font-body text-[11px] text-light-on-surface-variant">
                                Both HTTP Basic auth and form-post credentials (client_secret_post) are supported.
                              </p>
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                      <p className="font-mono text-[11px] text-light-on-surface-variant break-all">
                        Authorization URL: {apiBaseUrl}/api/v1/oauth/authorize
                        {" · "}
                        Token URL: {apiBaseUrl}/api/v1/oauth/token
                      </p>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <h3 className="font-title text-title-md text-light-on-surface">
                        Registered OAuth2 Clients
                      </h3>
                      <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                        {oauthClients.length} total
                      </span>
                    </div>

                    {oauthClients.length === 0 ? (
                      <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low">
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          No OAuth2 clients registered for {activeOrg.name} yet.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {oauthClients.map((client) => {
                          const isRevoked = client.status === "REVOKED";
                          const isRevoking = revokingClientId === client.clientId;
                          const isRotating = rotatingClientId === client.clientId;
                          const canRotateSecret =
                            !isRevoked &&
                            (client.clientType === "M2M_SERVICE" ||
                              client.clientType === "CONFIDENTIAL");
                          return (
                            <div
                              key={client.id}
                              className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-label text-label-md text-light-on-surface truncate">
                                    {client.name}
                                  </span>
                                  {isRevoked ? (
                                    <span className="px-1.5 py-0.5 rounded bg-light-error-container text-light-on-error-container font-label text-[11px] whitespace-nowrap shrink-0">
                                      Revoked
                                    </span>
                                  ) : null}
                                </div>
                                <p className="font-mono text-[11px] text-light-on-surface-variant truncate">
                                  {client.clientId} · {client.clientType} ·{" "}
                                  {client.allowedScopes.length} scopes
                                </p>
                              </div>
                              {!isRevoked ? (
                                <div className="flex items-center gap-2 shrink-0">
                                  {canRotateSecret ? (
                                    <button
                                      type="button"
                                      disabled={isRotating || isRevoking}
                                      onClick={() =>
                                        void handleRotateOAuthClientSecret(client)
                                      }
                                      className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                                    >
                                      {isRotating ? "Rotating..." : "Rotate Secret"}
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    disabled={isRevoking || isRotating}
                                    onClick={() =>
                                      void handleRevokeOAuthClient(client.clientId)
                                    }
                                    className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:bg-light-error-container font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                                  >
                                    {isRevoking ? "Revoking..." : "Revoke"}
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <AuthStatusBanner
              tone="info"
              icon="corporate_fare"
              message="Select or create an organization above to generate MCP agent credentials."
            />
          )}
        </>
      )}
    </AuthSplitLayout>
  );
}
