import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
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

export const Route = createFileRoute("/oauth/device")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { user_code?: string } => ({
    user_code:
      typeof search.user_code === "string"
        ? search.user_code
        : typeof search.userCode === "string"
          ? search.userCode
          : "",
  }),
  head: () => ({
    meta: [{ title: "Authorize Device — Scace Auth" }],
  }),
  component: DeviceAuthorizationPage,
});

function DeviceAuthorizationPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const [userCode, setUserCode] = useState(search.user_code ?? "");
  const [deviceName, setDeviceName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  async function submitDecision(decision: "APPROVE" | "DENY") {
    setError(null);
    setStatusMessage(null);
    const cleanedCode = userCode.trim().toUpperCase();
    if (cleanedCode.length < 4) {
      setError({
        message: "Enter the pairing code displayed on your POS or production terminal.",
        needsEmailVerification: false,
      });
      return;
    }

    setSubmitting(true);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.oauth.verifyDeviceCode({
        userCode: cleanedCode,
        decision,
        ...(deviceName.trim() ? { deviceName: deviceName.trim() } : {}),
      });
      setStatusMessage(
        decision === "APPROVE"
          ? `Terminal code ${cleanedCode} has been approved. You can return to the POS register.`
          : `Terminal code ${cleanedCode} was denied.`,
      );
      setUserCode("");
    } catch (err) {
      const formatted = formatAuthError(err);
      if (formatted.statusCode === 401) {
        await navigate({
          to: "/sign-in",
          search: {
            redirectTo: `/oauth/device${cleanedCode ? `?user_code=${encodeURIComponent(cleanedCode)}` : ""}`,
          },
        });
        return;
      }
      setError(formatted);
    } finally {
      setSubmitting(false);
    }
  }

  function handleApproveSubmit(e: FormEvent) {
    e.preventDefault();
    void submitDecision("APPROVE");
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Terminal & Device Authorization"
      panelTitle="Pair a POS register or floor terminal."
      panelDescription="Supervisors can approve RFC 8628 device verification codes for shared checkout counters and factory production kiosks."
      panelFooterLeft="RFC 8628 · DEVICE CODE"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-md">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              point_of_sale
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                Branch &amp; Kiosk Controls
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Requires an active workspace session with device approval permissions.
              </p>
            </div>
          </div>
        </div>
      }
      topBar={
        <Link
          to="/workspaces"
          className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md transition-colors duration-100"
        >
          Workspaces
        </Link>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <Link
            to="/sign-in"
            className="font-label text-label-sm text-light-primary hover:underline"
          >
            Standard Work Sign-In
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Approve POS Terminal Code
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Enter the code displayed on the device screen to bind it to your active organization.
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

      <form onSubmit={handleApproveSubmit} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="device-user-code"
            className="font-label text-label-md text-light-on-surface"
          >
            Terminal Verification Code
          </label>
          <input
            id="device-user-code"
            type="text"
            value={userCode}
            onChange={(e) => setUserCode(e.target.value.toUpperCase())}
            placeholder="ABCD-1234"
            required
            className="w-full px-3 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-headline-md font-mono tracking-widest uppercase focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="device-label"
            className="font-label text-label-md text-light-on-surface"
          >
            Terminal Label (Optional)
          </label>
          <input
            id="device-label"
            type="text"
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            placeholder="Westlands Counter 02"
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void submitDecision("DENY")}
            className="py-2.5 px-4 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-lg disabled:opacity-60 cursor-pointer"
          >
            Deny
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="py-2.5 px-4 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-60 cursor-pointer"
          >
            {submitting ? "Approving..." : "Approve Terminal"}
          </button>
        </div>
      </form>
    </AuthSplitLayout>
  );
}
