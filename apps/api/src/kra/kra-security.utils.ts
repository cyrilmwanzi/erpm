import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { BadRequestException } from "@nestjs/common";
import type { KraTaxTypeCode } from "@scace/db";
import { getEnv, type AppEnv } from "../config/env.js";

function deriveKraCipherKey(env: AppEnv): Buffer {
  const material =
    env.KRA_ENCRYPTION_KEY ??
    env.PAYMENTS_ENCRYPTION_KEY ??
    `scace-kra:${env.BETTER_AUTH_SECRET}`;
  return createHash("sha256").update(material).digest();
}

export function encryptKraSecret(plaintext: string): string {
  const env = getEnv();
  const key = deriveKraCipherKey(env);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from("scace-kra-v1", "utf8"));
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptKraSecret(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported KRA secret ciphertext format.");
  }
  const [, ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error("Malformed KRA secret ciphertext.");
  }
  const env = getEnv();
  const key = deriveKraCipherKey(env);
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAAD(Buffer.from("scace-kra-v1", "utf8"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function extractSecretLastFour(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 4) {
    return "****";
  }
  return trimmed.slice(-4);
}

export function maskSecretLastFour(lastFour: string | null | undefined): string | null {
  if (!lastFour) return null;
  if (lastFour === "****") return "****";
  return `****${lastFour}`;
}

function ipv4ToInt(ip: string): number {
  return (
    ip
      .split(".")
      .reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0
  );
}

function isBlockedIpAddress(
  ip: string,
  allowPrivateUrls: boolean,
): { blocked: boolean; reason?: string } {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, "");
  const mappedV4 = normalized.startsWith("::ffff:")
    ? normalized.slice(7)
    : normalized;

  const version = isIP(mappedV4);
  if (version === 4) {
    const n = ipv4ToInt(mappedV4);
    const inRange = (cidrBase: string, bits: number) => {
      const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
      return (n & mask) === (ipv4ToInt(cidrBase) & mask);
    };

    if (inRange("169.254.0.0", 16) || inRange("0.0.0.0", 8)) {
      return {
        blocked: true,
        reason: "Link-local and metadata IP addresses are forbidden.",
      };
    }

    if (!allowPrivateUrls) {
      if (
        inRange("127.0.0.0", 8) ||
        inRange("10.0.0.0", 8) ||
        inRange("172.16.0.0", 12) ||
        inRange("192.168.0.0", 16) ||
        inRange("100.64.0.0", 10)
      ) {
        return {
          blocked: true,
          reason: "Loopback and private network IP addresses are not allowed.",
        };
      }
    }
    return { blocked: false };
  }

  if (version === 6) {
    if (
      normalized === "::" ||
      normalized.startsWith("fe80:") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb")
    ) {
      return {
        blocked: true,
        reason: "Link-local IPv6 addresses are forbidden.",
      };
    }
    if (!allowPrivateUrls) {
      if (
        normalized === "::1" ||
        normalized.startsWith("fc") ||
        normalized.startsWith("fd")
      ) {
        return {
          blocked: true,
          reason: "Loopback and private IPv6 addresses are not allowed.",
        };
      }
    }
    return { blocked: false };
  }

  return { blocked: false };
}

export function validateKraEndpointUrl(
  rawUrl: string,
  allowPrivateUrls: boolean,
  isProduction = false,
): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new BadRequestException("Invalid KRA endpoint URL.");
  }

  if (parsed.username || parsed.password) {
    throw new BadRequestException(
      "KRA endpoint URL must not contain embedded credentials.",
    );
  }
  if (parsed.search || parsed.hash) {
    throw new BadRequestException(
      "KRA endpoint URL must not contain query parameters or fragments.",
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new BadRequestException(
      "KRA endpoint URL must use http or https protocol.",
    );
  }

  if (isProduction && !allowPrivateUrls && parsed.protocol !== "https:") {
    throw new BadRequestException(
      "Production KRA endpoint URL must use HTTPS unless private network routing is explicitly enabled.",
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !allowPrivateUrls &&
    (host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host === "metadata.google.internal")
  ) {
    throw new BadRequestException(
      "Loopback and internal hostnames are not allowed unless KRA_ALLOW_PRIVATE_URLS=true.",
    );
  }

  const ipCheck = isBlockedIpAddress(host, allowPrivateUrls);
  if (ipCheck.blocked) {
    throw new BadRequestException(ipCheck.reason);
  }

  return parsed.toString().replace(/\/+$/, "");
}

export async function assertSafeResolvedKraTarget(
  rawUrl: string,
  allowPrivateUrls: boolean,
): Promise<void> {
  const parsed = new URL(rawUrl);
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (isIP(host)) {
    const check = isBlockedIpAddress(host, allowPrivateUrls);
    if (check.blocked) {
      throw new BadRequestException(check.reason);
    }
    return;
  }

  if (allowPrivateUrls) {
    return;
  }

  try {
    const records = await lookup(host, { all: true, verbatim: true });
    for (const record of records) {
      const check = isBlockedIpAddress(record.address, allowPrivateUrls);
      if (check.blocked) {
        throw new BadRequestException(
          `Resolved host ${host} points to blocked network address.`,
        );
      }
    }
  } catch (err) {
    if (err instanceof BadRequestException) {
      throw err;
    }
    // Allow DNS lookup failure to bubble up at fetch time with clear network error
  }
}

export function normalizeAndValidateKraPin(raw: string): string {
  const normalized = raw.trim().toUpperCase();
  if (!/^[AP][0-9]{9}[A-Z]$/.test(normalized)) {
    throw new BadRequestException(
      "Invalid KRA PIN format. Expected 11 characters starting with A or P (e.g. P051234567Z).",
    );
  }
  return normalized;
}

export function normalizeBranchId(raw: string | null | undefined): string {
  const trimmed = (raw ?? "00").trim();
  if (!/^[0-9]{2}$/.test(trimmed)) {
    throw new BadRequestException(
      "Invalid KRA Branch ID (bhfId). Expected 2 digits (e.g. 00, 01).",
    );
  }
  return trimmed;
}

export function computeHmacSha256Hex(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body, "utf8").digest("hex");
}

export function getKraTaxRatePercent(taxCode: KraTaxTypeCode): number {
  switch (taxCode) {
    case "B":
      return 16;
    case "E":
      return 8;
    case "A":
    case "C":
    case "D":
    default:
      return 0;
  }
}

export interface KraTaxSummaryBucket {
  taxblAmtA: number;
  taxblAmtB: number;
  taxblAmtC: number;
  taxblAmtD: number;
  taxblAmtE: number;
  taxRtA: number;
  taxRtB: number;
  taxRtC: number;
  taxRtD: number;
  taxRtE: number;
  taxAmtA: number;
  taxAmtB: number;
  taxAmtC: number;
  taxAmtD: number;
  taxAmtE: number;
  totTaxblAmt: number;
  totTaxAmt: number;
  totAmt: number;
}

export function computeKraTaxBuckets(
  lines: Array<{
    taxCode: KraTaxTypeCode;
    lineTotalCents: number;
    explicitTaxCents?: number | null;
    taxInclusive?: boolean;
  }>,
): KraTaxSummaryBucket {
  const out: KraTaxSummaryBucket = {
    taxblAmtA: 0,
    taxblAmtB: 0,
    taxblAmtC: 0,
    taxblAmtD: 0,
    taxblAmtE: 0,
    taxRtA: 0,
    taxRtB: 16,
    taxRtC: 0,
    taxRtD: 0,
    taxRtE: 8,
    taxAmtA: 0,
    taxAmtB: 0,
    taxAmtC: 0,
    taxAmtD: 0,
    taxAmtE: 0,
    totTaxblAmt: 0,
    totTaxAmt: 0,
    totAmt: 0,
  };

  for (const line of lines) {
    const rate = getKraTaxRatePercent(line.taxCode);
    const totalAmount = Number((Math.abs(line.lineTotalCents) / 100).toFixed(2));
    let taxAmount = 0;
    let taxableAmount = totalAmount;

    if (typeof line.explicitTaxCents === "number") {
      taxAmount = Number((Math.abs(line.explicitTaxCents) / 100).toFixed(2));
      taxableAmount = Number(Math.max(0, totalAmount - taxAmount).toFixed(2));
    } else if (rate > 0) {
      if (line.taxInclusive !== false) {
        taxableAmount = Number((totalAmount / (1 + rate / 100)).toFixed(2));
        taxAmount = Number((totalAmount - taxableAmount).toFixed(2));
      } else {
        taxableAmount = totalAmount;
        taxAmount = Number(((totalAmount * rate) / 100).toFixed(2));
      }
    }

    switch (line.taxCode) {
      case "A":
        out.taxblAmtA = Number((out.taxblAmtA + taxableAmount).toFixed(2));
        out.taxAmtA = Number((out.taxAmtA + taxAmount).toFixed(2));
        break;
      case "B":
        out.taxblAmtB = Number((out.taxblAmtB + taxableAmount).toFixed(2));
        out.taxAmtB = Number((out.taxAmtB + taxAmount).toFixed(2));
        break;
      case "C":
        out.taxblAmtC = Number((out.taxblAmtC + taxableAmount).toFixed(2));
        out.taxAmtC = Number((out.taxAmtC + taxAmount).toFixed(2));
        break;
      case "D":
        out.taxblAmtD = Number((out.taxblAmtD + taxableAmount).toFixed(2));
        out.taxAmtD = Number((out.taxAmtD + taxAmount).toFixed(2));
        break;
      case "E":
        out.taxblAmtE = Number((out.taxblAmtE + taxableAmount).toFixed(2));
        out.taxAmtE = Number((out.taxAmtE + taxAmount).toFixed(2));
        break;
    }
  }

  out.totTaxblAmt = Number(
    (
      out.taxblAmtA +
      out.taxblAmtB +
      out.taxblAmtC +
      out.taxblAmtD +
      out.taxblAmtE
    ).toFixed(2),
  );
  out.totTaxAmt = Number(
    (
      out.taxAmtA +
      out.taxAmtB +
      out.taxAmtC +
      out.taxAmtD +
      out.taxAmtE
    ).toFixed(2),
  );
  out.totAmt = Number((out.totTaxblAmt + out.totTaxAmt).toFixed(2));

  return out;
}
