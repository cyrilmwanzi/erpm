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
  AttendanceLogStatus,
  NotificationSeverity,
  OrganizationContext,
  Prisma,
  ProductionBatchStatus,
  ProductionOperationStatus,
  StaffJobStatus,
  StaffNotificationCategory,
  StaffStatus,
  WorkItemDependencyType,
  WorkItemOutcome,
  WorkItemPriority,
  WorkItemReviewDecision,
  WorkItemSourceType,
  WorkItemStatus,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import { PrismaService } from "../database/prisma.service.js";
import { StaffNotificationsService } from "../notifications/staff-notifications.service.js";
import { TemporalService } from "../temporal/temporal.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import {
  computeTimeLogCosts,
  recalculateBatchCosting,
} from "../production/production-costing.utils.js";
import { syncBatchTaskFromWorkItemUpdateTx } from "../production/production-tasks-sync.utils.js";

export interface WorkItemChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface CreateWorkItemInput {
  itemNumber?: string;
  title: string;
  description?: string | null;
  sourceType?: WorkItemSourceType;
  priority?: WorkItemPriority;
  locationId?: string | null;
  departmentId?: string | null;
  teamId?: string | null;
  assignedStaffId?: string | null;
  staffShiftId?: string | null;
  workCenterId?: string | null;
  productionBatchId?: string | null;
  productionOperationId?: string | null;
  staffJobId?: string | null;
  fulfillmentId?: string | null;
  orderId?: string | null;
  parentWorkItemId?: string | null;
  requiredSkills?: string[];
  tags?: string[];
  checklist?: WorkItemChecklistItem[] | null;
  estimatedMinutes?: number;
  scheduledStartAt?: string | null;
  scheduledEndAt?: string | null;
  dueAt?: string | null;
  dependsOnWorkItemIds?: string[];
  metadata?: Record<string, unknown> | null;
}

export interface UpdateWorkItemInput {
  title?: string;
  description?: string | null;
  priority?: WorkItemPriority;
  locationId?: string | null;
  departmentId?: string | null;
  teamId?: string | null;
  staffShiftId?: string | null;
  workCenterId?: string | null;
  requiredSkills?: string[];
  tags?: string[];
  checklist?: WorkItemChecklistItem[] | null;
  estimatedMinutes?: number;
  scheduledStartAt?: string | null;
  scheduledEndAt?: string | null;
  dueAt?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AssignWorkItemInput {
  assignedStaffId?: string | null;
  departmentId?: string | null;
  teamId?: string | null;
  staffShiftId?: string | null;
  strictSkillCheck?: boolean;
}

export interface UpdateWorkItemStatusInput {
  status: WorkItemStatus;
  blockedReason?: string | null;
  completionNotes?: string | null;
  completionOutcome?: WorkItemOutcome | null;
  syncLinkedEntity?: boolean;
}

export interface SubmitWorkItemReviewInput {
  staffId?: string;
  completionNotes?: string | null;
  waiveChecklist?: boolean;
}

export interface ReviewWorkItemInput {
  decision: "APPROVE" | "REJECT";
  note?: string | null;
  targetStatus?: "IN_PROGRESS" | "TODO";
  completionOutcome?: WorkItemOutcome | null;
  syncLinkedEntity?: boolean;
}

export interface SyncFromProductionOperationInput {
  assignedStaffId?: string | null;
  staffShiftId?: string | null;
  priority?: WorkItemPriority;
  dueAt?: string | null;
  requiredSkills?: string[];
}

export interface SyncFromStaffJobInput {
  priority?: WorkItemPriority;
  estimatedMinutes?: number;
  staffShiftId?: string | null;
}

export interface StartWorkItemTimerInput {
  staffId?: string;
  startedAt?: string;
  notes?: string | null;
}

export interface StopWorkItemTimerInput {
  endedAt?: string;
  notes?: string | null;
  syncToProductionTimeLog?: boolean;
  logType?: "SETUP" | "RUN" | "REWORK";
}

export interface LogWorkItemTimeInput {
  staffId?: string;
  startedAt?: string;
  endedAt?: string;
  durationMinutes: number;
  notes?: string | null;
  syncToProductionTimeLog?: boolean;
  logType?: "SETUP" | "RUN" | "REWORK";
}

export interface AddWorkItemCommentInput {
  body: string;
}

export interface ListWorkItemsQuery {
  sourceType?: WorkItemSourceType;
  status?: WorkItemStatus;
  priority?: WorkItemPriority;
  assignedStaffId?: string;
  departmentId?: string;
  teamId?: string;
  locationId?: string;
  workCenterId?: string;
  productionBatchId?: string;
  productionOperationId?: string;
  staffJobId?: string;
  fulfillmentId?: string;
  staffShiftId?: string;
  slaBreached?: boolean;
  dueBefore?: string;
  dueAfter?: string;
  search?: string;
  limit: number;
  cursor?: string;
}

function generateWorkItemNumber(): string {
  return `WI-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

function mapBatchPriorityToWorkItem(
  priority: string | null | undefined,
): WorkItemPriority {
  switch (priority) {
    case "URGENT":
      return WorkItemPriority.URGENT;
    case "HIGH":
      return WorkItemPriority.HIGH;
    case "LOW":
      return WorkItemPriority.LOW;
    default:
      return WorkItemPriority.NORMAL;
  }
}

function mapStaffJobPriorityToWorkItem(priority: number): WorkItemPriority {
  if (priority >= 3) return WorkItemPriority.URGENT;
  if (priority === 2) return WorkItemPriority.HIGH;
  return WorkItemPriority.NORMAL;
}

function mapStaffJobStatusToWorkItem(status: StaffJobStatus): WorkItemStatus {
  switch (status) {
    case StaffJobStatus.IN_PROGRESS:
      return WorkItemStatus.IN_PROGRESS;
    case StaffJobStatus.COMPLETED:
      return WorkItemStatus.DONE;
    case StaffJobStatus.CANCELLED:
      return WorkItemStatus.CANCELLED;
    default:
      return WorkItemStatus.TODO;
  }
}

function mapOperationStatusToWorkItem(
  status: ProductionOperationStatus,
): WorkItemStatus {
  switch (status) {
    case ProductionOperationStatus.READY:
      return WorkItemStatus.TODO;
    case ProductionOperationStatus.IN_PROGRESS:
      return WorkItemStatus.IN_PROGRESS;
    case ProductionOperationStatus.PAUSED:
      return WorkItemStatus.BLOCKED;
    case ProductionOperationStatus.QC_PENDING:
      return WorkItemStatus.IN_REVIEW;
    case ProductionOperationStatus.COMPLETED:
    case ProductionOperationStatus.SKIPPED:
      return WorkItemStatus.DONE;
    case ProductionOperationStatus.CANCELLED:
      return WorkItemStatus.CANCELLED;
    default:
      return WorkItemStatus.BACKLOG;
  }
}

@Injectable()
export class WorkItemsService {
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

  private async getShiftAttendancePolicyOrDefaultTx(
    db: Prisma.TransactionClient,
    organizationId: string,
  ) {
    const delegate = (db as any).shiftAttendancePolicy;
    const existing = delegate?.findUnique
      ? await delegate.findUnique({ where: { organizationId } })
      : null;
    if (existing) return existing;

    return {
      requireActiveClockInForWorkItems: false,
      requireChecklistCompletionForReview: true,
      requireManagerApprovalForWorkItems: false,
      approvalEscalationMinutes: 240,
    };
  }

  private async resolveStaffIdOptionalTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    tenant: AuthenticatedOrganization,
    explicitStaffId?: string | null,
  ): Promise<string | null> {
    if (explicitStaffId) {
      const staff = await tx.staffProfile.findFirst({
        where: { id: explicitStaffId, organizationId },
        select: { id: true },
      });
      if (!staff) throw new NotFoundException("Staff profile was not found.");
      return staff.id;
    }
    const memberStaff = await tx.staffProfile.findFirst({
      where: { organizationId, memberId: tenant.memberId },
      select: { id: true },
    });
    return memberStaff?.id ?? null;
  }

  private async assertActiveShiftClockInTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    tenant: AuthenticatedOrganization,
    explicitStaffId?: string | null,
  ) {
    const staffId = await this.resolveStaffIdOptionalTx(
      tx,
      organizationId,
      tenant,
      explicitStaffId,
    );
    if (!staffId) {
      throw new ForbiddenException({
        code: "ACTIVE_CLOCK_IN_REQUIRED",
        message:
          "Organization policy requires an active shift clock-in before executing work items.",
      });
    }

    const activeAttendance = await (
      tx as any
    ).staffAttendanceLog?.findFirst?.({
      where: {
        organizationId,
        staffId,
        status: {
          in: [AttendanceLogStatus.CLOCKED_IN, AttendanceLogStatus.ON_BREAK],
        },
      },
      orderBy: { clockInAt: "desc" },
    });

    if (!activeAttendance) {
      throw new ForbiddenException({
        code: "ACTIVE_CLOCK_IN_REQUIRED",
        message:
          "Staff member must be clocked into an active shift before executing work items or timers.",
      });
    }

    if (activeAttendance.status === AttendanceLogStatus.ON_BREAK) {
      throw new ForbiddenException({
        code: "CLOCKED_IN_NOT_ON_BREAK_REQUIRED",
        message: "Cannot work on items while on break. End break first.",
      });
    }

    return { staffId, attendance: activeAttendance };
  }

  private workItemInclude() {
    return {
      assignedStaff: {
        select: {
          id: true,
          employeeCode: true,
          displayName: true,
          jobTitle: true,
          skills: true,
        },
      },
      location: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      team: { select: { id: true, slug: true, name: true } },
      staffShift: {
        select: {
          id: true,
          shiftNumber: true,
          shiftDate: true,
          startAt: true,
          endAt: true,
        },
      },
      workCenter: { select: { id: true, code: true, name: true } },
      productionBatch: {
        select: { id: true, batchNumber: true, name: true, status: true },
      },
      productionOperation: {
        select: {
          id: true,
          sequence: true,
          operationCode: true,
          name: true,
          status: true,
        },
      },
      staffJob: {
        select: { id: true, jobNumber: true, title: true, status: true },
      },
      dependencies: {
        include: {
          dependsOnWorkItem: {
            select: { id: true, itemNumber: true, title: true, status: true },
          },
        },
      },
    };
  }

  private async assertNoDependencyCycleTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    workItemId: string,
    dependsOnWorkItemId: string,
  ) {
    if (workItemId === dependsOnWorkItemId) {
      throw new BadRequestException("A work item cannot depend on itself.");
    }

    const visited = new Set<string>([workItemId]);
    const queue = [dependsOnWorkItemId];
    let guard = 0;

    while (queue.length > 0 && guard < 200) {
      guard++;
      const current = queue.shift()!;
      if (visited.has(current)) {
        throw new BadRequestException(
          "Circular work item dependency cycle detected.",
        );
      }
      visited.add(current);
      const upstream = await tx.workItemDependency.findMany({
        where: { organizationId, workItemId: current },
        select: { dependsOnWorkItemId: true },
      });
      for (const dep of upstream) {
        queue.push(dep.dependsOnWorkItemId);
      }
    }
  }

  private async validateLinksTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    input: {
      locationId?: string | null;
      departmentId?: string | null;
      teamId?: string | null;
      assignedStaffId?: string | null;
      staffShiftId?: string | null;
      workCenterId?: string | null;
      productionBatchId?: string | null;
      productionOperationId?: string | null;
      staffJobId?: string | null;
      fulfillmentId?: string | null;
      orderId?: string | null;
      parentWorkItemId?: string | null;
    },
  ) {
    if (input.assignedStaffId) {
      const staff = await tx.staffProfile.findFirst({
        where: { id: input.assignedStaffId, organizationId },
        select: { id: true, status: true },
      });
      if (!staff) throw new NotFoundException("Assigned staff profile was not found.");
      if (staff.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException("Cannot assign work item to offboarded staff.");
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
    if (input.staffShiftId) {
      const shift = await tx.staffShift.findFirst({
        where: { id: input.staffShiftId, organizationId },
        select: { id: true },
      });
      if (!shift) throw new NotFoundException("Staff shift was not found.");
    }
    if (input.workCenterId) {
      const wc = await tx.workCenter.findFirst({
        where: { id: input.workCenterId, organizationId },
        select: { id: true },
      });
      if (!wc) throw new NotFoundException("Work center was not found.");
    }
    if (input.productionBatchId) {
      const batch = await tx.productionBatch.findFirst({
        where: { id: input.productionBatchId, organizationId },
        select: { id: true },
      });
      if (!batch) throw new NotFoundException("Production batch was not found.");
    }
    if (input.productionOperationId) {
      const op = await tx.productionOperation.findFirst({
        where: { id: input.productionOperationId, organizationId },
        select: { id: true },
      });
      if (!op) throw new NotFoundException("Production operation was not found.");
    }
    if (input.staffJobId) {
      const job = await tx.staffJob.findFirst({
        where: { id: input.staffJobId, organizationId },
        select: { id: true },
      });
      if (!job) throw new NotFoundException("Staff job was not found.");
    }
    if (input.fulfillmentId) {
      const ful = await tx.orderFulfillment.findFirst({
        where: { id: input.fulfillmentId, organizationId },
        select: { id: true },
      });
      if (!ful) throw new NotFoundException("Order fulfillment was not found.");
    }
    if (input.orderId) {
      const ord = await tx.order.findFirst({
        where: { id: input.orderId, organizationId },
        select: { id: true },
      });
      if (!ord) throw new NotFoundException("Order was not found.");
    }
    if (input.parentWorkItemId) {
      const parent = await tx.workItem.findFirst({
        where: { id: input.parentWorkItemId, organizationId },
        select: { id: true },
      });
      if (!parent) throw new NotFoundException("Parent work item was not found.");
    }
  }

  async createWorkItem(
    tenant: AuthenticatedOrganization,
    input: CreateWorkItemInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const itemNumber = (
      input.itemNumber?.trim() || generateWorkItemNumber()
    ).toUpperCase();

    const createdWorkItem = await this.prismaService.raw.$transaction(async (tx) => {
      await this.validateLinksTx(tx, organizationId, input);
      const createdByStaffId = await this.resolveStaffIdOptionalTx(
        tx,
        organizationId,
        tenant,
      );

      let sourceType = input.sourceType ?? WorkItemSourceType.GENERAL;
      if (!input.sourceType) {
        if (input.productionOperationId || input.productionBatchId) {
          sourceType = WorkItemSourceType.PRODUCTION_OPERATION;
        } else if (input.staffJobId) {
          sourceType = WorkItemSourceType.STAFF_JOB;
        } else if (input.fulfillmentId) {
          sourceType = WorkItemSourceType.DELIVERY;
        }
      }

      let locationId = input.locationId ?? null;
      let workCenterId = input.workCenterId ?? null;
      let productionBatchId = input.productionBatchId ?? null;
      let estimatedMinutes = input.estimatedMinutes ?? 0;
      let scheduledStartAt = input.scheduledStartAt
        ? new Date(input.scheduledStartAt)
        : null;
      let scheduledEndAt = input.scheduledEndAt
        ? new Date(input.scheduledEndAt)
        : null;

      if (input.productionOperationId) {
        const op = await tx.productionOperation.findFirst({
          where: { id: input.productionOperationId, organizationId },
          include: { productionBatch: { select: { id: true, locationId: true } } },
        });
        if (op) {
          productionBatchId = productionBatchId ?? op.productionBatchId;
          workCenterId = workCenterId ?? op.workCenterId;
          locationId = locationId ?? op.productionBatch.locationId;
          if (!input.estimatedMinutes) {
            estimatedMinutes = op.plannedSetupMinutes + op.plannedRunMinutes;
          }
          scheduledStartAt = scheduledStartAt ?? op.scheduledStartAt;
          scheduledEndAt = scheduledEndAt ?? op.scheduledEndAt;
        }
      }

      const workItem = await tx.workItem.create({
        data: {
          organizationId,
          itemNumber,
          title: input.title.trim(),
          description: input.description ?? null,
          sourceType,
          status: WorkItemStatus.TODO,
          priority: input.priority ?? WorkItemPriority.NORMAL,
          locationId,
          departmentId: input.departmentId ?? null,
          teamId: input.teamId ?? null,
          assignedStaffId: input.assignedStaffId ?? null,
          assignedByUserId: input.assignedStaffId ? tenant.userId : null,
          createdByStaffId,
          createdByUserId: tenant.userId,
          staffShiftId: input.staffShiftId ?? null,
          workCenterId,
          productionBatchId,
          productionOperationId: input.productionOperationId ?? null,
          staffJobId: input.staffJobId ?? null,
          fulfillmentId: input.fulfillmentId ?? null,
          orderId: input.orderId ?? null,
          parentWorkItemId: input.parentWorkItemId ?? null,
          requiredSkills: input.requiredSkills ?? [],
          tags: input.tags ?? [],
          checklist: (input.checklist ?? null) as unknown as Prisma.InputJsonValue,
          estimatedMinutes: Math.max(0, Math.floor(estimatedMinutes)),
          scheduledStartAt,
          scheduledEndAt,
          dueAt: input.dueAt ? new Date(input.dueAt) : scheduledEndAt,
          metadata: (input.metadata ?? null) as Prisma.InputJsonValue,
        },
        include: this.workItemInclude(),
      });

      if (input.dependsOnWorkItemIds && input.dependsOnWorkItemIds.length > 0) {
        for (const depId of input.dependsOnWorkItemIds) {
          const dep = await tx.workItem.findFirst({
            where: { id: depId, organizationId },
            select: { id: true },
          });
          if (!dep) {
            throw new NotFoundException(`Dependency work item "${depId}" was not found.`);
          }
          await this.assertNoDependencyCycleTx(tx, organizationId, workItem.id, dep.id);
          await tx.workItemDependency.create({
            data: {
              organizationId,
              workItemId: workItem.id,
              dependsOnWorkItemId: dep.id,
              dependencyType: WorkItemDependencyType.FINISH_TO_START,
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.created",
          resourceType: "WorkItem",
          resourceId: workItem.id,
          metadata: {
            itemNumber: workItem.itemNumber,
            sourceType: workItem.sourceType,
            assignedStaffId: workItem.assignedStaffId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.getWorkItemTx(tx, organizationId, workItem.id);
    });

    if (createdWorkItem.dueAt) {
      void this.temporalService
        ?.startWorkItemSlaWorkflow({
          organizationId,
          workItemId: createdWorkItem.id,
          title: createdWorkItem.title,
          dueAt:
            createdWorkItem.dueAt instanceof Date
              ? createdWorkItem.dueAt.toISOString()
              : String(createdWorkItem.dueAt),
          triggeredByUserId: tenant.userId,
          triggerSource: "WORK_ITEM_CREATED",
        })
        .catch(() => undefined);
    }

    return createdWorkItem;
  }

  async syncFromProductionOperation(
    tenant: AuthenticatedOrganization,
    operationId: string,
    input: SyncFromProductionOperationInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const op = await tx.productionOperation.findFirst({
        where: { id: operationId, organizationId },
        include: {
          productionBatch: true,
          workCenter: true,
        },
      });
      if (!op) {
        throw new NotFoundException("Production operation was not found.");
      }

      const existing = await tx.workItem.findFirst({
        where: { organizationId, productionOperationId: op.id },
      });

      const assignedStaffId =
        input.assignedStaffId !== undefined
          ? input.assignedStaffId
          : existing?.assignedStaffId ?? op.assignedStaffId ?? null;

      if (assignedStaffId) {
        const st = await tx.staffProfile.findFirst({
          where: { id: assignedStaffId, organizationId },
        });
        if (!st) throw new NotFoundException("Assigned staff profile was not found.");
      }

      const estimatedMinutes = Math.max(
        0,
        op.plannedSetupMinutes + op.plannedRunMinutes,
      );
      const mappedStatus = mapOperationStatusToWorkItem(op.status);
      const priority =
        input.priority ?? mapBatchPriorityToWorkItem(op.productionBatch.priority);

      if (existing) {
        const updated = await tx.workItem.update({
          where: { id: existing.id },
          data: {
            title: `${op.productionBatch.batchNumber} / ${op.operationCode}: ${op.name}`,
            assignedStaffId,
            staffShiftId: input.staffShiftId ?? existing.staffShiftId,
            priority,
            status: mappedStatus,
            estimatedMinutes,
            scheduledStartAt: op.scheduledStartAt,
            scheduledEndAt: op.scheduledEndAt,
            dueAt: input.dueAt
              ? new Date(input.dueAt)
              : existing.dueAt ?? op.scheduledEndAt,
            ...(input.requiredSkills
              ? { requiredSkills: input.requiredSkills }
              : {}),
            startedAt: existing.startedAt ?? op.startedAt,
            completedAt: existing.completedAt ?? op.completedAt,
          },
        });
        return this.getWorkItemTx(tx, organizationId, updated.id);
      }

      const created = await tx.workItem.create({
        data: {
          organizationId,
          itemNumber: generateWorkItemNumber(),
          title: `${op.productionBatch.batchNumber} / ${op.operationCode}: ${op.name}`,
          description: op.instructions ?? null,
          sourceType: WorkItemSourceType.PRODUCTION_OPERATION,
          status: mappedStatus,
          priority,
          locationId: op.productionBatch.locationId,
          assignedStaffId,
          assignedByUserId: assignedStaffId ? tenant.userId : null,
          createdByUserId: tenant.userId,
          staffShiftId: input.staffShiftId ?? null,
          workCenterId: op.workCenterId,
          productionBatchId: op.productionBatchId,
          productionOperationId: op.id,
          requiredSkills: input.requiredSkills ?? [],
          estimatedMinutes,
          scheduledStartAt: op.scheduledStartAt,
          scheduledEndAt: op.scheduledEndAt,
          dueAt: input.dueAt ? new Date(input.dueAt) : op.scheduledEndAt,
          startedAt: op.startedAt,
          completedAt: op.completedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.synced_from_operation",
          resourceType: "WorkItem",
          resourceId: created.id,
          metadata: {
            productionOperationId: op.id,
            productionBatchId: op.productionBatchId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.getWorkItemTx(tx, organizationId, created.id);
    });
  }

  async syncFromStaffJob(
    tenant: AuthenticatedOrganization,
    staffJobId: string,
    input: SyncFromStaffJobInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const job = await tx.staffJob.findFirst({
        where: { id: staffJobId, organizationId },
        include: {
          fulfillment: { select: { id: true, locationId: true } },
        },
      });
      if (!job) {
        throw new NotFoundException("Staff job was not found.");
      }

      const existing = await tx.workItem.findFirst({
        where: { organizationId, staffJobId: job.id },
      });

      const mappedStatus = mapStaffJobStatusToWorkItem(job.status);
      const priority =
        input.priority ?? mapStaffJobPriorityToWorkItem(job.priority);

      if (existing) {
        const updated = await tx.workItem.update({
          where: { id: existing.id },
          data: {
            title: job.title,
            description: job.instructions,
            status: mappedStatus,
            priority,
            assignedStaffId: job.assignedStaffId,
            departmentId: job.assignedDepartmentId,
            teamId: job.assignedTeamId,
            staffShiftId: input.staffShiftId ?? existing.staffShiftId,
            dueAt: job.targetDueAt,
            startedAt: job.startedAt,
            completedAt: job.completedAt,
            cancelledAt: job.cancelledAt,
            ...(input.estimatedMinutes !== undefined
              ? { estimatedMinutes: input.estimatedMinutes }
              : {}),
          },
        });
        return this.getWorkItemTx(tx, organizationId, updated.id);
      }

      const created = await tx.workItem.create({
        data: {
          organizationId,
          itemNumber: generateWorkItemNumber(),
          title: job.title,
          description: job.instructions,
          sourceType: WorkItemSourceType.STAFF_JOB,
          status: mappedStatus,
          priority,
          locationId: job.fulfillment.locationId,
          departmentId: job.assignedDepartmentId,
          teamId: job.assignedTeamId,
          assignedStaffId: job.assignedStaffId,
          assignedByUserId: job.assignedStaffId ? tenant.userId : null,
          createdByUserId: tenant.userId,
          staffShiftId: input.staffShiftId ?? null,
          staffJobId: job.id,
          fulfillmentId: job.fulfillmentId,
          orderId: job.orderId,
          estimatedMinutes: input.estimatedMinutes ?? 60,
          dueAt: job.targetDueAt,
          startedAt: job.startedAt,
          completedAt: job.completedAt,
          cancelledAt: job.cancelledAt,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.synced_from_staff_job",
          resourceType: "WorkItem",
          resourceId: created.id,
          metadata: { staffJobId: job.id } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.getWorkItemTx(tx, organizationId, created.id);
    });
  }

  private async getWorkItemTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    workItemId: string,
  ) {
    const item = await tx.workItem.findFirst({
      where: { id: workItemId, organizationId },
      include: {
        ...this.workItemInclude(),
        blockingFor: {
          include: {
            workItem: {
              select: { id: true, itemNumber: true, title: true, status: true },
            },
          },
        },
        subItems: {
          select: {
            id: true,
            itemNumber: true,
            title: true,
            status: true,
            priority: true,
            assignedStaffId: true,
          },
        },
        timeEntries: {
          include: {
            staff: { select: { id: true, displayName: true, employeeCode: true } },
          },
          orderBy: { startedAt: "desc" },
        },
        comments: {
          include: {
            authorStaff: { select: { id: true, displayName: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!item) {
      throw new NotFoundException("Work item was not found.");
    }
    return item;
  }

  async getWorkItem(tenant: AuthenticatedOrganization, workItemId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.getWorkItemTx(
      this.prismaService.scoped as unknown as Prisma.TransactionClient,
      organizationId,
      workItemId,
    );
  }

  async listWorkItems(
    tenant: AuthenticatedOrganization,
    query: ListWorkItemsQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const search = query.search?.trim();

    const rows = await this.prismaService.scoped.workItem.findMany({
      where: {
        organizationId,
        ...(query.sourceType ? { sourceType: query.sourceType } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.priority ? { priority: query.priority } : {}),
        ...(query.assignedStaffId
          ? { assignedStaffId: query.assignedStaffId }
          : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        ...(query.teamId ? { teamId: query.teamId } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
        ...(query.productionBatchId
          ? { productionBatchId: query.productionBatchId }
          : {}),
        ...(query.productionOperationId
          ? { productionOperationId: query.productionOperationId }
          : {}),
        ...(query.staffJobId ? { staffJobId: query.staffJobId } : {}),
        ...(query.fulfillmentId ? { fulfillmentId: query.fulfillmentId } : {}),
        ...(query.staffShiftId ? { staffShiftId: query.staffShiftId } : {}),
        ...(query.slaBreached !== undefined
          ? { slaBreached: query.slaBreached }
          : {}),
        ...(query.dueBefore || query.dueAfter
          ? {
              dueAt: {
                ...(query.dueAfter ? { gte: new Date(query.dueAfter) } : {}),
                ...(query.dueBefore ? { lte: new Date(query.dueBefore) } : {}),
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { itemNumber: { contains: search, mode: "insensitive" } },
                { title: { contains: search, mode: "insensitive" } },
                { description: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: this.workItemInclude(),
      orderBy: [{ priority: "desc" }, { dueAt: "asc" }, { createdAt: "desc" }],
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

  async getMyWorkQueue(
    tenant: AuthenticatedOrganization,
    query: { status?: WorkItemStatus; limit?: number },
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const staff = await this.prismaService.scoped.staffProfile.findFirst({
      where: { organizationId, memberId: tenant.memberId },
      select: { id: true, displayName: true },
    });
    if (!staff) {
      return { staffId: null, items: [] };
    }

    const items = await this.prismaService.scoped.workItem.findMany({
      where: {
        organizationId,
        assignedStaffId: staff.id,
        status: query.status
          ? query.status
          : {
              in: [
                WorkItemStatus.IN_PROGRESS,
                WorkItemStatus.TODO,
                WorkItemStatus.BLOCKED,
                WorkItemStatus.IN_REVIEW,
              ],
            },
      },
      include: this.workItemInclude(),
      orderBy: [{ priority: "desc" }, { dueAt: "asc" }, { createdAt: "asc" }],
      take: Math.min(Math.max(query.limit ?? 50, 1), 100),
    });

    return {
      staffId: staff.id,
      displayName: staff.displayName,
      items,
    };
  }

  async updateWorkItem(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    input: UpdateWorkItemInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.workItem.findFirst({
        where: { id: workItemId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Work item was not found.");
      }

      await this.validateLinksTx(tx, organizationId, input);

      const updated = await tx.workItem.update({
        where: { id: existing.id },
        data: {
          ...(input.title !== undefined ? { title: input.title.trim() } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          ...(input.locationId !== undefined
            ? { locationId: input.locationId }
            : {}),
          ...(input.departmentId !== undefined
            ? { departmentId: input.departmentId }
            : {}),
          ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
          ...(input.staffShiftId !== undefined
            ? { staffShiftId: input.staffShiftId }
            : {}),
          ...(input.workCenterId !== undefined
            ? { workCenterId: input.workCenterId }
            : {}),
          ...(input.requiredSkills !== undefined
            ? { requiredSkills: input.requiredSkills }
            : {}),
          ...(input.tags !== undefined ? { tags: input.tags } : {}),
          ...(input.checklist !== undefined
            ? { checklist: input.checklist as unknown as Prisma.InputJsonValue }
            : {}),
          ...(input.estimatedMinutes !== undefined
            ? { estimatedMinutes: Math.max(0, Math.floor(input.estimatedMinutes)) }
            : {}),
          ...(input.scheduledStartAt !== undefined
            ? {
                scheduledStartAt: input.scheduledStartAt
                  ? new Date(input.scheduledStartAt)
                  : null,
              }
            : {}),
          ...(input.scheduledEndAt !== undefined
            ? {
                scheduledEndAt: input.scheduledEndAt
                  ? new Date(input.scheduledEndAt)
                  : null,
              }
            : {}),
          ...(input.dueAt !== undefined
            ? { dueAt: input.dueAt ? new Date(input.dueAt) : null }
            : {}),
          ...(input.metadata !== undefined
            ? {
                metadata: (input.metadata &&
                typeof input.metadata === "object" &&
                !Array.isArray(input.metadata) &&
                existing.metadata &&
                typeof existing.metadata === "object" &&
                !Array.isArray(existing.metadata)
                  ? {
                      ...(existing.metadata as Record<string, unknown>),
                      ...input.metadata,
                    }
                  : input.metadata) as Prisma.InputJsonValue,
              }
            : {}),
        },
      });

      if (input.checklist !== undefined) {
        await syncBatchTaskFromWorkItemUpdateTx(tx, {
          organizationId,
          actorUserId: tenant.userId,
          workItem: updated,
          syncChecklist: true,
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.updated",
          resourceType: "WorkItem",
          resourceId: updated.id,
          metadata: { itemNumber: updated.itemNumber } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.getWorkItemTx(tx, organizationId, updated.id);
    });
  }

  async assignWorkItem(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    input: AssignWorkItemInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const assigned = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.workItem.findFirst({
        where: { id: workItemId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Work item was not found.");
      }

      await this.validateLinksTx(tx, organizationId, input);

      if (
        input.strictSkillCheck &&
        input.assignedStaffId &&
        existing.requiredSkills.length > 0
      ) {
        const staff = await tx.staffProfile.findUniqueOrThrow({
          where: { id: input.assignedStaffId },
          select: { skills: true },
        });
        const missing = existing.requiredSkills.filter(
          (sk) => !staff.skills.includes(sk),
        );
        if (missing.length > 0) {
          throw new BadRequestException(
            `Assigned staff lacks required skills: ${missing.join(", ")}.`,
          );
        }
      }

      const updated = await tx.workItem.update({
        where: { id: existing.id },
        data: {
          ...(input.assignedStaffId !== undefined
            ? {
                assignedStaffId: input.assignedStaffId,
                assignedByUserId: tenant.userId,
              }
            : {}),
          ...(input.departmentId !== undefined
            ? { departmentId: input.departmentId }
            : {}),
          ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
          ...(input.staffShiftId !== undefined
            ? { staffShiftId: input.staffShiftId }
            : {}),
        },
      });

      if (updated.productionOperationId && input.assignedStaffId !== undefined) {
        await tx.productionOperation.update({
          where: { id: updated.productionOperationId },
          data: { assignedStaffId: input.assignedStaffId },
        });
      }

      if (updated.staffJobId && input.assignedStaffId !== undefined) {
        await tx.staffJob.update({
          where: { id: updated.staffJobId },
          data: {
            assignedStaffId: input.assignedStaffId,
            ...(input.departmentId !== undefined
              ? { assignedDepartmentId: input.departmentId }
              : {}),
            ...(input.teamId !== undefined ? { assignedTeamId: input.teamId } : {}),
          },
        });
      }

      if (input.assignedStaffId !== undefined) {
        await syncBatchTaskFromWorkItemUpdateTx(tx, {
          organizationId,
          actorUserId: tenant.userId,
          workItem: updated,
          syncAssignee: true,
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.assigned",
          resourceType: "WorkItem",
          resourceId: updated.id,
          metadata: {
            assignedStaffId: updated.assignedStaffId,
            staffShiftId: updated.staffShiftId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.getWorkItemTx(tx, organizationId, updated.id);
    });

    if (input.assignedStaffId && assigned.assignedStaffId) {
      void this.notificationsService
        ?.notifyUsers({
          organizationId,
          staffIds: [assigned.assignedStaffId],
          excludeUserIds: [tenant.userId],
          category: StaffNotificationCategory.TASK,
          severity: NotificationSeverity.INFO,
          title: "Task assigned to you",
          body: `${assigned.itemNumber}: ${assigned.title}`,
          targetType: "WorkItem",
          referenceId: assigned.id,
        })
        .catch(() => undefined);
    }

    return assigned;
  }

  async updateWorkItemStatus(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    input: UpdateWorkItemStatusInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const updatedWorkItem = await this.prismaService.raw.$transaction(async (tx) => {
      const policy = await this.getShiftAttendancePolicyOrDefaultTx(
        tx,
        organizationId,
      );
      const existing = await tx.workItem.findFirst({
        where: { id: workItemId, organizationId },
        include: {
          dependencies: {
            include: {
              dependsOnWorkItem: {
                select: { id: true, itemNumber: true, status: true },
              },
            },
          },
        },
      });
      if (!existing) {
        throw new NotFoundException("Work item was not found.");
      }

      if (
        input.status === WorkItemStatus.IN_PROGRESS ||
        input.status === WorkItemStatus.IN_REVIEW ||
        input.status === WorkItemStatus.DONE
      ) {
        const unfinishedBlockers = existing.dependencies.filter(
          (d) => d.dependsOnWorkItem.status !== WorkItemStatus.DONE,
        );
        if (unfinishedBlockers.length > 0) {
          throw new ConflictException(
            `Work item is blocked by unfinished prerequisite(s): ${unfinishedBlockers
              .map((b) => b.dependsOnWorkItem.itemNumber)
              .join(", ")}.`,
          );
        }
      }

      let linkedShiftId = existing.staffShiftId;
      if (
        policy.requireActiveClockInForWorkItems &&
        (input.status === WorkItemStatus.IN_PROGRESS ||
          input.status === WorkItemStatus.IN_REVIEW ||
          (input.status === WorkItemStatus.DONE &&
            !hasOrganizationPermission(tenant.role, {
              workItem: ["approve"],
            })))
      ) {
        const clockInState = await this.assertActiveShiftClockInTx(
          tx,
          organizationId,
          tenant,
          existing.assignedStaffId,
        );
        linkedShiftId = linkedShiftId ?? clockInState.attendance.shiftId ?? null;
      }

      if (
        input.status === WorkItemStatus.DONE &&
        policy.requireManagerApprovalForWorkItems &&
        !hasOrganizationPermission(tenant.role, { workItem: ["approve"] })
      ) {
        throw new ForbiddenException({
          code: "MANAGER_APPROVAL_REQUIRED",
          message:
            "Organization policy requires manager review sign-off before completing work items. Submit the item for review instead.",
        });
      }

      const now = new Date();
      let startedAt = existing.startedAt;
      let completedAt = existing.completedAt;
      let cancelledAt = existing.cancelledAt;
      let slaBreached = existing.slaBreached;
      let completionOutcome = existing.completionOutcome;

      if (input.status === WorkItemStatus.IN_PROGRESS && !startedAt) {
        startedAt = now;
      }

      if (input.status === WorkItemStatus.DONE) {
        completedAt = completedAt ?? now;
        startedAt = startedAt ?? now;
        const isLate = Boolean(
          existing.dueAt && completedAt.getTime() > existing.dueAt.getTime(),
        );
        slaBreached = isLate;
        completionOutcome =
          input.completionOutcome ??
          (isLate ? WorkItemOutcome.LATE : WorkItemOutcome.ON_TIME);
      } else if (input.status === WorkItemStatus.CANCELLED) {
        cancelledAt = cancelledAt ?? now;
        completionOutcome = WorkItemOutcome.CANCELLED;
      }

      const updated = await tx.workItem.update({
        where: { id: existing.id },
        data: {
          status: input.status,
          staffShiftId: linkedShiftId,
          startedAt,
          completedAt,
          cancelledAt,
          slaBreached,
          completionOutcome,
          ...(input.blockedReason !== undefined
            ? { blockedReason: input.blockedReason }
            : {}),
          ...(input.completionNotes !== undefined
            ? { completionNotes: input.completionNotes }
            : {}),
        },
      });

      const actorFallback = this.auditActorUserId(tenant) ?? tenant.userId;
      if (input.syncLinkedEntity !== false && updated.staffJobId) {
        let nextJobStatus: StaffJobStatus | null = null;
        if (input.status === WorkItemStatus.IN_PROGRESS) {
          nextJobStatus = StaffJobStatus.IN_PROGRESS;
        } else if (input.status === WorkItemStatus.DONE) {
          nextJobStatus = StaffJobStatus.COMPLETED;
        } else if (input.status === WorkItemStatus.CANCELLED) {
          nextJobStatus = StaffJobStatus.CANCELLED;
        }
        if (nextJobStatus) {
          await tx.staffJob.update({
            where: { id: updated.staffJobId },
            data: {
              status: nextJobStatus,
              ...(nextJobStatus === StaffJobStatus.IN_PROGRESS
                ? { startedAt: now, startedByUserId: actorFallback }
                : {}),
              ...(nextJobStatus === StaffJobStatus.COMPLETED
                ? { completedAt: now, completedByUserId: actorFallback }
                : {}),
              ...(nextJobStatus === StaffJobStatus.CANCELLED
                ? { cancelledAt: now }
                : {}),
            },
          });
        }
      }

      await syncBatchTaskFromWorkItemUpdateTx(tx, {
        organizationId,
        actorUserId: this.auditActorUserId(tenant) ?? tenant.userId,
        workItem: updated,
        syncStatus: true,
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "work_item.status_changed",
          resourceType: "WorkItem",
          resourceId: updated.id,
          metadata: {
            fromStatus: existing.status,
            toStatus: updated.status,
            slaBreached: updated.slaBreached,
            completionOutcome: updated.completionOutcome,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.getWorkItemTx(tx, organizationId, updated.id);
    });

    if (
      updatedWorkItem.status === WorkItemStatus.DONE ||
      updatedWorkItem.status === WorkItemStatus.CANCELLED
    ) {
      void this.temporalService
        ?.signalWorkItemCompleted(organizationId, updatedWorkItem.id)
        .catch(() => undefined);
    }

    return updatedWorkItem;
  }

  async submitForReview(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    input: SubmitWorkItemReviewInput = {},
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const { item: submittedItem, escalationMinutes } =
      await this.prismaService.raw.$transaction(async (tx) => {
        const policy = await this.getShiftAttendancePolicyOrDefaultTx(
          tx,
          organizationId,
        );
        const existing = await tx.workItem.findFirst({
          where: { id: workItemId, organizationId },
          include: {
            dependencies: {
              include: {
                dependsOnWorkItem: {
                  select: { id: true, itemNumber: true, status: true },
                },
              },
            },
          },
        });
        if (!existing) {
          throw new NotFoundException("Work item was not found.");
        }
        if (
          existing.status === WorkItemStatus.DONE ||
          existing.status === WorkItemStatus.CANCELLED
        ) {
          throw new BadRequestException(
            `Cannot submit work item in status "${existing.status}" for review.`,
          );
        }

        const unfinishedBlockers = existing.dependencies.filter(
          (d) => d.dependsOnWorkItem.status !== WorkItemStatus.DONE,
        );
        if (unfinishedBlockers.length > 0) {
          throw new ConflictException(
            `Work item is blocked by unfinished prerequisite(s): ${unfinishedBlockers
              .map((b) => b.dependsOnWorkItem.itemNumber)
              .join(", ")}.`,
          );
        }

        let linkedShiftId = existing.staffShiftId;
        if (policy.requireActiveClockInForWorkItems) {
          const clockInState = await this.assertActiveShiftClockInTx(
            tx,
            organizationId,
            tenant,
            input.staffId ?? existing.assignedStaffId,
          );
          linkedShiftId = linkedShiftId ?? clockInState.attendance.shiftId ?? null;
        }

        if (
          policy.requireChecklistCompletionForReview &&
          !input.waiveChecklist &&
          Array.isArray(existing.checklist)
        ) {
          const incomplete = (
            existing.checklist as unknown as WorkItemChecklistItem[]
          ).filter((c) => c && c.done !== true);
          if (incomplete.length > 0) {
            throw new BadRequestException({
              code: "CHECKLIST_INCOMPLETE",
              message: `${incomplete.length} checklist item(s) must be completed before submitting for review.`,
              incompleteChecklistIds: incomplete.map((c) => c.id),
            });
          }
        }

        const submittedByStaffId = await this.resolveStaffIdOptionalTx(
          tx,
          organizationId,
          tenant,
          input.staffId ?? existing.assignedStaffId,
        );

        const now = new Date();
        const updated = await tx.workItem.update({
          where: { id: existing.id },
          data: {
            status: WorkItemStatus.IN_REVIEW,
            staffShiftId: linkedShiftId,
            startedAt: existing.startedAt ?? now,
            submittedForReviewAt: now,
            submittedByStaffId,
            ...(input.completionNotes !== undefined
              ? { completionNotes: input.completionNotes }
              : {}),
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: this.auditActorUserId(tenant),
            action: "work_item.submitted_for_review",
            resourceType: "WorkItem",
            resourceId: updated.id,
            metadata: {
              submittedByStaffId,
              staffShiftId: updated.staffShiftId,
              waiveChecklist: Boolean(input.waiveChecklist),
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return {
          item: await this.getWorkItemTx(tx, organizationId, updated.id),
          escalationMinutes: policy.approvalEscalationMinutes ?? 240,
        };
      });

    void this.temporalService
      ?.startApprovalEscalationWorkflow({
        organizationId,
        entityType: "WORK_ITEM_REVIEW",
        entityId: submittedItem.id,
        title: `Work item review: ${submittedItem.itemNumber} - ${submittedItem.title}`,
        escalateAfterMinutes: escalationMinutes,
        triggeredByUserId: tenant.userId,
      })
      .catch(() => undefined);

    void this.notificationsService
      ?.notifyUsers({
        organizationId,
        roles: ["owner", "admin", "manager"],
        excludeUserIds: [tenant.userId],
        category: StaffNotificationCategory.APPROVAL,
        severity: NotificationSeverity.INFO,
        title: "Work item ready for review",
        body: `${submittedItem.itemNumber}: ${submittedItem.title} has been submitted for review.`,
        targetType: "WorkItem",
        referenceId: submittedItem.id,
      })
      .catch(() => undefined);

    return submittedItem;
  }

  async reviewWorkItem(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    input: ReviewWorkItemInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const updatedWorkItem = await this.prismaService.raw.$transaction(
      async (tx) => {
        const existing = await tx.workItem.findFirst({
          where: { id: workItemId, organizationId },
          include: {
            dependencies: {
              include: {
                dependsOnWorkItem: {
                  select: { id: true, itemNumber: true, status: true },
                },
              },
            },
          },
        });
        if (!existing) {
          throw new NotFoundException("Work item was not found.");
        }
        if (existing.status !== WorkItemStatus.IN_REVIEW) {
          throw new BadRequestException(
            `Cannot review work item in status "${existing.status}". Work item must be IN_REVIEW.`,
          );
        }

        const now = new Date();
        const actorFallback = this.auditActorUserId(tenant) ?? tenant.userId;

        if (input.decision === "APPROVE") {
          const unfinishedBlockers = existing.dependencies.filter(
            (d) => d.dependsOnWorkItem.status !== WorkItemStatus.DONE,
          );
          if (unfinishedBlockers.length > 0) {
            throw new ConflictException(
              `Work item is blocked by unfinished prerequisite(s): ${unfinishedBlockers
                .map((b) => b.dependsOnWorkItem.itemNumber)
                .join(", ")}.`,
            );
          }

          const isLate = Boolean(
            existing.dueAt && now.getTime() > existing.dueAt.getTime(),
          );
          const completionOutcome =
            input.completionOutcome ??
            (isLate ? WorkItemOutcome.LATE : WorkItemOutcome.ON_TIME);

          const approved = await tx.workItem.update({
            where: { id: existing.id },
            data: {
              status: WorkItemStatus.DONE,
              startedAt: existing.startedAt ?? now,
              completedAt: now,
              slaBreached: isLate,
              completionOutcome,
              reviewedByUserId: actorFallback,
              reviewedAt: now,
              reviewDecision: WorkItemReviewDecision.APPROVED,
              reviewNote: input.note ?? null,
            },
          });

          if (input.syncLinkedEntity !== false && approved.staffJobId) {
            await tx.staffJob.update({
              where: { id: approved.staffJobId },
              data: {
                status: StaffJobStatus.COMPLETED,
                completedAt: now,
                completedByUserId: actorFallback,
              },
            });
          }

          await tx.auditLog.create({
            data: {
              organizationId,
              actorUserId: this.auditActorUserId(tenant),
              action: "work_item.review_approved",
              resourceType: "WorkItem",
              resourceId: approved.id,
              metadata: {
                completionOutcome,
                slaBreached: isLate,
                note: input.note ?? null,
              } as Prisma.InputJsonValue,
              ipAddress: ipAddress ?? null,
            },
          });

          return this.getWorkItemTx(tx, organizationId, approved.id);
        }

        const nextStatus =
          input.targetStatus === "TODO"
            ? WorkItemStatus.TODO
            : WorkItemStatus.IN_PROGRESS;

        const rejected = await tx.workItem.update({
          where: { id: existing.id },
          data: {
            status: nextStatus,
            completedAt: null,
            completionOutcome: WorkItemOutcome.REWORK,
            reworkCount: { increment: 1 },
            reviewedByUserId: actorFallback,
            reviewedAt: now,
            reviewDecision: WorkItemReviewDecision.REJECTED,
            reviewNote: input.note ?? null,
          },
        });

        if (input.note?.trim() && (tx as any).workItemComment?.create) {
          const authorStaffId = await this.resolveStaffIdOptionalTx(
            tx,
            organizationId,
            tenant,
          );
          await tx.workItemComment.create({
            data: {
              organizationId,
              workItemId: rejected.id,
              authorUserId: actorFallback,
              authorStaffId,
              body: `[Review Rejected - Rework Requested] ${input.note.trim()}`,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: this.auditActorUserId(tenant),
            action: "work_item.review_rejected",
            resourceType: "WorkItem",
            resourceId: rejected.id,
            metadata: {
              targetStatus: nextStatus,
              reworkCount: rejected.reworkCount,
              note: input.note ?? null,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return this.getWorkItemTx(tx, organizationId, rejected.id);
      },
    );

    if (updatedWorkItem.status === WorkItemStatus.DONE) {
      void this.temporalService
        ?.signalWorkItemCompleted(organizationId, updatedWorkItem.id)
        .catch(() => undefined);
    }

    void this.temporalService
      ?.signalApprovalResolved(
        organizationId,
        "WORK_ITEM_REVIEW",
        updatedWorkItem.id,
      )
      .catch(() => undefined);

    if (updatedWorkItem.assignedStaffId) {
      const isApproved = updatedWorkItem.status === WorkItemStatus.DONE;
      void this.notificationsService
        ?.notifyUsers({
          organizationId,
          staffIds: [updatedWorkItem.assignedStaffId],
          excludeUserIds: [tenant.userId],
          category: StaffNotificationCategory.TASK,
          severity: isApproved
            ? NotificationSeverity.SUCCESS
            : NotificationSeverity.WARNING,
          title: isApproved ? "Work item approved" : "Rework requested",
          body: isApproved
            ? `${updatedWorkItem.itemNumber}: ${updatedWorkItem.title} was approved.`
            : `${updatedWorkItem.itemNumber}: ${updatedWorkItem.title} was returned for rework.${input.note ? ` Note: ${input.note}` : ""}`,
          targetType: "WorkItem",
          referenceId: updatedWorkItem.id,
        })
        .catch(() => undefined);
    }

    return updatedWorkItem;
  }

  async addDependency(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    dependsOnWorkItemId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const [item, dep] = await Promise.all([
        tx.workItem.findFirst({ where: { id: workItemId, organizationId } }),
        tx.workItem.findFirst({
          where: { id: dependsOnWorkItemId, organizationId },
        }),
      ]);
      if (!item || !dep) {
        throw new NotFoundException("Work item or dependency was not found.");
      }

      await this.assertNoDependencyCycleTx(tx, organizationId, item.id, dep.id);

      const created = await tx.workItemDependency.upsert({
        where: {
          workItemId_dependsOnWorkItemId: {
            workItemId: item.id,
            dependsOnWorkItemId: dep.id,
          },
        },
        update: {},
        create: {
          organizationId,
          workItemId: item.id,
          dependsOnWorkItemId: dep.id,
          dependencyType: WorkItemDependencyType.FINISH_TO_START,
        },
        include: {
          dependsOnWorkItem: {
            select: { id: true, itemNumber: true, title: true, status: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.dependency_added",
          resourceType: "WorkItem",
          resourceId: item.id,
          metadata: { dependsOnWorkItemId: dep.id } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return created;
    });
  }

  async removeDependency(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    dependsOnWorkItemId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.workItemDependency.findFirst({
        where: { organizationId, workItemId, dependsOnWorkItemId },
      });
      if (!existing) {
        throw new NotFoundException("Work item dependency was not found.");
      }
      await tx.workItemDependency.delete({ where: { id: existing.id } });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.dependency_removed",
          resourceType: "WorkItem",
          resourceId: workItemId,
          metadata: { dependsOnWorkItemId } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { removed: true, workItemId, dependsOnWorkItemId };
    });
  }

  private async syncProductionTimeLogIfApplicableTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    workItem: {
      id: string;
      productionBatchId: string | null;
      productionOperationId: string | null;
      workCenterId: string | null;
    },
    params: {
      staffId: string;
      userId: string;
      startedAt: Date;
      endedAt: Date;
      durationMinutes: number;
      logType?: "SETUP" | "RUN" | "REWORK";
      notes?: string | null;
    },
  ): Promise<string | null> {
    if (!workItem.productionOperationId || !workItem.productionBatchId) {
      return null;
    }

    const op = await tx.productionOperation.findFirst({
      where: { id: workItem.productionOperationId, organizationId },
      include: { workCenter: true, productionBatch: true },
    });
    if (!op) return null;

    if (
      op.productionBatch.status === ProductionBatchStatus.CLOSED ||
      op.productionBatch.status === ProductionBatchStatus.CANCELLED
    ) {
      return null;
    }

    const costs = computeTimeLogCosts({
      durationMinutes: params.durationMinutes,
      hourlyLaborRateCents: op.workCenter.hourlyLaborRateCents,
      hourlyMachineRateCents: op.workCenter.hourlyMachineRateCents,
      overheadRateCents: op.workCenter.overheadRateCents,
      overheadType: op.workCenter.overheadType,
    });

    const logType = params.logType ?? "RUN";
    const timeLog = await tx.productionTimeLog.create({
      data: {
        organizationId,
        productionBatchId: op.productionBatchId,
        productionOperationId: op.id,
        workCenterId: op.workCenterId,
        staffId: params.staffId,
        userId: params.userId,
        logType,
        startedAt: params.startedAt,
        endedAt: params.endedAt,
        durationMinutes: params.durationMinutes,
        hourlyLaborRateCents: op.workCenter.hourlyLaborRateCents,
        hourlyMachineRateCents: op.workCenter.hourlyMachineRateCents,
        overheadRateCents: op.workCenter.overheadRateCents,
        overheadType: op.workCenter.overheadType,
        laborCostCents: costs.laborCostCents,
        machineCostCents: costs.machineCostCents,
        overheadCostCents: costs.overheadCostCents,
        notes: params.notes ?? null,
      },
    });

    await tx.productionOperation.update({
      where: { id: op.id },
      data:
        logType === "SETUP"
          ? { actualSetupMinutes: { increment: params.durationMinutes } }
          : { actualRunMinutes: { increment: params.durationMinutes } },
    });

    await recalculateBatchCosting(tx, organizationId, op.productionBatchId);
    return timeLog.id;
  }

  async startTimer(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    input: StartWorkItemTimerInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const startedAt = input.startedAt ? new Date(input.startedAt) : new Date();

    return this.prismaService.raw.$transaction(async (tx) => {
      const policy = await this.getShiftAttendancePolicyOrDefaultTx(
        tx,
        organizationId,
      );
      const item = await tx.workItem.findFirst({
        where: { id: workItemId, organizationId },
      });
      if (!item) {
        throw new NotFoundException("Work item was not found.");
      }

      const staffId = await this.resolveStaffIdOptionalTx(
        tx,
        organizationId,
        tenant,
        input.staffId ?? item.assignedStaffId,
      );
      if (!staffId) {
        throw new BadRequestException(
          "No staff profile found to start timer. Provide staffId explicitly.",
        );
      }

      let linkedShiftId = item.staffShiftId;
      if (policy.requireActiveClockInForWorkItems) {
        const clockInState = await this.assertActiveShiftClockInTx(
          tx,
          organizationId,
          tenant,
          staffId,
        );
        linkedShiftId = linkedShiftId ?? clockInState.attendance.shiftId ?? null;
      }

      const activeTimer = await tx.workItemTimeEntry.findFirst({
        where: { organizationId, workItemId: item.id, staffId, isRunning: true },
      });
      if (activeTimer) {
        throw new ConflictException(
          "Staff member already has a running timer on this work item.",
        );
      }

      const entry = await tx.workItemTimeEntry.create({
        data: {
          organizationId,
          workItemId: item.id,
          staffId,
          userId: this.auditActorUserId(tenant) ?? tenant.userId,
          startedAt,
          isRunning: true,
          notes: input.notes ?? null,
        },
        include: {
          staff: { select: { id: true, displayName: true } },
        },
      });

      if (
        item.status === WorkItemStatus.BACKLOG ||
        item.status === WorkItemStatus.TODO ||
        (linkedShiftId && !item.staffShiftId)
      ) {
        await tx.workItem.update({
          where: { id: item.id },
          data: {
            ...(item.status === WorkItemStatus.BACKLOG ||
            item.status === WorkItemStatus.TODO
              ? {
                  status: WorkItemStatus.IN_PROGRESS,
                  startedAt: item.startedAt ?? startedAt,
                }
              : {}),
            ...(linkedShiftId && !item.staffShiftId
              ? { staffShiftId: linkedShiftId }
              : {}),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "work_item.timer_started",
          resourceType: "WorkItemTimeEntry",
          resourceId: entry.id,
          metadata: { workItemId: item.id, staffId } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return entry;
    });
  }

  async stopTimer(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    entryId: string,
    input: StopWorkItemTimerInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const endedAt = input.endedAt ? new Date(input.endedAt) : new Date();

    return this.prismaService.raw.$transaction(async (tx) => {
      const entry = await tx.workItemTimeEntry.findFirst({
        where: { id: entryId, workItemId, organizationId },
        include: { workItem: true },
      });
      if (!entry) {
        throw new NotFoundException("Work item time entry was not found.");
      }
      if (!entry.isRunning) {
        throw new BadRequestException("Time entry timer is already stopped.");
      }
      if (endedAt.getTime() < entry.startedAt.getTime()) {
        throw new BadRequestException("endedAt cannot precede startedAt.");
      }

      const durationMinutes = Math.max(
        1,
        Math.round((endedAt.getTime() - entry.startedAt.getTime()) / 60_000),
      );

      let productionTimeLogId: string | null = null;
      if (input.syncToProductionTimeLog !== false) {
        productionTimeLogId = await this.syncProductionTimeLogIfApplicableTx(
          tx,
          organizationId,
          entry.workItem,
          {
            staffId: entry.staffId,
            userId: tenant.userId,
            startedAt: entry.startedAt,
            endedAt,
            durationMinutes,
            logType: input.logType,
            notes: input.notes ?? entry.notes,
          },
        );
      }

      const updated = await tx.workItemTimeEntry.update({
        where: { id: entry.id },
        data: {
          endedAt,
          durationMinutes,
          isRunning: false,
          notes: input.notes ?? entry.notes,
          productionTimeLogId,
        },
      });

      await tx.workItem.update({
        where: { id: entry.workItemId },
        data: { actualMinutes: { increment: durationMinutes } },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.timer_stopped",
          resourceType: "WorkItemTimeEntry",
          resourceId: updated.id,
          metadata: {
            workItemId: entry.workItemId,
            durationMinutes,
            productionTimeLogId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async logTime(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    input: LogWorkItemTimeInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const endedAt = input.endedAt ? new Date(input.endedAt) : new Date();
    const durationMinutes = Math.max(1, Math.floor(input.durationMinutes));
    const startedAt = input.startedAt
      ? new Date(input.startedAt)
      : new Date(endedAt.getTime() - durationMinutes * 60_000);

    return this.prismaService.raw.$transaction(async (tx) => {
      const item = await tx.workItem.findFirst({
        where: { id: workItemId, organizationId },
      });
      if (!item) {
        throw new NotFoundException("Work item was not found.");
      }

      const staffId = await this.resolveStaffIdOptionalTx(
        tx,
        organizationId,
        tenant,
        input.staffId ?? item.assignedStaffId,
      );
      if (!staffId) {
        throw new BadRequestException(
          "No staff profile found to log time. Provide staffId explicitly.",
        );
      }

      let productionTimeLogId: string | null = null;
      if (input.syncToProductionTimeLog !== false) {
        productionTimeLogId = await this.syncProductionTimeLogIfApplicableTx(
          tx,
          organizationId,
          item,
          {
            staffId,
            userId: tenant.userId,
            startedAt,
            endedAt,
            durationMinutes,
            logType: input.logType,
            notes: input.notes,
          },
        );
      }

      const entry = await tx.workItemTimeEntry.create({
        data: {
          organizationId,
          workItemId: item.id,
          staffId,
          userId: tenant.userId,
          startedAt,
          endedAt,
          durationMinutes,
          isRunning: false,
          notes: input.notes ?? null,
          productionTimeLogId,
        },
        include: {
          staff: { select: { id: true, displayName: true } },
        },
      });

      await tx.workItem.update({
        where: { id: item.id },
        data: { actualMinutes: { increment: durationMinutes } },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.time_logged",
          resourceType: "WorkItemTimeEntry",
          resourceId: entry.id,
          metadata: {
            workItemId: item.id,
            durationMinutes,
            productionTimeLogId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return entry;
    });
  }

  async addComment(
    tenant: AuthenticatedOrganization,
    workItemId: string,
    input: AddWorkItemCommentInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const item = await tx.workItem.findFirst({
        where: { id: workItemId, organizationId },
        select: { id: true },
      });
      if (!item) {
        throw new NotFoundException("Work item was not found.");
      }

      const authorStaffId = await this.resolveStaffIdOptionalTx(
        tx,
        organizationId,
        tenant,
      );

      const comment = await tx.workItemComment.create({
        data: {
          organizationId,
          workItemId: item.id,
          authorUserId: tenant.userId,
          authorStaffId,
          body: input.body.trim(),
        },
        include: {
          authorStaff: { select: { id: true, displayName: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "work_item.commented",
          resourceType: "WorkItemComment",
          resourceId: comment.id,
          metadata: { workItemId: item.id } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return comment;
    });
  }
}
