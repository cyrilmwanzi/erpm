import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";
import {
  formatAuthError,
  getBrowserSdk,
  type FormattedAuthError,
} from "../lib/api.js";
import { resolveHostCustomerPortalSlug } from "../lib/customer-server.js";

export const Route = createFileRoute("/forgot-password")({
  validateSearch: (search: Record<string, unknown>): { email?: string } => ({
    email: typeof search.email === "string" ? search.email : undefined,
  }),
  beforeLoad: async () => {
    const hostSlug = await resolveHostCustomerPortalSlug();
    if (hostSlug) {
      throw redirect({
        to: "/",
        search: { mode: "forgot-password" },
      });
    }
  },
  head: () => ({
    meta: [{ title: "Forgot Password — Scace Auth" }],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const [email, setEmail] = useState(search.email ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  async function handleSendResetLink(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSentMessage(null);
    setSubmitting(true);

    try {
      const sdk = getBrowserSdk();
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const cleanEmail = email.trim().toLowerCase();
      await sdk.auth.requestPasswordReset({
        email: cleanEmail,
        redirectTo: `${origin}/reset-password`,
      });
      setSentMessage(
        `If an account exists for ${cleanEmail}, password reset instructions have been sent.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendResetOtp() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError({
        message: "Enter your work email address to receive a 6-digit reset OTP.",
        needsEmailVerification: false,
      });
      return;
    }

    setError(null);
    setSendingOtp(true);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.requestPasswordResetEmailOtp({ email: cleanEmail });
      await navigate({
        to: "/reset-password",
        search: {
          mode: "otp",
          email: cleanEmail,
        },
      });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSendingOtp(false);
    }
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Account Recovery"
      panelTitle="Recover access without losing your shift."
      panelDescription="We'll send a time-limited reset link to your verified work email. Active POS terminal sessions remain protected until you confirm."
      panelFooterLeft="AUDIT LOGGED · TLS 1.3"
      panelBody={
        <div className="flex flex-col gap-gutter-sm pt-2">
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              mark_email_read
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                1. Request Reset Link
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Single-use token valid for 15 minutes
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              password
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                2. Set New Password
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Automatically revokes older browser sessions
              </p>
            </div>
          </div>
        </div>
      }
      topBar={
        <Link
          to="/sign-in"
          className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container inline-flex items-center gap-1.5 transition-colors duration-100"
        >
          <span
            className="material-symbols-outlined text-[16px]"
            aria-hidden="true"
          >
            arrow_back
          </span>
          <span className="font-label text-label-md">Back to Sign In</span>
        </Link>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <span className="font-label text-label-sm">
            Need help? Contact IT Admin
          </span>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Reset your password
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Enter the work email associated with your Scace account and we&apos;ll send reset instructions.
        </p>
      </div>

      {sentMessage ? (
        <AuthStatusBanner
          tone="success"
          icon="mark_email_read"
          message={sentMessage}
        />
      ) : null}

      <AuthErrorAlert error={error} />

      <form onSubmit={handleSendResetLink} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="reset-email"
            className="font-label text-label-md text-light-on-surface"
          >
            Work Email
          </label>
          <input
            id="reset-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="marcus.vance@vektor.co.ke"
            autoComplete="email"
            required
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none transition-colors duration-100"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
        >
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            send
          </span>
          <span className="font-label text-label-lg">
            {submitting ? "Sending Reset Link..." : "Send Reset Link"}
          </span>
        </button>

        <button
          type="button"
          disabled={sendingOtp}
          onClick={() => void handleSendResetOtp()}
          className="w-full py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container disabled:opacity-60 font-label text-label-md transition-colors duration-100 cursor-pointer"
        >
          {sendingOtp
            ? "Sending 6-Digit OTP..."
            : "Send 6-Digit Email OTP Instead"}
        </button>
      </form>

      <div className="p-gutter-md rounded-md bg-info-container text-on-info-container flex items-start gap-2.5">
        <span
          className="material-symbols-outlined text-[18px] shrink-0 mt-0.5"
          aria-hidden="true"
        >
          info
        </span>
        <p className="font-body text-body-sm">
          Using a shared Scace POS terminal? Ask your branch supervisor to reset your 4-digit cashier PIN from Devices &amp; Terminals.
        </p>
      </div>
    </AuthSplitLayout>
  );
}
