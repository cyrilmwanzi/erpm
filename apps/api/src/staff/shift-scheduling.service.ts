import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  AttendanceApprovalStatus,
  AttendanceLogStatus,
  DeviceCheckInStatus,
  GeofenceEnforcementMode,
  NotificationSeverity,
  OrganizationContext,
  Prisma,
  RegisteredDeviceStatus,
  ShiftHandoverStatus,
  ShiftSwapRequestStatus,
  ShiftSwapRequestType,
  ShiftVerificationMethod,
  StaffNotificationCategory,
  StaffShiftStatus,
  StaffStatus,
  TimeOffStatus,
  TimesheetPeriodStatus,
  UnclosedTimerBehavior,
  WorkItemStatus,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import { PrismaService } from "../database/prisma.service.js";
import { StaffNotificationsService } from "../notifications/staff-notifications.service.js";
import { TemporalService } from "../temporal/temporal.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import {
  DEFAULT_WORKING_DAYS,
  enumerateUtcDates,
  formatUtcDateString,
  isValidTimeZone,
  normalizeUtcDate,
  normalizeWorkingDays,
  parseTimeToMinutes,
  WEEKDAY_KEYS,
} from "./staff.utils.js";

export interface CreateShiftTemplateInput {
  code?: string;
  name: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  breakMinutes?: number;
  crossesMidnight?: boolean;
  colorHex?: string | null;
  locationId?: string | null;
  departmentId?: string | null;
  teamId?: string | null;
  workCenterId?: string | null;
  requiredSkills?: string[];
  isActive?: boolean;
}

export interface UpdateShiftTemplateInput {
  name?: string;
  description?: string | null;
  startTime?: string;
  endTime?: string;
  breakMinutes?: number;
  crossesMidnight?: boolean;
  colorHex?: string | null;
  locationId?: string | null;
  departmentId?: string | null;
  teamId?: string | null;
  workCenterId?: string | null;
  requiredSkills?: string[];
  isActive?: boolean;
}

export interface ListShiftTemplatesQuery {
  includeInactive?: boolean;
  locationId?: string;
  departmentId?: string;
  workCenterId?: string;
}

export interface CreateStaffShiftInput {
  shiftNumber?: string;
  shiftTemplateId?: string | null;
  staffId?: string | null;
  locationId?: string | null;
  departmentId?: string | null;
  teamId?: string | null;
  workCenterId?: string | null;
  title?: string | null;
  shiftDate?: string;
  startAt: string;
  endAt: string;
  plannedBreakMinutes?: number;
  timezone?: string;
  requiredSkills?: string[];
  notes?: string | null;
  publish?: boolean;
  allowTimeOffOverride?: boolean;
  allowHolidayOverride?: boolean;
}

export interface UpdateStaffShiftInput {
  staffId?: string | null;
  locationId?: string | null;
  departmentId?: string | null;
  teamId?: string | null;
  workCenterId?: string | null;
  title?: string | null;
  startAt?: string;
  endAt?: string;
  plannedBreakMinutes?: number;
  timezone?: string;
  requiredSkills?: string[];
  notes?: string | null;
  allowTimeOffOverride?: boolean;
}

export interface GenerateRosterInput {
  from: string;
  to: string;
  shiftTemplateId?: string | null;
  staffIds?: string[];
  departmentId?: string;
  teamId?: string;
  locationId?: string;
  workCenterId?: string;
  weekdays?: string[];
  openSlotsPerDay?: number;
  skipHolidays?: boolean;
  skipApprovedTimeOff?: boolean;
  publishImmediately?: boolean;
  timezone?: string;
  notes?: string | null;
}

export interface ListShiftsQuery {
  from?: string;
  to?: string;
  staffId?: string;
  locationId?: string;
  departmentId?: string;
  teamId?: string;
  workCenterId?: string;
  status?: StaffShiftStatus;
  openOnly?: boolean;
  limit: number;
  cursor?: string;
}

export interface PublishShiftsInput {
  shiftIds?: string[];
  from?: string;
  to?: string;
  locationId?: string;
  departmentId?: string;
}

export interface ClaimOpenShiftInput {
  staffId?: string;
}

export interface CreateSwapRequestInput {
  requestType?: ShiftSwapRequestType;
  targetStaffId?: string | null;
  targetShiftId?: string | null;
  reason?: string | null;
}

export interface RespondSwapRequestInput {
  accept: boolean;
  note?: string | null;
}

export interface ReviewSwapRequestInput {
  approve: boolean;
  note?: string | null;
}

export interface ListSwapRequestsQuery {
  status?: ShiftSwapRequestStatus;
  staffId?: string;
  shiftId?: string;
  limit: number;
  cursor?: string;
}

export interface ClockInInput {
  staffId?: string;
  shiftId?: string | null;
  locationId?: string | null;
  workCenterId?: string | null;
  clockInAt?: string;
  latitude?: number;
  longitude?: number;
  deviceId?: string;
  deviceCheckInSessionId?: string;
  verificationMethod?: ShiftVerificationMethod;
  allowUnscheduledOverride?: boolean;
  notes?: string | null;
}

export interface BreakToggleInput {
  action: "START" | "END";
  at?: string;
  notes?: string | null;
}

export interface HandoverChecklistItemInput {
  id: string;
  label: string;
  done: boolean;
}

export interface ClockOutInput {
  clockOutAt?: string;
  latitude?: number;
  longitude?: number;
  handoverNotes?: string | null;
  handoverChecklist?: HandoverChecklistItemInput[];
  carryOverWorkItemIds?: string[];
  targetNextShiftId?: string | null;
  reassignCarryOverToNextShift?: boolean;
  notes?: string | null;
}

export interface AdjustAttendanceInput {
  clockInAt?: string;
  clockOutAt?: string | null;
  totalBreakMinutes?: number;
  status?: AttendanceLogStatus;
  adjustmentReason: string;
  notes?: string | null;
}

export interface ListAttendanceQuery {
  staffId?: string;
  shiftId?: string;
  locationId?: string;
  workCenterId?: string;
  status?: AttendanceLogStatus;
  approvalStatus?: AttendanceApprovalStatus;
  timesheetPeriodId?: string;
  from?: string;
  to?: string;
  limit: number;
  cursor?: string;
}

export interface UpsertShiftAttendancePolicyInput {
  earlyCheckInWindowMinutes?: number;
  lateCheckInCutoffMinutes?: number;
  requireScheduledShiftForClockIn?: boolean;
  requireLocationMatch?: boolean;
  geofenceEnforcementMode?: GeofenceEnforcementMode;
  defaultGeofenceRadiusMeters?: number;
  requireRegisteredDeviceCheckIn?: boolean;
  requireActiveClockInForWorkItems?: boolean;
  requireChecklistCompletionForReview?: boolean;
  requireManagerApprovalForWorkItems?: boolean;
  unclosedTimerBehavior?: UnclosedTimerBehavior;
  requireHandoverOnIncompleteShift?: boolean;
  lateApprovalThresholdMinutes?: number;
  overtimeApprovalThresholdMinutes?: number;
  requireManagerApprovalForExceptions?: boolean;
  approvalEscalationMinutes?: number;
}

export interface ReviewAttendanceLogInput {
  approve: boolean;
  approvedOvertimeMinutes?: number | null;
  note?: string | null;
}

export interface AcknowledgeHandoverInput {
  status?: "ACKNOWLEDGED" | "FLAGGED";
  note?: string | null;
}

export interface ListHandoversQuery {
  shiftId?: string;
  status?: ShiftHandoverStatus;
  locationId?: string;
  limit: number;
  cursor?: string;
}

export interface CreateTimesheetPeriodInput {
  code?: string;
  name: string;
  fromDate: string;
  toDate: string;
  locationId?: string | null;
  departmentId?: string | null;
}

export interface ListTimesheetPeriodsQuery {
  status?: TimesheetPeriodStatus;
  locationId?: string;
  departmentId?: string;
  limit: number;
  cursor?: string;
}

export interface ReviewTimesheetPeriodInput {
  note?: string | null;
}

export interface UnlockTimesheetPeriodInput {
  reason: string;
}

export interface CheckShiftConflictsInput {
  startAt: string;
  endAt: string;
  staffId?: string | null;
  staffIds?: string[];
  locationId?: string | null;
  workCenterId?: string | null;
  departmentId?: string | null;
  requiredSkills?: string[];
  excludeShiftId?: string;
  maxUtilizationPct?: number;
}

export interface ReassignShiftInput {
  targetStaffId: string | null;
  workCenterId?: string | null;
  locationId?: string | null;
  reason?: string | null;
  allowTimeOffOverride?: boolean;
  allowHolidayOverride?: boolean;
  allowSkillOverride?: boolean;
  allowCapacityOverride?: boolean;
  maxUtilizationPct?: number;
}

export interface GetAttendanceExceptionsQuery {
  from?: string;
  to?: string;
  locationId?: string;
  departmentId?: string;
  workCenterId?: string;
  staffId?: string;
  lateThresholdMinutes?: number;
  overtimeThresholdMinutes?: number;
  unclosedGraceMinutes?: number;
}

function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

function generateShiftCode(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

function computeTemplateDurationMinutes(
  startTime: string,
  endTime: string,
  breakMinutes: number,
  crossesMidnight: boolean,
): number {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  const gross = crossesMidnight || endMin <= startMin
    ? 24 * 60 - startMin + endMin
    : endMin - startMin;
  if (gross <= 0) {
    throw new BadRequestException("Shift template duration must be greater than zero.");
  }
  return Math.max(0, gross - Math.max(0, breakMinutes));
}

function combineUtcDateAndTime(day: Date, hhmm: string, addDays = 0): Date {
  const mins = parseTimeToMinutes(hhmm);
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return new Date(
    Date.UTC(
      day.getUTCFullYear(),
      day.getUTCMonth(),
      day.getUTCDate() + addDays,
      hours,
      remMins,
      0,
      0,
    ),
  );
}

@Injectable()
export class ShiftSchedulingService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Optional()
    @Inject(TemporalService)
    private readonly temporalService?: TemporalService,
    @Optional()
    @Inject(StaffNotificationsService)
    private readonly notificationsService?: StaffNotificationsService,
  ) {}

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId() ?? null;
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new ForbiddenException(
        "Organization context mismatch detected during request.",
      );
    }
    return tenant.organizationId;
  }

  private async resolveCurrentStaffId(
    tx: Prisma.TransactionClient,
    organizationId: string,
    tenant: AuthenticatedOrganization,
    explicitStaffId?: string | null,
  ): Promise<string> {
    if (explicitStaffId) {
      const staff = await tx.staffProfile.findFirst({
        where: { id: explicitStaffId, organizationId },
        select: { id: true, status: true },
      });
      if (!staff) {
        throw new NotFoundException("Staff profile was not found.");
      }
      if (staff.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException("Offboarded staff cannot be assigned to shifts or clock in.");
      }
      return staff.id;
    }

    const memberStaff = await tx.staffProfile.findFirst({
      where: { organizationId, memberId: tenant.memberId },
      select: { id: true, status: true },
    });
    if (!memberStaff) {
      throw new BadRequestException(
        "No linked staff profile found for the authenticated member. Provide staffId explicitly.",
      );
    }
    return memberStaff.id;
  }

  private async validateShiftRelationsTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    input: {
      staffId?: string | null;
      locationId?: string | null;
      departmentId?: string | null;
      teamId?: string | null;
      workCenterId?: string | null;
      shiftTemplateId?: string | null;
    },
  ) {
    if (input.staffId) {
      const staff = await tx.staffProfile.findFirst({
        where: { id: input.staffId, organizationId },
        select: { id: true, status: true, skills: true },
      });
      if (!staff) throw new NotFoundException("Staff profile was not found.");
      if (staff.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException("Cannot assign a shift to offboarded staff.");
      }
    }
    if (input.locationId) {
      const loc = await tx.location.findFirst({
        where: { id: input.locationId, organizationId },
        select: { id: true },
      });
      if (!loc) throw new NotFoundException("Location was not found.");
    }
    if (input.departmentId) {
      const dept = await tx.department.findFirst({
        where: { id: input.departmentId, organizationId },
        select: { id: true },
      });
      if (!dept) throw new NotFoundException("Department was not found.");
    }
    if (input.teamId) {
      const team = await tx.team.findFirst({
        where: { id: input.teamId, organizationId },
        select: { id: true },
      });
      if (!team) throw new NotFoundException("Team was not found.");
    }
    if (input.workCenterId) {
      const wc = await tx.workCenter.findFirst({
        where: { id: input.workCenterId, organizationId },
        select: { id: true },
      });
      if (!wc) throw new NotFoundException("Work center was not found.");
    }
    if (input.shiftTemplateId) {
      const tpl = await tx.shiftTemplate.findFirst({
        where: { id: input.shiftTemplateId, organizationId },
        select: { id: true },
      });
      if (!tpl) throw new NotFoundException("Shift template was not found.");
    }
  }

  private async assertNoShiftConflictsTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    params: {
      staffId: string;
      startAt: Date;
      endAt: Date;
      excludeShiftId?: string;
      allowTimeOffOverride?: boolean;
    },
  ) {
    const overlapping = await tx.staffShift.findFirst({
      where: {
        organizationId,
        staffId: params.staffId,
        ...(params.excludeShiftId ? { id: { not: params.excludeShiftId } } : {}),
        status: {
          notIn: [StaffShiftStatus.CANCELLED, StaffShiftStatus.NO_SHOW],
        },
        startAt: { lt: params.endAt },
        endAt: { gt: params.startAt },
      },
      select: { id: true, shiftNumber: true, startAt: true, endAt: true },
    });

    if (overlapping) {
      throw new ConflictException(
        `Staff member already has an overlapping shift "${overlapping.shiftNumber}" (${overlapping.startAt.toISOString()} - ${overlapping.endAt.toISOString()}).`,
      );
    }

    if (!params.allowTimeOffOverride) {
      const shiftStartDay = normalizeUtcDate(params.startAt);
      const shiftEndDay = normalizeUtcDate(params.endAt);
      const approvedLeave = await tx.timeOffRequest.findFirst({
        where: {
          organizationId,
          staffId: params.staffId,
          status: TimeOffStatus.APPROVED,
          startDate: { lte: shiftEndDay },
          endDate: { gte: shiftStartDay },
        },
        select: { id: true, leaveType: true, startDate: true, endDate: true },
      });
      if (approvedLeave) {
        throw new ConflictException(
          `Staff member has approved ${approvedLeave.leaveType} leave covering this shift date.`,
        );
      }
    }
  }

  private shiftInclude() {
    return {
      shiftTemplate: {
        select: { id: true, code: true, name: true, colorHex: true },
      },
      staff: {
        select: {
          id: true,
          employeeCode: true,
          displayName: true,
          workEmail: true,
          jobTitle: true,
          skills: true,
        },
      },
      location: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      team: { select: { id: true, slug: true, name: true } },
      workCenter: { select: { id: true, code: true, name: true } },
    };
  }

  // ==========================================
  // Shift Templates
  // ==========================================

  async createShiftTemplate(
    tenant: AuthenticatedOrganization,
    input: CreateShiftTemplateInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const startMin = parseTimeToMinutes(input.startTime);
    const endMin = parseTimeToMinutes(input.endTime);
    const crossesMidnight = input.crossesMidnight ?? endMin <= startMin;
    const breakMinutes = Math.max(0, Math.floor(input.breakMinutes ?? 0));
    computeTemplateDurationMinutes(
      input.startTime,
      input.endTime,
      breakMinutes,
      crossesMidnight,
    );

    const code = (input.code?.trim() || generateShiftCode("TPL")).toUpperCase();

    return this.prismaService.raw.$transaction(async (tx) => {
      await this.validateShiftRelationsTx(tx, organizationId, input);

      const existing = await tx.shiftTemplate.findUnique({
        where: { organizationId_code: { organizationId, code } },
      });
      if (existing) {
        throw new ConflictException(`Shift template code "${code}" already exists.`);
      }

      const template = await tx.shiftTemplate.create({
        data: {
          organizationId,
          code,
          name: input.name.trim(),
          description: input.description ?? null,
          startTime: input.startTime.trim(),
          endTime: input.endTime.trim(),
          breakMinutes,
          crossesMidnight,
          colorHex: input.colorHex ?? null,
          locationId: input.locationId ?? null,
          departmentId: input.departmentId ?? null,
          teamId: input.teamId ?? null,
          workCenterId: input.workCenterId ?? null,
          requiredSkills: input.requiredSkills ?? [],
          isActive: input.isActive ?? true,
          createdByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "shift_template.created",
          resourceType: "ShiftTemplate",
          resourceId: template.id,
          metadata: {
            code: template.code,
            name: template.name,
            startTime: template.startTime,
            endTime: template.endTime,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return template;
    });
  }

  async listShiftTemplates(
    tenant: AuthenticatedOrganization,
    query: ListShiftTemplatesQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const items = await this.prismaService.scoped.shiftTemplate.findMany({
      where: {
        organizationId,
        ...(query.includeInactive ? {} : { isActive: true }),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
      },
      include: {
        location: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        team: { select: { id: true, slug: true, name: true } },
        workCenter: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });

    return { items };
  }

  async updateShiftTemplate(
    tenant: AuthenticatedOrganization,
    templateId: string,
    input: UpdateShiftTemplateInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.shiftTemplate.findFirst({
        where: { id: templateId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Shift template was not found.");
      }

      await this.validateShiftRelationsTx(tx, organizationId, input);

      const startTime = input.startTime ?? existing.startTime;
      const endTime = input.endTime ?? existing.endTime;
      const startMin = parseTimeToMinutes(startTime);
      const endMin = parseTimeToMinutes(endTime);
      const crossesMidnight =
        input.crossesMidnight ??
        (input.startTime !== undefined || input.endTime !== undefined
          ? endMin <= startMin
          : existing.crossesMidnight);
      const breakMinutes = input.breakMinutes ?? existing.breakMinutes;

      computeTemplateDurationMinutes(
        startTime,
        endTime,
        breakMinutes,
        crossesMidnight,
      );

      const updated = await tx.shiftTemplate.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          startTime,
          endTime,
          breakMinutes,
          crossesMidnight,
          ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
          ...(input.locationId !== undefined
            ? { locationId: input.locationId }
            : {}),
          ...(input.departmentId !== undefined
            ? { departmentId: input.departmentId }
            : {}),
          ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
          ...(input.workCenterId !== undefined
            ? { workCenterId: input.workCenterId }
            : {}),
          ...(input.requiredSkills !== undefined
            ? { requiredSkills: input.requiredSkills }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "shift_template.updated",
          resourceType: "ShiftTemplate",
          resourceId: updated.id,
          metadata: { code: updated.code } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  // ==========================================
  // Date-Specific Shifts & Roster Generation
  // ==========================================

  async createShift(
    tenant: AuthenticatedOrganization,
    input: CreateStaffShiftInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      throw new BadRequestException("Invalid shift startAt or endAt timestamp.");
    }
    if (endAt.getTime() <= startAt.getTime()) {
      throw new BadRequestException("Shift endAt must be after startAt.");
    }
    const timezone = input.timezone?.trim() || "UTC";
    if (!isValidTimeZone(timezone)) {
      throw new BadRequestException(`Invalid IANA timezone "${timezone}".`);
    }

    const totalMinutes = Math.round((endAt.getTime() - startAt.getTime()) / 60_000);
    const plannedBreakMinutes = Math.max(
      0,
      Math.floor(input.plannedBreakMinutes ?? 0),
    );
    const plannedWorkMinutes = Math.max(0, totalMinutes - plannedBreakMinutes);
    const shiftDate = input.shiftDate
      ? normalizeUtcDate(input.shiftDate)
      : normalizeUtcDate(startAt);
    const shiftNumber = (input.shiftNumber?.trim() || generateShiftCode("SHF")).toUpperCase();

    const createdShift = await this.prismaService.raw.$transaction(async (tx) => {
      await this.validateShiftRelationsTx(tx, organizationId, input);

      if (input.staffId) {
        await this.assertNoShiftConflictsTx(tx, organizationId, {
          staffId: input.staffId,
          startAt,
          endAt,
          allowTimeOffOverride: input.allowTimeOffOverride,
        });
      }

      if (!input.allowHolidayOverride) {
        const holidays = await tx.holiday.findMany({
          where: { organizationId },
        });
        const dayStr = formatUtcDateString(shiftDate);
        const matchingHoliday = holidays.find((h) => {
          if (h.locationId && input.locationId && h.locationId !== input.locationId) {
            return false;
          }
          if (formatUtcDateString(h.date) === dayStr) return true;
          return (
            h.isRecurringAnnual &&
            h.date.getUTCMonth() === shiftDate.getUTCMonth() &&
            h.date.getUTCDate() === shiftDate.getUTCDate()
          );
        });
        if (matchingHoliday && !matchingHoliday.isHalfDay) {
          throw new ConflictException(
            `Date ${dayStr} is a full-day holiday ("${matchingHoliday.name}"). Pass allowHolidayOverride=true to schedule anyway.`,
          );
        }
      }

      const publish = input.publish ?? false;
      const status = !publish
        ? StaffShiftStatus.DRAFT
        : input.staffId
          ? StaffShiftStatus.PUBLISHED
          : StaffShiftStatus.OPEN;

      const shift = await tx.staffShift.create({
        data: {
          organizationId,
          shiftNumber,
          shiftTemplateId: input.shiftTemplateId ?? null,
          staffId: input.staffId ?? null,
          locationId: input.locationId ?? null,
          departmentId: input.departmentId ?? null,
          teamId: input.teamId ?? null,
          workCenterId: input.workCenterId ?? null,
          title: input.title ?? null,
          shiftDate,
          startAt,
          endAt,
          plannedBreakMinutes,
          plannedWorkMinutes,
          timezone,
          status,
          requiredSkills: input.requiredSkills ?? [],
          notes: input.notes ?? null,
          publishedAt: publish ? new Date() : null,
          publishedByUserId: publish ? tenant.userId : null,
          createdByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
        include: this.shiftInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_shift.created",
          resourceType: "StaffShift",
          resourceId: shift.id,
          metadata: {
            shiftNumber: shift.shiftNumber,
            staffId: shift.staffId,
            status: shift.status,
            startAt: shift.startAt.toISOString(),
            endAt: shift.endAt.toISOString(),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return shift;
    });

    if (
      createdShift.status === StaffShiftStatus.OPEN ||
      createdShift.status === StaffShiftStatus.PUBLISHED
    ) {
      void this.temporalService
        ?.startStaffShiftAutomationWorkflow({
          organizationId,
          shiftId: createdShift.id,
          triggeredByUserId: tenant.userId,
          triggerSource: "SHIFT_CREATED",
        })
        .catch(() => undefined);
    }

    return createdShift;
  }

  async generateRoster(
    tenant: AuthenticatedOrganization,
    input: GenerateRosterInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const fromDate = normalizeUtcDate(input.from);
    const toDate = normalizeUtcDate(input.to);
    const dates = enumerateUtcDates(fromDate, toDate, 62);
    const weekdayFilter =
      input.weekdays && input.weekdays.length > 0
        ? new Set(input.weekdays.map((d) => d.toLowerCase()))
        : null;

    return this.prismaService.raw.$transaction(async (tx) => {
      const template = input.shiftTemplateId
        ? await tx.shiftTemplate.findFirst({
            where: {
              id: input.shiftTemplateId,
              organizationId,
              isActive: true,
            },
          })
        : null;

      if (input.shiftTemplateId && !template) {
        throw new NotFoundException("Active shift template was not found.");
      }

      const staffList =
        input.openSlotsPerDay && input.openSlotsPerDay > 0 && !input.staffIds?.length
          ? []
          : await tx.staffProfile.findMany({
              where: {
                organizationId,
                status: { in: [StaffStatus.ACTIVE] },
                ...(input.staffIds && input.staffIds.length > 0
                  ? { id: { in: input.staffIds } }
                  : {}),
                ...(input.departmentId ? { departmentId: input.departmentId } : {}),
                ...(input.teamId
                  ? {
                      teamMemberships: {
                        some: { teamId: input.teamId, isActive: true },
                      },
                    }
                  : {}),
              },
              include: { workSchedule: true },
              orderBy: { displayName: "asc" },
            });

      const [holidays, approvedTimeOff, defaultSchedule] = await Promise.all([
        tx.holiday.findMany({ where: { organizationId } }),
        staffList.length > 0
          ? tx.timeOffRequest.findMany({
              where: {
                organizationId,
                staffId: { in: staffList.map((s) => s.id) },
                status: TimeOffStatus.APPROVED,
                startDate: { lte: toDate },
                endDate: { gte: fromDate },
              },
            })
          : Promise.resolve([]),
        tx.workSchedule.findFirst({
          where: { organizationId, isDefault: true, isActive: true },
        }),
      ]);

      const fallbackDays = normalizeWorkingDays(
        defaultSchedule?.workingDays ?? DEFAULT_WORKING_DAYS,
      );

      const createdShifts: any[] = [];
      const skippedConflicts: Array<{ date: string; staffId?: string; reason: string }> = [];
      const skipHolidays = input.skipHolidays ?? true;
      const skipApprovedTimeOff = input.skipApprovedTimeOff ?? true;
      const publishImmediately = input.publishImmediately ?? false;

      for (const day of dates) {
        const dayStr = formatUtcDateString(day);
        const weekdayKey = WEEKDAY_KEYS[day.getUTCDay()] ?? "monday";
        if (weekdayFilter && !weekdayFilter.has(weekdayKey)) {
          continue;
        }

        const isHoliday = (locId?: string | null) =>
          holidays.some((h) => {
            if (h.locationId && locId && h.locationId !== locId) return false;
            if (h.isHalfDay) return false;
            if (formatUtcDateString(h.date) === dayStr) return true;
            return (
              h.isRecurringAnnual &&
              h.date.getUTCMonth() === day.getUTCMonth() &&
              h.date.getUTCDate() === day.getUTCDate()
            );
          });

        // Open shifts generation mode
        if (input.openSlotsPerDay && input.openSlotsPerDay > 0 && template) {
          const effLocId = input.locationId ?? template.locationId ?? null;
          if (skipHolidays && isHoliday(effLocId)) {
            skippedConflicts.push({ date: dayStr, reason: "Holiday" });
            continue;
          }
          const startAt = combineUtcDateAndTime(day, template.startTime);
          const endAt = combineUtcDateAndTime(
            day,
            template.endTime,
            template.crossesMidnight ? 1 : 0,
          );
          const plannedWorkMinutes = computeTemplateDurationMinutes(
            template.startTime,
            template.endTime,
            template.breakMinutes,
            template.crossesMidnight,
          );

          for (let slot = 0; slot < input.openSlotsPerDay; slot++) {
            const created = await tx.staffShift.create({
              data: {
                organizationId,
                shiftNumber: generateShiftCode("SHF"),
                shiftTemplateId: template.id,
                staffId: null,
                locationId: effLocId,
                departmentId: input.departmentId ?? template.departmentId ?? null,
                teamId: input.teamId ?? template.teamId ?? null,
                workCenterId: input.workCenterId ?? template.workCenterId ?? null,
                title: template.name,
                shiftDate: day,
                startAt,
                endAt,
                plannedBreakMinutes: template.breakMinutes,
                plannedWorkMinutes,
                timezone: input.timezone ?? "UTC",
                status: publishImmediately
                  ? StaffShiftStatus.OPEN
                  : StaffShiftStatus.DRAFT,
                requiredSkills: template.requiredSkills,
                notes: input.notes ?? null,
                publishedAt: publishImmediately ? new Date() : null,
                publishedByUserId: publishImmediately ? tenant.userId : null,
                createdByUserId: tenant.userId,
                updatedByUserId: tenant.userId,
              },
            });
            createdShifts.push(created);
          }
        }

        // Assigned staff shifts mode
        for (const staff of staffList) {
          const effLocId =
            input.locationId ?? template?.locationId ?? staff.locationId ?? null;

          if (skipHolidays && isHoliday(effLocId)) {
            skippedConflicts.push({
              date: dayStr,
              staffId: staff.id,
              reason: "Holiday",
            });
            continue;
          }

          if (skipApprovedTimeOff) {
            const onLeave = approvedTimeOff.some(
              (r) =>
                r.staffId === staff.id &&
                day.getTime() >= normalizeUtcDate(r.startDate).getTime() &&
                day.getTime() <= normalizeUtcDate(r.endDate).getTime(),
            );
            if (onLeave) {
              skippedConflicts.push({
                date: dayStr,
                staffId: staff.id,
                reason: "Approved time off",
              });
              continue;
            }
          }

          let startAt: Date;
          let endAt: Date;
          let breakMins = 0;
          let workMins = 0;
          let title = template?.name ?? "Scheduled Shift";

          if (template) {
            startAt = combineUtcDateAndTime(day, template.startTime);
            endAt = combineUtcDateAndTime(
              day,
              template.endTime,
              template.crossesMidnight ? 1 : 0,
            );
            breakMins = template.breakMinutes;
            workMins = computeTemplateDurationMinutes(
              template.startTime,
              template.endTime,
              template.breakMinutes,
              template.crossesMidnight,
            );
          } else {
            const daysMap = staff.workSchedule
              ? normalizeWorkingDays(staff.workSchedule.workingDays)
              : fallbackDays;
            const dayCfg = daysMap[weekdayKey];
            if (!dayCfg.enabled) continue;
            startAt = combineUtcDateAndTime(day, dayCfg.start);
            endAt = combineUtcDateAndTime(day, dayCfg.end);
            breakMins = dayCfg.breakMinutes;
            workMins = Math.max(
              0,
              Math.round((endAt.getTime() - startAt.getTime()) / 60_000) - breakMins,
            );
            title = staff.workSchedule?.name ?? "Standard Shift";
          }

          const existingOverlap = await tx.staffShift.findFirst({
            where: {
              organizationId,
              staffId: staff.id,
              status: {
                notIn: [StaffShiftStatus.CANCELLED, StaffShiftStatus.NO_SHOW],
              },
              startAt: { lt: endAt },
              endAt: { gt: startAt },
            },
            select: { id: true, shiftNumber: true },
          });

          if (existingOverlap) {
            skippedConflicts.push({
              date: dayStr,
              staffId: staff.id,
              reason: `Overlaps existing shift ${existingOverlap.shiftNumber}`,
            });
            continue;
          }

          const created = await tx.staffShift.create({
            data: {
              organizationId,
              shiftNumber: generateShiftCode("SHF"),
              shiftTemplateId: template?.id ?? null,
              staffId: staff.id,
              locationId: effLocId,
              departmentId:
                input.departmentId ?? template?.departmentId ?? staff.departmentId ?? null,
              teamId: input.teamId ?? template?.teamId ?? null,
              workCenterId: input.workCenterId ?? template?.workCenterId ?? null,
              title,
              shiftDate: day,
              startAt,
              endAt,
              plannedBreakMinutes: breakMins,
              plannedWorkMinutes: workMins,
              timezone: input.timezone ?? staff.timezone ?? "UTC",
              status: publishImmediately
                ? StaffShiftStatus.PUBLISHED
                : StaffShiftStatus.DRAFT,
              requiredSkills: template?.requiredSkills ?? [],
              notes: input.notes ?? null,
              publishedAt: publishImmediately ? new Date() : null,
              publishedByUserId: publishImmediately ? tenant.userId : null,
              createdByUserId: tenant.userId,
              updatedByUserId: tenant.userId,
            },
          });
          createdShifts.push(created);
        }
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_shift.roster_generated",
          resourceType: "StaffShift",
          metadata: {
            from: formatUtcDateString(fromDate),
            to: formatUtcDateString(toDate),
            createdCount: createdShifts.length,
            skippedCount: skippedConflicts.length,
            published: publishImmediately,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        createdCount: createdShifts.length,
        skippedCount: skippedConflicts.length,
        shifts: createdShifts,
        skipped: skippedConflicts,
      };
    });
  }

  async listShifts(tenant: AuthenticatedOrganization, query: ListShiftsQuery) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 200);

    const rows = await this.prismaService.scoped.staffShift.findMany({
      where: {
        organizationId,
        ...(query.staffId ? { staffId: query.staffId } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        ...(query.teamId ? { teamId: query.teamId } : {}),
        ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
        ...(query.openOnly
          ? { status: StaffShiftStatus.OPEN, staffId: null }
          : query.status
            ? { status: query.status }
            : {}),
        ...(query.from || query.to
          ? {
              shiftDate: {
                ...(query.from ? { gte: normalizeUtcDate(query.from) } : {}),
                ...(query.to ? { lte: normalizeUtcDate(query.to) } : {}),
              },
            }
          : {}),
      },
      include: this.shiftInclude(),
      orderBy: [{ startAt: "asc" }, { id: "asc" }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  async getShift(tenant: AuthenticatedOrganization, shiftId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const shift = await this.prismaService.scoped.staffShift.findFirst({
      where: { id: shiftId, organizationId },
      include: {
        ...this.shiftInclude(),
        attendanceLogs: { orderBy: { clockInAt: "asc" } },
        swapRequestsFrom: {
          include: {
            requesterStaff: { select: { id: true, displayName: true } },
            targetStaff: { select: { id: true, displayName: true } },
          },
          orderBy: { createdAt: "desc" },
        },
        workItems: {
          select: {
            id: true,
            itemNumber: true,
            title: true,
            status: true,
            priority: true,
            estimatedMinutes: true,
            actualMinutes: true,
          },
        },
      },
    });
    if (!shift) {
      throw new NotFoundException("Staff shift was not found.");
    }
    return shift;
  }

  async updateShift(
    tenant: AuthenticatedOrganization,
    shiftId: string,
    input: UpdateStaffShiftInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.staffShift.findFirst({
        where: { id: shiftId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Staff shift was not found.");
      }
      if (
        existing.status === StaffShiftStatus.COMPLETED ||
        existing.status === StaffShiftStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot modify a shift in status "${existing.status}".`,
        );
      }

      await this.validateShiftRelationsTx(tx, organizationId, input);

      const startAt = input.startAt ? new Date(input.startAt) : existing.startAt;
      const endAt = input.endAt ? new Date(input.endAt) : existing.endAt;
      if (endAt.getTime() <= startAt.getTime()) {
        throw new BadRequestException("Shift endAt must be after startAt.");
      }

      const staffId =
        input.staffId !== undefined ? input.staffId : existing.staffId;
      if (staffId) {
        await this.assertNoShiftConflictsTx(tx, organizationId, {
          staffId,
          startAt,
          endAt,
          excludeShiftId: existing.id,
          allowTimeOffOverride: input.allowTimeOffOverride,
        });
      }

      const plannedBreakMinutes =
        input.plannedBreakMinutes ?? existing.plannedBreakMinutes;
      const plannedWorkMinutes = Math.max(
        0,
        Math.round((endAt.getTime() - startAt.getTime()) / 60_000) -
          plannedBreakMinutes,
      );

      let nextStatus = existing.status;
      if (existing.status === StaffShiftStatus.OPEN && staffId) {
        nextStatus = StaffShiftStatus.PUBLISHED;
      } else if (
        (existing.status === StaffShiftStatus.PUBLISHED ||
          existing.status === StaffShiftStatus.CLAIMED) &&
        staffId === null
      ) {
        nextStatus = StaffShiftStatus.OPEN;
      }

      const updated = await tx.staffShift.update({
        where: { id: existing.id },
        data: {
          ...(input.staffId !== undefined ? { staffId } : {}),
          ...(input.locationId !== undefined
            ? { locationId: input.locationId }
            : {}),
          ...(input.departmentId !== undefined
            ? { departmentId: input.departmentId }
            : {}),
          ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
          ...(input.workCenterId !== undefined
            ? { workCenterId: input.workCenterId }
            : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          shiftDate: normalizeUtcDate(startAt),
          startAt,
          endAt,
          plannedBreakMinutes,
          plannedWorkMinutes,
          ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
          ...(input.requiredSkills !== undefined
            ? { requiredSkills: input.requiredSkills }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          status: nextStatus,
          updatedByUserId: tenant.userId,
        },
        include: this.shiftInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_shift.updated",
          resourceType: "StaffShift",
          resourceId: updated.id,
          metadata: {
            shiftNumber: updated.shiftNumber,
            staffId: updated.staffId,
            status: updated.status,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async publishShifts(
    tenant: AuthenticatedOrganization,
    input: PublishShiftsInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const publishResult = await this.prismaService.raw.$transaction(async (tx) => {
      const drafts = await tx.staffShift.findMany({
        where: {
          organizationId,
          status: StaffShiftStatus.DRAFT,
          ...(input.shiftIds && input.shiftIds.length > 0
            ? { id: { in: input.shiftIds } }
            : {}),
          ...(input.locationId ? { locationId: input.locationId } : {}),
          ...(input.departmentId ? { departmentId: input.departmentId } : {}),
          ...(input.from || input.to
            ? {
                shiftDate: {
                  ...(input.from ? { gte: normalizeUtcDate(input.from) } : {}),
                  ...(input.to ? { lte: normalizeUtcDate(input.to) } : {}),
                },
              }
            : {}),
        },
      });

      const now = new Date();
      const published: any[] = [];
      for (const s of drafts) {
        const nextStatus = s.staffId
          ? StaffShiftStatus.PUBLISHED
          : StaffShiftStatus.OPEN;
        const upd = await tx.staffShift.update({
          where: { id: s.id },
          data: {
            status: nextStatus,
            publishedAt: now,
            publishedByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
          },
        });
        published.push(upd);
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_shift.published",
          resourceType: "StaffShift",
          metadata: {
            publishedCount: published.length,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { publishedCount: published.length, shifts: published };
    });

    if (publishResult.publishedCount > 0) {
      void this.temporalService
        ?.startStaffShiftAutomationWorkflow({
          organizationId,
          shiftId: publishResult.shifts[0]?.id ?? null,
          triggeredByUserId: tenant.userId,
          triggerSource: "SHIFTS_PUBLISHED",
        })
        .catch(() => undefined);

      const assignedStaffIds = Array.from(
        new Set(
          publishResult.shifts
            .map((s) => s.staffId)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      if (assignedStaffIds.length > 0) {
        void this.notificationsService
          ?.notifyUsers({
            organizationId,
            staffIds: assignedStaffIds,
            category: StaffNotificationCategory.SHIFT,
            severity: NotificationSeverity.INFO,
            title: "Shifts published",
            body: `Your upcoming schedule has been published (${publishResult.publishedCount} shift${publishResult.publishedCount === 1 ? "" : "s"}).`,
            targetType: "StaffShift",
            referenceId: publishResult.shifts[0]?.id ?? null,
          })
          .catch(() => undefined);
      }
    }

    return publishResult;
  }

  async claimOpenShift(
    tenant: AuthenticatedOrganization,
    shiftId: string,
    input: ClaimOpenShiftInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const shift = await tx.staffShift.findFirst({
        where: { id: shiftId, organizationId },
      });
      if (!shift) {
        throw new NotFoundException("Staff shift was not found.");
      }
      if (shift.status !== StaffShiftStatus.OPEN || shift.staffId !== null) {
        throw new ConflictException("Shift is not open for claiming.");
      }

      const canAssignOthers = hasOrganizationPermission(
        tenant.role,
        { workShift: ["update"] },
        tenant.grantedScopes,
      );
      const targetStaffId = await this.resolveCurrentStaffId(
        tx,
        organizationId,
        tenant,
        canAssignOthers ? input.staffId : undefined,
      );

      const staff = await tx.staffProfile.findUniqueOrThrow({
        where: { id: targetStaffId },
        select: { id: true, skills: true, displayName: true },
      });

      if (shift.requiredSkills.length > 0) {
        const missingSkills = shift.requiredSkills.filter(
          (skill) => !staff.skills.includes(skill),
        );
        if (missingSkills.length > 0) {
          throw new BadRequestException(
            `Staff member lacks required shift skills: ${missingSkills.join(", ")}.`,
          );
        }
      }

      await this.assertNoShiftConflictsTx(tx, organizationId, {
        staffId: staff.id,
        startAt: shift.startAt,
        endAt: shift.endAt,
        excludeShiftId: shift.id,
      });

      const updated = await tx.staffShift.update({
        where: { id: shift.id },
        data: {
          staffId: staff.id,
          claimedByStaffId: staff.id,
          claimedAt: new Date(),
          status: StaffShiftStatus.CLAIMED,
          updatedByUserId: tenant.userId,
        },
        include: this.shiftInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_shift.claimed",
          resourceType: "StaffShift",
          resourceId: updated.id,
          metadata: {
            shiftNumber: updated.shiftNumber,
            claimedByStaffId: staff.id,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async cancelShift(
    tenant: AuthenticatedOrganization,
    shiftId: string,
    reason?: string | null,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const cancelled = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.staffShift.findFirst({
        where: { id: shiftId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Staff shift was not found.");
      }
      if (existing.status === StaffShiftStatus.COMPLETED) {
        throw new BadRequestException("Cannot cancel an already completed shift.");
      }

      const updated = await tx.staffShift.update({
        where: { id: existing.id },
        data: {
          status: StaffShiftStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: reason ?? null,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.shiftSwapRequest.updateMany({
        where: {
          organizationId,
          shiftId: existing.id,
          status: {
            in: [
              ShiftSwapRequestStatus.PENDING_PEER,
              ShiftSwapRequestStatus.PENDING_APPROVAL,
            ],
          },
        },
        data: { status: ShiftSwapRequestStatus.CANCELLED },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_shift.cancelled",
          resourceType: "StaffShift",
          resourceId: updated.id,
          metadata: {
            shiftNumber: updated.shiftNumber,
            reason: reason ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });

    if (cancelled.staffId) {
      void this.notificationsService
        ?.notifyUsers({
          organizationId,
          staffIds: [cancelled.staffId],
          excludeUserIds: [tenant.userId],
          category: StaffNotificationCategory.SHIFT,
          severity: NotificationSeverity.WARNING,
          title: "Shift cancelled",
          body: `Shift ${cancelled.shiftNumber} has been cancelled.${reason ? ` Reason: ${reason}` : ""}`,
          targetType: "StaffShift",
          referenceId: cancelled.id,
        })
        .catch(() => undefined);
    }

    return cancelled;
  }

  // ==========================================
  // Shift Swap & Open Offer Requests
  // ==========================================

  async createSwapRequest(
    tenant: AuthenticatedOrganization,
    shiftId: string,
    input: CreateSwapRequestInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const createdSwap = await this.prismaService.raw.$transaction(async (tx) => {
      const shift = await tx.staffShift.findFirst({
        where: { id: shiftId, organizationId },
      });
      if (!shift) {
        throw new NotFoundException("Staff shift was not found.");
      }
      if (!shift.staffId) {
        throw new BadRequestException("Only assigned shifts can be swapped or offered.");
      }
      if (
        shift.status === StaffShiftStatus.CANCELLED ||
        shift.status === StaffShiftStatus.COMPLETED
      ) {
        throw new BadRequestException(
          `Cannot request swap for shift in status "${shift.status}".`,
        );
      }

      const requestType =
        input.requestType ??
        (input.targetStaffId || input.targetShiftId
          ? ShiftSwapRequestType.DIRECT_SWAP
          : ShiftSwapRequestType.OPEN_OFFER);

      if (input.targetStaffId) {
        const targetStaff = await tx.staffProfile.findFirst({
          where: { id: input.targetStaffId, organizationId, status: StaffStatus.ACTIVE },
        });
        if (!targetStaff) {
          throw new NotFoundException("Target staff member not found or inactive.");
        }
        if (targetStaff.id === shift.staffId) {
          throw new BadRequestException("Cannot swap a shift with the same staff member.");
        }
      }

      if (input.targetShiftId) {
        const targetShift = await tx.staffShift.findFirst({
          where: { id: input.targetShiftId, organizationId },
        });
        if (!targetShift) {
          throw new NotFoundException("Target swap shift was not found.");
        }
      }

      const initialStatus =
        requestType === ShiftSwapRequestType.DIRECT_SWAP && input.targetStaffId
          ? ShiftSwapRequestStatus.PENDING_PEER
          : ShiftSwapRequestStatus.PENDING_APPROVAL;

      const swap = await tx.shiftSwapRequest.create({
        data: {
          organizationId,
          shiftId: shift.id,
          requestType,
          requesterStaffId: shift.staffId,
          targetStaffId: input.targetStaffId ?? null,
          targetShiftId: input.targetShiftId ?? null,
          status: initialStatus,
          reason: input.reason ?? null,
        },
        include: {
          shift: true,
          requesterStaff: { select: { id: true, displayName: true } },
          targetStaff: { select: { id: true, displayName: true } },
          targetShift: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "work_shift.swap_requested",
          resourceType: "ShiftSwapRequest",
          resourceId: swap.id,
          metadata: {
            shiftId: shift.id,
            requestType,
            status: swap.status,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return swap;
    });

    if (createdSwap.targetStaffId) {
      void this.notificationsService
        ?.notifyUsers({
          organizationId,
          staffIds: [createdSwap.targetStaffId],
          excludeUserIds: [tenant.userId],
          category: StaffNotificationCategory.SHIFT,
          severity: NotificationSeverity.INFO,
          title: "Shift swap requested",
          body: `${createdSwap.requesterStaff?.displayName ?? "A teammate"} requested a swap for shift ${createdSwap.shift?.shiftNumber ?? ""}.`.trim(),
          targetType: "ShiftSwapRequest",
          referenceId: createdSwap.id,
        })
        .catch(() => undefined);
    } else {
      void this.notificationsService
        ?.notifyUsers({
          organizationId,
          roles: ["owner", "admin", "manager"],
          excludeUserIds: [tenant.userId],
          category: StaffNotificationCategory.APPROVAL,
          severity: NotificationSeverity.INFO,
          title: "Open shift offer pending approval",
          body: `Shift ${createdSwap.shift?.shiftNumber ?? ""} has an open swap offer awaiting review.`,
          targetType: "ShiftSwapRequest",
          referenceId: createdSwap.id,
        })
        .catch(() => undefined);
    }

    return createdSwap;
  }

  async respondToSwapRequest(
    tenant: AuthenticatedOrganization,
    swapId: string,
    input: RespondSwapRequestInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const responded = await this.prismaService.raw.$transaction(async (tx) => {
      const swap = await tx.shiftSwapRequest.findFirst({
        where: { id: swapId, organizationId },
      });
      if (!swap) {
        throw new NotFoundException("Shift swap request was not found.");
      }
      if (swap.status !== ShiftSwapRequestStatus.PENDING_PEER) {
        throw new BadRequestException(
          `Swap request is in status "${swap.status}" and is not awaiting peer response.`,
        );
      }

      const nextStatus = input.accept
        ? ShiftSwapRequestStatus.PENDING_APPROVAL
        : ShiftSwapRequestStatus.REJECTED;

      const updated = await tx.shiftSwapRequest.update({
        where: { id: swap.id },
        data: {
          status: nextStatus,
          peerRespondedAt: new Date(),
          reviewNote: input.note ?? swap.reviewNote,
        },
        include: {
          shift: true,
          requesterStaff: { select: { id: true, displayName: true } },
          targetStaff: { select: { id: true, displayName: true } },
          targetShift: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: input.accept ? "work_shift.swap_peer_accepted" : "work_shift.swap_peer_declined",
          resourceType: "ShiftSwapRequest",
          resourceId: updated.id,
          metadata: { status: updated.status } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });

    if (responded.status === ShiftSwapRequestStatus.PENDING_APPROVAL) {
      void this.notificationsService
        ?.notifyUsers({
          organizationId,
          roles: ["owner", "admin", "manager"],
          excludeUserIds: [tenant.userId],
          category: StaffNotificationCategory.APPROVAL,
          severity: NotificationSeverity.INFO,
          title: "Shift swap ready for approval",
          body: `A peer accepted a swap for shift ${responded.shift?.shiftNumber ?? ""}. Review required.`,
          targetType: "ShiftSwapRequest",
          referenceId: responded.id,
        })
        .catch(() => undefined);
    }
    void this.notificationsService
      ?.notifyUsers({
        organizationId,
        staffIds: [responded.requesterStaffId],
        excludeUserIds: [tenant.userId],
        category: StaffNotificationCategory.SHIFT,
        severity: input.accept
          ? NotificationSeverity.SUCCESS
          : NotificationSeverity.WARNING,
        title: input.accept ? "Shift swap accepted" : "Shift swap declined",
        body: input.accept
          ? `${responded.targetStaff?.displayName ?? "Your teammate"} accepted your swap for ${responded.shift?.shiftNumber ?? "your shift"}. Awaiting manager approval.`
          : `${responded.targetStaff?.displayName ?? "Your teammate"} declined your swap request.`,
        targetType: "ShiftSwapRequest",
        referenceId: responded.id,
      })
      .catch(() => undefined);

    return responded;
  }

  async reviewSwapRequest(
    tenant: AuthenticatedOrganization,
    swapId: string,
    input: ReviewSwapRequestInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const swap = await tx.shiftSwapRequest.findFirst({
        where: { id: swapId, organizationId },
        include: { shift: true, targetShift: true },
      });
      if (!swap) {
        throw new NotFoundException("Shift swap request was not found.");
      }
      if (
        swap.status !== ShiftSwapRequestStatus.PENDING_APPROVAL &&
        swap.status !== ShiftSwapRequestStatus.PENDING_PEER
      ) {
        throw new BadRequestException(
          `Cannot review swap request in status "${swap.status}".`,
        );
      }

      const now = new Date();
      if (!input.approve) {
        const rejected = await tx.shiftSwapRequest.update({
          where: { id: swap.id },
          data: {
            status: ShiftSwapRequestStatus.REJECTED,
            reviewedByUserId: tenant.userId,
            reviewedAt: now,
            reviewNote: input.note ?? null,
          },
          include: {
            shift: true,
            requesterStaff: { select: { id: true, displayName: true } },
            targetStaff: { select: { id: true, displayName: true } },
            targetShift: true,
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: this.auditActorUserId(tenant),
            action: "work_shift.swap_rejected",
            resourceType: "ShiftSwapRequest",
            resourceId: rejected.id,
            metadata: { note: input.note ?? null } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });
        return rejected;
      }

      if (swap.requestType === ShiftSwapRequestType.OPEN_OFFER && !swap.targetStaffId) {
        await tx.staffShift.update({
          where: { id: swap.shiftId },
          data: {
            staffId: null,
            status: StaffShiftStatus.OPEN,
            updatedByUserId: tenant.userId,
          },
        });
      } else if (swap.targetStaffId) {
        await this.assertNoShiftConflictsTx(tx, organizationId, {
          staffId: swap.targetStaffId,
          startAt: swap.shift.startAt,
          endAt: swap.shift.endAt,
          excludeShiftId: swap.targetShiftId ?? swap.shiftId,
        });

        await tx.staffShift.update({
          where: { id: swap.shiftId },
          data: {
            staffId: swap.targetStaffId,
            updatedByUserId: tenant.userId,
          },
        });

        if (swap.targetShiftId && swap.targetShift) {
          await this.assertNoShiftConflictsTx(tx, organizationId, {
            staffId: swap.requesterStaffId,
            startAt: swap.targetShift.startAt,
            endAt: swap.targetShift.endAt,
            excludeShiftId: swap.shiftId,
          });
          await tx.staffShift.update({
            where: { id: swap.targetShiftId },
            data: {
              staffId: swap.requesterStaffId,
              updatedByUserId: tenant.userId,
            },
          });
        }
      }

      const approved = await tx.shiftSwapRequest.update({
        where: { id: swap.id },
        data: {
          status: ShiftSwapRequestStatus.APPROVED,
          reviewedByUserId: tenant.userId,
          reviewedAt: now,
          reviewNote: input.note ?? null,
        },
        include: {
          shift: true,
          requesterStaff: { select: { id: true, displayName: true } },
          targetStaff: { select: { id: true, displayName: true } },
          targetShift: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "work_shift.swap_approved",
          resourceType: "ShiftSwapRequest",
          resourceId: approved.id,
          metadata: {
            shiftId: approved.shiftId,
            targetStaffId: approved.targetStaffId,
            targetShiftId: approved.targetShiftId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return approved;
    });

    void this.temporalService
      ?.signalApprovalResolved(organizationId, "SHIFT_SWAP", result.id)
      .catch(() => undefined);

    const swapRecipients = [
      result.requesterStaffId,
      result.targetStaffId,
    ].filter((id): id is string => Boolean(id));
    if (swapRecipients.length > 0) {
      const approved = result.status === ShiftSwapRequestStatus.APPROVED;
      void this.notificationsService
        ?.notifyUsers({
          organizationId,
          staffIds: swapRecipients,
          excludeUserIds: [tenant.userId],
          category: StaffNotificationCategory.APPROVAL,
          severity: approved
            ? NotificationSeverity.SUCCESS
            : NotificationSeverity.WARNING,
          title: approved ? "Shift swap approved" : "Shift swap rejected",
          body: approved
            ? `Your shift swap request for ${result.shift?.shiftNumber ?? "your shift"} was approved.`
            : `Your shift swap request for ${result.shift?.shiftNumber ?? "your shift"} was declined.${result.reviewNote ? ` Note: ${result.reviewNote}` : ""}`,
          targetType: "ShiftSwapRequest",
          referenceId: result.id,
        })
        .catch(() => undefined);
    }

    return result;
  }

  async listSwapRequests(
    tenant: AuthenticatedOrganization,
    query: ListSwapRequestsQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const rows = await this.prismaService.scoped.shiftSwapRequest.findMany({
      where: {
        organizationId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.shiftId ? { shiftId: query.shiftId } : {}),
        ...(query.staffId
          ? {
              OR: [
                { requesterStaffId: query.staffId },
                { targetStaffId: query.staffId },
              ],
            }
          : {}),
      },
      include: {
        shift: { select: { id: true, shiftNumber: true, startAt: true, endAt: true } },
        requesterStaff: { select: { id: true, displayName: true } },
        targetStaff: { select: { id: true, displayName: true } },
        targetShift: { select: { id: true, shiftNumber: true, startAt: true, endAt: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  // ==========================================
  // Attendance & Clock-In / Clock-Out
  // ==========================================

  async clockIn(
    tenant: AuthenticatedOrganization,
    input: ClockInInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const clockInAt = input.clockInAt ? new Date(input.clockInAt) : new Date();
    if (Number.isNaN(clockInAt.getTime())) {
      throw new BadRequestException("Invalid clockInAt timestamp.");
    }

    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const policy = await this.getPolicyOrDefaultTx(tx, organizationId);
      const staffId = await this.resolveCurrentStaffId(
        tx,
        organizationId,
        tenant,
        input.staffId,
      );

      const openAttendance = await tx.staffAttendanceLog.findFirst({
        where: {
          organizationId,
          staffId,
          status: { in: [AttendanceLogStatus.CLOCKED_IN, AttendanceLogStatus.ON_BREAK] },
        },
      });
      if (openAttendance) {
        throw new ConflictException(
          "Staff member is already clocked in. Clock out before starting a new attendance session.",
        );
      }

      let matchedShift = input.shiftId
        ? await tx.staffShift.findFirst({
            where: { id: input.shiftId, organizationId },
          })
        : null;

      if (input.shiftId && !matchedShift) {
        throw new NotFoundException("Referenced staff shift was not found.");
      }
      if (matchedShift && matchedShift.staffId && matchedShift.staffId !== staffId) {
        throw new BadRequestException("Shift is assigned to a different staff member.");
      }

      if (!matchedShift) {
        const windowStart = new Date(clockInAt.getTime() - 4 * 3_600_000);
        const windowEnd = new Date(clockInAt.getTime() + 4 * 3_600_000);
        matchedShift = await tx.staffShift.findFirst({
          where: {
            organizationId,
            staffId,
            status: { in: [StaffShiftStatus.PUBLISHED, StaffShiftStatus.CLAIMED] },
            startAt: { lte: windowEnd },
            endAt: { gte: windowStart },
          },
          orderBy: { startAt: "asc" },
        });
      }

      if (!matchedShift && policy.requireScheduledShiftForClockIn) {
        if (!input.allowUnscheduledOverride) {
          throw new BadRequestException({
            code: "SCHEDULED_SHIFT_REQUIRED",
            message:
              "Organization policy requires a scheduled shift to clock in.",
          });
        }
        if (
          !hasOrganizationPermission(tenant.role, {
            workShift: ["approveAttendance"],
          })
        ) {
          throw new ForbiddenException(
            "Unscheduled shift override requires attendance approval permission.",
          );
        }
      }

      if (matchedShift) {
        const windowOpensAt = new Date(
          matchedShift.startAt.getTime() -
            policy.earlyCheckInWindowMinutes * 60_000,
        );
        const windowClosesAt = new Date(
          matchedShift.startAt.getTime() +
            policy.lateCheckInCutoffMinutes * 60_000,
        );
        if (clockInAt.getTime() < windowOpensAt.getTime()) {
          throw new BadRequestException({
            code: "CHECK_IN_WINDOW_NOT_OPEN",
            message: `Check-in window opens ${policy.earlyCheckInWindowMinutes} minutes before shift start.`,
            windowOpensAt: windowOpensAt.toISOString(),
          });
        }
        if (clockInAt.getTime() > windowClosesAt.getTime()) {
          if (!input.allowUnscheduledOverride) {
            throw new BadRequestException({
              code: "CHECK_IN_WINDOW_CLOSED",
              message: `Check-in window closed ${policy.lateCheckInCutoffMinutes} minutes after shift start.`,
              windowClosesAt: windowClosesAt.toISOString(),
            });
          }
          if (
            !hasOrganizationPermission(tenant.role, {
              workShift: ["approveAttendance"],
            })
          ) {
            throw new ForbiddenException(
              "Late check-in window override requires attendance approval permission.",
            );
          }
        }
      }

      const staffProfile = await tx.staffProfile.findFirst({
        where: { id: staffId, organizationId },
        select: { id: true, locationId: true },
      });

      const resolvedLocationId =
        input.locationId ??
        matchedShift?.locationId ??
        staffProfile?.locationId ??
        null;
      if (
        policy.requireLocationMatch &&
        matchedShift?.locationId &&
        input.locationId &&
        input.locationId !== matchedShift.locationId
      ) {
        throw new BadRequestException({
          code: "SHIFT_LOCATION_MISMATCH",
          message:
            "Clock-in locationId does not match the scheduled shift location.",
        });
      }

      // Registered device verification
      let verifiedDeviceId: string | null = null;
      let verifiedSessionId: string | null = null;

      if (
        input.deviceCheckInSessionId &&
        (tx as any).deviceCheckInSession?.findFirst
      ) {
        const session = await (tx as any).deviceCheckInSession.findFirst({
          where: {
            id: input.deviceCheckInSessionId,
            organizationId,
            staffId,
            status: DeviceCheckInStatus.ACTIVE,
            expiresAt: { gt: clockInAt },
          },
        });
        if (!session) {
          throw new BadRequestException({
            code: "INVALID_DEVICE_CHECK_IN_SESSION",
            message:
              "Provided device check-in session is invalid or has expired.",
          });
        }
        verifiedSessionId = session.id;
        verifiedDeviceId = session.deviceId;
      } else if (
        input.deviceId &&
        (tx as any).registeredDevice?.findFirst
      ) {
        const device = await (tx as any).registeredDevice.findFirst({
          where: {
            id: input.deviceId,
            organizationId,
            status: RegisteredDeviceStatus.ACTIVE,
          },
        });
        if (!device) {
          throw new BadRequestException({
            code: "INVALID_REGISTERED_DEVICE",
            message: "Registered device is not active or was not found.",
          });
        }
        verifiedDeviceId = device.id;
        if ((tx as any).deviceCheckInSession?.findFirst) {
          const activeSession = await (tx as any).deviceCheckInSession.findFirst({
            where: {
              organizationId,
              staffId,
              deviceId: device.id,
              status: DeviceCheckInStatus.ACTIVE,
              expiresAt: { gt: clockInAt },
            },
            orderBy: { createdAt: "desc" },
          });
          if (activeSession) {
            verifiedSessionId = activeSession.id;
          }
        }
      } else if (
        policy.requireRegisteredDeviceCheckIn &&
        (tx as any).deviceCheckInSession?.findFirst
      ) {
        const activeSession = await (tx as any).deviceCheckInSession.findFirst({
          where: {
            organizationId,
            staffId,
            status: DeviceCheckInStatus.ACTIVE,
            expiresAt: { gt: clockInAt },
          },
          orderBy: { createdAt: "desc" },
        });
        if (activeSession) {
          verifiedSessionId = activeSession.id;
          verifiedDeviceId = activeSession.deviceId;
        }
      }

      if (policy.requireRegisteredDeviceCheckIn && !verifiedSessionId) {
        throw new BadRequestException({
          code: "DEVICE_CHECK_IN_REQUIRED",
          message:
            "Organization policy requires an active registered device check-in session before clocking in.",
        });
      }

      // Geofence evaluation
      const hasCoords =
        input.latitude !== undefined && input.longitude !== undefined;
      let checkInDistanceMeters: number | null = null;
      let geofenceStatus = hasCoords ? "NOT_CONFIGURED" : "NO_COORDINATES";
      let locationHasCoords = false;
      let effectiveRadiusMeters = policy.defaultGeofenceRadiusMeters;

      if (
        policy.geofenceEnforcementMode === GeofenceEnforcementMode.STRICT &&
        !hasCoords
      ) {
        throw new BadRequestException({
          code: "GEOFENCE_COORDINATES_REQUIRED",
          message:
            "GPS coordinates (latitude and longitude) are required under STRICT geofence policy.",
        });
      }

      if (resolvedLocationId && (tx as any).location?.findFirst) {
        const loc = await (tx as any).location.findFirst({
          where: { id: resolvedLocationId, organizationId },
          select: {
            id: true,
            code: true,
            name: true,
            latitude: true,
            longitude: true,
            geofenceRadiusMeters: true,
          },
        });
        if (loc && loc.latitude != null && loc.longitude != null) {
          locationHasCoords = true;
          effectiveRadiusMeters =
            loc.geofenceRadiusMeters ?? policy.defaultGeofenceRadiusMeters;
          if (hasCoords) {
            checkInDistanceMeters = haversineDistanceMeters(
              input.latitude!,
              input.longitude!,
              loc.latitude,
              loc.longitude,
            );
            geofenceStatus =
              checkInDistanceMeters <= effectiveRadiusMeters
                ? "INSIDE"
                : "OUTSIDE_GEOFENCE";
          }
        } else if (
          policy.geofenceEnforcementMode === GeofenceEnforcementMode.STRICT
        ) {
          throw new BadRequestException({
            code: "LOCATION_GEOFENCE_NOT_CONFIGURED",
            message:
              "Location geofence coordinates must be configured when STRICT geofencing is enabled.",
          });
        }
      } else if (
        policy.geofenceEnforcementMode === GeofenceEnforcementMode.STRICT
      ) {
        throw new BadRequestException({
          code: "LOCATION_REQUIRED_FOR_GEOFENCE",
          message:
            "A location is required for STRICT geofence verification.",
        });
      }

      if (
        policy.geofenceEnforcementMode === GeofenceEnforcementMode.STRICT &&
        geofenceStatus === "OUTSIDE_GEOFENCE"
      ) {
        throw new ForbiddenException({
          code: "OUTSIDE_GEOFENCE",
          message: `Clock-in location is ${checkInDistanceMeters}m away from the site center, exceeding allowed geofence radius (${effectiveRadiusMeters}m).`,
          distanceMeters: checkInDistanceMeters,
          allowedRadiusMeters: effectiveRadiusMeters,
        });
      }

      // Timesheet period lock guard & automatic period binding
      let matchedPeriodId: string | null = null;
      if ((tx as any).timesheetPeriod?.findFirst) {
        const dayStart = normalizeUtcDate(clockInAt);
        const matchingPeriod = await (tx as any).timesheetPeriod.findFirst({
          where: {
            organizationId,
            fromDate: { lte: clockInAt },
            toDate: { gte: dayStart },
            ...(resolvedLocationId
              ? { OR: [{ locationId: resolvedLocationId }, { locationId: null }] }
              : {}),
          },
          orderBy: { createdAt: "desc" },
        });
        if (matchingPeriod) {
          if (matchingPeriod.status === TimesheetPeriodStatus.LOCKED) {
            throw new ConflictException({
              code: "TIMESHEET_PERIOD_LOCKED",
              message: "Cannot clock in inside a LOCKED timesheet period.",
            });
          }
          matchedPeriodId = matchingPeriod.id;
        }
      }

      const config = await tx.performanceScoringConfig.findUnique({
        where: { organizationId },
      });
      const graceMins = config?.lateGraceMinutes ?? 10;

      let lateMinutes = 0;
      if (matchedShift) {
        const diffMins = Math.floor(
          (clockInAt.getTime() - matchedShift.startAt.getTime()) / 60_000,
        );
        lateMinutes = diffMins > graceMins ? diffMins : 0;

        await tx.staffShift.update({
          where: { id: matchedShift.id },
          data: {
            status: StaffShiftStatus.IN_PROGRESS,
            updatedByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
          },
        });
      }

      const lateException = lateMinutes > policy.lateApprovalThresholdMinutes;
      const geoException =
        policy.geofenceEnforcementMode === GeofenceEnforcementMode.WARN &&
        (geofenceStatus === "OUTSIDE_GEOFENCE" ||
          (geofenceStatus === "NO_COORDINATES" && locationHasCoords));
      const unscheduledException = Boolean(
        policy.id &&
          (!matchedShift || input.allowUnscheduledOverride) &&
          policy.requireManagerApprovalForExceptions,
      );
      const approvalStatus =
        policy.requireManagerApprovalForExceptions &&
        (lateException || geoException || unscheduledException)
          ? AttendanceApprovalStatus.PENDING_APPROVAL
          : AttendanceApprovalStatus.AUTO_APPROVED;

      const exceptionReasons: string[] = [];
      if (geofenceStatus === "OUTSIDE_GEOFENCE") {
        exceptionReasons.push("OUTSIDE_GEOFENCE");
      } else if (geofenceStatus === "NO_COORDINATES" && locationHasCoords) {
        exceptionReasons.push("NO_GPS_COORDINATES");
      }
      if (lateException) {
        exceptionReasons.push("LATE_ARRIVAL");
      }
      if (unscheduledException) {
        exceptionReasons.push("UNSCHEDULED_SHIFT");
      }

      const verificationMethod =
        input.verificationMethod ??
        (verifiedSessionId || verifiedDeviceId
          ? ShiftVerificationMethod.KIOSK_PIN
          : hasCoords
            ? ShiftVerificationMethod.GEO
            : ShiftVerificationMethod.SELF);

      const log = await tx.staffAttendanceLog.create({
        data: {
          organizationId,
          staffId,
          shiftId: matchedShift?.id ?? null,
          locationId: resolvedLocationId,
          workCenterId:
            input.workCenterId ?? matchedShift?.workCenterId ?? null,
          status: AttendanceLogStatus.CLOCKED_IN,
          clockInAt,
          lateMinutes,
          verificationMethod,
          registeredDeviceId: verifiedDeviceId,
          deviceCheckInSessionId: verifiedSessionId,
          checkInLatitude: input.latitude ?? null,
          checkInLongitude: input.longitude ?? null,
          checkInDistanceMeters,
          geofenceStatus,
          approvalStatus,
          timesheetPeriodId: matchedPeriodId,
          notes: input.notes ?? null,
        },
        include: {
          staff: { select: { id: true, displayName: true, employeeCode: true } },
          location: {
            select: {
              id: true,
              code: true,
              name: true,
              latitude: true,
              longitude: true,
              geofenceRadiusMeters: true,
            },
          },
          shift: {
            select: {
              id: true,
              shiftNumber: true,
              startAt: true,
              endAt: true,
              plannedWorkMinutes: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "attendance.clocked_in",
          resourceType: "StaffAttendanceLog",
          resourceId: log.id,
          metadata: {
            staffId,
            shiftId: log.shiftId,
            lateMinutes,
            verificationMethod,
            geofenceStatus,
            checkInDistanceMeters,
            approvalStatus,
            exceptionReasons,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { log, policy, exceptionReasons, effectiveRadiusMeters };
    });

    if (result.log.approvalStatus === AttendanceApprovalStatus.PENDING_APPROVAL) {
      void this.temporalService
        ?.startApprovalEscalationWorkflow({
          organizationId,
          entityType: "ATTENDANCE_APPROVAL",
          entityId: result.log.id,
          title: `Attendance check-in exception (${result.log.staff?.displayName ?? result.log.staffId})`,
          escalateAfterMinutes: result.policy.approvalEscalationMinutes,
          triggeredByUserId: tenant.userId,
        })
        .catch(() => undefined);
    }

    return {
      ...result.log,
      exceptionReasons: result.exceptionReasons,
      effectiveGeofenceRadiusMeters: result.effectiveRadiusMeters,
    };
  }

  async toggleBreak(
    tenant: AuthenticatedOrganization,
    attendanceId: string,
    input: BreakToggleInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const at = input.at ? new Date(input.at) : new Date();
    if (Number.isNaN(at.getTime())) {
      throw new BadRequestException("Invalid timestamp.");
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const log = await tx.staffAttendanceLog.findFirst({
        where: { id: attendanceId, organizationId },
      });
      if (!log) {
        throw new NotFoundException("Attendance log was not found.");
      }

      if (input.action === "START") {
        if (log.status !== AttendanceLogStatus.CLOCKED_IN) {
          throw new BadRequestException("Staff member must be clocked in to start a break.");
        }
        return tx.staffAttendanceLog.update({
          where: { id: log.id },
          data: {
            status: AttendanceLogStatus.ON_BREAK,
            breakStartedAt: at,
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
          },
        });
      }

      if (log.status !== AttendanceLogStatus.ON_BREAK || !log.breakStartedAt) {
        throw new BadRequestException("Staff member is not currently on break.");
      }
      const breakDuration = Math.max(
        0,
        Math.round((at.getTime() - log.breakStartedAt.getTime()) / 60_000),
      );
      const updated = await tx.staffAttendanceLog.update({
        where: { id: log.id },
        data: {
          status: AttendanceLogStatus.CLOCKED_IN,
          breakStartedAt: null,
          totalBreakMinutes: log.totalBreakMinutes + breakDuration,
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "attendance.break_ended",
          resourceType: "StaffAttendanceLog",
          resourceId: updated.id,
          metadata: { breakDuration } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async clockOut(
    tenant: AuthenticatedOrganization,
    attendanceId: string,
    input: ClockOutInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const clockOutAt = input.clockOutAt ? new Date(input.clockOutAt) : new Date();
    if (Number.isNaN(clockOutAt.getTime())) {
      throw new BadRequestException("Invalid clockOutAt timestamp.");
    }

    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const policy = await this.getPolicyOrDefaultTx(tx, organizationId);
      const log = await tx.staffAttendanceLog.findFirst({
        where: { id: attendanceId, organizationId },
        include: { shift: true },
      });
      if (!log) {
        throw new NotFoundException("Attendance log was not found.");
      }
      if (
        log.status !== AttendanceLogStatus.CLOCKED_IN &&
        log.status !== AttendanceLogStatus.ON_BREAK
      ) {
        throw new BadRequestException(
          `Cannot clock out attendance record in status "${log.status}".`,
        );
      }
      if (clockOutAt.getTime() < log.clockInAt.getTime()) {
        throw new BadRequestException("clockOutAt cannot precede clockInAt.");
      }

      if (log.timesheetPeriodId && (tx as any).timesheetPeriod?.findFirst) {
        const locked = await (tx as any).timesheetPeriod.findFirst({
          where: {
            id: log.timesheetPeriodId,
            organizationId,
            status: TimesheetPeriodStatus.LOCKED,
          },
        });
        if (locked) {
          throw new ConflictException({
            code: "TIMESHEET_PERIOD_LOCKED",
            message: "Cannot clock out inside a LOCKED timesheet period.",
          });
        }
      }

      // Check clock-out geofence if coordinates supplied under STRICT or WARN
      let clockOutDistanceMeters: number | null = null;
      let clockOutOutsideGeofence = false;
      if (
        log.locationId &&
        input.latitude !== undefined &&
        input.longitude !== undefined &&
        (tx as any).location?.findFirst
      ) {
        const loc = await (tx as any).location.findFirst({
          where: { id: log.locationId, organizationId },
          select: {
            latitude: true,
            longitude: true,
            geofenceRadiusMeters: true,
          },
        });
        if (loc && loc.latitude != null && loc.longitude != null) {
          clockOutDistanceMeters = haversineDistanceMeters(
            input.latitude,
            input.longitude,
            loc.latitude,
            loc.longitude,
          );
          const allowedRadius =
            loc.geofenceRadiusMeters ?? policy.defaultGeofenceRadiusMeters;
          if (clockOutDistanceMeters > allowedRadius) {
            clockOutOutsideGeofence = true;
            if (policy.geofenceEnforcementMode === GeofenceEnforcementMode.STRICT) {
              throw new ForbiddenException({
                code: "OUTSIDE_GEOFENCE",
                message: `Clock-out location is ${clockOutDistanceMeters}m away from the site center, exceeding allowed geofence radius (${allowedRadius}m).`,
                distanceMeters: clockOutDistanceMeters,
                allowedRadiusMeters: allowedRadius,
              });
            }
          }
        }
      }

      // Pre-flight check running work-item timers & handover requirements before mutating DB rows
      let autoStoppedTimersCount = 0;
      const runningTimers =
        (await (tx as any).workItemTimeEntry?.findMany?.({
          where: { organizationId, staffId: log.staffId, isRunning: true },
          include: {
            workItem: { select: { id: true, itemNumber: true, title: true } },
          },
        })) ?? [];

      if (
        runningTimers.length > 0 &&
        policy.unclosedTimerBehavior === UnclosedTimerBehavior.BLOCK
      ) {
        throw new ConflictException({
          code: "UNCLOSED_WORK_ITEM_TIMERS",
          message: `Cannot clock out while ${runningTimers.length} work-item timer(s) remain running. Stop active timers first.`,
          runningTimerIds: runningTimers.map((t: any) => t.id),
        });
      }

      // Check incomplete shift work items & handover before mutating running timers
      const incompleteShiftItems =
        log.shiftId && (tx as any).workItem?.findMany
          ? await (tx as any).workItem.findMany({
              where: {
                organizationId,
                staffShiftId: log.shiftId,
                status: {
                  in: [
                    WorkItemStatus.TODO,
                    WorkItemStatus.IN_PROGRESS,
                    WorkItemStatus.BLOCKED,
                  ],
                },
              },
              select: { id: true, itemNumber: true, title: true, status: true },
            })
          : [];

      const hasHandoverPayload = Boolean(
        input.handoverNotes?.trim() ||
          (input.handoverChecklist && input.handoverChecklist.length > 0) ||
          (input.carryOverWorkItemIds && input.carryOverWorkItemIds.length > 0),
      );

      if (
        incompleteShiftItems.length > 0 &&
        policy.requireHandoverOnIncompleteShift &&
        !hasHandoverPayload
      ) {
        throw new BadRequestException({
          code: "SHIFT_HANDOVER_REQUIRED",
          message: `${incompleteShiftItems.length} shift work item(s) remain incomplete. Submit handover notes or checklist to clock out.`,
          incompleteWorkItemIds: incompleteShiftItems.map((i: any) => i.id),
        });
      }

      let targetNextShift: { id: string; staffId: string | null } | null = null;
      if (input.targetNextShiftId) {
        targetNextShift = await tx.staffShift.findFirst({
          where: { id: input.targetNextShiftId, organizationId },
          select: { id: true, staffId: true },
        });
        if (!targetNextShift) {
          throw new NotFoundException("Target next shift for handover was not found.");
        }
      }

      if (runningTimers.length > 0) {
        for (const timer of runningTimers) {
          const ended =
            clockOutAt.getTime() >= timer.startedAt.getTime()
              ? clockOutAt
              : timer.startedAt;
          const durationMinutes = Math.max(
            1,
            Math.round((ended.getTime() - timer.startedAt.getTime()) / 60_000),
          );
          await tx.workItemTimeEntry.update({
            where: { id: timer.id },
            data: {
              endedAt: ended,
              durationMinutes,
              isRunning: false,
            },
          });
          await tx.workItem.update({
            where: { id: timer.workItemId },
            data: { actualMinutes: { increment: durationMinutes } },
          });
          autoStoppedTimersCount++;
        }
      }

      let handover: any = null;
      if (
        log.shiftId &&
        (tx as any).shiftHandover?.create &&
        (incompleteShiftItems.length > 0 || hasHandoverPayload)
      ) {
        const carryOverWorkItemIds =
          input.carryOverWorkItemIds && input.carryOverWorkItemIds.length > 0
            ? input.carryOverWorkItemIds
            : incompleteShiftItems.map((i: any) => i.id);

        handover = await (tx as any).shiftHandover.create({
          data: {
            organizationId,
            shiftId: log.shiftId,
            submittedByStaffId: log.staffId,
            targetNextShiftId: targetNextShift?.id ?? null,
            locationId: log.locationId ?? log.shift?.locationId ?? null,
            status: ShiftHandoverStatus.SUBMITTED,
            openWorkItemsCount: incompleteShiftItems.length,
            carryOverWorkItemIds,
            checklist: (input.handoverChecklist ??
              null) as unknown as Prisma.InputJsonValue,
            notes: input.handoverNotes?.trim() || null,
          },
        });

        if (
          input.reassignCarryOverToNextShift &&
          targetNextShift &&
          carryOverWorkItemIds.length > 0 &&
          (tx as any).workItem?.updateMany
        ) {
          await (tx as any).workItem.updateMany({
            where: { organizationId, id: { in: carryOverWorkItemIds } },
            data: {
              staffShiftId: targetNextShift.id,
              ...(targetNextShift.staffId
                ? { assignedStaffId: targetNextShift.staffId }
                : {}),
            },
          });
        }
      }

      let totalBreakMinutes = log.totalBreakMinutes;
      if (log.status === AttendanceLogStatus.ON_BREAK && log.breakStartedAt) {
        totalBreakMinutes += Math.max(
          0,
          Math.round((clockOutAt.getTime() - log.breakStartedAt.getTime()) / 60_000),
        );
      }

      const grossMinutes = Math.round(
        (clockOutAt.getTime() - log.clockInAt.getTime()) / 60_000,
      );
      const workedMinutes = Math.max(0, grossMinutes - totalBreakMinutes);

      let earlyLeaveMinutes = 0;
      let overtimeMinutes = 0;
      let adherencePct: number | null = null;

      if (log.shift) {
        if (clockOutAt.getTime() < log.shift.endAt.getTime()) {
          earlyLeaveMinutes = Math.floor(
            (log.shift.endAt.getTime() - clockOutAt.getTime()) / 60_000,
          );
        }
        if (log.shift.plannedWorkMinutes > 0) {
          overtimeMinutes = Math.max(
            0,
            workedMinutes - log.shift.plannedWorkMinutes,
          );
          adherencePct = Number(
            Math.min(
              100,
              (workedMinutes / log.shift.plannedWorkMinutes) * 100,
            ).toFixed(2),
          );
        }

        await tx.staffShift.update({
          where: { id: log.shift.id },
          data: {
            status: StaffShiftStatus.COMPLETED,
            updatedByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
          },
        });
      }

      const hasClockOutException =
        policy.requireManagerApprovalForExceptions &&
        (log.lateMinutes > policy.lateApprovalThresholdMinutes ||
          overtimeMinutes > policy.overtimeApprovalThresholdMinutes ||
          earlyLeaveMinutes > policy.lateApprovalThresholdMinutes ||
          (clockOutOutsideGeofence &&
            policy.geofenceEnforcementMode === GeofenceEnforcementMode.WARN));

      const nextApprovalStatus =
        log.approvalStatus === AttendanceApprovalStatus.PENDING_APPROVAL ||
        (hasClockOutException &&
          log.approvalStatus !== AttendanceApprovalStatus.APPROVED)
          ? AttendanceApprovalStatus.PENDING_APPROVAL
          : log.approvalStatus;

      const updated = await tx.staffAttendanceLog.update({
        where: { id: log.id },
        data: {
          status: AttendanceLogStatus.CLOCKED_OUT,
          clockOutAt,
          breakStartedAt: null,
          totalBreakMinutes,
          workedMinutes,
          earlyLeaveMinutes,
          overtimeMinutes,
          adherencePct,
          approvalStatus: nextApprovalStatus,
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
        include: {
          staff: { select: { id: true, displayName: true, employeeCode: true } },
          location: {
            select: {
              id: true,
              code: true,
              name: true,
              latitude: true,
              longitude: true,
              geofenceRadiusMeters: true,
            },
          },
          shift: {
            select: {
              id: true,
              shiftNumber: true,
              plannedWorkMinutes: true,
              status: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "attendance.clocked_out",
          resourceType: "StaffAttendanceLog",
          resourceId: updated.id,
          metadata: {
            workedMinutes,
            overtimeMinutes,
            earlyLeaveMinutes,
            adherencePct,
            approvalStatus: nextApprovalStatus,
            handoverId: handover?.id ?? null,
            autoStoppedTimersCount,
            clockOutDistanceMeters,
            clockOutOutsideGeofence,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        updated,
        handover,
        autoStoppedTimersCount,
        clockOutDistanceMeters,
        clockOutOutsideGeofence,
        policy,
      };
    });

    if (result.handover) {
      void this.temporalService
        ?.startApprovalEscalationWorkflow({
          organizationId,
          entityType: "SHIFT_HANDOVER",
          entityId: result.handover.id,
          title: `Shift handover awaiting acknowledgment (${result.updated.shift?.shiftNumber ?? result.handover.shiftId})`,
          escalateAfterMinutes: result.policy.approvalEscalationMinutes,
          triggeredByUserId: tenant.userId,
        })
        .catch(() => undefined);
    }

    if (
      result.updated.approvalStatus ===
      AttendanceApprovalStatus.PENDING_APPROVAL
    ) {
      void this.temporalService
        ?.startApprovalEscalationWorkflow({
          organizationId,
          entityType: "ATTENDANCE_APPROVAL",
          entityId: result.updated.id,
          title: `Attendance overtime/exception awaiting approval (${result.updated.staff?.displayName ?? result.updated.staffId})`,
          escalateAfterMinutes: result.policy.approvalEscalationMinutes,
          triggeredByUserId: tenant.userId,
        })
        .catch(() => undefined);
    }

    return {
      ...result.updated,
      handover: result.handover,
      autoStoppedTimersCount: result.autoStoppedTimersCount,
      clockOutDistanceMeters: result.clockOutDistanceMeters,
      clockOutOutsideGeofence: result.clockOutOutsideGeofence,
    };
  }

  async adjustAttendance(
    tenant: AuthenticatedOrganization,
    attendanceId: string,
    input: AdjustAttendanceInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const policy = await this.getPolicyOrDefaultTx(tx, organizationId);
      const log = await tx.staffAttendanceLog.findFirst({
        where: { id: attendanceId, organizationId },
        include: { shift: true },
      });
      if (!log) {
        throw new NotFoundException("Attendance log was not found.");
      }

      const clockInAt = input.clockInAt ? new Date(input.clockInAt) : log.clockInAt;
      const clockOutAt =
        input.clockOutAt !== undefined
          ? input.clockOutAt
            ? new Date(input.clockOutAt)
            : null
          : log.clockOutAt;

      if (clockOutAt && clockOutAt.getTime() < clockInAt.getTime()) {
        throw new BadRequestException("clockOutAt cannot precede clockInAt.");
      }

      if ((tx as any).timesheetPeriod?.findFirst) {
        if (log.timesheetPeriodId) {
          const lockedLinked = await (tx as any).timesheetPeriod.findFirst({
            where: {
              id: log.timesheetPeriodId,
              organizationId,
              status: TimesheetPeriodStatus.LOCKED,
            },
          });
          if (lockedLinked) {
            throw new ConflictException({
              code: "TIMESHEET_PERIOD_LOCKED",
              message:
                "Cannot adjust attendance inside a LOCKED timesheet period. Unlock the period first.",
            });
          }
        }
        const dayStart = normalizeUtcDate(clockInAt);
        const lockedByDate = await (tx as any).timesheetPeriod.findFirst({
          where: {
            organizationId,
            status: TimesheetPeriodStatus.LOCKED,
            fromDate: { lte: clockInAt },
            toDate: { gte: dayStart },
          },
        });
        if (lockedByDate) {
          throw new ConflictException({
            code: "TIMESHEET_PERIOD_LOCKED",
            message:
              "Cannot adjust attendance for a date covered by a LOCKED timesheet period.",
          });
        }
      }

      const totalBreakMinutes = input.totalBreakMinutes ?? log.totalBreakMinutes;
      const workedMinutes = clockOutAt
        ? Math.max(
            0,
            Math.round((clockOutAt.getTime() - clockInAt.getTime()) / 60_000) -
              totalBreakMinutes,
          )
        : log.workedMinutes;

      let adherencePct = log.adherencePct;
      let overtimeMinutes = log.overtimeMinutes;
      if (log.shift && log.shift.plannedWorkMinutes > 0 && clockOutAt) {
        overtimeMinutes = Math.max(
          0,
          workedMinutes - log.shift.plannedWorkMinutes,
        );
        adherencePct = Number(
          Math.min(
            100,
            (workedMinutes / log.shift.plannedWorkMinutes) * 100,
          ).toFixed(2),
        );
      }

      const nextApprovalStatus = policy.requireManagerApprovalForExceptions
        ? AttendanceApprovalStatus.PENDING_APPROVAL
        : log.approvalStatus;

      const updated = await tx.staffAttendanceLog.update({
        where: { id: log.id },
        data: {
          clockInAt,
          clockOutAt,
          totalBreakMinutes,
          workedMinutes,
          overtimeMinutes,
          adherencePct,
          approvalStatus: nextApprovalStatus,
          status: input.status ?? AttendanceLogStatus.MANUAL_ADJUSTMENT,
          adjustedByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
          adjustmentReason: input.adjustmentReason.trim(),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
        include: {
          staff: { select: { id: true, displayName: true, employeeCode: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "attendance.adjusted",
          resourceType: "StaffAttendanceLog",
          resourceId: updated.id,
          metadata: {
            reason: input.adjustmentReason,
            workedMinutes,
            approvalStatus: nextApprovalStatus,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { updated, policy };
    });

    if (
      result.updated.approvalStatus ===
      AttendanceApprovalStatus.PENDING_APPROVAL
    ) {
      void this.temporalService
        ?.startApprovalEscalationWorkflow({
          organizationId,
          entityType: "ATTENDANCE_APPROVAL",
          entityId: result.updated.id,
          title: `Manual attendance adjustment awaiting approval (${result.updated.staff?.displayName ?? result.updated.staffId})`,
          escalateAfterMinutes: result.policy.approvalEscalationMinutes,
          triggeredByUserId: tenant.userId,
        })
        .catch(() => undefined);
    }

    return result.updated;
  }

  async listAttendanceLogs(
    tenant: AuthenticatedOrganization,
    query: ListAttendanceQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);

    const rows = await this.prismaService.scoped.staffAttendanceLog.findMany({
      where: {
        organizationId,
        ...(query.staffId ? { staffId: query.staffId } : {}),
        ...(query.shiftId ? { shiftId: query.shiftId } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.approvalStatus
          ? { approvalStatus: query.approvalStatus }
          : {}),
        ...(query.timesheetPeriodId
          ? { timesheetPeriodId: query.timesheetPeriodId }
          : {}),
        ...(query.from || query.to
          ? {
              clockInAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
      },
      include: {
        staff: { select: { id: true, employeeCode: true, displayName: true } },
        shift: {
          select: {
            id: true,
            shiftNumber: true,
            shiftDate: true,
            startAt: true,
            endAt: true,
            plannedWorkMinutes: true,
          },
        },
        location: { select: { id: true, code: true, name: true } },
        workCenter: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ clockInAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  private auditActorUserId(tenant: AuthenticatedOrganization): string | null {
    if (
      tenant.isServicePrincipal ||
      !tenant.userId ||
      tenant.userId.startsWith("service:") ||
      tenant.userId.startsWith("device:")
    ) {
      return null;
    }
    return tenant.userId;
  }

  private async evaluateShiftConflictsDb(
    db: Prisma.TransactionClient | typeof this.prismaService.raw,
    organizationId: string,
    input: CheckShiftConflictsInput,
  ) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      throw new BadRequestException("Invalid shift startAt or endAt timestamp.");
    }
    if (endAt.getTime() <= startAt.getTime()) {
      throw new BadRequestException("Shift endAt must be after startAt.");
    }

    const startDay = normalizeUtcDate(startAt);
    const endDay = normalizeUtcDate(endAt);
    const spanDates = enumerateUtcDates(startDay, endDay, 31);
    const proposedMinutes = Math.max(
      0,
      Math.round((endAt.getTime() - startAt.getTime()) / 60_000),
    );

    const requestedStaffIds = input.staffId
      ? [input.staffId]
      : input.staffIds && input.staffIds.length > 0
        ? Array.from(new Set(input.staffIds))
        : null;

    const candidates = await db.staffProfile.findMany({
      where: {
        organizationId,
        ...(requestedStaffIds
          ? { id: { in: requestedStaffIds } }
          : { status: { in: [StaffStatus.ACTIVE] } }),
        ...(input.departmentId ? { departmentId: input.departmentId } : {}),
        ...(input.locationId && !requestedStaffIds
          ? { locationId: input.locationId }
          : {}),
      },
      orderBy: { displayName: "asc" },
    });

    if (input.staffId && candidates.length === 0) {
      throw new NotFoundException("Staff profile was not found.");
    }

    const candidateIds = candidates.map((c) => c.id);

    const [holidays, overlappingShifts, approvedLeaves, schedules, dayShifts] =
      await Promise.all([
        db.holiday.findMany({ where: { organizationId } }),
        candidateIds.length > 0
          ? db.staffShift.findMany({
              where: {
                organizationId,
                staffId: { in: candidateIds },
                ...(input.excludeShiftId
                  ? { id: { not: input.excludeShiftId } }
                  : {}),
                status: {
                  notIn: [StaffShiftStatus.CANCELLED, StaffShiftStatus.NO_SHOW],
                },
                startAt: { lt: endAt },
                endAt: { gt: startAt },
              },
            })
          : Promise.resolve([]),
        candidateIds.length > 0
          ? db.timeOffRequest.findMany({
              where: {
                organizationId,
                staffId: { in: candidateIds },
                status: TimeOffStatus.APPROVED,
                startDate: { lte: endDay },
                endDate: { gte: startDay },
              },
            })
          : Promise.resolve([]),
        input.maxUtilizationPct !== undefined
          ? db.workSchedule.findMany({
              where: { organizationId, isActive: true },
            })
          : Promise.resolve([]),
        input.maxUtilizationPct !== undefined && candidateIds.length > 0
          ? db.staffShift.findMany({
              where: {
                organizationId,
                staffId: { in: candidateIds },
                ...(input.excludeShiftId
                  ? { id: { not: input.excludeShiftId } }
                  : {}),
                status: {
                  notIn: [StaffShiftStatus.CANCELLED, StaffShiftStatus.NO_SHOW],
                },
                shiftDate: { gte: startDay, lte: endDay },
              },
            })
          : Promise.resolve([]),
      ]);

    const defaultSchedule = schedules.find((s) => s.isDefault) ?? null;
    const requiredSkills = (input.requiredSkills ?? []).map((s) => s.trim()).filter(Boolean);

    const results = candidates.map((staff) => {
      const effectiveLocId = input.locationId ?? staff.locationId ?? null;

      const staffOverlaps = overlappingShifts
        .filter((s) => s.staffId === staff.id)
        .map((s) => ({
          id: s.id,
          shiftNumber: s.shiftNumber,
          title: s.title ?? null,
          startAt: s.startAt,
          endAt: s.endAt,
          status: s.status,
        }));

      const staffLeaves = approvedLeaves
        .filter((l) => l.staffId === staff.id)
        .map((l) => ({
          id: l.id,
          leaveType: l.leaveType,
          startDate: l.startDate,
          endDate: l.endDate,
          totalMinutes: l.totalMinutes ?? null,
        }));

      const holidayMap = new Map<string, (typeof holidays)[number]>();
      for (const day of spanDates) {
        const dayStr = formatUtcDateString(day);
        for (const h of holidays) {
          if (h.locationId && effectiveLocId && h.locationId !== effectiveLocId) {
            continue;
          }
          const matchesDate =
            formatUtcDateString(h.date) === dayStr ||
            (h.isRecurringAnnual &&
              h.date.getUTCMonth() === day.getUTCMonth() &&
              h.date.getUTCDate() === day.getUTCDate());
          if (matchesDate) {
            holidayMap.set(h.id, h);
          }
        }
      }
      const holidayConflicts = Array.from(holidayMap.values()).map((h) => ({
        id: h.id,
        name: h.name,
        date: h.date,
        isHalfDay: h.isHalfDay,
        locationId: h.locationId ?? null,
      }));

      const staffSkillSet = new Set(
        (staff.skills ?? []).map((s: string) => s.trim().toLowerCase()),
      );
      const missingSkills = requiredSkills.filter(
        (req) => !staffSkillSet.has(req.toLowerCase()),
      );

      let capacityExceeded = false;
      let projectedUtilizationPct: number | null = null;
      if (input.maxUtilizationPct !== undefined) {
        const staffSchedule =
          (staff.workScheduleId
            ? schedules.find((s) => s.id === staff.workScheduleId)
            : null) ?? defaultSchedule;
        const dailyMinutes = Math.max(
          60,
          Math.round((staffSchedule?.weeklyCapacityMinutes ?? 2400) / 5),
        );
        const existingMinutes = dayShifts
          .filter((s) => s.staffId === staff.id)
          .reduce(
            (sum, s) =>
              sum +
              Math.max(
                0,
                s.plannedWorkMinutes ??
                  Math.round((s.endAt.getTime() - s.startAt.getTime()) / 60_000),
              ),
            0,
          );
        const totalWindowCapacity = Math.max(1, spanDates.length) * dailyMinutes;
        projectedUtilizationPct = Number(
          (((existingMinutes + proposedMinutes) / totalWindowCapacity) * 100).toFixed(2),
        );
        capacityExceeded = projectedUtilizationPct > input.maxUtilizationPct;
      }

      const offboardedConflict = staff.status === StaffStatus.OFFBOARDED;
      const hasConflicts =
        offboardedConflict ||
        staffOverlaps.length > 0 ||
        staffLeaves.length > 0 ||
        holidayConflicts.some((h) => !h.isHalfDay) ||
        missingSkills.length > 0 ||
        capacityExceeded;

      return {
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        displayName: staff.displayName,
        eligible: !hasConflicts,
        hasConflicts,
        overlappingShifts: staffOverlaps,
        timeOffConflicts: staffLeaves,
        holidayConflicts,
        missingSkills,
        capacityExceeded,
        ...(projectedUtilizationPct !== null ? { projectedUtilizationPct } : {}),
      };
    });

    const eligibleCandidates = results.filter((r) => r.eligible);
    return {
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      hasConflicts: results.some((r) => r.hasConflicts),
      eligibleCount: eligibleCandidates.length,
      eligibleCandidates,
      results,
    };
  }

  async checkShiftConflicts(
    tenant: AuthenticatedOrganization,
    input: CheckShiftConflictsInput,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.evaluateShiftConflictsDb(
      this.prismaService.raw,
      organizationId,
      input,
    );
  }

  async reassignShift(
    tenant: AuthenticatedOrganization,
    shiftId: string,
    input: ReassignShiftInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);

    const updated = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.staffShift.findFirst({
        where: { id: shiftId, organizationId },
        include: this.shiftInclude(),
      });
      if (!existing) {
        throw new NotFoundException("Staff shift was not found.");
      }
      if (
        existing.status === StaffShiftStatus.COMPLETED ||
        existing.status === StaffShiftStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot reassign a shift in status "${existing.status}".`,
        );
      }

      const targetLocationId =
        input.locationId !== undefined ? input.locationId : existing.locationId;
      const targetWorkCenterId =
        input.workCenterId !== undefined
          ? input.workCenterId
          : existing.workCenterId;

      await this.validateShiftRelationsTx(tx, organizationId, {
        staffId: input.targetStaffId ?? undefined,
        locationId: input.locationId,
        workCenterId: input.workCenterId,
      });

      let conflictCheck: Awaited<
        ReturnType<ShiftSchedulingService["evaluateShiftConflictsDb"]>
      > | null = null;

      if (input.targetStaffId) {
        conflictCheck = await this.evaluateShiftConflictsDb(tx, organizationId, {
          startAt: existing.startAt.toISOString(),
          endAt: existing.endAt.toISOString(),
          staffId: input.targetStaffId,
          locationId: targetLocationId,
          workCenterId: targetWorkCenterId,
          requiredSkills: existing.requiredSkills,
          excludeShiftId: existing.id,
          maxUtilizationPct: input.maxUtilizationPct,
        });

        const candidate = conflictCheck.results[0];
        if (candidate) {
          if (candidate.overlappingShifts.length > 0) {
            const first = candidate.overlappingShifts[0]!;
            throw new ConflictException(
              `Staff member already has an overlapping shift "${first.shiftNumber}".`,
            );
          }
          if (candidate.timeOffConflicts.length > 0 && !input.allowTimeOffOverride) {
            throw new ConflictException(
              "Target staff member has approved time off covering this shift. Pass allowTimeOffOverride=true to override.",
            );
          }
          if (
            candidate.holidayConflicts.some((h) => !h.isHalfDay) &&
            !input.allowHolidayOverride
          ) {
            throw new ConflictException(
              `Shift falls on holiday "${candidate.holidayConflicts[0]!.name}". Pass allowHolidayOverride=true to override.`,
            );
          }
          if (candidate.missingSkills.length > 0 && !input.allowSkillOverride) {
            throw new BadRequestException(
              `Target staff member is missing required skills: ${candidate.missingSkills.join(", ")}.`,
            );
          }
          if (candidate.capacityExceeded && !input.allowCapacityOverride) {
            throw new ConflictException(
              "Target staff member exceeds maxUtilizationPct capacity limit for this window.",
            );
          }
        }
      }

      let nextStatus = existing.status;
      if (input.targetStaffId === null) {
        if (
          existing.status === StaffShiftStatus.PUBLISHED ||
          existing.status === StaffShiftStatus.CLAIMED
        ) {
          nextStatus = StaffShiftStatus.OPEN;
        }
      } else if (existing.status === StaffShiftStatus.OPEN) {
        nextStatus = StaffShiftStatus.PUBLISHED;
      }

      const saved = await tx.staffShift.update({
        where: { id: existing.id },
        data: {
          staffId: input.targetStaffId,
          ...(input.locationId !== undefined
            ? { locationId: input.locationId }
            : {}),
          ...(input.workCenterId !== undefined
            ? { workCenterId: input.workCenterId }
            : {}),
          status: nextStatus,
          ...(nextStatus === StaffShiftStatus.PUBLISHED && !existing.publishedAt
            ? {
                publishedAt: new Date(),
                publishedByUserId: actorUserId,
              }
            : {}),
          updatedByUserId: actorUserId,
        },
        include: this.shiftInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "work_shift.reassigned",
          resourceType: "StaffShift",
          resourceId: saved.id,
          metadata: {
            shiftNumber: saved.shiftNumber,
            previousStaffId: existing.staffId,
            targetStaffId: saved.staffId,
            reason: input.reason ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        shift: saved,
        previousStaffId: existing.staffId,
        targetStaffId: saved.staffId,
        conflictSummary: conflictCheck?.results[0] ?? null,
      };
    });

    if (updated.targetStaffId && updated.targetStaffId !== updated.previousStaffId) {
      void this.notificationsService
        ?.notifyUsers({
          organizationId,
          staffIds: [updated.targetStaffId],
          excludeUserIds: [tenant.userId],
          category: StaffNotificationCategory.SHIFT,
          severity: NotificationSeverity.INFO,
          title: "Shift assigned to you",
          body: `You have been assigned to shift ${updated.shift.shiftNumber}.`,
          targetType: "StaffShift",
          referenceId: updated.shift.id,
        })
        .catch(() => undefined);
    }
    if (updated.previousStaffId && updated.previousStaffId !== updated.targetStaffId) {
      void this.notificationsService
        ?.notifyUsers({
          organizationId,
          staffIds: [updated.previousStaffId],
          excludeUserIds: [tenant.userId],
          category: StaffNotificationCategory.SHIFT,
          severity: NotificationSeverity.WARNING,
          title: "Shift reassigned",
          body: `Shift ${updated.shift.shiftNumber} has been reassigned.`,
          targetType: "StaffShift",
          referenceId: updated.shift.id,
        })
        .catch(() => undefined);
    }

    return updated;
  }

  async getAttendanceExceptions(
    tenant: AuthenticatedOrganization,
    query: GetAttendanceExceptionsQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const now = new Date();
    const fromDate = query.from ? new Date(query.from) : null;
    const toDate = query.to ? new Date(query.to) : null;
    const lateThreshold = Math.max(1, query.lateThresholdMinutes ?? 1);
    const overtimeThreshold = Math.max(1, query.overtimeThresholdMinutes ?? 1);
    const unclosedGraceMs = Math.max(0, query.unclosedGraceMinutes ?? 60) * 60_000;

    const [shifts, logs] = await Promise.all([
      this.prismaService.raw.staffShift.findMany({
        where: {
          organizationId,
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.departmentId ? { departmentId: query.departmentId } : {}),
          ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
          ...(query.staffId ? { staffId: query.staffId } : {}),
          status: {
            notIn: [
              StaffShiftStatus.CANCELLED,
              StaffShiftStatus.DRAFT,
              StaffShiftStatus.OPEN,
            ],
          },
        },
        include: {
          staff: { select: { id: true, employeeCode: true, displayName: true } },
          location: { select: { id: true, code: true, name: true } },
          workCenter: { select: { id: true, code: true, name: true } },
          attendanceLogs: true,
        },
      }),
      this.prismaService.raw.staffAttendanceLog.findMany({
        where: {
          organizationId,
          ...(query.staffId ? { staffId: query.staffId } : {}),
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
        },
        include: {
          staff: { select: { id: true, employeeCode: true, displayName: true } },
          shift: {
            select: {
              id: true,
              shiftNumber: true,
              departmentId: true,
              startAt: true,
              endAt: true,
            },
          },
          location: { select: { id: true, code: true, name: true } },
          workCenter: { select: { id: true, code: true, name: true } },
        },
        orderBy: { clockInAt: "desc" },
      }),
    ]);

    const filteredShifts = shifts.filter((s) => {
      if (fromDate && s.endAt.getTime() < fromDate.getTime()) return false;
      if (toDate && s.startAt.getTime() > toDate.getTime()) return false;
      return true;
    });

    const filteredLogs = logs.filter((l) => {
      if (query.departmentId) {
        const shiftDept = l.shift?.departmentId ?? null;
        if (shiftDept !== query.departmentId) return false;
      }
      if (fromDate && l.clockInAt.getTime() < fromDate.getTime()) return false;
      if (toDate && l.clockInAt.getTime() > toDate.getTime()) return false;
      return true;
    });

    const missedShifts = filteredShifts
      .filter((s) => {
        if (s.status === StaffShiftStatus.NO_SHOW) return true;
        if (s.status === StaffShiftStatus.COMPLETED) return false;
        if (s.endAt.getTime() >= now.getTime()) return false;
        const validLogs = (s.attendanceLogs ?? []).filter(
          (l) => l.status !== AttendanceLogStatus.MISSED,
        );
        return validLogs.length === 0;
      })
      .map((s) => ({
        shiftId: s.id,
        shiftNumber: s.shiftNumber,
        staffId: s.staffId,
        staff: s.staff ?? null,
        locationId: s.locationId,
        workCenterId: s.workCenterId,
        startAt: s.startAt,
        endAt: s.endAt,
        status: s.status,
      }));

    const unclosedClockIns = filteredLogs
      .filter((l) => {
        const isOpen =
          (l.status === AttendanceLogStatus.CLOCKED_IN ||
            l.status === AttendanceLogStatus.ON_BREAK) &&
          !l.clockOutAt;
        if (!isOpen) return false;
        if (l.shift?.endAt) {
          return now.getTime() >= l.shift.endAt.getTime() + unclosedGraceMs;
        }
        return now.getTime() - l.clockInAt.getTime() >= unclosedGraceMs;
      })
      .map((l) => ({
        attendanceId: l.id,
        staffId: l.staffId,
        staff: l.staff ?? null,
        shiftId: l.shiftId,
        status: l.status,
        clockInAt: l.clockInAt,
        openMinutes: Math.max(
          0,
          Math.round((now.getTime() - l.clockInAt.getTime()) / 60_000),
        ),
      }));

    const lateArrivals = filteredLogs
      .filter((l) => (l.lateMinutes ?? 0) >= lateThreshold)
      .map((l) => ({
        attendanceId: l.id,
        staffId: l.staffId,
        staff: l.staff ?? null,
        shiftId: l.shiftId,
        clockInAt: l.clockInAt,
        lateMinutes: l.lateMinutes,
      }));

    const earlyDepartures = filteredLogs
      .filter((l) => (l.earlyLeaveMinutes ?? 0) > 0)
      .map((l) => ({
        attendanceId: l.id,
        staffId: l.staffId,
        staff: l.staff ?? null,
        shiftId: l.shiftId,
        clockOutAt: l.clockOutAt,
        earlyLeaveMinutes: l.earlyLeaveMinutes,
      }));

    const overtimeAnomalies = filteredLogs
      .filter((l) => (l.overtimeMinutes ?? 0) >= overtimeThreshold)
      .map((l) => ({
        attendanceId: l.id,
        staffId: l.staffId,
        staff: l.staff ?? null,
        shiftId: l.shiftId,
        clockInAt: l.clockInAt,
        clockOutAt: l.clockOutAt,
        overtimeMinutes: l.overtimeMinutes,
      }));

    const geofenceExceptions = filteredLogs
      .filter(
        (l) =>
          l.geofenceStatus === "OUTSIDE_GEOFENCE" ||
          l.geofenceStatus === "NO_COORDINATES",
      )
      .map((l) => ({
        attendanceId: l.id,
        staffId: l.staffId,
        staff: l.staff ?? null,
        shiftId: l.shiftId,
        locationId: l.locationId,
        location: l.location ?? null,
        clockInAt: l.clockInAt,
        geofenceStatus: l.geofenceStatus,
        checkInDistanceMeters: l.checkInDistanceMeters,
        approvalStatus: l.approvalStatus,
      }));

    const pendingApprovals = filteredLogs
      .filter((l) => l.approvalStatus === AttendanceApprovalStatus.PENDING_APPROVAL)
      .map((l) => ({
        attendanceId: l.id,
        staffId: l.staffId,
        staff: l.staff ?? null,
        shiftId: l.shiftId,
        locationId: l.locationId,
        location: l.location ?? null,
        clockInAt: l.clockInAt,
        clockOutAt: l.clockOutAt,
        lateMinutes: l.lateMinutes,
        overtimeMinutes: l.overtimeMinutes,
        geofenceStatus: l.geofenceStatus,
        checkInDistanceMeters: l.checkInDistanceMeters,
        approvalStatus: l.approvalStatus,
      }));

    return {
      summaryCounts: {
        missedShifts: missedShifts.length,
        unclosedClockIns: unclosedClockIns.length,
        lateArrivals: lateArrivals.length,
        earlyDepartures: earlyDepartures.length,
        overtimeAnomalies: overtimeAnomalies.length,
        geofenceExceptions: geofenceExceptions.length,
        pendingApprovals: pendingApprovals.length,
      },
      missedShifts,
      unclosedClockIns,
      lateArrivals,
      earlyDepartures,
      overtimeAnomalies,
      geofenceExceptions,
      pendingApprovals,
    };
  }

  // ==========================================
  // Enterprise Shift Policy, Workspace, Handovers,
  // Attendance Approvals & Timesheet Period Locks
  // ==========================================

  private async getPolicyOrDefaultTx(
    db: Prisma.TransactionClient | typeof this.prismaService.raw,
    organizationId: string,
  ) {
    const delegate = (db as any).shiftAttendancePolicy;
    const existing = delegate?.findUnique
      ? await delegate.findUnique({ where: { organizationId } })
      : null;
    if (existing) return existing;

    return {
      id: null as string | null,
      organizationId,
      earlyCheckInWindowMinutes: 30,
      lateCheckInCutoffMinutes: 120,
      requireScheduledShiftForClockIn: false,
      requireLocationMatch: true,
      geofenceEnforcementMode: GeofenceEnforcementMode.OFF,
      defaultGeofenceRadiusMeters: 150,
      requireRegisteredDeviceCheckIn: false,
      requireActiveClockInForWorkItems: false,
      requireChecklistCompletionForReview: true,
      requireManagerApprovalForWorkItems: false,
      unclosedTimerBehavior: UnclosedTimerBehavior.BLOCK,
      requireHandoverOnIncompleteShift: true,
      lateApprovalThresholdMinutes: 15,
      overtimeApprovalThresholdMinutes: 0,
      requireManagerApprovalForExceptions: true,
      approvalEscalationMinutes: 240,
      updatedByUserId: null as string | null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  async getShiftAttendancePolicy(tenant: AuthenticatedOrganization) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.getPolicyOrDefaultTx(this.prismaService.raw, organizationId);
  }

  async upsertShiftAttendancePolicy(
    tenant: AuthenticatedOrganization,
    input: UpsertShiftAttendancePolicyInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const current = await this.getPolicyOrDefaultTx(tx, organizationId);
      const data = {
        earlyCheckInWindowMinutes:
          input.earlyCheckInWindowMinutes ?? current.earlyCheckInWindowMinutes,
        lateCheckInCutoffMinutes:
          input.lateCheckInCutoffMinutes ?? current.lateCheckInCutoffMinutes,
        requireScheduledShiftForClockIn:
          input.requireScheduledShiftForClockIn ??
          current.requireScheduledShiftForClockIn,
        requireLocationMatch:
          input.requireLocationMatch ?? current.requireLocationMatch,
        geofenceEnforcementMode:
          input.geofenceEnforcementMode ?? current.geofenceEnforcementMode,
        defaultGeofenceRadiusMeters:
          input.defaultGeofenceRadiusMeters ?? current.defaultGeofenceRadiusMeters,
        requireRegisteredDeviceCheckIn:
          input.requireRegisteredDeviceCheckIn ??
          current.requireRegisteredDeviceCheckIn,
        requireActiveClockInForWorkItems:
          input.requireActiveClockInForWorkItems ??
          current.requireActiveClockInForWorkItems,
        requireChecklistCompletionForReview:
          input.requireChecklistCompletionForReview ??
          current.requireChecklistCompletionForReview,
        requireManagerApprovalForWorkItems:
          input.requireManagerApprovalForWorkItems ??
          current.requireManagerApprovalForWorkItems,
        unclosedTimerBehavior:
          input.unclosedTimerBehavior ?? current.unclosedTimerBehavior,
        requireHandoverOnIncompleteShift:
          input.requireHandoverOnIncompleteShift ??
          current.requireHandoverOnIncompleteShift,
        lateApprovalThresholdMinutes:
          input.lateApprovalThresholdMinutes ??
          current.lateApprovalThresholdMinutes,
        overtimeApprovalThresholdMinutes:
          input.overtimeApprovalThresholdMinutes ??
          current.overtimeApprovalThresholdMinutes,
        requireManagerApprovalForExceptions:
          input.requireManagerApprovalForExceptions ??
          current.requireManagerApprovalForExceptions,
        approvalEscalationMinutes:
          input.approvalEscalationMinutes ?? current.approvalEscalationMinutes,
        updatedByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
      };

      const saved = await tx.shiftAttendancePolicy.upsert({
        where: { organizationId },
        create: {
          organizationId,
          ...data,
        },
        update: data,
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "work_shift.policy_updated",
          resourceType: "ShiftAttendancePolicy",
          resourceId: saved.id,
          metadata: data as unknown as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return saved;
    });
  }

  async getMyShiftWorkspace(
    tenant: AuthenticatedOrganization,
    query: { staffId?: string; shiftId?: string; at?: string } = {},
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const now = query.at ? new Date(query.at) : new Date();
    const policy = await this.getPolicyOrDefaultTx(
      this.prismaService.raw,
      organizationId,
    );

    const staff = query.staffId
      ? await this.prismaService.scoped.staffProfile.findFirst({
          where: { id: query.staffId, organizationId },
          select: {
            id: true,
            employeeCode: true,
            displayName: true,
            locationId: true,
            departmentId: true,
            skills: true,
          },
        })
      : await this.prismaService.scoped.staffProfile.findFirst({
          where: { organizationId, memberId: tenant.memberId },
          select: {
            id: true,
            employeeCode: true,
            displayName: true,
            locationId: true,
            departmentId: true,
            skills: true,
          },
        });

    if (!staff) {
      return {
        staff: null,
        policy,
        activeAttendance: null,
        runningTimer: null,
        activeOrUpcomingShift: null,
        checkInReadiness: {
          canClockIn: false,
          reasons: ["No staff profile linked to caller."],
          windowOpensAt: null,
          windowClosesAt: null,
          geofenceRequired:
            policy.geofenceEnforcementMode === GeofenceEnforcementMode.STRICT,
          deviceCheckInRequired: policy.requireRegisteredDeviceCheckIn,
          activeDeviceSession: null,
        },
        shiftWorkItems: [],
        incomingHandovers: [],
      };
    }

    const activeAttendance =
      await this.prismaService.scoped.staffAttendanceLog.findFirst({
        where: {
          organizationId,
          staffId: staff.id,
          status: {
            in: [AttendanceLogStatus.CLOCKED_IN, AttendanceLogStatus.ON_BREAK],
          },
        },
        include: {
          shift: true,
          location: {
            select: {
              id: true,
              code: true,
              name: true,
              latitude: true,
              longitude: true,
              geofenceRadiusMeters: true,
            },
          },
        },
        orderBy: { clockInAt: "desc" },
      });

    const shiftLookback = new Date(
      now.getTime() - policy.lateCheckInCutoffMinutes * 60_000,
    );
    const shiftLookahead = new Date(now.getTime() + 12 * 3_600_000);

    const candidateShift = query.shiftId
      ? await this.prismaService.scoped.staffShift.findFirst({
          where: { id: query.shiftId, organizationId },
          include: {
            location: {
              select: {
                id: true,
                code: true,
                name: true,
                latitude: true,
                longitude: true,
                geofenceRadiusMeters: true,
              },
            },
            workCenter: { select: { id: true, code: true, name: true } },
          },
        })
      : activeAttendance?.shiftId
        ? await this.prismaService.scoped.staffShift.findFirst({
            where: { id: activeAttendance.shiftId, organizationId },
            include: {
              location: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  latitude: true,
                  longitude: true,
                  geofenceRadiusMeters: true,
                },
              },
              workCenter: { select: { id: true, code: true, name: true } },
            },
          })
        : await this.prismaService.scoped.staffShift.findFirst({
            where: {
              organizationId,
              staffId: staff.id,
              status: {
                in: [
                  StaffShiftStatus.PUBLISHED,
                  StaffShiftStatus.CLAIMED,
                  StaffShiftStatus.IN_PROGRESS,
                ],
              },
              endAt: { gte: shiftLookback },
              startAt: { lte: shiftLookahead },
            },
            include: {
              location: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  latitude: true,
                  longitude: true,
                  geofenceRadiusMeters: true,
                },
              },
              workCenter: { select: { id: true, code: true, name: true } },
            },
            orderBy: { startAt: "asc" },
          });

    const activeDeviceSession =
      await this.prismaService.raw.deviceCheckInSession?.findFirst?.({
        where: {
          organizationId,
          staffId: staff.id,
          status: DeviceCheckInStatus.ACTIVE,
          expiresAt: { gt: now },
        },
        include: {
          device: {
            select: { id: true, name: true, deviceCode: true, locationId: true },
          },
        },
      });

    const runningTimer =
      await this.prismaService.raw.workItemTimeEntry?.findFirst?.({
        where: { organizationId, staffId: staff.id, isRunning: true },
        include: {
          workItem: { select: { id: true, itemNumber: true, title: true } },
        },
      });

    const shiftWorkItems = await this.prismaService.scoped.workItem.findMany({
      where: {
        organizationId,
        status: {
          in: [
            WorkItemStatus.IN_PROGRESS,
            WorkItemStatus.TODO,
            WorkItemStatus.BLOCKED,
            WorkItemStatus.IN_REVIEW,
          ],
        },
        OR: [
          { assignedStaffId: staff.id },
          ...(candidateShift ? [{ staffShiftId: candidateShift.id }] : []),
        ],
      },
      include: {
        workCenter: { select: { id: true, code: true, name: true } },
        dependencies: {
          include: {
            dependsOnWorkItem: {
              select: { id: true, itemNumber: true, status: true },
            },
          },
        },
      },
      orderBy: [{ priority: "desc" }, { dueAt: "asc" }, { createdAt: "asc" }],
      take: 100,
    });

    const incomingHandovers = candidateShift
      ? ((await this.prismaService.raw.shiftHandover?.findMany?.({
          where: { organizationId, targetNextShiftId: candidateShift.id },
          include: {
            submittedByStaff: {
              select: { id: true, employeeCode: true, displayName: true },
            },
          },
          orderBy: { createdAt: "desc" },
        })) ?? [])
      : [];

    const reasons: string[] = [];
    let windowOpensAt: Date | null = null;
    let windowClosesAt: Date | null = null;

    if (activeAttendance) {
      reasons.push("Already clocked in.");
    }
    if (policy.requireScheduledShiftForClockIn && !candidateShift) {
      reasons.push("A scheduled shift is required to clock in.");
    }
    if (candidateShift) {
      windowOpensAt = new Date(
        candidateShift.startAt.getTime() -
          policy.earlyCheckInWindowMinutes * 60_000,
      );
      windowClosesAt = new Date(
        candidateShift.startAt.getTime() +
          policy.lateCheckInCutoffMinutes * 60_000,
      );
      if (now.getTime() < windowOpensAt.getTime()) {
        reasons.push(
          `Check-in opens ${policy.earlyCheckInWindowMinutes}m before shift start.`,
        );
      } else if (now.getTime() > windowClosesAt.getTime() && !activeAttendance) {
        reasons.push("Check-in window has closed.");
      }
    }
    if (policy.requireRegisteredDeviceCheckIn && !activeDeviceSession) {
      reasons.push("Registered device check-in session required.");
    }

    const staffHomeLocation =
      !candidateShift?.location && staff.locationId
        ? await this.prismaService.scoped.location.findFirst({
            where: { id: staff.locationId, organizationId },
            select: {
              id: true,
              code: true,
              name: true,
              latitude: true,
              longitude: true,
              geofenceRadiusMeters: true,
            },
          })
        : null;

    const targetLocation =
      candidateShift?.location ??
      activeAttendance?.location ??
      staffHomeLocation ??
      null;
    const geofenceConfigured = Boolean(
      targetLocation &&
        targetLocation.latitude != null &&
        targetLocation.longitude != null,
    );
    const effectiveGeofenceRadiusMeters =
      targetLocation?.geofenceRadiusMeters ??
      policy.defaultGeofenceRadiusMeters;

    return {
      staff,
      policy,
      activeAttendance,
      runningTimer: runningTimer ?? null,
      activeOrUpcomingShift: candidateShift,
      checkInReadiness: {
        canClockIn: !activeAttendance && reasons.length === 0,
        reasons,
        windowOpensAt,
        windowClosesAt,
        geofenceRequired:
          policy.geofenceEnforcementMode === GeofenceEnforcementMode.STRICT,
        geofenceEnforcementMode: policy.geofenceEnforcementMode,
        geofenceConfigured,
        effectiveGeofenceRadiusMeters,
        targetLocation,
        deviceCheckInRequired: policy.requireRegisteredDeviceCheckIn,
        activeDeviceSession: activeDeviceSession ?? null,
      },
      shiftWorkItems,
      incomingHandovers,
    };
  }

  async reviewAttendanceLog(
    tenant: AuthenticatedOrganization,
    attendanceId: string,
    input: ReviewAttendanceLogInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const updated = await this.prismaService.raw.$transaction(async (tx) => {
      const log = await tx.staffAttendanceLog.findFirst({
        where: { id: attendanceId, organizationId },
        include: {
          staff: { select: { id: true, employeeCode: true, displayName: true } },
        },
      });
      if (!log) {
        throw new NotFoundException("Attendance log was not found.");
      }
      if (log.timesheetPeriodId && (tx as any).timesheetPeriod?.findFirst) {
        const locked = await tx.timesheetPeriod.findFirst({
          where: {
            id: log.timesheetPeriodId,
            organizationId,
            status: TimesheetPeriodStatus.LOCKED,
          },
        });
        if (locked) {
          throw new ConflictException({
            code: "TIMESHEET_PERIOD_LOCKED",
            message: "Cannot review attendance log inside a LOCKED timesheet period.",
          });
        }
      }

      const nextApprovalStatus = input.approve
        ? AttendanceApprovalStatus.APPROVED
        : AttendanceApprovalStatus.REJECTED;

      const saved = await tx.staffAttendanceLog.update({
        where: { id: log.id },
        data: {
          approvalStatus: nextApprovalStatus,
          approvedOvertimeMinutes: input.approve
            ? (input.approvedOvertimeMinutes ?? log.overtimeMinutes)
            : 0,
          reviewedByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
          reviewedAt: new Date(),
          reviewNote: input.note ?? null,
        },
        include: {
          staff: { select: { id: true, employeeCode: true, displayName: true } },
          location: {
            select: {
              id: true,
              code: true,
              name: true,
              latitude: true,
              longitude: true,
              geofenceRadiusMeters: true,
            },
          },
          shift: {
            select: {
              id: true,
              shiftNumber: true,
              startAt: true,
              endAt: true,
              plannedWorkMinutes: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: input.approve
            ? "attendance.approved"
            : "attendance.rejected",
          resourceType: "StaffAttendanceLog",
          resourceId: saved.id,
          metadata: {
            approvalStatus: nextApprovalStatus,
            approvedOvertimeMinutes: saved.approvedOvertimeMinutes,
            note: input.note ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return saved;
    });

    void this.temporalService
      ?.signalApprovalResolved(
        organizationId,
        "ATTENDANCE_APPROVAL",
        updated.id,
      )
      .catch(() => undefined);

    return updated;
  }

  async listShiftHandovers(
    tenant: AuthenticatedOrganization,
    query: ListHandoversQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const rows = await this.prismaService.scoped.shiftHandover.findMany({
      where: {
        organizationId,
        ...(query.shiftId ? { shiftId: query.shiftId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
      },
      include: {
        shift: {
          select: {
            id: true,
            shiftNumber: true,
            startAt: true,
            endAt: true,
            locationId: true,
          },
        },
        submittedByStaff: {
          select: { id: true, employeeCode: true, displayName: true },
        },
        acknowledgedByStaff: {
          select: { id: true, employeeCode: true, displayName: true },
        },
        targetNextShift: {
          select: { id: true, shiftNumber: true, startAt: true, staffId: true },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  async acknowledgeShiftHandover(
    tenant: AuthenticatedOrganization,
    handoverId: string,
    input: AcknowledgeHandoverInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const updated = await this.prismaService.raw.$transaction(async (tx) => {
      const handover = await tx.shiftHandover.findFirst({
        where: { id: handoverId, organizationId },
      });
      if (!handover) {
        throw new NotFoundException("Shift handover was not found.");
      }

      const staffProfile = tenant.memberId
        ? await tx.staffProfile.findFirst({
            where: { organizationId, memberId: tenant.memberId },
            select: { id: true },
          })
        : null;

      const nextStatus =
        input.status === "FLAGGED"
          ? ShiftHandoverStatus.FLAGGED
          : ShiftHandoverStatus.ACKNOWLEDGED;

      const saved = await tx.shiftHandover.update({
        where: { id: handover.id },
        data: {
          status: nextStatus,
          acknowledgedByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
          acknowledgedByStaffId: staffProfile?.id ?? null,
          acknowledgedAt: new Date(),
          acknowledgmentNote: input.note ?? null,
        },
        include: {
          shift: { select: { id: true, shiftNumber: true } },
          submittedByStaff: { select: { id: true, displayName: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "work_shift.handover_acknowledged",
          resourceType: "ShiftHandover",
          resourceId: saved.id,
          metadata: {
            status: nextStatus,
            note: input.note ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return saved;
    });

    void this.temporalService
      ?.signalApprovalResolved(organizationId, "SHIFT_HANDOVER", updated.id)
      .catch(() => undefined);

    return updated;
  }

  async createTimesheetPeriod(
    tenant: AuthenticatedOrganization,
    input: CreateTimesheetPeriodInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const fromDate = normalizeUtcDate(new Date(input.fromDate));
    const toDate = normalizeUtcDate(new Date(input.toDate));
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
      throw new BadRequestException("Invalid fromDate or toDate.");
    }
    if (toDate.getTime() < fromDate.getTime()) {
      throw new BadRequestException("toDate cannot precede fromDate.");
    }
    const rangeEndExclusive = new Date(toDate.getTime() + 86_400_000);
    const code = (input.code?.trim() || generateShiftCode("TSP")).toUpperCase();

    return this.prismaService.raw.$transaction(async (tx) => {
      if (input.locationId) {
        const loc = await tx.location.findFirst({
          where: { id: input.locationId, organizationId },
          select: { id: true },
        });
        if (!loc) throw new NotFoundException("Location was not found.");
      }
      if (input.departmentId) {
        const dept = await tx.department.findFirst({
          where: { id: input.departmentId, organizationId },
          select: { id: true },
        });
        if (!dept) throw new NotFoundException("Department was not found.");
      }

      const matchingLogs = await tx.staffAttendanceLog.findMany({
        where: {
          organizationId,
          clockInAt: { gte: fromDate, lt: rangeEndExclusive },
          ...(input.locationId ? { locationId: input.locationId } : {}),
          ...(input.departmentId
            ? { staff: { departmentId: input.departmentId } }
            : {}),
        },
      });

      const totalWorkedMinutes = matchingLogs.reduce(
        (sum, l) => sum + (l.workedMinutes ?? 0),
        0,
      );
      const totalOvertimeMinutes = matchingLogs.reduce(
        (sum, l) => sum + (l.overtimeMinutes ?? 0),
        0,
      );

      const period = await tx.timesheetPeriod.create({
        data: {
          organizationId,
          code,
          name: input.name.trim(),
          fromDate,
          toDate,
          locationId: input.locationId ?? null,
          departmentId: input.departmentId ?? null,
          status: TimesheetPeriodStatus.OPEN,
          totalLogsCount: matchingLogs.length,
          totalWorkedMinutes,
          totalOvertimeMinutes,
          createdByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
        },
      });

      const attachableIds = matchingLogs
        .filter((l) => !l.timesheetPeriodId)
        .map((l) => l.id);
      if (attachableIds.length > 0) {
        await tx.staffAttendanceLog.updateMany({
          where: { organizationId, id: { in: attachableIds } },
          data: { timesheetPeriodId: period.id },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "timesheet_period.created",
          resourceType: "TimesheetPeriod",
          resourceId: period.id,
          metadata: {
            code: period.code,
            totalLogsCount: matchingLogs.length,
            totalWorkedMinutes,
            totalOvertimeMinutes,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return period;
    });
  }

  async listTimesheetPeriods(
    tenant: AuthenticatedOrganization,
    query: ListTimesheetPeriodsQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const rows = await this.prismaService.scoped.timesheetPeriod.findMany({
      where: {
        organizationId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      },
      include: {
        location: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ fromDate: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  async getTimesheetPeriod(
    tenant: AuthenticatedOrganization,
    periodId: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const period = await this.prismaService.scoped.timesheetPeriod.findFirst({
      where: { id: periodId, organizationId },
      include: {
        location: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        attendanceLogs: {
          include: {
            staff: {
              select: { id: true, employeeCode: true, displayName: true },
            },
          },
          orderBy: { clockInAt: "asc" },
        },
      },
    });
    if (!period) {
      throw new NotFoundException("Timesheet period was not found.");
    }
    return period;
  }

  async submitTimesheetPeriod(
    tenant: AuthenticatedOrganization,
    periodId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const period = await tx.timesheetPeriod.findFirst({
        where: { id: periodId, organizationId },
      });
      if (!period) {
        throw new NotFoundException("Timesheet period was not found.");
      }
      if (period.status !== TimesheetPeriodStatus.OPEN) {
        throw new BadRequestException(
          `Cannot submit timesheet period in status "${period.status}".`,
        );
      }

      const logs = await tx.staffAttendanceLog.findMany({
        where: { organizationId, timesheetPeriodId: period.id },
      });

      const updated = await tx.timesheetPeriod.update({
        where: { id: period.id },
        data: {
          status: TimesheetPeriodStatus.SUBMITTED,
          totalLogsCount: logs.length,
          totalWorkedMinutes: logs.reduce((s, l) => s + (l.workedMinutes ?? 0), 0),
          totalOvertimeMinutes: logs.reduce(
            (s, l) => s + (l.overtimeMinutes ?? 0),
            0,
          ),
          submittedByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
          submittedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "timesheet_period.submitted",
          resourceType: "TimesheetPeriod",
          resourceId: updated.id,
          metadata: { totalLogsCount: updated.totalLogsCount } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async approveTimesheetPeriod(
    tenant: AuthenticatedOrganization,
    periodId: string,
    input: ReviewTimesheetPeriodInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const period = await tx.timesheetPeriod.findFirst({
        where: { id: periodId, organizationId },
      });
      if (!period) {
        throw new NotFoundException("Timesheet period was not found.");
      }
      if (
        period.status !== TimesheetPeriodStatus.OPEN &&
        period.status !== TimesheetPeriodStatus.SUBMITTED
      ) {
        throw new BadRequestException(
          `Cannot approve timesheet period in status "${period.status}".`,
        );
      }

      const logs = await tx.staffAttendanceLog.findMany({
        where: { organizationId, timesheetPeriodId: period.id },
      });

      const openLogs = logs.filter(
        (l) =>
          l.status === AttendanceLogStatus.CLOCKED_IN ||
          l.status === AttendanceLogStatus.ON_BREAK,
      );
      if (openLogs.length > 0) {
        throw new ConflictException({
          code: "OPEN_ATTENDANCE_LOGS_EXIST",
          message: `${openLogs.length} unclosed clock-in(s) remain in this timesheet period.`,
          openAttendanceIds: openLogs.map((l) => l.id),
        });
      }

      const pendingLogs = logs.filter(
        (l) => l.approvalStatus === AttendanceApprovalStatus.PENDING_APPROVAL,
      );
      if (pendingLogs.length > 0) {
        throw new ConflictException({
          code: "PENDING_ATTENDANCE_APPROVALS_EXIST",
          message: `${pendingLogs.length} attendance exception(s) still await approval before period sign-off.`,
          pendingAttendanceIds: pendingLogs.map((l) => l.id),
        });
      }

      const updated = await tx.timesheetPeriod.update({
        where: { id: period.id },
        data: {
          status: TimesheetPeriodStatus.APPROVED,
          approvedByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
          approvedAt: new Date(),
          approvalNote: input.note ?? null,
          totalLogsCount: logs.length,
          totalWorkedMinutes: logs.reduce((s, l) => s + (l.workedMinutes ?? 0), 0),
          totalOvertimeMinutes: logs.reduce(
            (s, l) => s + (l.overtimeMinutes ?? 0),
            0,
          ),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "timesheet_period.approved",
          resourceType: "TimesheetPeriod",
          resourceId: updated.id,
          metadata: { note: input.note ?? null } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async lockTimesheetPeriod(
    tenant: AuthenticatedOrganization,
    periodId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const period = await tx.timesheetPeriod.findFirst({
        where: { id: periodId, organizationId },
      });
      if (!period) {
        throw new NotFoundException("Timesheet period was not found.");
      }
      if (period.status === TimesheetPeriodStatus.LOCKED) {
        return period;
      }

      const logs = await tx.staffAttendanceLog.findMany({
        where: { organizationId, timesheetPeriodId: period.id },
      });

      const blockers = logs.filter(
        (l) =>
          l.status === AttendanceLogStatus.CLOCKED_IN ||
          l.status === AttendanceLogStatus.ON_BREAK ||
          l.approvalStatus === AttendanceApprovalStatus.PENDING_APPROVAL,
      );
      if (blockers.length > 0) {
        throw new ConflictException({
          code: "TIMESHEET_LOCK_BLOCKED",
          message: `Cannot lock timesheet period while ${blockers.length} attendance record(s) are open or pending approval.`,
          blockerAttendanceIds: blockers.map((l) => l.id),
        });
      }

      const now = new Date();
      const actor = this.auditActorUserId(tenant) ?? tenant.userId;
      const locked = await tx.timesheetPeriod.update({
        where: { id: period.id },
        data: {
          status: TimesheetPeriodStatus.LOCKED,
          approvedByUserId: period.approvedByUserId ?? actor,
          approvedAt: period.approvedAt ?? now,
          lockedByUserId: actor,
          lockedAt: now,
          totalLogsCount: logs.length,
          totalWorkedMinutes: logs.reduce((s, l) => s + (l.workedMinutes ?? 0), 0),
          totalOvertimeMinutes: logs.reduce(
            (s, l) => s + (l.overtimeMinutes ?? 0),
            0,
          ),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "timesheet_period.locked",
          resourceType: "TimesheetPeriod",
          resourceId: locked.id,
          metadata: {
            totalLogsCount: locked.totalLogsCount,
            totalWorkedMinutes: locked.totalWorkedMinutes,
            totalOvertimeMinutes: locked.totalOvertimeMinutes,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return locked;
    });
  }

  async unlockTimesheetPeriod(
    tenant: AuthenticatedOrganization,
    periodId: string,
    input: UnlockTimesheetPeriodInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const period = await tx.timesheetPeriod.findFirst({
        where: { id: periodId, organizationId },
      });
      if (!period) {
        throw new NotFoundException("Timesheet period was not found.");
      }
      if (period.status !== TimesheetPeriodStatus.LOCKED) {
        throw new BadRequestException("Timesheet period is not locked.");
      }

      const unlocked = await tx.timesheetPeriod.update({
        where: { id: period.id },
        data: {
          status: TimesheetPeriodStatus.APPROVED,
          unlockedByUserId: this.auditActorUserId(tenant) ?? tenant.userId,
          unlockedAt: new Date(),
          unlockReason: input.reason.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "timesheet_period.unlocked",
          resourceType: "TimesheetPeriod",
          resourceId: unlocked.id,
          metadata: { reason: input.reason } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return unlocked;
    });
  }
}
