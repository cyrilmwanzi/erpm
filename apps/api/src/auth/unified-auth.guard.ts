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
import { PrismaService } from "../database/prisma.service.js";
import { DevicesService } from "../devices/devices.service.js";
import { CUSTOMER_ROUTE_KEY } from "../customer-auth/customer-auth.decorators.js";
import type { OrganizationScopedRequest } from "../organizations/organization.decorators.js";
import { auth, closeAuthConnections } from "./auth.config.js";
import { OAuthProviderService } from "./oauth-provider.service.js";
import { PatService } from "./pat.service.js";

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
    const checkInToken = extractDeviceCheckInToken(request);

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
        );
        if (oauthToken) {
          if (requestedOrgId && requestedOrgId !== oauthToken.organizationId) {
            throw new ForbiddenException(
              "OAuth2 access token is not authorized for the requested organization.",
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
        request.session = bearerSession as OrganizationScopedRequest["session"];
        request.authContext = {
          authMethod: "BEARER_SESSION",
          organizationId: requestedOrgId ?? sessionOrgId,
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
    const authApi = this.authService?.api ?? auth.api;
    const session = await authApi.getSession({
      headers: fromNodeHeaders(request.headers),
    });

    if (session?.user?.id) {
      const sessionOrgId =
        (session.session as { activeOrganizationId?: string | null })
          ?.activeOrganizationId ?? null;
      request.session = session as OrganizationScopedRequest["session"];
      request.authContext = {
        authMethod: "COOKIE_SESSION",
        organizationId: requestedOrgId ?? sessionOrgId,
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
