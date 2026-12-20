import { getEnv } from "../config/env.js";
import { isOriginAllowedByTrustedEnv } from "./trusted-origins.utils.js";

const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f-\u009f]/;
const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const VALID_HOSTNAME_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export interface IssuerRequestLike {
  headers?: Record<string, string | string[] | undefined>;
  protocol?: string;
}

function firstHeaderValue(
  value: string | string[] | undefined,
): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") {
    return null;
  }
  const first = raw.split(",")[0]?.trim();
  return first && first.length > 0 ? first : null;
}

export function isLoopbackOriginUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== "string") {
    return false;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0"
    );
  } catch {
    return false;
  }
}

export function resolvePublicOAuthIssuer(req?: IssuerRequestLike): string {
  const env = getEnv();
  const configured = env.OAUTH_ISSUER_URL.replace(/\/+$/, "");

  // Always honor an explicit non-loopback OAUTH_ISSUER_URL without letting request headers override it.
  if (!isLoopbackOriginUrl(configured) || !req?.headers) {
    return configured;
  }

  const hostCandidate =
    firstHeaderValue(req.headers["x-forwarded-host"]) ??
    firstHeaderValue(req.headers.host);
  if (
    !hostCandidate ||
    CONTROL_CHAR_REGEX.test(hostCandidate) ||
    /\s/.test(hostCandidate) ||
    hostCandidate.includes("@") ||
    hostCandidate.includes("/") ||
    hostCandidate.includes("\\") ||
    hostCandidate.includes("?") ||
    hostCandidate.includes("#")
  ) {
    return configured;
  }

  const forwardedProto = firstHeaderValue(req.headers["x-forwarded-proto"]);
  const rawProto = (forwardedProto ?? req.protocol ?? "https").toLowerCase();
  if (rawProto !== "http" && rawProto !== "https") {
    return configured;
  }

  let parsed: URL;
  try {
    parsed = new URL(`${rawProto}://${hostCandidate}`);
  } catch {
    return configured;
  }

  if (parsed.username || parsed.password || parsed.pathname !== "/") {
    return configured;
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !hostname ||
    IPV4_REGEX.test(hostname) ||
    hostname.includes(":") ||
    !VALID_HOSTNAME_REGEX.test(hostname) ||
    isLoopbackOriginUrl(parsed.origin)
  ) {
    return configured;
  }

  if (!isOriginAllowedByTrustedEnv(parsed.origin, env)) {
    return configured;
  }

  return parsed.origin;
}

export function resolveEffectiveIssuer(issuerOverride?: string): string {
  const env = getEnv();
  const configured = env.OAUTH_ISSUER_URL.replace(/\/+$/, "");
  if (!issuerOverride || !isLoopbackOriginUrl(configured)) {
    return configured;
  }
  const cleanOverride = issuerOverride.trim().replace(/\/+$/, "");
  if (!cleanOverride) {
    return configured;
  }
  try {
    const parsed = new URL(cleanOverride);
    if (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      !parsed.username &&
      !parsed.password &&
      !isLoopbackOriginUrl(parsed.origin) &&
      isOriginAllowedByTrustedEnv(parsed.origin, env)
    ) {
      return parsed.origin;
    }
  } catch {
    // ignore invalid override
  }
  return configured;
}
