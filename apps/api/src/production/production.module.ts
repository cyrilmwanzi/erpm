import { Module } from "@nestjs/common";
import { AddonsModule } from "../addons/addons.module.js";
import { FulfillmentsModule } from "../fulfillments/fulfillments.module.js";
import { LocationsModule } from "../locations/locations.module.js";
import { B2BSchedulesController } from "./b2b-schedules.controller.js";
import { B2BSchedulesService } from "./b2b-schedules.service.js";
import { ProductionEngineeringController } from "./engineering.controller.js";
import { ProductionEngineeringService } from "./engineering.service.js";
import { ProductionExecutionController } from "./production-execution.controller.js";
import { ProductionExecutionService } from "./production-execution.service.js";
import { ProductionTasksController } from "./production-tasks.controller.js";
import { ProductionTasksService } from "./production-tasks.service.js";
import { ProductionController } from "./production.controller.js";
import { ProductionService } from "./production.service.js";

@Module({
  imports: [AddonsModule, LocationsModule, FulfillmentsModule],
  controllers: [
    B2BSchedulesController,
    ProductionEngineeringController,
    ProductionExecutionController,
    ProductionTasksController,
    ProductionController,
  ],
  providers: [
    B2BSchedulesService,
    ProductionEngineeringService,
    ProductionExecutionService,
    ProductionTasksService,
    ProductionService,
  ],
  exports: [
    B2BSchedulesService,
    ProductionEngineeringService,
    ProductionExecutionService,
    ProductionTasksService,
    ProductionService,
  ],
})
export class ProductionModule {}
