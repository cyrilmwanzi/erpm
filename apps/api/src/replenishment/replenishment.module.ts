import { Module } from "@nestjs/common";
import { NotificationsModule } from "../notifications/notifications.module.js";
import { ReplenishmentController } from "./replenishment.controller.js";
import { ReplenishmentService } from "./replenishment.service.js";

@Module({
  imports: [NotificationsModule],
  controllers: [ReplenishmentController],
  providers: [ReplenishmentService],
  exports: [ReplenishmentService],
})
export class ReplenishmentModule {}
