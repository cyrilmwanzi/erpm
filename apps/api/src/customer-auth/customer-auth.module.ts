import { Module } from "@nestjs/common";
import { AddonsModule } from "../addons/addons.module.js";
import { CrmModule } from "../crm/crm.module.js";
import { EmailModule } from "../email/email.module.js";
import { ObservabilityModule } from "../observability/observability.module.js";
import { OrderPlanningModule } from "../order-planning/order-planning.module.js";
import { CustomerAuthController } from "./customer-auth.controller.js";
import {
  CustomerAuthGuard,
  CustomerContextInterceptor,
} from "./customer-auth.guard.js";
import { CustomerAuthService } from "./customer-auth.service.js";
import { CustomerPortalController } from "./customer-portal.controller.js";
import { CustomerPortalService } from "./customer-portal.service.js";

@Module({
  imports: [
    AddonsModule,
    EmailModule,
    CrmModule,
    ObservabilityModule,
    OrderPlanningModule,
  ],
  controllers: [CustomerAuthController, CustomerPortalController],
  providers: [
    CustomerAuthService,
    CustomerPortalService,
    CustomerAuthGuard,
    CustomerContextInterceptor,
  ],
  exports: [CustomerAuthService, CustomerAuthGuard, CustomerContextInterceptor],
})
export class CustomerAuthModule {}
