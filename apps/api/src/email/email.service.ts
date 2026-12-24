import { AsyncLocalStorage } from "node:async_hooks";
import { Injectable, Logger } from "@nestjs/common";
import { Resend } from "resend";
import { getEnv } from "../config/env.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface SendEmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  devPreviewUrl?: string;
  devPreviewOtp?: string;
}

export interface SendEmailResult {
  deliveredVia: "resend" | "dev-fallback";
  messageId: string | null;
}

export interface VerificationEmailInput {
  to: string;
  userName: string;
  verificationUrl: string;
  otp?: string;
  otpExpiresInMinutes?: number;
}

export interface PasswordResetEmailInput {
  to: string;
  userName: string;
  resetUrl: string;
}

export interface OrganizationInvitationEmailInput {
  to: string;
  organizationName: string;
  inviterName: string;
  inviterEmail: string;
  role: string;
  invitationId: string;
  acceptUrl: string;
  expiresAt: Date;
}

export interface EmailOtpInput {
  to: string;
  otp: string;
  type: "sign-in" | "email-verification" | "forget-password" | "change-email";
  expiresInMinutes?: number;
}

export interface ResendLikeClient {
  emails: {
    send(payload: {
      from: string;
      to: string | string[];
      subject: string;
      html: string;
      text?: string;
    }): Promise<{
      data?: { id?: string } | null;
      error?: {
        name?: string;
        message?: string;
        statusCode?: number | null;
      } | null;
    }>;
  };
}

export type EmailDeliveryErrorCode =
  | "RESEND_NOT_CONFIGURED"
  | "RESEND_AUTH_ERROR"
  | "RESEND_SENDER_UNVERIFIED"
  | "RESEND_RATE_LIMITED"
  | "RESEND_DELIVERY_FAILED";

export class EmailDeliveryError extends Error {
  readonly code: EmailDeliveryErrorCode;
  readonly statusCode: number | null;

  constructor(
    code: EmailDeliveryErrorCode,
    message: string,
    statusCode: number | null = null,
  ) {
    super(message);
    this.name = "EmailDeliveryError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function classifyResendError(
  error: { name?: string; message?: string; statusCode?: number | null },
  fromEmail: string,
): EmailDeliveryError {
  const statusCode =
    typeof error.statusCode === "number" ? error.statusCode : null;
  const rawName = (error.name ?? "").toLowerCase();
  const rawMessage = error.message ?? "Unknown Resend delivery error";
  const lowerMsg = rawMessage.toLowerCase();

  if (
    statusCode === 401 ||
    rawName === "invalid_api_key" ||
    rawName === "missing_api_key" ||
    lowerMsg.includes("api key")
  ) {
    return new EmailDeliveryError(
      "RESEND_AUTH_ERROR",
      `Resend authentication failed: verify RESEND_API_KEY (${rawMessage}).`,
      statusCode ?? 401,
    );
  }

  if (
    statusCode === 403 ||
    lowerMsg.includes("verify a domain") ||
    lowerMsg.includes("domain is not verified") ||
    lowerMsg.includes("testing emails") ||
    lowerMsg.includes("onboarding@resend.dev")
  ) {
    return new EmailDeliveryError(
      "RESEND_SENDER_UNVERIFIED",
      `Resend rejected sender "${fromEmail}": verify your sending domain in Resend and set RESEND_FROM_EMAIL (${rawMessage}).`,
      statusCode ?? 403,
    );
  }

  if (statusCode === 429 || rawName === "rate_limit_exceeded") {
    return new EmailDeliveryError(
      "RESEND_RATE_LIMITED",
      `Resend rate limit exceeded: ${rawMessage}`,
      statusCode ?? 429,
    );
  }

  return new EmailDeliveryError(
    "RESEND_DELIVERY_FAILED",
    `Failed to deliver email via Resend: ${rawMessage}`,
    statusCode,
  );
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly deliveryErrorScope = new AsyncLocalStorage<{
    error: EmailDeliveryError | null;
  }>();
  private customClient: ResendLikeClient | null = null;
  private cachedApiKey: string | null = null;
  private cachedResend: ResendLikeClient | null = null;

  constructor(customClient?: ResendLikeClient) {
    if (customClient) {
      this.customClient = customClient;
    }
  }

  /**
   * Override the Resend client transport (for automated tests).
   * Pass `null` to restore runtime env-based Resend resolution.
   */
  setClientForTesting(client: ResendLikeClient | null): void {
    this.customClient = client;
  }

  async runWithDeliveryErrorCapture<T>(
    fn: () => Promise<T>,
  ): Promise<{ result: T; deliveryError: EmailDeliveryError | null }> {
    const store: { error: EmailDeliveryError | null } = { error: null };
    return this.deliveryErrorScope.run(store, async () => {
      const result = await fn();
      return { result, deliveryError: store.error };
    });
  }

  private recordDeliveryError(error: EmailDeliveryError): EmailDeliveryError {
    const store = this.deliveryErrorScope.getStore();
    if (store) {
      store.error = error;
    }
    return error;
  }

  private resolveTransport(): {
    client: ResendLikeClient | null;
    fromEmail: string;
    isProduction: boolean;
  } {
    const env = getEnv();
    const isProduction = env.NODE_ENV === "production";
    const fromEmail = env.RESEND_FROM_EMAIL;

    if (this.customClient) {
      return { client: this.customClient, fromEmail, isProduction };
    }

    const apiKey = env.RESEND_API_KEY;
    if (!apiKey) {
      this.cachedApiKey = null;
      this.cachedResend = null;
      return { client: null, fromEmail, isProduction };
    }

    if (this.cachedApiKey !== apiKey || !this.cachedResend) {
      this.cachedApiKey = apiKey;
      this.cachedResend = new Resend(apiKey) as unknown as ResendLikeClient;
    }

    return { client: this.cachedResend, fromEmail, isProduction };
  }

  async deliverEmail(payload: SendEmailPayload): Promise<SendEmailResult> {
    const recipient = payload.to.trim();
    const { client, fromEmail, isProduction } = this.resolveTransport();

    if (!client) {
      if (isProduction) {
        const err = this.recordDeliveryError(
          new EmailDeliveryError(
            "RESEND_NOT_CONFIGURED",
            "Transactional email delivery is not configured: set RESEND_API_KEY and a verified RESEND_FROM_EMAIL in production.",
          ),
        );
        this.logger.error(
          `Cannot send email to ${recipient}: ${err.message}`,
        );
        throw err;
      }

      this.logger.log(
        `[DEV EMAIL FALLBACK] To=${recipient} | Subject="${payload.subject}"${
          payload.devPreviewOtp ? ` | OTP=${payload.devPreviewOtp}` : ""
        }${payload.devPreviewUrl ? ` | ActionURL=${payload.devPreviewUrl}` : ""}`,
      );
      return { deliveredVia: "dev-fallback", messageId: null };
    }

    try {
      const response = await client.emails.send({
        from: fromEmail,
        to: recipient,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      });

      if (response.error) {
        const classified = this.recordDeliveryError(
          classifyResendError(response.error, fromEmail),
        );
        this.logger.error(
          `Resend delivery failed [${classified.code}] for ${payload.to}: ${classified.message}`,
        );
        throw classified;
      }

      return {
        deliveredVia: "resend",
        messageId: response.data?.id ?? null,
      };
    } catch (error) {
      if (error instanceof EmailDeliveryError) {
        this.recordDeliveryError(error);
        throw error;
      }
      const message =
        error instanceof Error ? error.message : String(error);
      const classified = this.recordDeliveryError(
        new EmailDeliveryError(
          "RESEND_DELIVERY_FAILED",
          `Failed to deliver email via Resend: ${message}`,
        ),
      );
      this.logger.error(
        `Resend transport exception for ${payload.to}: ${classified.message}`,
      );
      throw classified;
    }
  }

  async sendEmail(payload: SendEmailPayload): Promise<void> {
    await this.deliverEmail(payload);
  }

  async sendVerificationEmail(input: VerificationEmailInput): Promise<void> {
    const safeName = escapeHtml(input.userName || "there");
    const safeUrl = escapeHtml(input.verificationUrl);
    const otp = input.otp?.trim();
    const ttlMinutes = input.otpExpiresInMinutes ?? 10;
    const safeOtp = otp ? escapeHtml(otp) : null;

    const textParts = [
      `Hello ${input.userName || "there"},`,
      "",
      otp
        ? "Verify your Scace email address using either the 6-digit code or the verification link below:"
        : "Verify your email address to activate your Scace account:",
      ...(otp
        ? [
            "",
            `Your 6-digit Scace verification code is: ${otp}`,
            `This code expires in ${ttlMinutes} minutes.`,
          ]
        : []),
      "",
      `Verification link: ${input.verificationUrl}`,
      "",
      "If you did not request this, you can safely ignore this email.",
    ];

    const otpHtmlSection = safeOtp
      ? `
          <div style="margin:0 0 20px;padding:16px 20px;background:#f5f3f4;border:1px solid #c5c6cd;border-radius:6px;text-align:center;">
            <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#45474c;margin-bottom:8px;">
              6-Digit Verification Code (expires in ${ttlMinutes} minutes)
            </div>
            <span style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:8px;color:#091426;">${safeOtp}</span>
          </div>`
      : "";

    await this.deliverEmail({
      to: input.to,
      subject: otp
        ? `${otp} — Verify your Scace email address`
        : "Verify your Scace email address",
      devPreviewUrl: input.verificationUrl,
      ...(otp ? { devPreviewOtp: otp } : {}),
      text: textParts.join("\n"),
      html: `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;">
          <h2 style="margin:0 0 12px;font-size:20px;">Verify your Scace email</h2>
          <p style="margin:0 0 16px;line-height:1.5;">Hi ${safeName},</p>
          <p style="margin:0 0 20px;line-height:1.5;">
            Please verify your email address before signing in to your Scace workspace.
          </p>${otpHtmlSection}
          <p style="margin:0 0 24px;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#111827;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">
              Verify Email Address
            </a>
          </p>
          <p style="margin:0;font-size:13px;color:#6b7280;word-break:break-all;">
            Or open this link directly: ${safeUrl}
          </p>
        </div>
      `,
    });
  }

  async sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
    const safeName = escapeHtml(input.userName || "there");
    const safeUrl = escapeHtml(input.resetUrl);

    await this.deliverEmail({
      to: input.to,
      subject: "Reset your Scace password",
      devPreviewUrl: input.resetUrl,
      text: `Hello ${input.userName || "there"},\n\nReset your Scace password using the link below:\n${input.resetUrl}\n\nIf you did not request a password reset, you can safely ignore this email.`,
      html: `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;">
          <h2 style="margin:0 0 12px;font-size:20px;">Reset your Scace password</h2>
          <p style="margin:0 0 16px;line-height:1.5;">Hi ${safeName},</p>
          <p style="margin:0 0 20px;line-height:1.5;">
            We received a request to reset the password for your Scace account.
          </p>
          <p style="margin:0 0 24px;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#111827;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">
              Reset Password
            </a>
          </p>
          <p style="margin:0;font-size:13px;color:#6b7280;word-break:break-all;">
            Or open this link directly: ${safeUrl}
          </p>
        </div>
      `,
    });
  }

  async sendOrganizationInvitationEmail(
    input: OrganizationInvitationEmailInput,
  ): Promise<void> {
    const safeOrg = escapeHtml(input.organizationName);
    const safeInviter = escapeHtml(input.inviterName || input.inviterEmail);
    const safeRole = escapeHtml(input.role);
    const safeInviteId = escapeHtml(input.invitationId);
    const safeUrl = escapeHtml(input.acceptUrl);
    const expiresLabel = input.expiresAt.toUTCString();

    await this.deliverEmail({
      to: input.to,
      subject: `Invitation to join ${input.organizationName} on Scace`,
      devPreviewUrl: input.acceptUrl,
      text: `${input.inviterName || input.inviterEmail} invited you to join ${input.organizationName} as "${input.role}".\n\nInvitation ID: ${input.invitationId}\nAccept URL: ${input.acceptUrl}\nExpires: ${expiresLabel}`,
      html: `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;">
          <h2 style="margin:0 0 12px;font-size:20px;">You are invited to ${safeOrg}</h2>
          <p style="margin:0 0 16px;line-height:1.5;">
            <strong>${safeInviter}</strong> invited you to join <strong>${safeOrg}</strong> on Scace with the role <strong>${safeRole}</strong>.
          </p>
          <p style="margin:0 0 20px;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#111827;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">
              Accept Organization Invitation
            </a>
          </p>
          <p style="margin:0 0 8px;font-size:13px;color:#4b5563;">
            Invitation ID: <code>${safeInviteId}</code>
          </p>
          <p style="margin:0 0 8px;font-size:13px;color:#4b5563;">
            Expires: ${escapeHtml(expiresLabel)}
          </p>
          <p style="margin:0;font-size:13px;color:#6b7280;word-break:break-all;">
            Accept endpoint: ${safeUrl}
          </p>
        </div>
      `,
    });
  }

  async sendEmailOtp(input: EmailOtpInput): Promise<void> {
    const recipient = input.to.trim();
    const ttlMinutes = input.expiresInMinutes ?? 10;
    const purposeLabel =
      input.type === "sign-in"
        ? "Sign in to Scace"
        : input.type === "forget-password"
          ? "Reset your Scace password"
          : input.type === "change-email"
            ? "Confirm your new Scace email address"
            : "Verify your Scace email address";
    const safeOtp = escapeHtml(input.otp);

    const { client, isProduction } = this.resolveTransport();
    if (!client && !isProduction) {
      this.logger.log(
        `[DEV OTP FALLBACK] To=${recipient} | Type=${input.type} | Code=${input.otp} | Expires=${ttlMinutes}m`,
      );
      return;
    }

    await this.deliverEmail({
      to: recipient,
      subject: `${input.otp} — ${purposeLabel}`,
      text: `${purposeLabel}\n\nYour 6-digit Scace verification code is: ${input.otp}\n\nThis code expires in ${ttlMinutes} minutes. If you did not request this code, you can ignore this email.`,
      html: `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#091426;">
          <h2 style="margin:0 0 12px;font-size:20px;">${escapeHtml(purposeLabel)}</h2>
          <p style="margin:0 0 16px;line-height:1.5;color:#45474c;">
            Enter the 6-digit verification code below to continue. This code expires in ${ttlMinutes} minutes.
          </p>
          <div style="margin:0 0 20px;padding:16px 20px;background:#f5f3f4;border:1px solid #c5c6cd;border-radius:6px;text-align:center;">
            <span style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:8px;color:#091426;">${safeOtp}</span>
          </div>
          <p style="margin:0;font-size:13px;color:#6b7280;">
            If you did not request this verification code, you can safely ignore this message.
          </p>
        </div>
      `,
    });
  }
}

export const emailDelivery = new EmailService();
