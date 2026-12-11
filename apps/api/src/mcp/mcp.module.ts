import { Module } from "@nestjs/common";
import { LocationsModule } from "../locations/locations.module.js";
import { OrderPlanningModule } from "../order-planning/order-planning.module.js";
import { StaffModule } from "../staff/staff.module.js";
import { WorkItemsModule } from "../work-items/work-items.module.js";
import { McpAnalyticsService } from "./mcp-analytics.service.js";
import { McpController } from "./mcp.controller.js";
import { McpPolicyService } from "./mcp-policy.service.js";
import { McpProtocolController } from "./mcp-protocol.controller.js";
import { McpService } from "./mcp.service.js";
import { McpToolsService } from "./mcp-tools.service.js";

@Module({
  imports: [StaffModule, WorkItemsModule, OrderPlanningModule, LocationsModule],
  controllers: [McpController, McpProtocolController],
  providers: [
    McpAnalyticsService,
    McpPolicyService,
    McpToolsService,
    McpService,
  ],
  exports: [
    McpAnalyticsService,
    McpPolicyService,
    McpToolsService,
    McpService,
  ],
})
export class McpModule {}
