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
  ShiftSwapRequestStatus,
  StaffShiftStatus,
} from "@scace/db";
import { z } from "zod";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { OrderPlanningService } from "../order-planning/order-planning.service.js";
import { AvailabilityService } from "../staff/availability.service.js";
import { ShiftSchedulingService } from "../staff/shift-scheduling.service.js";
import type {
  McpToolDefinition,
  McpToolExecutionResult,
} from "./mcp.types.js";

const isoDateOrDatetime = z
  .string()
  .trim()
  .min(1)
  .refine((v) => !Number.isNaN(new Date(v).getTime()), {
    message: "Must be a valid ISO date or datetime string.",
  });

function zodToMcpJsonSchema(schema: z.ZodTypeAny): Record<string, unknown> {
  try {
    const raw = z.toJSONSchema(schema, {
      unrepresentable: "any",
    }) as Record<string, unknown>;
    const { $schema: _ignored, ...rest } = raw;
    return rest;
  } catch {
    return { type: "object", additionalProperties: true };
  }
}

function parseWithSchema<T extends z.ZodTypeAny>(
  schema: T,
  raw: unknown,
  toolName: string,
): z.infer<T> {
  const parsed = schema.safeParse(raw ?? {});
  if (!parsed.success) {
    throw new BadRequestException({
      code: "INVALID_MCP_TOOL_ARGUMENTS",
      message: `Invalid arguments for MCP tool "${toolName}".`,
      issues: parsed.error.issues,
    });
  }
  return parsed.data;
}

@Injectable()
export class McpToolsService {
  private readonly toolsByName = new Map<string, McpToolDefinition>();

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(ShiftSchedulingService)
    private readonly shiftSchedulingService: ShiftSchedulingService,
    @Inject(AvailabilityService)
    private readonly availabilityService: AvailabilityService,
    @Inject(OrderPlanningService)
    private readonly orderPlanningService: OrderPlanningService,
  ) {
    this.registerAllTools();
  }

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId() ?? null;
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new ForbiddenException("Organization context mismatch.");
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

  getAllDefinitions(): McpToolDefinition[] {
    return Array.from(this.toolsByName.values());
  }

  getDefinition(toolName: string): McpToolDefinition | undefined {
    return this.toolsByName.get(toolName);
  }

  private register(def: McpToolDefinition) {
    this.toolsByName.set(def.name, def);
  }

  private registerAllTools() {
    // 1. Governance: mcp_list_actions
    const listActionsSchema = z.object({
      status: z
        .enum([
          "DRAFT",
          "PENDING_APPROVAL",
          "APPROVED",
          "EXECUTED",
          "PUBLISHED",
          "REJECTED",
          "UNDONE",
          "FAILED",
        ])
        .optional(),
      toolName: z.string().trim().min(1).optional(),
      onlyUndoable: z.boolean().optional(),
      limit: z.number().int().min(1).max(100).default(25),
    });
    this.register({
      name: "mcp_list_actions",
      category: "MCP_GOVERNANCE",
      title: "List MCP Actions & Drafts",
      description:
        "Inspect staged MCP drafts, executed/published actions, and undo lineage in the current organization.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { mcp: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listActionsSchema),
      parseArgs: (raw) =>
        parseWithSchema(listActionsSchema, raw, "mcp_list_actions") as Record<
          string,
          unknown
        >,
      preview: async () => ({ readOnly: true }),
      execute: async () => {
        throw new BadRequestException(
          "mcp_list_actions must be dispatched through McpService.",
        );
      },
    });

    // 2. Governance: mcp_undo_action
    const undoActionSchema = z.object({
      actionId: z.string().trim().min(1),
      reason: z.string().trim().max(500).nullable().optional(),
      force: z.boolean().optional(),
    });
    this.register({
      name: "mcp_undo_action",
      category: "MCP_GOVERNANCE",
      title: "Undo Executed or Published MCP Action",
      description:
        "Roll back a previously executed or published MCP action using its captured before/after snapshot and immutable undo lineage.",
      isMutation: true,
      reversible: false,
      requiredPermissions: { mcp: ["undo"] },
      inputJsonSchema: zodToMcpJsonSchema(undoActionSchema),
      parseArgs: (raw) =>
        parseWithSchema(undoActionSchema, raw, "mcp_undo_action") as Record<
          string,
          unknown
        >,
      preview: async (tenant, args) => {
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const target = await this.prismaService.raw.mcpActionRecord.findFirst({
          where: { id: String(args.actionId), organizationId },
          select: {
            id: true,
            actionNumber: true,
            toolName: true,
            status: true,
            rollbackStrategy: true,
            targetEntityType: true,
            targetEntityId: true,
            targetEntityIds: true,
            undoneByActionId: true,
          },
        });
        if (!target) {
          throw new NotFoundException("Target MCP action was not found.");
        }
        return {
          targetActionId: target.id,
          actionNumber: target.actionNumber,
          toolName: target.toolName,
          currentStatus: target.status,
          rollbackStrategy: target.rollbackStrategy,
          alreadyUndone: Boolean(target.undoneByActionId),
        };
      },
      execute: async () => {
        throw new BadRequestException(
          "mcp_undo_action must be dispatched through McpService.",
        );
      },
    });

    // 3. shift_list_availability
    const availabilitySchema = z.object({
      from: isoDateOrDatetime,
      to: isoDateOrDatetime,
      departmentId: z.string().trim().min(1).optional(),
      teamId: z.string().trim().min(1).optional(),
      staffIds: z.array(z.string().trim().min(1)).max(100).optional(),
      skills: z.array(z.string().trim().min(1)).max(30).optional(),
      minTotalFreeMinutes: z.number().int().min(0).optional(),
      includeBreakdown: z.boolean().optional(),
    });
    this.register({
      name: "shift_list_availability",
      category: "SHIFT_SCHEDULING",
      title: "Query Staff Availability & Skills",
      description:
        "Inspect staff working schedules, holidays, approved time-off deductions, skills, and net free minutes across a date range.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { staff: ["read"], timeOff: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(availabilitySchema),
      parseArgs: (raw) =>
        parseWithSchema(
          availabilitySchema,
          raw,
          "shift_list_availability",
        ) as Record<string, unknown>,
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args) => {
        const res = await this.availabilityService.queryAvailability(
          tenant,
          args as unknown as z.infer<typeof availabilitySchema>,
        );
        return { resultSummary: res as unknown as Record<string, unknown> };
      },
    });

    // 4. shift_check_conflicts
    const checkConflictsSchema = z.object({
      startAt: z.string().datetime(),
      endAt: z.string().datetime(),
      staffId: z.string().trim().min(1).nullable().optional(),
      staffIds: z.array(z.string().trim().min(1)).max(100).optional(),
      locationId: z.string().trim().min(1).nullable().optional(),
      workCenterId: z.string().trim().min(1).nullable().optional(),
      departmentId: z.string().trim().min(1).nullable().optional(),
      requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
      excludeShiftId: z.string().trim().min(1).optional(),
      maxUtilizationPct: z.number().int().min(10).max(200).optional(),
    });
    this.register({
      name: "shift_check_conflicts",
      category: "SHIFT_SCHEDULING",
      title: "Check Shift Conflicts & Candidate Eligibility",
      description:
        "Detect overlapping shifts, approved time off, holidays, missing skills, and utilization limits for candidate staff.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(checkConflictsSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          checkConflictsSchema,
          raw,
          "shift_check_conflicts",
        ) as Record<string, unknown>,
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args) => {
        const res = await this.shiftSchedulingService.checkShiftConflicts(
          tenant,
          args as unknown as z.infer<typeof checkConflictsSchema>,
        );
        return { resultSummary: res as unknown as Record<string, unknown> };
      },
    });

    // 5. shift_list_shifts
    const listShiftsSchema = z.object({
      from: isoDateOrDatetime.optional(),
      to: isoDateOrDatetime.optional(),
      staffId: z.string().trim().min(1).optional(),
      locationId: z.string().trim().min(1).optional(),
      departmentId: z.string().trim().min(1).optional(),
      teamId: z.string().trim().min(1).optional(),
      workCenterId: z.string().trim().min(1).optional(),
      status: z
        .enum([
          "DRAFT",
          "PUBLISHED",
          "OPEN",
          "CLAIMED",
          "IN_PROGRESS",
          "COMPLETED",
          "CANCELLED",
          "NO_SHOW",
        ])
        .optional(),
      openOnly: z.boolean().optional(),
      limit: z.number().int().min(1).max(100).default(25),
    });
    this.register({
      name: "shift_list_shifts",
      category: "SHIFT_SCHEDULING",
      title: "List Staff & Open Shifts",
      description:
        "List draft, open, published, or active staff shifts filtered by window, staff, location, department, or work center.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listShiftsSchema),
      parseArgs: (raw) =>
        parseWithSchema(listShiftsSchema, raw, "shift_list_shifts") as Record<
          string,
          unknown
        >,
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args) => {
        const res = await this.shiftSchedulingService.listShifts(
          tenant,
          args as unknown as z.infer<typeof listShiftsSchema> & {
            status?: StaffShiftStatus;
          },
        );
        return { resultSummary: res as unknown as Record<string, unknown> };
      },
    });

    // 6. shift_attendance_exceptions
    const attendanceExceptionsSchema = z.object({
      from: isoDateOrDatetime.optional(),
      to: isoDateOrDatetime.optional(),
      locationId: z.string().trim().min(1).optional(),
      departmentId: z.string().trim().min(1).optional(),
      workCenterId: z.string().trim().min(1).optional(),
      staffId: z.string().trim().min(1).optional(),
      lateThresholdMinutes: z.number().int().min(1).max(480).optional(),
      overtimeThresholdMinutes: z.number().int().min(1).max(1440).optional(),
      unclosedGraceMinutes: z.number().int().min(0).max(480).optional(),
    });
    this.register({
      name: "shift_attendance_exceptions",
      category: "ATTENDANCE_SWAPS",
      title: "Summarize Attendance Exceptions",
      description:
        "Summarize missed shifts, unclosed clock-ins, late arrivals, early departures, and overtime anomalies.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(attendanceExceptionsSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          attendanceExceptionsSchema,
          raw,
          "shift_attendance_exceptions",
        ) as Record<string, unknown>,
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args) => {
        const res = await this.shiftSchedulingService.getAttendanceExceptions(
          tenant,
          args as unknown as z.infer<typeof attendanceExceptionsSchema>,
        );
        return { resultSummary: res as unknown as Record<string, unknown> };
      },
    });

    // 7. shift_list_swaps
    const listSwapsSchema = z.object({
      status: z
        .enum([
          "PENDING_PEER",
          "PENDING_APPROVAL",
          "APPROVED",
          "REJECTED",
          "CANCELLED",
        ])
        .optional(),
      staffId: z.string().trim().min(1).optional(),
      shiftId: z.string().trim().min(1).optional(),
      limit: z.number().int().min(1).max(100).default(25),
    });
    this.register({
      name: "shift_list_swaps",
      category: "ATTENDANCE_SWAPS",
      title: "List Shift Swap Requests",
      description:
        "Inspect pending or historical direct shift swap and open offer requests.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listSwapsSchema),
      parseArgs: (raw) =>
        parseWithSchema(listSwapsSchema, raw, "shift_list_swaps") as Record<
          string,
          unknown
        >,
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args) => {
        const res = await this.shiftSchedulingService.listSwapRequests(
          tenant,
          args as unknown as z.infer<typeof listSwapsSchema> & {
            status?: ShiftSwapRequestStatus;
          },
        );
        return { resultSummary: res as unknown as Record<string, unknown> };
      },
    });

    // 8. staff_workload_overview
    const workloadOverviewSchema = z.object({
      from: isoDateOrDatetime.optional(),
      to: isoDateOrDatetime.optional(),
      locationId: z.string().trim().min(1).optional(),
      workCenterId: z.string().trim().min(1).optional(),
      requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
    });
    this.register({
      name: "staff_workload_overview",
      category: "WORKFORCE_LOAD",
      title: "Get Staff Shift & Workload Utilization",
      description:
        "Inspect real-time staff utilization balancing net shift minutes against assigned work items, production operations, and staff jobs.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { staff: ["read"], workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(workloadOverviewSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          workloadOverviewSchema,
          raw,
          "staff_workload_overview",
        ) as Record<string, unknown>,
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args) => {
        const res = await this.orderPlanningService.getWorkloadOverview(
          tenant,
          args as unknown as z.infer<typeof workloadOverviewSchema>,
        );
        return { resultSummary: res as unknown as Record<string, unknown> };
      },
    });

    // 9. shift_create_shift (Reversible)
    const createShiftSchema = z.object({
      shiftNumber: z.string().trim().min(1).max(64).optional(),
      shiftTemplateId: z.string().trim().min(1).nullable().optional(),
      staffId: z.string().trim().min(1).nullable().optional(),
      locationId: z.string().trim().min(1).nullable().optional(),
      departmentId: z.string().trim().min(1).nullable().optional(),
      teamId: z.string().trim().min(1).nullable().optional(),
      workCenterId: z.string().trim().min(1).nullable().optional(),
      title: z.string().trim().max(160).nullable().optional(),
      shiftDate: isoDateOrDatetime.optional(),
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
    this.register({
      name: "shift_create_shift",
      category: "SHIFT_SCHEDULING",
      title: "Create Draft or Published Shift",
      description:
        "Create a single draft or published staff shift with automatic overlap, time-off, and holiday conflict checks. Supports undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["create"] },
      inputJsonSchema: zodToMcpJsonSchema(createShiftSchema),
      parseArgs: (raw) =>
        parseWithSchema(createShiftSchema, raw, "shift_create_shift") as Record<
          string,
          unknown
        >,
      preview: async (tenant, args) => {
        const data = args as unknown as z.infer<typeof createShiftSchema>;
        const conflictCheck = await this.shiftSchedulingService.checkShiftConflicts(
          tenant,
          {
            startAt: data.startAt,
            endAt: data.endAt,
            staffId: data.staffId ?? undefined,
            locationId: data.locationId ?? undefined,
            workCenterId: data.workCenterId ?? undefined,
            departmentId: data.departmentId ?? undefined,
            requiredSkills: data.requiredSkills,
          },
        );
        return {
          targetEntityType: "StaffShift",
          targetStatus: data.publish
            ? data.staffId
              ? "PUBLISHED"
              : "OPEN"
            : "DRAFT",
          startAt: data.startAt,
          endAt: data.endAt,
          staffId: data.staffId ?? null,
          conflictSummary: data.staffId ? conflictCheck.results[0] ?? null : null,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const data = args as unknown as z.infer<typeof createShiftSchema>;
        const shift = await this.shiftSchedulingService.createShift(
          tenant,
          data,
          ipAddress,
        );
        return {
          targetEntityType: "StaffShift",
          targetEntityId: shift.id,
          targetEntityIds: [shift.id],
          rollbackStrategy: "CANCEL_CREATED_SHIFTS",
          beforeSnapshot: null,
          afterSnapshot: {
            shifts: [
              {
                id: shift.id,
                shiftNumber: shift.shiftNumber,
                status: shift.status,
                staffId: shift.staffId,
              },
            ],
          },
          resultSummary: { shift },
        };
      },
    });

    // 10. shift_update_shift (Reversible)
    const updateShiftSchema = z.object({
      shiftId: z.string().trim().min(1),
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
    this.register({
      name: "shift_update_shift",
      category: "SHIFT_SCHEDULING",
      title: "Update Shift Details or Window",
      description:
        "Modify a shift's time window, location, work center, required skills, or staff assignment with conflict detection. Supports undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["update"] },
      inputJsonSchema: zodToMcpJsonSchema(updateShiftSchema),
      parseArgs: (raw) =>
        parseWithSchema(updateShiftSchema, raw, "shift_update_shift") as Record<
          string,
          unknown
        >,
      preview: async (tenant, args) => {
        const data = args as unknown as z.infer<typeof updateShiftSchema>;
        const existing = await this.shiftSchedulingService.getShift(
          tenant,
          data.shiftId,
        );
        const startAt = data.startAt ?? existing.startAt.toISOString();
        const endAt = data.endAt ?? existing.endAt.toISOString();
        const nextStaff =
          data.staffId !== undefined ? data.staffId : existing.staffId;
        const conflicts = nextStaff
          ? await this.shiftSchedulingService.checkShiftConflicts(tenant, {
              startAt,
              endAt,
              staffId: nextStaff,
              excludeShiftId: existing.id,
              requiredSkills: data.requiredSkills ?? existing.requiredSkills,
            })
          : null;
        return {
          targetEntityType: "StaffShift",
          targetEntityId: existing.id,
          shiftNumber: existing.shiftNumber,
          currentStaffId: existing.staffId,
          proposedStaffId: nextStaff,
          conflicts: conflicts?.results[0] ?? null,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const { shiftId, ...payload } = args as unknown as z.infer<
          typeof updateShiftSchema
        >;
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const existing = await this.prismaService.raw.staffShift.findFirst({
          where: { id: shiftId, organizationId },
        });
        if (!existing) {
          throw new NotFoundException("Staff shift was not found.");
        }
        const beforeSnapshot = this.captureShiftSnapshot(existing);
        const updated = await this.shiftSchedulingService.updateShift(
          tenant,
          shiftId,
          payload,
          ipAddress,
        );
        return {
          targetEntityType: "StaffShift",
          targetEntityId: updated.id,
          targetEntityIds: [updated.id],
          rollbackStrategy: "RESTORE_SHIFT_FIELDS",
          beforeSnapshot: { shift: beforeSnapshot },
          afterSnapshot: { shift: this.captureShiftSnapshot(updated) },
          resultSummary: { shift: updated },
        };
      },
    });

    // 11. shift_reassign_shift (Reversible)
    const reassignShiftSchema = z.object({
      shiftId: z.string().trim().min(1),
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
    this.register({
      name: "shift_reassign_shift",
      category: "SHIFT_SCHEDULING",
      title: "Conflict-Checked Shift Reassignment",
      description:
        "Reassign or unassign a shift with automatic overlap, time-off, holiday, skill, and utilization checks. Fully undoable.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["update"] },
      inputJsonSchema: zodToMcpJsonSchema(reassignShiftSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          reassignShiftSchema,
          raw,
          "shift_reassign_shift",
        ) as Record<string, unknown>,
      preview: async (tenant, args) => {
        const data = args as unknown as z.infer<typeof reassignShiftSchema>;
        const existing = await this.shiftSchedulingService.getShift(
          tenant,
          data.shiftId,
        );
        const conflicts = data.targetStaffId
          ? await this.shiftSchedulingService.checkShiftConflicts(tenant, {
              startAt: existing.startAt.toISOString(),
              endAt: existing.endAt.toISOString(),
              staffId: data.targetStaffId,
              locationId: data.locationId ?? existing.locationId,
              workCenterId: data.workCenterId ?? existing.workCenterId,
              requiredSkills: existing.requiredSkills,
              excludeShiftId: existing.id,
              maxUtilizationPct: data.maxUtilizationPct,
            })
          : null;
        return {
          targetEntityType: "StaffShift",
          targetEntityId: existing.id,
          shiftNumber: existing.shiftNumber,
          previousStaffId: existing.staffId,
          targetStaffId: data.targetStaffId,
          conflicts: conflicts?.results[0] ?? null,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const { shiftId, ...payload } = args as unknown as z.infer<
          typeof reassignShiftSchema
        >;
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const existing = await this.prismaService.raw.staffShift.findFirst({
          where: { id: shiftId, organizationId },
        });
        if (!existing) {
          throw new NotFoundException("Staff shift was not found.");
        }
        const beforeSnapshot = this.captureShiftSnapshot(existing);
        const result = await this.shiftSchedulingService.reassignShift(
          tenant,
          shiftId,
          payload,
          ipAddress,
        );
        return {
          targetEntityType: "StaffShift",
          targetEntityId: result.shift.id,
          targetEntityIds: [result.shift.id],
          rollbackStrategy: "RESTORE_SHIFT_FIELDS",
          beforeSnapshot: { shift: beforeSnapshot },
          afterSnapshot: { shift: this.captureShiftSnapshot(result.shift) },
          resultSummary: result as unknown as Record<string, unknown>,
        };
      },
    });

    // 12. shift_generate_roster (Reversible batch creation)
    const generateRosterSchema = z.object({
      from: isoDateOrDatetime,
      to: isoDateOrDatetime,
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
    this.register({
      name: "shift_generate_roster",
      category: "SHIFT_SCHEDULING",
      title: "Generate Draft or Published Roster",
      description:
        "Batch-generate staff or open shifts over a date range while automatically skipping conflicts, holidays, and approved leave. Supports batch undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["create"] },
      inputJsonSchema: zodToMcpJsonSchema(generateRosterSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          generateRosterSchema,
          raw,
          "shift_generate_roster",
        ) as Record<string, unknown>,
      checkBatchSize: (args) => {
        const data = args as unknown as z.infer<typeof generateRosterSchema>;
        const start = new Date(data.from).getTime();
        const end = new Date(data.to).getTime();
        const days = Math.max(1, Math.ceil((end - start) / 86_400_000) + 1);
        const multiplier = Math.max(
          data.staffIds?.length ?? 0,
          data.openSlotsPerDay ?? 1,
        );
        return Math.max(days, days * multiplier);
      },
      preview: async (tenant, args) => {
        const data = args as unknown as z.infer<typeof generateRosterSchema>;
        const availability = await this.availabilityService.queryAvailability(
          tenant,
          {
            from: data.from,
            to: data.to,
            departmentId: data.departmentId,
            teamId: data.teamId,
            staffIds: data.staffIds,
            includeBreakdown: false,
          },
        );
        return {
          targetEntityType: "StaffShift",
          from: data.from,
          to: data.to,
          publishImmediately: data.publishImmediately ?? false,
          eligibleStaffCount: availability.staff.length,
          openSlotsPerDay: data.openSlotsPerDay ?? 0,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const data = args as unknown as z.infer<typeof generateRosterSchema>;
        const res = await this.shiftSchedulingService.generateRoster(
          tenant,
          data,
          ipAddress,
        );
        const createdIds = res.shifts.map((s: { id: string }) => s.id);
        return {
          targetEntityType: "StaffShift",
          targetEntityId: createdIds[0] ?? null,
          targetEntityIds: createdIds,
          rollbackStrategy: "CANCEL_CREATED_SHIFTS",
          beforeSnapshot: null,
          afterSnapshot: {
            shifts: res.shifts.map(
              (s: {
                id: string;
                shiftNumber: string;
                status: string;
                staffId: string | null;
              }) => ({
                id: s.id,
                shiftNumber: s.shiftNumber,
                status: s.status,
                staffId: s.staffId,
              }),
            ),
          },
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // 13. shift_publish_shifts (Reversible batch publish -> DRAFT)
    const publishShiftsSchema = z.object({
      shiftIds: z.array(z.string().trim().min(1)).max(200).optional(),
      from: isoDateOrDatetime.optional(),
      to: isoDateOrDatetime.optional(),
      locationId: z.string().trim().min(1).optional(),
      departmentId: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "shift_publish_shifts",
      category: "SHIFT_SCHEDULING",
      title: "Batch Publish Draft Shifts",
      description:
        "Publish DRAFT shifts into PUBLISHED or OPEN status by shift IDs or date/location filter. Supports undo back to DRAFT.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["publish"] },
      inputJsonSchema: zodToMcpJsonSchema(publishShiftsSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          publishShiftsSchema,
          raw,
          "shift_publish_shifts",
        ) as Record<string, unknown>,
      checkBatchSize: (args) => {
        const data = args as unknown as z.infer<typeof publishShiftsSchema>;
        return data.shiftIds?.length ?? 1;
      },
      preview: async (tenant, args) => {
        const data = args as unknown as z.infer<typeof publishShiftsSchema>;
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const drafts = await this.prismaService.raw.staffShift.findMany({
          where: {
            organizationId,
            status: StaffShiftStatus.DRAFT,
            ...(data.shiftIds && data.shiftIds.length > 0
              ? { id: { in: data.shiftIds } }
              : {}),
            ...(data.locationId ? { locationId: data.locationId } : {}),
            ...(data.departmentId ? { departmentId: data.departmentId } : {}),
          },
          select: { id: true, shiftNumber: true, staffId: true, startAt: true },
        });
        return {
          targetEntityType: "StaffShift",
          draftCountToPublish: drafts.length,
          shiftNumbers: drafts.map((d) => d.shiftNumber),
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const data = args as unknown as z.infer<typeof publishShiftsSchema>;
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const preDrafts = await this.prismaService.raw.staffShift.findMany({
          where: {
            organizationId,
            status: StaffShiftStatus.DRAFT,
            ...(data.shiftIds && data.shiftIds.length > 0
              ? { id: { in: data.shiftIds } }
              : {}),
            ...(data.locationId ? { locationId: data.locationId } : {}),
            ...(data.departmentId ? { departmentId: data.departmentId } : {}),
            ...(data.from || data.to
              ? {
                  shiftDate: {
                    ...(data.from ? { gte: new Date(data.from) } : {}),
                    ...(data.to ? { lte: new Date(data.to) } : {}),
                  },
                }
              : {}),
          },
          select: {
            id: true,
            shiftNumber: true,
            status: true,
            publishedAt: true,
            publishedByUserId: true,
          },
        });
        const res = await this.shiftSchedulingService.publishShifts(
          tenant,
          data,
          ipAddress,
        );
        const publishedIds = res.shifts.map((s: { id: string }) => s.id);
        return {
          targetEntityType: "StaffShift",
          targetEntityId: publishedIds[0] ?? null,
          targetEntityIds: publishedIds,
          rollbackStrategy: "REVERT_PUBLISHED_SHIFTS_TO_DRAFT",
          beforeSnapshot: {
            shifts: preDrafts
              .filter((d) => publishedIds.includes(d.id))
              .map((d) => ({
                id: d.id,
                shiftNumber: d.shiftNumber,
                status: d.status,
                publishedAt: d.publishedAt?.toISOString() ?? null,
                publishedByUserId: d.publishedByUserId,
              })),
          },
          afterSnapshot: {
            shifts: res.shifts.map((s: { id: string; status: string }) => ({
              id: s.id,
              status: s.status,
            })),
          },
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // 14. shift_cancel_shift (Reversible)
    const cancelShiftSchema = z.object({
      shiftId: z.string().trim().min(1),
      reason: z.string().trim().max(500).nullable().optional(),
    });
    this.register({
      name: "shift_cancel_shift",
      category: "SHIFT_SCHEDULING",
      title: "Cancel Staff Shift",
      description:
        "Cancel an upcoming or active shift with reason. Undo restores prior status and assignment.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["cancel"] },
      inputJsonSchema: zodToMcpJsonSchema(cancelShiftSchema),
      parseArgs: (raw) =>
        parseWithSchema(cancelShiftSchema, raw, "shift_cancel_shift") as Record<
          string,
          unknown
        >,
      preview: async (tenant, args) => {
        const data = args as unknown as z.infer<typeof cancelShiftSchema>;
        const shift = await this.shiftSchedulingService.getShift(
          tenant,
          data.shiftId,
        );
        return {
          targetEntityType: "StaffShift",
          targetEntityId: shift.id,
          shiftNumber: shift.shiftNumber,
          currentStatus: shift.status,
          reason: data.reason ?? null,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const data = args as unknown as z.infer<typeof cancelShiftSchema>;
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const existing = await this.prismaService.raw.staffShift.findFirst({
          where: { id: data.shiftId, organizationId },
        });
        if (!existing) {
          throw new NotFoundException("Staff shift was not found.");
        }
        const beforeSnapshot = this.captureShiftSnapshot(existing);
        const updated = await this.shiftSchedulingService.cancelShift(
          tenant,
          data.shiftId,
          data.reason,
          ipAddress,
        );
        return {
          targetEntityType: "StaffShift",
          targetEntityId: updated.id,
          targetEntityIds: [updated.id],
          rollbackStrategy: "RESTORE_SHIFT_FIELDS",
          beforeSnapshot: { shift: beforeSnapshot },
          afterSnapshot: { shift: this.captureShiftSnapshot(updated) },
          resultSummary: { shift: updated },
        };
      },
    });

    // 15. shift_review_swap (Reversible)
    const reviewSwapSchema = z.object({
      swapId: z.string().trim().min(1),
      approve: z.boolean(),
      note: z.string().trim().max(500).nullable().optional(),
    });
    this.register({
      name: "shift_review_swap",
      category: "ATTENDANCE_SWAPS",
      title: "Approve or Reject Shift Swap Request",
      description:
        "Approve or reject a direct shift swap or open shift offer with automatic conflict detection. Supports undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["approveSwap"] },
      inputJsonSchema: zodToMcpJsonSchema(reviewSwapSchema),
      parseArgs: (raw) =>
        parseWithSchema(reviewSwapSchema, raw, "shift_review_swap") as Record<
          string,
          unknown
        >,
      preview: async (tenant, args) => {
        const data = args as unknown as z.infer<typeof reviewSwapSchema>;
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const swap = await this.prismaService.raw.shiftSwapRequest.findFirst({
          where: { id: data.swapId, organizationId },
          include: { shift: true, targetShift: true },
        });
        if (!swap) {
          throw new NotFoundException("Shift swap request was not found.");
        }
        return {
          targetEntityType: "ShiftSwapRequest",
          targetEntityId: swap.id,
          currentStatus: swap.status,
          approve: data.approve,
          shiftId: swap.shiftId,
          targetStaffId: swap.targetStaffId,
          targetShiftId: swap.targetShiftId,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const data = args as unknown as z.infer<typeof reviewSwapSchema>;
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const swapBefore = await this.prismaService.raw.shiftSwapRequest.findFirst({
          where: { id: data.swapId, organizationId },
          include: { shift: true, targetShift: true },
        });
        if (!swapBefore) {
          throw new NotFoundException("Shift swap request was not found.");
        }

        const beforeSnapshot = {
          swap: {
            id: swapBefore.id,
            status: swapBefore.status,
            reviewedByUserId: swapBefore.reviewedByUserId,
            reviewedAt: swapBefore.reviewedAt?.toISOString() ?? null,
            reviewNote: swapBefore.reviewNote,
          },
          shift: swapBefore.shift
            ? this.captureShiftSnapshot(swapBefore.shift)
            : null,
          targetShift: swapBefore.targetShift
            ? this.captureShiftSnapshot(swapBefore.targetShift)
            : null,
        };

        const reviewed = await this.shiftSchedulingService.reviewSwapRequest(
          tenant,
          data.swapId,
          { approve: data.approve, note: data.note },
          ipAddress,
        );

        return {
          targetEntityType: "ShiftSwapRequest",
          targetEntityId: reviewed.id,
          targetEntityIds: [
            reviewed.id,
            swapBefore.shiftId,
            ...(swapBefore.targetShiftId ? [swapBefore.targetShiftId] : []),
          ],
          rollbackStrategy: "RESTORE_SWAP_AND_SHIFTS",
          beforeSnapshot,
          afterSnapshot: {
            swapStatus: reviewed.status,
          },
          resultSummary: { swap: reviewed },
        };
      },
    });

    // 16. staff_assign_balanced_load (Reversible)
    const assignBalancedLoadSchema = z.object({
      orderId: z.string().trim().min(1).optional(),
      operationIds: z.array(z.string().trim().min(1)).max(100).optional(),
      staffJobIds: z.array(z.string().trim().min(1)).max(100).optional(),
      workItemIds: z.array(z.string().trim().min(1)).max(100).optional(),
      locationId: z.string().trim().min(1).optional(),
      workCenterId: z.string().trim().min(1).optional(),
      requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
      preferredStaffId: z.string().trim().min(1).optional(),
      maxUtilizationPct: z.number().int().min(10).max(200).optional(),
      overrideCapacity: z.boolean().optional(),
      overrideReason: z.string().trim().max(500).nullable().optional(),
    });
    this.register({
      name: "staff_assign_balanced_load",
      category: "WORKFORCE_LOAD",
      title: "Load-Balance Staff Assignments",
      description:
        "Assign production operations, staff jobs, and work items to qualified shifted staff with the lowest active workload utilization. Supports undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { production: ["schedule"], workItem: ["assign"] },
      inputJsonSchema: zodToMcpJsonSchema(assignBalancedLoadSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          assignBalancedLoadSchema,
          raw,
          "staff_assign_balanced_load",
        ) as Record<string, unknown>,
      checkBatchSize: (args) => {
        const data = args as unknown as z.infer<typeof assignBalancedLoadSchema>;
        return (
          (data.operationIds?.length ?? 0) +
          (data.staffJobIds?.length ?? 0) +
          (data.workItemIds?.length ?? 0) || 1
        );
      },
      preview: async (tenant, args) => {
        const data = args as unknown as z.infer<typeof assignBalancedLoadSchema>;
        const overview = await this.orderPlanningService.getWorkloadOverview(
          tenant,
          {
            locationId: data.locationId,
            workCenterId: data.workCenterId,
            requiredSkills: data.requiredSkills,
          },
        );
        return {
          targetEntityType: "WorkloadAssignment",
          orderId: data.orderId ?? null,
          candidateCount: overview.staff.filter((s) => s.matchesRequiredSkills)
            .length,
          topCandidate: overview.staff[0] ?? null,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const data = args as unknown as z.infer<typeof assignBalancedLoadSchema>;
        const organizationId = this.resolveVerifiedOrganizationId(tenant);

        // Capture prior assignments before executing
        const preOps = data.operationIds?.length
          ? await this.prismaService.raw.productionOperation.findMany({
              where: { id: { in: data.operationIds }, organizationId },
              select: { id: true, assignedStaffId: true },
            })
          : data.orderId
            ? await this.prismaService.raw.productionOperation.findMany({
                where: {
                  organizationId,
                  productionBatch: { orderId: data.orderId },
                },
                select: { id: true, assignedStaffId: true },
              })
            : [];
        const preOpWorkItems = preOps.length
          ? await this.prismaService.raw.workItem.findMany({
              where: {
                organizationId,
                productionOperationId: { in: preOps.map((o) => o.id) },
              },
              select: { id: true, assignedStaffId: true, assignedByUserId: true },
            })
          : [];
        const preJobs = data.staffJobIds?.length
          ? await this.prismaService.raw.staffJob.findMany({
              where: { id: { in: data.staffJobIds }, organizationId },
              select: { id: true, assignedStaffId: true },
            })
          : data.orderId
            ? await this.prismaService.raw.staffJob.findMany({
                where: { organizationId, orderId: data.orderId },
                select: { id: true, assignedStaffId: true },
              })
            : [];
        const preWorkItems = data.workItemIds?.length
          ? await this.prismaService.raw.workItem.findMany({
              where: { id: { in: data.workItemIds }, organizationId },
              select: { id: true, assignedStaffId: true, assignedByUserId: true },
            })
          : [];

        const result = await this.orderPlanningService.suggestAndAssignStaffLoad(
          tenant,
          data,
          ipAddress,
        );

        const targetIds = result.assignments.map((a) => a.targetId);
        return {
          targetEntityType: "WorkloadAssignment",
          targetEntityId: targetIds[0] ?? data.orderId ?? null,
          targetEntityIds: targetIds,
          rollbackStrategy: "RESTORE_WORKLOAD_ASSIGNMENTS",
          beforeSnapshot: {
            operations: preOps,
            opWorkItems: preOpWorkItems,
            staffJobs: preJobs,
            workItems: preWorkItems,
          },
          afterSnapshot: {
            assignments: result.assignments,
          },
          resultSummary: result as unknown as Record<string, unknown>,
        };
      },
    });
  }

  private captureShiftSnapshot(shift: {
    id: string;
    shiftNumber: string;
    staffId: string | null;
    locationId: string | null;
    departmentId: string | null;
    teamId: string | null;
    workCenterId: string | null;
    title: string | null;
    shiftDate: Date;
    startAt: Date;
    endAt: Date;
    plannedBreakMinutes: number;
    plannedWorkMinutes: number;
    timezone: string;
    status: StaffShiftStatus;
    requiredSkills: string[];
    notes: string | null;
    publishedAt: Date | null;
    publishedByUserId: string | null;
    claimedAt: Date | null;
    claimedByStaffId: string | null;
    cancelledAt: Date | null;
    cancelReason: string | null;
  }) {
    return {
      id: shift.id,
      shiftNumber: shift.shiftNumber,
      staffId: shift.staffId,
      locationId: shift.locationId,
      departmentId: shift.departmentId,
      teamId: shift.teamId,
      workCenterId: shift.workCenterId,
      title: shift.title,
      shiftDate: shift.shiftDate.toISOString(),
      startAt: shift.startAt.toISOString(),
      endAt: shift.endAt.toISOString(),
      plannedBreakMinutes: shift.plannedBreakMinutes,
      plannedWorkMinutes: shift.plannedWorkMinutes,
      timezone: shift.timezone,
      status: shift.status,
      requiredSkills: [...shift.requiredSkills],
      notes: shift.notes,
      publishedAt: shift.publishedAt?.toISOString() ?? null,
      publishedByUserId: shift.publishedByUserId,
      claimedAt: shift.claimedAt?.toISOString() ?? null,
      claimedByStaffId: shift.claimedByStaffId,
      cancelledAt: shift.cancelledAt?.toISOString() ?? null,
      cancelReason: shift.cancelReason,
    };
  }

  async executeRollbackTx(
    tx: Prisma.TransactionClient,
    tenant: AuthenticatedOrganization,
    params: {
      organizationId: string;
      actionId: string;
      rollbackStrategy: string | null;
      beforeSnapshot: Record<string, unknown> | null;
      afterSnapshot: Record<string, unknown> | null;
      force?: boolean;
      reason?: string | null;
    },
  ): Promise<Record<string, unknown>> {
    const strategy = params.rollbackStrategy;
    if (!strategy) {
      throw new BadRequestException(
        "This MCP action does not define a reversible rollback strategy.",
      );
    }

    if (strategy === "CANCEL_CREATED_SHIFTS") {
      const created =
        (params.afterSnapshot?.shifts as Array<{ id: string }> | undefined) ?? [];
      if (created.length === 0) {
        return { revertedCount: 0, note: "No created shifts to cancel." };
      }
      const ids = created.map((s) => s.id);
      const currentShifts = await tx.staffShift.findMany({
        where: { id: { in: ids }, organizationId: params.organizationId },
        include: { attendanceLogs: true },
      });

      const revertedIds: string[] = [];
      for (const s of currentShifts) {
        if (
          !params.force &&
          (s.status === StaffShiftStatus.IN_PROGRESS ||
            s.status === StaffShiftStatus.COMPLETED ||
            (s.attendanceLogs ?? []).length > 0)
        ) {
          throw new ConflictException(
            `Cannot undo shift ${s.shiftNumber}: attendance activity or completion already exists (pass force=true to override).`,
          );
        }
        if (s.status !== StaffShiftStatus.CANCELLED) {
          await tx.staffShift.update({
            where: { id: s.id },
            data: {
              status: StaffShiftStatus.CANCELLED,
              cancelledAt: new Date(),
              cancelReason:
                params.reason?.trim() || `Undone MCP action ${params.actionId}`,
              updatedByUserId: tenant.userId,
            },
          });
          revertedIds.push(s.id);
        }
      }
      return {
        rollbackStrategy: strategy,
        revertedCount: revertedIds.length,
        revertedShiftIds: revertedIds,
      };
    }

    if (strategy === "REVERT_PUBLISHED_SHIFTS_TO_DRAFT") {
      const priorShifts =
        (params.beforeSnapshot?.shifts as Array<{
          id: string;
          status: StaffShiftStatus;
          publishedAt: string | null;
          publishedByUserId: string | null;
        }> | undefined) ?? [];
      if (priorShifts.length === 0) {
        return { revertedCount: 0, note: "No published shifts to revert." };
      }
      const ids = priorShifts.map((s) => s.id);
      const currentShifts = await tx.staffShift.findMany({
        where: { id: { in: ids }, organizationId: params.organizationId },
        include: { attendanceLogs: true },
      });

      const revertedIds: string[] = [];
      for (const s of currentShifts) {
        const prior = priorShifts.find((p) => p.id === s.id);
        if (!prior) continue;
        if (
          !params.force &&
          (s.status === StaffShiftStatus.IN_PROGRESS ||
            s.status === StaffShiftStatus.COMPLETED ||
            (s.attendanceLogs ?? []).length > 0)
        ) {
          throw new ConflictException(
            `Cannot revert published shift ${s.shiftNumber} back to DRAFT because attendance/work has already started.`,
          );
        }
        await tx.staffShift.update({
          where: { id: s.id },
          data: {
            status: prior.status,
            publishedAt: prior.publishedAt ? new Date(prior.publishedAt) : null,
            publishedByUserId: prior.publishedByUserId,
            updatedByUserId: tenant.userId,
          },
        });
        revertedIds.push(s.id);
      }
      return {
        rollbackStrategy: strategy,
        revertedCount: revertedIds.length,
        revertedShiftIds: revertedIds,
      };
    }

    if (strategy === "RESTORE_SHIFT_FIELDS") {
      const snap = params.beforeSnapshot?.shift as
        | ReturnType<McpToolsService["captureShiftSnapshot"]>
        | undefined;
      if (!snap) {
        throw new BadRequestException("Missing beforeSnapshot.shift for rollback.");
      }
      const current = await tx.staffShift.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
        include: { attendanceLogs: true },
      });
      if (!current) {
        throw new NotFoundException("Target shift no longer exists.");
      }
      const activeLog = (current.attendanceLogs ?? []).find(
        (l) =>
          l.status === AttendanceLogStatus.CLOCKED_IN ||
          l.status === AttendanceLogStatus.ON_BREAK,
      );
      if (
        !params.force &&
        (current.status === StaffShiftStatus.COMPLETED || Boolean(activeLog))
      ) {
        throw new ConflictException(
          `Cannot undo shift ${current.shiftNumber}: shift is ${current.status} or has active attendance.`,
        );
      }

      if (snap.staffId && !params.force) {
        const overlap = await tx.staffShift.findFirst({
          where: {
            organizationId: params.organizationId,
            staffId: snap.staffId,
            id: { not: snap.id },
            status: {
              notIn: [StaffShiftStatus.CANCELLED, StaffShiftStatus.NO_SHOW],
            },
            startAt: { lt: new Date(snap.endAt) },
            endAt: { gt: new Date(snap.startAt) },
          },
          select: { shiftNumber: true },
        });
        if (overlap) {
          throw new ConflictException(
            `Cannot restore shift ${snap.shiftNumber}: prior staff member now overlaps shift ${overlap.shiftNumber}.`,
          );
        }
      }

      const restored = await tx.staffShift.update({
        where: { id: snap.id },
        data: {
          staffId: snap.staffId,
          locationId: snap.locationId,
          departmentId: snap.departmentId,
          teamId: snap.teamId,
          workCenterId: snap.workCenterId,
          title: snap.title,
          shiftDate: new Date(snap.shiftDate),
          startAt: new Date(snap.startAt),
          endAt: new Date(snap.endAt),
          plannedBreakMinutes: snap.plannedBreakMinutes,
          plannedWorkMinutes: snap.plannedWorkMinutes,
          timezone: snap.timezone,
          status: snap.status,
          requiredSkills: snap.requiredSkills,
          notes: snap.notes,
          publishedAt: snap.publishedAt ? new Date(snap.publishedAt) : null,
          publishedByUserId: snap.publishedByUserId,
          claimedAt: snap.claimedAt ? new Date(snap.claimedAt) : null,
          claimedByStaffId: snap.claimedByStaffId,
          cancelledAt: snap.cancelledAt ? new Date(snap.cancelledAt) : null,
          cancelReason: snap.cancelReason,
          updatedByUserId: tenant.userId,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredShiftId: restored.id,
        restoredStatus: restored.status,
        restoredStaffId: restored.staffId,
      };
    }

    if (strategy === "RESTORE_SWAP_AND_SHIFTS") {
      const swapSnap = params.beforeSnapshot?.swap as
        | {
            id: string;
            status: ShiftSwapRequestStatus;
            reviewedByUserId: string | null;
            reviewedAt: string | null;
            reviewNote: string | null;
          }
        | undefined;
      const shiftSnap = params.beforeSnapshot?.shift as
        | ReturnType<McpToolsService["captureShiftSnapshot"]>
        | null
        | undefined;
      const targetShiftSnap = params.beforeSnapshot?.targetShift as
        | ReturnType<McpToolsService["captureShiftSnapshot"]>
        | null
        | undefined;

      if (!swapSnap) {
        throw new BadRequestException("Missing beforeSnapshot.swap for rollback.");
      }

      const restoreShiftIfPresent = async (
        snap: ReturnType<McpToolsService["captureShiftSnapshot"]>,
      ) => {
        const cur = await tx.staffShift.findFirst({
          where: { id: snap.id, organizationId: params.organizationId },
          include: { attendanceLogs: true },
        });
        if (!cur) return;
        if (
          !params.force &&
          (cur.status === StaffShiftStatus.COMPLETED ||
            (cur.attendanceLogs ?? []).some(
              (l) =>
                l.status === AttendanceLogStatus.CLOCKED_IN ||
                l.status === AttendanceLogStatus.ON_BREAK,
            ))
        ) {
          throw new ConflictException(
            `Cannot undo shift swap on ${cur.shiftNumber}: attendance or completion already recorded.`,
          );
        }
        await tx.staffShift.update({
          where: { id: snap.id },
          data: {
            staffId: snap.staffId,
            status: snap.status,
            updatedByUserId: tenant.userId,
          },
        });
      };

      if (shiftSnap) await restoreShiftIfPresent(shiftSnap);
      if (targetShiftSnap) await restoreShiftIfPresent(targetShiftSnap);

      const restoredSwap = await tx.shiftSwapRequest.update({
        where: { id: swapSnap.id },
        data: {
          status: swapSnap.status,
          reviewedByUserId: swapSnap.reviewedByUserId,
          reviewedAt: swapSnap.reviewedAt ? new Date(swapSnap.reviewedAt) : null,
          reviewNote: swapSnap.reviewNote,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredSwapId: restoredSwap.id,
        restoredSwapStatus: restoredSwap.status,
      };
    }

    if (strategy === "RESTORE_WORKLOAD_ASSIGNMENTS") {
      const snap = params.beforeSnapshot as {
        operations?: Array<{ id: string; assignedStaffId: string | null }>;
        opWorkItems?: Array<{
          id: string;
          assignedStaffId: string | null;
          assignedByUserId: string | null;
        }>;
        staffJobs?: Array<{ id: string; assignedStaffId: string | null }>;
        workItems?: Array<{
          id: string;
          assignedStaffId: string | null;
          assignedByUserId: string | null;
        }>;
      } | null;

      let restoredCount = 0;
      for (const op of snap?.operations ?? []) {
        await tx.productionOperation.update({
          where: { id: op.id },
          data: { assignedStaffId: op.assignedStaffId },
        });
        restoredCount++;
      }
      for (const wi of snap?.opWorkItems ?? []) {
        await tx.workItem.update({
          where: { id: wi.id },
          data: {
            assignedStaffId: wi.assignedStaffId,
            assignedByUserId: wi.assignedByUserId,
          },
        });
        restoredCount++;
      }
      for (const job of snap?.staffJobs ?? []) {
        await tx.staffJob.update({
          where: { id: job.id },
          data: {
            assignedStaffId: job.assignedStaffId,
            updatedByUserId: tenant.userId,
          },
        });
        restoredCount++;
      }
      for (const wi of snap?.workItems ?? []) {
        await tx.workItem.update({
          where: { id: wi.id },
          data: {
            assignedStaffId: wi.assignedStaffId,
            assignedByUserId: wi.assignedByUserId,
          },
        });
        restoredCount++;
      }

      return {
        rollbackStrategy: strategy,
        restoredCount,
      };
    }

    throw new BadRequestException(
      `Unsupported MCP rollback strategy "${strategy}".`,
    );
  }
}
