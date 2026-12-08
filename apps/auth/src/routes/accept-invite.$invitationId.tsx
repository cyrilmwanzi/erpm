import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { usePostHog } from "@posthog/react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
  PasswordField,
} from "../components/AuthLayout.js";
import {
  formatAuthError,
  getBrowserSdk,
  posthogEnabled,
  savePendingAuthFlow,
  type FormattedAuthError,
  type PendingOrganizationInvitation,
} from "../lib/api.js";

export const Route = createFileRoute("/accept-invite/$invitationId")({
  head: () => ({
    meta: [{ title: "Accept Invite — Scace Auth" }],
  }),
  component: AcceptInvitePage,
});

function formatExpiryLabel(expiresAtIso: string, expired?: boolean): string {
  if (expired) return "EXPIRED";
  const diffMs = new Date(expiresAtIso).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return "EXPIRED";
  const hours = Math.max(1, Math.round(diffMs / (1000 * 60 * 60)));
  return `EXPIRES IN ${hours} HOUR${hours === 1 ? "" : "S"}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return "SC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

function AcceptInvitePage() {
  const { invitationId } = Route.useParams();
  const navigate = useNavigate();
  const posthog = usePostHog();

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<PendingOrganizationInvitation | null>(null);
  const [loadError, setLoadError] = useState<FormattedAuthError | null>(null);

  const [existingAccount, setExistingAccount] = useState(false);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [sessionVerified, setSessionVerified] = useState(false);

  const [emailInput, setEmailInput] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sdk = getBrowserSdk();

    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const [previewRes, sessionRes] = await Promise.all([
          sdk.invitations.getInvitationPreview(invitationId),
          sdk.auth.getSession().catch(() => null),
        ]);
        if (cancelled) return;
        const preview = previewRes as PendingOrganizationInvitation;
        setInvite(preview);
        if (preview.email) {
          setEmailInput(preview.email);
        }
        if (sessionRes?.user?.email) {
          setSessionEmail(sessionRes.user.email);
          setSessionVerified(Boolean(sessionRes.user.emailVerified));
          setExistingAccount(true);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(formatAuthError(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [invitationId]);

  const isPending =
    invite !== null && invite.status === "pending" && !invite.expired;

  const isSignedInAsInvitedUser = Boolean(
    sessionEmail &&
      invite &&
      (!invite.email || sessionEmail.toLowerCase() === invite.email.toLowerCase()),
  );

  const isWrongSignedInAccount = Boolean(
    sessionEmail &&
      invite?.email &&
      sessionEmail.toLowerCase() !== invite.email.toLowerCase(),
  );

  async function handleSwitchAccount() {
    setSwitchingAccount(true);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.signOut();
    } catch {
      // ignore signOut errors
    } finally {
      setSessionEmail(null);
      setSessionVerified(false);
      setExistingAccount(true);
      setPassword("");
      setSwitchingAccount(false);
    }
  }

  async function handleDecline() {
    if (!invite) return;
    setDeclining(true);
    setError(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.invitations.rejectInvitation(invite.id);
      await navigate({ to: "/workspaces", search: {} });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setDeclining(false);
    }
  }

  async function handleAccept(e: FormEvent) {
    e.preventDefault();
    if (!invite) return;

    setError(null);
    setSubmitting(true);
    const sdk = getBrowserSdk();
    const targetEmail = (invite.email ?? emailInput).trim().toLowerCase();

    try {
      if (isSignedInAsInvitedUser) {
        if (!sessionVerified) {
          savePendingAuthFlow({
            email: targetEmail,
            mode: "email-verification",
            pendingInvitationId: invite.id,
            pendingInvitationOrgId: invite.organization.id,
          });
          await sdk.auth.sendVerificationOtp({
            email: targetEmail,
            type: "email-verification",
          });
          await navigate({
            to: "/verify-otp",
            search: { email: targetEmail, mode: "email-verification" },
          });
          return;
        }
        await sdk.invitations.acceptInvitation(invite.id);
        if (posthogEnabled) {
          posthog.capture("organization_invitation_accepted", {
            source: "invite_page",
            account_type: "signed_in",
          });
        }
        await sdk.auth.setActiveOrganization({
          organizationId: invite.organization.id,
        });
        sdk.setOrganizationId(invite.organization.id);
        await navigate({ to: "/workspaces", search: {} });
        return;
      }

      if (existingAccount) {
        const signInRes = await sdk.auth.signInWithEmail(
          {
            email: targetEmail,
            password,
            rememberMe: true,
          },
          { autoApplyToken: true },
        );
        if (!signInRes.user?.emailVerified) {
          savePendingAuthFlow({
            email: targetEmail,
            mode: "email-verification",
            pendingInvitationId: invite.id,
            pendingInvitationOrgId: invite.organization.id,
          });
          await sdk.auth.sendVerificationOtp({
            email: targetEmail,
            type: "email-verification",
          });
          await navigate({
            to: "/verify-otp",
            search: { email: targetEmail, mode: "email-verification" },
          });
          return;
        }

        await sdk.invitations.acceptInvitation(invite.id);
        if (posthogEnabled) {
          posthog.capture("organization_invitation_accepted", {
            source: "invite_page",
            account_type: "existing",
          });
        }
        await sdk.auth.setActiveOrganization({
          organizationId: invite.organization.id,
        });
        sdk.setOrganizationId(invite.organization.id);
        await navigate({ to: "/workspaces", search: {} });
        return;
      }

      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const signUpRes = await sdk.auth.signUpWithEmail(
        {
          name: fullName.trim(),
          email: targetEmail,
          password,
          callbackURL: `${origin}/accept-invite/${encodeURIComponent(invite.id)}`,
        },
        { autoApplyToken: true },
      );

      if (signUpRes.user?.emailVerified && signUpRes.token) {
        await sdk.invitations.acceptInvitation(invite.id);
        if (posthogEnabled) {
          posthog.capture("organization_invitation_accepted", {
            source: "invite_page",
            account_type: "new",
          });
        }
        await sdk.auth.setActiveOrganization({
          organizationId: invite.organization.id,
        });
        sdk.setOrganizationId(invite.organization.id);
        await navigate({ to: "/workspaces", search: {} });
        return;
      }

      savePendingAuthFlow({
        email: targetEmail,
        mode: "email-verification",
        pendingInvitationId: invite.id,
        pendingInvitationOrgId: invite.organization.id,
      });
      await sdk.auth.sendVerificationOtp({
        email: targetEmail,
        type: "email-verification",
      });
      await navigate({
        to: "/verify-otp",
        search: { email: targetEmail, mode: "email-verification" },
      });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  const orgName = invite?.organization.name ?? "Scace Organization";
  const inviterName = invite?.inviter.name ?? "Workspace Admin";
  const assignedRole = invite?.role ?? "member";
  const grantedAppsLabel =
    invite && invite.grantedApps.length > 0
      ? invite.grantedApps.join(" · ")
      : "Vektor ERP · Scace POS · Vektor Production";

  return (
    <AuthSplitLayout
      panelSubtitle="Team Invitation"
      panelTitle={`You've been invited to join ${orgName}.`}
      panelDescription="Complete your profile or confirm your active session below to activate your assigned roles, branch access, and terminal credentials."
      panelFooterLeft={
        invite
          ? formatExpiryLabel(invite.expiresAt, invite.expired)
          : "PENDING INVITATION"
      }
      panelFooterRight={isPending ? "Verified Invite" : "Invite Status"}
      formMaxWidthClass="max-w-[440px]"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-md">
          <div className="flex items-center gap-3 pb-gutter-sm border-b border-light-outline">
            <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary border border-light-outline flex items-center justify-center font-headline text-title-md shrink-0">
              {getInitials(inviterName)}
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-lg text-light-on-primary truncate">
                Invited by {inviterName}
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container truncate">
                {orgName}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-body text-body-sm text-light-on-primary-container">
                Assigned Role
              </span>
              <span className="font-label text-label-md text-light-on-primary capitalize">
                {assignedRole}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-body text-body-sm text-light-on-primary-container">
                Workspace Slug
              </span>
              <span className="font-mono text-mono-sm text-light-on-primary truncate">
                {invite?.organization.slug || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-body text-body-sm text-light-on-primary-container">
                Invite Token
              </span>
              <span className="font-mono text-mono-sm text-light-on-primary truncate max-w-[180px]">
                {invitationId}
              </span>
            </div>
          </div>
        </div>
      }
      topBar={
        <>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Wrong account?
          </span>
          <Link
            to="/sign-in"
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container transition-colors duration-100 whitespace-nowrap shrink-0"
          >
            <span className="font-label text-label-md">Sign In Instead</span>
          </Link>
        </>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Your session will be encrypted end-to-end
          </span>
          <span className="font-label text-label-sm">
            Need help? Contact Workspace Admin
          </span>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Accept your invitation
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          {isSignedInAsInvitedUser
            ? "Your account session is active. Accept below to join the workspace."
            : "Confirm your details and set a password to join the team."}
        </p>
      </div>

      {loading ? (
        <div className="p-gutter-lg rounded-md border border-light-outline-variant bg-light-surface-container-low flex items-center gap-3">
          <span className="font-body text-body-md text-light-on-surface-variant">
            Loading invitation details...
          </span>
        </div>
      ) : null}

      <AuthErrorAlert error={loadError} />

      {invite && !isPending ? (
        <AuthStatusBanner
          tone="warning"
          icon="warning"
          message={
            invite.expired
              ? "This invitation has expired. Ask your workspace administrator to send a new invite."
              : `This invitation has status "${invite.status}" and can no longer be accepted.`
          }
        />
      ) : null}

      {invite ? (
        <>
          <div className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-3">
            <div>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                Granted App Access
              </p>
              <p className="font-body text-body-md text-light-on-surface mt-0.5">
                {grantedAppsLabel}
              </p>
            </div>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded shrink-0 ${
                isPending
                  ? "bg-success-container text-on-success-container"
                  : "bg-warning-container text-on-warning-container"
              }`}
            >
              <span className="font-label text-label-sm">
                {isPending ? "Pre-approved" : invite.status}
              </span>
            </span>
          </div>

          {isWrongSignedInAccount ? (
            <div className="p-gutter-md rounded-md border border-warning/40 bg-warning-container text-on-warning-container flex flex-col gap-2">
              <p className="font-body text-body-sm">
                Signed in as <span className="font-mono">{sessionEmail}</span>, but this invitation was issued for <span className="font-mono">{invite.email}</span>.
              </p>
              <button
                type="button"
                disabled={switchingAccount}
                onClick={() => void handleSwitchAccount()}
                className="self-start px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {switchingAccount
                  ? "Signing out..."
                  : "Sign Out & Switch to Invited Email"}
              </button>
            </div>
          ) : null}

          <AuthErrorAlert error={error} />

          <form onSubmit={handleAccept} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="invite-email"
                className="font-label text-label-md text-light-on-surface"
              >
                Invited Email
              </label>
              <input
                id="invite-email"
                type="email"
                value={invite.email ?? emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                readOnly={Boolean(invite.email)}
                required
                className={`w-full px-3 py-2 rounded border border-light-outline-variant text-body-md focus:outline-none ${
                  invite.email
                    ? "bg-light-surface-container text-light-on-surface-variant"
                    : "bg-light-surface-container-low text-light-on-surface focus:bg-light-surface-container-lowest focus:border-light-primary"
                }`}
              />
            </div>

            {isSignedInAsInvitedUser ? (
              <AuthStatusBanner
                tone="info"
                icon="verified_user"
                message={`Signed in as ${sessionEmail}. Click below to join ${orgName}.`}
              />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {existingAccount
                      ? "Sign in with your existing password"
                      : "New to Scace? Create your account profile"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExistingAccount((prev) => !prev)}
                    className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                  >
                    {existingAccount
                      ? "Create new account"
                      : "I already have an account"}
                  </button>
                </div>

                {!existingAccount ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="invite-name"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        Full Name
                      </label>
                      <input
                        id="invite-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Elena Rostova"
                        required
                        className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="invite-phone"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        Phone (Alerts)
                      </label>
                      <input
                        id="invite-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+254 712 348 910"
                        className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md font-mono focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                      />
                    </div>
                  </div>
                ) : null}

                <PasswordField
                  id="invite-password"
                  label={existingAccount ? "Your Password" : "Set Password"}
                  value={password}
                  onChange={setPassword}
                  placeholder="••••••••••••"
                  autoComplete={
                    existingAccount ? "current-password" : "new-password"
                  }
                  minLength={existingAccount ? 1 : 12}
                  showPassword={showPassword}
                  onToggleShow={() => setShowPassword((prev) => !prev)}
                />
              </>
            )}

            <button
              type="submit"
              disabled={submitting || !isPending || isWrongSignedInAccount}
              className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 mt-1 transition-colors duration-100 cursor-pointer"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                check_circle
              </span>
              <span className="font-label text-label-lg">
                {submitting
                  ? "Joining Workspace..."
                  : isSignedInAsInvitedUser && !sessionVerified
                    ? "Verify Email & Join Workspace"
                    : "Accept Invite & Join Workspace"}
              </span>
            </button>

            {isSignedInAsInvitedUser && isPending ? (
              <button
                type="button"
                disabled={declining || submitting}
                onClick={() => void handleDecline()}
                className="w-full py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md disabled:opacity-60 cursor-pointer"
              >
                {declining ? "Declining Invitation..." : "Decline Invitation"}
              </button>
            ) : null}
          </form>
        </>
      ) : null}
    </AuthSplitLayout>
  );
}
