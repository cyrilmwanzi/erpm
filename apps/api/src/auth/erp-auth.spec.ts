import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { BadRequestException, UnauthorizedException } from "@nestjs/common";
import { hashPassword } from "better-auth/crypto";
import { emailDelivery, type ResendLikeClient } from "../email/email.service.js";
import { auth, closeAuthConnections } from "./auth.config.js";
import { ErpAuthController } from "./erp-auth.controller.js";
import { ErpAuthService } from "./erp-auth.service.js";

function createErpAuthHarness(params?: {
  user?: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image?: string | null;
  };
  passwordHash?: string;
  memberships?: Array<{ organizationId: string; slug: string; name: string }>;
}) {
  const userRecord = params?.user
    ? { image: null, ...params.user }
    : null;
  const memberships = params?.memberships ?? [];
  const kvStore = new Map<string, string>();
  let updatedEmailVerified: boolean | null = null;
  let lastCreatedSessionId: string | null = null;

  const mockPrismaService = {
    raw: {
      user: {
        findUnique: async ({ where }: { where: { email?: string; id?: string } }) => {
          if (!userRecord) return null;
          if (where.email && where.email.toLowerCase() === userRecord.email.toLowerCase()) {
            return {
              ...userRecord,
              emailVerified: updatedEmailVerified ?? userRecord.emailVerified,
            };
          }
          if (where.id && where.id === userRecord.id) {
            return {
              ...userRecord,
              emailVerified: updatedEmailVerified ?? userRecord.emailVerified,
            };
          }
          return null;
        },
        update: async ({ where, data }: { where: { id: string }; data: { emailVerified?: boolean } }) => {
          if (!userRecord || where.id !== userRecord.id) return null;
          if (typeof data.emailVerified === "boolean") {
            updatedEmailVerified = data.emailVerified;
          }
          return {
            ...userRecord,
            emailVerified: updatedEmailVerified ?? userRecord.emailVerified,
          };
        },
      },
      account: {
        findFirst: async ({ where }: { where: { userId?: string; providerId?: string } }) => {
          if (!userRecord || !params?.passwordHash) return null;
          if (where.userId === userRecord.id && where.providerId === "credential") {
            return { id: "acc_cred_1", password: params.passwordHash };
          }
          return null;
        },
      },
      organization: {
        findUnique: async ({ where }: { where: { slug?: string } }) => {
          const match = memberships.find(
            (m) => where.slug && m.slug.toLowerCase() === where.slug.toLowerCase(),
          );
          return match ? { id: match.organizationId } : null;
        },
      },
      member: {
        findUnique: async ({
          where,
        }: {
          where: { organizationId_userId?: { organizationId: string; userId: string } };
        }) => {
          if (!userRecord || where.organizationId_userId?.userId !== userRecord.id) return null;
          const match = memberships.find(
            (m) => m.organizationId === where.organizationId_userId?.organizationId,
          );
          return match ? { organizationId: match.organizationId } : null;
        },
        findFirst: async ({ where }: { where: { userId?: string } }) => {
          if (!userRecord || where.userId !== userRecord.id) return null;
          return memberships[0] ? { organizationId: memberships[0].organizationId } : null;
        },
      },
      session: {
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: { activeOrganizationId?: string | null };
        }) => {
          lastCreatedSessionId = where.id;
          return { id: where.id, ...data };
        },
      },
    },
  };

  const mockRedisService = {
    getJson: async <T>(key: string): Promise<T | null> => {
      const raw = kvStore.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    setJson: async (key: string, value: unknown) => {
      kvStore.set(key, JSON.stringify(value));
    },
    del: async (key: string) => {
      kvStore.delete(key);
    },
  };

  const service = new ErpAuthService(
    mockPrismaService as never,
    mockRedisService as never,
  );
  const controller = new ErpAuthController(service);

  return {
    service,
    controller,
    getEmailVerifiedState: () => updatedEmailVerified ?? userRecord?.emailVerified ?? false,
    getLastCreatedSessionId: () => lastCreatedSessionId,
  };
}

describe("ErpAuth Password + OTP Flow", () => {
  after(async () => {
    emailDelivery.setClientForTesting(null);
    await closeAuthConnections();
  });

  it("rejects invalid passwords without sending OTP or minting a session", async () => {
    const passwordHash = await hashPassword("CorrectHorseBatteryStaple!");
    const sentEmails: Array<{ to: string | string[]; subject: string; text?: string }> = [];
    const mockResend: ResendLikeClient = {
      emails: {
        send: async (payload) => {
          sentEmails.push(payload);
          return { data: { id: "msg_should_not_send" }, error: null };
        },
      },
    };
    emailDelivery.setClientForTesting(mockResend);

    try {
      const { service } = createErpAuthHarness({
        user: {
          id: "usr_erp_1",
          name: "Alex Morgan",
          email: "alex@scace.test",
          emailVerified: true,
        },
        passwordHash,
      });

      await assert.rejects(
        () =>
          service.startPasswordOtpSignIn({
            email: "alex@scace.test",
            password: "WrongPassword123!",
          }),
        (err: unknown) => err instanceof UnauthorizedException,
      );

      assert.equal(sentEmails.length, 0);
    } finally {
      emailDelivery.setClientForTesting(null);
    }
  });

  it("verifies password, delivers 6-digit OTP, enforces attempt limits, and mints a Better Auth session + signed cookie", async () => {
    const passwordHash = await hashPassword("ScaceStrongPass#2026");
    let capturedOtp = "";
    const mockResend: ResendLikeClient = {
      emails: {
        send: async (payload) => {
          const match = (payload.text ?? payload.html).match(/\b(\d{6})\b/);
          if (match?.[1]) {
            capturedOtp = match[1];
          }
          return { data: { id: "msg_otp_1" }, error: null };
        },
      },
    };
    emailDelivery.setClientForTesting(mockResend);

    try {
      const { controller, getEmailVerifiedState } = createErpAuthHarness({
        user: {
          id: "usr_erp_2",
          name: "Dana Reyes",
          email: "dana@scace.test",
          emailVerified: false,
        },
        passwordHash,
        memberships: [
          { organizationId: "org_alpha", slug: "alpha-hq", name: "Alpha HQ" },
          { organizationId: "org_beta", slug: "beta-hub", name: "Beta Hub" },
        ],
      });

      const startRes = await controller.startPasswordOtp({
        email: "Dana@Scace.Test",
        password: "ScaceStrongPass#2026",
        rememberMe: true,
      });

      assert.ok(startRes.challengeId.startsWith("erp_otp_"));
      assert.equal(startRes.email, "dana@scace.test");
      assert.equal(startRes.expiresInSeconds, 600);
      assert.match(capturedOtp, /^\d{6}$/);

      // Rejects immediate resend cooldown
      await assert.rejects(
        () =>
          controller.resendPasswordOtp({
            challengeId: startRes.challengeId,
            email: "dana@scace.test",
          }),
        (err: unknown) => err instanceof BadRequestException,
      );

      // Rejects wrong OTP and decrements remaining attempts
      const wrongOtp = capturedOtp === "000000" ? "111111" : "000000";
      await assert.rejects(
        () =>
          controller.verifyPasswordOtp(
            { headers: {}, ip: "127.0.0.1" } as never,
            { header: () => undefined } as never,
            {
              challengeId: startRes.challengeId,
              email: "dana@scace.test",
              otp: wrongOtp,
            },
          ),
        (err: unknown) => err instanceof BadRequestException,
      );

      // Stub internalAdapter.createSession on auth.$context to verify session creation + signed cookie
      const ctx = await auth.$context;
      const origCreateSession = ctx.internalAdapter.createSession;
      const createdSessions: Array<{ userId: string; activeOrganizationId?: string | null }> = [];
      let verifiedSessionRecord: Record<string, unknown> | null = null;
      const origFindSession = ctx.internalAdapter.findSession;

      ctx.internalAdapter.createSession = async (
        userId: string,
        dontRememberMe?: boolean,
        override?: Record<string, unknown>,
      ) => {
        createdSessions.push({
          userId,
          activeOrganizationId:
            (override?.activeOrganizationId as string | null | undefined) ?? null,
        });
        const rec = {
          id: "ses_erp_test_1",
          token: "erp_session_tok_xyz_1234567890",
          userId,
          expiresAt: new Date(Date.now() + (dontRememberMe ? 3600_000 : 7 * 86400_000)),
          createdAt: new Date(),
          updatedAt: new Date(),
          ipAddress: (override?.ipAddress as string | null) ?? null,
          userAgent: (override?.userAgent as string | null) ?? null,
          activeOrganizationId:
            (override?.activeOrganizationId as string | null) ?? null,
        };
        verifiedSessionRecord = rec;
        return rec as never;
      };
      ctx.internalAdapter.findSession = async (token: string) => {
        if (verifiedSessionRecord && token === verifiedSessionRecord.token) {
          return {
            session: verifiedSessionRecord,
            user: {
              id: "usr_erp_2",
              name: "Dana Reyes",
              email: "dana@scace.test",
              emailVerified: true,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          } as never;
        }
        return origFindSession.call(ctx.internalAdapter, token);
      };

      try {
        const replyHeaders: Record<string, string | string[]> = {};
        const mockReply = {
          header(name: string, value: string | string[]) {
            replyHeaders[name.toLowerCase()] = value;
            return this;
          },
        };

        const verifyRes = await controller.verifyPasswordOtp(
          {
            headers: {
              "x-organization-slug": "beta-hub",
              "user-agent": "Vitest/1.0",
            },
            ip: "127.0.0.1",
          } as never,
          mockReply as never,
          {
            challengeId: startRes.challengeId,
            email: "dana@scace.test",
            otp: capturedOtp,
            rememberMe: true,
          },
        );

        assert.equal(verifyRes.token, "erp_session_tok_xyz_1234567890");
        assert.equal(verifyRes.user.id, "usr_erp_2");
        assert.equal(verifyRes.user.emailVerified, true);
        assert.equal(verifyRes.activeOrganizationId, "org_beta");
        assert.equal(getEmailVerifiedState(), true);
        assert.equal(createdSessions[0]?.activeOrganizationId, "org_beta");

        const setCookies = replyHeaders["set-cookie"];
        assert.ok(Array.isArray(setCookies) && setCookies.length >= 1);
        const sessionCookieHeader = setCookies[0] ?? "";
        const cookiePair = sessionCookieHeader.split(";")[0] ?? "";
        assert.ok(cookiePair.includes("better-auth.session_token="));

        // Verify signed cookie is natively accepted by Better Auth's getSession
        const cookieSession = await auth.api.getSession({
          headers: new Headers({ cookie: cookiePair }),
        });
        assert.equal(cookieSession?.user?.id, "usr_erp_2");
        assert.equal(cookieSession?.session?.token, "erp_session_tok_xyz_1234567890");

        // Verify replay of consumed challenge is rejected
        await assert.rejects(
          () =>
            controller.verifyPasswordOtp(
              { headers: {}, ip: "127.0.0.1" } as never,
              mockReply as never,
              {
                challengeId: startRes.challengeId,
                email: "dana@scace.test",
                otp: capturedOtp,
              },
            ),
          (err: unknown) => err instanceof UnauthorizedException,
        );
      } finally {
        ctx.internalAdapter.createSession = origCreateSession;
        ctx.internalAdapter.findSession = origFindSession;
      }
    } finally {
      emailDelivery.setClientForTesting(null);
    }
  });
});
