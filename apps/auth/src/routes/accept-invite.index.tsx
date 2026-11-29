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
  type FormattedAuthError,
  type PendingOrganizationInvitation,
} from "../lib/api.js";

export const Route = createFileRoute("/accept-invite/")({
  head: () => ({
    meta: [{ title: "Accept Invite — Scace Auth" }],
  }),
  component: AcceptInviteLookupPage,
});

function extractInvitationId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    const segments = url.pathname.split("/").filter(Boolean);
    const acceptIdx = segments.lastIndexOf("accept-invite");
    if (acceptIdx >= 0 && segments[acceptIdx + 1]) {
      return segments[acceptIdx + 1]!;
    }
    const invIdx = segments.lastIndexOf("invitations");
    if (invIdx >= 0 && segments[invIdx + 1]) {
      return segments[invIdx + 1]!;
    }
    return segments[segments.length - 1] ?? trimmed;
  } catch {
    return trimmed;
  }
}

function AcceptInviteLookupPage() {
  const navigate = useNavigate();
  const [inviteInput, setInviteInput] = useState("");
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [myInvites, setMyInvites] = useState<PendingOrganizationInvitation[]>([]);
  const [loadingMine, setLoadingMine] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  async function loadMyInvitations() {
    setLoadingMine(true);
    try {
      const sdk = getBrowserSdk();
      const session = await sdk.auth.getSession().catch(() => null);
      if (!session?.user?.email) {
        setSignedInEmail(null);
        setMyInvites([]);
        return;
      }
      setSignedInEmail(session.user.email);
      const res = (await sdk.invitations.listMyInvitations()) as {
        items?: PendingOrganizationInvitation[];
      };
      setMyInvites(Array.isArray(res?.items) ? res.items : []);
    } catch {
      setMyInvites([]);
    } finally {
      setLoadingMine(false);
    }
  }

  useEffect(() => {
    void loadMyInvitations();
  }, []);

  async function handleAccept(inv: PendingOrganizationInvitation) {
    setProcessingId(inv.id);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.invitations.acceptInvitation(inv.id);
      await sdk.auth.setActiveOrganization({
        organizationId: inv.organization.id,
      });
      sdk.setOrganizationId(inv.organization.id);
      await navigate({ to: "/workspaces", search: {} });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setProcessingId(null);
    }
  }

  async function handleDecline(invId: string) {
    setProcessingId(invId);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getBrowserSdk();
      await sdk.invitations.rejectInvitation(invId);
      setStatusMessage("Invitation declined.");
      await loadMyInvitations();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setProcessingId(null);
    }
  }

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    const id = extractInvitationId(inviteInput);
    if (!id) {
      setError({
        message: "Paste an invitation code or invite link to continue.",
        needsEmailVerification: false,
      });
      return;
    }
    setError(null);
    await navigate({
      to: "/accept-invite/$invitationId",
      params: { invitationId: id },
    });
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Team Invitation"
      panelTitle="Join an existing Scace organization."
      panelDescription="Accept pending invitations for your signed-in email or paste an invitation code shared by your workspace administrator."
      panelFooterLeft="ROLE-SCOPED INVITE"
      panelFooterRight="Verified Invite"
      formMaxWidthClass="max-w-[480px]"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <p className="font-label text-label-lg text-light-on-primary">
            What happens next
          </p>
          <p className="font-body text-body-sm text-light-on-primary-container">
            1. Preview your invited organization, role, and granted modules.
          </p>
          <p className="font-body text-body-sm text-light-on-primary-container">
            2. Create your profile or sign in with your invited email.
          </p>
          <p className="font-body text-body-sm text-light-on-primary-container">
            3. Enter your workspace immediately with branch permissions active.
          </p>
        </div>
      }
      topBar={
        signedInEmail ? (
          <Link
            to="/workspaces"
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container transition-colors duration-100 whitespace-nowrap shrink-0"
          >
            <span className="font-label text-label-md">Back to Workspaces</span>
          </Link>
        ) : (
          <Link
            to="/sign-in"
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container transition-colors duration-100 whitespace-nowrap shrink-0"
          >
            <span className="font-label text-label-md">Back to Sign In</span>
          </Link>
        )
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Your session will be encrypted end-to-end
          </span>
          <Link
            to="/sign-up"
            className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
          >
            Create a new organization instead
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Organization Invitations
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          {signedInEmail
            ? `Review pending invitations for ${signedInEmail} or look up an invite token.`
            : "Paste the invite token from your invitation email to inspect and accept it."}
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

      {!loadingMine && signedInEmail && myInvites.length > 0 ? (
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-title text-title-md text-light-on-surface">
              Your Pending Invitations
            </h3>
            <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
              {myInvites.length} pending
            </span>
          </div>
          {myInvites.map((inv) => {
            const busy = processingId === inv.id;
            return (
              <div
                key={inv.id}
                className="p-gutter-md rounded-md border border-light-primary/40 bg-light-surface-container-low flex flex-col gap-gutter-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-light-on-surface truncate">
                      {inv.organization.name}
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                      role: {inv.role} · invited by {inv.inviter.name}
                    </p>
                  </div>
                  <Link
                    to="/accept-invite/$invitationId"
                    params={{ invitationId: inv.id }}
                    className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
                  >
                    Details
                  </Link>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDecline(inv.id)}
                    className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAccept(inv)}
                    className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {busy ? "Joining..." : "Accept & Join"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <form onSubmit={handleLookup} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="invite-code-input"
            className="font-label text-label-md text-light-on-surface"
          >
            Invitation Code or Link
          </label>
          <input
            id="invite-code-input"
            type="text"
            value={inviteInput}
            onChange={(e) => setInviteInput(e.target.value)}
            placeholder="inv_... or https://auth.scace.io/accept-invite/..."
            required
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md font-mono focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
          />
        </div>

        <button
          type="submit"
          className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
        >
          <span className="font-label text-label-lg">Continue to Invitation</span>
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
