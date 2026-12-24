import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { BadRequestException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { hashPassword } from "better-auth/crypto";
import { emailDelivery, type ResendLikeClient } from "../email/email.service.js";
import { OrganizationGuard } from "../organizations/organization.guard.js";
import {
  auth,
  closeAuthConnections,
  createVerificationSafeSecondaryStorage,
  resolveSessionActiveOrganizationId,
  wrapAuthWithEmailDeliveryErrors,
} from "./auth.config.js";
import { ErpAuthController } from "./erp-auth.controller.js";
import { ErpAuthService } from "./erp-auth.service.js";
import { MeController } from "./me.controller.js";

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
        findFirst: async ({
          where,
        }: {
          where: { email?: string | { equals: string; mode?: string }; id?: string };
        }) => {
          if (!userRecord) return null;
          const emailTarget =
            typeof where.email === "string" ? where.email : where.email?.equals;
          if (emailTarget && emailTarget.toLowerCase() === userRecord.email.toLowerCase()) {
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
    kvStore,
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

  it("matches mixed-case stored emails and preserves previous valid OTP when resend delivery fails", async () => {
    const passwordHash = await hashPassword("MixedCasePass#2026");
    let sendCount = 0;
    let firstOtp = "";
    const mockResend: ResendLikeClient = {
      emails: {
        send: async (payload) => {
          sendCount += 1;
          if (sendCount === 1) {
            const match = (payload.text ?? payload.html).match(/\b(\d{6})\b/);
            firstOtp = match?.[1] ?? "";
            return { data: { id: "msg_first" }, error: null };
          }
          return { data: null, error: { name: "ResendError", message: "SMTP down" } };
        },
      },
    };
    emailDelivery.setClientForTesting(mockResend);

    try {
      const { service, kvStore } = createErpAuthHarness({
        user: {
          id: "usr_mixed_1",
          name: "Mixed Case",
          email: "Mixed.User@Scace.Test",
          emailVerified: true,
        },
        passwordHash,
        memberships: [{ organizationId: "org_m1", slug: "mixed-org", name: "Mixed Org" }],
      });

      const started = await service.startPasswordOtpSignIn({
        email: "mixed.user@scace.test",
        password: "MixedCasePass#2026",
      });
      assert.match(firstOtp, /^\d{6}$/);

      // Backdate lastSentAt in Redis store so cooldown has elapsed
      for (const [k, raw] of kvStore.entries()) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        parsed.lastSentAt = Date.now() - 60_000;
        kvStore.set(k, JSON.stringify(parsed));
      }

      // Resend fails during email delivery
      await assert.rejects(() =>
        service.resendPasswordOtp({
          challengeId: started.challengeId,
          email: "mixed.user@scace.test",
        }),
      );

      // Stub internalAdapter.createSession and confirm first OTP is still valid after rollback
      const ctx = await auth.$context;
      const origCreateSession = ctx.internalAdapter.createSession;
      const origUpdateSession = ctx.internalAdapter.updateSession;
      let updateSessionCalledWith: { token: string; orgId?: string | null } | null = null;

      ctx.internalAdapter.createSession = async (userId: string) =>
        ({
          id: "ses_rollback_1",
          token: "tok_rollback_1",
          userId,
          expiresAt: new Date(Date.now() + 86_400_000),
          createdAt: new Date(),
          updatedAt: new Date(),
          activeOrganizationId: null,
        }) as never;
      ctx.internalAdapter.updateSession = async (
        token: string,
        data: Record<string, unknown>,
      ) => {
        updateSessionCalledWith = {
          token,
          orgId: (data.activeOrganizationId as string | null | undefined) ?? null,
        };
        return { id: "ses_rollback_1", token, ...data } as never;
      };

      try {
        const verified = await service.verifyPasswordOtpAndCreateSession({
          challengeId: started.challengeId,
          email: "mixed.user@scace.test",
          otp: firstOtp,
        });
        assert.equal(verified.token, "tok_rollback_1");
        assert.equal(verified.activeOrganizationId, "org_m1");
        assert.deepEqual(updateSessionCalledWith, {
          token: "tok_rollback_1",
          orgId: "org_m1",
        });
      } finally {
        ctx.internalAdapter.createSession = origCreateSession;
        ctx.internalAdapter.updateSession = origUpdateSession;
      }
    } finally {
      emailDelivery.setClientForTesting(null);
    }
  });

  it("evicts expired ISO expiresAt verification entries from Redis secondaryStorage wrapper", async () => {
    const store = new Map<string, string>();
    const deletedKeys: string[] = [];
    const wrapped = createVerificationSafeSecondaryStorage({
      get: async (key: string) => store.get(key) ?? null,
      delete: async (key: string) => {
        deletedKeys.push(key);
        store.delete(key);
      },
    });

    store.set(
      "verification:sign-in-otp-expired@scace.test",
      JSON.stringify({ value: "123456:0", expiresAt: new Date(Date.now() - 5000).toISOString() }),
    );
    store.set(
      "verification:sign-in-otp-fresh@scace.test",
      JSON.stringify({ value: "654321:0", expiresAt: new Date(Date.now() + 60_000).toISOString() }),
    );

    assert.equal(await wrapped.get("verification:sign-in-otp-expired@scace.test"), null);
    assert.deepEqual(deletedKeys, ["verification:sign-in-otp-expired@scace.test"]);
    assert.ok(await wrapped.get("verification:sign-in-otp-fresh@scace.test"));
  });

  it("preserves explicit valid activeOrganizationId in session.create.before and falls back otherwise", async () => {
    const memberRepo = {
      findFirst: async ({
        where,
      }: {
        where: { userId?: string; organizationId?: string };
      }) => {
        if (where.userId !== "usr_org_check") return null;
        if (where.organizationId === "org_second") {
          return { organizationId: "org_second" };
        }
        if (where.organizationId === "org_unauthorized") {
          return null;
        }
        return { organizationId: "org_first" };
      },
    };

    assert.equal(
      await resolveSessionActiveOrganizationId(
        { userId: "usr_org_check", activeOrganizationId: "org_second" },
        memberRepo as never,
      ),
      "org_second",
    );
    assert.equal(
      await resolveSessionActiveOrganizationId(
        { userId: "usr_org_check", activeOrganizationId: "org_unauthorized" },
        memberRepo as never,
      ),
      "org_first",
    );
    assert.equal(
      await resolveSessionActiveOrganizationId(
        { userId: "usr_org_check", activeOrganizationId: null },
        memberRepo as never,
      ),
      "org_first",
    );
  });

  it("recovers active organization and permissions in MeController when session activeOrganizationId is missing or stale and matches slug case-insensitively", async () => {
    const memberships = [
      {
        id: "mem_1",
        role: "owner",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        organization: {
          id: "org_primary",
          name: "Primary Roasters",
          slug: "Primary-Roasters",
          logo: null,
        },
      },
    ];
    const meController = new MeController({
      raw: {
        user: {
          findUnique: async () => ({
            platformRole: "USER",
            email: "owner@scace.test",
            emailVerified: true,
          }),
        },
        member: {
          findMany: async () => memberships,
        },
      },
    } as never);

    const missingOrgProfile = await meController.getProfile({
      session: {
        user: {
          id: "usr_1",
          email: "owner@scace.test",
          name: "Owner",
          emailVerified: true,
        },
        session: { id: "ses_1", activeOrganizationId: null },
      },
      authContext: {
        authMethod: "COOKIE_SESSION",
        organizationId: null,
        isServicePrincipal: false,
      },
    } as never);
    assert.equal(missingOrgProfile.activeOrganizationId, "org_primary");
    assert.ok(missingOrgProfile.activePermissions);

    const staleOrgProfile = await meController.getProfile({
      session: {
        user: {
          id: "usr_1",
          email: "owner@scace.test",
          name: "Owner",
          emailVerified: true,
        },
        session: { id: "ses_1", activeOrganizationId: "org_removed" },
      },
      authContext: {
        authMethod: "COOKIE_SESSION",
        organizationId: "org_removed",
        isServicePrincipal: false,
      },
    } as never);
    assert.equal(staleOrgProfile.activeOrganizationId, "org_primary");
    assert.ok(staleOrgProfile.activePermissions);

    const slugProfile = await meController.getProfile({
      session: {
        user: {
          id: "usr_1",
          email: "owner@scace.test",
          name: "Owner",
          emailVerified: true,
        },
        session: { id: "ses_1", activeOrganizationId: null },
      },
      authContext: {
        authMethod: "COOKIE_SESSION",
        organizationId: "org_primary",
        requestedOrganizationSlug: "primary-roasters",
        slugResolutionStatus: "resolved",
        isServicePrincipal: false,
      },
    } as never);
    assert.equal(slugProfile.requestedOrganization?.status, "authorized");
    assert.equal(slugProfile.activeOrganizationId, "org_primary");
  });

  it("falls back to the user's earliest membership in OrganizationGuard when activeOrganizationId is missing and still rejects users with no memberships", async () => {
    const reqWithMembership = {
      headers: {},
      session: {
        user: {
          id: "usr_has_org",
          email: "member@scace.test",
          name: "Member",
          emailVerified: true,
        },
        session: { id: "ses_1", activeOrganizationId: null },
      },
      authContext: {
        authMethod: "COOKIE_SESSION",
        organizationId: null,
        isServicePrincipal: false,
      },
    } as Record<string, unknown>;

    const guard = new OrganizationGuard(
      new Reflector(),
      {
        raw: {
          member: {
            findFirst: async ({ where }: { where: { userId: string } }) =>
              where.userId === "usr_has_org"
                ? { id: "mem_fallback", role: "owner", organizationId: "org_fallback" }
                : null,
            findUnique: async () => null,
          },
        },
      } as never,
      { getJson: async () => null, setJson: async () => undefined } as never,
    );

    const ctx = {
      getHandler: () => () => undefined,
      getClass: () => class Dummy {},
      switchToHttp: () => ({
        getRequest: () => reqWithMembership,
        getResponse: () => ({ header: () => undefined }),
      }),
    };

    assert.equal(await guard.canActivate(ctx as never), true);
    assert.equal(
      (reqWithMembership.organization as { organizationId: string }).organizationId,
      "org_fallback",
    );

    const reqWithoutOrg = {
      headers: {},
      session: {
        user: {
          id: "usr_no_org",
          email: "new@scace.test",
          name: "New User",
          emailVerified: true,
        },
        session: { id: "ses_2", activeOrganizationId: null },
      },
      authContext: {
        authMethod: "COOKIE_SESSION",
        organizationId: null,
        isServicePrincipal: false,
      },
    };
    const noOrgCtx = {
      getHandler: () => () => undefined,
      getClass: () => class Dummy {},
      switchToHttp: () => ({
        getRequest: () => reqWithoutOrg,
        getResponse: () => ({ header: () => undefined }),
      }),
    };
    await assert.rejects(
      () => guard.canActivate(noOrgCtx as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it("surfaces Resend delivery failures on /api/auth/organization/invite-member", async () => {
    const wrapped = wrapAuthWithEmailDeliveryErrors({
      async handler(_req: Request) {
        const prevEnv = process.env.NODE_ENV;
        const prevKey = process.env.RESEND_API_KEY;
        process.env.NODE_ENV = "production";
        delete process.env.RESEND_API_KEY;
        const { resetEnvCacheForTesting } = await import("../config/env.js");
        resetEnvCacheForTesting();
        try {
          await emailDelivery
            .sendOrganizationInvitationEmail({
              to: "invitee@scace.test",
              organizationName: "Scace Test",
              inviterName: "Admin",
              inviterEmail: "admin@scace.test",
              role: "member",
              invitationId: "inv_fail_1",
              acceptUrl: "https://auth.scace.io/accept-invite/inv_fail_1",
              expiresAt: new Date(Date.now() + 3600_000),
            })
            .catch(() => undefined);
        } finally {
          if (prevEnv === undefined) delete process.env.NODE_ENV;
          else process.env.NODE_ENV = prevEnv;
          if (prevKey === undefined) delete process.env.RESEND_API_KEY;
          else process.env.RESEND_API_KEY = prevKey;
          resetEnvCacheForTesting();
        }
        return new Response(JSON.stringify({ id: "inv_fail_1" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });

    const res = await wrapped.handler(
      new Request("https://api.scace.io/api/auth/organization/invite-member", {
        method: "POST",
      }),
    );
    assert.equal(res.status, 503);
    const body = (await res.json()) as { code?: string };
    assert.equal(body.code, "RESEND_NOT_CONFIGURED");
  });
});
