import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import type { Prisma } from "@scace/db";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { getEnv, type AppEnv } from "../config/env.js";
import { PrismaService } from "../database/prisma.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { RedisService } from "../redis/redis.service.js";
import {
  buildDigitalAssetLinksStatements,
  resolveAndroidApkKeyHashOrigins,
  resolvePasskeyOrigins,
  resolvePasskeyRpId,
} from "./android-assetlinks.utils.js";
import { generateRandomToken, sha256Hex } from "./crypto.utils.js";

const PASSKEY_CHALLENGE_TTL_SECONDS = 300;
const PASSKEY_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredRegistrationChallenge {
  kind: "registration";
  userId: string;
  expectedChallenge: string;
  expectedRpId: string;
  passkeyName: string | null;
  createdAt: string;
}

interface StoredAuthenticationChallenge {
  kind: "authentication";
  expectedChallenge: string;
  expectedRpId: string;
  targetUserId: string | null;
  createdAt: string;
}

function parseTransports(raw?: string | null): AuthenticatorTransportFuture[] | undefined {
  if (!raw || raw.trim().length === 0) {
    return undefined;
  }
  const items = raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0) as AuthenticatorTransportFuture[];
  return items.length > 0 ? items : undefined;
}

function toArrayBufferUint8Array(input: Buffer | Uint8Array): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(input);
}

@Injectable()
export class PasskeysService {
  private readonly resolveEnv: () => AppEnv;

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(RedisService) private readonly redisService: RedisService,
    @Optional()
    @Inject(AnalyticsService)
    private readonly analyticsService?: AnalyticsService,
    @Optional()
    @Inject("PASSKEY_ENV_RESOLVER")
    envResolver?: () => AppEnv,
  ) {
    this.resolveEnv = envResolver ?? getEnv;
  }

  private registrationKey(token: string): string {
    return `passkey:reg:${sha256Hex(token)}`;
  }

  private authenticationKey(token: string): string {
    return `passkey:auth:${sha256Hex(token)}`;
  }

  private async recordAudit(params: {
    organizationId?: string | null;
    actorUserId: string;
    action: string;
    resourceId: string;
    metadata?: Record<string, unknown>;
  }) {
    if (!params.organizationId) {
      return;
    }
    try {
      await this.prismaService.raw.auditLog.create({
        data: {
          organizationId: params.organizationId,
          actorUserId: params.actorUserId,
          action: params.action,
          resourceType: "Passkey",
          resourceId: params.resourceId,
          metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
        },
      });
    } catch {
      // Non-fatal if audit logging fails or DB is unavailable
    }
  }

  getAndroidPasskeyConfig() {
    const env = this.resolveEnv();
    const statements = buildDigitalAssetLinksStatements(env);
    const androidOrigins = resolveAndroidApkKeyHashOrigins(env);
    const allOrigins = resolvePasskeyOrigins(env);

    const authPortalBase = (env.AUTH_PORTAL_URL || env.APP_URL || "https://auth.scace.io").replace(
      /\/+$/,
      "",
    );

    return {
      namespace: "android_app",
      packageName: env.ANDROID_APP_PACKAGE_NAME,
      rpId: resolvePasskeyRpId(env),
      rpName: env.PASSKEY_RP_NAME,
      assetLinksPath: "/.well-known/assetlinks.json",
      assetLinksUrl: `${authPortalBase}/.well-known/assetlinks.json`,
      assetLinksConfigured: statements.length > 0,
      sha256CertFingerprints: [...env.ANDROID_APP_SHA256_FINGERPRINTS],
      configuredFingerprintsCount: env.ANDROID_APP_SHA256_FINGERPRINTS.length,
      androidOriginsCount: androidOrigins.length,
      allowedOriginsCount: allOrigins.length,
    };
  }

  async createRegistrationOptions(params: {
    userId: string;
    email: string;
    name?: string | null;
    displayName?: string | null;
    authenticatorAttachment?: "platform" | "cross-platform";
    passkeyName?: string;
  }) {
    const env = this.resolveEnv();
    const rpId = resolvePasskeyRpId(env);

    const existingPasskeys = await this.prismaService.raw.passkey.findMany({
      where: { userId: params.userId },
      select: { credentialID: true, transports: true },
    });

    const options = await generateRegistrationOptions({
      rpName: env.PASSKEY_RP_NAME,
      rpID: rpId,
      userID: toArrayBufferUint8Array(Buffer.from(params.userId, "utf8")),
      userName: params.email || params.userId,
      userDisplayName: params.displayName || params.name || params.email || params.userId,
      attestationType: "none",
      excludeCredentials: existingPasskeys.map((item) => ({
        id: item.credentialID,
        transports: parseTransports(item.transports),
      })),
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
        ...(params.authenticatorAttachment
          ? { authenticatorAttachment: params.authenticatorAttachment }
          : {}),
      },
    });

    const challengeToken = `pkreg_${generateRandomToken(24)}`;
    const payload: StoredRegistrationChallenge = {
      kind: "registration",
      userId: params.userId,
      expectedChallenge: options.challenge,
      expectedRpId: rpId,
      passkeyName: params.passkeyName?.trim() || null,
      createdAt: new Date().toISOString(),
    };

    await this.redisService.setJson(
      this.registrationKey(challengeToken),
      payload,
      PASSKEY_CHALLENGE_TTL_SECONDS,
    );

    return {
      challengeToken,
      expiresInSeconds: PASSKEY_CHALLENGE_TTL_SECONDS,
      rpId,
      options,
    };
  }

  async verifyRegistration(params: {
    userId: string;
    challengeToken: string;
    response: RegistrationResponseJSON;
    name?: string;
    organizationId?: string | null;
  }) {
    const stored = await this.redisService.consumeJson<StoredRegistrationChallenge>(
      this.registrationKey(params.challengeToken),
    );
    if (!stored || stored.kind !== "registration") {
      throw new BadRequestException("Invalid or expired passkey registration challenge.");
    }
    if (stored.userId !== params.userId) {
      throw new UnauthorizedException(
        "Passkey registration challenge does not belong to the authenticated user.",
      );
    }

    const env = this.resolveEnv();
    const expectedOrigin = resolvePasskeyOrigins(env);

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: params.response,
        expectedChallenge: stored.expectedChallenge,
        expectedOrigin,
        expectedRPID: stored.expectedRpId,
        requireUserVerification: false,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error
          ? `Passkey registration verification failed: ${error.message}`
          : "Passkey registration verification failed.",
      );
    }

    if (!verification.verified || !verification.registrationInfo) {
      throw new BadRequestException("Passkey registration could not be verified.");
    }

    const { aaguid, credential, credentialBackedUp, credentialDeviceType } =
      verification.registrationInfo;

    const existing = await this.prismaService.raw.passkey.findUnique({
      where: { credentialID: credential.id },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException("This passkey credential is already registered.");
    }

    const resolvedName =
      params.name?.trim() ||
      stored.passkeyName ||
      `Passkey (${new Date().toISOString().slice(0, 10)})`;
    const transportsValue = Array.isArray(params.response.response?.transports)
      ? params.response.response.transports.join(",")
      : null;

    const created = await this.prismaService.raw.passkey.create({
      data: {
        name: resolvedName,
        userId: params.userId,
        credentialID: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString("base64"),
        counter: credential.counter,
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        transports: transportsValue,
        aaguid: aaguid || null,
      },
      select: {
        id: true,
        name: true,
        credentialID: true,
        deviceType: true,
        backedUp: true,
        transports: true,
        aaguid: true,
        createdAt: true,
      },
    });

    await this.recordAudit({
      organizationId: params.organizationId,
      actorUserId: params.userId,
      action: "auth.passkey.registered",
      resourceId: created.id,
      metadata: {
        deviceType: created.deviceType,
        backedUp: created.backedUp,
        origin: verification.registrationInfo.origin,
      },
    });

    this.analyticsService?.captureDomainEvent({
      distinctId: params.userId,
      event: "auth.passkey.registered",
      organizationId: params.organizationId ?? undefined,
      properties: {
        passkeyId: created.id,
        deviceType: created.deviceType,
      },
    });

    return { passkey: created };
  }

  async createAuthenticationOptions(params?: { email?: string }) {
    const env = this.resolveEnv();
    const rpId = resolvePasskeyRpId(env);
    let targetUserId: string | null = null;
    let allowCredentials: Array<{
      id: string;
      transports?: AuthenticatorTransportFuture[];
    }> = [];

    const normalizedEmail = params?.email?.trim().toLowerCase();
    if (normalizedEmail) {
      const user = await this.prismaService.raw.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (user) {
        targetUserId = user.id;
        const passkeys = await this.prismaService.raw.passkey.findMany({
          where: { userId: user.id },
          select: { credentialID: true, transports: true },
        });
        allowCredentials = passkeys.map((item) => ({
          id: item.credentialID,
          transports: parseTransports(item.transports),
        }));
      }
    }

    const options = await generateAuthenticationOptions({
      rpID: rpId,
      userVerification: "preferred",
      ...(allowCredentials.length > 0 ? { allowCredentials } : {}),
    });

    const challengeToken = `pkauth_${generateRandomToken(24)}`;
    const payload: StoredAuthenticationChallenge = {
      kind: "authentication",
      expectedChallenge: options.challenge,
      expectedRpId: rpId,
      targetUserId,
      createdAt: new Date().toISOString(),
    };

    await this.redisService.setJson(
      this.authenticationKey(challengeToken),
      payload,
      PASSKEY_CHALLENGE_TTL_SECONDS,
    );

    return {
      challengeToken,
      expiresInSeconds: PASSKEY_CHALLENGE_TTL_SECONDS,
      rpId,
      options,
    };
  }

  async verifyAuthentication(params: {
    challengeToken: string;
    response: AuthenticationResponseJSON;
    ipAddress?: string;
    userAgent?: string;
  }) {
    const stored = await this.redisService.consumeJson<StoredAuthenticationChallenge>(
      this.authenticationKey(params.challengeToken),
    );
    if (!stored || stored.kind !== "authentication") {
      throw new BadRequestException("Invalid or expired passkey authentication challenge.");
    }

    const passkey = await this.prismaService.raw.passkey.findUnique({
      where: { credentialID: params.response.id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            emailVerified: true,
            image: true,
            platformRole: true,
          },
        },
      },
    });

    if (!passkey || !passkey.user) {
      throw new UnauthorizedException("Passkey credential not recognized.");
    }

    if (stored.targetUserId && stored.targetUserId !== passkey.userId) {
      throw new UnauthorizedException("Passkey does not match the initiated account.");
    }

    const env = this.resolveEnv();
    const expectedOrigin = resolvePasskeyOrigins(env);

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response: params.response,
        expectedChallenge: stored.expectedChallenge,
        expectedOrigin,
        expectedRPID: stored.expectedRpId,
        credential: {
          id: passkey.credentialID,
          publicKey: toArrayBufferUint8Array(Buffer.from(passkey.publicKey, "base64")),
          counter: passkey.counter,
          transports: parseTransports(passkey.transports),
        },
        requireUserVerification: false,
      });
    } catch (error) {
      throw new UnauthorizedException(
        error instanceof Error
          ? `Passkey assertion verification failed: ${error.message}`
          : "Passkey assertion verification failed.",
      );
    }

    if (!verification.verified) {
      throw new UnauthorizedException("Passkey assertion could not be verified.");
    }

    await this.prismaService.raw.passkey.update({
      where: { id: passkey.id },
      data: {
        counter: verification.authenticationInfo.newCounter,
        backedUp: verification.authenticationInfo.credentialBackedUp,
      },
    });

    const memberships = await this.prismaService.raw.member.findMany({
      where: { userId: passkey.userId },
      select: {
        id: true,
        role: true,
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            logo: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const activeOrganizationId = memberships[0]?.organization.id ?? null;
    const sessionToken = generateRandomToken(32);
    const expiresAt = new Date(Date.now() + PASSKEY_SESSION_TTL_MS);
    const sessionId = `ses_${generateRandomToken(16).replace(/[^a-zA-Z0-9]/g, "").slice(0, 20)}`;

    const sessionRecord = await this.prismaService.raw.session.create({
      data: {
        id: sessionId,
        token: sessionToken,
        userId: passkey.userId,
        expiresAt,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
        activeOrganizationId,
      },
      select: {
        id: true,
        token: true,
        expiresAt: true,
        activeOrganizationId: true,
      },
    });

    await this.recordAudit({
      organizationId: activeOrganizationId,
      actorUserId: passkey.userId,
      action: "auth.passkey.signed_in",
      resourceId: passkey.id,
      metadata: {
        origin: verification.authenticationInfo.origin,
      },
    });

    this.analyticsService?.captureDomainEvent({
      distinctId: passkey.userId,
      event: "auth.passkey.signed_in",
      organizationId: activeOrganizationId ?? undefined,
      properties: {
        passkeyId: passkey.id,
      },
    });

    return {
      token: sessionRecord.token ?? sessionToken,
      sessionId: sessionRecord.id ?? sessionId,
      expiresAt: (sessionRecord.expiresAt ?? expiresAt).toISOString(),
      activeOrganizationId: sessionRecord.activeOrganizationId ?? activeOrganizationId,
      user: passkey.user,
      organizations: memberships.map((member) => ({
        memberId: member.id,
        role: member.role,
        ...member.organization,
      })),
    };
  }

  async listUserPasskeys(userId: string) {
    const passkeys = await this.prismaService.raw.passkey.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        credentialID: true,
        deviceType: true,
        backedUp: true,
        transports: true,
        aaguid: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return { passkeys };
  }

  async renamePasskey(userId: string, passkeyId: string, rawName: string) {
    const name = rawName.trim();
    if (!name || name.length > 120) {
      throw new BadRequestException("Passkey name must be between 1 and 120 characters.");
    }

    const existing = await this.prismaService.raw.passkey.findFirst({
      where: { id: passkeyId, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException("Passkey not found.");
    }

    const updated = await this.prismaService.raw.passkey.update({
      where: { id: existing.id },
      data: { name },
      select: {
        id: true,
        name: true,
        credentialID: true,
        deviceType: true,
        backedUp: true,
        transports: true,
        aaguid: true,
        createdAt: true,
      },
    });

    return { passkey: updated };
  }

  async deletePasskey(userId: string, passkeyId: string) {
    const existing = await this.prismaService.raw.passkey.findFirst({
      where: { id: passkeyId, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException("Passkey not found.");
    }

    await this.prismaService.raw.passkey.delete({
      where: { id: existing.id },
    });

    return { deleted: true, id: existing.id };
  }
}
