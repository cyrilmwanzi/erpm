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
  ItemStatus,
  ItemType,
  LocationStatus,
  LocationType,
  OrganizationContext,
  Prisma,
  PurchaseOrderStatus,
  ShiftHandoverStatus,
  ShiftSwapRequestStatus,
  StaffShiftStatus,
  StaffStatus,
  StockMovementType,
  StockTransferRequestStatus,
  StockTransferStatus,
  SupplierStatus,
  TimesheetPeriodStatus,
  TransferPriority,
  TransferVarianceReason,
  WorkItemOutcome,
  WorkItemPriority,
  WorkItemReviewDecision,
  WorkItemSourceType,
  WorkItemStatus,
} from "@scace/db";
import { z } from "zod";
import { PrismaService } from "../database/prisma.service.js";
import { ItemsService } from "../items/items.service.js";
import { InventoryService } from "../locations/inventory.service.js";
import { LocationsService } from "../locations/locations.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { OrganizationsService } from "../organizations/organizations.service.js";
import { OrderPlanningService } from "../order-planning/order-planning.service.js";
import { PurchaseOrdersService } from "../procurement/purchase-orders.service.js";
import { SuppliersService } from "../procurement/suppliers.service.js";
import { AvailabilityService } from "../staff/availability.service.js";
import { ManagerApprovalsService } from "../staff/manager-approvals.service.js";
import { ShiftSchedulingService } from "../staff/shift-scheduling.service.js";
import { StaffService } from "../staff/staff.service.js";
import { WorkItemsService } from "../work-items/work-items.service.js";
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
    @Optional()
    @Inject(WorkItemsService)
    private readonly workItemsService?: WorkItemsService,
    @Optional()
    @Inject(ManagerApprovalsService)
    private readonly managerApprovalsService?: ManagerApprovalsService,
    @Optional()
    @Inject(InventoryService)
    private readonly inventoryService?: InventoryService,
    @Optional()
    @Inject(LocationsService)
    private readonly locationsService?: LocationsService,
    @Optional()
    @Inject(ItemsService)
    private readonly itemsService?: ItemsService,
    @Optional()
    @Inject(SuppliersService)
    private readonly suppliersService?: SuppliersService,
    @Optional()
    @Inject(PurchaseOrdersService)
    private readonly purchaseOrdersService?: PurchaseOrdersService,
    @Optional()
    @Inject(StaffService)
    private readonly staffService?: StaffService,
    @Optional()
    @Inject(OrganizationsService)
    private readonly organizationsService?: OrganizationsService,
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

    // 2b. Governance: mcp_get_policy
    const getPolicySchema = z.object({});
    this.register({
      name: "mcp_get_policy",
      category: "MCP_GOVERNANCE",
      title: "Inspect Effective MCP Security Policy",
      description:
        "Inspect the organization MCP security policy and effective caller execution rules (draft mode, batch limits, allowlists/denylists).",
      isMutation: false,
      reversible: false,
      requiredPermissions: { mcp: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getPolicySchema),
      parseArgs: (raw) =>
        parseWithSchema(getPolicySchema, raw, "mcp_get_policy") as Record<
          string,
          unknown
        >,
      preview: async () => ({ readOnly: true }),
      execute: async () => {
        throw new BadRequestException(
          "mcp_get_policy must be dispatched through McpService.",
        );
      },
    });

    // 2c. Governance: mcp_get_action
    const getActionSchema = z.object({
      actionId: z.string().trim().min(1),
    });
    this.register({
      name: "mcp_get_action",
      category: "MCP_GOVERNANCE",
      title: "Get MCP Action Record",
      description:
        "Fetch full details, snapshots, and review/publish/undo status for a specific MCP action record.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { mcp: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getActionSchema),
      parseArgs: (raw) =>
        parseWithSchema(getActionSchema, raw, "mcp_get_action") as Record<
          string,
          unknown
        >,
      preview: async () => ({ readOnly: true }),
      execute: async () => {
        throw new BadRequestException(
          "mcp_get_action must be dispatched through McpService.",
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

    // =====================================================
    // Enterprise Shift Workspace, Work Item Review & Manager Approvals
    // =====================================================

    // shift_get_policy
    const shiftGetPolicySchema = z.object({});
    this.register({
      name: "shift_get_policy",
      category: "ATTENDANCE_SWAPS",
      title: "Get Shift & Attendance Compliance Policy",
      description:
        "Retrieve organization shift check-in windows, geofence mode, device verification, timer guard, and approval thresholds.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(shiftGetPolicySchema),
      parseArgs: (raw) =>
        parseWithSchema(shiftGetPolicySchema, raw, "shift_get_policy"),
      preview: async (tenant) =>
        this.shiftSchedulingService.getShiftAttendancePolicy(tenant),
      execute: async (tenant): Promise<McpToolExecutionResult> => ({
        resultSummary: (await this.shiftSchedulingService.getShiftAttendancePolicy(
          tenant,
        )) as unknown as Record<string, unknown>,
      }),
    });

    // shift_get_workspace
    const shiftGetWorkspaceSchema = z.object({
      staffId: z.string().trim().min(1).optional(),
      shiftId: z.string().trim().min(1).optional(),
      at: z.string().datetime().optional(),
    });
    this.register({
      name: "shift_get_workspace",
      category: "ATTENDANCE_SWAPS",
      title: "Get Active Shift Workspace & Work Item Queue",
      description:
        "Get a staff member's active attendance, check-in readiness, running timer, prioritized shift work items, and incoming handovers.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(shiftGetWorkspaceSchema),
      parseArgs: (raw) =>
        parseWithSchema(shiftGetWorkspaceSchema, raw, "shift_get_workspace"),
      preview: async (tenant, args) =>
        this.shiftSchedulingService.getMyShiftWorkspace(
          tenant,
          args as z.infer<typeof shiftGetWorkspaceSchema>,
        ),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => ({
        resultSummary: (await this.shiftSchedulingService.getMyShiftWorkspace(
          tenant,
          args as z.infer<typeof shiftGetWorkspaceSchema>,
        )) as unknown as Record<string, unknown>,
      }),
    });

    // manager_list_approvals
    const listApprovalsSchema = z.object({
      entityType: z
        .enum([
          "ATTENDANCE_APPROVAL",
          "WORK_ITEM_REVIEW",
          "SHIFT_SWAP",
          "SHIFT_HANDOVER",
          "TRANSFER_REQUEST",
        ])
        .optional(),
      locationId: z.string().trim().min(1).optional(),
      departmentId: z.string().trim().min(1).optional(),
      overdueOnly: z.boolean().optional(),
      limit: z.number().int().min(1).max(200).optional(),
    });
    this.register({
      name: "manager_list_approvals",
      category: "MANAGER_APPROVALS",
      title: "List Unified Manager Approval Inbox",
      description:
        "List pending attendance exceptions, IN_REVIEW work items, shift swaps, shift handovers, and submitted inter-location transfer requests.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listApprovalsSchema),
      parseArgs: (raw) =>
        parseWithSchema(listApprovalsSchema, raw, "manager_list_approvals"),
      preview: async (tenant, args) => {
        if (!this.managerApprovalsService) {
          throw new BadRequestException("ManagerApprovalsService is unavailable.");
        }
        return this.managerApprovalsService.getApprovalsInbox(
          tenant,
          args as z.infer<typeof listApprovalsSchema>,
        );
      },
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.managerApprovalsService) {
          throw new BadRequestException("ManagerApprovalsService is unavailable.");
        }
        return {
          resultSummary: (await this.managerApprovalsService.getApprovalsInbox(
            tenant,
            args as z.infer<typeof listApprovalsSchema>,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // work_item_submit_review
    const submitWorkItemReviewSchema = z.object({
      workItemId: z.string().trim().min(1),
      staffId: z.string().trim().min(1).optional(),
      completionNotes: z.string().trim().max(2000).nullable().optional(),
      waiveChecklist: z.boolean().optional(),
    });
    this.register({
      name: "work_item_submit_review",
      category: "MANAGER_APPROVALS",
      title: "Submit Work Item For Manager Review",
      description:
        "Transition a work item to IN_REVIEW after validating prerequisites and checklist completion.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workItem: ["submitReview"] },
      inputJsonSchema: zodToMcpJsonSchema(submitWorkItemReviewSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          submitWorkItemReviewSchema,
          raw,
          "work_item_submit_review",
        ),
      preview: async (tenant, args) => {
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof submitWorkItemReviewSchema>;
        const item = await this.prismaService.raw.workItem.findFirst({
          where: { id: data.workItemId, organizationId },
          select: { id: true, itemNumber: true, title: true, status: true },
        });
        if (!item) throw new NotFoundException("Work item was not found.");
        return {
          action: "work_item_submit_review",
          workItemId: item.id,
          itemNumber: item.itemNumber,
          currentStatus: item.status,
          targetStatus: WorkItemStatus.IN_REVIEW,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.workItemsService) {
          throw new BadRequestException("WorkItemsService is unavailable.");
        }
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof submitWorkItemReviewSchema>;
        const before = await this.prismaService.raw.workItem.findFirst({
          where: { id: data.workItemId, organizationId },
        });
        if (!before) throw new NotFoundException("Work item was not found.");

        const submitted = await this.workItemsService.submitForReview(
          tenant,
          data.workItemId,
          {
            staffId: data.staffId,
            completionNotes: data.completionNotes,
            waiveChecklist: data.waiveChecklist,
          },
          ipAddress,
        );
        return {
          targetEntityType: "WorkItem",
          targetEntityId: submitted.id,
          targetEntityIds: [submitted.id],
          rollbackStrategy: "RESTORE_WORK_ITEM_STATUS",
          beforeSnapshot: {
            workItem: this.captureWorkItemReviewSnapshot(before),
          },
          afterSnapshot: {
            workItem: this.captureWorkItemReviewSnapshot(submitted),
          },
          resultSummary: submitted as unknown as Record<string, unknown>,
        };
      },
    });

    // work_item_review
    const reviewWorkItemSchema = z.object({
      workItemId: z.string().trim().min(1),
      decision: z.enum(["APPROVE", "REJECT"]),
      note: z.string().trim().max(2000).nullable().optional(),
      targetStatus: z.enum(["IN_PROGRESS", "TODO"]).optional(),
      completionOutcome: z
        .enum([
          WorkItemOutcome.ON_TIME,
          WorkItemOutcome.LATE,
          WorkItemOutcome.REWORK,
          WorkItemOutcome.CANCELLED,
        ])
        .nullable()
        .optional(),
      syncLinkedEntity: z.boolean().optional(),
    });
    this.register({
      name: "work_item_review",
      category: "MANAGER_APPROVALS",
      title: "Approve Or Reject IN_REVIEW Work Item",
      description:
        "Approve an IN_REVIEW work item to DONE or reject it back to IN_PROGRESS/TODO with rework tracking.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workItem: ["approve"] },
      inputJsonSchema: zodToMcpJsonSchema(reviewWorkItemSchema),
      parseArgs: (raw) =>
        parseWithSchema(reviewWorkItemSchema, raw, "work_item_review"),
      preview: async (tenant, args) => {
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof reviewWorkItemSchema>;
        const item = await this.prismaService.raw.workItem.findFirst({
          where: { id: data.workItemId, organizationId },
          select: {
            id: true,
            itemNumber: true,
            title: true,
            status: true,
            reworkCount: true,
          },
        });
        if (!item) throw new NotFoundException("Work item was not found.");
        return {
          action: "work_item_review",
          workItem: item,
          decision: data.decision,
          resultingStatus:
            data.decision === "APPROVE"
              ? WorkItemStatus.DONE
              : (data.targetStatus ?? WorkItemStatus.IN_PROGRESS),
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.workItemsService) {
          throw new BadRequestException("WorkItemsService is unavailable.");
        }
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof reviewWorkItemSchema>;
        const before = await this.prismaService.raw.workItem.findFirst({
          where: { id: data.workItemId, organizationId },
        });
        if (!before) throw new NotFoundException("Work item was not found.");

        const reviewed = await this.workItemsService.reviewWorkItem(
          tenant,
          data.workItemId,
          data,
          ipAddress,
        );
        return {
          targetEntityType: "WorkItem",
          targetEntityId: reviewed.id,
          targetEntityIds: [reviewed.id],
          rollbackStrategy: "RESTORE_WORK_ITEM_STATUS",
          beforeSnapshot: {
            workItem: this.captureWorkItemReviewSnapshot(before),
          },
          afterSnapshot: {
            workItem: this.captureWorkItemReviewSnapshot(reviewed),
          },
          resultSummary: reviewed as unknown as Record<string, unknown>,
        };
      },
    });

    // shift_review_attendance
    const reviewAttendanceSchema = z.object({
      attendanceId: z.string().trim().min(1),
      approve: z.boolean(),
      approvedOvertimeMinutes: z.number().int().min(0).max(1440).nullable().optional(),
      note: z.string().trim().max(500).nullable().optional(),
    });
    this.register({
      name: "shift_review_attendance",
      category: "ATTENDANCE_SWAPS",
      title: "Approve Or Reject Attendance Exception / Overtime",
      description:
        "Approve or reject a pending attendance exception or overtime record.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["approveAttendance"] },
      inputJsonSchema: zodToMcpJsonSchema(reviewAttendanceSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          reviewAttendanceSchema,
          raw,
          "shift_review_attendance",
        ),
      preview: async (tenant, args) => {
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof reviewAttendanceSchema>;
        const log = await this.prismaService.raw.staffAttendanceLog.findFirst({
          where: { id: data.attendanceId, organizationId },
          include: {
            staff: { select: { id: true, displayName: true } },
          },
        });
        if (!log) throw new NotFoundException("Attendance log was not found.");
        return {
          action: "shift_review_attendance",
          attendanceId: log.id,
          staff: log.staff,
          currentApprovalStatus: log.approvalStatus,
          overtimeMinutes: log.overtimeMinutes,
          decision: data.approve ? "APPROVED" : "REJECTED",
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof reviewAttendanceSchema>;
        const before = await this.prismaService.raw.staffAttendanceLog.findFirst({
          where: { id: data.attendanceId, organizationId },
        });
        if (!before) throw new NotFoundException("Attendance log was not found.");

        const updated = await this.shiftSchedulingService.reviewAttendanceLog(
          tenant,
          data.attendanceId,
          {
            approve: data.approve,
            approvedOvertimeMinutes: data.approvedOvertimeMinutes,
            note: data.note,
          },
          ipAddress,
        );
        return {
          targetEntityType: "StaffAttendanceLog",
          targetEntityId: updated.id,
          targetEntityIds: [updated.id],
          rollbackStrategy: "RESTORE_ATTENDANCE_APPROVAL",
          beforeSnapshot: {
            attendance: {
              id: before.id,
              approvalStatus: before.approvalStatus,
              approvedOvertimeMinutes: before.approvedOvertimeMinutes,
              reviewedByUserId: before.reviewedByUserId,
              reviewedAt: before.reviewedAt?.toISOString() ?? null,
              reviewNote: before.reviewNote,
            },
          },
          afterSnapshot: {
            attendance: {
              id: updated.id,
              approvalStatus: updated.approvalStatus,
              approvedOvertimeMinutes: updated.approvedOvertimeMinutes,
            },
          },
          resultSummary: updated as unknown as Record<string, unknown>,
        };
      },
    });

    // shift_acknowledge_handover
    const acknowledgeHandoverSchema = z.object({
      handoverId: z.string().trim().min(1),
      status: z.enum(["ACKNOWLEDGED", "FLAGGED"]).optional(),
      note: z.string().trim().max(1000).nullable().optional(),
    });
    this.register({
      name: "shift_acknowledge_handover",
      category: "ATTENDANCE_SWAPS",
      title: "Acknowledge Or Flag Shift Handover",
      description:
        "Acknowledge receipt of an outgoing shift handover or flag issues for follow-up.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["acknowledgeHandover"] },
      inputJsonSchema: zodToMcpJsonSchema(acknowledgeHandoverSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          acknowledgeHandoverSchema,
          raw,
          "shift_acknowledge_handover",
        ),
      preview: async (tenant, args) => {
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof acknowledgeHandoverSchema>;
        const handover = await this.prismaService.raw.shiftHandover.findFirst({
          where: { id: data.handoverId, organizationId },
        });
        if (!handover) throw new NotFoundException("Shift handover was not found.");
        return {
          action: "shift_acknowledge_handover",
          handoverId: handover.id,
          currentStatus: handover.status,
          nextStatus: data.status ?? ShiftHandoverStatus.ACKNOWLEDGED,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof acknowledgeHandoverSchema>;
        const before = await this.prismaService.raw.shiftHandover.findFirst({
          where: { id: data.handoverId, organizationId },
        });
        if (!before) throw new NotFoundException("Shift handover was not found.");

        const updated =
          await this.shiftSchedulingService.acknowledgeShiftHandover(
            tenant,
            data.handoverId,
            { status: data.status, note: data.note },
            ipAddress,
          );
        return {
          targetEntityType: "ShiftHandover",
          targetEntityId: updated.id,
          targetEntityIds: [updated.id],
          rollbackStrategy: "RESTORE_SHIFT_HANDOVER_STATUS",
          beforeSnapshot: {
            handover: {
              id: before.id,
              status: before.status,
              acknowledgedByUserId: before.acknowledgedByUserId,
              acknowledgedByStaffId: before.acknowledgedByStaffId,
              acknowledgedAt: before.acknowledgedAt?.toISOString() ?? null,
              acknowledgmentNote: before.acknowledgmentNote,
            },
          },
          afterSnapshot: {
            handover: {
              id: updated.id,
              status: updated.status,
            },
          },
          resultSummary: updated as unknown as Record<string, unknown>,
        };
      },
    });

    // manager_batch_decide_approvals
    const batchDecideApprovalsSchema = z.object({
      decisions: z
        .array(
          z.object({
            entityType: z.enum([
              "ATTENDANCE_APPROVAL",
              "WORK_ITEM_REVIEW",
              "SHIFT_SWAP",
              "SHIFT_HANDOVER",
              "TRANSFER_REQUEST",
            ]),
            entityId: z.string().trim().min(1),
            decision: z.enum(["APPROVE", "REJECT"]),
            note: z.string().trim().max(2000).nullable().optional(),
            approvedOvertimeMinutes: z
              .number()
              .int()
              .min(0)
              .max(1440)
              .nullable()
              .optional(),
            targetStatus: z.enum(["IN_PROGRESS", "TODO"]).optional(),
            transferNotes: z.string().trim().max(1000).nullable().optional(),
            lineApprovals: z
              .array(
                z.object({
                  itemId: z.string().trim().min(1),
                  approvedQty: z.number().int().min(0).max(1_000_000),
                  notes: z.string().trim().max(500).nullable().optional(),
                }),
              )
              .max(100)
              .optional(),
          }),
        )
        .min(1)
        .max(100),
      continueOnError: z.boolean().optional(),
    });
    this.register({
      name: "manager_batch_decide_approvals",
      category: "MANAGER_APPROVALS",
      title: "Batch Approve Or Reject Pending Manager Approvals",
      description:
        "Execute multiple approve/reject decisions across attendance exceptions, IN_REVIEW work items, shift swaps, handovers, and transfer requests.",
      isMutation: true,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(batchDecideApprovalsSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          batchDecideApprovalsSchema,
          raw,
          "manager_batch_decide_approvals",
        ),
      checkBatchSize: (args) =>
        (args as z.infer<typeof batchDecideApprovalsSchema>).decisions.length,
      preview: async (_tenant, args) => {
        const data = args as z.infer<typeof batchDecideApprovalsSchema>;
        return {
          action: "manager_batch_decide_approvals",
          decisionCount: data.decisions.length,
          decisions: data.decisions.map((d) => ({
            entityType: d.entityType,
            entityId: d.entityId,
            decision: d.decision,
          })),
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.managerApprovalsService) {
          throw new BadRequestException("ManagerApprovalsService is unavailable.");
        }
        const data = args as z.infer<typeof batchDecideApprovalsSchema>;
        const result = await this.managerApprovalsService.batchDecide(
          tenant,
          data,
          ipAddress,
        );
        return {
          targetEntityType: "ManagerApprovalInbox",
          targetEntityIds: data.decisions.map((d) => d.entityId),
          resultSummary: result as unknown as Record<string, unknown>,
        };
      },
    });

    // timesheet_lock_period
    const lockTimesheetSchema = z.object({
      periodId: z.string().trim().min(1),
    });
    this.register({
      name: "timesheet_lock_period",
      category: "MANAGER_APPROVALS",
      title: "Lock Timesheet Period For Payroll",
      description:
        "Lock an approved timesheet period to freeze attendance modifications.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["lockTimesheet"] },
      inputJsonSchema: zodToMcpJsonSchema(lockTimesheetSchema),
      parseArgs: (raw) =>
        parseWithSchema(lockTimesheetSchema, raw, "timesheet_lock_period"),
      preview: async (tenant, args) => {
        const period = await this.shiftSchedulingService.getTimesheetPeriod(
          tenant,
          (args as z.infer<typeof lockTimesheetSchema>).periodId,
        );
        return {
          action: "timesheet_lock_period",
          periodId: period.id,
          code: period.code,
          currentStatus: period.status,
          totalLogsCount: period.totalLogsCount,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof lockTimesheetSchema>;
        const before = await this.prismaService.raw.timesheetPeriod.findFirst({
          where: { id: data.periodId, organizationId },
        });
        if (!before) throw new NotFoundException("Timesheet period was not found.");

        const locked = await this.shiftSchedulingService.lockTimesheetPeriod(
          tenant,
          data.periodId,
          ipAddress,
        );
        return {
          targetEntityType: "TimesheetPeriod",
          targetEntityId: locked.id,
          targetEntityIds: [locked.id],
          rollbackStrategy: "RESTORE_TIMESHEET_PERIOD_STATUS",
          beforeSnapshot: {
            period: {
              id: before.id,
              status: before.status,
              approvedByUserId: before.approvedByUserId,
              approvedAt: before.approvedAt?.toISOString() ?? null,
              lockedByUserId: before.lockedByUserId,
              lockedAt: before.lockedAt?.toISOString() ?? null,
            },
          },
          afterSnapshot: {
            period: {
              id: locked.id,
              status: locked.status,
            },
          },
          resultSummary: locked as unknown as Record<string, unknown>,
        };
      },
    });

    // =====================================================
    // Inter-Location Inventory Transfers, Requests & Packing Lists
    // =====================================================

    // inventory_list_transfer_requests
    const listTransferRequestsMcpSchema = z.object({
      status: z
        .enum([
          StockTransferRequestStatus.DRAFT,
          StockTransferRequestStatus.SUBMITTED,
          StockTransferRequestStatus.APPROVED,
          StockTransferRequestStatus.CONVERTED,
          StockTransferRequestStatus.REJECTED,
          StockTransferRequestStatus.CANCELLED,
        ])
        .optional(),
      priority: z
        .enum([
          TransferPriority.LOW,
          TransferPriority.NORMAL,
          TransferPriority.HIGH,
          TransferPriority.URGENT,
        ])
        .optional(),
      fromLocationId: z.string().trim().min(1).optional(),
      toLocationId: z.string().trim().min(1).optional(),
      departmentId: z.string().trim().min(1).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "inventory_list_transfer_requests",
      category: "INVENTORY_TRANSFERS",
      title: "List Inter-Location Transfer Requests",
      description:
        "List inter-location stock transfer requests filtered by status, priority, source/destination locations, or department.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { inventory: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listTransferRequestsMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          listTransferRequestsMcpSchema,
          raw,
          "inventory_list_transfer_requests",
        ),
      preview: async (tenant, args) => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        return (await this.inventoryService.listTransferRequests(
          tenant,
          args as z.infer<typeof listTransferRequestsMcpSchema>,
        )) as unknown as Record<string, unknown>;
      },
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        return {
          resultSummary: (await this.inventoryService.listTransferRequests(
            tenant,
            args as z.infer<typeof listTransferRequestsMcpSchema>,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_create_transfer_request
    const createTransferRequestMcpSchema = z.object({
      requestNumber: z
        .string()
        .trim()
        .min(1)
        .max(64)
        .regex(/^[A-Za-z0-9._-]+$/)
        .optional(),
      fromLocationId: z.string().trim().min(1),
      toLocationId: z.string().trim().min(1),
      departmentId: z.string().trim().min(1).nullable().optional(),
      priority: z
        .enum([
          TransferPriority.LOW,
          TransferPriority.NORMAL,
          TransferPriority.HIGH,
          TransferPriority.URGENT,
        ])
        .optional(),
      neededByAt: isoDateOrDatetime.nullable().optional(),
      reason: z.string().trim().max(1000).nullable().optional(),
      notes: z.string().trim().max(1000).nullable().optional(),
      submitImmediately: z.boolean().optional(),
      lines: z
        .array(
          z.object({
            itemId: z.string().trim().min(1),
            requestedQty: z.number().int().min(1).max(1_000_000),
            notes: z.string().trim().max(500).nullable().optional(),
          }),
        )
        .min(1)
        .max(100),
    });
    this.register({
      name: "inventory_create_transfer_request",
      category: "INVENTORY_TRANSFERS",
      title: "Create Inter-Location Transfer Request",
      description:
        "Create a new inter-location stock transfer request in DRAFT or SUBMITTED state.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { inventory: ["transfer"] },
      inputJsonSchema: zodToMcpJsonSchema(createTransferRequestMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          createTransferRequestMcpSchema,
          raw,
          "inventory_create_transfer_request",
        ),
      checkBatchSize: (args) =>
        (args as z.infer<typeof createTransferRequestMcpSchema>).lines.length,
      preview: async (_tenant, args) => {
        const data = args as z.infer<typeof createTransferRequestMcpSchema>;
        return {
          action: "inventory_create_transfer_request",
          fromLocationId: data.fromLocationId,
          toLocationId: data.toLocationId,
          priority: data.priority ?? TransferPriority.NORMAL,
          submitImmediately: Boolean(data.submitImmediately),
          lineCount: data.lines.length,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const data = args as z.infer<typeof createTransferRequestMcpSchema>;
        const created = await this.inventoryService.createTransferRequest(
          tenant,
          data,
          ipAddress,
        );
        return {
          targetEntityType: "StockTransferRequest",
          targetEntityId: created.id,
          targetEntityIds: [created.id],
          rollbackStrategy: "CANCEL_CREATED_TRANSFER_REQUEST",
          beforeSnapshot: { request: null },
          afterSnapshot: {
            request: {
              id: created.id,
              requestNumber: created.requestNumber,
              status: created.status,
            },
          },
          resultSummary: created as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_submit_transfer_request
    const submitTransferRequestMcpSchema = z.object({
      requestId: z.string().trim().min(1),
    });
    this.register({
      name: "inventory_submit_transfer_request",
      category: "INVENTORY_TRANSFERS",
      title: "Submit Draft Transfer Request For Manager Approval",
      description:
        "Submit a DRAFT inter-location transfer request to the manager approval inbox.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { inventory: ["transfer"] },
      inputJsonSchema: zodToMcpJsonSchema(submitTransferRequestMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          submitTransferRequestMcpSchema,
          raw,
          "inventory_submit_transfer_request",
        ),
      preview: async (tenant, args) => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const data = args as z.infer<typeof submitTransferRequestMcpSchema>;
        const reqRecord = await this.inventoryService.getTransferRequest(
          tenant,
          data.requestId,
        );
        return {
          action: "inventory_submit_transfer_request",
          requestId: reqRecord.id,
          requestNumber: reqRecord.requestNumber,
          currentStatus: reqRecord.status,
          targetStatus: StockTransferRequestStatus.SUBMITTED,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof submitTransferRequestMcpSchema>;
        const before = await this.prismaService.raw.stockTransferRequest.findFirst({
          where: { id: data.requestId, organizationId },
        });
        if (!before) {
          throw new NotFoundException("Stock transfer request was not found.");
        }

        const submitted = await this.inventoryService.submitTransferRequest(
          tenant,
          data.requestId,
          ipAddress,
        );
        return {
          targetEntityType: "StockTransferRequest",
          targetEntityId: submitted.id,
          targetEntityIds: [submitted.id],
          rollbackStrategy: "REVERT_SUBMITTED_TRANSFER_REQUEST",
          beforeSnapshot: {
            request: {
              id: before.id,
              status: before.status,
              submittedAt: before.submittedAt?.toISOString() ?? null,
              submittedByUserId: before.submittedByUserId,
            },
          },
          afterSnapshot: {
            request: {
              id: submitted.id,
              status: submitted.status,
            },
          },
          resultSummary: submitted as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_review_transfer_request
    const reviewTransferRequestMcpSchema = z.object({
      requestId: z.string().trim().min(1),
      decision: z.enum(["APPROVE", "REJECT"]),
      decisionNote: z.string().trim().max(1000).nullable().optional(),
      transferNumber: z
        .string()
        .trim()
        .min(1)
        .max(64)
        .regex(/^[A-Za-z0-9._-]+$/)
        .optional(),
      transferNotes: z.string().trim().max(1000).nullable().optional(),
      lineApprovals: z
        .array(
          z.object({
            itemId: z.string().trim().min(1),
            approvedQty: z.number().int().min(0).max(1_000_000),
            notes: z.string().trim().max(500).nullable().optional(),
          }),
        )
        .max(100)
        .optional(),
    });
    this.register({
      name: "inventory_review_transfer_request",
      category: "INVENTORY_TRANSFERS",
      title: "Approve Or Reject Transfer Request",
      description:
        "Approve a SUBMITTED transfer request (atomically reserving source stock and creating a linked StockTransfer) or reject it.",
      isMutation: true,
      reversible: false,
      requiredPermissions: { inventory: ["approveTransfer"] },
      inputJsonSchema: zodToMcpJsonSchema(reviewTransferRequestMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          reviewTransferRequestMcpSchema,
          raw,
          "inventory_review_transfer_request",
        ),
      preview: async (tenant, args) => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const data = args as z.infer<typeof reviewTransferRequestMcpSchema>;
        const reqRecord = await this.inventoryService.getTransferRequest(
          tenant,
          data.requestId,
        );
        return {
          action: "inventory_review_transfer_request",
          requestId: reqRecord.id,
          requestNumber: reqRecord.requestNumber,
          currentStatus: reqRecord.status,
          decision: data.decision,
          lineCount: reqRecord.lines.length,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const data = args as z.infer<typeof reviewTransferRequestMcpSchema>;
        if (data.decision === "APPROVE") {
          const result = await this.inventoryService.approveTransferRequest(
            tenant,
            data.requestId,
            {
              decisionNote: data.decisionNote,
              transferNumber: data.transferNumber,
              transferNotes: data.transferNotes,
              lineApprovals: data.lineApprovals,
            },
            ipAddress,
          );
          return {
            targetEntityType: "StockTransferRequest",
            targetEntityId: result.request.id,
            targetEntityIds: [result.request.id, result.transfer.id],
            resultSummary: result as unknown as Record<string, unknown>,
          };
        }

        const rejected = await this.inventoryService.rejectTransferRequest(
          tenant,
          data.requestId,
          data.decisionNote,
          ipAddress,
        );
        return {
          targetEntityType: "StockTransferRequest",
          targetEntityId: rejected.id,
          targetEntityIds: [rejected.id],
          resultSummary: rejected as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_list_transfers
    const listTransfersMcpSchema = z.object({
      status: z
        .enum([
          StockTransferStatus.DRAFT,
          StockTransferStatus.PARTIALLY_DISPATCHED,
          StockTransferStatus.IN_TRANSIT,
          StockTransferStatus.PARTIALLY_RECEIVED,
          StockTransferStatus.RECEIVED,
          StockTransferStatus.RECEIVED_WITH_VARIANCE,
          StockTransferStatus.CANCELLED,
        ])
        .optional(),
      priority: z
        .enum([
          TransferPriority.LOW,
          TransferPriority.NORMAL,
          TransferPriority.HIGH,
          TransferPriority.URGENT,
        ])
        .optional(),
      fromLocationId: z.string().trim().min(1).optional(),
      toLocationId: z.string().trim().min(1).optional(),
      transferRequestId: z.string().trim().min(1).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "inventory_list_transfers",
      category: "INVENTORY_TRANSFERS",
      title: "List Inter-Location Stock Transfers",
      description:
        "List inter-location stock transfers filtered by status, priority, locations, or linked request.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { inventory: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listTransfersMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(listTransfersMcpSchema, raw, "inventory_list_transfers"),
      preview: async (tenant, args) => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        return (await this.inventoryService.listTransfers(
          tenant,
          args as z.infer<typeof listTransfersMcpSchema>,
        )) as unknown as Record<string, unknown>;
      },
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        return {
          resultSummary: (await this.inventoryService.listTransfers(
            tenant,
            args as z.infer<typeof listTransfersMcpSchema>,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_get_transfer
    const getTransferMcpSchema = z.object({
      transferId: z.string().trim().min(1),
    });
    this.register({
      name: "inventory_get_transfer",
      category: "INVENTORY_TRANSFERS",
      title: "Get Inter-Location Stock Transfer Details",
      description:
        "Fetch full details for a stock transfer including line progress, reservations, variance tracking, and linked request.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { inventory: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getTransferMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(getTransferMcpSchema, raw, "inventory_get_transfer"),
      preview: async (tenant, args) => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        return (await this.inventoryService.getTransfer(
          tenant,
          (args as z.infer<typeof getTransferMcpSchema>).transferId,
        )) as unknown as Record<string, unknown>;
      },
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        return {
          resultSummary: (await this.inventoryService.getTransfer(
            tenant,
            (args as z.infer<typeof getTransferMcpSchema>).transferId,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_get_packing_list
    const getPackingListMcpSchema = z.object({
      transferId: z.string().trim().min(1),
    });
    this.register({
      name: "inventory_get_packing_list",
      category: "INVENTORY_TRANSFERS",
      title: "Get Transfer Packing List Manifest & Download Links",
      description:
        "Return the structured packing list manifest (ship-from/to addresses, carrier/seal metadata, picked/suggested FEFO/FIFO lots) and PDF/CSV download endpoints.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { inventory: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getPackingListMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(getPackingListMcpSchema, raw, "inventory_get_packing_list"),
      preview: async (tenant, args) => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const id = (args as z.infer<typeof getPackingListMcpSchema>).transferId;
        const manifest = await this.inventoryService.getTransferPackingList(
          tenant,
          id,
        );
        return {
          ...manifest,
          downloadUrls: {
            pdf: `/api/v1/inventory/transfers/${id}/packing-list/download?format=pdf`,
            csv: `/api/v1/inventory/transfers/${id}/packing-list/download?format=csv`,
          },
        } as unknown as Record<string, unknown>;
      },
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const id = (args as z.infer<typeof getPackingListMcpSchema>).transferId;
        const manifest = await this.inventoryService.getTransferPackingList(
          tenant,
          id,
        );
        return {
          targetEntityType: "StockTransfer",
          targetEntityId: id,
          targetEntityIds: [id],
          resultSummary: {
            ...manifest,
            downloadUrls: {
              pdf: `/api/v1/inventory/transfers/${id}/packing-list/download?format=pdf`,
              csv: `/api/v1/inventory/transfers/${id}/packing-list/download?format=csv`,
            },
          } as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_dispatch_transfer
    const dispatchTransferMcpSchema = z.object({
      transferId: z.string().trim().min(1),
      lines: z
        .array(
          z.object({
            itemId: z.string().trim().min(1),
            dispatchQty: z.number().int().min(1).max(1_000_000),
            lotAllocations: z
              .array(
                z.object({
                  stockLotId: z.string().trim().min(1),
                  quantity: z.number().int().min(1).max(1_000_000),
                }),
              )
              .max(50)
              .optional(),
          }),
        )
        .min(1)
        .max(100)
        .optional(),
      closeRemainingReservation: z.boolean().optional(),
      carrierName: z.string().trim().max(120).nullable().optional(),
      vehicleNumber: z.string().trim().max(64).nullable().optional(),
      trackingNumber: z.string().trim().max(120).nullable().optional(),
      sealNumber: z.string().trim().max(64).nullable().optional(),
      packageCount: z.number().int().min(1).max(100_000).nullable().optional(),
      totalWeightKg: z.number().min(0).max(1_000_000).nullable().optional(),
      packingNotes: z.string().trim().max(1000).nullable().optional(),
      notes: z.string().trim().max(1000).nullable().optional(),
    });
    this.register({
      name: "inventory_dispatch_transfer",
      category: "INVENTORY_TRANSFERS",
      title: "Dispatch Inter-Location Stock Transfer",
      description:
        "Dispatch full or partial quantities of a stock transfer from source inventory, consume reservations, and record carrier/package metadata.",
      isMutation: true,
      reversible: false,
      requiredPermissions: { inventory: ["transfer"] },
      inputJsonSchema: zodToMcpJsonSchema(dispatchTransferMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          dispatchTransferMcpSchema,
          raw,
          "inventory_dispatch_transfer",
        ),
      checkBatchSize: (args) =>
        (args as z.infer<typeof dispatchTransferMcpSchema>).lines?.length ?? 1,
      preview: async (tenant, args) => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const data = args as z.infer<typeof dispatchTransferMcpSchema>;
        const tr = await this.inventoryService.getTransfer(tenant, data.transferId);
        return {
          action: "inventory_dispatch_transfer",
          transferId: tr.id,
          transferNumber: tr.transferNumber,
          currentStatus: tr.status,
          requestedLineDispatches: data.lines?.length ?? tr.lines.length,
          closeRemainingReservation: Boolean(data.closeRemainingReservation),
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const data = args as z.infer<typeof dispatchTransferMcpSchema>;
        const { transferId, ...payload } = data;
        const dispatched = await this.inventoryService.dispatchTransfer(
          tenant,
          transferId,
          payload,
          ipAddress,
        );
        return {
          targetEntityType: "StockTransfer",
          targetEntityId: dispatched.id,
          targetEntityIds: [dispatched.id],
          resultSummary: dispatched as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_receive_transfer
    const receiveTransferMcpSchema = z.object({
      transferId: z.string().trim().min(1),
      lines: z
        .array(
          z.object({
            itemId: z.string().trim().min(1),
            receivedGoodQty: z.number().int().min(0).max(1_000_000),
            damagedQty: z.number().int().min(0).max(1_000_000).optional(),
            varianceReason: z
              .enum([
                TransferVarianceReason.NONE,
                TransferVarianceReason.SHORT_SHIPPED,
                TransferVarianceReason.DAMAGED_IN_TRANSIT,
                TransferVarianceReason.EXPIRED_ON_ARRIVAL,
                TransferVarianceReason.MISPICKED,
                TransferVarianceReason.OTHER,
              ])
              .optional(),
            varianceNotes: z.string().trim().max(1000).nullable().optional(),
          }),
        )
        .min(1)
        .max(100)
        .optional(),
      closeWithVariance: z.boolean().optional(),
      notes: z.string().trim().max(1000).nullable().optional(),
    });
    this.register({
      name: "inventory_receive_transfer",
      category: "INVENTORY_TRANSFERS",
      title: "Receive Inter-Location Stock Transfer",
      description:
        "Receive full or partial good stock at the destination location with optional damaged/lost variance recording.",
      isMutation: true,
      reversible: false,
      requiredPermissions: { inventory: ["transfer"] },
      inputJsonSchema: zodToMcpJsonSchema(receiveTransferMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          receiveTransferMcpSchema,
          raw,
          "inventory_receive_transfer",
        ),
      checkBatchSize: (args) =>
        (args as z.infer<typeof receiveTransferMcpSchema>).lines?.length ?? 1,
      preview: async (tenant, args) => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const data = args as z.infer<typeof receiveTransferMcpSchema>;
        const tr = await this.inventoryService.getTransfer(tenant, data.transferId);
        return {
          action: "inventory_receive_transfer",
          transferId: tr.id,
          transferNumber: tr.transferNumber,
          currentStatus: tr.status,
          requestedLineReceipts: data.lines?.length ?? tr.lines.length,
          closeWithVariance: Boolean(data.closeWithVariance),
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const data = args as z.infer<typeof receiveTransferMcpSchema>;
        const { transferId, ...payload } = data;
        const received = await this.inventoryService.receiveTransfer(
          tenant,
          transferId,
          payload,
          ipAddress,
        );
        return {
          targetEntityType: "StockTransfer",
          targetEntityId: received.id,
          targetEntityIds: [received.id],
          resultSummary: received as unknown as Record<string, unknown>,
        };
      },
    });

    // =====================================================
    // Locations, Catalog Items & Stock Visibility / Adjustments
    // =====================================================

    // location_list_locations
    const listLocationsMcpSchema = z.object({
      type: z
        .enum([LocationType.WAREHOUSE, LocationType.RETAIL_STORE])
        .optional(),
      status: z
        .enum([
          LocationStatus.ACTIVE,
          LocationStatus.INACTIVE,
          LocationStatus.ARCHIVED,
        ])
        .optional(),
      search: z.string().trim().max(160).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "location_list_locations",
      category: "CATALOG_ITEMS",
      title: "List Organization Locations & Branches",
      description:
        "List warehouses and retail branches/locations in the active organization.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { location: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listLocationsMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(listLocationsMcpSchema, raw, "location_list_locations"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.locationsService) {
          throw new BadRequestException("LocationsService is unavailable.");
        }
        return {
          resultSummary: (await this.locationsService.listLocations(
            tenant,
            args as z.infer<typeof listLocationsMcpSchema>,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // item_list_items
    const listItemsMcpSchema = z.object({
      type: z
        .enum([
          ItemType.SELLABLE,
          ItemType.MERCH,
          ItemType.RAW_MATERIAL,
          ItemType.SERVICE,
          ItemType.CONSUMABLE,
        ])
        .optional(),
      status: z
        .enum([ItemStatus.DRAFT, ItemStatus.ACTIVE, ItemStatus.ARCHIVED])
        .optional(),
      trackInventory: z.boolean().optional(),
      includeTemplates: z.boolean().optional(),
      tag: z.string().trim().min(1).optional(),
      search: z.string().trim().max(160).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "item_list_items",
      category: "CATALOG_ITEMS",
      title: "List Catalog Items & SKUs",
      description:
        "Search and filter catalog items/SKUs by type, status, inventory tracking, tags, or SKU/name search.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { item: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listItemsMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(listItemsMcpSchema, raw, "item_list_items"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.itemsService) {
          throw new BadRequestException("ItemsService is unavailable.");
        }
        return {
          resultSummary: (await this.itemsService.listItems(
            tenant,
            args as z.infer<typeof listItemsMcpSchema>,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // item_get_item
    const getItemMcpSchema = z.object({
      itemId: z.string().trim().min(1),
    });
    this.register({
      name: "item_get_item",
      category: "CATALOG_ITEMS",
      title: "Get Catalog Item Details",
      description:
        "Fetch full catalog item metadata, pricing, variant attributes, add-ons, and engineering summary.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { item: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getItemMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(getItemMcpSchema, raw, "item_get_item"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.itemsService) {
          throw new BadRequestException("ItemsService is unavailable.");
        }
        return {
          resultSummary: (await this.itemsService.getItem(
            tenant,
            (args as z.infer<typeof getItemMcpSchema>).itemId,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // item_create_item
    const createItemMcpSchema = z.object({
      sku: z.string().trim().min(1).max(120),
      name: z.string().trim().min(1).max(200),
      description: z.string().trim().max(2000).nullable().optional(),
      type: z
        .enum([
          ItemType.SELLABLE,
          ItemType.MERCH,
          ItemType.RAW_MATERIAL,
          ItemType.SERVICE,
          ItemType.CONSUMABLE,
        ])
        .default(ItemType.SELLABLE),
      status: z.enum(["DRAFT", "ACTIVE"]).optional(),
      unitOfMeasure: z.string().trim().min(1).max(32).optional(),
      currency: z.string().trim().min(3).max(8).optional(),
      salePriceCents: z.number().int().min(0).max(1_000_000_000).optional(),
      costPriceCents: z.number().int().min(0).max(1_000_000_000).optional(),
      trackInventory: z.boolean().optional(),
      allowNegativeStock: z.boolean().optional(),
      reorderPoint: z.number().int().min(0).max(1_000_000).nullable().optional(),
      tags: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      reason: z.string().trim().max(500).optional(),
    });
    this.register({
      name: "item_create_item",
      category: "CATALOG_ITEMS",
      title: "Create Catalog Item",
      description:
        "Create a new catalog item/SKU with initial pricing and inventory tracking configuration. Supports undo via archival.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { item: ["create"] },
      inputJsonSchema: zodToMcpJsonSchema(createItemMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(createItemMcpSchema, raw, "item_create_item"),
      preview: async (_tenant, args) => {
        const data = args as z.infer<typeof createItemMcpSchema>;
        return {
          targetEntityType: "Item",
          sku: data.sku,
          name: data.name,
          type: data.type,
          status: data.status ?? "ACTIVE",
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.itemsService) {
          throw new BadRequestException("ItemsService is unavailable.");
        }
        const data = args as z.infer<typeof createItemMcpSchema>;
        const res = await this.itemsService.createItem(tenant, data, ipAddress);
        return {
          targetEntityType: "Item",
          targetEntityId: res.item.id,
          targetEntityIds: [res.item.id],
          rollbackStrategy: "ARCHIVE_CREATED_ITEM",
          beforeSnapshot: null,
          afterSnapshot: {
            item: {
              id: res.item.id,
              sku: res.item.sku,
              status: res.item.status,
            },
          },
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // item_update_item
    const updateItemMcpSchema = z.object({
      itemId: z.string().trim().min(1),
      sku: z.string().trim().min(1).max(120).optional(),
      name: z.string().trim().min(1).max(200).optional(),
      description: z.string().trim().max(2000).nullable().optional(),
      status: z.enum(["DRAFT", "ACTIVE"]).optional(),
      unitOfMeasure: z.string().trim().min(1).max(32).optional(),
      currency: z.string().trim().min(3).max(8).optional(),
      salePriceCents: z.number().int().min(0).max(1_000_000_000).optional(),
      costPriceCents: z.number().int().min(0).max(1_000_000_000).optional(),
      trackInventory: z.boolean().optional(),
      allowNegativeStock: z.boolean().optional(),
      reorderPoint: z.number().int().min(0).max(1_000_000).nullable().optional(),
      tags: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      expectedVersion: z.number().int().min(1).optional(),
      reason: z.string().trim().max(500).optional(),
    });
    this.register({
      name: "item_update_item",
      category: "CATALOG_ITEMS",
      title: "Update Catalog Item",
      description:
        "Update a catalog item's SKU, name, description, pricing, inventory flags, or tags. Supports optimistic locking and undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { item: ["update"] },
      inputJsonSchema: zodToMcpJsonSchema(updateItemMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(updateItemMcpSchema, raw, "item_update_item"),
      preview: async (tenant, args) => {
        if (!this.itemsService) {
          throw new BadRequestException("ItemsService is unavailable.");
        }
        const data = args as z.infer<typeof updateItemMcpSchema>;
        const existing = await this.itemsService.getItem(tenant, data.itemId);
        return {
          targetEntityType: "Item",
          targetEntityId: existing.id,
          sku: existing.sku,
          currentVersion: existing.version,
          proposedChanges: {
            name: data.name ?? existing.name,
            status: data.status ?? existing.status,
            salePriceCents: data.salePriceCents ?? existing.salePriceCents,
            costPriceCents: data.costPriceCents ?? existing.costPriceCents,
          },
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.itemsService) {
          throw new BadRequestException("ItemsService is unavailable.");
        }
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const { itemId, ...payload } = args as z.infer<typeof updateItemMcpSchema>;
        const before = await this.prismaService.raw.item.findFirst({
          where: { id: itemId, organizationId },
        });
        if (!before) {
          throw new NotFoundException("Catalog item was not found.");
        }
        const res = await this.itemsService.updateItem(
          tenant,
          itemId,
          payload,
          ipAddress,
        );
        return {
          targetEntityType: "Item",
          targetEntityId: res.item.id,
          targetEntityIds: [res.item.id],
          rollbackStrategy: "RESTORE_ITEM_FIELDS",
          beforeSnapshot: {
            item: {
              id: before.id,
              sku: before.sku,
              name: before.name,
              description: before.description,
              status: before.status,
              unitOfMeasure: before.unitOfMeasure,
              currency: before.currency,
              salePriceCents: before.salePriceCents,
              costPriceCents: before.costPriceCents,
              trackInventory: before.trackInventory,
              allowNegativeStock: before.allowNegativeStock,
              reorderPoint: before.reorderPoint,
              tags: before.tags,
              version: before.version,
            },
          },
          afterSnapshot: {
            item: {
              id: res.item.id,
              sku: res.item.sku,
              status: res.item.status,
              version: res.item.version,
            },
          },
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_list_balances
    const listBalancesMcpSchema = z.object({
      locationId: z.string().trim().min(1).optional(),
      itemId: z.string().trim().min(1).optional(),
      lowStockOnly: z.boolean().optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "inventory_list_balances",
      category: "INVENTORY_TRANSFERS",
      title: "List Stock Balances Across Branches",
      description:
        "Inspect on-hand, reserved, and available stock balances filtered by branch/location, item, or low-stock status.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { inventory: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listBalancesMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(listBalancesMcpSchema, raw, "inventory_list_balances"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        return {
          resultSummary: (await this.inventoryService.listBalances(
            tenant,
            args as z.infer<typeof listBalancesMcpSchema>,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_list_movements
    const listMovementsMcpSchema = z.object({
      locationId: z.string().trim().min(1).optional(),
      itemId: z.string().trim().min(1).optional(),
      type: z
        .enum([
          StockMovementType.RECEIPT,
          StockMovementType.ADJUSTMENT,
          StockMovementType.TRANSFER_OUT,
          StockMovementType.TRANSFER_IN,
          StockMovementType.SALE,
          StockMovementType.SALE_RETURN,
          StockMovementType.PRODUCTION_CONSUMPTION,
          StockMovementType.PRODUCTION_OUTPUT,
          StockMovementType.EXPIRY_WRITEOFF,
        ])
        .optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "inventory_list_movements",
      category: "INVENTORY_TRANSFERS",
      title: "List Stock Movements Ledger",
      description:
        "Inspect chronological stock ledger movements across receipts, adjustments, branch transfers, sales, and production.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { inventory: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listMovementsMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          listMovementsMcpSchema,
          raw,
          "inventory_list_movements",
        ),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        return {
          resultSummary: (await this.inventoryService.listMovements(
            tenant,
            args as z.infer<typeof listMovementsMcpSchema>,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // inventory_adjust_stock
    const adjustStockMcpSchema = z.object({
      itemId: z.string().trim().min(1),
      locationId: z.string().trim().min(1),
      quantityDelta: z
        .number()
        .int()
        .refine((v) => v !== 0, {
          message: "quantityDelta must be a non-zero integer.",
        }),
      reason: z.string().trim().min(1).max(500),
    });
    this.register({
      name: "inventory_adjust_stock",
      category: "INVENTORY_TRANSFERS",
      title: "Adjust Inventory Stock Balance",
      description:
        "Apply a positive or negative stock adjustment at a location with an immutable StockMovement record. Supports compensating undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { inventory: ["adjust"] },
      inputJsonSchema: zodToMcpJsonSchema(adjustStockMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(adjustStockMcpSchema, raw, "inventory_adjust_stock"),
      preview: async (tenant, args) => {
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof adjustStockMcpSchema>;
        const [item, location, balance] = await Promise.all([
          this.prismaService.raw.item.findFirst({
            where: { id: data.itemId, organizationId },
            select: { id: true, sku: true, name: true },
          }),
          this.prismaService.raw.location.findFirst({
            where: { id: data.locationId, organizationId },
            select: { id: true, code: true, name: true },
          }),
          this.prismaService.raw.stockBalance.findUnique({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: data.itemId,
                locationId: data.locationId,
              },
            },
            select: { onHandQty: true, reservedQty: true },
          }),
        ]);
        if (!item) throw new NotFoundException("Catalog item was not found.");
        if (!location) throw new NotFoundException("Location was not found.");
        const currentQty = balance?.onHandQty ?? 0;
        return {
          targetEntityType: "StockBalance",
          itemId: item.id,
          sku: item.sku,
          locationId: location.id,
          locationCode: location.code,
          currentOnHandQty: currentQty,
          quantityDelta: data.quantityDelta,
          projectedOnHandQty: currentQty + data.quantityDelta,
          reason: data.reason,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.inventoryService) {
          throw new BadRequestException("InventoryService is unavailable.");
        }
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof adjustStockMcpSchema>;
        const prevBalance = await this.prismaService.raw.stockBalance.findUnique({
          where: {
            organizationId_itemId_locationId: {
              organizationId,
              itemId: data.itemId,
              locationId: data.locationId,
            },
          },
          select: { id: true, onHandQty: true },
        });
        const res = await this.inventoryService.adjustStock(
          tenant,
          data,
          ipAddress,
        );
        return {
          targetEntityType: "StockBalance",
          targetEntityId: res.balance.id,
          targetEntityIds: [res.balance.id, res.movement.id],
          rollbackStrategy: "REVERT_STOCK_ADJUSTMENT",
          beforeSnapshot: {
            adjustment: {
              itemId: data.itemId,
              locationId: data.locationId,
              previousOnHandQty: prevBalance?.onHandQty ?? 0,
              appliedDelta: data.quantityDelta,
            },
          },
          afterSnapshot: {
            adjustment: {
              balanceId: res.balance.id,
              movementId: res.movement.id,
              onHandQtyAfter: res.balance.onHandQty,
            },
          },
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // =====================================================
    // Procurement, Suppliers, Purchase Orders & Goods Receipts
    // =====================================================

    // procurement_list_suppliers
    const listSuppliersMcpSchema = z.object({
      status: z
        .enum([
          SupplierStatus.ACTIVE,
          SupplierStatus.INACTIVE,
          SupplierStatus.ARCHIVED,
        ])
        .optional(),
      search: z.string().trim().max(160).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "procurement_list_suppliers",
      category: "PROCUREMENT",
      title: "List Suppliers & Vendors",
      description:
        "List procurement suppliers filtered by status or search query across code, name, or email.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { supplier: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listSuppliersMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          listSuppliersMcpSchema,
          raw,
          "procurement_list_suppliers",
        ),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.suppliersService) {
          throw new BadRequestException("SuppliersService is unavailable.");
        }
        return {
          resultSummary: (await this.suppliersService.listSuppliers(
            tenant,
            args as z.infer<typeof listSuppliersMcpSchema>,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // procurement_list_purchase_orders
    const listPurchaseOrdersMcpSchema = z.object({
      status: z
        .enum([
          PurchaseOrderStatus.DRAFT,
          PurchaseOrderStatus.SUBMITTED,
          PurchaseOrderStatus.PARTIALLY_RECEIVED,
          PurchaseOrderStatus.RECEIVED,
          PurchaseOrderStatus.CANCELLED,
        ])
        .optional(),
      supplierId: z.string().trim().min(1).optional(),
      locationId: z.string().trim().min(1).optional(),
      search: z.string().trim().max(120).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "procurement_list_purchase_orders",
      category: "PROCUREMENT",
      title: "List Purchase Orders",
      description:
        "List purchase orders filtered by status, supplier, destination location, or PO number.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { purchaseOrder: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listPurchaseOrdersMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          listPurchaseOrdersMcpSchema,
          raw,
          "procurement_list_purchase_orders",
        ),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.purchaseOrdersService) {
          throw new BadRequestException("PurchaseOrdersService is unavailable.");
        }
        return {
          resultSummary: (await this.purchaseOrdersService.listPurchaseOrders(
            tenant,
            args as z.infer<typeof listPurchaseOrdersMcpSchema>,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // procurement_get_purchase_order
    const getPurchaseOrderMcpSchema = z.object({
      poId: z.string().trim().min(1),
    });
    this.register({
      name: "procurement_get_purchase_order",
      category: "PROCUREMENT",
      title: "Get Purchase Order Details",
      description:
        "Fetch full purchase order details including line open quantities, pack conversions, and goods receipts.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { purchaseOrder: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getPurchaseOrderMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          getPurchaseOrderMcpSchema,
          raw,
          "procurement_get_purchase_order",
        ),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        if (!this.purchaseOrdersService) {
          throw new BadRequestException("PurchaseOrdersService is unavailable.");
        }
        return {
          resultSummary: (await this.purchaseOrdersService.getPurchaseOrder(
            tenant,
            (args as z.infer<typeof getPurchaseOrderMcpSchema>).poId,
          )) as unknown as Record<string, unknown>,
        };
      },
    });

    // procurement_create_purchase_order
    const createPurchaseOrderMcpSchema = z.object({
      poNumber: z.string().trim().min(1).max(64).optional(),
      supplierId: z.string().trim().min(1),
      locationId: z.string().trim().min(1),
      currency: z.string().trim().min(3).max(8).optional(),
      priceBookId: z.string().trim().min(1).nullable().optional(),
      promoCodes: z.array(z.string().trim().min(1)).max(10).optional(),
      taxCents: z.number().int().min(0).max(1_000_000_000).optional(),
      expectedAt: isoDateOrDatetime.nullable().optional(),
      notes: z.string().trim().max(2000).nullable().optional(),
      lines: z
        .array(
          z.object({
            itemId: z.string().trim().min(1),
            packId: z.string().trim().min(1).nullable().optional(),
            orderedQty: z.number().int().min(1).max(1_000_000),
            unitCostCents: z.number().int().min(0).max(1_000_000_000).optional(),
            supplierSku: z.string().trim().max(120).nullable().optional(),
            description: z.string().trim().max(500).nullable().optional(),
          }),
        )
        .min(1)
        .max(100),
    });
    this.register({
      name: "procurement_create_purchase_order",
      category: "PROCUREMENT",
      title: "Create Draft Purchase Order",
      description:
        "Create a new DRAFT purchase order for a supplier and destination location with contract pricing evaluation. Supports undo via cancellation.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { purchaseOrder: ["create"] },
      inputJsonSchema: zodToMcpJsonSchema(createPurchaseOrderMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          createPurchaseOrderMcpSchema,
          raw,
          "procurement_create_purchase_order",
        ),
      checkBatchSize: (args) =>
        (args as z.infer<typeof createPurchaseOrderMcpSchema>).lines.length,
      preview: async (_tenant, args) => {
        const data = args as z.infer<typeof createPurchaseOrderMcpSchema>;
        return {
          targetEntityType: "PurchaseOrder",
          supplierId: data.supplierId,
          locationId: data.locationId,
          lineCount: data.lines.length,
          expectedAt: data.expectedAt ?? null,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.purchaseOrdersService) {
          throw new BadRequestException("PurchaseOrdersService is unavailable.");
        }
        const data = args as z.infer<typeof createPurchaseOrderMcpSchema>;
        const created = await this.purchaseOrdersService.createPurchaseOrder(
          tenant,
          data,
          ipAddress,
        );
        return {
          targetEntityType: "PurchaseOrder",
          targetEntityId: created.id,
          targetEntityIds: [created.id],
          rollbackStrategy: "CANCEL_CREATED_PURCHASE_ORDER",
          beforeSnapshot: null,
          afterSnapshot: {
            purchaseOrder: {
              id: created.id,
              poNumber: created.poNumber,
              status: created.status,
            },
          },
          resultSummary: created as unknown as Record<string, unknown>,
        };
      },
    });

    // procurement_submit_purchase_order
    const submitPurchaseOrderMcpSchema = z.object({
      poId: z.string().trim().min(1),
    });
    this.register({
      name: "procurement_submit_purchase_order",
      category: "PROCUREMENT",
      title: "Submit Draft Purchase Order",
      description:
        "Submit a DRAFT purchase order to the supplier so deliveries can be staged and received. Supports undo back to DRAFT before goods receipt.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { purchaseOrder: ["submit"] },
      inputJsonSchema: zodToMcpJsonSchema(submitPurchaseOrderMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          submitPurchaseOrderMcpSchema,
          raw,
          "procurement_submit_purchase_order",
        ),
      preview: async (tenant, args) => {
        if (!this.purchaseOrdersService) {
          throw new BadRequestException("PurchaseOrdersService is unavailable.");
        }
        const po = await this.purchaseOrdersService.getPurchaseOrder(
          tenant,
          (args as z.infer<typeof submitPurchaseOrderMcpSchema>).poId,
        );
        return {
          targetEntityType: "PurchaseOrder",
          targetEntityId: po.id,
          poNumber: po.poNumber,
          currentStatus: po.status,
          targetStatus: PurchaseOrderStatus.SUBMITTED,
          totalCents: po.totalCents,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.purchaseOrdersService) {
          throw new BadRequestException("PurchaseOrdersService is unavailable.");
        }
        const organizationId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof submitPurchaseOrderMcpSchema>;
        const before = await this.prismaService.raw.purchaseOrder.findFirst({
          where: { id: data.poId, organizationId },
        });
        if (!before) {
          throw new NotFoundException("Purchase order was not found.");
        }
        const submitted = await this.purchaseOrdersService.submitPurchaseOrder(
          tenant,
          data.poId,
          ipAddress,
        );
        return {
          targetEntityType: "PurchaseOrder",
          targetEntityId: submitted.id,
          targetEntityIds: [submitted.id],
          rollbackStrategy: "REVERT_SUBMITTED_PURCHASE_ORDER",
          beforeSnapshot: {
            purchaseOrder: {
              id: before.id,
              status: before.status,
              submittedAt: before.submittedAt?.toISOString() ?? null,
              submittedByUserId: before.submittedByUserId,
            },
          },
          afterSnapshot: {
            purchaseOrder: {
              id: submitted.id,
              status: submitted.status,
            },
          },
          resultSummary: submitted as unknown as Record<string, unknown>,
        };
      },
    });

    // procurement_cancel_purchase_order
    const cancelPurchaseOrderMcpSchema = z.object({
      poId: z.string().trim().min(1),
      reason: z.string().trim().max(500).optional(),
    });
    this.register({
      name: "procurement_cancel_purchase_order",
      category: "PROCUREMENT",
      title: "Cancel Purchase Order",
      description:
        "Cancel a DRAFT or SUBMITTED purchase order that has no received goods.",
      isMutation: true,
      reversible: false,
      requiredPermissions: { purchaseOrder: ["cancel"] },
      inputJsonSchema: zodToMcpJsonSchema(cancelPurchaseOrderMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          cancelPurchaseOrderMcpSchema,
          raw,
          "procurement_cancel_purchase_order",
        ),
      preview: async (tenant, args) => {
        if (!this.purchaseOrdersService) {
          throw new BadRequestException("PurchaseOrdersService is unavailable.");
        }
        const data = args as z.infer<typeof cancelPurchaseOrderMcpSchema>;
        const po = await this.purchaseOrdersService.getPurchaseOrder(
          tenant,
          data.poId,
        );
        return {
          targetEntityType: "PurchaseOrder",
          targetEntityId: po.id,
          poNumber: po.poNumber,
          currentStatus: po.status,
          reason: data.reason ?? null,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.purchaseOrdersService) {
          throw new BadRequestException("PurchaseOrdersService is unavailable.");
        }
        const data = args as z.infer<typeof cancelPurchaseOrderMcpSchema>;
        const cancelled = await this.purchaseOrdersService.cancelPurchaseOrder(
          tenant,
          data.poId,
          data.reason,
          ipAddress,
        );
        return {
          targetEntityType: "PurchaseOrder",
          targetEntityId: cancelled.id,
          targetEntityIds: [cancelled.id],
          resultSummary: cancelled as unknown as Record<string, unknown>,
        };
      },
    });

    // procurement_receive_goods
    const receiveGoodsMcpSchema = z.object({
      poId: z.string().trim().min(1),
      receiptNumber: z.string().trim().min(1).max(64).optional(),
      locationId: z.string().trim().min(1).optional(),
      carrier: z.string().trim().max(120).nullable().optional(),
      trackingNumber: z.string().trim().max(120).nullable().optional(),
      packingSlipNumber: z.string().trim().max(120).nullable().optional(),
      notes: z.string().trim().max(1000).optional(),
      lines: z
        .array(
          z.object({
            purchaseOrderLineId: z.string().trim().min(1),
            receivedQty: z.number().int().min(1).max(1_000_000).optional(),
            packId: z.string().trim().min(1).nullable().optional(),
            packQty: z.number().int().min(0).max(1_000_000).optional(),
            looseBaseQty: z.number().int().min(0).max(1_000_000).optional(),
            baseQty: z.number().int().min(1).max(1_000_000).optional(),
            lotNumber: z.string().trim().max(120).nullable().optional(),
            batchCode: z.string().trim().max(120).nullable().optional(),
            manufacturedAt: isoDateOrDatetime.nullable().optional(),
            expiresAt: isoDateOrDatetime.nullable().optional(),
            serialNumbers: z.array(z.string().trim().min(1)).max(500).nullable().optional(),
          }),
        )
        .min(1)
        .max(100),
    });
    this.register({
      name: "procurement_receive_goods",
      category: "PROCUREMENT",
      title: "Record Purchase Order Goods Receipt",
      description:
        "Stage a delivery/goods receipt against a SUBMITTED or PARTIALLY_RECEIVED purchase order with lot, batch, and expiry metadata.",
      isMutation: true,
      reversible: false,
      requiredPermissions: { purchaseOrder: ["receive"] },
      inputJsonSchema: zodToMcpJsonSchema(receiveGoodsMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          receiveGoodsMcpSchema,
          raw,
          "procurement_receive_goods",
        ),
      checkBatchSize: (args) =>
        (args as z.infer<typeof receiveGoodsMcpSchema>).lines.length,
      preview: async (tenant, args) => {
        if (!this.purchaseOrdersService) {
          throw new BadRequestException("PurchaseOrdersService is unavailable.");
        }
        const data = args as z.infer<typeof receiveGoodsMcpSchema>;
        const po = await this.purchaseOrdersService.getPurchaseOrder(
          tenant,
          data.poId,
        );
        return {
          targetEntityType: "PurchaseOrder",
          targetEntityId: po.id,
          poNumber: po.poNumber,
          currentStatus: po.status,
          receivedLineCount: data.lines.length,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.purchaseOrdersService) {
          throw new BadRequestException("PurchaseOrdersService is unavailable.");
        }
        const { poId, ...payload } = args as z.infer<typeof receiveGoodsMcpSchema>;
        const res = await this.purchaseOrdersService.receiveGoods(
          tenant,
          poId,
          payload,
          ipAddress,
        );
        const receiptId =
          typeof res.receipt === "object" && res.receipt && "id" in res.receipt
            ? String((res.receipt as { id: string }).id)
            : null;
        return {
          targetEntityType: "GoodsReceipt",
          targetEntityId: receiptId,
          targetEntityIds: receiptId ? [receiptId, poId] : [poId],
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // organization_get_details
    const getOrgDetailsMcpSchema = z.object({});
    this.register({
      name: "organization_get_details",
      category: "ORGANIZATION",
      title: "Get Organization Details & Settings",
      description:
        "Retrieve the active organization profile, legal name, currency, timezone, fiscal year settings, storage quota, and member count.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { organizationSettings: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getOrgDetailsMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(getOrgDetailsMcpSchema, raw, "organization_get_details"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant): Promise<McpToolExecutionResult> => {
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        if (this.organizationsService) {
          const details =
            await this.organizationsService.getCurrentOrganizationOverview(tenant);
          return { resultSummary: details as unknown as Record<string, unknown> };
        }
        const [org, settings] = await Promise.all([
          this.prismaService.raw.organization.findUnique({
            where: { id: orgId },
            select: { id: true, name: true, slug: true, logo: true, createdAt: true, metadata: true },
          }),
          this.prismaService.raw.organizationSettings.findFirst({
            where: { organizationId: orgId },
          }),
        ]);
        return {
          resultSummary: {
            organization: org,
            settings,
          },
        };
      },
    });

    // organization_update_settings
    const updateOrgSettingsMcpSchema = z.object({
      companyLegalName: z.string().trim().min(1).max(200).optional(),
      defaultCurrency: z.string().trim().min(3).max(8).optional(),
      timezone: z.string().trim().min(1).max(64).optional(),
      fiscalYearStartMonth: z.number().int().min(1).max(12).optional(),
      reason: z.string().trim().max(500).optional(),
    });
    this.register({
      name: "organization_update_settings",
      category: "ORGANIZATION",
      title: "Update Organization Settings",
      description:
        "Update organization business settings including company legal name, default currency, timezone, and fiscal year start month. Supports undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { organizationSettings: ["update"] },
      inputJsonSchema: zodToMcpJsonSchema(updateOrgSettingsMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          updateOrgSettingsMcpSchema,
          raw,
          "organization_update_settings",
        ),
      preview: async (tenant) => {
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const cur = await this.prismaService.raw.organizationSettings.findFirst({
          where: { organizationId: orgId },
        });
        return {
          targetEntityType: "OrganizationSettings",
          currentCompanyLegalName: cur?.companyLegalName ?? null,
          currentDefaultCurrency: cur?.defaultCurrency ?? "USD",
          currentTimezone: cur?.timezone ?? "UTC",
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof updateOrgSettingsMcpSchema>;
        const cur = await this.prismaService.raw.organizationSettings.findFirst({
          where: { organizationId: orgId },
        });
        const beforeSnapshot = {
          settings: {
            companyLegalName: cur?.companyLegalName ?? null,
            defaultCurrency: cur?.defaultCurrency ?? "USD",
            timezone: cur?.timezone ?? "UTC",
            fiscalYearStartMonth: cur?.fiscalYearStartMonth ?? 1,
          },
        };
        let res: unknown;
        if (this.organizationsService) {
          res = await this.organizationsService.updateSettings(tenant, data, ipAddress);
        } else {
          res = cur
            ? await this.prismaService.raw.organizationSettings.update({
                where: { id: cur.id },
                data: {
                  ...(data.companyLegalName !== undefined
                    ? { companyLegalName: data.companyLegalName }
                    : {}),
                  ...(data.defaultCurrency !== undefined
                    ? { defaultCurrency: data.defaultCurrency }
                    : {}),
                  ...(data.timezone !== undefined ? { timezone: data.timezone } : {}),
                  ...(data.fiscalYearStartMonth !== undefined
                    ? { fiscalYearStartMonth: data.fiscalYearStartMonth }
                    : {}),
                },
              })
            : await this.prismaService.raw.organizationSettings.create({
                data: {
                  organizationId: orgId,
                  companyLegalName: data.companyLegalName ?? null,
                  defaultCurrency: data.defaultCurrency ?? "USD",
                  timezone: data.timezone ?? "UTC",
                  fiscalYearStartMonth: data.fiscalYearStartMonth ?? 1,
                },
              });
        }
        return {
          targetEntityType: "OrganizationSettings",
          targetEntityId: cur?.id ?? orgId,
          targetEntityIds: [cur?.id ?? orgId],
          rollbackStrategy: "RESTORE_ORGANIZATION_SETTINGS",
          beforeSnapshot,
          afterSnapshot: { settings: data },
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // organization_list_members
    const listMembersMcpSchema = z.object({
      limit: z.number().int().min(1).max(100).default(50),
    });
    this.register({
      name: "organization_list_members",
      category: "ORGANIZATION",
      title: "List Organization Members & Roles",
      description:
        "List all members enrolled in the active organization with their assigned roles, names, and email addresses.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { organizationSettings: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listMembersMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(listMembersMcpSchema, raw, "organization_list_members"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof listMembersMcpSchema>;
        const members = await this.prismaService.raw.member.findMany({
          where: { organizationId: orgId },
          take: data.limit ?? 50,
          orderBy: { createdAt: "asc" },
          include: {
            user: {
              select: { id: true, name: true, email: true, image: true, role: true },
            },
          },
        });
        return {
          resultSummary: {
            organizationId: orgId,
            total: members.length,
            members: members.map((m) => ({
              memberId: m.id,
              userId: m.userId,
              role: m.role,
              name: m.user?.name ?? null,
              email: m.user?.email ?? null,
              createdAt: m.createdAt,
            })),
          },
        };
      },
    });

    // location_get_location
    const getLocationMcpSchema = z.object({
      locationId: z.string().trim().min(1),
    });
    this.register({
      name: "location_get_location",
      category: "CATALOG_ITEMS",
      title: "Get Location Details",
      description:
        "Retrieve details for a specific warehouse, retail store, commercial kitchen, or production branch by ID or code.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { location: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getLocationMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(getLocationMcpSchema, raw, "location_get_location"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        const data = args as z.infer<typeof getLocationMcpSchema>;
        if (this.locationsService) {
          const loc = await this.locationsService.getLocation(tenant, data.locationId);
          return { resultSummary: loc as unknown as Record<string, unknown> };
        }
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const loc = await this.prismaService.raw.location.findFirst({
          where: {
            organizationId: orgId,
            OR: [{ id: data.locationId }, { code: data.locationId }],
          },
        });
        if (!loc) {
          throw new NotFoundException(`Location "${data.locationId}" not found.`);
        }
        return { resultSummary: loc as unknown as Record<string, unknown> };
      },
    });

    // location_create_location
    const createLocationMcpSchema = z.object({
      code: z.string().trim().min(1).max(64),
      name: z.string().trim().min(1).max(120),
      type: z
        .enum([LocationType.WAREHOUSE, LocationType.RETAIL_STORE])
        .default(LocationType.WAREHOUSE),
      addressLine1: z.string().trim().max(200).optional(),
      city: z.string().trim().max(100).optional(),
      state: z.string().trim().max(100).optional(),
      postalCode: z.string().trim().max(32).optional(),
      country: z.string().trim().max(100).optional(),
      timezone: z.string().trim().max(64).optional(),
      phone: z.string().trim().max(32).optional(),
      email: z.string().trim().email().optional(),
      isDefault: z.boolean().optional(),
    });
    this.register({
      name: "location_create_location",
      category: "CATALOG_ITEMS",
      title: "Create Organization Location / Branch",
      description:
        "Create a new warehouse, retail branch, commercial kitchen, or production facility for inventory tracking and workforce shifts. Supports undo via archival.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { location: ["create"] },
      inputJsonSchema: zodToMcpJsonSchema(createLocationMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(createLocationMcpSchema, raw, "location_create_location"),
      preview: async (_tenant, args) => {
        const data = args as z.infer<typeof createLocationMcpSchema>;
        return {
          targetEntityType: "Location",
          code: data.code,
          name: data.name,
          type: data.type,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.locationsService) {
          throw new BadRequestException("LocationsService is unavailable.");
        }
        const data = args as z.infer<typeof createLocationMcpSchema>;
        const res = await this.locationsService.createLocation(tenant, data, ipAddress);
        return {
          targetEntityType: "Location",
          targetEntityId: res.id,
          targetEntityIds: [res.id],
          rollbackStrategy: "ARCHIVE_CREATED_LOCATION",
          beforeSnapshot: null,
          afterSnapshot: { location: { id: res.id, code: res.code, name: res.name } },
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // staff_list_staff
    const listStaffMcpSchema = z.object({
      status: z
        .enum([
          StaffStatus.PREBOARDING,
          StaffStatus.ACTIVE,
          StaffStatus.ON_LEAVE,
          StaffStatus.OFFBOARDED,
        ])
        .optional(),
      departmentId: z.string().trim().min(1).optional(),
      search: z.string().trim().max(120).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "staff_list_staff",
      category: "WORKFORCE",
      title: "List Staff Profiles",
      description:
        "Search and list staff members with their employment status, job titles, department, location, and skills.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { staff: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listStaffMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(listStaffMcpSchema, raw, "staff_list_staff"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        const data = args as z.infer<typeof listStaffMcpSchema>;
        if (this.staffService) {
          const res = await this.staffService.listStaff(tenant, data);
          return { resultSummary: res as unknown as Record<string, unknown> };
        }
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const staffList = await this.prismaService.raw.staffProfile.findMany({
          where: {
            organizationId: orgId,
            ...(data.status ? { status: data.status } : {}),
            ...(data.departmentId ? { departmentId: data.departmentId } : {}),
          },
          take: data.limit ?? 25,
          orderBy: { createdAt: "desc" },
        });
        return { resultSummary: { staff: staffList } };
      },
    });

    // staff_get_staff
    const getStaffMcpSchema = z.object({
      staffId: z.string().trim().min(1),
    });
    this.register({
      name: "staff_get_staff",
      category: "WORKFORCE",
      title: "Get Staff Profile Details",
      description:
        "Retrieve detailed staff member record including skills, employment status, job title, contact email, timezone, and department.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { staff: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getStaffMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(getStaffMcpSchema, raw, "staff_get_staff"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        const data = args as z.infer<typeof getStaffMcpSchema>;
        if (this.staffService) {
          const staff = await this.staffService.getStaffById(tenant, data.staffId);
          return { resultSummary: staff as unknown as Record<string, unknown> };
        }
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const staff = await this.prismaService.raw.staffProfile.findFirst({
          where: { id: data.staffId, organizationId: orgId },
          include: { department: true, location: true },
        });
        if (!staff) {
          throw new NotFoundException(`Staff member "${data.staffId}" not found.`);
        }
        return { resultSummary: staff as unknown as Record<string, unknown> };
      },
    });

    // staff_create_staff
    const createStaffMcpSchema = z.object({
      firstName: z.string().trim().min(1).max(80),
      lastName: z.string().trim().min(1).max(80),
      workEmail: z.string().trim().email(),
      jobTitle: z.string().trim().max(120).optional(),
      departmentId: z.string().trim().min(1).nullable().optional(),
      locationId: z.string().trim().min(1).nullable().optional(),
      employeeCode: z.string().trim().max(64).nullable().optional(),
      phone: z.string().trim().max(32).nullable().optional(),
      skills: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      weeklyCapacityMinutes: z.number().int().min(60).max(10080).optional(),
      timezone: z.string().trim().max(64).optional(),
    });
    this.register({
      name: "staff_create_staff",
      category: "WORKFORCE",
      title: "Create Staff Member Profile",
      description:
        "Create a new employee or contractor staff profile with job title, work email, department, skills, and weekly capacity. Supports undo via offboarding.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { staff: ["create"] },
      inputJsonSchema: zodToMcpJsonSchema(createStaffMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(createStaffMcpSchema, raw, "staff_create_staff"),
      preview: async (_tenant, args) => {
        const data = args as z.infer<typeof createStaffMcpSchema>;
        return {
          targetEntityType: "Staff",
          firstName: data.firstName,
          lastName: data.lastName,
          workEmail: data.workEmail,
          jobTitle: data.jobTitle ?? null,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.staffService) {
          throw new BadRequestException("StaffService is unavailable.");
        }
        const data = args as z.infer<typeof createStaffMcpSchema>;
        const res = await this.staffService.createStaff(tenant, data, ipAddress);
        return {
          targetEntityType: "Staff",
          targetEntityId: res.id,
          targetEntityIds: [res.id],
          rollbackStrategy: "ARCHIVE_CREATED_STAFF",
          beforeSnapshot: null,
          afterSnapshot: { staff: { id: res.id, workEmail: res.workEmail, status: res.status } },
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // service_create_service
    const createServiceMcpSchema = z.object({
      name: z.string().trim().min(1).max(200),
      sku: z.string().trim().min(1).max(120).optional(),
      description: z.string().trim().max(2000).optional(),
      salePriceCents: z.number().int().min(0).max(1_000_000_000).default(0),
      costPriceCents: z.number().int().min(0).max(1_000_000_000).optional(),
      currency: z.string().trim().min(3).max(8).default("USD"),
      unitOfMeasure: z.string().trim().min(1).max(32).default("HOUR"),
      tags: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      status: z.enum(["DRAFT", "ACTIVE"]).default("ACTIVE"),
    });
    this.register({
      name: "service_create_service",
      category: "CATALOG_ITEMS",
      title: "Create Billable Service Offering",
      description:
        "Create a new billable service offering (consulting, catering, repair, baking class, delivery, maintenance) in the catalog with rate in cents and billing unit. Non-inventory tracked by default. Supports undo via archival.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { item: ["create"] },
      inputJsonSchema: zodToMcpJsonSchema(createServiceMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(createServiceMcpSchema, raw, "service_create_service"),
      preview: async (_tenant, args) => {
        const data = args as z.infer<typeof createServiceMcpSchema>;
        const sku =
          data.sku?.trim() ||
          `SVC-${data.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase()}`;
        return {
          targetEntityType: "Item",
          type: "SERVICE",
          sku,
          name: data.name,
          salePriceCents: data.salePriceCents,
          unitOfMeasure: data.unitOfMeasure,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.itemsService) {
          throw new BadRequestException("ItemsService is unavailable.");
        }
        const data = args as z.infer<typeof createServiceMcpSchema>;
        const sku =
          data.sku?.trim() ||
          `SVC-${data.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
        const payload = {
          ...data,
          sku,
          type: ItemType.SERVICE,
          trackInventory: false,
          allowNegativeStock: true,
        };
        const res = await this.itemsService.createItem(tenant, payload, ipAddress);
        return {
          targetEntityType: "Item",
          targetEntityId: res.item.id,
          targetEntityIds: [res.item.id],
          rollbackStrategy: "ARCHIVE_CREATED_ITEM",
          beforeSnapshot: null,
          afterSnapshot: {
            item: { id: res.item.id, sku: res.item.sku, status: res.item.status },
          },
          resultSummary: res as unknown as Record<string, unknown>,
        };
      },
    });

    // service_list_services
    const listServicesMcpSchema = z.object({
      search: z.string().trim().max(160).optional(),
      status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).optional(),
      tag: z.string().trim().min(1).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "service_list_services",
      category: "CATALOG_ITEMS",
      title: "List Service Offerings",
      description:
        "List billable service catalog items with pricing, billing units, descriptions, and tags.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { item: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listServicesMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(listServicesMcpSchema, raw, "service_list_services"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        const data = args as z.infer<typeof listServicesMcpSchema>;
        if (this.itemsService) {
          const res = await this.itemsService.listItems(tenant, {
            ...data,
            type: ItemType.SERVICE,
          });
          return { resultSummary: res as unknown as Record<string, unknown> };
        }
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const services = await this.prismaService.raw.item.findMany({
          where: {
            organizationId: orgId,
            type: ItemType.SERVICE,
            ...(data.status ? { status: data.status as any } : {}),
          },
          take: data.limit ?? 25,
          orderBy: { name: "asc" },
        });
        return { resultSummary: { items: services } };
      },
    });

    // shift_get_shift
    const getShiftMcpSchema = z.object({
      shiftId: z.string().trim().min(1),
    });
    this.register({
      name: "shift_get_shift",
      category: "WORKFORCE",
      title: "Get Shift Details",
      description:
        "Retrieve full details for a scheduled shift including assigned staff, location, start and end times, break minutes, status, and required skills.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getShiftMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(getShiftMcpSchema, raw, "shift_get_shift"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        const data = args as z.infer<typeof getShiftMcpSchema>;
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const shift = await this.prismaService.raw.staffShift.findFirst({
          where: { id: data.shiftId, organizationId: orgId },
          include: {
            staff: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                workEmail: true,
                jobTitle: true,
              },
            },
            location: { select: { id: true, code: true, name: true } },
          },
        });
        if (!shift) {
          throw new NotFoundException(`Shift "${data.shiftId}" not found.`);
        }
        return { resultSummary: shift as unknown as Record<string, unknown> };
      },
    });

    // work_item_list_tasks
    const listWorkItemsMcpSchema = z.object({
      sourceType: z
        .enum([
          WorkItemSourceType.GENERAL,
          WorkItemSourceType.PRODUCTION_OPERATION,
          WorkItemSourceType.STAFF_JOB,
          WorkItemSourceType.QUALITY_CHECK,
          WorkItemSourceType.MAINTENANCE,
          WorkItemSourceType.DELIVERY,
        ])
        .optional(),
      status: z
        .enum([
          WorkItemStatus.BACKLOG,
          WorkItemStatus.TODO,
          WorkItemStatus.IN_PROGRESS,
          WorkItemStatus.BLOCKED,
          WorkItemStatus.IN_REVIEW,
          WorkItemStatus.DONE,
          WorkItemStatus.CANCELLED,
        ])
        .optional(),
      priority: z
        .enum([
          WorkItemPriority.LOW,
          WorkItemPriority.NORMAL,
          WorkItemPriority.HIGH,
          WorkItemPriority.URGENT,
        ])
        .optional(),
      assignedStaffId: z.string().trim().min(1).optional(),
      departmentId: z.string().trim().min(1).optional(),
      teamId: z.string().trim().min(1).optional(),
      locationId: z.string().trim().min(1).optional(),
      workCenterId: z.string().trim().min(1).optional(),
      staffShiftId: z.string().trim().min(1).optional(),
      slaBreached: z.boolean().optional(),
      dueBefore: isoDateOrDatetime.optional(),
      dueAfter: isoDateOrDatetime.optional(),
      search: z.string().trim().max(160).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      cursor: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "work_item_list_tasks",
      category: "WORKFORCE",
      title: "List & Search User Tasks",
      description:
        "Search and filter scheduled user tasks (work items) by status, priority, assigned staff, department, team, location, linked shift, SLA breach, or due date range.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workItem: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listWorkItemsMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(listWorkItemsMcpSchema, raw, "work_item_list_tasks"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        const data = args as z.infer<typeof listWorkItemsMcpSchema>;
        if (this.workItemsService) {
          const res = await this.workItemsService.listWorkItems(tenant, data);
          return { resultSummary: res as unknown as Record<string, unknown> };
        }
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const items = await this.prismaService.raw.workItem.findMany({
          where: {
            organizationId: orgId,
            ...(data.sourceType ? { sourceType: data.sourceType } : {}),
            ...(data.status ? { status: data.status } : {}),
            ...(data.priority ? { priority: data.priority } : {}),
            ...(data.assignedStaffId ? { assignedStaffId: data.assignedStaffId } : {}),
            ...(data.departmentId ? { departmentId: data.departmentId } : {}),
            ...(data.teamId ? { teamId: data.teamId } : {}),
            ...(data.locationId ? { locationId: data.locationId } : {}),
            ...(data.staffShiftId ? { staffShiftId: data.staffShiftId } : {}),
            ...(data.slaBreached !== undefined ? { slaBreached: data.slaBreached } : {}),
          },
          take: data.limit,
          orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
        });
        return { resultSummary: { items, nextCursor: null } };
      },
    });

    // work_item_get_task
    const getWorkItemMcpSchema = z.object({
      workItemId: z.string().trim().min(1),
    });
    this.register({
      name: "work_item_get_task",
      category: "WORKFORCE",
      title: "Get User Task Details",
      description:
        "Retrieve full details for a user task (work item), including schedule window, due date, assignee, linked shift, status, priority, and notes.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workItem: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(getWorkItemMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(getWorkItemMcpSchema, raw, "work_item_get_task"),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        const data = args as z.infer<typeof getWorkItemMcpSchema>;
        if (this.workItemsService) {
          const item = await this.workItemsService.getWorkItem(
            tenant,
            data.workItemId,
          );
          return { resultSummary: item as unknown as Record<string, unknown> };
        }
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const item = await this.prismaService.raw.workItem.findFirst({
          where: { id: data.workItemId, organizationId: orgId },
        });
        if (!item) {
          throw new NotFoundException(`Work item "${data.workItemId}" not found.`);
        }
        return { resultSummary: item as unknown as Record<string, unknown> };
      },
    });

    // work_item_create_task
    const createWorkItemMcpSchema = z.object({
      title: z.string().trim().min(1).max(200),
      description: z.string().trim().max(4000).nullable().optional(),
      sourceType: z
        .enum([
          WorkItemSourceType.GENERAL,
          WorkItemSourceType.PRODUCTION_OPERATION,
          WorkItemSourceType.STAFF_JOB,
          WorkItemSourceType.QUALITY_CHECK,
          WorkItemSourceType.MAINTENANCE,
          WorkItemSourceType.DELIVERY,
        ])
        .default(WorkItemSourceType.GENERAL),
      priority: z
        .enum([
          WorkItemPriority.LOW,
          WorkItemPriority.NORMAL,
          WorkItemPriority.HIGH,
          WorkItemPriority.URGENT,
        ])
        .default(WorkItemPriority.NORMAL),
      locationId: z.string().trim().min(1).nullable().optional(),
      departmentId: z.string().trim().min(1).nullable().optional(),
      teamId: z.string().trim().min(1).nullable().optional(),
      assignedStaffId: z.string().trim().min(1).nullable().optional(),
      staffShiftId: z.string().trim().min(1).nullable().optional(),
      workCenterId: z.string().trim().min(1).nullable().optional(),
      requiredSkills: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      tags: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      estimatedMinutes: z.number().int().min(0).max(10080).optional(),
      scheduledStartAt: isoDateOrDatetime.nullable().optional(),
      scheduledEndAt: isoDateOrDatetime.nullable().optional(),
      dueAt: isoDateOrDatetime.nullable().optional(),
      dependsOnWorkItemIds: z.array(z.string().trim().min(1)).max(25).optional(),
    });
    this.register({
      name: "work_item_create_task",
      category: "WORKFORCE",
      title: "Create & Schedule User Task",
      description:
        "Create and schedule a user task (work item) with optional assignee, linked shift, start/end schedule window, due date, priority, skills, and duration estimate. Supports undo via cancellation.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workItem: ["create"] },
      inputJsonSchema: zodToMcpJsonSchema(createWorkItemMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(createWorkItemMcpSchema, raw, "work_item_create_task"),
      preview: async (_tenant, args) => {
        const data = args as z.infer<typeof createWorkItemMcpSchema>;
        return {
          targetEntityType: "WorkItem",
          title: data.title,
          sourceType: data.sourceType,
          priority: data.priority,
          assignedStaffId: data.assignedStaffId ?? null,
          staffShiftId: data.staffShiftId ?? null,
          scheduledStartAt: data.scheduledStartAt ?? null,
          scheduledEndAt: data.scheduledEndAt ?? null,
          dueAt: data.dueAt ?? null,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.workItemsService) {
          throw new BadRequestException("WorkItemsService is unavailable.");
        }
        const data = args as z.infer<typeof createWorkItemMcpSchema>;
        const created = await this.workItemsService.createWorkItem(
          tenant,
          data,
          ipAddress,
        );
        return {
          targetEntityType: "WorkItem",
          targetEntityId: created.id,
          targetEntityIds: [created.id],
          rollbackStrategy: "CANCEL_CREATED_WORK_ITEM",
          beforeSnapshot: null,
          afterSnapshot: {
            workItem: {
              id: created.id,
              itemNumber: created.itemNumber,
              status: created.status,
              title: created.title,
            },
          },
          resultSummary: created as unknown as Record<string, unknown>,
        };
      },
    });

    // work_item_update_task
    const updateWorkItemMcpSchema = z.object({
      workItemId: z.string().trim().min(1),
      title: z.string().trim().min(1).max(200).optional(),
      description: z.string().trim().max(4000).nullable().optional(),
      priority: z
        .enum([
          WorkItemPriority.LOW,
          WorkItemPriority.NORMAL,
          WorkItemPriority.HIGH,
          WorkItemPriority.URGENT,
        ])
        .optional(),
      locationId: z.string().trim().min(1).nullable().optional(),
      departmentId: z.string().trim().min(1).nullable().optional(),
      teamId: z.string().trim().min(1).nullable().optional(),
      staffShiftId: z.string().trim().min(1).nullable().optional(),
      workCenterId: z.string().trim().min(1).nullable().optional(),
      requiredSkills: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      tags: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      estimatedMinutes: z.number().int().min(0).max(10080).optional(),
      scheduledStartAt: isoDateOrDatetime.nullable().optional(),
      scheduledEndAt: isoDateOrDatetime.nullable().optional(),
      dueAt: isoDateOrDatetime.nullable().optional(),
    });
    this.register({
      name: "work_item_update_task",
      category: "WORKFORCE",
      title: "Update or Reschedule User Task",
      description:
        "Update a user task's title, description, priority, location, linked shift, required skills, estimated duration, scheduled window, or due date. Supports undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workItem: ["update"] },
      inputJsonSchema: zodToMcpJsonSchema(updateWorkItemMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(updateWorkItemMcpSchema, raw, "work_item_update_task"),
      preview: async (tenant, args) => {
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof updateWorkItemMcpSchema>;
        const cur = await this.prismaService.raw.workItem.findFirst({
          where: { id: data.workItemId, organizationId: orgId },
        });
        if (!cur) {
          throw new NotFoundException(`Work item "${data.workItemId}" not found.`);
        }
        return {
          targetEntityType: "WorkItem",
          targetEntityId: cur.id,
          currentTitle: cur.title,
          currentPriority: cur.priority,
          currentScheduledStartAt: cur.scheduledStartAt,
          currentScheduledEndAt: cur.scheduledEndAt,
          currentDueAt: cur.dueAt,
          currentStaffShiftId: cur.staffShiftId,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.workItemsService) {
          throw new BadRequestException("WorkItemsService is unavailable.");
        }
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const { workItemId, ...payload } = args as z.infer<
          typeof updateWorkItemMcpSchema
        >;
        const before = await this.prismaService.raw.workItem.findFirst({
          where: { id: workItemId, organizationId: orgId },
        });
        if (!before) {
          throw new NotFoundException(`Work item "${workItemId}" not found.`);
        }
        const beforeSnapshot = {
          workItem: {
            id: before.id,
            title: before.title,
            description: before.description,
            priority: before.priority,
            locationId: before.locationId,
            departmentId: before.departmentId,
            teamId: before.teamId,
            staffShiftId: before.staffShiftId,
            workCenterId: before.workCenterId,
            requiredSkills: before.requiredSkills,
            tags: before.tags,
            estimatedMinutes: before.estimatedMinutes,
            scheduledStartAt: before.scheduledStartAt
              ? before.scheduledStartAt.toISOString()
              : null,
            scheduledEndAt: before.scheduledEndAt
              ? before.scheduledEndAt.toISOString()
              : null,
            dueAt: before.dueAt ? before.dueAt.toISOString() : null,
          },
        };
        const updated = await this.workItemsService.updateWorkItem(
          tenant,
          workItemId,
          payload,
          ipAddress,
        );
        return {
          targetEntityType: "WorkItem",
          targetEntityId: updated.id,
          targetEntityIds: [updated.id],
          rollbackStrategy: "RESTORE_WORK_ITEM_FIELDS",
          beforeSnapshot,
          afterSnapshot: {
            workItem: {
              id: updated.id,
              title: updated.title,
              priority: updated.priority,
              scheduledStartAt: updated.scheduledStartAt,
              scheduledEndAt: updated.scheduledEndAt,
              dueAt: updated.dueAt,
              staffShiftId: updated.staffShiftId,
            },
          },
          resultSummary: updated as unknown as Record<string, unknown>,
        };
      },
    });

    // work_item_assign_task
    const assignWorkItemMcpSchema = z.object({
      workItemId: z.string().trim().min(1),
      assignedStaffId: z.string().trim().min(1).nullable().optional(),
      departmentId: z.string().trim().min(1).nullable().optional(),
      teamId: z.string().trim().min(1).nullable().optional(),
      staffShiftId: z.string().trim().min(1).nullable().optional(),
      strictSkillCheck: z.boolean().optional(),
    });
    this.register({
      name: "work_item_assign_task",
      category: "WORKFORCE",
      title: "Assign or Reassign User Task",
      description:
        "Assign a user task to a staff member, department, team, and/or scheduled shift. Supports optional strict skill verification and undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workItem: ["assign"] },
      inputJsonSchema: zodToMcpJsonSchema(assignWorkItemMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(assignWorkItemMcpSchema, raw, "work_item_assign_task"),
      preview: async (tenant, args) => {
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof assignWorkItemMcpSchema>;
        const cur = await this.prismaService.raw.workItem.findFirst({
          where: { id: data.workItemId, organizationId: orgId },
        });
        if (!cur) {
          throw new NotFoundException(`Work item "${data.workItemId}" not found.`);
        }
        return {
          targetEntityType: "WorkItem",
          targetEntityId: cur.id,
          currentAssignedStaffId: cur.assignedStaffId,
          nextAssignedStaffId:
            data.assignedStaffId === undefined
              ? cur.assignedStaffId
              : data.assignedStaffId,
          currentStaffShiftId: cur.staffShiftId,
          nextStaffShiftId:
            data.staffShiftId === undefined ? cur.staffShiftId : data.staffShiftId,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.workItemsService) {
          throw new BadRequestException("WorkItemsService is unavailable.");
        }
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const { workItemId, ...payload } = args as z.infer<
          typeof assignWorkItemMcpSchema
        >;
        const before = await this.prismaService.raw.workItem.findFirst({
          where: { id: workItemId, organizationId: orgId },
        });
        if (!before) {
          throw new NotFoundException(`Work item "${workItemId}" not found.`);
        }
        const beforeSnapshot = {
          workItem: {
            id: before.id,
            assignedStaffId: before.assignedStaffId,
            departmentId: before.departmentId,
            teamId: before.teamId,
            staffShiftId: before.staffShiftId,
          },
        };
        const assigned = await this.workItemsService.assignWorkItem(
          tenant,
          workItemId,
          payload,
          ipAddress,
        );
        return {
          targetEntityType: "WorkItem",
          targetEntityId: assigned.id,
          targetEntityIds: [assigned.id],
          rollbackStrategy: "RESTORE_WORK_ITEM_ASSIGNMENT",
          beforeSnapshot,
          afterSnapshot: {
            workItem: {
              id: assigned.id,
              assignedStaffId: assigned.assignedStaffId,
              departmentId: assigned.departmentId,
              teamId: assigned.teamId,
              staffShiftId: assigned.staffShiftId,
            },
          },
          resultSummary: assigned as unknown as Record<string, unknown>,
        };
      },
    });

    // work_item_update_status
    const updateWorkItemStatusMcpSchema = z.object({
      workItemId: z.string().trim().min(1),
      status: z.enum([
        WorkItemStatus.BACKLOG,
        WorkItemStatus.TODO,
        WorkItemStatus.IN_PROGRESS,
        WorkItemStatus.BLOCKED,
        WorkItemStatus.IN_REVIEW,
        WorkItemStatus.DONE,
        WorkItemStatus.CANCELLED,
      ]),
      blockedReason: z.string().trim().max(500).nullable().optional(),
      completionNotes: z.string().trim().max(2000).nullable().optional(),
      completionOutcome: z
        .enum([
          WorkItemOutcome.ON_TIME,
          WorkItemOutcome.LATE,
          WorkItemOutcome.REWORK,
          WorkItemOutcome.CANCELLED,
        ])
        .nullable()
        .optional(),
      syncLinkedEntity: z.boolean().optional(),
    });
    this.register({
      name: "work_item_update_status",
      category: "WORKFORCE",
      title: "Update User Task Status",
      description:
        "Transition a user task status (BACKLOG, TODO, IN_PROGRESS, BLOCKED, IN_REVIEW, DONE, CANCELLED) with optional blocked reason or completion notes. Supports undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workItem: ["update"] },
      inputJsonSchema: zodToMcpJsonSchema(updateWorkItemStatusMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          updateWorkItemStatusMcpSchema,
          raw,
          "work_item_update_status",
        ),
      preview: async (tenant, args) => {
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof updateWorkItemStatusMcpSchema>;
        const cur = await this.prismaService.raw.workItem.findFirst({
          where: { id: data.workItemId, organizationId: orgId },
        });
        if (!cur) {
          throw new NotFoundException(`Work item "${data.workItemId}" not found.`);
        }
        return {
          targetEntityType: "WorkItem",
          targetEntityId: cur.id,
          currentStatus: cur.status,
          nextStatus: data.status,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        if (!this.workItemsService) {
          throw new BadRequestException("WorkItemsService is unavailable.");
        }
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const { workItemId, ...payload } = args as z.infer<
          typeof updateWorkItemStatusMcpSchema
        >;
        const before = await this.prismaService.raw.workItem.findFirst({
          where: { id: workItemId, organizationId: orgId },
        });
        if (!before) {
          throw new NotFoundException(`Work item "${workItemId}" not found.`);
        }
        const beforeSnapshot = {
          workItem: {
            id: before.id,
            status: before.status,
            blockedReason: before.blockedReason,
            completionNotes: before.completionNotes,
            completionOutcome: before.completionOutcome,
            startedAt: before.startedAt ? before.startedAt.toISOString() : null,
            completedAt: before.completedAt
              ? before.completedAt.toISOString()
              : null,
            cancelledAt: before.cancelledAt
              ? before.cancelledAt.toISOString()
              : null,
          },
        };
        const updated = await this.workItemsService.updateWorkItemStatus(
          tenant,
          workItemId,
          payload,
          ipAddress,
        );
        return {
          targetEntityType: "WorkItem",
          targetEntityId: updated.id,
          targetEntityIds: [updated.id],
          rollbackStrategy: "RESTORE_WORK_ITEM_STATUS",
          beforeSnapshot,
          afterSnapshot: {
            workItem: { id: updated.id, status: updated.status },
          },
          resultSummary: updated as unknown as Record<string, unknown>,
        };
      },
    });

    // shift_list_templates
    const listShiftTemplatesMcpSchema = z.object({
      includeInactive: z.boolean().optional(),
      locationId: z.string().trim().min(1).optional(),
      departmentId: z.string().trim().min(1).optional(),
      workCenterId: z.string().trim().min(1).optional(),
    });
    this.register({
      name: "shift_list_templates",
      category: "SHIFT_SCHEDULING",
      title: "List Shift Templates",
      description:
        "List reusable shift templates (e.g., Morning Baker, Closing Cashier) with start/end times, break minutes, and required skills for use with shift_generate_roster.",
      isMutation: false,
      reversible: false,
      requiredPermissions: { workShift: ["read"] },
      inputJsonSchema: zodToMcpJsonSchema(listShiftTemplatesMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          listShiftTemplatesMcpSchema,
          raw,
          "shift_list_templates",
        ),
      preview: async () => ({ readOnly: true }),
      execute: async (tenant, args): Promise<McpToolExecutionResult> => {
        const data = args as z.infer<typeof listShiftTemplatesMcpSchema>;
        const res = await this.shiftSchedulingService.listShiftTemplates(
          tenant,
          data,
        );
        return { resultSummary: res as unknown as Record<string, unknown> };
      },
    });

    // shift_create_template
    const createShiftTemplateMcpSchema = z.object({
      name: z.string().trim().min(1).max(120),
      code: z.string().trim().min(1).max(32).optional(),
      description: z.string().trim().max(500).nullable().optional(),
      startTime: z
        .string()
        .trim()
        .regex(/^\d{2}:\d{2}$/, "Must be HH:mm (24-hour format)"),
      endTime: z
        .string()
        .trim()
        .regex(/^\d{2}:\d{2}$/, "Must be HH:mm (24-hour format)"),
      breakMinutes: z.number().int().min(0).max(480).optional(),
      crossesMidnight: z.boolean().optional(),
      colorHex: z.string().trim().max(16).nullable().optional(),
      locationId: z.string().trim().min(1).nullable().optional(),
      departmentId: z.string().trim().min(1).nullable().optional(),
      teamId: z.string().trim().min(1).nullable().optional(),
      workCenterId: z.string().trim().min(1).nullable().optional(),
      requiredSkills: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      isActive: z.boolean().optional(),
    });
    this.register({
      name: "shift_create_template",
      category: "SHIFT_SCHEDULING",
      title: "Create Reusable Shift Template",
      description:
        "Create a reusable shift template (HH:mm start/end times, break minutes, location, department, required skills) that can be used with shift_generate_roster. Supports undo via deactivation.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["create"] },
      inputJsonSchema: zodToMcpJsonSchema(createShiftTemplateMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          createShiftTemplateMcpSchema,
          raw,
          "shift_create_template",
        ),
      preview: async (_tenant, args) => {
        const data = args as z.infer<typeof createShiftTemplateMcpSchema>;
        return {
          targetEntityType: "ShiftTemplate",
          name: data.name,
          startTime: data.startTime,
          endTime: data.endTime,
          breakMinutes: data.breakMinutes ?? 0,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const data = args as z.infer<typeof createShiftTemplateMcpSchema>;
        const tpl = await this.shiftSchedulingService.createShiftTemplate(
          tenant,
          data,
          ipAddress,
        );
        return {
          targetEntityType: "ShiftTemplate",
          targetEntityId: tpl.id,
          targetEntityIds: [tpl.id],
          rollbackStrategy: "DEACTIVATE_CREATED_SHIFT_TEMPLATE",
          beforeSnapshot: null,
          afterSnapshot: {
            shiftTemplate: {
              id: tpl.id,
              code: tpl.code,
              name: tpl.name,
              isActive: tpl.isActive,
            },
          },
          resultSummary: tpl as unknown as Record<string, unknown>,
        };
      },
    });

    // shift_update_template
    const updateShiftTemplateMcpSchema = z.object({
      templateId: z.string().trim().min(1),
      name: z.string().trim().min(1).max(120).optional(),
      description: z.string().trim().max(500).nullable().optional(),
      startTime: z
        .string()
        .trim()
        .regex(/^\d{2}:\d{2}$/, "Must be HH:mm (24-hour format)")
        .optional(),
      endTime: z
        .string()
        .trim()
        .regex(/^\d{2}:\d{2}$/, "Must be HH:mm (24-hour format)")
        .optional(),
      breakMinutes: z.number().int().min(0).max(480).optional(),
      crossesMidnight: z.boolean().optional(),
      colorHex: z.string().trim().max(16).nullable().optional(),
      locationId: z.string().trim().min(1).nullable().optional(),
      departmentId: z.string().trim().min(1).nullable().optional(),
      teamId: z.string().trim().min(1).nullable().optional(),
      workCenterId: z.string().trim().min(1).nullable().optional(),
      requiredSkills: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
      isActive: z.boolean().optional(),
    });
    this.register({
      name: "shift_update_template",
      category: "SHIFT_SCHEDULING",
      title: "Update Shift Template",
      description:
        "Modify an existing reusable shift template's hours, break minutes, skills, location, or active flag. Supports undo.",
      isMutation: true,
      reversible: true,
      requiredPermissions: { workShift: ["update"] },
      inputJsonSchema: zodToMcpJsonSchema(updateShiftTemplateMcpSchema),
      parseArgs: (raw) =>
        parseWithSchema(
          updateShiftTemplateMcpSchema,
          raw,
          "shift_update_template",
        ),
      preview: async (tenant, args) => {
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const data = args as z.infer<typeof updateShiftTemplateMcpSchema>;
        const cur = await this.prismaService.raw.shiftTemplate.findFirst({
          where: { id: data.templateId, organizationId: orgId },
        });
        if (!cur) {
          throw new NotFoundException(
            `Shift template "${data.templateId}" not found.`,
          );
        }
        return {
          targetEntityType: "ShiftTemplate",
          targetEntityId: cur.id,
          currentName: cur.name,
          currentStartTime: cur.startTime,
          currentEndTime: cur.endTime,
          currentIsActive: cur.isActive,
        };
      },
      execute: async (tenant, args, ipAddress): Promise<McpToolExecutionResult> => {
        const orgId = this.resolveVerifiedOrganizationId(tenant);
        const { templateId, ...payload } = args as z.infer<
          typeof updateShiftTemplateMcpSchema
        >;
        const before = await this.prismaService.raw.shiftTemplate.findFirst({
          where: { id: templateId, organizationId: orgId },
        });
        if (!before) {
          throw new NotFoundException(`Shift template "${templateId}" not found.`);
        }
        const beforeSnapshot = {
          shiftTemplate: {
            id: before.id,
            name: before.name,
            description: before.description,
            startTime: before.startTime,
            endTime: before.endTime,
            breakMinutes: before.breakMinutes,
            crossesMidnight: before.crossesMidnight,
            colorHex: before.colorHex,
            locationId: before.locationId,
            departmentId: before.departmentId,
            teamId: before.teamId,
            workCenterId: before.workCenterId,
            requiredSkills: before.requiredSkills,
            isActive: before.isActive,
          },
        };
        const updated = await this.shiftSchedulingService.updateShiftTemplate(
          tenant,
          templateId,
          payload,
          ipAddress,
        );
        return {
          targetEntityType: "ShiftTemplate",
          targetEntityId: updated.id,
          targetEntityIds: [updated.id],
          rollbackStrategy: "RESTORE_SHIFT_TEMPLATE",
          beforeSnapshot,
          afterSnapshot: {
            shiftTemplate: {
              id: updated.id,
              name: updated.name,
              startTime: updated.startTime,
              endTime: updated.endTime,
              isActive: updated.isActive,
            },
          },
          resultSummary: updated as unknown as Record<string, unknown>,
        };
      },
    });
  }

  private captureWorkItemReviewSnapshot(item: {
    id: string;
    status: WorkItemStatus;
    staffShiftId: string | null;
    startedAt: Date | null;
    completedAt: Date | null;
    completionOutcome: WorkItemOutcome | null;
    completionNotes: string | null;
    submittedForReviewAt: Date | null;
    submittedByStaffId: string | null;
    reviewedByUserId: string | null;
    reviewedAt: Date | null;
    reviewDecision: WorkItemReviewDecision | null;
    reviewNote: string | null;
    reworkCount: number;
  }) {
    return {
      id: item.id,
      status: item.status,
      staffShiftId: item.staffShiftId,
      startedAt: item.startedAt?.toISOString() ?? null,
      completedAt: item.completedAt?.toISOString() ?? null,
      completionOutcome: item.completionOutcome,
      completionNotes: item.completionNotes,
      submittedForReviewAt: item.submittedForReviewAt?.toISOString() ?? null,
      submittedByStaffId: item.submittedByStaffId,
      reviewedByUserId: item.reviewedByUserId,
      reviewedAt: item.reviewedAt?.toISOString() ?? null,
      reviewDecision: item.reviewDecision,
      reviewNote: item.reviewNote,
      reworkCount: item.reworkCount,
    };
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

    if (strategy === "RESTORE_WORK_ITEM_STATUS") {
      const snap = params.beforeSnapshot?.workItem as
        | ReturnType<McpToolsService["captureWorkItemReviewSnapshot"]>
        | undefined;
      if (!snap) {
        throw new BadRequestException(
          "Missing beforeSnapshot.workItem for rollback.",
        );
      }
      const cur = await tx.workItem.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target work item no longer exists.");
      }
      const restored = await tx.workItem.update({
        where: { id: snap.id },
        data: {
          status: snap.status,
          staffShiftId: snap.staffShiftId,
          startedAt: snap.startedAt ? new Date(snap.startedAt) : null,
          completedAt: snap.completedAt ? new Date(snap.completedAt) : null,
          completionOutcome: snap.completionOutcome,
          completionNotes: snap.completionNotes,
          submittedForReviewAt: snap.submittedForReviewAt
            ? new Date(snap.submittedForReviewAt)
            : null,
          submittedByStaffId: snap.submittedByStaffId,
          reviewedByUserId: snap.reviewedByUserId,
          reviewedAt: snap.reviewedAt ? new Date(snap.reviewedAt) : null,
          reviewDecision: snap.reviewDecision,
          reviewNote: snap.reviewNote,
          reworkCount: snap.reworkCount,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredWorkItemId: restored.id,
        restoredStatus: restored.status,
      };
    }

    if (strategy === "RESTORE_ATTENDANCE_APPROVAL") {
      const snap = params.beforeSnapshot?.attendance as
        | {
            id: string;
            approvalStatus: AttendanceApprovalStatus;
            approvedOvertimeMinutes: number | null;
            reviewedByUserId: string | null;
            reviewedAt: string | null;
            reviewNote: string | null;
          }
        | undefined;
      if (!snap) {
        throw new BadRequestException(
          "Missing beforeSnapshot.attendance for rollback.",
        );
      }
      const cur = await tx.staffAttendanceLog.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target attendance log no longer exists.");
      }
      if (cur.timesheetPeriodId) {
        const locked = await tx.timesheetPeriod.findFirst({
          where: {
            id: cur.timesheetPeriodId,
            organizationId: params.organizationId,
            status: TimesheetPeriodStatus.LOCKED,
          },
        });
        if (locked && !params.force) {
          throw new ConflictException(
            "Cannot undo attendance approval inside a LOCKED timesheet period.",
          );
        }
      }
      const restored = await tx.staffAttendanceLog.update({
        where: { id: snap.id },
        data: {
          approvalStatus: snap.approvalStatus,
          approvedOvertimeMinutes: snap.approvedOvertimeMinutes,
          reviewedByUserId: snap.reviewedByUserId,
          reviewedAt: snap.reviewedAt ? new Date(snap.reviewedAt) : null,
          reviewNote: snap.reviewNote,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredAttendanceId: restored.id,
        restoredApprovalStatus: restored.approvalStatus,
      };
    }

    if (strategy === "RESTORE_SHIFT_HANDOVER_STATUS") {
      const snap = params.beforeSnapshot?.handover as
        | {
            id: string;
            status: ShiftHandoverStatus;
            acknowledgedByUserId: string | null;
            acknowledgedByStaffId: string | null;
            acknowledgedAt: string | null;
            acknowledgmentNote: string | null;
          }
        | undefined;
      if (!snap) {
        throw new BadRequestException(
          "Missing beforeSnapshot.handover for rollback.",
        );
      }
      const restored = await tx.shiftHandover.update({
        where: { id: snap.id },
        data: {
          status: snap.status,
          acknowledgedByUserId: snap.acknowledgedByUserId,
          acknowledgedByStaffId: snap.acknowledgedByStaffId,
          acknowledgedAt: snap.acknowledgedAt
            ? new Date(snap.acknowledgedAt)
            : null,
          acknowledgmentNote: snap.acknowledgmentNote,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredHandoverId: restored.id,
        restoredStatus: restored.status,
      };
    }

    if (strategy === "RESTORE_TIMESHEET_PERIOD_STATUS") {
      const snap = params.beforeSnapshot?.period as
        | {
            id: string;
            status: TimesheetPeriodStatus;
            approvedByUserId: string | null;
            approvedAt: string | null;
            lockedByUserId: string | null;
            lockedAt: string | null;
          }
        | undefined;
      if (!snap) {
        throw new BadRequestException(
          "Missing beforeSnapshot.period for rollback.",
        );
      }
      const restored = await tx.timesheetPeriod.update({
        where: { id: snap.id },
        data: {
          status: snap.status,
          approvedByUserId: snap.approvedByUserId,
          approvedAt: snap.approvedAt ? new Date(snap.approvedAt) : null,
          lockedByUserId: snap.lockedByUserId,
          lockedAt: snap.lockedAt ? new Date(snap.lockedAt) : null,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredPeriodId: restored.id,
        restoredStatus: restored.status,
      };
    }

    if (strategy === "CANCEL_CREATED_TRANSFER_REQUEST") {
      const snap = params.afterSnapshot?.request as
        | { id: string; requestNumber?: string }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException(
          "Missing afterSnapshot.request.id for rollback.",
        );
      }
      const cur = await tx.stockTransferRequest.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target transfer request no longer exists.");
      }
      if (
        !params.force &&
        cur.status !== StockTransferRequestStatus.DRAFT &&
        cur.status !== StockTransferRequestStatus.SUBMITTED &&
        cur.status !== StockTransferRequestStatus.CANCELLED
      ) {
        throw new ConflictException(
          `Cannot undo created transfer request ${cur.requestNumber}: already in status ${cur.status}.`,
        );
      }
      if (cur.status !== StockTransferRequestStatus.CANCELLED) {
        await tx.stockTransferRequest.update({
          where: { id: cur.id },
          data: {
            status: StockTransferRequestStatus.CANCELLED,
            cancelledByUserId: this.auditActorUserId(tenant),
            cancelledAt: new Date(),
            cancellationReason:
              params.reason?.trim() || `Undone MCP action ${params.actionId}`,
          },
        });
      }
      return {
        rollbackStrategy: strategy,
        cancelledRequestId: cur.id,
        status: StockTransferRequestStatus.CANCELLED,
      };
    }

    if (strategy === "REVERT_SUBMITTED_TRANSFER_REQUEST") {
      const snap = params.beforeSnapshot?.request as
        | {
            id: string;
            status: StockTransferRequestStatus;
            submittedAt: string | null;
            submittedByUserId: string | null;
          }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException(
          "Missing beforeSnapshot.request for rollback.",
        );
      }
      const cur = await tx.stockTransferRequest.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target transfer request no longer exists.");
      }
      if (
        !params.force &&
        cur.status !== StockTransferRequestStatus.SUBMITTED
      ) {
        throw new ConflictException(
          `Cannot revert submitted transfer request ${cur.requestNumber}: already in status ${cur.status}.`,
        );
      }
      const restored = await tx.stockTransferRequest.update({
        where: { id: cur.id },
        data: {
          status: snap.status,
          submittedAt: snap.submittedAt ? new Date(snap.submittedAt) : null,
          submittedByUserId: snap.submittedByUserId,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredRequestId: restored.id,
        restoredStatus: restored.status,
      };
    }

    if (strategy === "ARCHIVE_CREATED_ITEM") {
      const snap = params.afterSnapshot?.item as
        | { id: string; sku?: string }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException("Missing afterSnapshot.item.id for rollback.");
      }
      const cur = await tx.item.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target catalog item no longer exists.");
      }
      if (cur.status !== ItemStatus.ARCHIVED) {
        await tx.item.update({
          where: { id: cur.id },
          data: {
            status: ItemStatus.ARCHIVED,
            archivedAt: new Date(),
            updatedByUserId: tenant.userId,
          },
        });
      }
      return {
        rollbackStrategy: strategy,
        archivedItemId: cur.id,
        status: ItemStatus.ARCHIVED,
      };
    }

    if (strategy === "RESTORE_ITEM_FIELDS") {
      const snap = params.beforeSnapshot?.item as
        | {
            id: string;
            sku: string;
            name: string;
            description: string | null;
            status: ItemStatus;
            unitOfMeasure: string;
            currency: string;
            salePriceCents: number;
            costPriceCents: number;
            trackInventory: boolean;
            allowNegativeStock: boolean;
            reorderPoint: number | null;
            tags: string[];
          }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException("Missing beforeSnapshot.item for rollback.");
      }
      const cur = await tx.item.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target catalog item no longer exists.");
      }
      const restored = await tx.item.update({
        where: { id: cur.id },
        data: {
          sku: snap.sku,
          name: snap.name,
          description: snap.description,
          status: snap.status,
          unitOfMeasure: snap.unitOfMeasure,
          currency: snap.currency,
          salePriceCents: snap.salePriceCents,
          costPriceCents: snap.costPriceCents,
          trackInventory: snap.trackInventory,
          allowNegativeStock: snap.allowNegativeStock,
          reorderPoint: snap.reorderPoint,
          tags: snap.tags,
          version: cur.version + 1,
          updatedByUserId: tenant.userId,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredItemId: restored.id,
        restoredVersion: restored.version,
        restoredStatus: restored.status,
      };
    }

    if (strategy === "REVERT_STOCK_ADJUSTMENT") {
      const snap = params.beforeSnapshot?.adjustment as
        | {
            itemId: string;
            locationId: string;
            appliedDelta: number;
          }
        | undefined;
      if (!snap?.itemId || !snap?.locationId || !snap?.appliedDelta) {
        throw new BadRequestException(
          "Missing beforeSnapshot.adjustment for rollback.",
        );
      }
      const compensatingDelta = -snap.appliedDelta;
      const [item, balance] = await Promise.all([
        tx.item.findFirst({
          where: { id: snap.itemId, organizationId: params.organizationId },
        }),
        tx.stockBalance.findUnique({
          where: {
            organizationId_itemId_locationId: {
              organizationId: params.organizationId,
              itemId: snap.itemId,
              locationId: snap.locationId,
            },
          },
        }),
      ]);
      if (!item || !balance) {
        throw new NotFoundException(
          "Target catalog item or stock balance no longer exists.",
        );
      }
      const nextQty = balance.onHandQty + compensatingDelta;
      if (nextQty < 0 && !item.allowNegativeStock && !params.force) {
        throw new ConflictException(
          `Cannot revert stock adjustment on SKU "${item.sku}": resulting stock (${nextQty}) would be negative.`,
        );
      }
      const updatedBalance = await tx.stockBalance.update({
        where: { id: balance.id },
        data: { onHandQty: nextQty },
      });
      const movement = await tx.stockMovement.create({
        data: {
          organizationId: params.organizationId,
          itemId: snap.itemId,
          locationId: snap.locationId,
          type: StockMovementType.ADJUSTMENT,
          quantityDelta: compensatingDelta,
          balanceAfter: updatedBalance.onHandQty,
          referenceType: "McpActionUndo",
          referenceId: params.actionId,
          reason:
            params.reason?.trim() || `Undone MCP action ${params.actionId}`,
          actorUserId: tenant.userId,
        },
      });
      return {
        rollbackStrategy: strategy,
        balanceId: updatedBalance.id,
        movementId: movement.id,
        compensatingDelta,
        onHandQtyAfter: updatedBalance.onHandQty,
      };
    }

    if (strategy === "CANCEL_CREATED_PURCHASE_ORDER") {
      const snap = params.afterSnapshot?.purchaseOrder as
        | { id: string; poNumber?: string }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException(
          "Missing afterSnapshot.purchaseOrder.id for rollback.",
        );
      }
      const cur = await tx.purchaseOrder.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
        include: { lines: true },
      });
      if (!cur) {
        throw new NotFoundException("Target purchase order no longer exists.");
      }
      if (
        !params.force &&
        (cur.status !== PurchaseOrderStatus.DRAFT &&
          cur.status !== PurchaseOrderStatus.SUBMITTED ||
          cur.lines.some((l) => l.receivedQty > 0))
      ) {
        throw new ConflictException(
          `Cannot undo created PO ${cur.poNumber}: already in status ${cur.status} or has receipts.`,
        );
      }
      if (cur.status !== PurchaseOrderStatus.CANCELLED) {
        await tx.purchaseOrder.update({
          where: { id: cur.id },
          data: {
            status: PurchaseOrderStatus.CANCELLED,
            cancelledAt: new Date(),
            updatedByUserId: tenant.userId,
          },
        });
      }
      return {
        rollbackStrategy: strategy,
        cancelledPoId: cur.id,
        status: PurchaseOrderStatus.CANCELLED,
      };
    }

    if (strategy === "REVERT_SUBMITTED_PURCHASE_ORDER") {
      const snap = params.beforeSnapshot?.purchaseOrder as
        | {
            id: string;
            status: PurchaseOrderStatus;
            submittedAt: string | null;
            submittedByUserId: string | null;
          }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException(
          "Missing beforeSnapshot.purchaseOrder for rollback.",
        );
      }
      const cur = await tx.purchaseOrder.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
        include: { goodsReceipts: { select: { id: true } } },
      });
      if (!cur) {
        throw new NotFoundException("Target purchase order no longer exists.");
      }
      if (
        !params.force &&
        (cur.status !== PurchaseOrderStatus.SUBMITTED ||
          cur.goodsReceipts.length > 0)
      ) {
        throw new ConflictException(
          `Cannot revert PO ${cur.poNumber} back to DRAFT: status is ${cur.status} with ${cur.goodsReceipts.length} goods receipt(s).`,
        );
      }
      const restored = await tx.purchaseOrder.update({
        where: { id: cur.id },
        data: {
          status: snap.status,
          submittedAt: snap.submittedAt ? new Date(snap.submittedAt) : null,
          submittedByUserId: snap.submittedByUserId,
          updatedByUserId: tenant.userId,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredPoId: restored.id,
        restoredStatus: restored.status,
      };
    }

    if (strategy === "ARCHIVE_CREATED_LOCATION") {
      const snap = params.afterSnapshot?.location as
        | { id: string }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException("Missing afterSnapshot.location.id for rollback.");
      }
      const cur = await tx.location.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target location no longer exists.");
      }
      if (cur.status !== LocationStatus.ARCHIVED) {
        await tx.location.update({
          where: { id: cur.id },
          data: {
            status: LocationStatus.ARCHIVED,
            archivedAt: new Date(),
          },
        });
      }
      return {
        rollbackStrategy: strategy,
        archivedLocationId: cur.id,
        status: LocationStatus.ARCHIVED,
      };
    }

    if (strategy === "ARCHIVE_CREATED_STAFF") {
      const snap = params.afterSnapshot?.staff as
        | { id: string }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException("Missing afterSnapshot.staff.id for rollback.");
      }
      const cur = await tx.staffProfile.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target staff profile no longer exists.");
      }
      if (cur.status !== StaffStatus.OFFBOARDED) {
        await tx.staffProfile.update({
          where: { id: cur.id },
          data: {
            status: StaffStatus.OFFBOARDED,
            offboardedAt: new Date(),
          },
        });
      }
      return {
        rollbackStrategy: strategy,
        offboardedStaffId: cur.id,
        status: StaffStatus.OFFBOARDED,
      };
    }

    if (strategy === "RESTORE_ORGANIZATION_SETTINGS") {
      const snap = params.beforeSnapshot?.settings as
        | {
            companyLegalName: string | null;
            defaultCurrency: string;
            timezone: string;
            fiscalYearStartMonth: number;
          }
        | undefined;
      if (!snap) {
        throw new BadRequestException("Missing beforeSnapshot.settings for rollback.");
      }
      const cur = await tx.organizationSettings.findFirst({
        where: { organizationId: params.organizationId },
      });
      if (cur) {
        await tx.organizationSettings.update({
          where: { id: cur.id },
          data: {
            companyLegalName: snap.companyLegalName,
            defaultCurrency: snap.defaultCurrency,
            timezone: snap.timezone,
            fiscalYearStartMonth: snap.fiscalYearStartMonth,
          },
        });
      }
      return {
        rollbackStrategy: strategy,
        restoredSettings: snap,
      };
    }

    if (strategy === "CANCEL_CREATED_WORK_ITEM") {
      const snap = params.afterSnapshot?.workItem as { id: string } | undefined;
      if (!snap?.id) {
        throw new BadRequestException("Missing afterSnapshot.workItem.id for rollback.");
      }
      const cur = await tx.workItem.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target work item no longer exists.");
      }
      if (cur.status !== WorkItemStatus.CANCELLED) {
        await tx.workItem.update({
          where: { id: cur.id },
          data: {
            status: WorkItemStatus.CANCELLED,
            cancelledAt: new Date(),
            completionOutcome: WorkItemOutcome.CANCELLED,
          },
        });
      }
      return {
        rollbackStrategy: strategy,
        cancelledWorkItemId: cur.id,
        status: WorkItemStatus.CANCELLED,
      };
    }

    if (strategy === "RESTORE_WORK_ITEM_FIELDS") {
      const snap = params.beforeSnapshot?.workItem as
        | {
            id: string;
            title: string;
            description: string | null;
            priority: WorkItemPriority;
            locationId: string | null;
            departmentId: string | null;
            teamId: string | null;
            staffShiftId: string | null;
            workCenterId: string | null;
            requiredSkills: string[];
            tags: string[];
            estimatedMinutes: number;
            scheduledStartAt: string | null;
            scheduledEndAt: string | null;
            dueAt: string | null;
          }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException("Missing beforeSnapshot.workItem for rollback.");
      }
      const cur = await tx.workItem.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target work item no longer exists.");
      }
      const restored = await tx.workItem.update({
        where: { id: cur.id },
        data: {
          title: snap.title,
          description: snap.description,
          priority: snap.priority,
          locationId: snap.locationId,
          departmentId: snap.departmentId,
          teamId: snap.teamId,
          staffShiftId: snap.staffShiftId,
          workCenterId: snap.workCenterId,
          requiredSkills: snap.requiredSkills,
          tags: snap.tags,
          estimatedMinutes: snap.estimatedMinutes,
          scheduledStartAt: snap.scheduledStartAt
            ? new Date(snap.scheduledStartAt)
            : null,
          scheduledEndAt: snap.scheduledEndAt
            ? new Date(snap.scheduledEndAt)
            : null,
          dueAt: snap.dueAt ? new Date(snap.dueAt) : null,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredWorkItemId: restored.id,
      };
    }

    if (strategy === "RESTORE_WORK_ITEM_ASSIGNMENT") {
      const snap = params.beforeSnapshot?.workItem as
        | {
            id: string;
            assignedStaffId: string | null;
            departmentId: string | null;
            teamId: string | null;
            staffShiftId: string | null;
          }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException("Missing beforeSnapshot.workItem for rollback.");
      }
      const cur = await tx.workItem.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target work item no longer exists.");
      }
      const restored = await tx.workItem.update({
        where: { id: cur.id },
        data: {
          assignedStaffId: snap.assignedStaffId,
          departmentId: snap.departmentId,
          teamId: snap.teamId,
          staffShiftId: snap.staffShiftId,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredWorkItemId: restored.id,
        assignedStaffId: restored.assignedStaffId,
        staffShiftId: restored.staffShiftId,
      };
    }

    if (strategy === "RESTORE_WORK_ITEM_STATUS") {
      const snap = params.beforeSnapshot?.workItem as
        | {
            id: string;
            status: WorkItemStatus;
            blockedReason: string | null;
            completionNotes: string | null;
            completionOutcome: WorkItemOutcome | null;
            startedAt: string | null;
            completedAt: string | null;
            cancelledAt: string | null;
          }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException("Missing beforeSnapshot.workItem for rollback.");
      }
      const cur = await tx.workItem.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target work item no longer exists.");
      }
      const restored = await tx.workItem.update({
        where: { id: cur.id },
        data: {
          status: snap.status,
          blockedReason: snap.blockedReason,
          completionNotes: snap.completionNotes,
          completionOutcome: snap.completionOutcome,
          startedAt: snap.startedAt ? new Date(snap.startedAt) : null,
          completedAt: snap.completedAt ? new Date(snap.completedAt) : null,
          cancelledAt: snap.cancelledAt ? new Date(snap.cancelledAt) : null,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredWorkItemId: restored.id,
        restoredStatus: restored.status,
      };
    }

    if (strategy === "DEACTIVATE_CREATED_SHIFT_TEMPLATE") {
      const snap = params.afterSnapshot?.shiftTemplate as
        | { id: string }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException(
          "Missing afterSnapshot.shiftTemplate.id for rollback.",
        );
      }
      const cur = await tx.shiftTemplate.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target shift template no longer exists.");
      }
      if (cur.isActive) {
        await tx.shiftTemplate.update({
          where: { id: cur.id },
          data: { isActive: false, updatedByUserId: tenant.userId },
        });
      }
      return {
        rollbackStrategy: strategy,
        deactivatedTemplateId: cur.id,
        isActive: false,
      };
    }

    if (strategy === "RESTORE_SHIFT_TEMPLATE") {
      const snap = params.beforeSnapshot?.shiftTemplate as
        | {
            id: string;
            name: string;
            description: string | null;
            startTime: string;
            endTime: string;
            breakMinutes: number;
            crossesMidnight: boolean;
            colorHex: string | null;
            locationId: string | null;
            departmentId: string | null;
            teamId: string | null;
            workCenterId: string | null;
            requiredSkills: string[];
            isActive: boolean;
          }
        | undefined;
      if (!snap?.id) {
        throw new BadRequestException(
          "Missing beforeSnapshot.shiftTemplate for rollback.",
        );
      }
      const cur = await tx.shiftTemplate.findFirst({
        where: { id: snap.id, organizationId: params.organizationId },
      });
      if (!cur) {
        throw new NotFoundException("Target shift template no longer exists.");
      }
      const restored = await tx.shiftTemplate.update({
        where: { id: cur.id },
        data: {
          name: snap.name,
          description: snap.description,
          startTime: snap.startTime,
          endTime: snap.endTime,
          breakMinutes: snap.breakMinutes,
          crossesMidnight: snap.crossesMidnight,
          colorHex: snap.colorHex,
          locationId: snap.locationId,
          departmentId: snap.departmentId,
          teamId: snap.teamId,
          workCenterId: snap.workCenterId,
          requiredSkills: snap.requiredSkills,
          isActive: snap.isActive,
          updatedByUserId: tenant.userId,
        },
      });
      return {
        rollbackStrategy: strategy,
        restoredTemplateId: restored.id,
        isActive: restored.isActive,
      };
    }

    throw new BadRequestException(
      `Unsupported MCP rollback strategy "${strategy}".`,
    );
  }
}
