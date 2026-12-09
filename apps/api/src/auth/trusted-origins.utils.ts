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

export interface BetterAuthTrustedOriginEnv {
  APP_URL: string;
  AUTH_PORTAL_URL: string;
  BETTER_AUTH_URL: string;
  CORS_ALLOWED_ORIGINS: string[];
  BETTER_AUTH_CORS?: string[];
  BETTER_AUTH_TRUSTED_ORIGINS?: string[];
  AUTH_ALLOWED_REDIRECT_ORIGINS?: string[];
  CUSTOMER_ALLOWED_REDIRECT_ORIGINS?: string[];
  PASSKEY_ALLOWED_ORIGINS?: string[];
  TENANT_APP_DOMAIN: string;
  CUSTOMER_AUTH_DOMAIN: string;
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

export function normalizeConfiguredOriginEntry(raw: string): string | null {
  const trimmed = raw.trim();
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
  for (const part of raw.split(",")) {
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
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
    "https://auth.scace.io",
    "https://app.scace.io",
    "https://*.app.scace.io",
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
    env.BETTER_AUTH_URL,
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

  const trustedPatterns = resolveBetterAuthTrustedOrigins(env);
  const normalizedOrigin = parsed.origin.toLowerCase();
  const host = parsed.host.toLowerCase();

  for (const pattern of trustedPatterns) {
    if (pattern.startsWith("android:apk-key-hash:")) {
      continue;
    }
    if (pattern.includes("*") || pattern.includes("?")) {
      if (pattern.includes("://")) {
        if (wildcardToRegExp(pattern).test(normalizedOrigin)) {
          return parsed.toString();
        }
      } else if (wildcardToRegExp(pattern).test(host)) {
        return parsed.toString();
      }
    } else if (pattern.toLowerCase() === normalizedOrigin) {
      return parsed.toString();
    }
  }

  return null;
}
