import { resolvePasskeyOrigins } from "./android-assetlinks.utils.js";

const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f-\u009f]/;
const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const SECOND_LEVEL_PUBLIC_SUFFIXES = new Set<string>([
  "co.uk",
  "org.uk",
  "ac.uk",
  "gov.uk",
  "com.au",
  "net.au",
  "org.au",
  "co.nz",
  "co.ke",
  "or.ke",
  "go.ke",
  "ac.ke",
  "co.za",
  "com.br",
  "com.mx",
  "co.jp",
  "co.kr",
  "co.in",
  "com.sg",
  "com.hk",
  "com.tw",
]);

const SHARED_PAAS_HOSTING_DOMAINS = new Set<string>([
  "onrender.com",
  "herokuapp.com",
  "vercel.app",
  "netlify.app",
  "pages.dev",
  "fly.dev",
  "railway.app",
  "up.railway.app",
  "workers.dev",
  "appspot.com",
  "azurewebsites.net",
  "cloudfront.net",
  "github.io",
  "gitlab.io",
  "ngrok.io",
  "ngrok-free.app",
  "nip.io",
  "sslip.io",
  "xip.io",
  "trycloudflare.com",
  "koyeb.app",
  "zeabur.app",
  "ondigitalocean.app",
  "amazonaws.com",
  "googleusercontent.com",
  "run.app",
  "web.app",
  "firebaseapp.com",
]);

const SCACE_SERVICE_SUBDOMAIN_PREFIXES = [
  "customers.auth.",
  "api.",
  "auth.",
  "app.",
  "erp.",
  "pos.",
  "production.",
  "docs.",
] as const;

export interface BetterAuthTrustedOriginEnv {
  APP_URL: string;
  AUTH_PORTAL_URL: string;
  POS_APP_URL?: string | null;
  PRODUCTION_APP_URL?: string | null;
  BETTER_AUTH_URL: string;
  OAUTH_ISSUER_URL?: string | null;
  CORS_ALLOWED_ORIGINS: string[];
  BETTER_AUTH_CORS?: string[];
  BETTER_AUTH_TRUSTED_ORIGINS?: string[];
  AUTH_ALLOWED_REDIRECT_ORIGINS?: string[];
  CUSTOMER_ALLOWED_REDIRECT_ORIGINS?: string[];
  PASSKEY_ALLOWED_ORIGINS?: string[];
  TENANT_APP_DOMAIN: string;
  CUSTOMER_AUTH_DOMAIN: string;
  AUTH_COOKIE_DOMAIN?: string | null;
  ANDROID_APP_PACKAGE_NAME?: string;
  ANDROID_APP_SHA256_FINGERPRINTS?: string[];
  ANDROID_ADDITIONAL_ASSET_LINKS?: Array<{
    packageName: string;
    sha256CertFingerprints: string[];
    relations?: string[];
  }>;
}

function isIpOrLoopbackHost(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return (
    clean === "localhost" ||
    clean.endsWith(".localhost") ||
    clean === "::1" ||
    clean.includes(":") ||
    IPV4_REGEX.test(clean)
  );
}

function canExpandSubdomainWildcard(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  if (!clean || clean.includes("*") || clean.includes("?")) {
    return false;
  }
  if (isIpOrLoopbackHost(clean)) {
    return false;
  }
  const labels = clean.split(".").filter(Boolean);
  if (labels.length < 2) {
    return false;
  }
  if (labels.length === 2 && SECOND_LEVEL_PUBLIC_SUFFIXES.has(clean)) {
    return false;
  }
  return true;
}

function isPublicOrSharedSuffix(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  if (!clean || clean.includes("*") || clean.includes("?")) {
    return true;
  }
  if (isIpOrLoopbackHost(clean)) {
    return true;
  }
  const labels = clean.split(".").filter(Boolean);
  if (labels.length < 2) {
    return true;
  }
  if (SECOND_LEVEL_PUBLIC_SUFFIXES.has(clean)) {
    return true;
  }
  for (const paasDomain of SHARED_PAAS_HOSTING_DOMAINS) {
    if (clean === paasDomain || clean.endsWith(`.${paasDomain}`)) {
      return true;
    }
  }
  return false;
}

function extractHostname(rawUrlOrDomain: string | undefined | null): string | null {
  if (!rawUrlOrDomain) {
    return null;
  }
  const cleaned = rawUrlOrDomain
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
  if (!cleaned || CONTROL_CHAR_REGEX.test(cleaned)) {
    return null;
  }
  try {
    const parsed = /^https?:\/\//i.test(cleaned)
      ? new URL(cleaned)
      : new URL(`https://${cleaned.split(/[/?#]/)[0] ?? ""}`);
    const host = parsed.hostname.trim().toLowerCase().replace(/^\.+/, "");
    return host || null;
  } catch {
    return null;
  }
}

function extractRegistrableParentDomain(hostname: string): string | null {
  const clean = hostname.trim().toLowerCase().replace(/^\.+/, "");
  if (!clean || isPublicOrSharedSuffix(clean)) {
    return null;
  }
  const labels = clean.split(".").filter(Boolean);
  if (labels.length < 2) {
    return null;
  }
  if (labels.length >= 3) {
    const lastTwo = labels.slice(-2).join(".");
    if (SECOND_LEVEL_PUBLIC_SUFFIXES.has(lastTwo)) {
      if (labels.length < 3) {
        return null;
      }
      return labels.slice(-3).join(".");
    }
  }
  return labels.slice(-2).join(".");
}

export function resolveAuthCookieDomain(
  env: Pick<
    BetterAuthTrustedOriginEnv,
    "APP_URL" | "AUTH_PORTAL_URL" | "BETTER_AUTH_URL" | "TENANT_APP_DOMAIN" | "AUTH_COOKIE_DOMAIN"
  >,
): string | null {
  const explicit = extractHostname(env.AUTH_COOKIE_DOMAIN);
  if (explicit) {
    if (isPublicOrSharedSuffix(explicit)) {
      return null;
    }
    return `.${explicit}`;
  }

  const deploymentHosts = [
    extractHostname(env.BETTER_AUTH_URL),
    extractHostname(env.APP_URL),
  ].filter((h): h is string => Boolean(h));

  // Only emit cross-subdomain cookies when the active API/App deployment runs on a real custom domain
  // (e.g. api.scace.io / auth.scace.io / app.scace.io), not on localhost or shared PaaS preview domains.
  const activeCustomHost = deploymentHosts.find((h) => !isPublicOrSharedSuffix(h));
  if (!activeCustomHost) {
    return null;
  }

  const activeParent = extractRegistrableParentDomain(activeCustomHost);
  if (!activeParent) {
    return null;
  }

  const tenantHost = extractHostname(env.TENANT_APP_DOMAIN);
  const authPortalHost = extractHostname(env.AUTH_PORTAL_URL);
  const sharesParentDomain =
    (tenantHost !== null &&
      (tenantHost === activeParent || tenantHost.endsWith(`.${activeParent}`))) ||
    (authPortalHost !== null &&
      (authPortalHost === activeParent || authPortalHost.endsWith(`.${activeParent}`)));

  if (sharesParentDomain) {
    return `.${activeParent}`;
  }

  return null;
}

export function deriveSiblingScacePortalOrigins(
  rawUrlOrDomain: string | undefined | null,
): string[] {
  if (!rawUrlOrDomain) {
    return [];
  }
  const cleaned = rawUrlOrDomain
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
  if (
    !cleaned ||
    cleaned === "*" ||
    cleaned.includes("*") ||
    cleaned.includes("?") ||
    CONTROL_CHAR_REGEX.test(cleaned)
  ) {
    return [];
  }

  let protocol = "https:";
  let hostname = "";
  let portSuffix = "";

  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      if (parsed.username || parsed.password) {
        return [];
      }
      protocol = parsed.protocol.toLowerCase();
      hostname = parsed.hostname.toLowerCase();
      portSuffix = parsed.port ? `:${parsed.port}` : "";
    } catch {
      return [];
    }
  } else if (cleaned.includes("://")) {
    return [];
  } else {
    const hostCandidate = cleaned.split(/[/?#]/)[0]?.trim().toLowerCase() ?? "";
    if (!hostCandidate || hostCandidate.includes("@") || /\s/.test(hostCandidate)) {
      return [];
    }
    try {
      const parsed = new URL(`https://${hostCandidate}`);
      if (parsed.username || parsed.password || !parsed.hostname) {
        return [];
      }
      hostname = parsed.hostname.toLowerCase();
      portSuffix = parsed.port ? `:${parsed.port}` : "";
    } catch {
      return [];
    }
  }

  const matchedPrefix = SCACE_SERVICE_SUBDOMAIN_PREFIXES.find((prefix) =>
    hostname.startsWith(prefix),
  );
  if (!matchedPrefix) {
    return [];
  }

  const baseDomain = hostname.slice(matchedPrefix.length);
  if (isPublicOrSharedSuffix(baseDomain)) {
    return [];
  }

  const baseProtocols = protocol === "http:" ? ["http:", "https:"] : ["https:"];
  const derived = new Set<string>();
  for (const proto of baseProtocols) {
    derived.add(`${proto}//auth.${baseDomain}${portSuffix}`);
    derived.add(`${proto}//app.${baseDomain}${portSuffix}`);
    derived.add(`${proto}//*.app.${baseDomain}${portSuffix}`);
    derived.add(`${proto}//api.${baseDomain}${portSuffix}`);
    derived.add(`${proto}//erp.${baseDomain}${portSuffix}`);
    derived.add(`${proto}//pos.${baseDomain}${portSuffix}`);
    derived.add(`${proto}//production.${baseDomain}${portSuffix}`);
    derived.add(`${proto}//docs.${baseDomain}${portSuffix}`);
    derived.add(`${proto}//customers.auth.${baseDomain}${portSuffix}`);
    derived.add(`${proto}//*.customers.auth.${baseDomain}${portSuffix}`);
  }
  return Array.from(derived);
}

export function normalizeConfiguredOriginEntry(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
  if (!trimmed || trimmed === "*" || CONTROL_CHAR_REGEX.test(trimmed)) {
    return null;
  }

  if (trimmed.startsWith("android:apk-key-hash:")) {
    return trimmed;
  }

  if (/^(javascript|data|file|vbscript):/i.test(trimmed)) {
    return null;
  }

  const withoutTrailingSlashes = trimmed.replace(/\/+$/, "");
  if (!withoutTrailingSlashes || withoutTrailingSlashes === "*") {
    return null;
  }

  const hasWildcard =
    withoutTrailingSlashes.includes("*") || withoutTrailingSlashes.includes("?");
  if (hasWildcard) {
    if (withoutTrailingSlashes.includes("://")) {
      const schemeIdx = withoutTrailingSlashes.indexOf("://");
      const scheme = withoutTrailingSlashes.slice(0, schemeIdx).toLowerCase();
      if (scheme !== "http" && scheme !== "https") {
        return null;
      }
      const rest = withoutTrailingSlashes.slice(schemeIdx + 3);
      const authority = rest.split(/[/?#]/)[0]?.trim().toLowerCase() ?? "";
      if (!authority || authority === "*" || authority.includes("@")) {
        return null;
      }
      return `${scheme}://${authority}`;
    }

    const authority =
      withoutTrailingSlashes.split(/[/?#]/)[0]?.trim().toLowerCase() ?? "";
    if (
      !authority ||
      authority === "*" ||
      authority.includes("@") ||
      /\s/.test(authority)
    ) {
      return null;
    }
    return authority;
  }

  if (/^https?:\/\//i.test(withoutTrailingSlashes)) {
    try {
      const parsed = new URL(withoutTrailingSlashes);
      if (parsed.username || parsed.password) {
        return null;
      }
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return null;
      }
      return parsed.origin;
    } catch {
      return null;
    }
  }

  if (withoutTrailingSlashes.includes("://")) {
    return null;
  }

  const hostCandidate =
    withoutTrailingSlashes.split(/[/?#]/)[0]?.trim().toLowerCase() ?? "";
  if (
    !hostCandidate ||
    hostCandidate.includes("@") ||
    /\s/.test(hostCandidate)
  ) {
    return null;
  }

  try {
    const parsed = new URL(`https://${hostCandidate}`);
    if (parsed.username || parsed.password || !parsed.host) {
      return null;
    }
    return parsed.host.toLowerCase();
  } catch {
    return null;
  }
}

export function parseConfiguredOriginsList(raw?: string | null): string[] {
  if (!raw || raw.trim().length === 0) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const normalized = normalizeConfiguredOriginEntry(part);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

export function expandOriginEntryForBetterAuth(rawEntry: string): string[] {
  const normalized = normalizeConfiguredOriginEntry(rawEntry);
  if (!normalized) {
    return [];
  }

  if (normalized.startsWith("android:apk-key-hash:")) {
    return [normalized];
  }

  const patterns = new Set<string>();
  const hasWildcard = normalized.includes("*") || normalized.includes("?");

  if (hasWildcard) {
    if (normalized.includes("://")) {
      patterns.add(normalized);
    } else {
      patterns.add(normalized);
      patterns.add(`https://${normalized}`);
      patterns.add(`http://${normalized}`);
    }
    return Array.from(patterns);
  }

  if (/^https?:\/\//i.test(normalized)) {
    try {
      const parsed = new URL(normalized);
      patterns.add(parsed.origin);
      if (canExpandSubdomainWildcard(parsed.hostname)) {
        const portSuffix = parsed.port ? `:${parsed.port}` : "";
        patterns.add(`${parsed.protocol}//*.${parsed.hostname}${portSuffix}`);
      }
    } catch {
      // ignore invalid URL
    }
    return Array.from(patterns);
  }

  // Bare domain / host (e.g., "erp.example.com" or "localhost:5173")
  patterns.add(`https://${normalized}`);
  patterns.add(`http://${normalized}`);
  try {
    const parsed = new URL(`https://${normalized}`);
    if (canExpandSubdomainWildcard(parsed.hostname)) {
      const portSuffix = parsed.port ? `:${parsed.port}` : "";
      patterns.add(`https://*.${parsed.hostname}${portSuffix}`);
      patterns.add(`http://*.${parsed.hostname}${portSuffix}`);
    }
  } catch {
    // ignore invalid host
  }

  return Array.from(patterns);
}

export function expandDomainToOriginPatterns(rawDomain: string): string[] {
  const trimmed = rawDomain.trim();
  if (!trimmed) {
    return [];
  }
  let host = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      host = new URL(trimmed).host.toLowerCase();
    } catch {
      return [];
    }
  } else {
    host = trimmed.replace(/^\/+|\/+$/g, "").split(/[/?#]/)[0]?.toLowerCase() ?? "";
  }
  if (!host || host === "*" || host.includes("@") || CONTROL_CHAR_REGEX.test(host)) {
    return [];
  }

  const patterns = new Set<string>([`https://${host}`, `https://*.${host}`]);
  const hostnameOnly = host.split(":")[0] ?? host;
  if (isIpOrLoopbackHost(hostnameOnly)) {
    patterns.add(`http://${host}`);
    patterns.add(`http://*.${host}`);
  }
  return Array.from(patterns);
}

export function resolveBetterAuthTrustedOrigins(
  env: BetterAuthTrustedOriginEnv,
): string[] {
  const trusted = new Set<string>([
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:4173",
    "http://localhost:5173",
    "http://localhost:1420",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
    "http://127.0.0.1:4173",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:1420",
    "https://auth.scace.io",
    "https://app.scace.io",
    "https://*.app.scace.io",
    "https://api.scace.io",
    "https://*.api.scace.io",
    "https://erp.scace.io",
    "https://*.erp.scace.io",
    "https://pos.scace.io",
    "https://*.pos.scace.io",
    "https://production.scace.io",
    "https://*.production.scace.io",
    "https://docs.scace.io",
    "https://*.docs.scace.io",
    "https://customers.auth.scace.io",
    "https://*.customers.auth.scace.io",
  ]);

  const effectiveBetterAuthCors =
    env.BETTER_AUTH_CORS && env.BETTER_AUTH_CORS.length > 0
      ? env.BETTER_AUTH_CORS
      : env.CORS_ALLOWED_ORIGINS;

  const passkeyOrigins = resolvePasskeyOrigins({
    APP_URL: env.APP_URL,
    AUTH_PORTAL_URL: env.AUTH_PORTAL_URL,
    BETTER_AUTH_URL: env.BETTER_AUTH_URL,
    CORS_ALLOWED_ORIGINS: Array.from(
      new Set([...env.CORS_ALLOWED_ORIGINS, ...effectiveBetterAuthCors]),
    ),
    PASSKEY_ALLOWED_ORIGINS: env.PASSKEY_ALLOWED_ORIGINS,
    ANDROID_APP_PACKAGE_NAME: env.ANDROID_APP_PACKAGE_NAME,
    ANDROID_APP_SHA256_FINGERPRINTS: env.ANDROID_APP_SHA256_FINGERPRINTS,
    ANDROID_ADDITIONAL_ASSET_LINKS: env.ANDROID_ADDITIONAL_ASSET_LINKS,
  });

  const rawEntries = [
    ...effectiveBetterAuthCors,
    ...env.CORS_ALLOWED_ORIGINS,
    ...(env.BETTER_AUTH_TRUSTED_ORIGINS ?? []),
    ...(env.AUTH_ALLOWED_REDIRECT_ORIGINS ?? []),
    ...(env.CUSTOMER_ALLOWED_REDIRECT_ORIGINS ?? []),
    ...(env.PASSKEY_ALLOWED_ORIGINS ?? []),
    ...passkeyOrigins,
    env.APP_URL,
    env.AUTH_PORTAL_URL,
    ...(env.POS_APP_URL ? [env.POS_APP_URL] : []),
    ...(env.PRODUCTION_APP_URL ? [env.PRODUCTION_APP_URL] : []),
    env.BETTER_AUTH_URL,
    ...(env.OAUTH_ISSUER_URL ? [env.OAUTH_ISSUER_URL] : []),
  ];

  for (const entry of rawEntries) {
    for (const expanded of expandOriginEntryForBetterAuth(entry)) {
      trusted.add(expanded);
    }
  }

  for (const domainPattern of [
    ...expandDomainToOriginPatterns(env.TENANT_APP_DOMAIN),
    ...expandDomainToOriginPatterns(env.CUSTOMER_AUTH_DOMAIN),
  ]) {
    trusted.add(domainPattern);
  }

  for (const deploymentHost of [
    env.APP_URL,
    env.AUTH_PORTAL_URL,
    env.POS_APP_URL,
    env.PRODUCTION_APP_URL,
    env.BETTER_AUTH_URL,
    env.OAUTH_ISSUER_URL,
    env.TENANT_APP_DOMAIN,
    env.CUSTOMER_AUTH_DOMAIN,
  ]) {
    for (const sibling of deriveSiblingScacePortalOrigins(deploymentHost)) {
      trusted.add(sibling);
    }
  }

  return Array.from(trusted);
}

function wildcardToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, "[^/]*")
    .replace(/\?/g, "[^/]");
  return new RegExp(`^${escaped}$`, "i");
}

export function isOriginAllowedByConfiguredCors(
  requestOrigin: string,
  configuredEntries: string[],
): boolean {
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(requestOrigin);
  } catch {
    return false;
  }
  if (parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") {
    return false;
  }
  const normalizedRequestOrigin = parsedOrigin.origin.toLowerCase();
  const requestHost = parsedOrigin.host.toLowerCase();

  for (const rawEntry of configuredEntries) {
    const patterns = expandOriginEntryForBetterAuth(rawEntry);
    for (const pattern of patterns) {
      if (pattern.startsWith("android:apk-key-hash:")) {
        continue;
      }
      if (pattern.includes("*") || pattern.includes("?")) {
        if (pattern.includes("://")) {
          if (wildcardToRegExp(pattern).test(normalizedRequestOrigin)) {
            return true;
          }
        } else if (wildcardToRegExp(pattern).test(requestHost)) {
          return true;
        }
      } else if (pattern.toLowerCase() === normalizedRequestOrigin) {
        return true;
      }
    }
  }

  return false;
}

export function isOriginAllowedByPatterns(
  requestOrigin: string,
  patterns: string[],
): boolean {
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(requestOrigin);
  } catch {
    return false;
  }
  if (
    (parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") ||
    parsedOrigin.username ||
    parsedOrigin.password
  ) {
    return false;
  }

  const normalizedOrigin = parsedOrigin.origin.toLowerCase();
  const host = parsedOrigin.host.toLowerCase();

  for (const pattern of patterns) {
    if (!pattern || pattern.startsWith("android:apk-key-hash:")) {
      continue;
    }
    if (pattern.includes("*") || pattern.includes("?")) {
      if (pattern.includes("://")) {
        if (wildcardToRegExp(pattern).test(normalizedOrigin)) {
          return true;
        }
      } else if (wildcardToRegExp(pattern).test(host)) {
        return true;
      }
    } else if (pattern.toLowerCase() === normalizedOrigin) {
      return true;
    }
  }

  return false;
}

export function isOriginAllowedByTrustedEnv(
  requestOrigin: string,
  env: BetterAuthTrustedOriginEnv,
): boolean {
  return isOriginAllowedByPatterns(
    requestOrigin,
    resolveBetterAuthTrustedOrigins(env),
  );
}

export function sanitizeAuthRedirectTarget(
  raw: string | undefined | null,
  env: BetterAuthTrustedOriginEnv,
): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_REGEX.test(trimmed)) {
    return null;
  }

  if (trimmed.startsWith("/")) {
    if (
      trimmed.startsWith("//") ||
      trimmed.startsWith("/\\") ||
      trimmed.includes("\\")
    ) {
      return null;
    }
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.username ||
    parsed.password
  ) {
    return null;
  }

  if (isOriginAllowedByTrustedEnv(parsed.origin, env)) {
    return parsed.toString();
  }

  return null;
}
