import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
  PasswordField,
} from "../components/AuthLayout.js";
import {
  formatAuthError,
  getBrowserSdk,
  type FormattedAuthError,
} from "../lib/api.js";
import { resolveHostCustomerPortalSlug } from "../lib/customer-server.js";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { token?: string; mode?: "otp" | "token"; email?: string } => ({
    token: typeof search.token === "string" ? search.token : undefined,
    mode: search.mode === "otp" ? "otp" : "token",
    email: typeof search.email === "string" ? search.email : undefined,
  }),
  beforeLoad: async () => {
    const hostSlug = await resolveHostCustomerPortalSlug();
    if (hostSlug) {
      throw redirect({
        to: "/",
        search: { mode: "reset-password" },
      });
    }
  },
  head: () => ({
    meta: [{ title: "Set New Password — Scace Auth" }],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const isOtpMode = search.mode === "otp" || (!search.token && Boolean(search.email));
  const [email, setEmail] = useState(search.email ?? "");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 12) {
      setError({
        message: "Password must be at least 12 characters long.",
        needsEmailVerification: false,
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setError({
        message: "Passwords do not match.",
        needsEmailVerification: false,
      });
      return;
    }

    setSubmitting(true);
    try {
      const sdk = getBrowserSdk();
      if (isOtpMode) {
        await sdk.auth.resetPasswordEmailOtp({
          email: email.trim().toLowerCase(),
          otp: otp.trim(),
          password: newPassword,
        });
      } else {
        if (!search.token) {
          throw new Error(
            "Reset token is missing. Request a new password reset link or Email OTP.",
          );
        }
        await sdk.auth.resetPassword({
          token: search.token,
          newPassword,
        });
      }

      await navigate({
        to: "/sign-in",
        search: {
          reset: "success",
          ...(email.trim() ? { email: email.trim() } : {}),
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
      panelSubtitle="Account Recovery"
      panelTitle="Set a new password for your workspace."
      panelDescription="Completing this step updates your credentials across Vektor ERP, Scace POS, and Production and revokes older browser sessions."
      panelFooterLeft="AUDIT LOGGED · TLS 1.3"
      panelBody={
        <div className="flex flex-col gap-gutter-sm pt-2">
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container opacity-70">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              check_circle
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                1. Recovery Verified
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                {isOtpMode ? "6-digit Email OTP requested" : "Reset token provided"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container border border-light-outline">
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
          <Link
            to="/forgot-password"
            className="font-label text-label-sm text-light-primary hover:underline"
          >
            Request a new code
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Choose a new password
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          {isOtpMode
            ? "Enter the 6-digit verification code from your email and choose a strong password."
            : "Set a new password of at least 12 characters for your account."}
        </p>
      </div>

      {!isOtpMode && !search.token ? (
        <AuthStatusBanner
          tone="warning"
          icon="warning"
          message="No reset token was found in the URL. Request a reset link or use a 6-digit Email OTP."
        />
      ) : null}

      <AuthErrorAlert error={error} />

      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        {isOtpMode ? (
          <>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reset-otp-email"
                className="font-label text-label-md text-light-on-surface"
              >
                Work Email
              </label>
              <input
                id="reset-otp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reset-otp-code"
                className="font-label text-label-md text-light-on-surface"
              >
                6-Digit Recovery Code
              </label>
              <input
                id="reset-otp-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                required
                className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md font-mono tracking-[0.3em] tabular-nums focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>
          </>
        ) : null}

        <PasswordField
          id="new-password"
          label="New Password"
          value={newPassword}
          onChange={setNewPassword}
          placeholder="••••••••••••"
          autoComplete="new-password"
          minLength={12}
          showPassword={showPassword}
          onToggleShow={() => setShowPassword((prev) => !prev)}
          hint="Minimum 12 characters with a symbol or number"
        />

        <PasswordField
          id="confirm-password"
          label="Confirm Password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          placeholder="••••••••••••"
          autoComplete="new-password"
          minLength={12}
          showPassword={showPassword}
          onToggleShow={() => setShowPassword((prev) => !prev)}
        />

        <button
          type="submit"
          disabled={submitting || (!isOtpMode && !search.token)}
          className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
        >
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            verified_user
          </span>
          <span className="font-label text-label-lg">
            {submitting ? "Updating Password..." : "Update Password"}
          </span>
        </button>
      </form>
    </AuthSplitLayout>
  );
}
