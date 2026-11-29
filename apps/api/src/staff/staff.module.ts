import { Module } from "@nestjs/common";
import { AvailabilityService } from "./availability.service.js";
import { AvailabilityCalendarController } from "./calendar.controller.js";
import { CalendarFeedService } from "./calendar-feed.service.js";
import { DepartmentsController } from "./departments.controller.js";
import { DepartmentsService } from "./departments.service.js";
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
  controllers: [
    DepartmentsController,
    StaffController,
    TeamsController,
    SchedulesController,
    HolidaysController,
    TimeOffController,
    AvailabilityCalendarController,
    WorkShiftsController,
  ],
  providers: [
    DepartmentsService,
    StaffService,
    TeamsService,
    ScheduleLeaveService,
    AvailabilityService,
    CalendarFeedService,
    ShiftSchedulingService,
  ],
  exports: [
    DepartmentsService,
    StaffService,
    TeamsService,
    ScheduleLeaveService,
    AvailabilityService,
    CalendarFeedService,
    ShiftSchedulingService,
  ],
})
export class StaffModule {}
