import type { ConnectionConfig } from "@/src/types/scace";

export interface ScaceApiRequest {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body?: unknown;
  orgId?: string;
  branchId?: string;
}

export interface ScaceApiResponse<T = unknown> {
  ok: boolean;
  status: number;
  latencyMs: number;
  source: "mock" | "tauri-proxy";
  data: T;
  error?: string;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

/**
 * Platform-aware transport bridge for Scace Production.
 * In mock mode (default for testing), requests resolve immediately without network I/O.
 * In desktop Tauri v2 builds with live mode enabled later, requests route strictly
 * through the Rust `api_proxy` command to prevent browser CORS errors and keep tokens
 * isolated in the operating system's encrypted credential store.
 */
export async function scaceProxyRequest<T>(
  req: ScaceApiRequest,
  config: ConnectionConfig,
): Promise<ScaceApiResponse<T>> {
  const started = performance.now();

  if (config.mockMode || !isTauriDesktop()) {
    return {
      ok: true,
      status: 200,
      latencyMs: Math.max(12, Math.round(performance.now() - started + 16)),
      source: "mock",
      data: {
        mock: true,
        path: req.path,
        baseUrl: config.baseUrl,
        schema: config.schemaVersion,
      } as T,
    };
  }

  const { invoke } = await import("@tauri-apps/api/core");
  const response = await invoke<ScaceApiResponse<T>>("api_proxy", {
    request: {
      method: req.method,
      path: req.path,
      body: req.body ?? null,
      org_id: req.orgId ?? config.orgId,
      branch_id: req.branchId ?? config.branchId,
    },
  });

  return {
    ...response,
    source: "tauri-proxy",
    latencyMs: Math.round(performance.now() - started),
  };
}

export async function saveDesktopCredential(key: string, secretValue: string): Promise<boolean> {
  if (!isTauriDesktop()) {
    // Web preview stays strictly mock-only and never persists real API tokens in browser storage.
    return false;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<boolean>("vault_set_secret", { key, value: secretValue });
}

export async function hasDesktopCredential(key: string): Promise<boolean> {
  if (!isTauriDesktop()) {
    return false;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<boolean>("vault_has_secret", { key });
}
