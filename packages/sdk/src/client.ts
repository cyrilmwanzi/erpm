import {
  type BetterAuthClientNamespace,
  createBetterAuthNamespace,
} from "./auth/better-auth.js";
import { toScaceResult } from "./errors.js";
import {
  type AuthNamespace,
  createGeneratedNamespaces,
  type GeneratedSdkNamespaces,
} from "./generated/namespaces.js";
import { ScaceHttpClient } from "./http-client.js";
import type {
  ScaceAuthConfig,
  ScaceClientConfig,
  ScaceOAuth2TokenSet,
} from "./types.js";

export type ScaceAuthNamespace = BetterAuthClientNamespace & AuthNamespace;

export type ScaceSdk = Omit<GeneratedSdkNamespaces, "auth"> & {
  /** Unified authentication & identity suite (Better Auth + PATs + OAuth2 + Devices + SSO + Profile). */
  readonly auth: ScaceAuthNamespace;
  /** Underlying zero-dependency fetch transport client. */
  readonly http: ScaceHttpClient;
  /** Wrap any SDK call into a discriminated `{ ok: true; data } | { ok: false; error: ScaceApiError }` result. */
  readonly safe: typeof toScaceResult;
  /** Replace the active authentication configuration at runtime. */
  setAuth(auth: ScaceAuthConfig): void;
  /** Convenience helper to configure Bearer JWT or Better Auth session token. */
  setBearerToken(token: string): void;
  /** Configure OAuth2 Bearer access + refresh tokens with automatic 401 rotation. */
  setOAuthTokens(
    accessToken: string,
    options: {
      refreshToken?: string;
      clientId: string;
      tokenEndpoint?: string;
      onTokenRefreshed?: (tokens: ScaceOAuth2TokenSet) => void | Promise<void>;
      onAuthInvalid?: () => void | Promise<void>;
    },
  ): void;
  /** Convenience helper to configure a customer portal JWT with optional automatic refresh. */
  setCustomerToken(
    token: string,
    options?: {
      refreshToken?: string;
      useCookieRefresh?: boolean;
      onTokenRefreshed?: (tokens: {
        accessToken: string;
        refreshToken: string;
        expiresAt: string;
        refreshExpiresAt: string;
      }) => void | Promise<void>;
    },
  ): void;
  /** Convenience helper to configure a Personal Access Token (`scace_pat_*`). */
  setPat(token: string): void;
  /** Convenience helper to configure an initialized device credential (`scace_dev_*`) and optional check-in session token. */
  setDeviceCredential(credential: string, checkInToken?: string): void;
  /** Set or clear the `X-Device-Checkin-Token` header for operator-attributed device requests. */
  setDeviceCheckInToken(token: string | undefined): void;
  /** Clear active auth credentials (`{ type: "none" }`). */
  clearAuth(): void;
  /** Set or clear the default `X-Organization-Id` header for organization-scoped requests. */
  setOrganizationId(organizationId: string | undefined): void;
  /** Set or clear the default `X-Organization-Slug` header for organization-scoped requests. */
  setOrganizationSlug(organizationSlug: string | undefined): void;
  /** Set or clear the default `X-Location-Id` header for branch-scoped requests. */
  setLocationId(locationId: string | undefined): void;
};

export function createScaceClient(config: ScaceClientConfig): ScaceSdk {
  const http = new ScaceHttpClient(config);
  const generated = createGeneratedNamespaces(http);
  const betterAuth = createBetterAuthNamespace(http);

  const auth: ScaceAuthNamespace = {
    ...betterAuth,
    ...generated.auth,
  };

  const { auth: _generatedAuth, ...domainNamespaces } = generated;

  return {
    ...domainNamespaces,
    auth,
    http,
    safe: toScaceResult,
    setAuth: (nextAuth) => http.setAuth(nextAuth),
    setBearerToken: (token) => http.setBearerToken(token),
    setOAuthTokens: (accessToken, options) =>
      http.setOAuthTokens(accessToken, options),
    setCustomerToken: (token, options) => http.setCustomerToken(token, options),
    setPat: (token) => http.setPat(token),
    setDeviceCredential: (credential, checkInToken) =>
      http.setDeviceCredential(credential, checkInToken),
    setDeviceCheckInToken: (token) => http.setDeviceCheckInToken(token),
    clearAuth: () => http.clearAuth(),
    setOrganizationId: (organizationId) => http.setOrganizationId(organizationId),
    setOrganizationSlug: (organizationSlug) => http.setOrganizationSlug(organizationSlug),
    setLocationId: (locationId) => http.setLocationId(locationId),
  };
}
