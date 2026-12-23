import { randomInt } from "node:crypto";
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { makeSignature, verifyPassword } from "better-auth/crypto";
import { PrismaService } from "../database/prisma.service.js";
import { emailDelivery, EmailDeliveryError } from "../email/email.service.js";
import { RedisService } from "../redis/redis.service.js";
import { auth } from "./auth.config.js";
import { generateRandomToken, safeEqualStrings, sha256Hex } from "./crypto.utils.js";

const CHALLENGE_TTL_SECONDS = 600;
const RESEND_COOLDOWN_MS = 30_000;
const MAX_OTP_ATTEMPTS = 5;

interface PasswordOtpChallengeRecord {
  challengeId: string;
  userId: string;
  email: string;
  rememberMe: boolean;
  otpHash: string;
  attempts: number;
  maxAttempts: number;
  lastSentAt: number;
  createdAt: number;
}

export interface PasswordOtpStartResult {
  challengeId: string;
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  rememberMe: boolean;
}

export interface PasswordOtpVerifyResult {
  token: string;
  expiresAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
  };
  activeOrganizationId: string | null;
  setCookieHeaders: string[];
}

function generateSixDigitOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function serializeCookieValue(params: {
  name: string;
  value: string;
  maxAge?: number;
  domain?: string;
  path?: string;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
}): string {
  let header = `${params.name}=${params.value}`;
  if (typeof params.maxAge === "number" && params.maxAge >= 0) {
    header += `; Max-Age=${Math.floor(params.maxAge)}`;
  }
  if (params.domain) {
    header += `; Domain=${params.domain}`;
  }
  header += `; Path=${params.path || "/"}`;
  if (params.httpOnly !== false) {
    header += "; HttpOnly";
  }
  if (params.secure || params.name.startsWith("__Secure-") || params.sameSite?.toLowerCase() === "none") {
    header += "; Secure";
  }
  if (params.sameSite) {
    const formatted =
      params.sameSite.charAt(0).toUpperCase() + params.sameSite.slice(1).toLowerCase();
    header += `; SameSite=${formatted}`;
  }
  return header;
}

@Injectable()
export class ErpAuthService {
  private readonly logger = new Logger(ErpAuthService.name);
  private readonly memoryChallenges = new Map<
    string,
    { record: PasswordOtpChallengeRecord; expiresAtMs: number }
  >();

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(RedisService) private readonly redisService: RedisService,
  ) {}

  private challengeKey(challengeId: string): string {
    return `erp:pwotp:${sha256Hex(challengeId)}`;
  }

  private shouldUseMemoryStore(): boolean {
    return this.redisService.isConfigured === false;
  }

  private async saveChallenge(
    record: PasswordOtpChallengeRecord,
    ttlSeconds = CHALLENGE_TTL_SECONDS,
  ): Promise<void> {
    const key = this.challengeKey(record.challengeId);
    if (this.shouldUseMemoryStore()) {
      const expiresAtMs = Date.now() + ttlSeconds * 1000;
      this.memoryChallenges.set(key, { record, expiresAtMs });
      return;
    }
    await this.redisService.setJson(key, record, ttlSeconds);
  }

  private async loadChallenge(challengeId: string): Promise<PasswordOtpChallengeRecord | null> {
    const key = this.challengeKey(challengeId);
    if (this.shouldUseMemoryStore()) {
      const local = this.memoryChallenges.get(key);
      if (!local) {
        return null;
      }
      if (local.expiresAtMs <= Date.now()) {
        this.memoryChallenges.delete(key);
        return null;
      }
      return local.record;
    }
    return this.redisService.getJson<PasswordOtpChallengeRecord>(key);
  }

  private async deleteChallenge(challengeId: string): Promise<void> {
    const key = this.challengeKey(challengeId);
    this.memoryChallenges.delete(key);
    if (this.shouldUseMemoryStore()) {
      return;
    }
    try {
      await this.redisService.del(key);
    } catch (err) {
      this.logger.warn(
        `Could not delete OTP challenge key from Redis: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private async deliverOtpOrThrow(email: string, otp: string): Promise<void> {
    try {
      await emailDelivery.sendEmailOtp({
        to: email,
        otp,
        type: "sign-in",
        expiresInMinutes: Math.floor(CHALLENGE_TTL_SECONDS / 60),
      });
    } catch (err) {
      if (err instanceof EmailDeliveryError) {
        const status =
          err.code === "RESEND_NOT_CONFIGURED"
            ? HttpStatus.SERVICE_UNAVAILABLE
            : HttpStatus.BAD_GATEWAY;
        throw new HttpException(
          {
            code: err.code,
            message: err.message,
          },
          status,
        );
      }
      throw err;
    }
  }

  async startPasswordOtpSignIn(input: {
    email: string;
    password: string;
    rememberMe?: boolean;
  }): Promise<PasswordOtpStartResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const userRepo = this.prismaService.raw.user;
    const user =
      typeof userRepo.findFirst === "function"
        ? await userRepo.findFirst({
            where: { email: { equals: normalizedEmail, mode: "insensitive" } },
            select: {
              id: true,
              email: true,
              name: true,
              emailVerified: true,
            },
          })
        : await userRepo.findUnique({
            where: { email: normalizedEmail },
            select: {
              id: true,
              email: true,
              name: true,
              emailVerified: true,
            },
          });

    if (!user) {
      throw new UnauthorizedException({
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: "Invalid email or password.",
      });
    }

    const credentialAccount = await this.prismaService.raw.account.findFirst({
      where: {
        userId: user.id,
        providerId: "credential",
      },
      select: {
        id: true,
        password: true,
      },
    });

    if (!credentialAccount?.password) {
      this.logger.warn(
        `ERP password sign-in rejected for userId=${user.id}: no credential account password configured`,
      );
      throw new UnauthorizedException({
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: "Invalid email or password.",
      });
    }

    let passwordMatches = false;
    try {
      passwordMatches = await verifyPassword({
        hash: credentialAccount.password,
        password: input.password,
      });
    } catch (err) {
      this.logger.warn(
        `ERP password verification threw for userId=${user.id}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      passwordMatches = false;
    }

    if (!passwordMatches) {
      throw new UnauthorizedException({
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: "Invalid email or password.",
      });
    }

    const challengeId = `erp_otp_${generateRandomToken(24)}`;
    const otp = generateSixDigitOtp();
    const now = Date.now();
    const rememberMe = input.rememberMe !== false;

    const record: PasswordOtpChallengeRecord = {
      challengeId,
      userId: user.id,
      email: normalizedEmail,
      rememberMe,
      otpHash: sha256Hex(`${challengeId}:${otp}`),
      attempts: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      lastSentAt: now,
      createdAt: now,
    };

    await this.saveChallenge(record, CHALLENGE_TTL_SECONDS);

    try {
      await this.deliverOtpOrThrow(user.email, otp);
    } catch (err) {
      await this.deleteChallenge(challengeId);
      throw err;
    }

    return {
      challengeId,
      email: user.email,
      expiresInSeconds: CHALLENGE_TTL_SECONDS,
      resendCooldownSeconds: Math.ceil(RESEND_COOLDOWN_MS / 1000),
      rememberMe,
    };
  }

  async resendPasswordOtp(input: {
    challengeId: string;
    email: string;
  }): Promise<PasswordOtpStartResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.loadChallenge(input.challengeId.trim());
    if (!existing || existing.email !== normalizedEmail) {
      throw new UnauthorizedException({
        code: "CHALLENGE_EXPIRED",
        message: "Verification session expired. Please sign in with your password again.",
      });
    }

    const elapsedMs = Date.now() - existing.lastSentAt;
    if (elapsedMs < RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      throw new BadRequestException({
        code: "OTP_RESEND_COOLDOWN",
        message: `Please wait ${waitSeconds}s before requesting a new verification code.`,
        retryAfterSeconds: waitSeconds,
      });
    }

    const otp = generateSixDigitOtp();
    const updated: PasswordOtpChallengeRecord = {
      ...existing,
      otpHash: sha256Hex(`${existing.challengeId}:${otp}`),
      attempts: 0,
      lastSentAt: Date.now(),
    };

    const previousRemainingTtl = Math.max(
      30,
      Math.ceil((existing.createdAt + CHALLENGE_TTL_SECONDS * 1000 - Date.now()) / 1000),
    );
    await this.saveChallenge(updated, CHALLENGE_TTL_SECONDS);
    try {
      await this.deliverOtpOrThrow(existing.email, otp);
    } catch (err) {
      await this.saveChallenge(existing, previousRemainingTtl).catch(() => undefined);
      throw err;
    }

    return {
      challengeId: existing.challengeId,
      email: existing.email,
      expiresInSeconds: CHALLENGE_TTL_SECONDS,
      resendCooldownSeconds: Math.ceil(RESEND_COOLDOWN_MS / 1000),
      rememberMe: existing.rememberMe,
    };
  }

  async verifyPasswordOtpAndCreateSession(input: {
    challengeId: string;
    email: string;
    otp: string;
    rememberMe?: boolean;
    requestedOrganizationSlug?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<PasswordOtpVerifyResult> {
    const challengeId = input.challengeId.trim();
    const normalizedEmail = input.email.trim().toLowerCase();
    const cleanOtp = input.otp.replace(/\D/g, "");

    if (cleanOtp.length !== 6) {
      throw new BadRequestException({
        code: "INVALID_OTP",
        message: "Enter all 6 digits of your verification code.",
      });
    }

    const existing = await this.loadChallenge(challengeId);
    if (!existing || existing.email !== normalizedEmail) {
      throw new UnauthorizedException({
        code: "CHALLENGE_EXPIRED",
        message: "Verification session expired. Please sign in with your password again.",
      });
    }

    if (existing.attempts >= existing.maxAttempts) {
      await this.deleteChallenge(challengeId);
      throw new UnauthorizedException({
        code: "TOO_MANY_ATTEMPTS",
        message: "Too many incorrect verification attempts. Please sign in again.",
      });
    }

    const candidateHash = sha256Hex(`${challengeId}:${cleanOtp}`);
    if (!safeEqualStrings(candidateHash, existing.otpHash)) {
      const nextAttempts = existing.attempts + 1;
      const remainingAttempts = Math.max(0, existing.maxAttempts - nextAttempts);
      if (nextAttempts >= existing.maxAttempts) {
        await this.deleteChallenge(challengeId);
        throw new UnauthorizedException({
          code: "TOO_MANY_ATTEMPTS",
          message: "Too many incorrect verification attempts. Please sign in again.",
        });
      }
      const remainingTtl = Math.max(
        30,
        Math.ceil((existing.createdAt + CHALLENGE_TTL_SECONDS * 1000 - Date.now()) / 1000),
      );
      await this.saveChallenge({ ...existing, attempts: nextAttempts }, remainingTtl);
      throw new BadRequestException({
        code: "INVALID_OTP",
        message: `Invalid verification code. ${remainingAttempts} attempt${remainingAttempts === 1 ? "" : "s"} remaining.`,
        remainingAttempts,
      });
    }

    await this.deleteChallenge(challengeId);

    let user = await this.prismaService.raw.user.findUnique({
      where: { id: existing.userId },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        image: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: "USER_NOT_FOUND",
        message: "User account no longer exists.",
      });
    }

    if (!user.emailVerified) {
      user = await this.prismaService.raw.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          image: true,
        },
      });
    }

    const rememberMe = input.rememberMe ?? existing.rememberMe;
    const requestedSlug = input.requestedOrganizationSlug?.trim().toLowerCase() || null;
    let activeOrganizationId: string | null = null;

    if (requestedSlug) {
      const orgBySlug = await this.prismaService.raw.organization.findUnique({
        where: { slug: requestedSlug },
        select: { id: true },
      });
      if (orgBySlug?.id) {
        const member = await this.prismaService.raw.member.findUnique({
          where: {
            organizationId_userId: {
              organizationId: orgBySlug.id,
              userId: user.id,
            },
          },
          select: { organizationId: true },
        });
        if (member?.organizationId) {
          activeOrganizationId = member.organizationId;
        }
      }
    }

    if (!activeOrganizationId) {
      const firstMembership = await this.prismaService.raw.member.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: "asc" },
        select: { organizationId: true },
      });
      activeOrganizationId = firstMembership?.organizationId ?? null;
    }

    const authContext = await auth.$context;
    const createdSession = await authContext.internalAdapter.createSession(
      user.id,
      !rememberMe,
      {
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        activeOrganizationId,
      },
      false,
    );

    const effectiveActiveOrgId =
      (createdSession as { activeOrganizationId?: string | null }).activeOrganizationId ??
      activeOrganizationId;

    if (effectiveActiveOrgId !== activeOrganizationId && activeOrganizationId) {
      try {
        if (typeof authContext.internalAdapter.updateSession === "function") {
          await authContext.internalAdapter.updateSession(createdSession.token, {
            activeOrganizationId,
          });
        } else {
          await this.prismaService.raw.session.update({
            where: { id: createdSession.id },
            data: { activeOrganizationId },
          });
        }
      } catch (err) {
        this.logger.warn(
          `Could not update activeOrganizationId via internalAdapter for session ${createdSession.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        try {
          await this.prismaService.raw.session.update({
            where: { id: createdSession.id },
            data: { activeOrganizationId },
          });
        } catch (dbErr) {
          this.logger.warn(
            `Could not update activeOrganizationId on session ${createdSession.id}: ${
              dbErr instanceof Error ? dbErr.message : String(dbErr)
            }`,
          );
        }
      }
    }

    const setCookieHeaders: string[] = [];
    const sessionTokenCookie = authContext.authCookies.sessionToken;
    const signature = await makeSignature(createdSession.token, authContext.secret);
    const signedCookieValue = encodeURIComponent(`${createdSession.token}.${signature}`);
    setCookieHeaders.push(
      serializeCookieValue({
        name: sessionTokenCookie.name,
        value: signedCookieValue,
        maxAge: rememberMe
          ? (sessionTokenCookie.attributes.maxAge ?? 60 * 60 * 24 * 7)
          : undefined,
        domain: sessionTokenCookie.attributes.domain,
        path: sessionTokenCookie.attributes.path ?? "/",
        httpOnly: sessionTokenCookie.attributes.httpOnly ?? true,
        secure: Boolean(sessionTokenCookie.attributes.secure),
        sameSite: sessionTokenCookie.attributes.sameSite,
      }),
    );

    if (!rememberMe && authContext.authCookies.dontRememberToken) {
      const dontRememberCookie = authContext.authCookies.dontRememberToken;
      const dontRememberSig = await makeSignature("true", authContext.secret);
      setCookieHeaders.push(
        serializeCookieValue({
          name: dontRememberCookie.name,
          value: encodeURIComponent(`true.${dontRememberSig}`),
          domain: dontRememberCookie.attributes.domain,
          path: dontRememberCookie.attributes.path ?? "/",
          httpOnly: dontRememberCookie.attributes.httpOnly ?? true,
          secure: Boolean(dontRememberCookie.attributes.secure),
          sameSite: dontRememberCookie.attributes.sameSite,
        }),
      );
    }

    return {
      token: createdSession.token,
      expiresAt:
        createdSession.expiresAt instanceof Date
          ? createdSession.expiresAt.toISOString()
          : new Date(createdSession.expiresAt).toISOString(),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: Boolean(user.emailVerified),
        image: user.image ?? null,
      },
      activeOrganizationId: activeOrganizationId ?? effectiveActiveOrgId ?? null,
      setCookieHeaders,
    };
  }
}
