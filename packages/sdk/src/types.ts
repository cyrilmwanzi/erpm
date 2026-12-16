import type { ScaceApiError } from "./errors.js";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export interface JsonObject {
  [key: string]: JsonValue;
}

export type SdkBinaryInput = Blob | ArrayBuffer | ArrayBufferView;

export interface SdkBinaryResponse {
  data: Uint8Array;
  contentType: string | null;
  contentDisposition: string | null;
  etag: string | null;
  arrayBuffer(): ArrayBuffer;
  blob(): Blob;
}

export interface SdkRequestOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  requestId?: string;
  organizationId?: string;
  organizationSlug?: string;
  locationId?: string;
  timeoutMs?: number;
  credentials?: RequestCredentials;
}

export interface ScaceOAuth2TokenSet {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  scope?: string;
  tokenType?: string;
}

export type ScaceAuthConfig =
  | { type: "none" }
  | { type: "pat"; token: string }
  | { type: "bearer"; token: string }
  | { type: "apiKey"; token: string }
  | {
      type: "customerBearer";
      token: string;
      refreshToken?: string;
      useCookieRefresh?: boolean;
      onTokenRefreshed?: (tokens: {
        accessToken: string;
        refreshToken: string;
        expiresAt: string;
        refreshExpiresAt: string;
      }) => void | Promise<void>;
    }
  | {
      type: "oauth2Bearer";
      accessToken: string;
      refreshToken?: string;
      clientId: string;
      tokenEndpoint?: string;
      onTokenRefreshed?: (tokens: ScaceOAuth2TokenSet) => void | Promise<void>;
      onAuthInvalid?: () => void | Promise<void>;
    }
  | { type: "deviceCredential"; credential: string; checkInToken?: string }
  | { type: "cookie"; credentials?: RequestCredentials }
  | {
      type: "oauth2ClientCredentials";
      clientId: string;
      clientSecret: string;
      scope?: string;
      tokenEndpoint?: string;
    }
  | {
      type: "custom";
      getHeaders: () =>
        | Record<string, string>
        | Promise<Record<string, string>>;
    };

export interface ScaceRequestHookContext {
  method: string;
  url: string;
  requestId: string;
}

export interface ScaceClientConfig {
  baseUrl: string;
  auth?: ScaceAuthConfig;
  organizationId?: string;
  organizationSlug?: string;
  locationId?: string;
  headers?: Record<string, string>;
  fetch?: typeof globalThis.fetch;
  credentials?: RequestCredentials;
  timeoutMs?: number;
  onRequest?: (context: ScaceRequestHookContext) => void | Promise<void>;
  onError?: (error: ScaceApiError) => void | Promise<void>;
}
