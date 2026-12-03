import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  CustomerAccountStatus,
  CustomerOtpChannel,
  CustomerOtpPurpose,
  CustomerStatus,
  CustomerType,
  Prisma,
} from "@scace/db";
import { getEnv } from "../config/env.js";
import { sha256Hex } from "../auth/crypto.utils.js";
import { CrmConnectionService } from "../crm/crm-connection.service.js";
import { CustomerMatesClient } from "../crm/customermates.client.js";
import { PrismaService } from "../database/prisma.service.js";
import { EmailService } from "../email/email.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { RedisService } from "../redis/redis.service.js";
import {
  generateCustomerExchangeCode,
  generateCustomerRefreshToken,
  generateNumericOtpCode,
  hashCustomerOtp,
  hashCustomerPassword,
  hashCustomerRefreshToken,
  maskDestination,
  normalizeCustomerEmail,
  normalizeCustomerPhone,
  signCustomerAccessJwt,
  validateCustomerRedirectUrl,
  verifyCustomerAccessJwt,
  verifyCustomerOtpHash,
  verifyCustomerPassword,
} from "./customer-auth.utils.js";

const OTP_COOLDOWN_MS = 30_000;
const MAX_FAILED_LOGINS = 5;
const LOGIN_LOCK_DURATION_MS = 15 * 60_000;
const CUSTOMER_EXCHANGE_TTL_SECONDS = 60;

export interface OrganizationLookupInput {
  organizationId?: string;
  organizationSlug?: string;
  headerOrganizationId?: string;
  headerOrganizationSlug?: string;
  hostOrganizationSlug?: string;
}

export interface RegisterCustomerInput extends OrganizationLookupInput {
  email?: string;
  phone?: string;
  password?: string;
  name: string;
  companyName?: string | null;
  type?: CustomerType;
  channel?: CustomerOtpChannel;
  ipAddress?: string;
}

export interface VerifyRegistrationInput extends OrganizationLookupInput {
  channel: CustomerOtpChannel;
  identifier: string;
  code: string;
  challengeId?: string;
  userAgent?: string;
  ipAddress?: string;
}

export interface RequestCustomerOtpInput extends OrganizationLookupInput {
  channel: CustomerOtpChannel;
  identifier: string;
  purpose?: CustomerOtpPurpose;
  ipAddress?: string;
}

export interface VerifyOtpSignInInput extends OrganizationLookupInput {
  channel: CustomerOtpChannel;
  identifier: string;
  code: string;
  purpose?: "SIGN_IN" | "REGISTER_VERIFY";
  userAgent?: string;
  ipAddress?: string;
}

export interface LoginCustomerPasswordInput extends OrganizationLookupInput {
  identifier?: string;
  email?: string;
  phone?: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
}

export interface ForgotCustomerPasswordInput extends OrganizationLookupInput {
  channel: CustomerOtpChannel;
  identifier: string;
  ipAddress?: string;
}

export interface ResetCustomerPasswordInput extends OrganizationLookupInput {
  channel: CustomerOtpChannel;
  identifier: string;
  code: string;
  newPassword: string;
  ipAddress?: string;
}

export interface CustomerAuthSessionResult {
  tokenType: "Bearer";
  accessToken: string;
  expiresIn: number;
  expiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
  refreshMaxAgeSeconds: number;
  organization: {
    id: string;
    slug: string;
    name: string;
  };
  account: {
    id: string;
    status: CustomerAccountStatus;
    email: string | null;
    phone: string | null;
    emailVerified: boolean;
    phoneVerified: boolean;
    lastLoginAt: string | null;
  };
  customer: {
    id: string;
    code: string;
    name: string;
    companyName: string | null;
    type: CustomerType;
    currency: string;
  };
}

function generateCustomerCode(type: CustomerType): string {
  const prefix = type === CustomerType.BUSINESS ? "B2B" : "CUS";
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function normalizeIdentifierByChannel(
  channel: CustomerOtpChannel,
  rawIdentifier: string,
): string {
  if (channel === CustomerOtpChannel.EMAIL) {
    const normalized = normalizeCustomerEmail(rawIdentifier);
    if (!normalized || !normalized.includes("@")) {
      throw new BadRequestException("A valid email address is required.");
    }
    return normalized;
  }
  return normalizeCustomerPhone(rawIdentifier);
}

function mapOtpPurposeToEmailType(
  purpose: CustomerOtpPurpose,
): "sign-in" | "email-verification" | "forget-password" | "change-email" {
  switch (purpose) {
    case CustomerOtpPurpose.SIGN_IN:
      return "sign-in";
    case CustomerOtpPurpose.PASSWORD_RESET:
      return "forget-password";
    case CustomerOtpPurpose.CONTACT_VERIFY:
      return "change-email";
    case CustomerOtpPurpose.REGISTER_VERIFY:
    default:
      return "email-verification";
  }
}

@Injectable()
export class CustomerAuthService {
  private readonly logger = new Logger(CustomerAuthService.name);

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(EmailService) private readonly emailService: EmailService,
    @Inject(CrmConnectionService)
    private readonly crmConnectionService: CrmConnectionService,
    @Inject(CustomerMatesClient)
    private readonly customerMatesClient: CustomerMatesClient,
    @Inject(AnalyticsService)
    private readonly analyticsService: AnalyticsService,
    @Inject(RedisService)
    private readonly redisService: RedisService,
  ) {}

  async resolveOrganization(lookup: OrganizationLookupInput) {
    const orgId = lookup.organizationId?.trim() || lookup.headerOrganizationId?.trim();
    const explicitOrgSlug =
      lookup.organizationSlug?.trim().toLowerCase() ||
      lookup.headerOrganizationSlug?.trim().toLowerCase();
    const hostOrgSlug = lookup.hostOrganizationSlug?.trim().toLowerCase() || undefined;

    if (
      lookup.organizationId &&
      lookup.headerOrganizationId &&
      lookup.organizationId.trim() !== lookup.headerOrganizationId.trim()
    ) {
      throw new BadRequestException(
        "Organization ID in request body conflicts with X-Organization-Id header.",
      );
    }

    if (
      lookup.organizationSlug &&
      lookup.headerOrganizationSlug &&
      lookup.organizationSlug.trim().toLowerCase() !==
        lookup.headerOrganizationSlug.trim().toLowerCase()
    ) {
      throw new BadRequestException(
        "Organization slug in request body conflicts with X-Organization-Slug header.",
      );
    }

    if (explicitOrgSlug && hostOrgSlug && explicitOrgSlug !== hostOrgSlug) {
      throw new BadRequestException(
        "Organization slug conflicts with the customer portal domain slug.",
      );
    }

    const orgSlug = explicitOrgSlug || hostOrgSlug;

    if (!orgId && !orgSlug) {
      throw new BadRequestException(
        "Organization context is required (provide organizationId, organizationSlug, X-Organization-Id, X-Organization-Slug, or a <slug>.customers.auth.scace.io host).",
      );
    }

    const org = await this.prismaService.raw.organization.findFirst({
      where: {
        ...(orgId ? { id: orgId } : {}),
        ...(orgSlug ? { slug: orgSlug } : {}),
      },
      select: {
        id: true,
        slug: true,
        name: true,
      },
    });

    if (!org) {
      throw new NotFoundException("Target organization was not found.");
    }

    return org;
  }

  async getPublicTenantContext(lookup: OrganizationLookupInput) {
    const org = await this.resolveOrganization(lookup);
    const details = await this.prismaService.raw.organization.findFirst({
      where: { id: org.id },
      select: {
        id: true,
        slug: true,
        name: true,
        logo: true,
        organizationSettings: {
          select: {
            companyLegalName: true,
            defaultCurrency: true,
          },
        },
      },
    });

    if (!details) {
      throw new NotFoundException("Target organization was not found.");
    }

    return {
      id: details.id,
      slug: details.slug,
      name: details.name,
      logo: details.logo ?? null,
      companyLegalName: details.organizationSettings?.companyLegalName ?? null,
      defaultCurrency: (
        details.organizationSettings?.defaultCurrency ?? "USD"
      ).toUpperCase(),
    };
  }

  async register(input: RegisterCustomerInput) {
    const org = await this.resolveOrganization(input);
    const email = input.email ? normalizeCustomerEmail(input.email) : null;
    const phone = input.phone ? normalizeCustomerPhone(input.phone) : null;

    if (!email && !phone) {
      throw new BadRequestException(
        "At least one of email or phone is required to register.",
      );
    }

    const channel =
      input.channel ??
      (email ? CustomerOtpChannel.EMAIL : CustomerOtpChannel.PHONE);
    if (channel === CustomerOtpChannel.EMAIL && !email) {
      throw new BadRequestException(
        "Email verification channel selected, but no email was provided.",
      );
    }
    if (channel === CustomerOtpChannel.PHONE && !phone) {
      throw new BadRequestException(
        "Phone verification channel selected, but no phone was provided.",
      );
    }

    const identifier = channel === CustomerOtpChannel.EMAIL ? email! : phone!;
    const passwordHash = input.password
      ? hashCustomerPassword(input.password)
      : null;
    const customerType = input.type ?? CustomerType.INDIVIDUAL;

    let createdAccount: {
      id: string;
      customerId: string;
      status: CustomerAccountStatus;
      email: string | null;
      phone: string | null;
    };

    try {
      createdAccount = await this.prismaService.raw.$transaction(async (tx) => {
        const conflictFilters: Prisma.CustomerAccountWhereInput[] = [];
        if (email) conflictFilters.push({ email });
        if (phone) conflictFilters.push({ phone });

        const existingAccount = await tx.customerAccount.findFirst({
          where: {
            organizationId: org.id,
            OR: conflictFilters,
          },
          select: { id: true, status: true },
        });

        if (existingAccount) {
          throw new ConflictException(
            "A customer portal account with that email or phone already exists in this organization.",
          );
        }

        const customerOrFilters: Prisma.CustomerWhereInput[] = [];
        if (email) customerOrFilters.push({ email });
        if (phone) customerOrFilters.push({ phone });

        let customer = await tx.customer.findFirst({
          where: {
            organizationId: org.id,
            status: { not: CustomerStatus.ARCHIVED },
            portalAccounts: { none: {} },
            OR: customerOrFilters,
          },
        });

        if (!customer) {
          const settings = await tx.organizationSettings.findUnique({
            where: { organizationId: org.id },
            select: { defaultCurrency: true },
          });
          customer = await tx.customer.create({
            data: {
              organizationId: org.id,
              code: generateCustomerCode(customerType),
              type: customerType,
              status: CustomerStatus.ACTIVE,
              name: input.name.trim(),
              companyName: input.companyName?.trim() || null,
              email,
              phone,
              currency: (settings?.defaultCurrency ?? "USD").toUpperCase(),
              paymentTermsDays: customerType === CustomerType.BUSINESS ? 30 : 0,
            },
          });
        } else if (
          (!customer.email && email) ||
          (!customer.phone && phone) ||
          (!customer.companyName && input.companyName)
        ) {
          customer = await tx.customer.update({
            where: { id: customer.id },
            data: {
              ...(customer.email ? {} : { email }),
              ...(customer.phone ? {} : { phone }),
              ...(customer.companyName || !input.companyName
                ? {}
                : { companyName: input.companyName.trim() }),
            },
          });
        }

        const account = await tx.customerAccount.create({
          data: {
            organizationId: org.id,
            customerId: customer.id,
            email,
            phone,
            emailVerified: false,
            phoneVerified: false,
            passwordHash,
            status: CustomerAccountStatus.PENDING_VERIFICATION,
          },
          select: {
            id: true,
            customerId: true,
            status: true,
            email: true,
            phone: true,
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId: org.id,
            action: "customer_auth.registered",
            resourceType: "CustomerAccount",
            resourceId: account.id,
            metadata: {
              customerId: customer.id,
              channel,
              hasPassword: Boolean(passwordHash),
            } as Prisma.InputJsonValue,
            ipAddress: input.ipAddress ?? null,
          },
        });

        return account;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          "A customer portal account with that email or phone already exists in this organization.",
        );
      }
      throw error;
    }

    const challenge = await this.createAndSendOtpChallenge({
      organizationId: org.id,
      organizationName: org.name,
      customerAccountId: createdAccount.id,
      channel,
      identifier,
      purpose: CustomerOtpPurpose.REGISTER_VERIFY,
      ipAddress: input.ipAddress,
    });

    this.analyticsService.captureDomainEvent({
      event: "customer_auth.registered",
      distinctId: `customer:${createdAccount.customerId}`,
      organizationId: org.id,
      properties: {
        customerAccountId: createdAccount.id,
        customerId: createdAccount.customerId,
        channel,
      },
    });

    return {
      organizationId: org.id,
      organizationSlug: org.slug,
      accountId: createdAccount.id,
      customerId: createdAccount.customerId,
      status: createdAccount.status,
      verificationRequired: true,
      challengeId: challenge.id,
      channel,
      destinationMasked: maskDestination(channel, identifier),
      expiresAt: challenge.expiresAt.toISOString(),
    };
  }

  async verifyRegistration(
    input: VerifyRegistrationInput,
  ): Promise<CustomerAuthSessionResult> {
    const org = await this.resolveOrganization(input);
    const identifier = normalizeIdentifierByChannel(input.channel, input.identifier);

    const account = await this.findAccountByChannelIdentifier(
      org.id,
      input.channel,
      identifier,
    );
    if (!account) {
      throw new BadRequestException("Invalid or expired verification code.");
    }

    if (account.status === CustomerAccountStatus.SUSPENDED) {
      throw new ForbiddenException("Customer portal account is suspended.");
    }
    if (account.customer.status !== CustomerStatus.ACTIVE) {
      throw new ForbiddenException("Linked customer profile is not active.");
    }

    await this.consumeOtpChallenge({
      organizationId: org.id,
      channel: input.channel,
      identifier,
      purposes: [CustomerOtpPurpose.REGISTER_VERIFY],
      code: input.code,
      challengeId: input.challengeId,
    });

    return this.finalizeVerifiedSignIn({
      org,
      accountId: account.id,
      verifiedChannel: input.channel,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      auditAction: "customer_auth.registration_verified",
    });
  }

  async requestOtp(input: RequestCustomerOtpInput) {
    const org = await this.resolveOrganization(input);
    const purpose = input.purpose ?? CustomerOtpPurpose.SIGN_IN;
    const identifier = normalizeIdentifierByChannel(input.channel, input.identifier);
    const env = getEnv();

    if (purpose === CustomerOtpPurpose.CONTACT_VERIFY) {
      throw new BadRequestException(
        "Use /api/v1/customer-portal/profile/contact/request-otp to verify a new contact method.",
      );
    }

    const account = await this.findAccountByChannelIdentifier(
      org.id,
      input.channel,
      identifier,
    );

    const uniformResponse = {
      sent: true,
      organizationId: org.id,
      organizationSlug: org.slug,
      channel: input.channel,
      purpose,
      destinationMasked: maskDestination(input.channel, identifier),
      expiresInSeconds: env.CUSTOMER_OTP_TTL_SECONDS,
    };

    if (!account) {
      return uniformResponse;
    }

    if (account.status === CustomerAccountStatus.SUSPENDED) {
      if (purpose === CustomerOtpPurpose.REGISTER_VERIFY) {
        throw new ForbiddenException("Customer portal account is suspended.");
      }
      return uniformResponse;
    }

    if (account.customer.status !== CustomerStatus.ACTIVE) {
      return uniformResponse;
    }

    if (
      purpose === CustomerOtpPurpose.REGISTER_VERIFY &&
      account.status === CustomerAccountStatus.ACTIVE &&
      ((input.channel === CustomerOtpChannel.EMAIL && account.emailVerified) ||
        (input.channel === CustomerOtpChannel.PHONE && account.phoneVerified))
    ) {
      return uniformResponse;
    }

    await this.createAndSendOtpChallenge({
      organizationId: org.id,
      organizationName: org.name,
      customerAccountId: account.id,
      channel: input.channel,
      identifier,
      purpose,
      ipAddress: input.ipAddress,
    });

    return uniformResponse;
  }

  async verifyOtpSignIn(
    input: VerifyOtpSignInInput,
  ): Promise<CustomerAuthSessionResult> {
    const org = await this.resolveOrganization(input);
    const identifier = normalizeIdentifierByChannel(input.channel, input.identifier);

    const account = await this.findAccountByChannelIdentifier(
      org.id,
      input.channel,
      identifier,
    );
    if (!account) {
      throw new UnauthorizedException("Invalid or expired verification code.");
    }

    const now = new Date();
    if (account.status === CustomerAccountStatus.SUSPENDED) {
      throw new ForbiddenException("Customer portal account is suspended.");
    }
    if (account.lockedUntil && account.lockedUntil > now) {
      throw new ForbiddenException(
        "Customer portal account is temporarily locked. Try again later.",
      );
    }
    if (account.customer.status !== CustomerStatus.ACTIVE) {
      throw new ForbiddenException("Linked customer profile is not active.");
    }

    const purposes: CustomerOtpPurpose[] = input.purpose
      ? [input.purpose]
      : [CustomerOtpPurpose.SIGN_IN, CustomerOtpPurpose.REGISTER_VERIFY];

    await this.consumeOtpChallenge({
      organizationId: org.id,
      channel: input.channel,
      identifier,
      purposes,
      code: input.code,
    });

    return this.finalizeVerifiedSignIn({
      org,
      accountId: account.id,
      verifiedChannel: input.channel,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      auditAction: "customer_auth.otp_signed_in",
    });
  }

  async loginWithPassword(
    input: LoginCustomerPasswordInput,
  ): Promise<CustomerAuthSessionResult> {
    const org = await this.resolveOrganization(input);
    const rawIdentifier =
      input.identifier?.trim() || input.email?.trim() || input.phone?.trim();
    if (!rawIdentifier) {
      throw new BadRequestException(
        "An email address, phone number, or identifier is required.",
      );
    }

    const channel =
      input.email || (!input.phone && rawIdentifier.includes("@"))
        ? CustomerOtpChannel.EMAIL
        : CustomerOtpChannel.PHONE;
    const normalized = normalizeIdentifierByChannel(channel, rawIdentifier);

    const account = await this.findAccountByChannelIdentifier(
      org.id,
      channel,
      normalized,
    );

    if (!account || !account.passwordHash) {
      verifyCustomerPassword(input.password, null);
      throw new UnauthorizedException("Invalid customer credentials.");
    }

    const now = new Date();
    if (account.status === CustomerAccountStatus.SUSPENDED) {
      throw new ForbiddenException("Customer portal account is suspended.");
    }
    if (account.lockedUntil && account.lockedUntil > now) {
      throw new ForbiddenException(
        "Customer portal account is temporarily locked due to failed sign-in attempts.",
      );
    }
    if (account.customer.status !== CustomerStatus.ACTIVE) {
      throw new ForbiddenException("Linked customer profile is not active.");
    }

    const passwordValid = verifyCustomerPassword(
      input.password,
      account.passwordHash,
    );
    if (!passwordValid) {
      const nextFailures = account.failedLoginAttempts + 1;
      const shouldLock = nextFailures >= MAX_FAILED_LOGINS;
      await this.prismaService.raw.customerAccount.update({
        where: { id: account.id },
        data: {
          failedLoginAttempts: nextFailures,
          ...(shouldLock
            ? { lockedUntil: new Date(now.getTime() + LOGIN_LOCK_DURATION_MS) }
            : {}),
        },
      });
      if (shouldLock) {
        await this.prismaService.raw.auditLog.create({
          data: {
            organizationId: org.id,
            action: "customer_auth.account_locked",
            resourceType: "CustomerAccount",
            resourceId: account.id,
            metadata: {
              failedLoginAttempts: nextFailures,
            } as Prisma.InputJsonValue,
            ipAddress: input.ipAddress ?? null,
          },
        });
      }
      throw new UnauthorizedException("Invalid customer credentials.");
    }

    const isChannelVerified =
      channel === CustomerOtpChannel.EMAIL
        ? account.emailVerified
        : account.phoneVerified;
    if (
      account.status === CustomerAccountStatus.PENDING_VERIFICATION ||
      !isChannelVerified
    ) {
      throw new ForbiddenException(
        "Account contact verification is required before password sign-in.",
      );
    }

    return this.finalizeVerifiedSignIn({
      org,
      accountId: account.id,
      verifiedChannel: null,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      auditAction: "customer_auth.password_signed_in",
    });
  }

  async forgotPassword(input: ForgotCustomerPasswordInput) {
    return this.requestOtp({
      ...input,
      purpose: CustomerOtpPurpose.PASSWORD_RESET,
    });
  }

  async resetPassword(input: ResetCustomerPasswordInput) {
    const org = await this.resolveOrganization(input);
    const identifier = normalizeIdentifierByChannel(input.channel, input.identifier);

    const account = await this.findAccountByChannelIdentifier(
      org.id,
      input.channel,
      identifier,
    );
    if (!account) {
      throw new BadRequestException("Invalid or expired password reset code.");
    }
    if (account.status === CustomerAccountStatus.SUSPENDED) {
      throw new ForbiddenException("Customer portal account is suspended.");
    }
    if (account.customer.status !== CustomerStatus.ACTIVE) {
      throw new ForbiddenException("Linked customer profile is not active.");
    }

    await this.consumeOtpChallenge({
      organizationId: org.id,
      channel: input.channel,
      identifier,
      purposes: [CustomerOtpPurpose.PASSWORD_RESET],
      code: input.code,
    });

    const newPasswordHash = hashCustomerPassword(input.newPassword);
    const now = new Date();

    await this.prismaService.raw.$transaction(async (tx) => {
      await tx.customerAccount.update({
        where: { id: account.id },
        data: {
          passwordHash: newPasswordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
          tokenVersion: { increment: 1 },
          ...(input.channel === CustomerOtpChannel.EMAIL
            ? { emailVerified: true }
            : { phoneVerified: true }),
          ...(account.status === CustomerAccountStatus.PENDING_VERIFICATION
            ? { status: CustomerAccountStatus.ACTIVE }
            : {}),
        },
      });

      await tx.customerSession.updateMany({
        where: {
          organizationId: org.id,
          customerAccountId: account.id,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revokedReason: "password_reset",
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: org.id,
          action: "customer_auth.password_reset",
          resourceType: "CustomerAccount",
          resourceId: account.id,
          metadata: { channel: input.channel } as Prisma.InputJsonValue,
          ipAddress: input.ipAddress ?? null,
        },
      });
    });

    return {
      reset: true,
      organizationId: org.id,
      accountId: account.id,
    };
  }

  async refreshSession(params: {
    rawRefreshToken: string;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<CustomerAuthSessionResult> {
    const trimmed = params.rawRefreshToken.trim();
    if (!trimmed) {
      throw new UnauthorizedException("Refresh token is required.");
    }

    const tokenHash = hashCustomerRefreshToken(trimmed);
    const existing = await this.prismaService.raw.customerSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: {
        organization: {
          select: { id: true, slug: true, name: true },
        },
        customerAccount: {
          include: {
            customer: {
              select: {
                id: true,
                code: true,
                name: true,
                companyName: true,
                type: true,
                status: true,
                currency: true,
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new UnauthorizedException("Invalid refresh token.");
    }

    const now = new Date();
    if (existing.revokedAt) {
      if (existing.revokedReason === "rotated") {
        await this.prismaService.raw.$transaction(async (tx) => {
          await tx.customerSession.updateMany({
            where: {
              organizationId: existing.organizationId,
              tokenFamilyId: existing.tokenFamilyId,
              revokedAt: null,
            },
            data: {
              revokedAt: now,
              revokedReason: "refresh_token_reuse_detected",
            },
          });

          await tx.auditLog.create({
            data: {
              organizationId: existing.organizationId,
              action: "customer_auth.refresh_reuse_detected",
              resourceType: "CustomerAccount",
              resourceId: existing.customerAccountId,
              metadata: {
                tokenFamilyId: existing.tokenFamilyId,
                reusedSessionId: existing.id,
              } as Prisma.InputJsonValue,
              ipAddress: params.ipAddress ?? null,
            },
          });
        });
      }
      throw new UnauthorizedException(
        "Refresh session has already been rotated or revoked. Please sign in again.",
      );
    }

    if (existing.expiresAt <= now) {
      throw new UnauthorizedException("Refresh session has expired.");
    }

    const account = existing.customerAccount;
    if (account.status !== CustomerAccountStatus.ACTIVE) {
      throw new ForbiddenException(
        `Customer portal account is ${account.status.toLowerCase()}.`,
      );
    }
    if (account.lockedUntil && account.lockedUntil > now) {
      throw new ForbiddenException("Customer portal account is temporarily locked.");
    }
    if (account.customer.status !== CustomerStatus.ACTIVE) {
      throw new ForbiddenException("Linked customer profile is not active.");
    }

    const env = getEnv();
    const refreshTtlSeconds = env.CUSTOMER_REFRESH_TOKEN_TTL_SECONDS;
    const newRefreshToken = generateCustomerRefreshToken();
    const newRefreshHash = hashCustomerRefreshToken(newRefreshToken);
    const newRefreshExpiresAt = new Date(now.getTime() + refreshTtlSeconds * 1000);

    const nextSession = await this.prismaService.raw.$transaction(async (tx) => {
      const revoked = await tx.customerSession.updateMany({
        where: {
          id: existing.id,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revokedReason: "rotated",
          lastUsedAt: now,
        },
      });

      if (revoked.count !== 1) {
        throw new UnauthorizedException("Concurrent refresh rotation conflict.");
      }

      return tx.customerSession.create({
        data: {
          organizationId: existing.organizationId,
          customerAccountId: account.id,
          customerId: account.customer.id,
          tokenFamilyId: existing.tokenFamilyId,
          refreshTokenHash: newRefreshHash,
          userAgent: params.userAgent ?? existing.userAgent,
          ipAddress: params.ipAddress ?? existing.ipAddress,
          expiresAt: newRefreshExpiresAt,
          lastUsedAt: now,
        },
      });
    });

    const jwt = signCustomerAccessJwt({
      customerAccountId: account.id,
      customerId: account.customer.id,
      organizationId: existing.organization.id,
      sessionId: nextSession.id,
      tokenVersion: account.tokenVersion,
    });

    return {
      tokenType: "Bearer",
      accessToken: jwt.token,
      expiresIn: jwt.expiresIn,
      expiresAt: jwt.expiresAt.toISOString(),
      refreshToken: newRefreshToken,
      refreshExpiresAt: newRefreshExpiresAt.toISOString(),
      refreshMaxAgeSeconds: refreshTtlSeconds,
      organization: existing.organization,
      account: {
        id: account.id,
        status: account.status,
        email: account.email,
        phone: account.phone,
        emailVerified: account.emailVerified,
        phoneVerified: account.phoneVerified,
        lastLoginAt: account.lastLoginAt
          ? account.lastLoginAt.toISOString()
          : null,
      },
      customer: {
        id: account.customer.id,
        code: account.customer.code,
        name: account.customer.name,
        companyName: account.customer.companyName,
        type: account.customer.type,
        currency: account.customer.currency,
      },
    };
  }

  async logout(params: {
    rawRefreshToken?: string | null;
    bearerToken?: string | null;
    ipAddress?: string;
  }) {
    const now = new Date();
    let revokedCount = 0;

    if (params.rawRefreshToken) {
      const hash = hashCustomerRefreshToken(params.rawRefreshToken);
      const res = await this.prismaService.raw.customerSession.updateMany({
        where: {
          refreshTokenHash: hash,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revokedReason: "logout",
        },
      });
      revokedCount += res.count;
    }

    if (params.bearerToken) {
      const claims = verifyCustomerAccessJwt(params.bearerToken);
      if (claims) {
        const res = await this.prismaService.raw.customerSession.updateMany({
          where: {
            id: claims.sid,
            organizationId: claims.orgId,
            customerAccountId: claims.sub,
            revokedAt: null,
          },
          data: {
            revokedAt: now,
            revokedReason: "logout",
          },
        });
        revokedCount += res.count;
      }
    }

    return {
      loggedOut: true,
      revokedSessions: revokedCount,
    };
  }

  async logoutAllSessions(
    customerAccountId: string,
    organizationId: string,
    ipAddress?: string,
  ) {
    const now = new Date();
    const revoked = await this.prismaService.raw.$transaction(async (tx) => {
      const result = await tx.customerSession.updateMany({
        where: {
          organizationId,
          customerAccountId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revokedReason: "logout_all",
        },
      });

      await tx.customerAccount.update({
        where: { id: customerAccountId },
        data: { tokenVersion: { increment: 1 } },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          action: "customer_auth.logout_all",
          resourceType: "CustomerAccount",
          resourceId: customerAccountId,
          metadata: { revokedSessions: result.count } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return result.count;
    });

    return {
      loggedOutAll: true,
      revokedSessions: revoked,
    };
  }

  async listActiveSessions(
    customerAccountId: string,
    organizationId: string,
    currentSessionId: string,
  ) {
    const now = new Date();
    const sessions = await this.prismaService.raw.customerSession.findMany({
      where: {
        organizationId,
        customerAccountId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        lastUsedAt: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: [{ lastUsedAt: "desc" }, { createdAt: "desc" }],
    });

    return {
      organizationId,
      customerAccountId,
      items: sessions.map((s) => ({
        ...s,
        isCurrent: s.id === currentSessionId,
      })),
    };
  }

  async revokeSessionById(
    customerAccountId: string,
    organizationId: string,
    sessionId: string,
  ) {
    const target = await this.prismaService.raw.customerSession.findFirst({
      where: {
        id: sessionId,
        organizationId,
        customerAccountId,
      },
    });
    if (!target) {
      throw new NotFoundException("Customer session was not found.");
    }

    if (!target.revokedAt) {
      await this.prismaService.raw.customerSession.update({
        where: { id: target.id },
        data: {
          revokedAt: new Date(),
          revokedReason: "user_revoked",
        },
      });
    }

    return {
      revoked: true,
      sessionId: target.id,
    };
  }

  async issueExchangeCode(params: {
    organizationId: string;
    organizationSlug: string;
    customerAccountId: string;
    customerId: string;
    sessionId: string;
    redirectTo: string;
    state?: string;
    ipAddress?: string;
  }): Promise<{
    code: string;
    expiresIn: number;
    redirectUrl: string;
    redirectOrigin: string;
  }> {
    const env = getEnv();
    const settings = await this.prismaService.raw.organizationSettings.findUnique({
      where: { organizationId: params.organizationId },
      select: { features: true },
    });

    const orgAllowedOrigins: string[] = [];
    const features =
      settings?.features && typeof settings.features === "object"
        ? (settings.features as Record<string, unknown>)
        : null;
    if (features) {
      const candidateArrays = [
        features.allowedStorefrontOrigins,
        features.ecommerceOrigins,
      ];
      for (const arr of candidateArrays) {
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (typeof item === "string") {
              try {
                orgAllowedOrigins.push(new URL(item.trim()).origin);
              } catch {
                // ignore malformed entry
              }
            }
          }
        }
      }
      if (typeof features.storefrontUrl === "string") {
        try {
          orgAllowedOrigins.push(new URL(features.storefrontUrl.trim()).origin);
        } catch {
          // ignore malformed entry
        }
      }
    }

    const extraAllowedOrigins = Array.from(
      new Set([
        ...env.CORS_ALLOWED_ORIGINS,
        ...env.CUSTOMER_ALLOWED_REDIRECT_ORIGINS,
        ...orgAllowedOrigins,
      ]),
    );

    const validated = validateCustomerRedirectUrl(
      params.redirectTo,
      extraAllowedOrigins,
    );
    if (!validated) {
      throw new BadRequestException(
        "Untrusted or invalid redirectTo URL for customer handoff.",
      );
    }

    const code = generateCustomerExchangeCode();
    const redisKey = `customer_exchange:${sha256Hex(code)}`;
    await this.redisService.setJson(
      redisKey,
      {
        customerAccountId: params.customerAccountId,
        customerId: params.customerId,
        organizationId: params.organizationId,
        organizationSlug: params.organizationSlug,
        sessionId: params.sessionId,
        redirectOrigin: validated.origin,
      },
      CUSTOMER_EXCHANGE_TTL_SECONDS,
    );

    const targetUrl = new URL(validated.normalizedUrl);
    targetUrl.searchParams.set("code", code);
    targetUrl.searchParams.set("org", params.organizationSlug);
    if (params.state && params.state.trim().length > 0) {
      targetUrl.searchParams.set("state", params.state.trim());
    }

    await this.prismaService.raw.auditLog.create({
      data: {
        organizationId: params.organizationId,
        action: "customer_auth.exchange_issued",
        resourceType: "CustomerAccount",
        resourceId: params.customerAccountId,
        metadata: {
          redirectOrigin: validated.origin,
          sessionId: params.sessionId,
        } as Prisma.InputJsonValue,
        ipAddress: params.ipAddress ?? null,
      },
    });

    return {
      code,
      expiresIn: CUSTOMER_EXCHANGE_TTL_SECONDS,
      redirectUrl: targetUrl.toString(),
      redirectOrigin: validated.origin,
    };
  }

  async redeemExchangeCode(params: {
    code: string;
    lookup: OrganizationLookupInput;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<CustomerAuthSessionResult> {
    const cleanCode = params.code.trim();
    if (!cleanCode) {
      throw new UnauthorizedException("Customer exchange code is required.");
    }

    const redisKey = `customer_exchange:${sha256Hex(cleanCode)}`;
    const redisWithConsume = this.redisService as unknown as {
      consumeJson?: <T>(k: string) => Promise<T | null>;
      getJson: <T>(k: string) => Promise<T | null>;
      del: (k: string) => Promise<void>;
    };

    interface StoredExchangePayload {
      customerAccountId: string;
      customerId: string;
      organizationId: string;
      organizationSlug: string;
      sessionId: string;
      redirectOrigin: string;
    }

    let payload: StoredExchangePayload | null = null;
    if (typeof redisWithConsume.consumeJson === "function") {
      payload = await redisWithConsume.consumeJson<StoredExchangePayload>(redisKey);
    } else {
      payload = await redisWithConsume.getJson<StoredExchangePayload>(redisKey);
      if (payload) {
        await redisWithConsume.del(redisKey);
      }
    }

    if (!payload) {
      throw new UnauthorizedException("Invalid or expired customer exchange code.");
    }

    const hasExplicitLookup = Boolean(
      params.lookup.organizationId ||
        params.lookup.organizationSlug ||
        params.lookup.headerOrganizationId ||
        params.lookup.headerOrganizationSlug ||
        params.lookup.hostOrganizationSlug,
    );

    const org = hasExplicitLookup
      ? await this.resolveOrganization(params.lookup)
      : await this.prismaService.raw.organization.findFirst({
          where: { id: payload.organizationId },
          select: { id: true, slug: true, name: true },
        });

    if (!org) {
      throw new NotFoundException("Target organization was not found.");
    }

    if (org.id !== payload.organizationId) {
      throw new ForbiddenException(
        "Customer exchange code does not belong to the requested organization.",
      );
    }

    const now = new Date();
    const sourceSession = await this.prismaService.raw.customerSession.findFirst({
      where: {
        id: payload.sessionId,
        organizationId: payload.organizationId,
        customerAccountId: payload.customerAccountId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: { id: true },
    });

    if (!sourceSession) {
      throw new UnauthorizedException("Customer source session is no longer active.");
    }

    const account = await this.prismaService.raw.customerAccount.findFirst({
      where: {
        id: payload.customerAccountId,
        organizationId: payload.organizationId,
      },
      include: {
        customer: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (!account || account.customer.id !== payload.customerId) {
      throw new UnauthorizedException("Customer portal account was not found.");
    }

    if (account.status !== CustomerAccountStatus.ACTIVE) {
      throw new ForbiddenException(
        `Customer portal account is ${account.status.toLowerCase()}.`,
      );
    }

    if (account.lockedUntil && account.lockedUntil > now) {
      throw new ForbiddenException("Customer portal account is temporarily locked.");
    }

    if (account.customer.status !== CustomerStatus.ACTIVE) {
      throw new ForbiddenException("Linked customer profile is not active.");
    }

    return this.finalizeVerifiedSignIn({
      org,
      accountId: account.id,
      verifiedChannel: null,
      userAgent: params.userAgent,
      ipAddress: params.ipAddress,
      auditAction: "customer_auth.exchange_redeemed",
    });
  }

  async createAndSendOtpChallenge(params: {
    organizationId: string;
    organizationName: string;
    customerAccountId: string | null;
    channel: CustomerOtpChannel;
    identifier: string;
    purpose: CustomerOtpPurpose;
    ipAddress?: string;
  }): Promise<{ id: string; expiresAt: Date }> {
    const env = getEnv();
    const now = new Date();
    const ttlSeconds = env.CUSTOMER_OTP_TTL_SECONDS;
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

    const latest = await this.prismaService.raw.customerOtpChallenge.findFirst({
      where: {
        organizationId: params.organizationId,
        channel: params.channel,
        identifier: params.identifier,
        purpose: params.purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });

    if (latest && now.getTime() - latest.createdAt.getTime() < OTP_COOLDOWN_MS) {
      throw new HttpException(
        "Please wait before requesting another verification code.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const challengeId = `otp_${randomUUID().replace(/-/g, "")}`;
    const code = generateNumericOtpCode();
    const codeHash = hashCustomerOtp(challengeId, params.identifier, code);

    await this.prismaService.raw.$transaction(async (tx) => {
      await tx.customerOtpChallenge.updateMany({
        where: {
          organizationId: params.organizationId,
          channel: params.channel,
          identifier: params.identifier,
          purpose: params.purpose,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      await tx.customerOtpChallenge.create({
        data: {
          id: challengeId,
          organizationId: params.organizationId,
          customerAccountId: params.customerAccountId,
          channel: params.channel,
          identifier: params.identifier,
          purpose: params.purpose,
          codeHash,
          expiresAt,
          ipAddress: params.ipAddress ?? null,
        },
      });
    });

    await this.dispatchOtpMessage({
      organizationId: params.organizationId,
      organizationName: params.organizationName,
      channel: params.channel,
      identifier: params.identifier,
      purpose: params.purpose,
      code,
      expiresInMinutes: Math.max(1, Math.round(ttlSeconds / 60)),
    });

    return { id: challengeId, expiresAt };
  }

  async consumeOtpChallenge(params: {
    organizationId: string;
    channel: CustomerOtpChannel;
    identifier: string;
    purposes: CustomerOtpPurpose[];
    code: string;
    challengeId?: string;
  }) {
    const now = new Date();
    const challenge = await this.prismaService.raw.customerOtpChallenge.findFirst(
      {
        where: {
          organizationId: params.organizationId,
          ...(params.challengeId ? { id: params.challengeId } : {}),
          channel: params.channel,
          identifier: params.identifier,
          purpose: { in: params.purposes },
          consumedAt: null,
          expiresAt: { gt: now },
        },
        orderBy: { createdAt: "desc" },
      },
    );

    if (!challenge) {
      throw new UnauthorizedException("Invalid or expired verification code.");
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      await this.prismaService.raw.customerOtpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: now },
      });
      throw new UnauthorizedException(
        "Verification code has exceeded maximum attempts. Request a new code.",
      );
    }

    const valid = verifyCustomerOtpHash(
      challenge.id,
      challenge.identifier,
      params.code,
      challenge.codeHash,
    );

    if (!valid) {
      const nextAttempts = challenge.attempts + 1;
      await this.prismaService.raw.customerOtpChallenge.update({
        where: { id: challenge.id },
        data: {
          attempts: nextAttempts,
          ...(nextAttempts >= challenge.maxAttempts ? { consumedAt: now } : {}),
        },
      });
      throw new UnauthorizedException("Invalid verification code.");
    }

    await this.prismaService.raw.customerOtpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    });

    return challenge;
  }

  private async dispatchOtpMessage(params: {
    organizationId: string;
    organizationName: string;
    channel: CustomerOtpChannel;
    identifier: string;
    purpose: CustomerOtpPurpose;
    code: string;
    expiresInMinutes: number;
  }) {
    if (params.channel === CustomerOtpChannel.EMAIL) {
      await this.emailService.sendEmailOtp({
        to: params.identifier,
        otp: params.code,
        type: mapOtpPurposeToEmailType(params.purpose),
        expiresInMinutes: params.expiresInMinutes,
      });
      return;
    }

    try {
      const ctx = await this.crmConnectionService.resolveActiveConnection(
        params.organizationId,
      );
      await this.customerMatesClient.sendCommunication(ctx, {
        channel: "SMS",
        to: params.identifier,
        message: `${params.organizationName}: Your verification code is ${params.code}. Expires in ${params.expiresInMinutes} minutes.`,
        metadata: {
          purpose: params.purpose,
          source: "customer_auth",
        },
      });
      return;
    } catch {
      this.logger.log(
        `[DEV PHONE OTP FALLBACK] Org=${params.organizationId} | To=${maskDestination(
          "PHONE",
          params.identifier,
        )} | Purpose=${params.purpose} | Expires=${params.expiresInMinutes}m`,
      );
    }
  }

  private async findAccountByChannelIdentifier(
    organizationId: string,
    channel: CustomerOtpChannel,
    identifier: string,
  ) {
    return this.prismaService.raw.customerAccount.findFirst({
      where: {
        organizationId,
        ...(channel === CustomerOtpChannel.EMAIL
          ? { email: identifier }
          : { phone: identifier }),
      },
      include: {
        customer: {
          select: {
            id: true,
            code: true,
            name: true,
            companyName: true,
            type: true,
            status: true,
            currency: true,
          },
        },
      },
    });
  }

  private async finalizeVerifiedSignIn(params: {
    org: { id: string; slug: string; name: string };
    accountId: string;
    verifiedChannel: CustomerOtpChannel | null;
    userAgent?: string;
    ipAddress?: string;
    auditAction: string;
  }): Promise<CustomerAuthSessionResult> {
    const env = getEnv();
    const now = new Date();
    const refreshTtlSeconds = env.CUSTOMER_REFRESH_TOKEN_TTL_SECONDS;
    const rawRefreshToken = generateCustomerRefreshToken();
    const refreshTokenHash = hashCustomerRefreshToken(rawRefreshToken);
    const refreshExpiresAt = new Date(now.getTime() + refreshTtlSeconds * 1000);
    const tokenFamilyId = `cfam_${randomUUID().replace(/-/g, "")}`;

    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const account = await tx.customerAccount.update({
        where: { id: params.accountId },
        data: {
          status: CustomerAccountStatus.ACTIVE,
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
          lastLoginIp: params.ipAddress ?? null,
          ...(params.verifiedChannel === CustomerOtpChannel.EMAIL
            ? { emailVerified: true }
            : {}),
          ...(params.verifiedChannel === CustomerOtpChannel.PHONE
            ? { phoneVerified: true }
            : {}),
        },
        include: {
          customer: {
            select: {
              id: true,
              code: true,
              name: true,
              companyName: true,
              type: true,
              currency: true,
            },
          },
        },
      });

      const session = await tx.customerSession.create({
        data: {
          organizationId: params.org.id,
          customerAccountId: account.id,
          customerId: account.customer.id,
          tokenFamilyId,
          refreshTokenHash,
          userAgent: params.userAgent ?? null,
          ipAddress: params.ipAddress ?? null,
          expiresAt: refreshExpiresAt,
          lastUsedAt: now,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: params.org.id,
          action: params.auditAction,
          resourceType: "CustomerAccount",
          resourceId: account.id,
          metadata: {
            customerId: account.customer.id,
            sessionId: session.id,
          } as Prisma.InputJsonValue,
          ipAddress: params.ipAddress ?? null,
        },
      });

      return { account, session };
    });

    const jwt = signCustomerAccessJwt({
      customerAccountId: result.account.id,
      customerId: result.account.customer.id,
      organizationId: params.org.id,
      sessionId: result.session.id,
      tokenVersion: result.account.tokenVersion,
    });

    this.analyticsService.captureDomainEvent({
      event: params.auditAction,
      distinctId: `customer:${result.account.customer.id}`,
      organizationId: params.org.id,
      properties: {
        customerAccountId: result.account.id,
        customerId: result.account.customer.id,
      },
    });

    return {
      tokenType: "Bearer",
      accessToken: jwt.token,
      expiresIn: jwt.expiresIn,
      expiresAt: jwt.expiresAt.toISOString(),
      refreshToken: rawRefreshToken,
      refreshExpiresAt: refreshExpiresAt.toISOString(),
      refreshMaxAgeSeconds: refreshTtlSeconds,
      organization: params.org,
      account: {
        id: result.account.id,
        status: result.account.status,
        email: result.account.email,
        phone: result.account.phone,
        emailVerified: result.account.emailVerified,
        phoneVerified: result.account.phoneVerified,
        lastLoginAt: result.account.lastLoginAt
          ? result.account.lastLoginAt.toISOString()
          : null,
      },
      customer: result.account.customer,
    };
  }
}
