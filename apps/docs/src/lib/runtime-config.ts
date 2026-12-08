export interface ScaceDocsRuntimeConfig {
  apiUrl: string;
  publicApiUrl: string;
  authPortalUrl: string;
}

declare global {
  interface Window {
    __SCACE_DOCS_RUNTIME_CONFIG__?: Partial<ScaceDocsRuntimeConfig>;
  }
}

export function getDocsRuntimeConfig(): ScaceDocsRuntimeConfig {
  if (typeof window !== "undefined") {
    const winCfg = window.__SCACE_DOCS_RUNTIME_CONFIG__;
    return {
      apiUrl: winCfg?.apiUrl?.trim() || "",
      publicApiUrl: winCfg?.publicApiUrl?.trim() || "",
      authPortalUrl: winCfg?.authPortalUrl?.trim() || "",
    };
  }

  const env = typeof process !== "undefined" ? process.env : {};
  const apiUrl = (
    env.SCACE_API_URL ||
    env.API_URL ||
    env.VITE_API_URL ||
    env.SCACE_DEFAULT_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const publicApiUrl = (
    env.SCACE_PUBLIC_API_URL ||
    env.PUBLIC_API_URL ||
    env.VITE_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const authPortalUrl = (
    env.AUTH_PORTAL_URL ||
    env.SCACE_AUTH_BASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  return {
    apiUrl,
    publicApiUrl,
    authPortalUrl,
  };
}

export function resolveDocsExampleBaseUrl(): string {
  const cfg = getDocsRuntimeConfig();
  return cfg.publicApiUrl || "https://api.scace.example";
}
