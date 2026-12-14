import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, sign as cryptoSign } from "node:crypto";
import { describe, it } from "node:test";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import type { AppEnv } from "../config/env.js";
import type { OrganizationScopedRequest } from "../organizations/organization.decorators.js";
import {
  buildDigitalAssetLinksStatements,
  normalizeSha256Fingerprint,
  parseAndroidAdditionalAssetLinks,
  resolvePasskeyOrigins,
  resolvePasskeyRpId,
  sha256FingerprintToApkKeyHashOrigin,
} from "./android-assetlinks.utils.js";
import { PasskeysController } from "./passkeys.controller.js";
import { PasskeysService } from "./passkeys.service.js";

function encodeCborPositiveOrNegativeInt(value: number): Buffer {
  if (value >= 0) {
    if (value < 24) return Buffer.from([value]);
    if (value <= 0xff) return Buffer.from([24, value]);
    throw new Error("Unsupported CBOR int");
  }
  const encoded = -1 - value;
  if (encoded < 24) return Buffer.from([0x20 | encoded]);
  if (encoded <= 0xff) return Buffer.from([0x38, encoded]);
  throw new Error("Unsupported CBOR negative int");
}

function encodeCborBytes(buf: Buffer): Buffer {
  if (buf.length < 24) {
    return Buffer.concat([Buffer.from([0x40 | buf.length]), buf]);
  }
  if (buf.length <= 0xff) {
    return Buffer.concat([Buffer.from([0x58, buf.length]), buf]);
  }
  const len = Buffer.alloc(2);
  len.writeUInt16BE(buf.length, 0);
  return Buffer.concat([Buffer.from([0x59]), len, buf]);
}

function encodeCborText(text: string): Buffer {
  const buf = Buffer.from(text, "utf8");
  if (buf.length < 24) {
    return Buffer.concat([Buffer.from([0x60 | buf.length]), buf]);
  }
  throw new Error("Unsupported CBOR text length");
}

function encodeCborCoseEc2Key(x: Buffer, y: Buffer): Buffer {
  // CBOR map with 5 entries: { 1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y }
  return Buffer.concat([
    Buffer.from([0xa5]),
    encodeCborPositiveOrNegativeInt(1),
    encodeCborPositiveOrNegativeInt(2),
    encodeCborPositiveOrNegativeInt(3),
    encodeCborPositiveOrNegativeInt(-7),
    encodeCborPositiveOrNegativeInt(-1),
    encodeCborPositiveOrNegativeInt(1),
    encodeCborPositiveOrNegativeInt(-2),
    encodeCborBytes(x),
    encodeCborPositiveOrNegativeInt(-3),
    encodeCborBytes(y),
  ]);
}

function buildSyntheticPasskeyCredential() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const jwk = publicKey.export({ format: "jwk" }) as {
    x: string;
    y: string;
  };
  const xBytes = Buffer.from(jwk.x, "base64url");
  const yBytes = Buffer.from(jwk.y, "base64url");
  const credentialIdBytes = randomBytes(32);
  const credentialId = credentialIdBytes.toString("base64url");
  const cosePublicKey = encodeCborCoseEc2Key(xBytes, yBytes);

  return {
    credentialId,
    credentialIdBytes,
    privateKey,
    cosePublicKey,
  };
}

function createSyntheticRegistrationResponse(params: {
  rpId: string;
  origin: string;
  challenge: string;
  cred: ReturnType<typeof buildSyntheticPasskeyCredential>;
  transports?: Array<"internal" | "hybrid">;
}): RegistrationResponseJSON {
  const clientDataJson = Buffer.from(
    JSON.stringify({
      type: "webauthn.create",
      challenge: params.challenge,
      origin: params.origin,
      crossOrigin: false,
    }),
    "utf8",
  );

  const rpIdHash = createHash("sha256").update(params.rpId, "utf8").digest();
  // Flags: UP (0x01) | UV (0x04) | AT (0x40) | BE (0x08) | BS (0x10) = 0x5d
  const flags = Buffer.from([0x5d]);
  const signCount = Buffer.alloc(4);
  signCount.writeUInt32BE(0, 0);
  const aaguid = Buffer.alloc(16, 0);
  const credIdLen = Buffer.alloc(2);
  credIdLen.writeUInt16BE(params.cred.credentialIdBytes.length, 0);

  const authData = Buffer.concat([
    rpIdHash,
    flags,
    signCount,
    aaguid,
    credIdLen,
    params.cred.credentialIdBytes,
    params.cred.cosePublicKey,
  ]);

  // CBOR map { "fmt": "none", "attStmt": {}, "authData": authData }
  const attestationObject = Buffer.concat([
    Buffer.from([0xa3]),
    encodeCborText("fmt"),
    encodeCborText("none"),
    encodeCborText("attStmt"),
    Buffer.from([0xa0]),
    encodeCborText("authData"),
    encodeCborBytes(authData),
  ]);

  return {
    id: params.cred.credentialId,
    rawId: params.cred.credentialId,
    type: "public-key",
    authenticatorAttachment: "platform",
    clientExtensionResults: {},
    response: {
      clientDataJSON: clientDataJson.toString("base64url"),
      attestationObject: attestationObject.toString("base64url"),
      transports: params.transports ?? ["internal"],
    },
  };
}

function createSyntheticAuthenticationResponse(params: {
  rpId: string;
  origin: string;
  challenge: string;
  cred: ReturnType<typeof buildSyntheticPasskeyCredential>;
  counter: number;
}): AuthenticationResponseJSON {
  const clientDataJson = Buffer.from(
    JSON.stringify({
      type: "webauthn.get",
      challenge: params.challenge,
      origin: params.origin,
      crossOrigin: false,
    }),
    "utf8",
  );
  const clientDataHash = createHash("sha256").update(clientDataJson).digest();

  const rpIdHash = createHash("sha256").update(params.rpId, "utf8").digest();
  // Flags: UP (0x01) | UV (0x04) | BE (0x08) | BS (0x10) = 0x1d
  const flags = Buffer.from([0x1d]);
  const signCount = Buffer.alloc(4);
  signCount.writeUInt32BE(params.counter, 0);
  const authenticatorData = Buffer.concat([rpIdHash, flags, signCount]);

  const signedPayload = Buffer.concat([authenticatorData, clientDataHash]);
  const signature = cryptoSign("sha256", signedPayload, params.cred.privateKey);

  return {
    id: params.cred.credentialId,
    rawId: params.cred.credentialId,
    type: "public-key",
    authenticatorAttachment: "platform",
    clientExtensionResults: {},
    response: {
      clientDataJSON: clientDataJson.toString("base64url"),
      authenticatorData: authenticatorData.toString("base64url"),
      signature: signature.toString("base64url"),
    },
  };
}

function createInMemoryPasskeysHarness(envOverride?: Partial<AppEnv>) {
  const passkeys = new Map<string, Record<string, unknown>>();
  const users = new Map<string, Record<string, unknown>>([
    [
      "usr_owner_1",
      {
        id: "usr_owner_1",
        name: "Grace Wanjiku",
        email: "grace@acme-hardware.co.ke",
        emailVerified: true,
        image: null,
        platformRole: "USER",
      },
    ],
    [
      "usr_other_2",
      {
        id: "usr_other_2",
        name: "Other User",
        email: "other@acme-hardware.co.ke",
        emailVerified: true,
        image: null,
        platformRole: "USER",
      },
    ],
  ]);
  const memberships = [
    {
      id: "mem_1",
      userId: "usr_owner_1",
      role: "owner",
      createdAt: new Date("2026-01-01T00:00:00Z"),
      organization: {
        id: "org_acme_1",
        name: "Acme Hardware",
        slug: "acme-hardware",
        logo: null,
      },
    },
  ];
  const sessions: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];
  const redisStore = new Map<string, string>();
  let seq = 1;

  const prismaService = {
    raw: {
      passkey: {
        findMany: async ({ where }: { where: { userId: string } }) =>
          Array.from(passkeys.values()).filter((p) => p.userId === where.userId),
        findUnique: async ({
          where,
          include,
        }: {
          where: { credentialID?: string; id?: string };
          include?: { user?: unknown };
        }) => {
          const found =
            Array.from(passkeys.values()).find((p) =>
              where.credentialID
                ? p.credentialID === where.credentialID
                : p.id === where.id,
            ) ?? null;
          if (!found) return null;
          if (include?.user) {
            return {
              ...found,
              user: users.get(String(found.userId)) ?? null,
            };
          }
          return found;
        },
        findFirst: async ({
          where,
        }: {
          where: { id: string; userId: string };
        }) => {
          const found = passkeys.get(where.id);
          if (!found || found.userId !== where.userId) return null;
          return found;
        },
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const id = `pk_${seq++}`;
          const row = {
            id,
            createdAt: new Date(),
            ...data,
          };
          passkeys.set(id, row);
          return row;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const existing = passkeys.get(where.id);
          if (!existing) throw new Error("Missing passkey row");
          const next = { ...existing, ...data };
          passkeys.set(where.id, next);
          return next;
        },
        delete: async ({ where }: { where: { id: string } }) => {
          const existing = passkeys.get(where.id);
          passkeys.delete(where.id);
          return existing;
        },
      },
      user: {
        findUnique: async ({ where }: { where: { email?: string; id?: string } }) => {
          if (where.id) return users.get(where.id) ?? null;
          if (where.email) {
            return (
              Array.from(users.values()).find((u) => u.email === where.email) ??
              null
            );
          }
          return null;
        },
      },
      member: {
        findMany: async ({ where }: { where: { userId: string } }) =>
          memberships.filter((m) => m.userId === where.userId),
      },
      session: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          sessions.push(data);
          return data;
        },
      },
      auditLog: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          auditLogs.push(data);
          return data;
        },
      },
    },
  };

  const redisService = {
    setJson: async (key: string, value: unknown) => {
      redisStore.set(key, JSON.stringify(value));
    },
    getJson: async <T>(key: string): Promise<T | null> => {
      const raw = redisStore.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    consumeJson: async <T>(key: string): Promise<T | null> => {
      const raw = redisStore.get(key);
      if (!raw) return null;
      redisStore.delete(key);
      return JSON.parse(raw) as T;
    },
  };

  const resolvedEnv: AppEnv = {
    NODE_ENV: "test",
    PORT: 3000,
    HOST: "0.0.0.0",
    DATABASE_URL: "postgresql://localhost/test",
    REDIS_URL: "redis://localhost:6379",
    REDIS_KEY_PREFIX: "scace:",
    BETTER_AUTH_SECRET: "a".repeat(32),
    BETTER_AUTH_URL: "https://api.scace.io",
    CORS_ALLOWED_ORIGINS: ["https://auth.scace.io"],
    RESEND_API_KEY: null,
    RESEND_FROM_EMAIL: "Scace <onboarding@resend.dev>",
    RUSTFS_ENDPOINT: "http://localhost:9000",
    RUSTFS_PUBLIC_ENDPOINT: "http://localhost:9000",
    RUSTFS_REGION: "us-east-1",
    RUSTFS_ACCESS_KEY: null,
    RUSTFS_SECRET_KEY: null,
    RUSTFS_BUCKET_PREFIX: "scace-org-",
    STORAGE_DEFAULT_QUOTA_BYTES: 1024,
    STORAGE_MAX_FILE_BYTES: 1024,
    STORAGE_PRESIGN_EXPIRES_SECONDS: 900,
    CRM_ENCRYPTION_KEY: null,
    CRM_ALLOW_PRIVATE_URLS: false,
    CRM_REQUEST_TIMEOUT_MS: 10000,
    APP_URL: "https://api.scace.io",
    AUTH_PORTAL_URL: "https://auth.scace.io",
    AUTH_TOKEN_ENCRYPTION_KEY: null,
    OAUTH_ISSUER_URL: "https://api.scace.io",
    OAUTH_ACCESS_TOKEN_TTL_SECONDS: 900,
    OAUTH_REFRESH_TOKEN_TTL_SECONDS: 2592000,
    CUSTOMER_AUTH_JWT_SECRET: null,
    CUSTOMER_ACCESS_TOKEN_TTL_SECONDS: 900,
    CUSTOMER_REFRESH_TOKEN_TTL_SECONDS: 2592000,
    CUSTOMER_OTP_TTL_SECONDS: 600,
    CUSTOMER_ALLOWED_REDIRECT_ORIGINS: [],
    GOOGLE_OAUTH_CLIENT_ID: null,
    GOOGLE_OAUTH_CLIENT_SECRET: null,
    MICROSOFT_OAUTH_CLIENT_ID: null,
    MICROSOFT_OAUTH_CLIENT_SECRET: null,
    MICROSOFT_OAUTH_TENANT_ID: "common",
    GITHUB_OAUTH_CLIENT_ID: null,
    GITHUB_OAUTH_CLIENT_SECRET: null,
    OIDC_SSO_CLIENT_ID: null,
    OIDC_SSO_CLIENT_SECRET: null,
    OIDC_SSO_ISSUER_URL: null,
    SENTRY_DSN: null,
    SENTRY_ENVIRONMENT: "test",
    SENTRY_RELEASE: null,
    SENTRY_CAPTURE_4XX: true,
    POSTHOG_API_KEY: null,
    POSTHOG_HOST: "https://us.i.posthog.com",
    POSTHOG_PERSONAL_API_KEY: null,
    POSTHOG_ENABLED: false,
    PAYMENTS_ENCRYPTION_KEY: null,
    MPESA_PUBLIC_CALLBACK_BASE_URL: "https://api.scace.io",
    MPESA_REQUEST_TIMEOUT_MS: 15000,
    COMMUNICATION_WEBHOOK_ALLOW_PRIVATE: false,
    COMMUNICATION_ALLOW_PRIVATE_WEBHOOKS: false,
    COMMUNICATION_WEBHOOK_ENCRYPTION_KEY: null,
    COMMUNICATION_WEBHOOK_TIMEOUT_MS: 10000,
    EXPIRY_SCANNER_ENABLED: false,
    REPORT_SCHEDULER_ENABLED: false,
    OUTBOX_DISPATCHER_ENABLED: false,
    SYSTEM_ADMIN_EMAILS: [],
    BILLING_DEFAULT_TRIAL_DAYS: 14,
    BILLING_DEFAULT_GRACE_DAYS: 7,
    BILLING_AUTO_PROVISION_TRIAL: true,
    BILLING_ENFORCEMENT_ENABLED: true,
    BILLING_ENCRYPTION_KEY: null,
    ANDROID_APP_PACKAGE_NAME: "android.scace.io",
    ANDROID_APP_SHA256_FINGERPRINTS: [
      "11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF",
    ],
    ANDROID_ADDITIONAL_ASSET_LINKS: [],
    PASSKEY_RP_ID: "scace.io",
    PASSKEY_RP_NAME: "Scace",
    PASSKEY_ALLOWED_ORIGINS: [],
    ...envOverride,
  } as AppEnv;

  const service = new PasskeysService(
    prismaService as never,
    redisService as never,
    undefined,
    () => resolvedEnv,
  );
  const controller = new PasskeysController(service);

  return {
    service,
    controller,
    passkeys,
    sessions,
    auditLogs,
    resolvedEnv,
  };
}

describe("Android Digital Asset Links & Passkey Authentication", () => {
  it("normalizes SHA-256 certificate fingerprints and derives android:apk-key-hash origins", () => {
    const rawHex =
      "aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99:aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99";
    const normalized = normalizeSha256Fingerprint(rawHex);
    assert.equal(normalized, rawHex.toUpperCase());
    assert.equal(normalizeSha256Fingerprint("not-a-sha256"), null);

    const origin = sha256FingerprintToApkKeyHashOrigin(rawHex);
    const expectedBase64Url = Buffer.from(rawHex.replace(/:/g, ""), "hex").toString(
      "base64url",
    );
    assert.equal(origin, `android:apk-key-hash:${expectedBase64Url}`);
  });

  it("builds /.well-known/assetlinks.json for android.scace.io and merges additional builds", () => {
    const extra = parseAndroidAdditionalAssetLinks(
      JSON.stringify([
        {
          packageName: "android.scace.io.staging",
          sha256CertFingerprints: [
            "00112233445566778899AABBCCDDEEFF00112233445566778899AABBCCDDEEFF",
          ],
        },
      ]),
    );
    const statements = buildDigitalAssetLinksStatements({
      ANDROID_APP_PACKAGE_NAME: "android.scace.io",
      ANDROID_APP_SHA256_FINGERPRINTS: [
        "11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF",
      ],
      ANDROID_ADDITIONAL_ASSET_LINKS: extra,
    });

    assert.equal(statements.length, 2);
    assert.equal(statements[0]?.target.namespace, "android_app");
    assert.equal(statements[0]?.target.package_name, "android.scace.io");
    assert.deepEqual(statements[0]?.relation, [
      "delegate_permission/common.handle_all_urls",
      "delegate_permission/common.get_login_creds",
    ]);
    assert.equal(statements[1]?.target.package_name, "android.scace.io.staging");

    const emptyStatements = buildDigitalAssetLinksStatements({
      ANDROID_APP_PACKAGE_NAME: "android.scace.io",
      ANDROID_APP_SHA256_FINGERPRINTS: [],
      ANDROID_ADDITIONAL_ASSET_LINKS: [],
    });
    assert.deepEqual(emptyStatements, []);
  });

  it("resolves RP ID and combined web + Android origins cleanly", () => {
    assert.equal(
      resolvePasskeyRpId({
        APP_URL: "http://localhost:3000",
        AUTH_PORTAL_URL: "https://auth.scace.io",
        BETTER_AUTH_URL: "http://localhost:3000",
      }),
      "localhost",
    );
    assert.equal(
      resolvePasskeyRpId({
        APP_URL: "https://api.scace.io",
        AUTH_PORTAL_URL: "https://auth.scace.io",
        BETTER_AUTH_URL: "https://api.scace.io",
      }),
      "scace.io",
    );
    assert.equal(
      resolvePasskeyRpId({
        PASSKEY_RP_ID: "custom.example.com",
        APP_URL: "https://api.scace.io",
        AUTH_PORTAL_URL: "https://auth.scace.io",
        BETTER_AUTH_URL: "https://api.scace.io",
      }),
      "custom.example.com",
    );

    const origins = resolvePasskeyOrigins({
      APP_URL: "https://api.scace.io",
      AUTH_PORTAL_URL: "https://auth.scace.io",
      BETTER_AUTH_URL: "https://api.scace.io",
      CORS_ALLOWED_ORIGINS: ["https://pos.scace.io"],
      PASSKEY_ALLOWED_ORIGINS: ["https://erp.scace.io"],
      ANDROID_APP_SHA256_FINGERPRINTS: [
        "11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF",
      ],
    });
    assert.ok(origins.includes("https://auth.scace.io"));
    assert.ok(origins.includes("https://erp.scace.io"));
    assert.ok(origins.some((o) => o.startsWith("android:apk-key-hash:")));
  });

  it("registers and authenticates an Android Credential Manager passkey via android:apk-key-hash origin and issues a bearer session", async () => {
    const { service, passkeys, sessions, auditLogs, resolvedEnv } =
      createInMemoryPasskeysHarness();
    const androidOrigin = sha256FingerprintToApkKeyHashOrigin(
      resolvedEnv.ANDROID_APP_SHA256_FINGERPRINTS[0]!,
    )!;
    const cred = buildSyntheticPasskeyCredential();

    const regStart = await service.createRegistrationOptions({
      userId: "usr_owner_1",
      email: "grace@acme-hardware.co.ke",
      name: "Grace Wanjiku",
      authenticatorAttachment: "platform",
      passkeyName: "Pixel 9 Biometric",
    });
    assert.equal(regStart.rpId, "scace.io");
    assert.ok(regStart.challengeToken.startsWith("pkreg_"));

    const regResponse = createSyntheticRegistrationResponse({
      rpId: "scace.io",
      origin: androidOrigin,
      challenge: regStart.options.challenge,
      cred,
    });

    const regVerified = await service.verifyRegistration({
      userId: "usr_owner_1",
      challengeToken: regStart.challengeToken,
      response: regResponse,
      organizationId: "org_acme_1",
    });

    assert.equal(regVerified.passkey.name, "Pixel 9 Biometric");
    assert.equal(regVerified.passkey.credentialID, cred.credentialId);
    assert.equal(passkeys.size, 1);
    assert.equal(auditLogs.length, 1);

    // Challenge token cannot be replayed
    await assert.rejects(
      () =>
        service.verifyRegistration({
          userId: "usr_owner_1",
          challengeToken: regStart.challengeToken,
          response: regResponse,
        }),
      BadRequestException,
    );

    // Authenticate with same passkey
    const authStart = await service.createAuthenticationOptions({
      email: "grace@acme-hardware.co.ke",
    });
    assert.equal(authStart.options.allowCredentials?.[0]?.id, cred.credentialId);

    const authResponse = createSyntheticAuthenticationResponse({
      rpId: "scace.io",
      origin: androidOrigin,
      challenge: authStart.options.challenge,
      cred,
      counter: 1,
    });

    const authVerified = await service.verifyAuthentication({
      challengeToken: authStart.challengeToken,
      response: authResponse,
      ipAddress: "196.201.214.1",
      userAgent: "ScaceAndroid/1.0.0 (Android 15)",
    });

    assert.ok(authVerified.token.length > 20);
    assert.equal(authVerified.activeOrganizationId, "org_acme_1");
    assert.equal(authVerified.user.id, "usr_owner_1");
    assert.equal(authVerified.organizations[0]?.slug, "acme-hardware");
    assert.equal(sessions.length, 1);
    assert.equal(
      passkeys.get(regVerified.passkey.id)?.counter,
      1,
    );

    // Replay of authentication challenge must fail
    await assert.rejects(
      () =>
        service.verifyAuthentication({
          challengeToken: authStart.challengeToken,
          response: authResponse,
        }),
      BadRequestException,
    );
  });

  it("rejects untrusted Android origins, cross-user challenge tampering, duplicate credentials, and unauthorized management", async () => {
    const { service, controller } = createInMemoryPasskeysHarness();
    const cred = buildSyntheticPasskeyCredential();

    // Untrusted origin must be rejected
    const badOriginStart = await service.createRegistrationOptions({
      userId: "usr_owner_1",
      email: "grace@acme-hardware.co.ke",
    });
    const badOriginResp = createSyntheticRegistrationResponse({
      rpId: "scace.io",
      origin: "android:apk-key-hash:untrusted-rogue-apk-hash",
      challenge: badOriginStart.options.challenge,
      cred,
    });
    await assert.rejects(
      () =>
        service.verifyRegistration({
          userId: "usr_owner_1",
          challengeToken: badOriginStart.challengeToken,
          response: badOriginResp,
        }),
      BadRequestException,
    );

    // Cross-user registration challenge hijacking must fail
    const userAStart = await service.createRegistrationOptions({
      userId: "usr_owner_1",
      email: "grace@acme-hardware.co.ke",
    });
    const validWebResp = createSyntheticRegistrationResponse({
      rpId: "scace.io",
      origin: "https://auth.scace.io",
      challenge: userAStart.options.challenge,
      cred,
    });
    await assert.rejects(
      () =>
        service.verifyRegistration({
          userId: "usr_other_2",
          challengeToken: userAStart.challengeToken,
          response: validWebResp,
        }),
      UnauthorizedException,
    );

    // Legitimate web passkey registration + duplicate credential rejection
    const webStart1 = await service.createRegistrationOptions({
      userId: "usr_owner_1",
      email: "grace@acme-hardware.co.ke",
    });
    const reg1 = await service.verifyRegistration({
      userId: "usr_owner_1",
      challengeToken: webStart1.challengeToken,
      response: createSyntheticRegistrationResponse({
        rpId: "scace.io",
        origin: "https://auth.scace.io",
        challenge: webStart1.options.challenge,
        cred,
      }),
    });

    const webStart2 = await service.createRegistrationOptions({
      userId: "usr_other_2",
      email: "other@acme-hardware.co.ke",
    });
    await assert.rejects(
      () =>
        service.verifyRegistration({
          userId: "usr_other_2",
          challengeToken: webStart2.challengeToken,
          response: createSyntheticRegistrationResponse({
            rpId: "scace.io",
            origin: "https://auth.scace.io",
            challenge: webStart2.options.challenge,
            cred,
          }),
        }),
      ConflictException,
    );

    // Rename & delete enforce ownership
    await assert.rejects(
      () => service.renamePasskey("usr_other_2", String(reg1.passkey.id), "Stolen"),
      NotFoundException,
    );
    await assert.rejects(
      () => service.deletePasskey("usr_other_2", String(reg1.passkey.id)),
      NotFoundException,
    );

    const renamed = await service.renamePasskey(
      "usr_owner_1",
      String(reg1.passkey.id),
      "Renamed Work Key",
    );
    assert.equal(renamed.passkey.name, "Renamed Work Key");

    // Controller guards reject service principals on human passkey endpoints
    const serviceReq = {
      session: {
        user: { id: "service:cli_1", email: "svc@scace.local", name: "SVC" },
        session: { id: "ses_svc", activeOrganizationId: "org_acme_1" },
      },
      authContext: {
        authMethod: "OAUTH2_ACCESS_TOKEN",
        organizationId: "org_acme_1",
        isServicePrincipal: true,
      },
      headers: {},
    } as unknown as OrganizationScopedRequest;

    await assert.rejects(
      () => controller.createRegistrationOptions(serviceReq, {}),
      ForbiddenException,
    );

    const config = controller.getAndroidConfig();
    assert.equal(config.packageName, "android.scace.io");
    assert.equal(config.namespace, "android_app");
    assert.equal(config.assetLinksConfigured, true);
    assert.ok(Array.isArray(config.sha256CertFingerprints));
    assert.equal(config.sha256CertFingerprints.length, 1);
    assert.ok(config.assetLinksUrl.endsWith("/.well-known/assetlinks.json"));

    const deleted = await service.deletePasskey("usr_owner_1", String(reg1.passkey.id));
    assert.equal(deleted.deleted, true);
  });
});
