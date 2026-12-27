import { Module } from "@nestjs/common";
import { RepackOrdersController, UnitsController } from "./units.controller.js";
import { UnitsService } from "./units.service.js";

@Module({
  controllers: [UnitsController, RepackOrdersController],
  providers: [UnitsService],
  exports: [UnitsService],
})
export class UnitsModule {}
