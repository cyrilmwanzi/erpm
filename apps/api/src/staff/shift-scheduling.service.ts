import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  AttendanceLogStatus,
  OrganizationContext,
  Prisma,
  ProductionOperationStatus,
  ShiftSwapRequestStatus,
  ShiftSwapRequestType,
  StaffJobStatus,
  StaffShiftStatus,
  StaffStatus,
  TimeOffStatus,
  WorkItemStatus,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import { PrismaService } from "../database/prisma.service.js";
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
  notes?: string | null;
}

export interface BreakToggleInput {
  action: "START" | "END";
  at?: string;
  notes?: string | null;
}

export interface ClockOutInput {
  clockOutAt?: string;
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
  from?: string;
  to?: string;
  limit: number;
  cursor?: string;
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

export interface AttendanceExceptionsQuery {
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
          actorUserId: this.auditActorUserId(tenant),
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
          actorUserId: this.auditActorUserId(tenant),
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

    return this.prismaService.raw.$transaction(async (tx) => {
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
          actorUserId: this.auditActorUserId(tenant),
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
          actorUserId: this.auditActorUserId(tenant),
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
          actorUserId: this.auditActorUserId(tenant),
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
    return this.prismaService.raw.$transaction(async (tx) => {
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
          actorUserId: this.auditActorUserId(tenant),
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
          actorUserId: this.auditActorUserId(tenant),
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
    return this.prismaService.raw.$transaction(async (tx) => {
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
          actorUserId: this.auditActorUserId(tenant),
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
    return this.prismaService.raw.$transaction(async (tx) => {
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
  }

  async respondToSwapRequest(
    tenant: AuthenticatedOrganization,
    swapId: string,
    input: RespondSwapRequestInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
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
          actorUserId: this.auditActorUserId(tenant),
          action: input.accept ? "work_shift.swap_peer_accepted" : "work_shift.swap_peer_declined",
          resourceType: "ShiftSwapRequest",
          resourceId: updated.id,
          metadata: { status: updated.status } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async reviewSwapRequest(
    tenant: AuthenticatedOrganization,
    swapId: string,
    input: ReviewSwapRequestInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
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

    return this.prismaService.raw.$transaction(async (tx) => {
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
            updatedByUserId: tenant.userId,
          },
        });
      }

      const log = await tx.staffAttendanceLog.create({
        data: {
          organizationId,
          staffId,
          shiftId: matchedShift?.id ?? null,
          locationId: input.locationId ?? matchedShift?.locationId ?? null,
          workCenterId: input.workCenterId ?? matchedShift?.workCenterId ?? null,
          status: AttendanceLogStatus.CLOCKED_IN,
          clockInAt,
          lateMinutes,
          notes: input.notes ?? null,
        },
        include: {
          staff: { select: { id: true, displayName: true, employeeCode: true } },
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
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return log;
    });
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

    return this.prismaService.raw.$transaction(async (tx) => {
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
            updatedByUserId: tenant.userId,
          },
        });
      }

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
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
        include: {
          staff: { select: { id: true, displayName: true, employeeCode: true } },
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
            adherencePct,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async adjustAttendance(
    tenant: AuthenticatedOrganization,
    attendanceId: string,
    input: AdjustAttendanceInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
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

      const totalBreakMinutes = input.totalBreakMinutes ?? log.totalBreakMinutes;
      const workedMinutes = clockOutAt
        ? Math.max(
            0,
            Math.round((clockOutAt.getTime() - clockInAt.getTime()) / 60_000) -
              totalBreakMinutes,
          )
        : log.workedMinutes;

      let adherencePct = log.adherencePct;
      if (log.shift && log.shift.plannedWorkMinutes > 0 && clockOutAt) {
        adherencePct = Number(
          Math.min(
            100,
            (workedMinutes / log.shift.plannedWorkMinutes) * 100,
          ).toFixed(2),
        );
      }

      const updated = await tx.staffAttendanceLog.update({
        where: { id: log.id },
        data: {
          clockInAt,
          clockOutAt,
          totalBreakMinutes,
          workedMinutes,
          adherencePct,
          status: input.status ?? AttendanceLogStatus.MANUAL_ADJUSTMENT,
          adjustedByUserId: tenant.userId,
          adjustmentReason: input.adjustmentReason.trim(),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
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
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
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

  // ==========================================
  // Conflict Detection, Reassignment & Attendance Exceptions
  // ==========================================

  private async evaluateConflictsInTx(
    tx: Prisma.TransactionClient,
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

    const reqSkills = input.requiredSkills ?? [];
    const maxUtil = Math.min(200, Math.max(10, input.maxUtilizationPct ?? 100));
    const targetStaffIds = input.staffId
      ? [input.staffId]
      : input.staffIds && input.staffIds.length > 0
        ? Array.from(new Set(input.staffIds))
        : null;

    const staffList = await tx.staffProfile.findMany({
      where: {
        organizationId,
        ...(targetStaffIds
          ? { id: { in: targetStaffIds } }
          : { status: { in: [StaffStatus.ACTIVE, StaffStatus.ON_LEAVE] } }),
        ...(input.departmentId && !targetStaffIds ? { departmentId: input.departmentId } : {}),
        ...(input.locationId && !targetStaffIds ? { locationId: input.locationId } : {}),
      },
      select: {
        id: true,
        employeeCode: true,
        displayName: true,
        status: true,
        locationId: true,
        departmentId: true,
        skills: true,
      },
      orderBy: { displayName: "asc" },
    });

    if (targetStaffIds && staffList.length === 0) {
      throw new NotFoundException("Referenced staff profile was not found.");
    }

    const staffIds = staffList.map((s) => s.id);
    const startDay = normalizeUtcDate(startAt);
    const endDay = normalizeUtcDate(endAt);
    const windowWeekStart = new Date(startDay.getTime() - 3 * 86_400_000);
    const windowWeekEnd = new Date(endDay.getTime() + 4 * 86_400_000);
    const proposedMinutes = Math.max(
      1,
      Math.round((endAt.getTime() - startAt.getTime()) / 60_000),
    );

    const [overlappingShifts, approvedLeaves, holidays, weekShifts, workItems, operations, staffJobs] =
      await Promise.all([
        staffIds.length > 0
          ? tx.staffShift.findMany({
              where: {
                organizationId,
                staffId: { in: staffIds },
                ...(input.excludeShiftId ? { id: { not: input.excludeShiftId } } : {}),
                status: {
                  notIn: [StaffShiftStatus.CANCELLED, StaffShiftStatus.NO_SHOW],
                },
                startAt: { lt: endAt },
                endAt: { gt: startAt },
              },
              select: {
                id: true,
                shiftNumber: true,
                staffId: true,
                startAt: true,
                endAt: true,
                status: true,
              },
            })
          : Promise.resolve([]),
        staffIds.length > 0
          ? tx.timeOffRequest.findMany({
              where: {
                organizationId,
                staffId: { in: staffIds },
                status: TimeOffStatus.APPROVED,
                startDate: { lte: endDay },
                endDate: { gte: startDay },
              },
              select: {
                id: true,
                staffId: true,
                leaveType: true,
                startDate: true,
                endDate: true,
              },
            })
          : Promise.resolve([]),
        tx.holiday.findMany({ where: { organizationId } }),
        staffIds.length > 0
          ? tx.staffShift.findMany({
              where: {
                organizationId,
                staffId: { in: staffIds },
                ...(input.excludeShiftId ? { id: { not: input.excludeShiftId } } : {}),
                status: {
                  notIn: [StaffShiftStatus.CANCELLED, StaffShiftStatus.NO_SHOW],
                },
                startAt: { lt: windowWeekEnd },
                endAt: { gt: windowWeekStart },
              },
              select: {
                staffId: true,
                plannedWorkMinutes: true,
                startAt: true,
                endAt: true,
              },
            })
          : Promise.resolve([]),
        staffIds.length > 0 && tx.workItem
          ? tx.workItem.findMany({
              where: {
                organizationId,
                assignedStaffId: { in: staffIds },
                status: {
                  in: [
                    WorkItemStatus.BACKLOG,
                    WorkItemStatus.TODO,
                    WorkItemStatus.IN_PROGRESS,
                    WorkItemStatus.BLOCKED,
                    WorkItemStatus.IN_REVIEW,
                  ],
                },
              },
              select: {
                assignedStaffId: true,
                estimatedMinutes: true,
                productionOperationId: true,
                staffJobId: true,
              },
            })
          : Promise.resolve([]),
        staffIds.length > 0 && tx.productionOperation
          ? tx.productionOperation.findMany({
              where: {
                organizationId,
                assignedStaffId: { in: staffIds },
                status: {
                  in: [
                    ProductionOperationStatus.PENDING,
                    ProductionOperationStatus.READY,
                    ProductionOperationStatus.IN_PROGRESS,
                    ProductionOperationStatus.PAUSED,
                  ],
                },
              },
              select: {
                id: true,
                assignedStaffId: true,
                plannedSetupMinutes: true,
                plannedRunMinutes: true,
              },
            })
          : Promise.resolve([]),
        staffIds.length > 0 && tx.staffJob
          ? tx.staffJob.findMany({
              where: {
                organizationId,
                assignedStaffId: { in: staffIds },
                status: { in: [StaffJobStatus.ASSIGNED, StaffJobStatus.IN_PROGRESS] },
              },
              select: {
                id: true,
                assignedStaffId: true,
              },
            })
          : Promise.resolve([]),
      ]);

    const coveredDays = enumerateUtcDates(startDay, endDay, 14);
    const wiOpIds = new Set(
      workItems
        .map((w) => w.productionOperationId)
        .filter((id): id is string => Boolean(id)),
    );
    const wiJobIds = new Set(
      workItems
        .map((w) => w.staffJobId)
        .filter((id): id is string => Boolean(id)),
    );

    const results = staffList.map((staff) => {
      const overlaps = overlappingShifts
        .filter((s) => s.staffId === staff.id)
        .map((s) => ({
          shiftId: s.id,
          shiftNumber: s.shiftNumber,
          startAt: s.startAt.toISOString(),
          endAt: s.endAt.toISOString(),
          status: s.status,
        }));

      const leaves = approvedLeaves
        .filter((l) => l.staffId === staff.id)
        .map((l) => ({
          timeOffId: l.id,
          leaveType: l.leaveType,
          startDate: formatUtcDateString(l.startDate),
          endDate: formatUtcDateString(l.endDate),
        }));

      const effLocationId = input.locationId ?? staff.locationId ?? null;
      const holidayConflicts: Array<{
        holidayId: string;
        name: string;
        date: string;
      }> = [];
      for (const d of coveredDays) {
        const dStr = formatUtcDateString(d);
        for (const h of holidays) {
          if (h.isHalfDay) continue;
          if (h.locationId && effLocationId && h.locationId !== effLocationId) continue;
          const matches =
            formatUtcDateString(h.date) === dStr ||
            (h.isRecurringAnnual &&
              h.date.getUTCMonth() === d.getUTCMonth() &&
              h.date.getUTCDate() === d.getUTCDate());
          if (matches) {
            holidayConflicts.push({
              holidayId: h.id,
              name: h.name,
              date: dStr,
            });
          }
        }
      }

      const missingSkills = reqSkills.filter((sk) => !staff.skills.includes(sk));

      const scheduledWeekMinutes = weekShifts
        .filter((s) => s.staffId === staff.id)
        .reduce(
          (sum, s) =>
            sum +
            (s.plannedWorkMinutes > 0
              ? s.plannedWorkMinutes
              : Math.max(
                  0,
                  Math.round((s.endAt.getTime() - s.startAt.getTime()) / 60_000),
                )),
          0,
        );

      const wiMinutes = workItems
        .filter((w) => w.assignedStaffId === staff.id)
        .reduce((sum, w) => sum + Math.max(0, w.estimatedMinutes ?? 0), 0);
      const opMinutes = operations
        .filter((op) => op.assignedStaffId === staff.id && !wiOpIds.has(op.id))
        .reduce(
          (sum, op) => sum + Math.max(0, op.plannedSetupMinutes + op.plannedRunMinutes),
          0,
        );
      const jobMinutes =
        staffJobs.filter((j) => j.assignedStaffId === staff.id && !wiJobIds.has(j.id))
          .length * 60;
      const assignedMinutes = wiMinutes + opMinutes + jobMinutes;

      const denominatorMinutes = Math.max(480, scheduledWeekMinutes + proposedMinutes);
      const projectedUtilizationPct = Math.round(
        ((assignedMinutes + proposedMinutes * 0.25) / denominatorMinutes) * 100,
      );
      const utilizationOverLimit = projectedUtilizationPct > maxUtil;

      const conflictReasons: string[] = [];
      if (staff.status !== StaffStatus.ACTIVE) {
        conflictReasons.push(`Staff status is ${staff.status}`);
      }
      if (overlaps.length > 0) {
        conflictReasons.push(
          `Overlaps ${overlaps.map((o) => o.shiftNumber).join(", ")}`,
        );
      }
      if (leaves.length > 0) {
        conflictReasons.push(
          `Approved leave (${leaves.map((l) => l.leaveType).join(", ")})`,
        );
      }
      if (holidayConflicts.length > 0) {
        conflictReasons.push(
          `Full-day holiday (${holidayConflicts.map((h) => h.name).join(", ")})`,
        );
      }
      if (missingSkills.length > 0) {
        conflictReasons.push(`Missing skills: ${missingSkills.join(", ")}`);
      }
      if (utilizationOverLimit) {
        conflictReasons.push(
          `Projected utilization ${projectedUtilizationPct}% exceeds ${maxUtil}% cap`,
        );
      }

      const eligible = conflictReasons.length === 0;
      return {
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        displayName: staff.displayName,
        status: staff.status,
        skills: staff.skills,
        eligible,
        hasConflicts: !eligible,
        conflictReasons,
        overlappingShifts: overlaps,
        timeOffConflicts: leaves,
        holidayConflicts,
        missingSkills,
        scheduledWeekMinutes,
        assignedLoadMinutes: assignedMinutes,
        projectedUtilizationPct,
        availableFreeMinutes: Math.max(0, denominatorMinutes - assignedMinutes),
      };
    });

    results.sort((a, b) => {
      if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
      if (a.projectedUtilizationPct !== b.projectedUtilizationPct) {
        return a.projectedUtilizationPct - b.projectedUtilizationPct;
      }
      return b.availableFreeMinutes - a.availableFreeMinutes;
    });

    const eligibleCandidates = results.filter((r) => r.eligible);
    const hasConflicts = targetStaffIds
      ? results.some((r) => r.hasConflicts)
      : eligibleCandidates.length === 0;

    return {
      window: { startAt: startAt.toISOString(), endAt: endAt.toISOString() },
      requiredSkills: reqSkills,
      maxUtilizationPct: maxUtil,
      checkedStaffCount: results.length,
      eligibleCount: eligibleCandidates.length,
      hasConflicts,
      results,
      eligibleCandidates,
    };
  }

  async checkShiftConflicts(
    tenant: AuthenticatedOrganization,
    input: CheckShiftConflictsInput,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction((tx) =>
      this.evaluateConflictsInTx(tx, organizationId, input),
    );
  }

  async reassignShift(
    tenant: AuthenticatedOrganization,
    shiftId: string,
    input: ReassignShiftInput,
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
          `Cannot reassign a shift in status "${existing.status}".`,
        );
      }

      const activeAttendance = await tx.staffAttendanceLog?.findFirst({
        where: {
          organizationId,
          shiftId: existing.id,
          status: { in: [AttendanceLogStatus.CLOCKED_IN, AttendanceLogStatus.ON_BREAK] },
        },
        select: { id: true, staffId: true },
      });
      if (activeAttendance) {
        throw new ConflictException(
          "Cannot reassign a shift while an active attendance session is clocked in.",
        );
      }

      const nextLocationId =
        input.locationId !== undefined ? input.locationId : existing.locationId;
      const nextWorkCenterId =
        input.workCenterId !== undefined ? input.workCenterId : existing.workCenterId;

      if (nextLocationId || nextWorkCenterId) {
        await this.validateShiftRelationsTx(tx, organizationId, {
          locationId: nextLocationId,
          workCenterId: nextWorkCenterId,
        });
      }

      let conflictsReport: Awaited<ReturnType<typeof this.evaluateConflictsInTx>> | null =
        null;

      if (input.targetStaffId) {
        conflictsReport = await this.evaluateConflictsInTx(tx, organizationId, {
          startAt: existing.startAt.toISOString(),
          endAt: existing.endAt.toISOString(),
          staffId: input.targetStaffId,
          locationId: nextLocationId,
          workCenterId: nextWorkCenterId,
          requiredSkills: existing.requiredSkills,
          excludeShiftId: existing.id,
          maxUtilizationPct: input.maxUtilizationPct,
        });

        const check = conflictsReport.results[0];
        if (!check) {
          throw new NotFoundException("Target staff member was not found.");
        }
        const blockers: string[] = [];
        if (check.status !== StaffStatus.ACTIVE) {
          blockers.push(`Staff status is ${check.status}`);
        }
        if (check.overlappingShifts.length > 0) {
          blockers.push(
            `Overlaps shift ${check.overlappingShifts.map((o) => o.shiftNumber).join(", ")}`,
          );
        }
        if (check.timeOffConflicts.length > 0 && !input.allowTimeOffOverride) {
          blockers.push("Staff member has approved time off");
        }
        if (check.holidayConflicts.length > 0 && !input.allowHolidayOverride) {
          blockers.push("Shift falls on a full-day holiday");
        }
        if (check.missingSkills.length > 0 && !input.allowSkillOverride) {
          blockers.push(`Missing required skills: ${check.missingSkills.join(", ")}`);
        }
        if (
          input.maxUtilizationPct !== undefined &&
          check.projectedUtilizationPct > input.maxUtilizationPct &&
          !input.allowCapacityOverride
        ) {
          blockers.push(
            `Projected utilization ${check.projectedUtilizationPct}% exceeds ${input.maxUtilizationPct}% limit`,
          );
        }
        if (blockers.length > 0) {
          throw new ConflictException({
            code: "SHIFT_CONFLICT_DETECTED",
            message: `Cannot reassign shift ${existing.shiftNumber}: ${blockers.join("; ")}.`,
            blockers,
            conflicts: check,
          });
        }
      }

      const previousState = {
        shiftId: existing.id,
        staffId: existing.staffId,
        status: existing.status,
        locationId: existing.locationId,
        workCenterId: existing.workCenterId,
        claimedByStaffId: existing.claimedByStaffId,
        claimedAt: existing.claimedAt?.toISOString() ?? null,
      };

      let nextStatus = existing.status;
      if (input.targetStaffId && existing.status === StaffShiftStatus.OPEN) {
        nextStatus = StaffShiftStatus.PUBLISHED;
      } else if (
        input.targetStaffId === null &&
        (existing.status === StaffShiftStatus.PUBLISHED ||
          existing.status === StaffShiftStatus.CLAIMED)
      ) {
        nextStatus = StaffShiftStatus.OPEN;
      }

      const updated = await tx.staffShift.update({
        where: { id: existing.id },
        data: {
          staffId: input.targetStaffId,
          locationId: nextLocationId,
          workCenterId: nextWorkCenterId,
          status: nextStatus,
          ...(input.targetStaffId === null
            ? { claimedByStaffId: null, claimedAt: null }
            : {}),
          updatedByUserId: tenant.userId,
        },
        include: this.shiftInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "work_shift.reassigned",
          resourceType: "StaffShift",
          resourceId: updated.id,
          metadata: {
            shiftNumber: updated.shiftNumber,
            previousStaffId: previousState.staffId,
            newStaffId: updated.staffId,
            previousStatus: previousState.status,
            newStatus: updated.status,
            reason: input.reason ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        shift: updated,
        previousState,
        conflictsChecked: conflictsReport?.results[0] ?? null,
      };
    });
  }

  async getAttendanceExceptions(
    tenant: AuthenticatedOrganization,
    query: AttendanceExceptionsQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const now = new Date();
    const from = query.from
      ? new Date(query.from)
      : new Date(now.getTime() - 7 * 86_400_000);
    const to = query.to ? new Date(query.to) : now;
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new BadRequestException("Invalid attendance exception date range.");
    }

    const lateThreshold = Math.max(1, query.lateThresholdMinutes ?? 1);
    const overtimeThreshold = Math.max(1, query.overtimeThresholdMinutes ?? 15);
    const unclosedGraceMins = Math.max(0, query.unclosedGraceMinutes ?? 30);

    const [shifts, logs] = await Promise.all([
      this.prismaService.raw.staffShift.findMany({
        where: {
          organizationId,
          startAt: { gte: from, lte: to },
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.departmentId ? { departmentId: query.departmentId } : {}),
          ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
          ...(query.staffId ? { staffId: query.staffId } : {}),
          status: { notIn: [StaffShiftStatus.CANCELLED, StaffShiftStatus.DRAFT] },
        },
        include: {
          staff: { select: { id: true, employeeCode: true, displayName: true } },
          location: { select: { id: true, code: true, name: true } },
          workCenter: { select: { id: true, code: true, name: true } },
          attendanceLogs: true,
        },
        orderBy: { startAt: "desc" },
      }),
      this.prismaService.raw.staffAttendanceLog.findMany({
        where: {
          organizationId,
          clockInAt: { gte: from, lte: to },
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
          ...(query.staffId ? { staffId: query.staffId } : {}),
        },
        include: {
          staff: { select: { id: true, employeeCode: true, displayName: true } },
          shift: {
            select: {
              id: true,
              shiftNumber: true,
              startAt: true,
              endAt: true,
              departmentId: true,
              plannedWorkMinutes: true,
            },
          },
          location: { select: { id: true, code: true, name: true } },
          workCenter: { select: { id: true, code: true, name: true } },
        },
        orderBy: { clockInAt: "desc" },
      }),
    ]);

    const exceptions: Array<{
      exceptionType:
        | "MISSED_SHIFT"
        | "UNCLOSED_CLOCK_IN"
        | "LATE_ARRIVAL"
        | "EARLY_DEPARTURE"
        | "OVERTIME_ANOMALY";
      severity: "HIGH" | "MEDIUM" | "LOW";
      staffId: string | null;
      staffName: string | null;
      shiftId: string | null;
      shiftNumber: string | null;
      attendanceId: string | null;
      occurredAt: string;
      minutesDelta: number;
      summary: string;
    }> = [];

    for (const shift of shifts) {
      const graceCutoffMs = shift.endAt.getTime() + unclosedGraceMins * 60_000;
      const shiftEnded = graceCutoffMs <= now.getTime();
      const validLogs = (shift.attendanceLogs ?? []).filter(
        (l) => l.status !== AttendanceLogStatus.MISSED,
      );
      if (
        shift.status === StaffShiftStatus.NO_SHOW ||
        (shiftEnded &&
          shift.staffId &&
          (shift.status === StaffShiftStatus.PUBLISHED ||
            shift.status === StaffShiftStatus.CLAIMED) &&
          validLogs.length === 0)
      ) {
        exceptions.push({
          exceptionType: "MISSED_SHIFT",
          severity: "HIGH",
          staffId: shift.staffId ?? null,
          staffName: shift.staff?.displayName ?? null,
          shiftId: shift.id,
          shiftNumber: shift.shiftNumber,
          attendanceId: null,
          occurredAt: shift.startAt.toISOString(),
          minutesDelta: shift.plannedWorkMinutes,
          summary: `Shift ${shift.shiftNumber} assigned to ${shift.staff?.displayName ?? "staff"} ended with no recorded attendance.`,
        });
      }
    }

    for (const log of logs) {
      if (query.departmentId && log.shift?.departmentId !== query.departmentId) {
        continue;
      }

      const isOpen =
        log.status === AttendanceLogStatus.CLOCKED_IN ||
        log.status === AttendanceLogStatus.ON_BREAK;
      const openTooLong = log.shift
        ? now.getTime() > log.shift.endAt.getTime() + unclosedGraceMins * 60_000
        : now.getTime() - log.clockInAt.getTime() > 12 * 3_600_000;

      if (isOpen && openTooLong) {
        const overdueMins = log.shift
          ? Math.round((now.getTime() - log.shift.endAt.getTime()) / 60_000)
          : Math.round((now.getTime() - log.clockInAt.getTime()) / 60_000);
        exceptions.push({
          exceptionType: "UNCLOSED_CLOCK_IN",
          severity: "HIGH",
          staffId: log.staffId,
          staffName: log.staff?.displayName ?? null,
          shiftId: log.shiftId ?? null,
          shiftNumber: log.shift?.shiftNumber ?? null,
          attendanceId: log.id,
          occurredAt: log.clockInAt.toISOString(),
          minutesDelta: Math.max(0, overdueMins),
          summary: `${log.staff?.displayName ?? "Staff"} has an unclosed attendance session (${overdueMins} mins overdue).`,
        });
      }

      if (log.lateMinutes >= lateThreshold) {
        exceptions.push({
          exceptionType: "LATE_ARRIVAL",
          severity: log.lateMinutes >= 30 ? "HIGH" : "MEDIUM",
          staffId: log.staffId,
          staffName: log.staff?.displayName ?? null,
          shiftId: log.shiftId ?? null,
          shiftNumber: log.shift?.shiftNumber ?? null,
          attendanceId: log.id,
          occurredAt: log.clockInAt.toISOString(),
          minutesDelta: log.lateMinutes,
          summary: `${log.staff?.displayName ?? "Staff"} clocked in ${log.lateMinutes} mins late.`,
        });
      }

      if (log.earlyLeaveMinutes > 0) {
        exceptions.push({
          exceptionType: "EARLY_DEPARTURE",
          severity: log.earlyLeaveMinutes >= 30 ? "MEDIUM" : "LOW",
          staffId: log.staffId,
          staffName: log.staff?.displayName ?? null,
          shiftId: log.shiftId ?? null,
          shiftNumber: log.shift?.shiftNumber ?? null,
          attendanceId: log.id,
          occurredAt: (log.clockOutAt ?? log.clockInAt).toISOString(),
          minutesDelta: log.earlyLeaveMinutes,
          summary: `${log.staff?.displayName ?? "Staff"} clocked out ${log.earlyLeaveMinutes} mins early.`,
        });
      }

      if (log.overtimeMinutes >= overtimeThreshold) {
        exceptions.push({
          exceptionType: "OVERTIME_ANOMALY",
          severity: log.overtimeMinutes >= 120 ? "HIGH" : "MEDIUM",
          staffId: log.staffId,
          staffName: log.staff?.displayName ?? null,
          shiftId: log.shiftId ?? null,
          shiftNumber: log.shift?.shiftNumber ?? null,
          attendanceId: log.id,
          occurredAt: (log.clockOutAt ?? log.clockInAt).toISOString(),
          minutesDelta: log.overtimeMinutes,
          summary: `${log.staff?.displayName ?? "Staff"} logged ${log.overtimeMinutes} mins of overtime.`,
        });
      }
    }

    return {
      window: { from: from.toISOString(), to: to.toISOString() },
      summaryCounts: {
        totalExceptions: exceptions.length,
        missedShifts: exceptions.filter((e) => e.exceptionType === "MISSED_SHIFT")
          .length,
        unclosedClockIns: exceptions.filter(
          (e) => e.exceptionType === "UNCLOSED_CLOCK_IN",
        ).length,
        lateArrivals: exceptions.filter((e) => e.exceptionType === "LATE_ARRIVAL")
          .length,
        earlyDepartures: exceptions.filter(
          (e) => e.exceptionType === "EARLY_DEPARTURE",
        ).length,
        overtimeAnomalies: exceptions.filter(
          (e) => e.exceptionType === "OVERTIME_ANOMALY",
        ).length,
      },
      exceptions,
    };
  }
}
