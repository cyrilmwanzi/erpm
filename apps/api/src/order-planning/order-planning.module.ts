import { Module } from "@nestjs/common";
import { AddonsModule } from "../addons/addons.module.js";
import { FulfillmentsModule } from "../fulfillments/fulfillments.module.js";
import { PricingModule } from "../pricing/pricing.module.js";
import { ProductionModule } from "../production/production.module.js";
import { OrderPlanningController } from "./order-planning.controller.js";
import { OrderPlanningService } from "./order-planning.service.js";

@Module({
  imports: [AddonsModule, PricingModule, ProductionModule, FulfillmentsModule],
  controllers: [OrderPlanningController],
  providers: [OrderPlanningService],
  exports: [OrderPlanningService],
})
export class OrderPlanningModule {}
