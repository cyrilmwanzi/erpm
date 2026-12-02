import {
  applyDecorators,
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import type { CustomerType } from "@scace/db";
import type { FastifyRequest } from "fastify";
import { CustomerAuthGuard, CustomerContextInterceptor } from "./customer-auth.guard.js";

export const CUSTOMER_ROUTE_KEY = "scace:customer_route";
export const CUSTOMER_AUTH_REQUIRED_KEY = "scace:customer_auth_required";

export interface AuthenticatedCustomer {
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  customerAccountId: string;
  customerId: string;
  sessionId: string;
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  customerCode: string;
  customerName: string;
  companyName: string | null;
  customerType: CustomerType;
}

export type CustomerScopedRequest = FastifyRequest & {
  customer?: AuthenticatedCustomer;
};

/**
 * Public customer auth endpoint (bypasses staff UnifiedAuthGuard without exposing staff session).
 */
export const CustomerPublicRoute = () =>
  applyDecorators(
    SetMetadata("PUBLIC", true),
    SetMetadata(CUSTOMER_ROUTE_KEY, true),
  );

/**
 * Optional cookie/token customer auth endpoint (such as /refresh and /logout).
 */
export const CustomerOptionalCookieRoute = () =>
  applyDecorators(
    SetMetadata("OPTIONAL", true),
    SetMetadata(CUSTOMER_ROUTE_KEY, true),
  );

/**
 * Requires a verified Scace Customer JWT + active CustomerAccount + active CustomerSession.
 * Sets PUBLIC=true on UnifiedAuthGuard so staff OAuth/Better Auth tokens cannot satisfy customer routes.
 */
export const RequireCustomerAuth = () =>
  applyDecorators(
    SetMetadata("PUBLIC", true),
    SetMetadata(CUSTOMER_ROUTE_KEY, true),
    SetMetadata(CUSTOMER_AUTH_REQUIRED_KEY, true),
    UseGuards(CustomerAuthGuard),
    UseInterceptors(CustomerContextInterceptor),
  );

export const CurrentCustomer = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedCustomer => {
    const request = ctx.switchToHttp().getRequest<CustomerScopedRequest>();
    if (!request.customer) {
      throw new Error(
        "CurrentCustomer decorator requires @RequireCustomerAuth() on the route or controller.",
      );
    }
    return request.customer;
  },
);
