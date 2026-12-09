import { Module } from "@nestjs/common";
import { LocationsModule } from "../locations/locations.module.js";
import { WorkItemsModule } from "../work-items/work-items.module.js";
import { AvailabilityService } from "./availability.service.js";
import { AvailabilityCalendarController } from "./calendar.controller.js";
import { CalendarFeedService } from "./calendar-feed.service.js";
import { DepartmentsController } from "./departments.controller.js";
import { DepartmentsService } from "./departments.service.js";
import { ManagerApprovalsController } from "./manager-approvals.controller.js";
import { ManagerApprovalsService } from "./manager-approvals.service.js";
import { ScheduleLeaveService } from "./schedule-leave.service.js";
import {
  HolidaysController,
  SchedulesController,
  TimeOffController,
} from "./schedules-leave.controller.js";
import { ShiftSchedulingService } from "./shift-scheduling.service.js";
import { StaffController } from "./staff.controller.js";
import { StaffService } from "./staff.service.js";
import { TeamsController } from "./teams.controller.js";
import { TeamsService } from "./teams.service.js";
import { WorkShiftsController } from "./work-shifts.controller.js";

@Module({
  imports: [WorkItemsModule, LocationsModule],
  controllers: [
    DepartmentsController,
    StaffController,
    TeamsController,
    SchedulesController,
    HolidaysController,
    TimeOffController,
    AvailabilityCalendarController,
    WorkShiftsController,
    ManagerApprovalsController,
  ],
  providers: [
    DepartmentsService,
    StaffService,
    TeamsService,
    ScheduleLeaveService,
    AvailabilityService,
    CalendarFeedService,
    ShiftSchedulingService,
    ManagerApprovalsService,
  ],
  exports: [
    DepartmentsService,
    StaffService,
    TeamsService,
    ScheduleLeaveService,
    AvailabilityService,
    CalendarFeedService,
    ShiftSchedulingService,
    ManagerApprovalsService,
  ],
})
export class StaffModule {}
