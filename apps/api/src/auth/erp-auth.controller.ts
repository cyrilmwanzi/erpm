import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import type { OrganizationScopedRequest } from "../organizations/organization.decorators.js";
import { ErpAuthService } from "./erp-auth.service.js";

const startPasswordOtpSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(512),
  rememberMe: z.boolean().optional(),
});

const resendPasswordOtpSchema = z.object({
  challengeId: z.string().trim().min(10).max(256),
  email: z.string().trim().email().max(320),
});

const verifyPasswordOtpSchema = z.object({
  challengeId: z.string().trim().min(10).max(256),
  email: z.string().trim().email().max(320),
  otp: z.string().trim().min(6).max(16),
  rememberMe: z.boolean().optional(),
});

@Controller("api/v1/auth/erp")
export class ErpAuthController {
  constructor(
    @Inject(ErpAuthService) private readonly erpAuthService: ErpAuthService,
  ) {}

  @Post("sign-in/password-otp/start")
  @HttpCode(200)
  @AllowAnonymous()
  async startPasswordOtp(@Body() body: unknown) {
    const parsed = startPasswordOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "INVALID_CREDENTIALS_PAYLOAD",
        message: "Enter a valid work email address and password.",
        issues: parsed.error.issues,
      });
    }

    return this.erpAuthService.startPasswordOtpSignIn(parsed.data);
  }

  @Post("sign-in/password-otp/resend")
  @HttpCode(200)
  @AllowAnonymous()
  async resendPasswordOtp(@Body() body: unknown) {
    const parsed = resendPasswordOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "INVALID_OTP_RESEND_PAYLOAD",
        message: "Verification challenge ID and email are required.",
        issues: parsed.error.issues,
      });
    }

    return this.erpAuthService.resendPasswordOtp(parsed.data);
  }

  @Post("sign-in/password-otp/verify")
  @HttpCode(200)
  @AllowAnonymous()
  async verifyPasswordOtp(
    @Req() req: OrganizationScopedRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body() body: unknown,
  ) {
    const parsed = verifyPasswordOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "INVALID_OTP_PAYLOAD",
        message: "Enter your 6-digit verification code.",
        issues: parsed.error.issues,
      });
    }

    const rawSlug = req.headers["x-organization-slug"];
    const requestedOrganizationSlug =
      typeof rawSlug === "string"
        ? rawSlug.trim()
        : Array.isArray(rawSlug)
          ? rawSlug[0]?.trim()
          : undefined;
    const rawUa = req.headers["user-agent"];
    const userAgent =
      typeof rawUa === "string" ? rawUa.slice(0, 512) : undefined;

    const result = await this.erpAuthService.verifyPasswordOtpAndCreateSession({
      ...parsed.data,
      requestedOrganizationSlug: requestedOrganizationSlug || null,
      ipAddress: req.ip,
      userAgent,
    });

    if (result.setCookieHeaders.length > 0) {
      reply.header("set-cookie", result.setCookieHeaders);
    }

    return {
      token: result.token,
      expiresAt: result.expiresAt,
      user: result.user,
      activeOrganizationId: result.activeOrganizationId,
    };
  }
}
