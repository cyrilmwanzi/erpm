import { Module } from "@nestjs/common";
import { ItemsModule } from "../items/items.module.js";
import { LocationsModule } from "../locations/locations.module.js";
import { OrderPlanningModule } from "../order-planning/order-planning.module.js";
import { OrganizationsModule } from "../organizations/organizations.module.js";
import { ProcurementModule } from "../procurement/procurement.module.js";
import { StaffModule } from "../staff/staff.module.js";
import { WorkItemsModule } from "../work-items/work-items.module.js";
import { McpAnalyticsService } from "./mcp-analytics.service.js";
import { McpController } from "./mcp.controller.js";
import { McpPolicyService } from "./mcp-policy.service.js";
import { McpProtocolController } from "./mcp-protocol.controller.js";
import { McpService } from "./mcp.service.js";
import { McpToolsService } from "./mcp-tools.service.js";

@Module({
  imports: [
    StaffModule,
    WorkItemsModule,
    OrderPlanningModule,
    LocationsModule,
    ItemsModule,
    ProcurementModule,
    OrganizationsModule,
  ],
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
