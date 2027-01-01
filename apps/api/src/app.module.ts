import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { SentryModule } from "@sentry/nestjs/setup";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import { AddonsModule } from "./addons/addons.module.js";
import { applyNodeCorsHeaders } from "./auth/api-cors.utils.js";
import { auth, normalizeForwardedProxyHeaders } from "./auth/auth.config.js";
import { EnterpriseAuthModule } from "./auth/enterprise-auth.module.js";
import { MeController } from "./auth/me.controller.js";
import { UnifiedAuthGuard } from "./auth/unified-auth.guard.js";
import { getEnv } from "./config/env.js";
import { BillingModule } from "./billing/billing.module.js";
import { CommunicationsModule } from "./communications/communications.module.js";
import { CrmModule } from "./crm/crm.module.js";
import { CustomersModule } from "./customers/customers.module.js";
import { CustomerAuthModule } from "./customer-auth/customer-auth.module.js";
import { DatabaseModule } from "./database/database.module.js";
import { DevicesModule } from "./devices/devices.module.js";
import { EmailModule } from "./email/email.module.js";
import { ExpiryModule } from "./expiry/expiry.module.js";
import { FulfillmentsModule } from "./fulfillments/fulfillments.module.js";
import { HealthModule } from "./health/health.module.js";
import { ItemsModule } from "./items/items.module.js";
import { KraModule } from "./kra/kra.module.js";
import { LocationsModule } from "./locations/locations.module.js";
import { McpModule } from "./mcp/mcp.module.js";
import { NotificationsModule } from "./notifications/notifications.module.js";
import { EnterpriseExceptionFilter } from "./observability/enterprise-exception.filter.js";
import { ObservabilityInterceptor } from "./observability/observability.interceptor.js";
import { ObservabilityModule } from "./observability/observability.module.js";
import { OrdersModule } from "./orders/orders.module.js";
import { PaymentsModule } from "./payments/payments.module.js";
import { PerformanceModule } from "./performance/performance.module.js";
import { PricingModule } from "./pricing/pricing.module.js";
import { ProcurementModule } from "./procurement/procurement.module.js";
import { ProductionModule } from "./production/production.module.js";
import { RedisModule } from "./redis/redis.module.js";
import { ReplenishmentModule } from "./replenishment/replenishment.module.js";
import { ReportsModule } from "./reports/reports.module.js";
import { StaffModule } from "./staff/staff.module.js";
import { StorageModule } from "./storage/storage.module.js";
import { TemporalWorkerModule } from "./temporal/temporal-worker.module.js";
import { TemporalModule } from "./temporal/temporal.module.js";
import { OrganizationContextModule } from "./organizations/organization-context.module.js";
import { OrganizationsModule } from "./organizations/organizations.module.js";
import { UnitsModule } from "./units/units.module.js";
import { VariantsModule } from "./variants/variants.module.js";
import { WorkItemsModule } from "./work-items/work-items.module.js";

@Module({
  imports: [
    SentryModule.forRoot(),
    ObservabilityModule,
    DatabaseModule,
    RedisModule,
    StorageModule,
    EmailModule,
    OrganizationContextModule,
    BillingModule,
    KraModule,
    AuthModule.forRoot({
      auth,
      isGlobal: true,
      disableGlobalAuthGuard: true,
      disableTrustedOriginsCors: true,
      middleware: (req, res, next) => {
        const nodeReq = (req as unknown as {
          raw?: { headers?: Record<string, string | string[] | undefined>; method?: string };
          headers?: Record<string, string | string[] | undefined>;
          method?: string;
        }).raw ?? (req as unknown as {
          headers?: Record<string, string | string[] | undefined>;
          method?: string;
        });
        if (nodeReq?.headers) {
          normalizeForwardedProxyHeaders(nodeReq.headers);
        }
        if (
          applyNodeCorsHeaders(
            req as unknown as Parameters<typeof applyNodeCorsHeaders>[0],
            res as unknown as Parameters<typeof applyNodeCorsHeaders>[1],
            getEnv(),
          )
        ) {
          return;
        }
        return next();
      },
      bodyParser: {
        json: { limit: "1mb" },
        urlencoded: { limit: "1mb", extended: false },
        rawBody: true,
      },
    }),
    DevicesModule,
    EnterpriseAuthModule,
    CustomerAuthModule,
    HealthModule,
    OrganizationsModule,
    ItemsModule,
    UnitsModule,
    VariantsModule,
    AddonsModule,
    LocationsModule,
    ProcurementModule,
    ProductionModule,
    StaffModule,
    WorkItemsModule,
    PerformanceModule,
    CrmModule,
    PricingModule,
    CustomersModule,
    OrdersModule,
    PaymentsModule,
    FulfillmentsModule,
    CommunicationsModule,
    NotificationsModule,
    ExpiryModule,
    ReplenishmentModule,
    ReportsModule,
    TemporalModule,
    TemporalWorkerModule,
    McpModule,
  ],
  controllers: [MeController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: UnifiedAuthGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ObservabilityInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: EnterpriseExceptionFilter,
    },
  ],
})
export class AppModule {}
