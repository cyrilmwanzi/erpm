import { Module } from "@nestjs/common";
import { CommunicationsModule } from "../communications/communications.module.js";
import { CrmModule } from "../crm/crm.module.js";
import { ExpiryModule } from "../expiry/expiry.module.js";
import { OrderPlanningModule } from "../order-planning/order-planning.module.js";
import { OrganizationsModule } from "../organizations/organizations.module.js";
import { ReportsModule } from "../reports/reports.module.js";
import { TemporalActivitiesService } from "./temporal-activities.service.js";
import { TemporalWorkerService } from "./temporal-worker.service.js";

@Module({
  imports: [
    CommunicationsModule,
    ExpiryModule,
    ReportsModule,
    OrganizationsModule,
    CrmModule,
    OrderPlanningModule,
  ],
  providers: [TemporalActivitiesService, TemporalWorkerService],
  exports: [TemporalActivitiesService, TemporalWorkerService],
})
export class TemporalWorkerModule {}
