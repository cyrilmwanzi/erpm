import { Module } from "@nestjs/common";
import { AddonsModule } from "../addons/addons.module.js";
import { VariantsController } from "./variants.controller.js";
import { VariantsService } from "./variants.service.js";

@Module({
  imports: [AddonsModule],
  controllers: [VariantsController],
  providers: [VariantsService],
  exports: [VariantsService],
})
export class VariantsModule {}
