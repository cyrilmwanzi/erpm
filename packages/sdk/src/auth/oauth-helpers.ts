export interface PkceChallengePair {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  state: string;
}

export interface OAuthTokenResponse {
  token_type: string;
  access_token: string;
  expires_in: number;
  scope: string;
  refresh_token?: string;
  id_token?: string;
  device_id?: string;
}

export interface OAuthDeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete: string;
  expires_in: number;
  interval: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const nodeBuffer = (
    globalThis as {
      Buffer?: {
        from(data: Uint8Array): { toString(encoding: string): string };
      };
    }
  ).Buffer;
  const base64 =
    typeof globalThis.btoa === "function"
      ? globalThis.btoa(binary)
      : nodeBuffer
        ? nodeBuffer.from(bytes).toString("base64")
        : (() => {
            throw new Error("Base64 encoder unavailable in this runtime.");
          })();
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomUrlSafeString(byteLength: number): string {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== "function") {
    throw new Error("Web Crypto API getRandomValues is required for PKCE generation.");
  }
  const buf = new Uint8Array(byteLength);
  cryptoObj.getRandomValues(buf);
  return bytesToBase64Url(buf);
}

export function generateCodeVerifier(byteLength = 48): string {
  return randomUrlSafeString(Math.max(32, Math.min(96, byteLength)));
}

export async function deriveCodeChallengeS256(
  codeVerifier: string,
): Promise<string> {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle || typeof cryptoObj.subtle.digest !== "function") {
    throw new Error("Web Crypto SubtleCrypto is required to derive S256 PKCE challenges.");
  }
  const data = new TextEncoder().encode(codeVerifier);
  const digest = await cryptoObj.subtle.digest("SHA-256", data);
  return bytesToBase64Url(new Uint8Array(digest));
}

export async function createPkceChallenge(): Promise<PkceChallengePair> {
  const codeVerifier = generateCodeVerifier(48);
  const codeChallenge = await deriveCodeChallengeS256(codeVerifier);
  const state = randomUrlSafeString(24);
  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: "S256",
    state,
  };
}

export function buildOAuthAuthorizeUrl(params: {
  authPortalUrl: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string;
  scope?: string;
  organizationId?: string;
  resource?: string;
}): string {
  const base = params.authPortalUrl.replace(/\/+$/, "");
  const url = new URL(`${base}/oauth/consent`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", params.state);
  if (params.scope) {
    url.searchParams.set("scope", params.scope);
  }
  if (params.organizationId) {
    url.searchParams.set("organization_id", params.organizationId);
  }
  if (params.resource) {
    url.searchParams.set("resource", params.resource);
  }
  return url.toString();
}

async function postOAuthJson<T>(
  apiBaseUrl: string,
  path: string,
  body: Record<string, unknown>,
  fetchFn?: typeof globalThis.fetch,
): Promise<T> {
  const fetchImpl = fetchFn ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new Error("No fetch implementation available.");
  }
  const url = `${apiBaseUrl.replace(/\/+$/, "")}${path}`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const message =
      (parsed &&
        typeof parsed.error_description === "string" &&
        parsed.error_description) ||
      (parsed && typeof parsed.message === "string" && parsed.message) ||
      res.statusText ||
      `HTTP ${res.status}`;
    const err = new Error(message) as Error & {
      code?: string;
      statusCode?: number;
    };
    err.code =
      parsed && typeof parsed.error === "string"
        ? parsed.error
        : parsed && typeof parsed.code === "string"
          ? parsed.code
          : undefined;
    err.statusCode = res.status;
    throw err;
  }
  return (parsed ?? {}) as T;
}

export async function exchangeOAuthAuthorizationCode(params: {
  apiBaseUrl: string;
  clientId: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
  fetch?: typeof globalThis.fetch;
}): Promise<OAuthTokenResponse> {
  return postOAuthJson<OAuthTokenResponse>(
    params.apiBaseUrl,
    "/api/v1/oauth/token",
    {
      grant_type: "authorization_code",
      client_id: params.clientId,
      code: params.code,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
    },
    params.fetch,
  );
}

export async function refreshOAuthAccessToken(params: {
  apiBaseUrl: string;
  clientId: string;
  refreshToken: string;
  scope?: string;
  fetch?: typeof globalThis.fetch;
}): Promise<OAuthTokenResponse> {
  return postOAuthJson<OAuthTokenResponse>(
    params.apiBaseUrl,
    "/api/v1/oauth/token",
    {
      grant_type: "refresh_token",
      client_id: params.clientId,
      refresh_token: params.refreshToken,
      ...(params.scope ? { scope: params.scope } : {}),
    },
    params.fetch,
  );
}

export async function revokeOAuthToken(params: {
  apiBaseUrl: string;
  token: string;
  tokenTypeHint?: "access_token" | "refresh_token";
  clientId?: string;
  fetch?: typeof globalThis.fetch;
}): Promise<void> {
  await postOAuthJson<Record<string, unknown>>(
    params.apiBaseUrl,
    "/api/v1/oauth/revoke",
    {
      token: params.token,
      ...(params.tokenTypeHint ? { token_type_hint: params.tokenTypeHint } : {}),
      ...(params.clientId ? { client_id: params.clientId } : {}),
    },
    params.fetch,
  );
}

export async function requestOAuthDeviceCode(params: {
  apiBaseUrl: string;
  clientId: string;
  organizationId?: string;
  organizationSlug?: string;
  scope?: string;
  deviceIdentifier?: string;
  deviceName?: string;
  fetch?: typeof globalThis.fetch;
}): Promise<OAuthDeviceCodeResponse> {
  return postOAuthJson<OAuthDeviceCodeResponse>(
    params.apiBaseUrl,
    "/api/v1/oauth/device/code",
    {
      client_id: params.clientId,
      ...(params.organizationId ? { organization_id: params.organizationId } : {}),
      ...(params.organizationSlug
        ? { organization_slug: params.organizationSlug }
        : {}),
      ...(params.scope ? { scope: params.scope } : {}),
      ...(params.deviceIdentifier
        ? { device_identifier: params.deviceIdentifier }
        : {}),
      ...(params.deviceName ? { device_name: params.deviceName } : {}),
    },
    params.fetch,
  );
}
