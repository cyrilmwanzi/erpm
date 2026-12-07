import { Module } from "@nestjs/common";
import { AddonsModule } from "../addons/addons.module.js";
import { ItemsController } from "./items.controller.js";
import { ItemsService } from "./items.service.js";

@Module({
  imports: [AddonsModule],
  controllers: [ItemsController],
  providers: [ItemsService],
  exports: [ItemsService],
})
export class ItemsModule {}
