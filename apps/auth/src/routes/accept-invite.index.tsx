import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { AuthErrorAlert, AuthSplitLayout } from "../components/AuthLayout.js";
import type { FormattedAuthError } from "../lib/api.js";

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
  const [error, setError] = useState<FormattedAuthError | null>(null);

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
      panelDescription="Enter the invitation code or paste the invite link shared by your workspace administrator to preview your assigned role and join."
      panelFooterLeft="ROLE-SCOPED INVITE"
      panelFooterRight="Verified Invite"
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
        <Link
          to="/sign-in"
          className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container transition-colors duration-100"
        >
          <span className="font-label text-label-md">Back to Sign In</span>
        </Link>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Your session will be encrypted end-to-end
          </span>
          <Link
            to="/sign-up"
            className="font-label text-label-sm text-light-primary hover:underline"
          >
            Create a new organization instead
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Enter invitation code
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Paste the invite token from your invitation email to inspect and accept it.
        </p>
      </div>

      <AuthErrorAlert error={error} />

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
