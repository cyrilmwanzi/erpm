import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { resetEnvCacheForTesting } from "../config/env.js";
import {
  EmailDeliveryError,
  EmailService,
  type ResendLikeClient,
} from "./email.service.js";

describe("EmailService & Production Resend Delivery", () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) {
        delete process.env[key];
      }
    }
    for (const [key, val] of Object.entries(savedEnv)) {
      process.env[key] = val;
    }
    resetEnvCacheForTesting();
  });

  it("uses console dev-fallback in development/test when RESEND_API_KEY is unset", async () => {
    process.env.NODE_ENV = "test";
    delete process.env.RESEND_API_KEY;
    resetEnvCacheForTesting();

    const service = new EmailService();
    const res = await service.deliverEmail({
      to: "dev-user@scace.example",
      subject: "Verify email",
      html: "<p>Hello</p>",
      text: "Hello",
      devPreviewUrl: "https://auth.scace.example/verify-email?token=abc",
    });

    assert.equal(res.deliveredVia, "dev-fallback");
    assert.equal(res.messageId, null);

    await service.sendEmailOtp({
      to: "dev-user@scace.example",
      otp: "123456",
      type: "email-verification",
    });
  });

  it("fails loudly in production when RESEND_API_KEY is missing instead of falling back silently", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.RESEND_API_KEY;
    resetEnvCacheForTesting();

    const service = new EmailService();

    await assert.rejects(
      () =>
        service.sendVerificationEmail({
          to: "user@scace.example",
          userName: "Maya",
          verificationUrl: "https://auth.scace.example/verify-email?token=tok",
        }),
      (err: unknown) =>
        err instanceof EmailDeliveryError &&
        err.code === "RESEND_NOT_CONFIGURED",
    );

    await assert.rejects(
      () =>
        service.sendEmailOtp({
          to: "user@scace.example",
          otp: "654321",
          type: "email-verification",
        }),
      (err: unknown) =>
        err instanceof EmailDeliveryError &&
        err.code === "RESEND_NOT_CONFIGURED",
    );

    await assert.rejects(
      () =>
        service.sendPasswordResetEmail({
          to: "user@scace.example",
          userName: "Maya",
          resetUrl: "https://auth.scace.example/reset-password?token=tok",
        }),
      (err: unknown) =>
        err instanceof EmailDeliveryError &&
        err.code === "RESEND_NOT_CONFIGURED",
    );
  });

  it("sends verification links, 6-digit OTPs, and reset links with dynamically resolved RESEND_FROM_EMAIL", async () => {
    process.env.NODE_ENV = "production";
    process.env.RESEND_API_KEY = "re_live_mock_key";
    process.env.RESEND_FROM_EMAIL = '"Scace Auth <no-reply@mail.scace.example>"';
    resetEnvCacheForTesting();

    const sentPayloads: Array<{
      from: string;
      to: string | string[];
      subject: string;
      html: string;
      text?: string;
    }> = [];

    const mockResend: ResendLikeClient = {
      emails: {
        async send(payload) {
          sentPayloads.push(payload);
          return { data: { id: `re_msg_${sentPayloads.length}` }, error: null };
        },
      },
    };

    const service = new EmailService(mockResend);

    await service.sendVerificationEmail({
      to: "alice@company.example",
      userName: "Alice <Admin>",
      verificationUrl:
        "https://auth.scace.example/verify-email?token=jwt_123&callbackURL=%2Fworkspaces",
    });

    await service.sendEmailOtp({
      to: "alice@company.example",
      otp: "482913",
      type: "email-verification",
      expiresInMinutes: 10,
    });

    await service.sendPasswordResetEmail({
      to: "alice@company.example",
      userName: "Alice",
      resetUrl: "https://auth.scace.example/reset-password?token=reset_999",
    });

    assert.equal(sentPayloads.length, 3);
    assert.equal(
      sentPayloads[0]?.from,
      "Scace Auth <no-reply@mail.scace.example>",
    );
    assert.equal(sentPayloads[0]?.to, "alice@company.example");
    assert.ok(sentPayloads[0]?.html.includes("Alice &lt;Admin&gt;"));
    assert.ok(
      sentPayloads[0]?.text?.includes(
        "https://auth.scace.example/verify-email?token=jwt_123",
      ),
    );

    assert.equal(
      sentPayloads[1]?.subject,
      "482913 — Verify your Scace email address",
    );
    assert.ok(sentPayloads[1]?.html.includes("482913"));
    assert.ok(sentPayloads[1]?.text?.includes("482913"));

    assert.equal(sentPayloads[2]?.subject, "Reset your Scace password");
    assert.ok(
      sentPayloads[2]?.html.includes(
        "https://auth.scace.example/reset-password?token=reset_999",
      ),
    );

    // Dynamic env change should immediately reflect in subsequent sends
    process.env.RESEND_FROM_EMAIL = "Scace Ops <auth@scace.example>";
    resetEnvCacheForTesting();

    const deliverRes = await service.deliverEmail({
      to: "bob@company.example",
      subject: "Dynamic From Check",
      html: "<p>Test</p>",
      text: "Test",
    });
    assert.equal(deliverRes.deliveredVia, "resend");
    assert.equal(deliverRes.messageId, "re_msg_4");
    assert.equal(sentPayloads[3]?.from, "Scace Ops <auth@scace.example>");

    // Combined verification email with both clickable link and 6-digit OTP
    await service.sendVerificationEmail({
      to: "carol@company.example",
      userName: "Carol",
      verificationUrl:
        "https://auth.scace.example/verify-email?token=jwt_carol&callbackURL=%2Fcallback",
      otp: "739204",
      otpExpiresInMinutes: 10,
    });
    assert.equal(sentPayloads.length, 5);
    assert.equal(
      sentPayloads[4]?.subject,
      "739204 — Verify your Scace email address",
    );
    assert.ok(sentPayloads[4]?.html.includes("739204"));
    assert.ok(sentPayloads[4]?.text?.includes("739204"));
    assert.ok(
      sentPayloads[4]?.text?.includes(
        "https://auth.scace.example/verify-email?token=jwt_carol",
      ),
    );
  });

  it("classifies Resend 401, 403, 429, and network transport failures cleanly", async () => {
    process.env.NODE_ENV = "production";
    process.env.RESEND_API_KEY = "re_bad_key";
    process.env.RESEND_FROM_EMAIL = "Scace <onboarding@resend.dev>";
    resetEnvCacheForTesting();

    const cases: Array<{
      name: string;
      statusCode: number;
      message: string;
      expectedCode: EmailDeliveryError["code"];
    }> = [
      {
        name: "invalid_api_key",
        statusCode: 401,
        message: "API key is invalid",
        expectedCode: "RESEND_AUTH_ERROR",
      },
      {
        name: "validation_error",
        statusCode: 403,
        message:
          "You can only send testing emails to your own email address (onboarding@resend.dev).",
        expectedCode: "RESEND_SENDER_UNVERIFIED",
      },
      {
        name: "rate_limit_exceeded",
        statusCode: 429,
        message: "Too many requests",
        expectedCode: "RESEND_RATE_LIMITED",
      },
    ];

    for (const c of cases) {
      const service = new EmailService({
        emails: {
          async send() {
            return {
              data: null,
              error: {
                name: c.name,
                statusCode: c.statusCode,
                message: c.message,
              },
            };
          },
        },
      });

      await assert.rejects(
        () =>
          service.sendEmail({
            to: "customer@example.com",
            subject: "Test",
            html: "<p>Hi</p>",
            text: "Hi",
          }),
        (err: unknown) =>
          err instanceof EmailDeliveryError && err.code === c.expectedCode,
      );
    }

    const throwingService = new EmailService({
      emails: {
        async send() {
          throw new Error("ECONNRESET");
        },
      },
    });
    await assert.rejects(
      () =>
        throwingService.sendEmail({
          to: "customer@example.com",
          subject: "Test",
          html: "<p>Hi</p>",
          text: "Hi",
        }),
      (err: unknown) =>
        err instanceof EmailDeliveryError &&
        err.code === "RESEND_DELIVERY_FAILED",
    );
  });

  it("trims recipient addresses and delivers organization invitation emails to the exact provided email", async () => {
    process.env.NODE_ENV = "production";
    process.env.RESEND_API_KEY = "re_live_mock_key";
    process.env.RESEND_FROM_EMAIL = "Scace Auth <no-reply@mail.scace.example>";
    resetEnvCacheForTesting();

    const sent: Array<{ to: string | string[]; subject: string; text?: string; html: string }> = [];
    const service = new EmailService({
      emails: {
        async send(payload) {
          sent.push(payload);
          return { data: { id: `msg_${sent.length}` }, error: null };
        },
      },
    });

    await service.sendVerificationEmail({
      to: "  verified.user@company.example  ",
      userName: "Verified User",
      verificationUrl: "https://auth.scace.example/verify-email?token=abc",
      otp: "112233",
      otpExpiresInMinutes: 10,
    });

    await service.sendEmailOtp({
      to: "  otp.user@company.example  ",
      otp: "445566",
      type: "sign-in",
      expiresInMinutes: 10,
    });

    await service.sendOrganizationInvitationEmail({
      to: "  invitee@company.example  ",
      organizationName: "Nairobi Roasters",
      inviterName: "Dana Reyes",
      inviterEmail: "dana@company.example",
      role: "admin",
      invitationId: "inv_123",
      acceptUrl: "https://auth.scace.example/accept-invite/inv_123",
      expiresAt: new Date("2026-12-31T00:00:00.000Z"),
    });

    assert.equal(sent.length, 3);
    assert.equal(sent[0]?.to, "verified.user@company.example");
    assert.ok(sent[0]?.text?.includes("112233"));
    assert.ok(sent[0]?.text?.includes("https://auth.scace.example/verify-email?token=abc"));
    assert.equal(sent[1]?.to, "otp.user@company.example");
    assert.ok(sent[1]?.html.includes("445566"));
    assert.equal(sent[2]?.to, "invitee@company.example");
    assert.ok(sent[2]?.text?.includes("https://auth.scace.example/accept-invite/inv_123"));
  });
});
