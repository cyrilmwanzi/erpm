import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";

const ALLOWED_OAUTH_CALLBACK_PARAMS = [
  "code",
  "state",
  "iss",
  "error",
  "error_description",
] as const;

export const Route = createFileRoute("/android/callback")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    code?: string;
    state?: string;
    iss?: string;
    error?: string;
    error_description?: string;
  } => ({
    code: typeof search.code === "string" ? search.code : undefined,
    state: typeof search.state === "string" ? search.state : undefined,
    iss: typeof search.iss === "string" ? search.iss : undefined,
    error: typeof search.error === "string" ? search.error : undefined,
    error_description:
      typeof search.error_description === "string"
        ? search.error_description
        : undefined,
  }),
  head: () => ({
    meta: [{ title: "Return to Scace Android — Scace Auth" }],
  }),
  component: AndroidOAuthCallbackPage,
});

function buildStrictAndroidDeepLink(search: {
  code?: string;
  state?: string;
  iss?: string;
  error?: string;
  error_description?: string;
}): string | null {
  if (!search.code && !search.error) {
    return null;
  }
  const params = new URLSearchParams();
  for (const key of ALLOWED_OAUTH_CALLBACK_PARAMS) {
    const val = search[key];
    if (typeof val === "string" && val.length > 0) {
      params.set(key, val);
    }
  }
  const qs = params.toString();
  return qs ? `scace://oauth/callback?${qs}` : "scace://oauth/callback";
}

function AndroidOAuthCallbackPage() {
  const search = Route.useSearch();

  const deepLink = useMemo(
    () => buildStrictAndroidDeepLink(search),
    [search],
  );

  useEffect(() => {
    if (deepLink && typeof window !== "undefined") {
      window.location.replace(deepLink);
    }
  }, [deepLink]);

  return (
    <AuthSplitLayout
      panelSubtitle="Android App Handoff"
      panelTitle="Returning to Scace Android."
      panelDescription="Your authorization response is ready to hand back to the Scace Workforce Android app."
      panelFooterLeft="SCACE ANDROID · PKCE CALLBACK"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Target App
            </span>
            <span className="font-mono text-mono-sm text-light-on-primary">
              android.scace.io
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-primary-container">
              Redirect Target
            </span>
            <span className="font-mono text-mono-sm text-light-on-primary">
              scace://oauth/callback
            </span>
          </div>
        </div>
      }
      topBar={
        <Link
          to="/workspaces"
          search={{}}
          className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
        >
          Workspaces
        </Link>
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
          Complete Android Sign-In
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Tap the button below if the Scace Android app did not open
          automatically.
        </p>
      </div>

      <div className="flex flex-col gap-gutter-md">
        {search.error ? (
          <AuthErrorAlert
            error={{
              message:
                search.error_description ||
                `Authorization failed (${search.error}).`,
              needsEmailVerification: false,
            }}
          />
        ) : null}

        {!deepLink ? (
          <AuthErrorAlert
            error={{
              message:
                "Missing OAuth authorization code or error details in callback URL.",
              needsEmailVerification: false,
            }}
          />
        ) : (
          <>
            <AuthStatusBanner
              tone={search.error ? "warning" : "success"}
              icon={search.error ? "warning" : "open_in_new"}
              message={
                search.code
                  ? "Authorization code received. Opening Scace Android…"
                  : "Authorization response ready. Returning to Scace Android…"
              }
            />
            <a
              href={deepLink}
              className="btn-primary h-11 w-full inline-flex items-center justify-center rounded-sm text-center"
            >
              Open Scace Android App
            </a>
          </>
        )}
      </div>
    </AuthSplitLayout>
  );
}
