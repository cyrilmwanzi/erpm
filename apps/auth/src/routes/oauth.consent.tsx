import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";
import {
  formatAuthError,
  getBrowserSdk,
  type FormattedAuthError,
  type MeProfile,
} from "../lib/api.js";

interface ConsentPreview {
  client: {
    clientId: string;
    name: string;
    description?: string | null;
    clientType: string;
    appCategory: string;
    isFirstParty: boolean;
    requireConsent: boolean;
  };
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  organizations?: Array<{
    id: string;
    name: string;
    slug: string;
    role: string;
  }>;
  activeOrganizationId?: string | null;
  requiresOrganizationSwitch?: boolean;
  redirectUri: string;
  state: string | null;
  scopes: string[];
}

export const Route = createFileRoute("/oauth/consent")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    client_id: string;
    redirect_uri: string;
    organization_id?: string;
    scope?: string;
    state?: string;
    code_challenge: string;
    code_challenge_method: string;
    resource?: string;
    nonce?: string;
    device_identifier?: string;
    device_name?: string;
    device_os_version?: string;
    device_app_version?: string;
  } => ({
    client_id:
      typeof search.client_id === "string"
        ? search.client_id
        : typeof search.clientId === "string"
          ? search.clientId
          : "",
    redirect_uri:
      typeof search.redirect_uri === "string"
        ? search.redirect_uri
        : typeof search.redirectUri === "string"
          ? search.redirectUri
          : "",
    organization_id:
      typeof search.organization_id === "string"
        ? search.organization_id
        : typeof search.organizationId === "string"
          ? search.organizationId
          : undefined,
    scope: typeof search.scope === "string" ? search.scope : undefined,
    state: typeof search.state === "string" ? search.state : undefined,
    code_challenge:
      typeof search.code_challenge === "string"
        ? search.code_challenge
        : typeof search.codeChallenge === "string"
          ? search.codeChallenge
          : "",
    code_challenge_method:
      typeof search.code_challenge_method === "string"
        ? search.code_challenge_method
        : typeof search.codeChallengeMethod === "string"
          ? search.codeChallengeMethod
          : "S256",
    resource: typeof search.resource === "string" ? search.resource : undefined,
    nonce: typeof search.nonce === "string" ? search.nonce : undefined,
    device_identifier:
      typeof search.device_identifier === "string"
        ? search.device_identifier
        : typeof search.deviceIdentifier === "string"
          ? search.deviceIdentifier
          : undefined,
    device_name:
      typeof search.device_name === "string"
        ? search.device_name
        : typeof search.deviceName === "string"
          ? search.deviceName
          : undefined,
    device_os_version:
      typeof search.device_os_version === "string"
        ? search.device_os_version
        : typeof search.deviceOsVersion === "string"
          ? search.deviceOsVersion
          : undefined,
    device_app_version:
      typeof search.device_app_version === "string"
        ? search.device_app_version
        : typeof search.deviceAppVersion === "string"
          ? search.deviceAppVersion
          : undefined,
  }),
  head: () => ({
    meta: [{ title: "Authorize Application — Scace Auth" }],
  }),
  component: OAuthConsentPage,
});

function OAuthConsentPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [switchingOrg, setSwitchingOrg] = useState(false);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [preview, setPreview] = useState<ConsentPreview | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [autoApproving, setAutoApproving] = useState(false);
  const [error, setError] = useState<FormattedAuthError | null>(null);
  const autoApprovedRef = useRef(false);

  async function redirectToSignIn() {
    const currentUrl =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/oauth/consent";
    await navigate({
      to: "/sign-in",
      search: { redirectTo: currentUrl },
    });
  }

  async function approveConsent(
    targetProfile: MeProfile,
    targetPreview: ConsentPreview,
  ) {
    setSubmitting(true);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      if (
        targetPreview.requiresOrganizationSwitch ||
        targetProfile.activeOrganizationId !== targetPreview.organization.id
      ) {
        await sdk.auth.setActiveOrganization({
          organizationId: targetPreview.organization.id,
        });
      }
      sdk.setOrganizationId(targetPreview.organization.id);

      const result = (await sdk.auth.oauth.authorizePost(
        {
          responseType: "code",
          clientId: search.client_id,
          redirectUri: search.redirect_uri,
          organizationId: targetPreview.organization.id,
          scope: search.scope,
          state: search.state,
          resource: search.resource,
          codeChallenge: search.code_challenge,
          codeChallengeMethod: "S256",
          nonce: search.nonce,
          deviceIdentifier: search.device_identifier,
          deviceName: search.device_name,
          deviceOsVersion: search.device_os_version,
          deviceAppVersion: search.device_app_version,
          responseMode: "json",
        },
        {
          headers: {
            "X-Organization-Id": targetPreview.organization.id,
          },
        },
      )) as { redirectTo?: string };

      if (result?.redirectTo) {
        window.location.assign(result.redirectTo);
      } else {
        setAutoApproving(false);
        setSubmitting(false);
      }
    } catch (err) {
      setError(formatAuthError(err));
      setAutoApproving(false);
      setSubmitting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function loadConsent() {
      if (!search.client_id || !search.redirect_uri || !search.code_challenge) {
        setError({
          message:
            "Missing required OAuth2 PKCE parameters (client_id, redirect_uri, code_challenge).",
          needsEmailVerification: false,
        });
        setLoading(false);
        return;
      }
      if (search.code_challenge_method !== "S256") {
        setError({
          message:
            "Unsupported code_challenge_method. Only S256 PKCE challenges are accepted.",
          needsEmailVerification: false,
        });
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const sdk = getBrowserSdk();
        const session = (await sdk.auth.getSession().catch(() => null)) as {
          user?: { id?: string } | null;
        } | null;
        if (cancelled) return;
        if (!session?.user?.id) {
          await redirectToSignIn();
          return;
        }

        const [meRes, previewRes] = await Promise.all([
          sdk.auth.me(),
          sdk.auth.oauth.authorizePreview({
            client_id: search.client_id,
            redirect_uri: search.redirect_uri,
            organization_id: search.organization_id,
            scope: search.scope,
            state: search.state,
            resource: search.resource,
            code_challenge: search.code_challenge,
            code_challenge_method: search.code_challenge_method,
          }),
        ]);
        if (cancelled) return;

        const nextProfile = meRes as MeProfile;
        const nextPreview = previewRes as ConsentPreview;
        setProfile(nextProfile);
        setPreview(nextPreview);

        if (
          !autoApprovedRef.current &&
          nextPreview.client.isFirstParty &&
          !nextPreview.client.requireConsent &&
          Boolean(nextPreview.organization?.id) &&
          nextProfile.user.emailVerified !== false
        ) {
          autoApprovedRef.current = true;
          setAutoApproving(true);
          setLoading(false);
          await approveConsent(nextProfile, nextPreview);
          return;
        }
      } catch (err) {
        if (cancelled) return;
        const formatted = formatAuthError(err);
        if (formatted.statusCode === 401) {
          await redirectToSignIn();
          return;
        }
        setError(formatted);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadConsent();
    return () => {
      cancelled = true;
    };
  }, [
    navigate,
    search.client_id,
    search.code_challenge,
    search.code_challenge_method,
    search.organization_id,
    search.redirect_uri,
    search.resource,
    search.scope,
    search.state,
  ]);

  async function handleWorkspaceSwitch(nextOrgId: string) {
    if (!nextOrgId || nextOrgId === preview?.organization.id) return;
    setSwitchingOrg(true);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.setActiveOrganization({ organizationId: nextOrgId });
      sdk.setOrganizationId(nextOrgId);
      const [meRes, previewRes] = await Promise.all([
        sdk.auth.me(),
        sdk.auth.oauth.authorizePreview({
          client_id: search.client_id,
          redirect_uri: search.redirect_uri,
          organization_id: nextOrgId,
          scope: search.scope,
          state: search.state,
          resource: search.resource,
          code_challenge: search.code_challenge,
          code_challenge_method:
            search.code_challenge_method === "S256" ? "S256" : undefined,
        }),
      ]);
      setProfile(meRes as MeProfile);
      setPreview(previewRes as ConsentPreview);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSwitchingOrg(false);
    }
  }

  async function handleApprove() {
    if (!preview || !profile) return;
    await approveConsent(profile, preview);
  }

  function handleDeny() {
    if (!search.redirect_uri) return;
    try {
      const url = new URL(search.redirect_uri);
      const protocol = url.protocol.toLowerCase();
      if (
        protocol === "javascript:" ||
        protocol === "data:" ||
        protocol === "file:" ||
        protocol === "vbscript:"
      ) {
        void navigate({ to: "/workspaces", search: {} });
        return;
      }
      url.searchParams.set("error", "access_denied");
      if (search.state) {
        url.searchParams.set("state", search.state);
      }
      window.location.assign(url.toString());
    } catch {
      void navigate({ to: "/workspaces", search: {} });
    }
  }

  const activeOrgName =
    profile?.organizations.find((o) => o.id === profile.activeOrganizationId)
      ?.name ?? null;

  return (
    <AuthSplitLayout
      panelSubtitle="OAuth2 PKCE Authorization"
      panelTitle={`Authorize ${preview?.client.name ?? "connected app"}.`}
      panelDescription="Review the requested permissions and target organization context before issuing an authorization code."
      panelFooterLeft="OAUTH 2.1 · PKCE S256"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Target Organization
            </span>
            <span className="font-label text-label-md text-light-on-primary truncate">
              {preview?.organization.name ?? "Active Workspace"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Signed In User
            </span>
            <span className="font-mono text-mono-sm text-light-on-primary truncate max-w-[190px]">
              {profile?.user.email ?? "—"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Client ID
            </span>
            <span className="font-mono text-mono-sm text-light-on-primary truncate max-w-[190px]">
              {search.client_id || "—"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Category
            </span>
            <span className="font-body text-body-sm text-light-on-primary">
              {preview?.client.appCategory || "APPLICATION"}
            </span>
          </div>
        </div>
      }
      topBar={
        <div className="flex items-center gap-gutter-sm">
          <Link
            to="/mcp"
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            MCP Agents
          </Link>
          <Link
            to="/workspaces"
            search={{
              redirectTo:
                typeof window !== "undefined"
                  ? `${window.location.pathname}${window.location.search}`
                  : undefined,
            }}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            Switch Workspace
          </Link>
        </div>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <span className="font-mono text-mono-sm">REDIRECT VERIFIED</span>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          {autoApproving
            ? `Signing in to ${preview?.client.name ?? "application"}`
            : "Application Permission Request"}
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          {autoApproving
            ? `Verified your Scace session for ${preview?.organization.name ?? "your workspace"}. Redirecting now...`
            : preview
              ? `${preview.client.name} is requesting scoped access to ${preview.organization.name}.`
              : "Validating OAuth2 client registration and requested scopes."}
        </p>
      </div>

      {loading || autoApproving ? (
        <div className="p-gutter-lg rounded-md border border-light-outline-variant bg-light-surface-container-low">
          <p className="font-body text-body-md text-light-on-surface-variant">
            {autoApproving
              ? `Redirecting back to ${preview?.client.name ?? "your application"}...`
              : "Verifying client application..."}
          </p>
        </div>
      ) : null}

      <AuthErrorAlert error={error} />

      {preview && !autoApproving ? (
        <>
          {preview.requiresOrganizationSwitch ? (
            <AuthStatusBanner
              tone="info"
              icon="swap_horiz"
              message={`This application belongs to ${preview.organization.name}${activeOrgName ? ` (currently viewing ${activeOrgName})` : ""}. Approving switches your session context to ${preview.organization.name}.`}
            />
          ) : null}

          {preview.client.description ? (
            <AuthStatusBanner
              tone="info"
              icon="info"
              message={preview.client.description}
            />
          ) : null}

          {preview.organizations && preview.organizations.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="consent-workspace"
                className="font-label text-label-md text-light-on-surface"
              >
                Target Workspace Organization
              </label>
              <select
                id="consent-workspace"
                value={preview.organization.id}
                onChange={(e) => void handleWorkspaceSwitch(e.target.value)}
                disabled={switchingOrg || submitting}
                className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              >
                {preview.organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} ({org.slug}) — {org.role}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="p-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
            <p className="font-label text-label-md text-light-on-surface">
              Requested Scopes
            </p>
            <div className="flex flex-wrap gap-1.5">
              {preview.scopes.map((scope) => (
                <span
                  key={scope}
                  className="px-2 py-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface"
                >
                  {scope}
                </span>
              ))}
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant pt-1 break-all">
              Redirecting back to:{" "}
              <span className="font-mono">{preview.redirectUri}</span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              disabled={submitting}
              onClick={handleDeny}
              className="py-2.5 px-4 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-lg disabled:opacity-60 cursor-pointer"
            >
              Deny Access
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleApprove()}
              className="py-2.5 px-4 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-60 cursor-pointer"
            >
              {submitting ? "Authorizing..." : "Approve & Authorize"}
            </button>
          </div>
        </>
      ) : null}
    </AuthSplitLayout>
  );
}
