import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { isIP } from "node:net";
import { BadRequestException } from "@nestjs/common";
import { getEnv, type AppEnv } from "../config/env.js";

function deriveDeliveryCipherKey(env: AppEnv): Buffer {
  const material =
    env.PAYMENTS_ENCRYPTION_KEY ?? `scace-delivery:${env.BETTER_AUTH_SECRET}`;
  return createHash("sha256").update(material).digest();
}

export function encryptCarrierSecret(plaintext: string): string {
  const env = getEnv();
  const key = deriveDeliveryCipherKey(env);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from("scace-delivery-v1", "utf8"));
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptCarrierSecret(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported carrier secret ciphertext format.");
  }
  const [, ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error("Malformed carrier secret ciphertext.");
  }
  const env = getEnv();
  const key = deriveDeliveryCipherKey(env);
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAAD(Buffer.from("scace-delivery-v1", "utf8"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskSecretTail(
  raw: string | null | undefined,
  visibleChars = 4,
): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length <= visibleChars) {
    return "****";
  }
  return `****${trimmed.slice(-visibleChars)}`;
}

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }

  const ipVersion = isIP(host);
  if (ipVersion === 4) {
    const octets = host.split(".").map(Number);
    const [a, b] = octets;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b !== undefined && b >= 64 && b <= 127) return true;
  } else if (ipVersion === 6) {
    if (
      host === "::1" ||
      host === "::" ||
      host.startsWith("fe80:") ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("::ffff:127.") ||
      host.startsWith("::ffff:10.") ||
      host.startsWith("::ffff:169.254.") ||
      host.startsWith("::ffff:192.168.")
    ) {
      return true;
    }
  }

  return false;
}

export function validateCarrierEndpointUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestException("Carrier endpoint URL must be a valid URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new BadRequestException(
      "Carrier outbound dispatch URL must use HTTPS.",
    );
  }

  if (parsed.username || parsed.password) {
    throw new BadRequestException(
      "Carrier outbound dispatch URL must not embed credentials.",
    );
  }

  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    throw new BadRequestException(
      "Carrier outbound dispatch URL must point to a public host.",
    );
  }

  return parsed.toString();
}

export function computeCarrierWebhookSignature(
  secret: string,
  rawBody: string | Buffer,
): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifyCarrierWebhookSignature(
  secret: string,
  rawBody: string | Buffer,
  providedSignature: string | undefined,
): boolean {
  if (!providedSignature || !secret) {
    return false;
  }
  const normalized = providedSignature
    .trim()
    .replace(/^sha256=/i, "")
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) {
    return false;
  }
  const expectedHex = computeCarrierWebhookSignature(secret, rawBody);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const providedBuf = Buffer.from(normalized, "hex");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

export function generateNumericOtp(digits = 6): string {
  const max = 10 ** digits;
  const min = 10 ** (digits - 1);
  return String(randomInt(min, max));
}

export function hashDeliveryOtp(fulfillmentId: string, otp: string): string {
  const env = getEnv();
  const salt = `${env.BETTER_AUTH_SECRET}:pod-otp:${fulfillmentId}`;
  return createHash("sha256").update(`${salt}:${otp.trim()}`).digest("hex");
}

export function verifyDeliveryOtpHash(
  fulfillmentId: string,
  otp: string,
  storedHash: string,
): boolean {
  const candidateHex = hashDeliveryOtp(fulfillmentId, otp);
  const candidateBuf = Buffer.from(candidateHex, "hex");
  const storedBuf = Buffer.from(storedHash, "hex");
  if (candidateBuf.length !== storedBuf.length) {
    return false;
  }
  return timingSafeEqual(candidateBuf, storedBuf);
}

export function generateTrackingCode(): string {
  const token = randomBytes(5).toString("hex").toUpperCase();
  return `TRK-${token}`;
}

export function generateTrackingToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashTrackingToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

export function verifyTrackingToken(
  token: string,
  storedHash: string | null | undefined,
): boolean {
  if (!storedHash || !token.trim()) {
    return false;
  }
  const candidateBuf = Buffer.from(hashTrackingToken(token), "hex");
  const storedBuf = Buffer.from(storedHash, "hex");
  if (candidateBuf.length !== storedBuf.length) {
    return false;
  }
  return timingSafeEqual(candidateBuf, storedBuf);
}
