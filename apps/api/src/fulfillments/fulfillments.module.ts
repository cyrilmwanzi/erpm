import { Module } from "@nestjs/common";
import { CrmModule } from "../crm/crm.module.js";
import { EmailModule } from "../email/email.module.js";
import { OrdersModule } from "../orders/orders.module.js";
import { PaymentsModule } from "../payments/payments.module.js";
import { PricingModule } from "../pricing/pricing.module.js";
import { CarrierWebhookController } from "./carrier-webhook.controller.js";
import { DeliveryCarriersController } from "./delivery-carriers.controller.js";
import { DeliveryCarriersService } from "./delivery-carriers.service.js";
import { DeliveryFleetController } from "./delivery-fleet.controller.js";
import { DeliveryFleetService } from "./delivery-fleet.service.js";
import { DeliveryRunsController } from "./delivery-runs.controller.js";
import { DeliveryRunsService } from "./delivery-runs.service.js";
import { DeliveryTrackingController } from "./delivery-tracking.controller.js";
import { FulfillmentNotificationsService } from "./fulfillment-notifications.service.js";
import { FulfillmentsController } from "./fulfillments.controller.js";
import { FulfillmentsService } from "./fulfillments.service.js";
import { StaffJobsController } from "./staff-jobs.controller.js";
import { StaffJobsService } from "./staff-jobs.service.js";

@Module({
  imports: [PricingModule, OrdersModule, PaymentsModule, CrmModule, EmailModule],
  controllers: [
    FulfillmentsController,
    StaffJobsController,
    DeliveryFleetController,
    DeliveryRunsController,
    DeliveryCarriersController,
    CarrierWebhookController,
    DeliveryTrackingController,
  ],
  providers: [
    FulfillmentsService,
    StaffJobsService,
    FulfillmentNotificationsService,
    DeliveryFleetService,
    DeliveryRunsService,
    DeliveryCarriersService,
  ],
  exports: [
    FulfillmentsService,
    StaffJobsService,
    FulfillmentNotificationsService,
    DeliveryFleetService,
    DeliveryRunsService,
    DeliveryCarriersService,
  ],
})
export class FulfillmentsModule {}
