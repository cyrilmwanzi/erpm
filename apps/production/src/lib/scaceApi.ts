import { createScaceClient, isScaceApiError, type ScaceSdk } from "@scace/sdk";
import {
  createScaceFetchAdapter,
  isTauriDesktop,
  normalizeApiBaseUrl,
  type TauriInvokeFn,
} from "@/src/lib/tauriBridge";
import type { ConnectionConfig } from "@/src/types/scace";

export const WEB_SESSION_TOKEN_KEY = "scace_production_web_session_token_v1";

/**
 * Web preview Bearer token cache backed by Web Storage:
 * - Persists to `localStorage` when `rememberMe` is true (survives tab close and reload).
 * - Persists to `sessionStorage` when `rememberMe` is false (survives reload in the same tab).
 * On Tauri desktop builds, the token is captured, stored, and injected directly
 * by the Rust OS keyring proxy and is never read from or written to Web Storage.
 */
let webMemorySessionToken: string | null = null;

function getSafeStorage(kind: "local" | "session"): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function readStoredWebToken(): string | null {
  if (isTauriDesktop()) return null;
  for (const kind of ["local", "session"] as const) {
    try {
      const val = getSafeStorage(kind)?.getItem(WEB_SESSION_TOKEN_KEY);
      if (val && val.trim()) {
        return val.trim();
      }
    } catch {
      // Ignore storage access errors (e.g., restricted iframes / private mode)
    }
  }
  return null;
}

function removeStoredWebToken(kind: "local" | "session"): void {
  try {
    getSafeStorage(kind)?.removeItem(WEB_SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function setWebSessionToken(token: string | null, rememberMe = true): void {
  const normalized = token && token.trim() ? token.trim() : null;
  webMemorySessionToken = normalized;
  if (isTauriDesktop()) return;

  if (!normalized) {
    removeStoredWebToken("local");
    removeStoredWebToken("session");
    return;
  }

  const primary: "local" | "session" = rememberMe ? "local" : "session";
  const secondary: "local" | "session" = rememberMe ? "session" : "local";
  removeStoredWebToken(secondary);
  try {
    getSafeStorage(primary)?.setItem(WEB_SESSION_TOKEN_KEY, normalized);
  } catch {
    // Keep in-memory token active even if Web Storage is unavailable
  }
}

export function getWebSessionToken(): string | null {
  if (isTauriDesktop()) return null;
  if (webMemorySessionToken) return webMemorySessionToken;
  const stored = readStoredWebToken();
  if (stored) {
    webMemorySessionToken = stored;
  }
  return webMemorySessionToken;
}

export function hasWebSessionToken(): boolean {
  return Boolean(getWebSessionToken());
}

export function clearWebSessionToken(): void {
  webMemorySessionToken = null;
  removeStoredWebToken("local");
  removeStoredWebToken("session");
}

export function extractApiErrorMessage(err: unknown, fallback = "API request failed."): string {
  if (isScaceApiError(err)) {
    const base = err.message || fallback;
    if (err.requestId) {
      return `${base} (ref: ${err.requestId})`;
    }
    return base;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export interface LiveScaceClientOptions {
  onUnauthorized?: (path: string) => void;
  invoker?: TauriInvokeFn;
  forceTauri?: boolean;
}

/**
 * Creates a live, typed `@scace/sdk` client routed transparently through:
 * - Tauri v2 Rust `api_proxy` with OS keyring session injection on desktop.
 * - Standard `fetch` with persisted web Bearer token on web preview.
 */
export function createScaceApiClient(
  getConfig: () => ConnectionConfig,
  options?: LiveScaceClientOptions,
): ScaceSdk {
  const cfg = getConfig();
  const baseUrl = normalizeApiBaseUrl(cfg.baseUrl);
  const usingTauri = options?.forceTauri ?? isTauriDesktop();

  const fetchAdapter = createScaceFetchAdapter(
    () => {
      const current = getConfig();
      return {
        baseUrl: normalizeApiBaseUrl(current.baseUrl),
        orgId: current.orgId || undefined,
        orgSlug: current.orgSlug || undefined,
        branchId: current.branchId || undefined,
      };
    },
    {
      invoker: options?.invoker,
      forceTauri: usingTauri,
    },
  );

  return createScaceClient({
    baseUrl,
    fetch: fetchAdapter,
    organizationId: cfg.orgId || undefined,
    organizationSlug: cfg.orgSlug || undefined,
    locationId: cfg.branchId || undefined,
    timeoutMs: 30_000,
    auth: usingTauri
      ? { type: "none" }
      : {
          type: "custom",
          getHeaders: (): Record<string, string> => {
            const token = getWebSessionToken();
            if (!token) return {};
            return { Authorization: `Bearer ${token}` };
          },
        },
    onError: (err) => {
      if (
        err.statusCode === 401 &&
        !err.path.startsWith("/api/v1/auth/erp/") &&
        !err.path.startsWith("/api/auth/") &&
        !err.path.startsWith("/api/v1/health")
      ) {
        options?.onUnauthorized?.(err.path);
      }
    },
  });
}
