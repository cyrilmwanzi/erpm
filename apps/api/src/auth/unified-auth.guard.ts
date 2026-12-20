import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  OnModuleDestroy,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthService } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { FastifyRequest } from "fastify";
import { getEnv } from "../config/env.js";
import {
  extractTenantAppSlugFromHost,
  isAllowedCustomerAuthOrigin,
  isAllowedTenantAppOrigin,
  isValidTenantSlug,
} from "../customer-auth/customer-auth.utils.js";
import { PrismaService } from "../database/prisma.service.js";
import { DevicesService } from "../devices/devices.service.js";
import { CUSTOMER_ROUTE_KEY } from "../customer-auth/customer-auth.decorators.js";
import type { OrganizationScopedRequest } from "../organizations/organization.decorators.js";
import { auth, closeAuthConnections } from "./auth.config.js";
import { resolvePublicOAuthIssuer } from "./oauth-issuer.util.js";
import { OAuthProviderService } from "./oauth-provider.service.js";
import { PatService } from "./pat.service.js";
import { isOriginAllowedByTrustedEnv } from "./trusted-origins.utils.js";

export type AuthMethodType =
  | "COOKIE_SESSION"
  | "BEARER_SESSION"
  | "PAT"
  | "OAUTH2_ACCESS_TOKEN"
  | "DEVICE_CREDENTIAL";

function extractBearerOrApiKey(req: FastifyRequest): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) {
      return token;
    }
  }
  const apiKeyHeader = req.headers["x-api-key"];
  if (typeof apiKeyHeader === "string" && apiKeyHeader.trim().length > 0) {
    return apiKeyHeader.trim();
  }
  return null;
}

function extractRequestedOrganizationId(req: FastifyRequest): string | null {
  const raw = req.headers["x-organization-id"];
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(raw) && raw.length > 0) {
    const first = raw[0]?.trim();
    return first && first.length > 0 ? first : null;
  }
  return null;
}

function extractRequestedOrganizationSlug(req: FastifyRequest): string | null {
  const raw = req.headers["x-organization-slug"];
  const headerVal = Array.isArray(raw) ? raw[0] : raw;
  if (typeof headerVal === "string" && headerVal.trim().length > 0) {
    const clean = headerVal.trim().toLowerCase();
    if (!isValidTenantSlug(clean)) {
      throw new ForbiddenException("Invalid or reserved organization slug.");
    }
    return clean;
  }

  return (
    extractTenantAppSlugFromHost(req.headers["x-forwarded-host"] ?? req.headers.host) ??
    extractTenantAppSlugFromHost(req.headers.origin)
  );
}

function isCookieStateChangingMethod(method: string | undefined): boolean {
  const upper = (method ?? "GET").toUpperCase();
  return upper === "POST" || upper === "PUT" || upper === "PATCH" || upper === "DELETE";
}

function assertTrustedCookieRequestOrigin(req: FastifyRequest): void {
  if (!isCookieStateChangingMethod(req.method)) {
    return;
  }
  const rawOrigin = Array.isArray(req.headers.origin)
    ? req.headers.origin[0]
    : req.headers.origin;
  const secFetchSite = Array.isArray(req.headers["sec-fetch-site"])
    ? req.headers["sec-fetch-site"][0]
    : req.headers["sec-fetch-site"];
  const requestedWith = Array.isArray(req.headers["x-requested-with"])
    ? req.headers["x-requested-with"][0]
    : req.headers["x-requested-with"];

  if (secFetchSite === "cross-site" && !requestedWith) {
    throw new ForbiddenException("Cross-site cookie mutation requires explicit CSRF verification.");
  }

  if (!rawOrigin || rawOrigin.trim().length === 0) {
    return;
  }

  const origin = rawOrigin.trim();
  const forwardedHostRaw = req.headers["x-forwarded-host"] ?? req.headers.host;
  const forwardedHost = Array.isArray(forwardedHostRaw)
    ? forwardedHostRaw[0]?.split(",")[0]?.trim().toLowerCase()
    : forwardedHostRaw?.split(",")[0]?.trim().toLowerCase();

  try {
    const parsedOrigin = new URL(origin);
    if (forwardedHost && parsedOrigin.host.toLowerCase() === forwardedHost) {
      return;
    }
  } catch {
    throw new ForbiddenException("Invalid Origin header on cookie-authenticated request.");
  }

  const env = getEnv();
  if (
    isOriginAllowedByTrustedEnv(origin, env) ||
    isAllowedTenantAppOrigin(origin) ||
    isAllowedCustomerAuthOrigin(origin)
  ) {
    return;
  }

  throw new ForbiddenException("Untrusted Origin for cookie-authenticated request.");
}

function extractDeviceCheckInToken(req: FastifyRequest): string | null {
  const raw = req.headers["x-device-checkin-token"];
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(raw) && raw.length > 0) {
    const first = raw[0]?.trim();
    return first && first.length > 0 ? first : null;
  }
  return null;
}

function buildBearerOnlyHeaders(req: FastifyRequest): Headers {
  const headers = fromNodeHeaders(req.headers);
  headers.delete("cookie");
  return headers;
}

@Injectable()
export class UnifiedAuthGuard implements CanActivate, OnModuleDestroy {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PatService) private readonly patService: PatService,
    @Inject(OAuthProviderService)
    private readonly oauthProviderService: OAuthProviderService,
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Optional()
    @Inject(DevicesService)
    private readonly devicesService?: DevicesService,
    @Optional()
    @Inject(AuthService)
    private readonly authService?: AuthService<typeof auth>,
  ) {}

  private async findOrganizationIdBySlug(slug: string): Promise<string | null> {
    const orgDelegate = (
      this.prismaService.raw as unknown as {
        organization?: {
          findUnique?: (args: {
            where: { slug: string };
            select: { id: true };
          }) => Promise<{ id: string } | null>;
        };
      }
    )?.organization;
    if (typeof orgDelegate?.findUnique !== "function") {
      return null;
    }
    const org = await orgDelegate.findUnique({
      where: { slug },
      select: { id: true },
    });
    return org?.id ?? null;
  }

  async onModuleDestroy(): Promise<void> {
    await closeAuthConnections();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isCustomerRoute = this.reflector.getAllAndOverride<boolean>(CUSTOMER_ROUTE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isCustomerRoute) {
      return true;
    }

    const request = context.switchToHttp().getRequest<OrganizationScopedRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>("PUBLIC", [
      context.getHandler(),
      context.getClass(),
    ]);
    const isOptional = this.reflector.getAllAndOverride<boolean>("OPTIONAL", [
      context.getHandler(),
      context.getClass(),
    ]);

    const bearer = extractBearerOrApiKey(request);
    const requestedOrgId = extractRequestedOrganizationId(request);
    const requestedOrgSlug = extractRequestedOrganizationSlug(request);
    const checkInToken = extractDeviceCheckInToken(request);

    const resolvedSlugOrgId = requestedOrgSlug
      ? await this.findOrganizationIdBySlug(requestedOrgSlug)
      : null;

    if (bearer) {
      if (bearer.startsWith("scace_dev_")) {
        const device = this.devicesService
          ? await this.devicesService.verifyDeviceCredential(bearer, request.ip)
          : null;
        if (device) {
          if (requestedOrgId && requestedOrgId !== device.organizationId) {
            throw new ForbiddenException(
              "Device credential is not authorized for the requested organization.",
            );
          }
          if (requestedOrgSlug && resolvedSlugOrgId !== device.organizationId) {
            throw new ForbiddenException(
              "Device credential is not authorized for the requested organization slug.",
            );
          }

          if (checkInToken) {
            const operator = await this.devicesService!.resolveActiveCheckInSession(
              device.deviceId,
              checkInToken,
            );
            if (!operator) {
              throw new UnauthorizedException(
                "Invalid, expired, or checked-out device operator check-in session.",
              );
            }
            request.session = {
              user: {
                id: operator.userId,
                email: operator.userEmail,
                name: operator.userName,
                emailVerified: operator.emailVerified,
              },
              session: {
                id: `dchk:${operator.sessionId}`,
                activeOrganizationId: device.organizationId,
              },
            };
            request.authContext = {
              authMethod: "DEVICE_CREDENTIAL",
              organizationId: device.organizationId,
              grantedScopes:
                device.allowedScopes.length > 0 ? device.allowedScopes : undefined,
              deviceId: device.deviceId,
              deviceLocationId: device.locationId,
              deviceWorkCenterId: device.workCenterId,
              checkedInStaffId: operator.staffId,
              checkInSessionId: operator.sessionId,
              deviceRequiresUserCheckIn: device.requireUserCheckIn,
              principalType: "DEVICE_TERMINAL",
              isServicePrincipal: false,
            };
            (request as unknown as { user?: unknown }).user = request.session.user;
            return true;
          }

          request.session = {
            user: {
              id: `device:${device.deviceId}`,
              email: `${device.deviceCode ?? device.deviceId}@device.scace.local`,
              name: device.name,
              emailVerified: true,
            },
            session: {
              id: `device:${device.deviceId}`,
              activeOrganizationId: device.organizationId,
            },
          };
          request.authContext = {
            authMethod: "DEVICE_CREDENTIAL",
            organizationId: device.organizationId,
            grantedScopes:
              device.allowedScopes.length > 0 ? device.allowedScopes : undefined,
            deviceId: device.deviceId,
            deviceLocationId: device.locationId,
            deviceWorkCenterId: device.workCenterId,
            deviceRequiresUserCheckIn: device.requireUserCheckIn,
            principalType: "DEVICE_TERMINAL",
            serviceRole: "member",
            isServicePrincipal: true,
          };
          (request as unknown as { user?: unknown }).user = request.session.user;
          return true;
        }
        if (!isPublic && !isOptional) {
          throw new UnauthorizedException(
            "Invalid, suspended, or revoked device credential.",
          );
        }
        return true;
      }

      if (bearer.startsWith("scace_pat_")) {
        const pat = await this.patService.verifyToken(bearer, request.ip);
        if (pat) {
          if (requestedOrgId && requestedOrgId !== pat.organizationId) {
            throw new ForbiddenException(
              "Personal Access Token is not authorized for the requested organization.",
            );
          }
          if (requestedOrgSlug && resolvedSlugOrgId !== pat.organizationId) {
            throw new ForbiddenException(
              "Personal Access Token is not authorized for the requested organization slug.",
            );
          }
          request.session = {
            user: {
              id: pat.userId,
              email: pat.userEmail,
              name: pat.userName,
              emailVerified: true,
            },
            session: {
              id: `pat:${pat.patId}`,
              activeOrganizationId: pat.organizationId,
            },
          };
          request.authContext = {
            authMethod: "PAT",
            organizationId: pat.organizationId,
            grantedScopes: pat.scopes,
            patId: pat.patId,
            isServicePrincipal: false,
          };
          (request as unknown as { user?: unknown }).user = request.session.user;
          return true;
        }
        if (!isPublic && !isOptional) {
          throw new UnauthorizedException("Invalid, expired, or revoked Personal Access Token.");
        }
        return true;
      }

      if (bearer.split(".").length === 3) {
        const oauthToken = await this.oauthProviderService.verifyAccessToken(
          bearer,
          request.ip,
          resolvePublicOAuthIssuer(request),
        );
        if (oauthToken) {
          if (requestedOrgId && requestedOrgId !== oauthToken.organizationId) {
            throw new ForbiddenException(
              "OAuth2 access token is not authorized for the requested organization.",
            );
          }
          if (requestedOrgSlug && resolvedSlugOrgId !== oauthToken.organizationId) {
            throw new ForbiddenException(
              "OAuth2 access token is not authorized for the requested organization slug.",
            );
          }
          if (oauthToken.deviceId && checkInToken && this.devicesService) {
            const operator = await this.devicesService.resolveActiveCheckInSession(
              oauthToken.deviceId,
              checkInToken,
            );
            if (!operator) {
              throw new UnauthorizedException(
                "Invalid, expired, or checked-out device operator check-in session.",
              );
            }
            request.session = {
              user: {
                id: operator.userId,
                email: operator.userEmail,
                name: operator.userName,
                emailVerified: operator.emailVerified,
              },
              session: {
                id: `oauth:${oauthToken.jti || oauthToken.oauthClientId}:dchk:${operator.sessionId}`,
                activeOrganizationId: oauthToken.organizationId,
              },
            };
            request.authContext = {
              authMethod: "OAUTH2_ACCESS_TOKEN",
              organizationId: oauthToken.organizationId,
              grantedScopes: oauthToken.scopes,
              oauthClientId: oauthToken.oauthClientId,
              clientId: oauthToken.clientId,
              deviceId: oauthToken.deviceId,
              deviceLocationId: operator.locationId ?? oauthToken.locationId ?? null,
              deviceWorkCenterId: oauthToken.workCenterId ?? null,
              deviceRequiresUserCheckIn: oauthToken.requireUserCheckIn,
              checkedInStaffId: operator.staffId,
              checkInSessionId: operator.sessionId,
              principalType: oauthToken.principalType,
              isServicePrincipal: false,
            };
            (request as unknown as { user?: unknown }).user = request.session.user;
            return true;
          }

          const isServicePrincipal = oauthToken.principalType !== "USER";
          request.session = {
            user: {
              id: oauthToken.userId,
              email: oauthToken.userEmail ?? `${oauthToken.clientId}@service.scace.local`,
              name: oauthToken.userName ?? `Service (${oauthToken.clientId})`,
              emailVerified: true,
            },
            session: {
              id: `oauth:${oauthToken.jti || oauthToken.oauthClientId}`,
              activeOrganizationId: oauthToken.organizationId,
            },
          };
          request.authContext = {
            authMethod: "OAUTH2_ACCESS_TOKEN",
            organizationId: oauthToken.organizationId,
            grantedScopes: oauthToken.scopes,
            oauthClientId: oauthToken.oauthClientId,
            clientId: oauthToken.clientId,
            deviceId: oauthToken.deviceId,
            deviceLocationId: oauthToken.locationId ?? null,
            deviceWorkCenterId: oauthToken.workCenterId ?? null,
            deviceRequiresUserCheckIn: oauthToken.requireUserCheckIn,
            principalType: oauthToken.principalType,
            serviceRole: oauthToken.serviceRole,
            isServicePrincipal,
          };
          (request as unknown as { user?: unknown }).user = request.session.user;
          return true;
        }
        if (!isPublic && !isOptional) {
          throw new UnauthorizedException("Invalid, expired, or revoked OAuth2 access token.");
        }
        return true;
      }

      // Explicit Bearer/API-key token that is neither a PAT nor a 3-part JWT:
      // validate as Better Auth bearer session or SSO DB session WITHOUT falling back to cookies.
      const authApi = this.authService?.api ?? auth.api;
      let bearerSession = await authApi.getSession({
        headers: buildBearerOnlyHeaders(request),
      });

      if (!bearerSession) {
        const dbSession = await this.prismaService.raw.session.findUnique({
          where: { token: bearer },
          include: { user: true },
        });
        if (dbSession && dbSession.expiresAt.getTime() > Date.now()) {
          bearerSession = {
            user: dbSession.user,
            session: dbSession,
          } as unknown as typeof bearerSession;
        }
      }

      if (bearerSession?.user?.id) {
        const sessionOrgId =
          (bearerSession.session as { activeOrganizationId?: string | null })
            ?.activeOrganizationId ?? null;
        if (
          requestedOrgSlug &&
          resolvedSlugOrgId &&
          requestedOrgId &&
          requestedOrgId !== resolvedSlugOrgId
        ) {
          throw new ForbiddenException(
            "Requested organization ID does not match the tenant organization slug.",
          );
        }
        const effectiveOrgId = requestedOrgSlug
          ? resolvedSlugOrgId
          : (requestedOrgId ?? sessionOrgId);
        request.session = bearerSession as OrganizationScopedRequest["session"];
        request.authContext = {
          authMethod: "BEARER_SESSION",
          organizationId: effectiveOrgId,
          ...(requestedOrgSlug
            ? {
                requestedOrganizationSlug: requestedOrgSlug,
                slugResolutionStatus: resolvedSlugOrgId ? "resolved" : "not_found",
              }
            : {}),
          isServicePrincipal: false,
        };
        (request as unknown as { user?: unknown }).user = bearerSession.user;
        return true;
      }

      if (!isPublic && !isOptional) {
        throw new UnauthorizedException("Invalid or expired bearer token.");
      }
      return true;
    }

    // Cookie-based Better Auth session when no explicit Bearer/API-Key header was provided
    assertTrustedCookieRequestOrigin(request);
    const authApi = this.authService?.api ?? auth.api;
    const session = await authApi.getSession({
      headers: fromNodeHeaders(request.headers),
    });

    if (session?.user?.id) {
      const sessionOrgId =
        (session.session as { activeOrganizationId?: string | null })
          ?.activeOrganizationId ?? null;
      if (
        requestedOrgSlug &&
        resolvedSlugOrgId &&
        requestedOrgId &&
        requestedOrgId !== resolvedSlugOrgId
      ) {
        throw new ForbiddenException(
          "Requested organization ID does not match the tenant organization slug.",
        );
      }
      const effectiveOrgId = requestedOrgSlug
        ? resolvedSlugOrgId
        : (requestedOrgId ?? sessionOrgId);
      request.session = session as OrganizationScopedRequest["session"];
      request.authContext = {
        authMethod: "COOKIE_SESSION",
        organizationId: effectiveOrgId,
        ...(requestedOrgSlug
          ? {
              requestedOrganizationSlug: requestedOrgSlug,
              slugResolutionStatus: resolvedSlugOrgId ? "resolved" : "not_found",
            }
          : {}),
        isServicePrincipal: false,
      };
      (request as unknown as { user?: unknown }).user = session.user;
      return true;
    }

    if (isPublic || isOptional) {
      return true;
    }

    throw new UnauthorizedException("Authentication required.");
  }
}

export function assertHumanUserSession(request: OrganizationScopedRequest): void {
  if (request.authContext?.isServicePrincipal) {
    throw new ForbiddenException("This endpoint requires a human user identity.");
  }
}
