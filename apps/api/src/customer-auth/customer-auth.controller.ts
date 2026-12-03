import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { CustomerOtpChannel, CustomerOtpPurpose, CustomerType } from "@scace/db";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentCustomer,
  CustomerOptionalCookieRoute,
  CustomerPublicRoute,
  RequireCustomerAuth,
  type AuthenticatedCustomer,
} from "./customer-auth.decorators.js";
import { CustomerAuthService } from "./customer-auth.service.js";
import {
  assertCookieMutationCsrf,
  buildClearCustomerRefreshCookie,
  buildCustomerRefreshCookie,
  CUSTOMER_REFRESH_COOKIE_NAME,
  extractCustomerPortalSlugFromHost,
  parseCookieHeader,
} from "./customer-auth.utils.js";

const orgContextSchema = {
  organizationId: z.string().trim().min(1).max(120).optional(),
  organizationSlug: z.string().trim().min(1).max(120).optional(),
};

const registerSchema = z.object({
  ...orgContextSchema,
  email: z.string().trim().email().max(200).optional(),
  phone: z.string().trim().min(7).max(32).optional(),
  password: z.string().min(8).max(128).optional(),
  name: z.string().trim().min(1).max(200),
  companyName: z.string().trim().max(200).nullable().optional(),
  type: z.enum([CustomerType.INDIVIDUAL, CustomerType.BUSINESS]).optional(),
  channel: z
    .enum([CustomerOtpChannel.EMAIL, CustomerOtpChannel.PHONE])
    .optional(),
});

const verifyRegistrationSchema = z.object({
  ...orgContextSchema,
  channel: z.enum([CustomerOtpChannel.EMAIL, CustomerOtpChannel.PHONE]),
  identifier: z.string().trim().min(3).max(200),
  code: z.string().trim().min(4).max(12),
  challengeId: z.string().trim().min(1).max(120).optional(),
});

const requestOtpSchema = z.object({
  ...orgContextSchema,
  channel: z.enum([CustomerOtpChannel.EMAIL, CustomerOtpChannel.PHONE]),
  identifier: z.string().trim().min(3).max(200),
  purpose: z
    .enum([
      CustomerOtpPurpose.SIGN_IN,
      CustomerOtpPurpose.REGISTER_VERIFY,
      CustomerOtpPurpose.PASSWORD_RESET,
    ])
    .optional(),
});

const verifyOtpSignInSchema = z.object({
  ...orgContextSchema,
  channel: z.enum([CustomerOtpChannel.EMAIL, CustomerOtpChannel.PHONE]),
  identifier: z.string().trim().min(3).max(200),
  code: z.string().trim().min(4).max(12),
  purpose: z.enum(["SIGN_IN", "REGISTER_VERIFY"]).optional(),
});

const passwordLoginSchema = z.object({
  ...orgContextSchema,
  identifier: z.string().trim().min(3).max(200).optional(),
  email: z.string().trim().email().max(200).optional(),
  phone: z.string().trim().min(7).max(32).optional(),
  password: z.string().min(1).max(128),
});

const forgotPasswordSchema = z.object({
  ...orgContextSchema,
  channel: z.enum([CustomerOtpChannel.EMAIL, CustomerOtpChannel.PHONE]),
  identifier: z.string().trim().min(3).max(200),
});

const resetPasswordSchema = z.object({
  ...orgContextSchema,
  channel: z.enum([CustomerOtpChannel.EMAIL, CustomerOtpChannel.PHONE]),
  identifier: z.string().trim().min(3).max(200),
  code: z.string().trim().min(4).max(12),
  newPassword: z.string().min(8).max(128),
});

const refreshTokenBodySchema = z.object({
  refreshToken: z.string().trim().min(10).max(512).optional(),
});

const logoutBodySchema = z.object({
  refreshToken: z.string().trim().min(10).max(512).optional(),
});

const tenantLookupQuerySchema = z.object({
  slug: z.string().trim().min(1).max(120).optional(),
  organizationSlug: z.string().trim().min(1).max(120).optional(),
  organizationId: z.string().trim().min(1).max(120).optional(),
});

const exchangeIssueSchema = z.object({
  redirectTo: z.string().trim().min(1).max(2048),
  state: z.string().trim().max(512).optional(),
});

const exchangeRedeemSchema = z.object({
  ...orgContextSchema,
  code: z.string().trim().min(10).max(512),
});

function readOrgHeaders(req: FastifyRequest) {
  const id = req.headers["x-organization-id"];
  const slug = req.headers["x-organization-slug"];
  const hostSlug =
    extractCustomerPortalSlugFromHost(req.headers["x-forwarded-host"]) ??
    extractCustomerPortalSlugFromHost(req.headers.host) ??
    extractCustomerPortalSlugFromHost(req.headers.origin);
  return {
    headerOrganizationId: typeof id === "string" ? id : undefined,
    headerOrganizationSlug: typeof slug === "string" ? slug : undefined,
    hostOrganizationSlug: hostSlug ?? undefined,
  };
}

function extractUserAgent(req: FastifyRequest): string | undefined {
  const ua = req.headers["user-agent"];
  return typeof ua === "string" ? ua.slice(0, 512) : undefined;
}

function extractBearer(req: FastifyRequest): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    return token.length > 0 ? token : null;
  }
  return null;
}

@Controller("api/v1/customer-auth")
export class CustomerAuthController {
  constructor(
    @Inject(CustomerAuthService)
    private readonly customerAuthService: CustomerAuthService,
  ) {}

  @Get("tenant")
  @CustomerPublicRoute()
  async getTenantContext(
    @Query() query: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = tenantLookupQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer tenant lookup query.",
        issues: parsed.error.issues,
      });
    }

    const headers = readOrgHeaders(req);
    return this.customerAuthService.getPublicTenantContext({
      ...headers,
      organizationId: parsed.data.organizationId,
      organizationSlug: parsed.data.organizationSlug ?? parsed.data.slug,
    });
  }

  @Post("register")
  @CustomerPublicRoute()
  async register(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer registration payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerAuthService.register({
      ...readOrgHeaders(req),
      ...parsed.data,
      ipAddress: req.ip,
    });
  }

  @Post("verify")
  @HttpCode(HttpStatus.OK)
  @CustomerPublicRoute()
  async verifyRegistration(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const parsed = verifyRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer verification payload.",
        issues: parsed.error.issues,
      });
    }

    const result = await this.customerAuthService.verifyRegistration({
      ...readOrgHeaders(req),
      ...parsed.data,
      userAgent: extractUserAgent(req),
      ipAddress: req.ip,
    });

    reply.header(
      "Set-Cookie",
      buildCustomerRefreshCookie(result.refreshToken, result.refreshMaxAgeSeconds),
    );
    return result;
  }

  @Post("otp/request")
  @HttpCode(HttpStatus.OK)
  @CustomerPublicRoute()
  async requestOtp(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = requestOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid OTP request payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerAuthService.requestOtp({
      ...readOrgHeaders(req),
      ...parsed.data,
      ipAddress: req.ip,
    });
  }

  @Post("otp/verify")
  @HttpCode(HttpStatus.OK)
  @CustomerPublicRoute()
  async verifyOtpSignIn(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const parsed = verifyOtpSignInSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid OTP verification payload.",
        issues: parsed.error.issues,
      });
    }

    const result = await this.customerAuthService.verifyOtpSignIn({
      ...readOrgHeaders(req),
      ...parsed.data,
      userAgent: extractUserAgent(req),
      ipAddress: req.ip,
    });

    reply.header(
      "Set-Cookie",
      buildCustomerRefreshCookie(result.refreshToken, result.refreshMaxAgeSeconds),
    );
    return result;
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @CustomerPublicRoute()
  async loginWithPassword(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const parsed = passwordLoginSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer login payload.",
        issues: parsed.error.issues,
      });
    }

    const result = await this.customerAuthService.loginWithPassword({
      ...readOrgHeaders(req),
      ...parsed.data,
      userAgent: extractUserAgent(req),
      ipAddress: req.ip,
    });

    reply.header(
      "Set-Cookie",
      buildCustomerRefreshCookie(result.refreshToken, result.refreshMaxAgeSeconds),
    );
    return result;
  }

  @Post("password/forgot")
  @HttpCode(HttpStatus.OK)
  @CustomerPublicRoute()
  async forgotPassword(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid forgot password payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerAuthService.forgotPassword({
      ...readOrgHeaders(req),
      ...parsed.data,
      ipAddress: req.ip,
    });
  }

  @Post("password/reset")
  @HttpCode(HttpStatus.OK)
  @CustomerPublicRoute()
  async resetPassword(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid password reset payload.",
        issues: parsed.error.issues,
      });
    }

    const result = await this.customerAuthService.resetPassword({
      ...readOrgHeaders(req),
      ...parsed.data,
      ipAddress: req.ip,
    });
    reply.header("Set-Cookie", buildClearCustomerRefreshCookie());
    return result;
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @CustomerOptionalCookieRoute()
  async refresh(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const parsed = refreshTokenBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid refresh token payload.",
        issues: parsed.error.issues,
      });
    }

    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[CUSTOMER_REFRESH_COOKIE_NAME];
    const bodyToken = parsed.data.refreshToken;

    if (!bodyToken && cookieToken) {
      assertCookieMutationCsrf(req);
    }

    const rawRefreshToken = bodyToken ?? cookieToken ?? "";
    try {
      const result = await this.customerAuthService.refreshSession({
        rawRefreshToken,
        userAgent: extractUserAgent(req),
        ipAddress: req.ip,
      });
      reply.header(
        "Set-Cookie",
        buildCustomerRefreshCookie(result.refreshToken, result.refreshMaxAgeSeconds),
      );
      return result;
    } catch (error) {
      reply.header("Set-Cookie", buildClearCustomerRefreshCookie());
      throw error;
    }
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @CustomerOptionalCookieRoute()
  async logout(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const parsed = logoutBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid logout payload.",
        issues: parsed.error.issues,
      });
    }

    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[CUSTOMER_REFRESH_COOKIE_NAME];
    const bodyToken = parsed.data.refreshToken;
    const bearerToken = extractBearer(req);

    if (!bodyToken && !bearerToken && cookieToken) {
      assertCookieMutationCsrf(req);
    }

    const result = await this.customerAuthService.logout({
      rawRefreshToken: bodyToken ?? cookieToken ?? null,
      bearerToken,
      ipAddress: req.ip,
    });
    reply.header("Set-Cookie", buildClearCustomerRefreshCookie());
    return result;
  }

  @Post("logout-all")
  @HttpCode(HttpStatus.OK)
  @RequireCustomerAuth()
  async logoutAll(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const result = await this.customerAuthService.logoutAllSessions(
      customer.customerAccountId,
      customer.organizationId,
      req.ip,
    );
    reply.header("Set-Cookie", buildClearCustomerRefreshCookie());
    return result;
  }

  @Get("sessions")
  @RequireCustomerAuth()
  async listSessions(@CurrentCustomer() customer: AuthenticatedCustomer) {
    return this.customerAuthService.listActiveSessions(
      customer.customerAccountId,
      customer.organizationId,
      customer.sessionId,
    );
  }

  @Delete("sessions/:sessionId")
  @RequireCustomerAuth()
  async revokeSession(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("sessionId") sessionId: string,
  ) {
    return this.customerAuthService.revokeSessionById(
      customer.customerAccountId,
      customer.organizationId,
      sessionId,
    );
  }

  @Post("exchange/issue")
  @HttpCode(HttpStatus.OK)
  @RequireCustomerAuth()
  async issueExchangeCode(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = exchangeIssueSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer exchange issue payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerAuthService.issueExchangeCode({
      organizationId: customer.organizationId,
      organizationSlug: customer.organizationSlug,
      customerAccountId: customer.customerAccountId,
      customerId: customer.customerId,
      sessionId: customer.sessionId,
      redirectTo: parsed.data.redirectTo,
      state: parsed.data.state,
      ipAddress: req.ip,
    });
  }

  @Post("exchange/redeem")
  @HttpCode(HttpStatus.OK)
  @CustomerPublicRoute()
  async redeemExchangeCode(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const parsed = exchangeRedeemSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer exchange redeem payload.",
        issues: parsed.error.issues,
      });
    }

    const result = await this.customerAuthService.redeemExchangeCode({
      code: parsed.data.code,
      lookup: {
        ...readOrgHeaders(req),
        organizationId: parsed.data.organizationId,
        organizationSlug: parsed.data.organizationSlug,
      },
      userAgent: extractUserAgent(req),
      ipAddress: req.ip,
    });

    reply.header(
      "Set-Cookie",
      buildCustomerRefreshCookie(result.refreshToken, result.refreshMaxAgeSeconds),
    );
    return result;
  }
}
