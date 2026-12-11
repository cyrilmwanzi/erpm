import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "./AuthLayout.js";
import {
  clearPendingAuthFlow,
  completePendingOnboarding,
  formatAuthError,
  getBrowserSdk,
  loadPendingAuthFlow,
  sanitizeRedirectUrl,
  type FormattedAuthError,
  type MeProfile,
} from "../lib/api.js";

export interface AuthCallbackSearch {
  redirectTo?: string;
  next?: "create-organization";
  verified?: "success";
  error?: string;
  error_description?: string;
}

export function validateAuthCallbackSearch(
  search: Record<string, unknown>,
  extractRedirect: (s: Record<string, unknown>) => string | undefined,
): AuthCallbackSearch {
  const rawError =
    typeof search.error === "string" && search.error.trim().length > 0
      ? search.error.trim().slice(0, 200)
      : undefined;
  const rawErrorDesc =
    typeof search.error_description === "string" &&
    search.error_description.trim().length > 0
      ? search.error_description.trim().slice(0, 500)
      : undefined;

  return {
    redirectTo: extractRedirect(search),
    next:
      search.next === "create-organization"
        ? "create-organization"
        : undefined,
    verified: search.verified === "success" ? "success" : undefined,
    error: rawError,
    error_description: rawErrorDesc,
  };
}

function formatCallbackQueryError(
  errorCode: string,
  description?: string,
): FormattedAuthError {
  if (description) {
    return {
      message: description,
      code: errorCode,
      needsEmailVerification: false,
    };
  }
  const normalized = errorCode.toLowerCase();
  if (normalized === "access_denied") {
    return {
      message: "Authentication was cancelled or denied by the identity provider.",
      code: errorCode,
      needsEmailVerification: false,
    };
  }
  if (normalized === "invalid_token" || normalized === "token_expired") {
    return {
      message:
        "This verification or sign-in link has expired. Request a new code or sign in again.",
      code: errorCode,
      needsEmailVerification: false,
    };
  }
  return {
    message: `Authentication callback failed (${errorCode}). Please sign in again.`,
    code: errorCode,
    needsEmailVerification: false,
  };
}

export function AuthCallbackView({ search }: { search: AuthCallbackSearch }) {
  const navigate = useNavigate();
  const safeRedirectTo = sanitizeRedirectUrl(search.redirectTo);

  const [statusMessage, setStatusMessage] = useState<string>(
    "Completing authentication and checking your workspace session...",
  );
  const [error, setError] = useState<FormattedAuthError | null>(() =>
    search.error
      ? formatCallbackQueryError(search.error, search.error_description)
      : null,
  );

  useEffect(() => {
    if (search.error) {
      return;
    }

    let cancelled = false;
    async function finalizeCallback() {
      const sdk = getBrowserSdk();
      const pendingFlow = loadPendingAuthFlow();
      const effectiveRedirect =
        safeRedirectTo ?? sanitizeRedirectUrl(pendingFlow?.redirectTo);

      try {
        const session = (await sdk.auth.getSession().catch(() => null)) as {
          user?: { id?: string; emailVerified?: boolean };
        } | null;

        if (cancelled) return;

        if (!session?.user?.id) {
          await navigate({
            to: "/sign-in",
            search: {
              ...(effectiveRedirect ? { redirectTo: effectiveRedirect } : {}),
              ...(search.verified === "success"
                ? { verified: "success" as const }
                : {}),
              ...(search.next === "create-organization"
                ? { next: "create-organization" as const }
                : {}),
            },
          });
          return;
        }

        let acceptedOrCreated = false;
        if (pendingFlow) {
          setStatusMessage("Finalizing workspace onboarding...");
          try {
            const onboarding = await completePendingOnboarding(sdk, pendingFlow);
            acceptedOrCreated = Boolean(
              onboarding.acceptedInvitationOrgId || onboarding.createdOrgId,
            );
            clearPendingAuthFlow();
          } catch {
            // Non-fatal: workspaces view still surfaces pending invitations
          }
        }

        if (cancelled) return;

        const wantsCreateOrg =
          search.next === "create-organization" ||
          pendingFlow?.nextStep === "create-organization";

        if (wantsCreateOrg && !acceptedOrCreated) {
          await navigate({
            to: "/create-organization",
            search: {
              onboarding: "signup",
              ...(effectiveRedirect ? { redirectTo: effectiveRedirect } : {}),
            },
          });
          return;
        }

        if (!acceptedOrCreated) {
          const me = (await sdk.auth.me().catch(() => null)) as MeProfile | null;
          if (cancelled) return;
          if (
            me &&
            me.organizations.length === 0 &&
            (me.pendingInvitations?.length ?? 0) === 0
          ) {
            await navigate({
              to: "/create-organization",
              search: {
                onboarding: "signup",
                ...(effectiveRedirect ? { redirectTo: effectiveRedirect } : {}),
              },
            });
            return;
          }
        }

        if (effectiveRedirect) {
          setStatusMessage("Session verified. Redirecting to your application...");
          window.location.assign(effectiveRedirect);
          return;
        }

        await navigate({
          to: "/workspaces",
          search: {},
        });
      } catch (err) {
        if (!cancelled) {
          setError(formatAuthError(err));
        }
      }
    }

    void finalizeCallback();
    return () => {
      cancelled = true;
    };
  }, [navigate, safeRedirectTo, search.error, search.error_description, search.next, search.verified]);

  return (
    <AuthSplitLayout
      panelSubtitle="Identity & Access"
      panelTitle="Completing your Scace sign-in."
      panelDescription="Establishing your encrypted workspace session across ERP, POS, and Production."
      panelFooterLeft="OAUTH · SSO · ZERO-TRUST SESSION"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-3">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              verified_user
            </span>
            <p className="font-label text-label-lg text-light-on-primary">
              Verifying identity callback
            </p>
          </div>
          <p className="font-body text-body-sm text-light-on-primary-container">
            Validating session token, tenant permissions, and allowed destination URL.
          </p>
        </div>
      }
      topBar={
        <Link
          to="/sign-in"
          search={safeRedirectTo ? { redirectTo: safeRedirectTo } : {}}
          className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-100"
        >
          Back to Sign In
        </Link>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <Link
            to="/workspaces"
            className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
          >
            Workspaces
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          {error ? "Authentication failed" : "Signing you in..."}
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          {error
            ? "We could not complete your sign-in callback."
            : statusMessage}
        </p>
      </div>

      {error ? (
        <>
          <AuthErrorAlert error={error} />
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/sign-in"
              search={safeRedirectTo ? { redirectTo: safeRedirectTo } : {}}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
            >
              Try Signing In Again
            </Link>
            <Link
              to="/workspaces"
              className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container whitespace-nowrap shrink-0"
            >
              Go to Workspaces
            </Link>
          </div>
        </>
      ) : (
        <AuthStatusBanner
          tone="info"
          icon="sync"
          message={statusMessage}
        />
      )}
    </AuthSplitLayout>
  );
}
