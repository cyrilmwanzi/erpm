import {
  CallHandler,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  NestInterceptor,
  UnauthorizedException,
} from "@nestjs/common";
import { CustomerAccountStatus, CustomerStatus, OrganizationContext } from "@scace/db";
import type { FastifyRequest } from "fastify";
import { Observable } from "rxjs";
import { PrismaService } from "../database/prisma.service.js";
import type { CustomerScopedRequest } from "./customer-auth.decorators.js";
import { verifyCustomerAccessJwt } from "./customer-auth.utils.js";

function extractBearerToken(req: FastifyRequest): string | null {
  const raw = req.headers.authorization;
  if (typeof raw === "string" && raw.toLowerCase().startsWith("bearer ")) {
    const tok = raw.slice(7).trim();
    return tok.length > 0 ? tok : null;
  }
  return null;
}

function firstHeaderString(value: string | string[] | undefined): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(value) && value.length > 0) {
    const first = value[0]?.trim();
    return first && first.length > 0 ? first : null;
  }
  return null;
}

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<CustomerScopedRequest>();
    const token = extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedException("Customer authentication token is required.");
    }

    const claims = verifyCustomerAccessJwt(token);
    if (!claims) {
      throw new UnauthorizedException("Invalid or expired customer access token.");
    }

    const requestedOrgId = firstHeaderString(request.headers["x-organization-id"]);
    if (requestedOrgId && requestedOrgId !== claims.orgId) {
      throw new ForbiddenException(
        "Customer token is not authorized for the requested organization.",
      );
    }

    const now = new Date();
    const session = await this.prismaService.raw.customerSession.findFirst({
      where: {
        id: claims.sid,
        organizationId: claims.orgId,
        customerAccountId: claims.sub,
      },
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
              },
            },
          },
        },
      },
    });

    if (!session || session.revokedAt || session.expiresAt <= now) {
      throw new UnauthorizedException("Customer session is expired or revoked.");
    }

    const account = session.customerAccount;
    if (!account || account.customerId !== claims.custId) {
      throw new UnauthorizedException("Customer account is invalid.");
    }

    if (account.tokenVersion !== claims.tv) {
      throw new UnauthorizedException(
        "Customer session was invalidated. Please sign in again.",
      );
    }

    if (account.status !== CustomerAccountStatus.ACTIVE) {
      throw new ForbiddenException(
        `Customer portal account is ${account.status.toLowerCase()}.`,
      );
    }

    if (account.lockedUntil && account.lockedUntil > now) {
      throw new ForbiddenException(
        "Customer portal account is temporarily locked. Try again later.",
      );
    }

    const customer = account.customer;
    if (!customer || customer.status !== CustomerStatus.ACTIVE) {
      throw new ForbiddenException("Linked customer profile is not active.");
    }

    const requestedOrgSlug = firstHeaderString(request.headers["x-organization-slug"]);
    if (requestedOrgSlug && requestedOrgSlug !== session.organization.slug) {
      throw new ForbiddenException(
        "Customer token is not authorized for the requested organization slug.",
      );
    }

    request.customer = {
      organizationId: session.organization.id,
      organizationSlug: session.organization.slug,
      organizationName: session.organization.name,
      customerAccountId: account.id,
      customerId: customer.id,
      sessionId: session.id,
      email: account.email,
      phone: account.phone,
      emailVerified: account.emailVerified,
      phoneVerified: account.phoneVerified,
      customerCode: customer.code,
      customerName: customer.name,
      companyName: customer.companyName,
      customerType: customer.type,
    };

    return true;
  }
}

@Injectable()
export class CustomerContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<CustomerScopedRequest>();
    const orgId = request.customer?.organizationId;
    if (!orgId) {
      return next.handle();
    }

    return new Observable((subscriber) => {
      let innerSub: { unsubscribe: () => void } | undefined;
      OrganizationContext.run(orgId, () => {
        innerSub = next.handle().subscribe({
          next: (val) => subscriber.next(val),
          error: (err) => subscriber.error(err),
          complete: () => subscriber.complete(),
        });
      });
      return () => {
        innerSub?.unsubscribe();
      };
    });
  }
}
