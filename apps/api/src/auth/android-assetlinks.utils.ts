export const DEFAULT_ANDROID_PACKAGE_NAME = "android.scace.io";
export const DEFAULT_ANDROID_ASSET_LINK_RELATIONS = [
  "delegate_permission/common.handle_all_urls",
  "delegate_permission/common.get_login_creds",
] as const;

export interface AndroidAssetLinkTarget {
  namespace: "android_app";
  package_name: string;
  sha256_cert_fingerprints: string[];
}

export interface DigitalAssetLinkStatement {
  relation: string[];
  target: AndroidAssetLinkTarget;
}

export interface AdditionalAndroidAssetLinkEntry {
  packageName: string;
  sha256CertFingerprints: string[];
  relations?: string[];
}

export interface AndroidAssetLinksEnvInput {
  ANDROID_APP_PACKAGE_NAME?: string;
  ANDROID_APP_SHA256_FINGERPRINTS?: string[];
  ANDROID_ADDITIONAL_ASSET_LINKS?: AdditionalAndroidAssetLinkEntry[];
}

export interface PasskeyOriginEnvInput extends AndroidAssetLinksEnvInput {
  APP_URL: string;
  AUTH_PORTAL_URL: string;
  BETTER_AUTH_URL: string;
  CORS_ALLOWED_ORIGINS: string[];
  PASSKEY_RP_ID?: string | null;
  PASSKEY_ALLOWED_ORIGINS?: string[];
}

export function normalizeSha256Fingerprint(raw: string): string | null {
  const hex = raw.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
  if (!/^[0-9A-F]{64}$/.test(hex)) {
    return null;
  }
  const pairs: string[] = [];
  for (let i = 0; i < hex.length; i += 2) {
    pairs.push(hex.slice(i, i + 2));
  }
  return pairs.join(":");
}

export function parseFingerprintList(raw?: string | null): string[] {
  if (!raw || raw.trim().length === 0) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(",")) {
    const normalized = normalizeSha256Fingerprint(part);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

export function sha256FingerprintToApkKeyHashOrigin(fingerprint: string): string | null {
  const normalized = normalizeSha256Fingerprint(fingerprint);
  if (!normalized) {
    return null;
  }
  const hex = normalized.replace(/:/g, "");
  const bytes = Buffer.from(hex, "hex");
  return `android:apk-key-hash:${bytes.toString("base64url")}`;
}

export function parseAndroidAdditionalAssetLinks(
  raw?: string | null,
): AdditionalAndroidAssetLinkEntry[] {
  if (!raw || raw.trim().length === 0) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    const entries: AdditionalAndroidAssetLinkEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        continue;
      }
      const record = item as Record<string, unknown>;
      const rawPackage =
        typeof record.packageName === "string"
          ? record.packageName
          : typeof record.package_name === "string"
            ? record.package_name
            : "";
      const packageName = rawPackage.trim();
      if (!packageName || !/^[a-zA-Z0-9._-]+$/.test(packageName)) {
        continue;
      }

      const rawFingerprints = Array.isArray(record.sha256CertFingerprints)
        ? record.sha256CertFingerprints
        : Array.isArray(record.sha256_cert_fingerprints)
          ? record.sha256_cert_fingerprints
          : [];
      const fingerprints = Array.from(
        new Set(
          rawFingerprints
            .filter((fp): fp is string => typeof fp === "string")
            .map((fp) => normalizeSha256Fingerprint(fp))
            .filter((fp): fp is string => fp !== null),
        ),
      );
      if (fingerprints.length === 0) {
        continue;
      }

      const relations = Array.isArray(record.relations)
        ? record.relations.filter(
            (rel): rel is string => typeof rel === "string" && rel.trim().length > 0,
          )
        : Array.isArray(record.relation)
          ? record.relation.filter(
              (rel): rel is string => typeof rel === "string" && rel.trim().length > 0,
            )
          : undefined;

      entries.push({
        packageName,
        sha256CertFingerprints: fingerprints,
        ...(relations && relations.length > 0 ? { relations } : {}),
      });
    }
    return entries;
  } catch {
    return [];
  }
}

export function buildDigitalAssetLinksStatements(
  input: AndroidAssetLinksEnvInput,
): DigitalAssetLinkStatement[] {
  const statements: DigitalAssetLinkStatement[] = [];
  const primaryPackage =
    input.ANDROID_APP_PACKAGE_NAME?.trim() || DEFAULT_ANDROID_PACKAGE_NAME;
  const primaryFingerprints = Array.from(
    new Set(
      (input.ANDROID_APP_SHA256_FINGERPRINTS ?? [])
        .map((fp) => normalizeSha256Fingerprint(fp))
        .filter((fp): fp is string => fp !== null),
    ),
  );

  if (primaryFingerprints.length > 0) {
    statements.push({
      relation: [...DEFAULT_ANDROID_ASSET_LINK_RELATIONS],
      target: {
        namespace: "android_app",
        package_name: primaryPackage,
        sha256_cert_fingerprints: primaryFingerprints,
      },
    });
  }

  for (const extra of input.ANDROID_ADDITIONAL_ASSET_LINKS ?? []) {
    const fingerprints = Array.from(
      new Set(
        extra.sha256CertFingerprints
          .map((fp) => normalizeSha256Fingerprint(fp))
          .filter((fp): fp is string => fp !== null),
      ),
    );
    if (!extra.packageName || fingerprints.length === 0) {
      continue;
    }
    statements.push({
      relation:
        extra.relations && extra.relations.length > 0
          ? [...extra.relations]
          : [...DEFAULT_ANDROID_ASSET_LINK_RELATIONS],
      target: {
        namespace: "android_app",
        package_name: extra.packageName.trim(),
        sha256_cert_fingerprints: fingerprints,
      },
    });
  }

  return statements;
}

export function resolveAndroidApkKeyHashOrigins(
  input: AndroidAssetLinksEnvInput,
): string[] {
  const origins = new Set<string>();
  for (const fp of input.ANDROID_APP_SHA256_FINGERPRINTS ?? []) {
    const origin = sha256FingerprintToApkKeyHashOrigin(fp);
    if (origin) {
      origins.add(origin);
    }
  }
  for (const extra of input.ANDROID_ADDITIONAL_ASSET_LINKS ?? []) {
    for (const fp of extra.sha256CertFingerprints) {
      const origin = sha256FingerprintToApkKeyHashOrigin(fp);
      if (origin) {
        origins.add(origin);
      }
    }
  }
  return Array.from(origins);
}

export function resolvePasskeyRpId(input: {
  PASSKEY_RP_ID?: string | null;
  APP_URL: string;
  AUTH_PORTAL_URL: string;
  BETTER_AUTH_URL: string;
}): string {
  const explicit = input.PASSKEY_RP_ID?.trim().toLowerCase();
  if (explicit) {
    return explicit;
  }

  for (const rawUrl of [input.APP_URL, input.BETTER_AUTH_URL, input.AUTH_PORTAL_URL]) {
    try {
      const host = new URL(rawUrl).hostname.toLowerCase();
      if (host === "localhost" || host === "127.0.0.1") {
        return "localhost";
      }
      if (host === "scace.io" || host.endsWith(".scace.io")) {
        return "scace.io";
      }
      if (host) {
        return host;
      }
    } catch {
      // ignore invalid URL
    }
  }

  return "scace.io";
}

function tryNormalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith("android:apk-key-hash:")) {
    return trimmed;
  }
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

export function resolvePasskeyOrigins(input: PasskeyOriginEnvInput): string[] {
  const origins = new Set<string>([
    "https://scace.io",
    "https://auth.scace.io",
    "https://app.scace.io",
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
  ]);

  const candidates = [
    input.APP_URL,
    input.AUTH_PORTAL_URL,
    input.BETTER_AUTH_URL,
    ...input.CORS_ALLOWED_ORIGINS,
    ...(input.PASSKEY_ALLOWED_ORIGINS ?? []),
  ];

  for (const candidate of candidates) {
    const normalized = tryNormalizeOrigin(candidate);
    if (normalized) {
      origins.add(normalized);
    }
  }

  for (const androidOrigin of resolveAndroidApkKeyHashOrigins(input)) {
    origins.add(androidOrigin);
  }

  return Array.from(origins);
}
