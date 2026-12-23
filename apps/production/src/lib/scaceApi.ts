import { createScaceClient, isScaceApiError, type ScaceSdk } from "@scace/sdk";
import {
  createScaceFetchAdapter,
  isTauriDesktop,
  normalizeApiBaseUrl,
  type TauriInvokeFn,
} from "@/src/lib/tauriBridge";
import type { ConnectionConfig } from "@/src/types/scace";

/**
 * In-memory Bearer token used exclusively in web preview builds.
 * Never persisted to localStorage or sessionStorage.
 * On Tauri desktop builds, the token is captured, stored, and injected directly
 * by the Rust OS keyring proxy and never held in JavaScript memory.
 */
let webMemorySessionToken: string | null = null;

export function setWebSessionToken(token: string | null): void {
  webMemorySessionToken = token && token.trim() ? token.trim() : null;
}

export function getWebSessionToken(): string | null {
  return webMemorySessionToken;
}

export function hasWebSessionToken(): boolean {
  return Boolean(webMemorySessionToken);
}

export function clearWebSessionToken(): void {
  webMemorySessionToken = null;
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
 * - Standard `fetch` with in-memory Bearer token on web preview.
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
            if (!webMemorySessionToken) return {};
            return { Authorization: `Bearer ${webMemorySessionToken}` };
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
