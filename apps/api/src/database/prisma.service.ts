import { Injectable, OnModuleDestroy } from "@nestjs/common";
import {
  disconnectPrisma,
  forOrganization,
  isPrismaMockActive,
  organizationPrisma,
  prisma,
} from "@scace/db";

@Injectable()
export class PrismaService implements OnModuleDestroy {
  /**
   * Unscoped Prisma client for system-level queries, health checks,
   * and Better Auth's database adapter.
   */
  public readonly raw = prisma;

  /**
   * Context-aware organization-isolated Prisma client. Automatically scopes
   * queries and mutations on organization-scoped models using OrganizationContext.
   */
  public readonly scoped = organizationPrisma;

  /**
   * Returns a Prisma client explicitly locked to a specific organizationId.
   */
  forOrganization(organizationId: string) {
    return forOrganization(organizationId);
  }

  async ping(): Promise<boolean> {
    if (process.env.NODE_ENV === "production" && isPrismaMockActive()) {
      throw new Error("PostgreSQL is not connected (running without DATABASE_URL in production).");
    }
    await this.raw.$queryRaw`SELECT 1`;
    return true;
  }

  async onModuleDestroy(): Promise<void> {
    await disconnectPrisma();
  }
}
