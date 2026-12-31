import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { getEnv } from "../config/env.js";
import { PrismaService } from "../database/prisma.service.js";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
  type OrganizationScopedRequest,
} from "../organizations/organization.decorators.js";
import { resolvePublicOAuthIssuer } from "./oauth-issuer.util.js";
import { OAuthProviderService } from "./oauth-provider.service.js";
import { isValidOrganizationRole } from "./permissions.js";

const authorizeSchema = z.object({
  responseType: z.enum(["code"]).optional(),
  response_type: z.enum(["code"]).optional(),
  clientId: z.string().trim().min(1).optional(),
  client_id: z.string().trim().min(1).optional(),
  redirectUri: z.string().trim().min(1).optional(),
  redirect_uri: z.string().trim().min(1).optional(),
  scope: z.string().trim().optional(),
  state: z.string().trim().max(4096).optional(),
  resource: z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    z.string().trim().url().optional(),
  ),
  codeChallenge: z.string().trim().min(43).max(128).optional(),
  code_challenge: z.string().trim().min(43).max(128).optional(),
  codeChallengeMethod: z.enum(["S256"]).optional(),
  code_challenge_method: z.enum(["S256"]).optional(),
  nonce: z.string().trim().max(200).optional(),
  deviceIdentifier: z.string().trim().max(160).optional(),
  device_identifier: z.string().trim().max(160).optional(),
  deviceName: z.string().trim().max(120).optional(),
  device_name: z.string().trim().max(120).optional(),
  deviceOsVersion: z.string().trim().max(64).optional(),
  device_os_version: z.string().trim().max(64).optional(),
  deviceAppVersion: z.string().trim().max(64).optional(),
  device_app_version: z.string().trim().max(64).optional(),
  organizationId: z.string().trim().min(1).optional(),
  organization_id: z.string().trim().min(1).optional(),
  responseMode: z.enum(["json", "redirect"]).optional(),
});

const verifyDeviceCodeSchema = z.object({
  userCode: z.string().trim().min(4).max(32).optional(),
  user_code: z.string().trim().min(4).max(32).optional(),
  decision: z.enum(["APPROVE", "DENY"]).default("APPROVE"),
  locationId: z.string().trim().min(1).optional(),
  deviceName: z.string().trim().min(1).max(120).optional(),
});

@Controller()
export class OAuthProviderController {
  constructor(
    @Inject(OAuthProviderService)
    private readonly oauthProviderService: OAuthProviderService,
    @Inject(PrismaService)
    private readonly prismaService: PrismaService,
  ) {}

  @Get(".well-known/openid-configuration")
  @AllowAnonymous()
  getOpenIdConfig(@Req() req: FastifyRequest) {
    return this.oauthProviderService.getOpenIdConfiguration(
      resolvePublicOAuthIssuer(req),
    );
  }

  @Get(".well-known/oauth-authorization-server")
  @AllowAnonymous()
  getOAuthServerMetadata(@Req() req: FastifyRequest) {
    return this.oauthProviderService.getOpenIdConfiguration(
      resolvePublicOAuthIssuer(req),
    );
  }

  @Get(".well-known/oauth-protected-resource")
  @AllowAnonymous()
  getProtectedResourceMetadata(@Req() req: FastifyRequest) {
    return this.oauthProviderService.getProtectedResourceMetadata(
      undefined,
      resolvePublicOAuthIssuer(req),
    );
  }

  @Get(".well-known/oauth-protected-resource/*")
  @AllowAnonymous()
  getSubpathProtectedResourceMetadata(@Req() req: FastifyRequest) {
    const cleanPath = (req.url.split("?")[0] ?? "").replace(
      /^\/?\.well-known\/oauth-protected-resource\/?/,
      "",
    );
    return this.oauthProviderService.getProtectedResourceMetadata(
      cleanPath,
      resolvePublicOAuthIssuer(req),
    );
  }

  @Get(".well-known/jwks.json")
  @AllowAnonymous()
  async getJwks() {
    return this.oauthProviderService.getJwks();
  }

  @Post("api/v1/oauth/register")
  @AllowAnonymous()
  @HttpCode(201)
  async registerDynamicClient(
    @Body() body: Record<string, unknown>,
    @Req() req: FastifyRequest,
  ) {
    const rawOrgHeader =
      req.headers["x-organization-id"] ?? req.headers["x-organization-slug"];
    const headerOrg = Array.isArray(rawOrgHeader)
      ? rawOrgHeader[0]?.trim()
      : typeof rawOrgHeader === "string"
        ? rawOrgHeader.trim()
        : "";
    const bodyOrg =
      typeof body?.organization_id === "string" && body.organization_id.trim()
        ? body.organization_id.trim()
        : typeof body?.organization_slug === "string" && body.organization_slug.trim()
          ? body.organization_slug.trim()
          : "";
    return this.oauthProviderService.registerDynamicClient(
      body ?? {},
      headerOrg || bodyOrg || null,
    );
  }

  @Get("api/v1/oauth/authorize/preview")
  async authorizePreview(
    @Req() req: OrganizationScopedRequest,
    @Query() query: unknown,
  ) {
    if (!req.session?.user?.id) {
      throw new UnauthorizedException("Authentication required.");
    }
    if (req.authContext?.isServicePrincipal) {
      throw new ForbiddenException(
        "Service principals cannot preview interactive PKCE consent flows.",
      );
    }

    const dbUser = await this.prismaService.raw.user.findUnique({
      where: { id: req.session.user.id },
      select: { emailVerified: true },
    });
    const isVerified = dbUser?.emailVerified ?? req.session.user.emailVerified;
    if (isVerified === false) {
      throw new ForbiddenException(
        "Email verification is required before authorizing applications.",
      );
    }

    const parsed = authorizeSchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid OAuth2 authorization preview request.",
        issues: parsed.error.issues,
      });
    }

    const d = parsed.data;
    const clientId = d.clientId ?? d.client_id;
    const redirectUri = d.redirectUri ?? d.redirect_uri;
    const codeChallenge = d.codeChallenge ?? d.code_challenge;
    const codeChallengeMethod =
      d.codeChallengeMethod ?? d.code_challenge_method ?? "S256";

    if (!clientId || !redirectUri) {
      throw new BadRequestException("client_id and redirect_uri are required.");
    }

    return this.oauthProviderService.previewAuthorizationRequest(
      {
        userId: req.session.user.id,
        organizationId:
          req.authContext?.organizationId ??
          req.session.session?.activeOrganizationId ??
          null,
        isServicePrincipal: false,
      },
      {
        clientId,
        redirectUri,
        organizationId: d.organizationId ?? d.organization_id,
        scope: d.scope,
        state: d.state,
        resource: d.resource,
        codeChallenge,
        codeChallengeMethod,
      },
      resolvePublicOAuthIssuer(req),
    );
  }

  @Get("api/v1/oauth/authorize")
  @AllowAnonymous()
  async authorizeGet(
    @Req() req: OrganizationScopedRequest,
    @Query() query: unknown,
    @Res() reply: FastifyReply,
  ) {
    const acceptHeader = String(req.headers.accept ?? "").toLowerCase();
    const hasBearerHeader = typeof req.headers.authorization === "string";
    const queryObj =
      query && typeof query === "object" ? (query as Record<string, unknown>) : {};
    const explicitResponseMode =
      queryObj.responseMode === "json" || queryObj.responseMode === "redirect";

    if (
      acceptHeader.includes("text/html") &&
      !hasBearerHeader &&
      !explicitResponseMode
    ) {
      const env = getEnv();
      const portalBase = (
        env.AUTH_PORTAL_URL ||
        env.APP_URL ||
        env.BETTER_AUTH_URL
      ).replace(/\/+$/, "");
      const rawQuery = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
      reply.redirect(`${portalBase}/oauth/consent${rawQuery}`, 302);
      return;
    }

    if (!req.session?.user?.id) {
      throw new UnauthorizedException("Authentication required.");
    }
    if (req.authContext?.isServicePrincipal) {
      throw new ForbiddenException(
        "Service principals cannot initiate interactive OAuth2 authorization code flows.",
      );
    }

    const orgId =
      req.authContext?.organizationId ??
      req.session.session?.activeOrganizationId ??
      null;
    if (!orgId) {
      throw new BadRequestException("No active organization selected.");
    }

    const membership = await this.prismaService.raw.member.findFirst({
      where: {
        organizationId: orgId,
        userId: req.session.user.id,
      },
      select: {
        id: true,
        role: true,
        user: {
          select: {
            emailVerified: true,
          },
        },
      },
    });
    if (!membership) {
      throw new ForbiddenException("You are not a member of the active organization.");
    }
    const isVerified = membership.user?.emailVerified ?? req.session.user.emailVerified;
    if (isVerified === false) {
      throw new ForbiddenException(
        "Email verification is required before authorizing applications.",
      );
    }

    const roleName = isValidOrganizationRole(membership.role)
      ? membership.role
      : "member";

    const tenant: AuthenticatedOrganization = {
      organizationId: orgId,
      memberId: membership.id,
      userId: req.session.user.id,
      role: roleName,
      authMethod: req.authContext?.authMethod ?? "COOKIE_SESSION",
      grantedScopes: req.authContext?.grantedScopes,
      deviceId: req.authContext?.deviceId ?? null,
      clientId: req.authContext?.clientId,
      oauthClientId: req.authContext?.oauthClientId,
      isServicePrincipal: req.authContext?.isServicePrincipal ?? false,
    };

    return this.handleAuthorize(
      tenant,
      query,
      reply,
      "redirect",
      resolvePublicOAuthIssuer(req),
    );
  }

  @Post("api/v1/oauth/authorize")
  @RequireActiveOrganization()
  async authorizePost(
    @Req() req: FastifyRequest,
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Res() reply: FastifyReply,
  ) {
    return this.handleAuthorize(
      tenant,
      body,
      reply,
      "json",
      resolvePublicOAuthIssuer(req),
    );
  }

  private async handleAuthorize(
    tenant: AuthenticatedOrganization,
    rawInput: unknown,
    reply: FastifyReply,
    defaultResponseMode: "json" | "redirect",
    issuerOverride?: string,
  ) {
    const parsed = authorizeSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid OAuth2 authorization request.",
        issues: parsed.error.issues,
      });
    }

    const d = parsed.data;
    const clientId = d.clientId ?? d.client_id;
    const redirectUri = d.redirectUri ?? d.redirect_uri;
    const codeChallenge = d.codeChallenge ?? d.code_challenge;
    const codeChallengeMethod = d.codeChallengeMethod ?? d.code_challenge_method ?? "S256";
    const responseMode = d.responseMode ?? defaultResponseMode;

    if (!clientId || !redirectUri || !codeChallenge) {
      throw new BadRequestException(
        "client_id, redirect_uri, and S256 code_challenge are required.",
      );
    }

    const result = await this.oauthProviderService.authorizePkce(
      tenant,
      {
        clientId,
        redirectUri,
        scope: d.scope,
        state: d.state,
        resource: d.resource,
        codeChallenge,
        codeChallengeMethod,
        nonce: d.nonce,
        deviceIdentifier: d.deviceIdentifier ?? d.device_identifier,
        deviceName: d.deviceName ?? d.device_name,
        deviceOsVersion: d.deviceOsVersion ?? d.device_os_version,
        deviceAppVersion: d.deviceAppVersion ?? d.device_app_version,
      },
      issuerOverride,
    );

    if (responseMode === "redirect") {
      reply.redirect(result.redirectTo, 302);
      return;
    }

    reply.status(defaultResponseMode === "json" ? 201 : 200).send(result);
  }

  @Post("api/v1/oauth/device/code")
  @AllowAnonymous()
  @HttpCode(200)
  async requestDeviceCode(
    @Body() body: Record<string, unknown>,
    @Req() req: FastifyRequest,
  ) {
    return this.oauthProviderService.requestDeviceCode(
      body ?? {},
      req.headers.authorization,
      req.ip,
      resolvePublicOAuthIssuer(req),
    );
  }

  @Post("api/v1/oauth/device/verify")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["approve"] })
  async verifyDeviceCode(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = verifyDeviceCodeSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid device verification payload.",
        issues: parsed.error.issues,
      });
    }
    const userCode = parsed.data.userCode ?? parsed.data.user_code;
    if (!userCode) {
      throw new BadRequestException("userCode (or user_code) is required.");
    }
    return this.oauthProviderService.verifyDeviceCode(tenant, {
      userCode,
      decision: parsed.data.decision,
      locationId: parsed.data.locationId,
      deviceName: parsed.data.deviceName,
    });
  }

  @Post("api/v1/oauth/token")
  @AllowAnonymous()
  @HttpCode(200)
  async exchangeToken(
    @Body() body: Record<string, unknown>,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    reply.header("Cache-Control", "no-store");
    reply.header("Pragma", "no-cache");
    return this.oauthProviderService.exchangeToken(
      body ?? {},
      req.headers.authorization,
      req.ip,
      resolvePublicOAuthIssuer(req),
    );
  }

  @Post("api/v1/oauth/introspect")
  @AllowAnonymous()
  @HttpCode(200)
  async introspectToken(
    @Body() body: Record<string, unknown>,
    @Req() req: FastifyRequest,
  ) {
    return this.oauthProviderService.introspectToken(
      body ?? {},
      req.headers.authorization,
      req.ip,
      resolvePublicOAuthIssuer(req),
    );
  }

  @Post("api/v1/oauth/revoke")
  @AllowAnonymous()
  @HttpCode(200)
  async revokeToken(
    @Body() body: Record<string, unknown>,
    @Req() req: FastifyRequest,
  ) {
    return this.oauthProviderService.revokeToken(
      body ?? {},
      req.headers.authorization,
      req.ip,
      resolvePublicOAuthIssuer(req),
    );
  }
}
