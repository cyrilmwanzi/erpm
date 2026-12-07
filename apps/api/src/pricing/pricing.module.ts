import { Module } from "@nestjs/common";
import { AddonsModule } from "../addons/addons.module.js";
import { PricingCatalogService } from "./pricing-catalog.service.js";
import { PricingEngineService } from "./pricing-engine.service.js";
import { PricingController } from "./pricing.controller.js";

@Module({
  imports: [AddonsModule],
  controllers: [PricingController],
  providers: [PricingCatalogService, PricingEngineService],
  exports: [PricingCatalogService, PricingEngineService],
})
export class PricingModule {}
