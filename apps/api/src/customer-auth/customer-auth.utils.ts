import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { getEnv } from "../config/env.js";
import { generateRandomToken, safeEqualStrings, sha256Hex } from "../auth/crypto.utils.js";
import {
  isOriginAllowedByConfiguredCors,
  isOriginAllowedByTrustedEnv,
} from "../auth/trusted-origins.utils.js";

export const CUSTOMER_REFRESH_COOKIE_NAME = "scace_cust_rt";
export const CUSTOMER_REFRESH_COOKIE_PATH = "/api/v1/customer-auth";
export const CUSTOMER_ACCESS_TOKEN_TYP = "scace-customer-at";
export const CUSTOMER_AUTH_DOMAIN = "customers.auth.scace.io";
export const TENANT_APP_DOMAIN = "app.scace.io";
export const TENANT_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
export const RESERVED_TENANT_SLUGS = new Set<string>([
  "www",
  "api",
  "auth",
  "app",
  "docs",
  "admin",
  "mcp",
  "oauth",
  "mail",
  "cdn",
  "status",
  "support",
  "billing",
  "help",
  "assets",
  "static",
  "staging",
  "dev",
  "test",
  "localhost",
  "scace",
  "root",
  "system",
  "customers",
]);

export function isValidTenantSlug(rawSlug: string): boolean {
  const clean = rawSlug.trim().toLowerCase();
  return TENANT_SLUG_REGEX.test(clean) && !RESERVED_TENANT_SLUGS.has(clean);
}

export function getCustomerAuthDomain(): string {
  return getEnv().CUSTOMER_AUTH_DOMAIN.trim().toLowerCase();
}

export function getTenantAppDomain(): string {
  return getEnv().TENANT_APP_DOMAIN.trim().toLowerCase();
}

export function extractCustomerPortalSlugFromHost(
  rawHostOrUrl: string | string[] | undefined,
): string | null {
  const raw = Array.isArray(rawHostOrUrl) ? rawHostOrUrl[0] : rawHostOrUrl;
  if (!raw || typeof raw !== "string") {
    return null;
  }
  const firstSegment = raw.split(",")[0]?.trim();
  if (!firstSegment || firstSegment === "null") {
    return null;
  }
  let hostname = firstSegment;
  if (/^https?:\/\//i.test(firstSegment)) {
    try {
      hostname = new URL(firstSegment).hostname;
    } catch {
      return null;
    }
  } else {
    hostname = firstSegment.split(":")[0] ?? "";
  }
  const lower = hostname.trim().toLowerCase();
  const suffix = `.${getCustomerAuthDomain()}`;
  if (!lower.endsWith(suffix)) {
    return null;
  }
  const label = lower.slice(0, -suffix.length);
  if (!label || label.includes(".")) {
    return null;
  }
  return isValidTenantSlug(label) ? label : null;
}

export function extractTenantAppSlugFromHost(
  rawHostOrUrl: string | string[] | undefined,
): string | null {
  const raw = Array.isArray(rawHostOrUrl) ? rawHostOrUrl[0] : rawHostOrUrl;
  if (!raw || typeof raw !== "string") {
    return null;
  }
  const firstSegment = raw.split(",")[0]?.trim();
  if (!firstSegment || firstSegment === "null") {
    return null;
  }
  let hostname = firstSegment;
  if (/^https?:\/\//i.test(firstSegment)) {
    try {
      hostname = new URL(firstSegment).hostname;
    } catch {
      return null;
    }
  } else {
    hostname = firstSegment.split(":")[0] ?? "";
  }
  const lower = hostname.trim().toLowerCase();
  const suffix = `.${getTenantAppDomain()}`;
  if (!lower.endsWith(suffix)) {
    return null;
  }
  const label = lower.slice(0, -suffix.length);
  if (!label || label.includes(".")) {
    return null;
  }
  return isValidTenantSlug(label) ? label : null;
}

export function isAllowedCustomerAuthOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    return extractCustomerPortalSlugFromHost(parsed.hostname) !== null;
  } catch {
    return false;
  }
}

export function isAllowedTenantAppOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    const host = parsed.hostname.toLowerCase();
    const suffix = `.${getTenantAppDomain()}`;
    if (!host.endsWith(suffix)) return false;
    const label = host.slice(0, -suffix.length);
    return !label.includes(".") && isValidTenantSlug(label);
  } catch {
    return false;
  }
}

export function generateCustomerExchangeCode(): string {
  return `scace_ce_${generateRandomToken(32)}`;
}

export function validateCustomerRedirectUrl(
  rawUrl: string,
  extraAllowedOrigins: string[] = [],
): { url: URL; normalizedUrl: string; origin: string } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) {
      return null;
    }
    const protocol = parsed.protocol.toLowerCase();
    const hostname = parsed.hostname.toLowerCase();

    if (protocol !== "https:" && protocol !== "http:") {
      return null;
    }

    const isLocalhost =
      hostname === "localhost" || hostname === "127.0.0.1";
    const isScaceHttpsDomain =
      protocol === "https:" &&
      (hostname === "scace.io" || hostname.endsWith(".scace.io"));
    const isExplicitlyAllowed =
      extraAllowedOrigins.includes(parsed.origin) ||
      isOriginAllowedByConfiguredCors(parsed.origin, extraAllowedOrigins);

    if (protocol === "http:" && !isLocalhost && !isExplicitlyAllowed) {
      return null;
    }

    if (!isLocalhost && !isScaceHttpsDomain && !isExplicitlyAllowed) {
      return null;
    }

    return {
      url: parsed,
      normalizedUrl: parsed.toString(),
      origin: parsed.origin,
    };
  } catch {
    return null;
  }
}

export interface CustomerAccessTokenClaims {
  typ: typeof CUSTOMER_ACCESS_TOKEN_TYP;
  sub: string;
  custId: string;
  orgId: string;
  sid: string;
  tv: number;
  iat: number;
  exp: number;
}

function resolveCustomerJwtKey(): Buffer {
  const env = getEnv();
  const material =
    env.CUSTOMER_AUTH_JWT_SECRET ?? `scace-customer-jwt-v1:${env.BETTER_AUTH_SECRET}`;
  return createHash("sha256").update(material, "utf8").digest();
}

export function normalizeCustomerEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeCustomerPhone(phone: string): string {
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) {
    throw new BadRequestException(
      "Phone number must contain between 7 and 15 digits.",
    );
  }
  return hasPlus ? `+${digits}` : digits;
}

export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  if (!domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}${"*".repeat(Math.max(2, local.length - prefix.length))}@${domain}`;
}

export function maskPhone(phone: string): string {
  if (phone.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, phone.length - 4))}${phone.slice(-4)}`;
}

export function maskDestination(channel: "EMAIL" | "PHONE", identifier: string): string {
  return channel === "EMAIL" ? maskEmail(identifier) : maskPhone(identifier);
}

export function hashCustomerPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt64:${salt}:${derived}`;
}

export function verifyCustomerPassword(
  password: string,
  storedHash: string | null | undefined,
): boolean {
  if (!storedHash || !password) {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt64") {
    return false;
  }
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) {
    return false;
  }
  try {
    const derived = scryptSync(password, saltHex, 64);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateNumericOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

export function hashCustomerOtp(
  challengeId: string,
  identifier: string,
  code: string,
): string {
  const key = resolveCustomerJwtKey();
  return createHmac("sha256", key)
    .update(`otp:${challengeId}:${identifier}:${code.trim()}`, "utf8")
    .digest("hex");
}

export function verifyCustomerOtpHash(
  challengeId: string,
  identifier: string,
  code: string,
  storedHash: string,
): boolean {
  const computed = hashCustomerOtp(challengeId, identifier, code);
  return safeEqualStrings(computed, storedHash);
}

export function generateCustomerRefreshToken(): string {
  return `scace_crt_${generateRandomToken(36)}`;
}

export function hashCustomerRefreshToken(rawToken: string): string {
  return sha256Hex(rawToken.trim());
}

export function signCustomerAccessJwt(params: {
  customerAccountId: string;
  customerId: string;
  organizationId: string;
  sessionId: string;
  tokenVersion: number;
  ttlSeconds?: number;
}): { token: string; expiresIn: number; expiresAt: Date } {
  const env = getEnv();
  const ttlSeconds = params.ttlSeconds ?? env.CUSTOMER_ACCESS_TOKEN_TTL_SECONDS;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const expSeconds = nowSeconds + ttlSeconds;

  const header = {
    alg: "HS256",
    typ: CUSTOMER_ACCESS_TOKEN_TYP,
  };
  const payload: CustomerAccessTokenClaims = {
    typ: CUSTOMER_ACCESS_TOKEN_TYP,
    sub: params.customerAccountId,
    custId: params.customerId,
    orgId: params.organizationId,
    sid: params.sessionId,
    tv: params.tokenVersion,
    iat: nowSeconds,
    exp: expSeconds,
  };

  const headerB64 = Buffer.from(JSON.stringify(header), "utf8").toString("base64url");
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = createHmac("sha256", resolveCustomerJwtKey())
    .update(signingInput, "utf8")
    .digest("base64url");

  return {
    token: `${signingInput}.${sig}`,
    expiresIn: ttlSeconds,
    expiresAt: new Date(expSeconds * 1000),
  };
}

export function verifyCustomerAccessJwt(token: string): CustomerAccessTokenClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) {
    return null;
  }

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8")) as Record<
      string,
      unknown
    >;
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }

  if (
    header?.alg !== "HS256" ||
    header?.typ !== CUSTOMER_ACCESS_TOKEN_TYP ||
    payload?.typ !== CUSTOMER_ACCESS_TOKEN_TYP
  ) {
    return null;
  }

  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = createHmac("sha256", resolveCustomerJwtKey())
    .update(signingInput, "utf8")
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, "base64url");
  } catch {
    return null;
  }

  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  if (
    typeof payload.sub !== "string" ||
    typeof payload.custId !== "string" ||
    typeof payload.orgId !== "string" ||
    typeof payload.sid !== "string" ||
    typeof payload.tv !== "number" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number"
  ) {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSeconds) {
    return null;
  }

  return payload as unknown as CustomerAccessTokenClaims;
}

export function parseCookieHeader(
  cookieHeader: string | string[] | undefined,
): Record<string, string> {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join("; ") : cookieHeader;
  if (!raw || typeof raw !== "string") {
    return {};
  }
  const cookies: Record<string, string> = {};
  for (const part of raw.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const name = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (!name) {
      continue;
    }
    try {
      cookies[name] = decodeURIComponent(val);
    } catch {
      cookies[name] = val;
    }
  }
  return cookies;
}

export function buildCustomerRefreshCookie(
  rawRefreshToken: string,
  maxAgeSeconds: number,
): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  return `${CUSTOMER_REFRESH_COOKIE_NAME}=${encodeURIComponent(rawRefreshToken)}; Path=${CUSTOMER_REFRESH_COOKIE_PATH}; Max-Age=${safeMaxAge}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function buildClearCustomerRefreshCookie(): string {
  return `${CUSTOMER_REFRESH_COOKIE_NAME}=; Path=${CUSTOMER_REFRESH_COOKIE_PATH}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None; Partitioned`;
}

function firstHeaderValue(value: string | string[] | undefined): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(value) && value.length > 0) {
    const first = value[0]?.trim();
    return first && first.length > 0 ? first : null;
  }
  return null;
}

export function assertCookieMutationCsrf(req: FastifyRequest): void {
  const requestedWith = firstHeaderValue(req.headers["x-requested-with"]);
  if (requestedWith) {
    return;
  }

  const originHeader = firstHeaderValue(req.headers.origin);
  const refererHeader = firstHeaderValue(req.headers.referer);
  let requestOrigin: string | null = null;
  if (originHeader && originHeader !== "null") {
    try {
      requestOrigin = new URL(originHeader).origin;
    } catch {
      throw new ForbiddenException("Invalid Origin header on cookie request.");
    }
  } else if (refererHeader) {
    try {
      requestOrigin = new URL(refererHeader).origin;
    } catch {
      throw new ForbiddenException("Invalid Referer header on cookie request.");
    }
  }

  if (!requestOrigin) {
    throw new ForbiddenException(
      "Cookie-based session mutations require a matching Origin header or X-Requested-With header.",
    );
  }

  const env = getEnv();
  if (
    isOriginAllowedByTrustedEnv(requestOrigin, env) ||
    env.CORS_ALLOWED_ORIGINS.includes(requestOrigin) ||
    isOriginAllowedByConfiguredCors(requestOrigin, env.CORS_ALLOWED_ORIGINS) ||
    requestOrigin === "https://app.scace.io" ||
    isAllowedCustomerAuthOrigin(requestOrigin) ||
    isAllowedTenantAppOrigin(requestOrigin)
  ) {
    return;
  }

  const forwardedHost = firstHeaderValue(req.headers["x-forwarded-host"]);
  const host = forwardedHost ?? firstHeaderValue(req.headers.host);
  if (host) {
    try {
      const originHost = new URL(requestOrigin).host.toLowerCase();
      if (originHost === host.toLowerCase()) {
        return;
      }
    } catch {
      // fall through
    }
  }

  throw new ForbiddenException(
    "Cross-site cookie mutation rejected: untrusted Origin.",
  );
}
