import { Global, Module } from "@nestjs/common";
import { FcmPushService } from "./fcm-push.service.js";
import { NotificationsController } from "./notifications.controller.js";
import { StaffNotificationsService } from "./staff-notifications.service.js";

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [FcmPushService, StaffNotificationsService],
  exports: [FcmPushService, StaffNotificationsService],
})
export class NotificationsModule {}
