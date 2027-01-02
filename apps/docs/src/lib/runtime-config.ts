export interface ScaceDocsRuntimeConfig {
  apiUrl: string;
  publicApiUrl: string;
  authPortalUrl: string;
  docsUrl: string;
  appUrl: string;
}

declare global {
  interface Window {
    __SCACE_DOCS_RUNTIME_CONFIG__?: Partial<ScaceDocsRuntimeConfig>;
  }
}

export const DEFAULT_API_URL = "https://api.scace.io";
export const DEFAULT_AUTH_URL = "https://auth.scace.io";
export const DEFAULT_DOCS_URL = "https://docs.scace.io";
export const DEFAULT_APP_URL = "https://app.scace.io";

export function getDocsRuntimeConfig(): ScaceDocsRuntimeConfig {
  if (typeof window !== "undefined") {
    const winCfg = window.__SCACE_DOCS_RUNTIME_CONFIG__;
    return {
      apiUrl: winCfg?.apiUrl?.trim() || "",
      publicApiUrl: winCfg?.publicApiUrl?.trim() || "",
      authPortalUrl: winCfg?.authPortalUrl?.trim() || "",
      docsUrl: winCfg?.docsUrl?.trim() || "",
      appUrl: winCfg?.appUrl?.trim() || "",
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
  const docsUrl = (
    env.DOCS_URL ||
    env.SCACE_DOCS_URL ||
    env.VITE_DOCS_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const appUrl = (
    env.APP_URL ||
    env.SCACE_APP_URL ||
    env.VITE_APP_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  return {
    apiUrl,
    publicApiUrl,
    authPortalUrl,
    docsUrl,
    appUrl,
  };
}

export function resolveDocsExampleBaseUrl(): string {
  const cfg = getDocsRuntimeConfig();
  return cfg.publicApiUrl || DEFAULT_API_URL;
}

export function resolveDocsSiteUrl(): string {
  const cfg = getDocsRuntimeConfig();
  if (cfg.docsUrl) return cfg.docsUrl;
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return DEFAULT_DOCS_URL;
}

export function resolveAuthPortalUrl(): string {
  const cfg = getDocsRuntimeConfig();
  return cfg.authPortalUrl || DEFAULT_AUTH_URL;
}

export function resolveAppUrl(): string {
  const cfg = getDocsRuntimeConfig();
  return cfg.appUrl || DEFAULT_APP_URL;
}
