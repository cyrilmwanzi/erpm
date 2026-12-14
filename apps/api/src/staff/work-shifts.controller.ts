import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import {
  AttendanceApprovalStatus,
  AttendanceLogStatus,
  GeofenceEnforcementMode,
  ShiftHandoverStatus,
  ShiftSwapRequestStatus,
  ShiftSwapRequestType,
  ShiftVerificationMethod,
  StaffShiftStatus,
  TimesheetPeriodStatus,
  UnclosedTimerBehavior,
} from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { ShiftSchedulingService } from "./shift-scheduling.service.js";

const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/);
const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((v) => !Number.isNaN(new Date(v).getTime()), {
    message: "Must be a valid ISO date or datetime string.",
  });

const createTemplateSchema = z.object({
  code: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  startTime: hhmmSchema,
  endTime: hhmmSchema,
  breakMinutes: z.number().int().min(0).max(720).optional(),
  crossesMidnight: z.boolean().optional(),
  colorHex: z.string().trim().max(16).nullable().optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  teamId: z.string().trim().min(1).nullable().optional(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
  isActive: z.boolean().optional(),
});

const updateTemplateSchema = createTemplateSchema.partial();

const listTemplatesQuerySchema = z.object({
  includeInactive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  locationId: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
});

const createShiftSchema = z.object({
  shiftNumber: z.string().trim().min(1).max(64).optional(),
  shiftTemplateId: z.string().trim().min(1).nullable().optional(),
  staffId: z.string().trim().min(1).nullable().optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  teamId: z.string().trim().min(1).nullable().optional(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().max(160).nullable().optional(),
  shiftDate: dateStringSchema.optional(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  plannedBreakMinutes: z.number().int().min(0).max(720).optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  publish: z.boolean().optional(),
  allowTimeOffOverride: z.boolean().optional(),
  allowHolidayOverride: z.boolean().optional(),
});

const updateShiftSchema = z.object({
  staffId: z.string().trim().min(1).nullable().optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  teamId: z.string().trim().min(1).nullable().optional(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().max(160).nullable().optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
  plannedBreakMinutes: z.number().int().min(0).max(720).optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  allowTimeOffOverride: z.boolean().optional(),
});

const generateRosterSchema = z.object({
  from: dateStringSchema,
  to: dateStringSchema,
  shiftTemplateId: z.string().trim().min(1).nullable().optional(),
  staffIds: z.array(z.string().trim().min(1)).max(200).optional(),
  departmentId: z.string().trim().min(1).optional(),
  teamId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
  weekdays: z.array(z.string().trim().min(1)).max(7).optional(),
  openSlotsPerDay: z.number().int().min(1).max(50).optional(),
  skipHolidays: z.boolean().optional(),
  skipApprovedTimeOff: z.boolean().optional(),
  publishImmediately: z.boolean().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const shiftStatusEnum = z.enum([
  StaffShiftStatus.DRAFT,
  StaffShiftStatus.PUBLISHED,
  StaffShiftStatus.OPEN,
  StaffShiftStatus.CLAIMED,
  StaffShiftStatus.IN_PROGRESS,
  StaffShiftStatus.COMPLETED,
  StaffShiftStatus.CANCELLED,
  StaffShiftStatus.NO_SHOW,
]);

const listShiftsQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  staffId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).optional(),
  teamId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
  status: shiftStatusEnum.optional(),
  openOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  limit: z.coerce.number().int().min(1).max(200).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const publishShiftsSchema = z.object({
  shiftIds: z.array(z.string().trim().min(1)).max(200).optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  locationId: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).optional(),
});

const claimShiftSchema = z.object({
  staffId: z.string().trim().min(1).optional(),
});

const cancelShiftSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
});

const createSwapSchema = z.object({
  requestType: z
    .enum([ShiftSwapRequestType.DIRECT_SWAP, ShiftSwapRequestType.OPEN_OFFER])
    .optional(),
  targetStaffId: z.string().trim().min(1).nullable().optional(),
  targetShiftId: z.string().trim().min(1).nullable().optional(),
  reason: z.string().trim().max(1000).nullable().optional(),
});

const respondSwapSchema = z.object({
  accept: z.boolean(),
  note: z.string().trim().max(500).nullable().optional(),
});

const reviewSwapSchema = z.object({
  approve: z.boolean(),
  note: z.string().trim().max(500).nullable().optional(),
});

const listSwapQuerySchema = z.object({
  status: z
    .enum([
      ShiftSwapRequestStatus.PENDING_PEER,
      ShiftSwapRequestStatus.PENDING_APPROVAL,
      ShiftSwapRequestStatus.APPROVED,
      ShiftSwapRequestStatus.REJECTED,
      ShiftSwapRequestStatus.CANCELLED,
    ])
    .optional(),
  staffId: z.string().trim().min(1).optional(),
  shiftId: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const clockInSchema = z.object({
  staffId: z.string().trim().min(1).optional(),
  shiftId: z.string().trim().min(1).nullable().optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  clockInAt: z.string().datetime().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  deviceId: z.string().trim().min(1).optional(),
  deviceCheckInSessionId: z.string().trim().min(1).optional(),
  verificationMethod: z
    .enum([
      ShiftVerificationMethod.SELF,
      ShiftVerificationMethod.KIOSK_PIN,
      ShiftVerificationMethod.KIOSK_BADGE,
      ShiftVerificationMethod.GEO,
      ShiftVerificationMethod.MANUAL,
      ShiftVerificationMethod.MCP,
    ])
    .optional(),
  allowUnscheduledOverride: z.boolean().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const breakToggleSchema = z.object({
  action: z.enum(["START", "END"]),
  at: z.string().datetime().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const handoverChecklistItemSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1).max(300),
  done: z.boolean(),
});

const clockOutSchema = z.object({
  clockOutAt: z.string().datetime().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  handoverNotes: z.string().trim().max(2000).nullable().optional(),
  handoverChecklist: z.array(handoverChecklistItemSchema).max(50).optional(),
  carryOverWorkItemIds: z.array(z.string().trim().min(1)).max(100).optional(),
  targetNextShiftId: z.string().trim().min(1).nullable().optional(),
  reassignCarryOverToNextShift: z.boolean().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const adjustAttendanceSchema = z.object({
  clockInAt: z.string().datetime().optional(),
  clockOutAt: z.string().datetime().nullable().optional(),
  totalBreakMinutes: z.number().int().min(0).max(1440).optional(),
  status: z
    .enum([
      AttendanceLogStatus.CLOCKED_IN,
      AttendanceLogStatus.ON_BREAK,
      AttendanceLogStatus.CLOCKED_OUT,
      AttendanceLogStatus.MISSED,
      AttendanceLogStatus.MANUAL_ADJUSTMENT,
    ])
    .optional(),
  adjustmentReason: z.string().trim().min(1).max(500),
  notes: z.string().trim().max(500).nullable().optional(),
});

const approvalStatusEnum = z.enum([
  AttendanceApprovalStatus.AUTO_APPROVED,
  AttendanceApprovalStatus.PENDING_APPROVAL,
  AttendanceApprovalStatus.APPROVED,
  AttendanceApprovalStatus.REJECTED,
]);

const listAttendanceQuerySchema = z.object({
  staffId: z.string().trim().min(1).optional(),
  shiftId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
  status: z
    .enum([
      AttendanceLogStatus.CLOCKED_IN,
      AttendanceLogStatus.ON_BREAK,
      AttendanceLogStatus.CLOCKED_OUT,
      AttendanceLogStatus.MISSED,
      AttendanceLogStatus.MANUAL_ADJUSTMENT,
    ])
    .optional(),
  approvalStatus: approvalStatusEnum.optional(),
  timesheetPeriodId: z.string().trim().min(1).optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const upsertPolicySchema = z.object({
  earlyCheckInWindowMinutes: z.number().int().min(0).max(720).optional(),
  lateCheckInCutoffMinutes: z.number().int().min(0).max(720).optional(),
  requireScheduledShiftForClockIn: z.boolean().optional(),
  requireLocationMatch: z.boolean().optional(),
  geofenceEnforcementMode: z
    .enum([
      GeofenceEnforcementMode.OFF,
      GeofenceEnforcementMode.WARN,
      GeofenceEnforcementMode.STRICT,
    ])
    .optional(),
  defaultGeofenceRadiusMeters: z.number().int().min(10).max(50_000).optional(),
  requireRegisteredDeviceCheckIn: z.boolean().optional(),
  requireActiveClockInForWorkItems: z.boolean().optional(),
  requireChecklistCompletionForReview: z.boolean().optional(),
  requireManagerApprovalForWorkItems: z.boolean().optional(),
  unclosedTimerBehavior: z
    .enum([
      UnclosedTimerBehavior.BLOCK,
      UnclosedTimerBehavior.AUTO_STOP_AND_LOG,
    ])
    .optional(),
  requireHandoverOnIncompleteShift: z.boolean().optional(),
  lateApprovalThresholdMinutes: z.number().int().min(0).max(720).optional(),
  overtimeApprovalThresholdMinutes: z.number().int().min(0).max(720).optional(),
  requireManagerApprovalForExceptions: z.boolean().optional(),
  approvalEscalationMinutes: z.number().int().min(1).max(43_200).optional(),
});

const myWorkspaceQuerySchema = z.object({
  staffId: z.string().trim().min(1).optional(),
  shiftId: z.string().trim().min(1).optional(),
  at: z.string().datetime().optional(),
  deviceId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
});

const reviewAttendanceSchema = z.object({
  approve: z.boolean(),
  approvedOvertimeMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

const listHandoversQuerySchema = z.object({
  shiftId: z.string().trim().min(1).optional(),
  status: z
    .enum([
      ShiftHandoverStatus.SUBMITTED,
      ShiftHandoverStatus.ACKNOWLEDGED,
      ShiftHandoverStatus.FLAGGED,
    ])
    .optional(),
  locationId: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const acknowledgeHandoverSchema = z.object({
  status: z.enum(["ACKNOWLEDGED", "FLAGGED"]).optional(),
  note: z.string().trim().max(1000).nullable().optional(),
});

const createTimesheetPeriodSchema = z.object({
  code: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(160),
  fromDate: dateStringSchema,
  toDate: dateStringSchema,
  locationId: z.string().trim().min(1).nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
});

const listTimesheetPeriodsQuerySchema = z.object({
  status: z
    .enum([
      TimesheetPeriodStatus.OPEN,
      TimesheetPeriodStatus.SUBMITTED,
      TimesheetPeriodStatus.APPROVED,
      TimesheetPeriodStatus.LOCKED,
    ])
    .optional(),
  locationId: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const reviewTimesheetPeriodSchema = z.object({
  note: z.string().trim().max(1000).nullable().optional(),
});

const unlockTimesheetPeriodSchema = z.object({
  reason: z.string().trim().min(1).max(1000),
});

const checkConflictsSchema = z.object({
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  staffId: z.string().trim().min(1).nullable().optional(),
  staffIds: z.array(z.string().trim().min(1)).max(200).optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
  excludeShiftId: z.string().trim().min(1).optional(),
  maxUtilizationPct: z.number().int().min(10).max(200).optional(),
});

const reassignShiftSchema = z.object({
  targetStaffId: z.string().trim().min(1).nullable(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  reason: z.string().trim().max(500).nullable().optional(),
  allowTimeOffOverride: z.boolean().optional(),
  allowHolidayOverride: z.boolean().optional(),
  allowSkillOverride: z.boolean().optional(),
  allowCapacityOverride: z.boolean().optional(),
  maxUtilizationPct: z.number().int().min(10).max(200).optional(),
});

const attendanceExceptionsQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  locationId: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
  staffId: z.string().trim().min(1).optional(),
  lateThresholdMinutes: z.coerce.number().int().min(1).max(480).optional(),
  overtimeThresholdMinutes: z.coerce.number().int().min(1).max(1440).optional(),
  unclosedGraceMinutes: z.coerce.number().int().min(0).max(480).optional(),
});

@Controller("api/v1/work-shifts")
@RequireActiveOrganization()
export class WorkShiftsController {
  constructor(
    @Inject(ShiftSchedulingService)
    private readonly shiftSchedulingService: ShiftSchedulingService,
  ) {}

  // ==========================================
  // Shift Templates
  // ==========================================

  @Post("templates")
  @RequiredOrgPermissions({ workShift: ["create"] })
  async createTemplate(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createTemplateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift template payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.createShiftTemplate(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Get("templates")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async listTemplates(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listTemplatesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift template query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.listShiftTemplates(tenant, parsed.data);
  }

  @Patch("templates/:templateId")
  @RequiredOrgPermissions({ workShift: ["update"] })
  async updateTemplate(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("templateId") templateId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift template update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.updateShiftTemplate(
      tenant,
      templateId,
      parsed.data,
      req.ip,
    );
  }

  // ==========================================
  // Shifts & Roster Generation
  // ==========================================

  @Post()
  @RequiredOrgPermissions({ workShift: ["create"] })
  async createShift(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createShiftSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid staff shift payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.createShift(tenant, parsed.data, req.ip);
  }

  @Post("generate-roster")
  @RequiredOrgPermissions({ workShift: ["create"] })
  async generateRoster(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = generateRosterSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid roster generation payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.generateRoster(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Post("publish")
  @RequiredOrgPermissions({ workShift: ["publish"] })
  async publishShifts(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = publishShiftsSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift publish payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.publishShifts(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Post("check-conflicts")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async checkShiftConflicts(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = checkConflictsSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift conflict check payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.checkShiftConflicts(tenant, parsed.data);
  }

  // ==========================================
  // Swaps & Attendance (static paths before :shiftId)
  // ==========================================

  @Get("swaps")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async listSwapRequests(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listSwapQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift swap query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.listSwapRequests(tenant, parsed.data);
  }

  @Post("swaps/:swapId/respond")
  @RequiredOrgPermissions({ workShift: ["clockIn"] })
  async respondToSwapRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("swapId") swapId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = respondSwapSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift swap response payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.respondToSwapRequest(
      tenant,
      swapId,
      parsed.data,
      req.ip,
    );
  }

  @Post("swaps/:swapId/review")
  @RequiredOrgPermissions({ workShift: ["approveSwap"] })
  async reviewSwapRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("swapId") swapId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = reviewSwapSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift swap review payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.reviewSwapRequest(
      tenant,
      swapId,
      parsed.data,
      req.ip,
    );
  }

  @Post("attendance/clock-in")
  @RequiredOrgPermissions({ workShift: ["clockIn"] })
  async clockIn(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = clockInSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid clock-in payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.clockIn(tenant, parsed.data, req.ip);
  }

  @Post("attendance/:attendanceId/break")
  @RequiredOrgPermissions({ workShift: ["clockIn"] })
  async toggleBreak(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("attendanceId") attendanceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = breakToggleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid break toggle payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.toggleBreak(
      tenant,
      attendanceId,
      parsed.data,
      req.ip,
    );
  }

  @Post("attendance/:attendanceId/clock-out")
  @RequiredOrgPermissions({ workShift: ["clockIn"] })
  async clockOut(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("attendanceId") attendanceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = clockOutSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid clock-out payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.clockOut(
      tenant,
      attendanceId,
      parsed.data,
      req.ip,
    );
  }

  @Patch("attendance/:attendanceId/adjust")
  @RequiredOrgPermissions({ workShift: ["update"] })
  async adjustAttendance(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("attendanceId") attendanceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = adjustAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid attendance adjustment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.adjustAttendance(
      tenant,
      attendanceId,
      parsed.data,
      req.ip,
    );
  }

  @Get("attendance")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async listAttendanceLogs(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listAttendanceQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid attendance query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.listAttendanceLogs(tenant, parsed.data);
  }

  @Get("attendance/exceptions")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async getAttendanceExceptions(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = attendanceExceptionsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid attendance exceptions query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.getAttendanceExceptions(tenant, parsed.data);
  }

  // ==========================================
  // Policy, Shift Workspace, Approvals, Handovers & Timesheet Periods
  // ==========================================

  @Get("policy")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async getShiftAttendancePolicy(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
  ) {
    return this.shiftSchedulingService.getShiftAttendancePolicy(tenant);
  }

  @Put("policy")
  @RequiredOrgPermissions({ workShift: ["managePolicy"] })
  async upsertShiftAttendancePolicy(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = upsertPolicySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift attendance policy payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.upsertShiftAttendancePolicy(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Get("my-workspace")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async getMyShiftWorkspace(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = myWorkspaceQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift workspace query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.getMyShiftWorkspace(tenant, parsed.data);
  }

  @Post("attendance/:attendanceId/review")
  @RequiredOrgPermissions({ workShift: ["approveAttendance"] })
  async reviewAttendanceLog(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("attendanceId") attendanceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = reviewAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid attendance review payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.reviewAttendanceLog(
      tenant,
      attendanceId,
      parsed.data,
      req.ip,
    );
  }

  @Get("handovers")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async listShiftHandovers(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listHandoversQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift handovers query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.listShiftHandovers(tenant, parsed.data);
  }

  @Post("handovers/:handoverId/acknowledge")
  @RequiredOrgPermissions({ workShift: ["acknowledgeHandover"] })
  async acknowledgeShiftHandover(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("handoverId") handoverId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = acknowledgeHandoverSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift handover acknowledgment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.acknowledgeShiftHandover(
      tenant,
      handoverId,
      parsed.data,
      req.ip,
    );
  }

  @Post("timesheet-periods")
  @RequiredOrgPermissions({ workShift: ["create"] })
  async createTimesheetPeriod(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createTimesheetPeriodSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid timesheet period payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.createTimesheetPeriod(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Get("timesheet-periods")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async listTimesheetPeriods(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listTimesheetPeriodsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid timesheet periods query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.listTimesheetPeriods(tenant, parsed.data);
  }

  @Get("timesheet-periods/:periodId")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async getTimesheetPeriod(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("periodId") periodId: string,
  ) {
    return this.shiftSchedulingService.getTimesheetPeriod(tenant, periodId);
  }

  @Post("timesheet-periods/:periodId/submit")
  @RequiredOrgPermissions({ workShift: ["update"] })
  async submitTimesheetPeriod(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("periodId") periodId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.shiftSchedulingService.submitTimesheetPeriod(
      tenant,
      periodId,
      req.ip,
    );
  }

  @Post("timesheet-periods/:periodId/approve")
  @RequiredOrgPermissions({ workShift: ["approveAttendance"] })
  async approveTimesheetPeriod(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("periodId") periodId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = reviewTimesheetPeriodSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid timesheet period approval payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.approveTimesheetPeriod(
      tenant,
      periodId,
      parsed.data,
      req.ip,
    );
  }

  @Post("timesheet-periods/:periodId/lock")
  @RequiredOrgPermissions({ workShift: ["lockTimesheet"] })
  async lockTimesheetPeriod(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("periodId") periodId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.shiftSchedulingService.lockTimesheetPeriod(
      tenant,
      periodId,
      req.ip,
    );
  }

  @Post("timesheet-periods/:periodId/unlock")
  @RequiredOrgPermissions({ workShift: ["lockTimesheet"] })
  async unlockTimesheetPeriod(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("periodId") periodId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = unlockTimesheetPeriodSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid timesheet period unlock payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.unlockTimesheetPeriod(
      tenant,
      periodId,
      parsed.data,
      req.ip,
    );
  }

  // ==========================================
  // Individual Shift Operations
  // ==========================================

  @Get()
  @RequiredOrgPermissions({ workShift: ["read"] })
  async listShifts(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listShiftsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shifts query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.listShifts(tenant, parsed.data);
  }

  @Get(":shiftId")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async getShift(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("shiftId") shiftId: string,
  ) {
    return this.shiftSchedulingService.getShift(tenant, shiftId);
  }

  @Patch(":shiftId")
  @RequiredOrgPermissions({ workShift: ["update"] })
  async updateShift(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("shiftId") shiftId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateShiftSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.updateShift(
      tenant,
      shiftId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":shiftId/claim")
  @RequiredOrgPermissions({ workShift: ["clockIn"] })
  async claimOpenShift(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("shiftId") shiftId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = claimShiftSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid open shift claim payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.claimOpenShift(
      tenant,
      shiftId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":shiftId/reassign")
  @RequiredOrgPermissions({ workShift: ["update"] })
  async reassignShift(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("shiftId") shiftId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = reassignShiftSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift reassignment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.reassignShift(
      tenant,
      shiftId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":shiftId/cancel")
  @RequiredOrgPermissions({ workShift: ["cancel"] })
  async cancelShift(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("shiftId") shiftId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = cancelShiftSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift cancellation payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.cancelShift(
      tenant,
      shiftId,
      parsed.data.reason,
      req.ip,
    );
  }

  @Post(":shiftId/swap-requests")
  @RequiredOrgPermissions({ workShift: ["clockIn"] })
  async createSwapRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("shiftId") shiftId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createSwapSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shift swap request payload.",
        issues: parsed.error.issues,
      });
    }
    return this.shiftSchedulingService.createSwapRequest(
      tenant,
      shiftId,
      parsed.data,
      req.ip,
    );
  }
}
