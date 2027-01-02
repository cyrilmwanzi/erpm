import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  Prisma,
  ProductionBatchTaskEventType,
  ProductionBatchTaskStatus,
  ProductionPriority,
  ProductionTaskSourceType,
  WorkItemPriority,
  WorkItemSourceType,
  WorkItemStatus,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import {
  buildWorkItemChecklistFromSubtasks,
  mapBatchTaskStatusToWorkItemStatus,
  resolveActorStaffIdTx,
} from "./production-tasks-sync.utils.js";

export interface TaskTemplateSubtaskInput {
  id?: string;
  sequence?: number;
  title: string;
  instructions?: string | null;
  estimatedMinutes?: number;
  isRequired?: boolean;
  defaultRoleHint?: string | null;
  isActive?: boolean;
}

export interface TaskTemplateInput extends TaskTemplateSubtaskInput {
  subtasks?: TaskTemplateSubtaskInput[];
}

export interface BatchTaskAssignmentInput {
  sourceTemplateId?: string | null;
  parentTaskRef?: string | null;
  sourceType?: ProductionTaskSourceType;
  routingOperationId?: string | null;
  productionOperationId?: string | null;
  sequence?: number;
  title?: string;
  instructions?: string | null;
  estimatedMinutes?: number;
  isRequired?: boolean;
  assignedStaffId?: string | null;
  dueAt?: string | null;
  applyToSubtasks?: boolean;
}

export interface CreateBatchTaskInput {
  parentTaskId?: string | null;
  productionOperationId?: string | null;
  title: string;
  instructions?: string | null;
  estimatedMinutes?: number;
  isRequired?: boolean;
  assignedStaffId?: string | null;
  dueAt?: string | null;
  sequence?: number;
}

export interface UpdateBatchTaskInput {
  title?: string;
  instructions?: string | null;
  estimatedMinutes?: number;
  isRequired?: boolean;
  assignedStaffId?: string | null;
  dueAt?: string | null;
  applyToSubtasks?: boolean;
  note?: string | null;
}

export interface BulkAssignBatchTasksInput {
  taskIds: string[];
  assignedStaffId: string | null;
  applyToSubtasks?: boolean;
  note?: string | null;
}

const STAFF_SUMMARY_SELECT = {
  id: true,
  displayName: true,
  employeeCode: true,
  jobTitle: true,
} as const;

const WORK_ITEM_SUMMARY_SELECT = {
  id: true,
  itemNumber: true,
  status: true,
  assignedStaffId: true,
  dueAt: true,
} as const;

function mapBatchPriorityToWorkItem(
  priority: ProductionPriority,
): WorkItemPriority {
  switch (priority) {
    case ProductionPriority.URGENT:
      return WorkItemPriority.URGENT;
    case ProductionPriority.HIGH:
      return WorkItemPriority.HIGH;
    case ProductionPriority.LOW:
      return WorkItemPriority.LOW;
    case ProductionPriority.NORMAL:
    default:
      return WorkItemPriority.NORMAL;
  }
}

function generateWorkItemNumber(): string {
  return `WI-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

export interface BatchTaskReadinessSummary {
  totalTasks: number;
  topLevelTotal: number;
  subtaskTotal: number;
  requiredTotal: number;
  requiredDone: number;
  requiredOpen: number;
  unassignedCount: number;
  doneCount: number;
  waivedCount: number;
  inProgressCount: number;
  todoCount: number;
  canCompleteBatch: boolean;
  blockingItems: Array<{
    id: string;
    parentTaskId: string | null;
    parentTitle: string | null;
    title: string;
    status: ProductionBatchTaskStatus;
    isRequired: boolean;
    sourceType: ProductionTaskSourceType;
    productionOperationId: string | null;
    assignedStaff: {
      id: string;
      displayName: string;
      employeeCode: string | null;
      jobTitle: string | null;
    } | null;
    dueAt: string | null;
    workItemId: string | null;
  }>;
}

@Injectable()
export class ProductionTasksService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  private resolveVerifiedOrganizationId(
    tenant: AuthenticatedOrganization,
  ): string {
    if (!tenant?.organizationId) {
      throw new ForbiddenException("Active organization context is required.");
    }
    return tenant.organizationId;
  }

  private assertCanWaive(tenant: AuthenticatedOrganization): void {
    const canWaive =
      hasOrganizationPermission(tenant.role, { production: ["qc"] }) ||
      hasOrganizationPermission(tenant.role, { production: ["release"] });
    if (!canWaive) {
      throw new ForbiddenException(
        "Waiving required production tasks requires supervisor permissions (production QC or release).",
      );
    }
  }

  private async validateStaffBelongsToOrgTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    staffId: string | null | undefined,
  ): Promise<string | null> {
    if (!staffId) return null;
    const staff = await tx.staffProfile.findFirst({
      where: { id: staffId, organizationId },
      select: { id: true, status: true },
    });
    if (!staff) {
      throw new BadRequestException(
        `Assigned staff member "${staffId}" was not found in this organization.`,
      );
    }
    return staff.id;
  }

  // ==========================================
  // Task Templates (Recipe / BOM & Routing Operation)
  // ==========================================

  private templateInclude() {
    return {
      subtasks: {
        where: { isActive: true },
        orderBy: [{ sequence: "asc" as const }, { createdAt: "asc" as const }],
      },
    };
  }

  async listBomTaskTemplates(
    tenant: AuthenticatedOrganization,
    bomId: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const bom = await this.prismaService.scoped.billOfMaterial.findFirst({
      where: { id: bomId, organizationId },
      select: { id: true, code: true, name: true, version: true },
    });
    if (!bom) {
      throw new NotFoundException("Bill of materials / recipe was not found.");
    }
    const items = await this.prismaService.scoped.productionTaskTemplate.findMany({
      where: {
        organizationId,
        bomId,
        parentTemplateId: null,
        isActive: true,
      },
      include: this.templateInclude(),
      orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
    });
    return { bom, items };
  }

  async replaceBomTaskTemplates(
    tenant: AuthenticatedOrganization,
    bomId: string,
    templates: TaskTemplateInput[],
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const bom = await tx.billOfMaterial.findFirst({
        where: { id: bomId, organizationId },
        select: { id: true, code: true, name: true, version: true },
      });
      if (!bom) {
        throw new NotFoundException("Bill of materials / recipe was not found.");
      }

      const items = await this.replaceTemplatesForOwnerTx(tx, organizationId, {
        bomId,
        routingOperationId: null,
        templates,
      });

      return { bom, items };
    });
  }

  async listRoutingOperationTaskTemplates(
    tenant: AuthenticatedOrganization,
    routingId: string,
    operationId: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const op = await this.prismaService.scoped.routingOperation.findFirst({
      where: { id: operationId, routingId, organizationId },
      select: { id: true, operationCode: true, name: true, sequence: true, routingId: true },
    });
    if (!op) {
      throw new NotFoundException("Routing operation was not found.");
    }
    const items = await this.prismaService.scoped.productionTaskTemplate.findMany({
      where: {
        organizationId,
        routingOperationId: op.id,
        parentTemplateId: null,
        isActive: true,
      },
      include: this.templateInclude(),
      orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
    });
    return { operation: op, items };
  }

  async replaceRoutingOperationTaskTemplates(
    tenant: AuthenticatedOrganization,
    routingId: string,
    operationId: string,
    templates: TaskTemplateInput[],
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const op = await tx.routingOperation.findFirst({
        where: { id: operationId, routingId, organizationId },
        select: { id: true, operationCode: true, name: true, sequence: true, routingId: true },
      });
      if (!op) {
        throw new NotFoundException("Routing operation was not found.");
      }

      const items = await this.replaceTemplatesForOwnerTx(tx, organizationId, {
        bomId: null,
        routingOperationId: op.id,
        templates,
      });

      return { operation: op, items };
    });
  }

  private async replaceTemplatesForOwnerTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    params: {
      bomId: string | null;
      routingOperationId: string | null;
      templates: TaskTemplateInput[];
    },
  ) {
    const ownerWhere = params.bomId
      ? { organizationId, bomId: params.bomId }
      : { organizationId, routingOperationId: params.routingOperationId };

    // Soft-deactivate old templates so historical batchTask.sourceTemplateId FKs stay intact.
    await tx.productionTaskTemplate.updateMany({
      where: { ...ownerWhere, isActive: true },
      data: { isActive: false },
    });

    const createdRoots = [];
    for (let i = 0; i < params.templates.length; i++) {
      const tpl = params.templates[i];
      if (!tpl) continue;
      const title = tpl.title.trim();
      if (!title) {
        throw new BadRequestException("Every task template must have a title.");
      }
      const rootData = {
        organizationId,
        bomId: params.bomId,
        routingOperationId: params.routingOperationId,
        parentTemplateId: null,
        sequence: tpl.sequence ?? i + 1,
        title,
        instructions: tpl.instructions?.trim() || null,
        estimatedMinutes: Math.max(0, Math.floor(tpl.estimatedMinutes ?? 0)),
        isRequired: tpl.isRequired ?? true,
        defaultRoleHint: tpl.defaultRoleHint?.trim() || null,
        isActive: tpl.isActive ?? true,
      };

      const existingRoot = tpl.id
        ? await tx.productionTaskTemplate.findFirst({
            where: { id: tpl.id, ...ownerWhere, parentTemplateId: null },
            select: { id: true },
          })
        : null;

      const root = existingRoot
        ? await tx.productionTaskTemplate.update({
            where: { id: existingRoot.id },
            data: rootData,
          })
        : await tx.productionTaskTemplate.create({
            data: rootData,
          });

      const subtasksInput = tpl.subtasks ?? [];
      for (let j = 0; j < subtasksInput.length; j++) {
        const sub = subtasksInput[j];
        if (!sub) continue;
        const subTitle = sub.title.trim();
        if (!subTitle) continue;
        const subData = {
          organizationId,
          bomId: params.bomId,
          routingOperationId: params.routingOperationId,
          parentTemplateId: root.id,
          sequence: sub.sequence ?? j + 1,
          title: subTitle,
          instructions: sub.instructions?.trim() || null,
          estimatedMinutes: Math.max(0, Math.floor(sub.estimatedMinutes ?? 0)),
          isRequired: sub.isRequired ?? true,
          defaultRoleHint: sub.defaultRoleHint?.trim() || null,
          isActive: sub.isActive ?? true,
        };

        const existingSub = sub.id
          ? await tx.productionTaskTemplate.findFirst({
              where: { id: sub.id, ...ownerWhere, parentTemplateId: root.id },
              select: { id: true },
            })
          : null;

        if (existingSub) {
          await tx.productionTaskTemplate.update({
            where: { id: existingSub.id },
            data: subData,
          });
        } else {
          await tx.productionTaskTemplate.create({ data: subData });
        }
      }

      createdRoots.push(
        await tx.productionTaskTemplate.findUniqueOrThrow({
          where: { id: root.id },
          include: this.templateInclude(),
        }),
      );
    }

    return createdRoots;
  }

  async previewTaskTemplates(
    tenant: AuthenticatedOrganization,
    input: { bomId?: string | null; routingId?: string | null },
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const items: Array<{
      id: string;
      sourceTemplateId: string;
      sourceType: ProductionTaskSourceType;
      routingOperationId: string | null;
      operationCode: string | null;
      operationName: string | null;
      sequence: number;
      title: string;
      instructions: string | null;
      estimatedMinutes: number;
      isRequired: boolean;
      defaultRoleHint: string | null;
      subtasks: Array<{
        id: string;
        sourceTemplateId: string;
        sequence: number;
        title: string;
        instructions: string | null;
        estimatedMinutes: number;
        isRequired: boolean;
        defaultRoleHint: string | null;
      }>;
    }> = [];

    if (input.bomId) {
      const bomTemplates =
        await this.prismaService.scoped.productionTaskTemplate.findMany({
          where: {
            organizationId,
            bomId: input.bomId,
            parentTemplateId: null,
            isActive: true,
          },
          include: this.templateInclude(),
          orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
        });
      for (const tpl of bomTemplates) {
        items.push({
          id: tpl.id,
          sourceTemplateId: tpl.id,
          sourceType: ProductionTaskSourceType.RECIPE,
          routingOperationId: null,
          operationCode: null,
          operationName: null,
          sequence: tpl.sequence,
          title: tpl.title,
          instructions: tpl.instructions,
          estimatedMinutes: tpl.estimatedMinutes,
          isRequired: tpl.isRequired,
          defaultRoleHint: tpl.defaultRoleHint,
          subtasks: tpl.subtasks.map((sub) => ({
            id: sub.id,
            sourceTemplateId: sub.id,
            sequence: sub.sequence,
            title: sub.title,
            instructions: sub.instructions,
            estimatedMinutes: sub.estimatedMinutes,
            isRequired: sub.isRequired,
            defaultRoleHint: sub.defaultRoleHint,
          })),
        });
      }
    }

    if (input.routingId) {
      const ops = await this.prismaService.scoped.routingOperation.findMany({
        where: { organizationId, routingId: input.routingId },
        orderBy: { sequence: "asc" },
        select: { id: true, operationCode: true, name: true, sequence: true },
      });
      if (ops.length > 0) {
        const opMap = new Map(ops.map((o) => [o.id, o]));
        const opTemplates =
          await this.prismaService.scoped.productionTaskTemplate.findMany({
            where: {
              organizationId,
              routingOperationId: { in: ops.map((o) => o.id) },
              parentTemplateId: null,
              isActive: true,
            },
            include: this.templateInclude(),
            orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
          });
        opTemplates.sort((a, b) => {
          const seqA = opMap.get(a.routingOperationId ?? "")?.sequence ?? 0;
          const seqB = opMap.get(b.routingOperationId ?? "")?.sequence ?? 0;
          return seqA !== seqB ? seqA - seqB : a.sequence - b.sequence;
        });
        for (const tpl of opTemplates) {
          const op = tpl.routingOperationId
            ? opMap.get(tpl.routingOperationId)
            : null;
          items.push({
            id: tpl.id,
            sourceTemplateId: tpl.id,
            sourceType: ProductionTaskSourceType.ROUTING_OPERATION,
            routingOperationId: tpl.routingOperationId,
            operationCode: op?.operationCode ?? null,
            operationName: op?.name ?? null,
            sequence: tpl.sequence,
            title: tpl.title,
            instructions: tpl.instructions,
            estimatedMinutes: tpl.estimatedMinutes,
            isRequired: tpl.isRequired,
            defaultRoleHint: tpl.defaultRoleHint,
            subtasks: tpl.subtasks.map((sub) => ({
              id: sub.id,
              sourceTemplateId: sub.id,
              sequence: sub.sequence,
              title: sub.title,
              instructions: sub.instructions,
              estimatedMinutes: sub.estimatedMinutes,
              isRequired: sub.isRequired,
              defaultRoleHint: sub.defaultRoleHint,
            })),
          });
        }
      }
    }

    return { items };
  }

  // ==========================================
  // Snapshot Templates into Batch on Creation
  // ==========================================

  async snapshotTemplatesForBatchTx(
    tx: Prisma.TransactionClient,
    tenant: AuthenticatedOrganization,
    batch: {
      id: string;
      batchNumber: string;
      locationId: string;
      priority: ProductionPriority;
      scheduledStartAt: Date | null;
      scheduledEndAt: Date | null;
    },
    options: {
      bomId?: string | null;
      routingId?: string | null;
      createdOperations?: Array<{
        id: string;
        routingOperationId: string | null;
        workCenterId: string;
        operationCode: string;
        name: string;
      }>;
      taskAssignments?: BatchTaskAssignmentInput[];
    },
  ): Promise<void> {
    if (!tx.productionTaskTemplate || !tx.productionBatchTask || !tx.productionBatchTaskEvent) {
      return;
    }

    const organizationId = tenant.organizationId;
    const now = new Date();
    const actorStaffId = await resolveActorStaffIdTx(
      tx,
      organizationId,
      tenant.userId,
    );

    const assignments = options.taskAssignments ?? [];
    const byTemplateId = new Map<string, BatchTaskAssignmentInput>();
    const adHocTopLevel: BatchTaskAssignmentInput[] = [];
    const adHocSubtasks: BatchTaskAssignmentInput[] = [];

    for (const a of assignments) {
      if (a.sourceTemplateId) {
        byTemplateId.set(a.sourceTemplateId, a);
      } else if (a.parentTaskRef) {
        adHocSubtasks.push(a);
      } else if (a.title?.trim()) {
        adHocTopLevel.push(a);
      }
    }

    // Validate all supplied staff IDs up front
    const uniqueStaffIds = Array.from(
      new Set(
        assignments
          .map((a) => a.assignedStaffId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    for (const staffId of uniqueStaffIds) {
      await this.validateStaffBelongsToOrgTx(tx, organizationId, staffId);
    }

    const opByRoutingOpId = new Map<
      string,
      { id: string; workCenterId: string; operationCode: string; name: string }
    >();
    for (const op of options.createdOperations ?? []) {
      if (op.routingOperationId) {
        opByRoutingOpId.set(op.routingOperationId, op);
      }
    }

    const templateRoots: Array<{
      tpl: Prisma.ProductionTaskTemplateGetPayload<{
        include: { subtasks: true };
      }>;
      sourceType: ProductionTaskSourceType;
      productionOperationId: string | null;
      workCenterId: string | null;
    }> = [];

    if (options.bomId) {
      const bomTpls = await tx.productionTaskTemplate.findMany({
        where: {
          organizationId,
          bomId: options.bomId,
          parentTemplateId: null,
          isActive: true,
        },
        include: {
          subtasks: {
            where: { isActive: true },
            orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
          },
        },
        orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
      });
      for (const tpl of bomTpls) {
        templateRoots.push({
          tpl,
          sourceType: ProductionTaskSourceType.RECIPE,
          productionOperationId: null,
          workCenterId: null,
        });
      }
    }

    if (options.routingId && opByRoutingOpId.size > 0) {
      const routingOpIds = Array.from(opByRoutingOpId.keys());
      const opTpls = await tx.productionTaskTemplate.findMany({
        where: {
          organizationId,
          routingOperationId: { in: routingOpIds },
          parentTemplateId: null,
          isActive: true,
        },
        include: {
          subtasks: {
            where: { isActive: true },
            orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
          },
        },
        orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
      });
      for (const tpl of opTpls) {
        const matchedOp = tpl.routingOperationId
          ? opByRoutingOpId.get(tpl.routingOperationId)
          : undefined;
        templateRoots.push({
          tpl,
          sourceType: ProductionTaskSourceType.ROUTING_OPERATION,
          productionOperationId: matchedOp?.id ?? null,
          workCenterId: matchedOp?.workCenterId ?? null,
        });
      }
    }

    const createdRootIdByTemplateId = new Map<string, string>();
    const createdRootIdsToSync: string[] = [];

    let seqCursor = 1;
    for (const entry of templateRoots) {
      const { tpl, sourceType, productionOperationId } = entry;
      const override = byTemplateId.get(tpl.id);
      const assignedStaffId = override?.assignedStaffId ?? null;
      const dueAt = override?.dueAt
        ? new Date(override.dueAt)
        : batch.scheduledEndAt ?? null;

      const rootTask = await tx.productionBatchTask.create({
        data: {
          organizationId,
          productionBatchId: batch.id,
          productionOperationId,
          sourceTemplateId: tpl.id,
          parentTaskId: null,
          sourceType,
          sequence: override?.sequence ?? seqCursor++,
          title: override?.title?.trim() || tpl.title,
          instructions:
            override?.instructions !== undefined
              ? override.instructions
              : tpl.instructions,
          estimatedMinutes: override?.estimatedMinutes ?? tpl.estimatedMinutes,
          isRequired: override?.isRequired ?? tpl.isRequired,
          status: ProductionBatchTaskStatus.TODO,
          assignedStaffId,
          assignedByUserId: assignedStaffId ? tenant.userId : null,
          assignedAt: assignedStaffId ? now : null,
          dueAt,
        },
      });
      createdRootIdByTemplateId.set(tpl.id, rootTask.id);

      await tx.productionBatchTaskEvent.create({
        data: {
          organizationId,
          batchTaskId: rootTask.id,
          productionBatchId: batch.id,
          eventType: assignedStaffId
            ? ProductionBatchTaskEventType.ASSIGNED
            : ProductionBatchTaskEventType.CREATED,
          actorUserId: tenant.userId,
          actorStaffId,
          toStaffId: assignedStaffId,
          toStatus: ProductionBatchTaskStatus.TODO,
          note: assignedStaffId
            ? `Created from ${sourceType === ProductionTaskSourceType.RECIPE ? "recipe" : "routing operation"} template and pre-assigned.`
            : `Created from ${sourceType === ProductionTaskSourceType.RECIPE ? "recipe" : "routing operation"} template.`,
        },
      });

      const subtaskIdsForSync: string[] = [];
      for (let j = 0; j < tpl.subtasks.length; j++) {
        const subTpl = tpl.subtasks[j];
        if (!subTpl) continue;
        const subOverride = byTemplateId.get(subTpl.id);
        const subAssignedStaffId =
          subOverride?.assignedStaffId !== undefined
            ? subOverride.assignedStaffId
            : override?.applyToSubtasks !== false
              ? assignedStaffId
              : null;
        const subDueAt = subOverride?.dueAt
          ? new Date(subOverride.dueAt)
          : dueAt;

        const subTask = await tx.productionBatchTask.create({
          data: {
            organizationId,
            productionBatchId: batch.id,
            productionOperationId,
            sourceTemplateId: subTpl.id,
            parentTaskId: rootTask.id,
            sourceType,
            sequence: subOverride?.sequence ?? j + 1,
            title: subOverride?.title?.trim() || subTpl.title,
            instructions:
              subOverride?.instructions !== undefined
                ? subOverride.instructions
                : subTpl.instructions,
            estimatedMinutes:
              subOverride?.estimatedMinutes ?? subTpl.estimatedMinutes,
            isRequired: subOverride?.isRequired ?? subTpl.isRequired,
            status: ProductionBatchTaskStatus.TODO,
            assignedStaffId: subAssignedStaffId,
            assignedByUserId: subAssignedStaffId ? tenant.userId : null,
            assignedAt: subAssignedStaffId ? now : null,
            dueAt: subDueAt,
          },
        });
        subtaskIdsForSync.push(subTask.id);

        await tx.productionBatchTaskEvent.create({
          data: {
            organizationId,
            batchTaskId: subTask.id,
            productionBatchId: batch.id,
            eventType: subAssignedStaffId
              ? ProductionBatchTaskEventType.ASSIGNED
              : ProductionBatchTaskEventType.CREATED,
            actorUserId: tenant.userId,
            actorStaffId,
            toStaffId: subAssignedStaffId,
            toStatus: ProductionBatchTaskStatus.TODO,
            note: subAssignedStaffId
              ? "Subtask created from template and pre-assigned."
              : "Subtask created from template.",
          },
        });
      }

      if (assignedStaffId || subtaskIdsForSync.length > 0) {
        createdRootIdsToSync.push(rootTask.id);
      }
    }

    // Create ad-hoc top-level tasks specified during batch prep
    for (const adHoc of adHocTopLevel) {
      const title = adHoc.title?.trim();
      if (!title) continue;
      const matchedOp = adHoc.routingOperationId
        ? opByRoutingOpId.get(adHoc.routingOperationId)
        : undefined;
      const assignedStaffId = adHoc.assignedStaffId ?? null;
      const dueAt = adHoc.dueAt
        ? new Date(adHoc.dueAt)
        : batch.scheduledEndAt ?? null;

      const rootTask = await tx.productionBatchTask.create({
        data: {
          organizationId,
          productionBatchId: batch.id,
          productionOperationId:
            adHoc.productionOperationId ?? matchedOp?.id ?? null,
          sourceTemplateId: null,
          parentTaskId: null,
          sourceType: ProductionTaskSourceType.AD_HOC,
          sequence: adHoc.sequence ?? seqCursor++,
          title,
          instructions: adHoc.instructions?.trim() || null,
          estimatedMinutes: Math.max(0, Math.floor(adHoc.estimatedMinutes ?? 0)),
          isRequired: adHoc.isRequired ?? true,
          status: ProductionBatchTaskStatus.TODO,
          assignedStaffId,
          assignedByUserId: assignedStaffId ? tenant.userId : null,
          assignedAt: assignedStaffId ? now : null,
          dueAt,
        },
      });

      await tx.productionBatchTaskEvent.create({
        data: {
          organizationId,
          batchTaskId: rootTask.id,
          productionBatchId: batch.id,
          eventType: assignedStaffId
            ? ProductionBatchTaskEventType.ASSIGNED
            : ProductionBatchTaskEventType.CREATED,
          actorUserId: tenant.userId,
          actorStaffId,
          toStaffId: assignedStaffId,
          toStatus: ProductionBatchTaskStatus.TODO,
          note: "Added during batch preparation.",
        },
      });

      if (assignedStaffId) {
        createdRootIdsToSync.push(rootTask.id);
      }
    }

    // Attach ad-hoc subtasks whose parentTaskRef matches a templateId
    for (const sub of adHocSubtasks) {
      const parentId = sub.parentTaskRef
        ? createdRootIdByTemplateId.get(sub.parentTaskRef)
        : null;
      const title = sub.title?.trim();
      if (!parentId || !title) continue;
      const assignedStaffId = sub.assignedStaffId ?? null;
      const subTask = await tx.productionBatchTask.create({
        data: {
          organizationId,
          productionBatchId: batch.id,
          parentTaskId: parentId,
          sourceType: ProductionTaskSourceType.AD_HOC,
          sequence: sub.sequence ?? 99,
          title,
          instructions: sub.instructions?.trim() || null,
          estimatedMinutes: Math.max(0, Math.floor(sub.estimatedMinutes ?? 0)),
          isRequired: sub.isRequired ?? true,
          status: ProductionBatchTaskStatus.TODO,
          assignedStaffId,
          assignedByUserId: assignedStaffId ? tenant.userId : null,
          assignedAt: assignedStaffId ? now : null,
          dueAt: sub.dueAt ? new Date(sub.dueAt) : null,
        },
      });
      await tx.productionBatchTaskEvent.create({
        data: {
          organizationId,
          batchTaskId: subTask.id,
          productionBatchId: batch.id,
          eventType: assignedStaffId
            ? ProductionBatchTaskEventType.ASSIGNED
            : ProductionBatchTaskEventType.CREATED,
          actorUserId: tenant.userId,
          actorStaffId,
          toStaffId: assignedStaffId,
          toStatus: ProductionBatchTaskStatus.TODO,
          note: "Subtask added during batch preparation.",
        },
      });
      if (!createdRootIdsToSync.includes(parentId)) {
        createdRootIdsToSync.push(parentId);
      }
    }

    // Sync any assigned top-level batch tasks to ERP WorkItems
    for (const rootId of createdRootIdsToSync) {
      await this.syncTaskToWorkItemTx(tx, organizationId, tenant.userId, rootId, {
        createOnlyIfAssigned: true,
        batchContext: batch,
      });
    }
  }

  // ==========================================
  // Sync ProductionBatchTask -> ERP WorkItem
  // ==========================================

  private async syncTaskToWorkItemTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    actorUserId: string,
    taskId: string,
    options?: {
      createOnlyIfAssigned?: boolean;
      batchContext?: {
        id: string;
        batchNumber: string;
        locationId: string;
        priority: ProductionPriority;
        scheduledStartAt: Date | null;
        scheduledEndAt: Date | null;
      };
    },
  ): Promise<void> {
    if (!tx.workItem) return;

    const current = await tx.productionBatchTask.findFirst({
      where: { id: taskId, organizationId },
      include: {
        subtasks: {
          orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
          include: {
            assignedStaff: { select: { displayName: true } },
            completedByStaff: { select: { displayName: true } },
          },
        },
        productionBatch: {
          select: {
            id: true,
            batchNumber: true,
            locationId: true,
            priority: true,
            scheduledStartAt: true,
            scheduledEndAt: true,
          },
        },
        productionOperation: {
          select: { id: true, operationCode: true, name: true, workCenterId: true },
        },
      },
    });
    if (!current) return;

    // If a subtask changed, sync its parent top-level task's WorkItem checklist instead.
    if (current.parentTaskId) {
      await this.syncTaskToWorkItemTx(
        tx,
        organizationId,
        actorUserId,
        current.parentTaskId,
        options,
      );
      return;
    }

    const batch = options?.batchContext ?? current.productionBatch;
    const checklist = buildWorkItemChecklistFromSubtasks(current.subtasks);
    const workItemStatus = mapBatchTaskStatusToWorkItemStatus(current.status);
    const titlePrefix = current.productionOperation
      ? `${batch.batchNumber} / ${current.productionOperation.operationCode}`
      : batch.batchNumber;
    const workItemTitle = `${titlePrefix}: ${current.title}`;

    const metadata: Record<string, unknown> = {
      batchTaskId: current.id,
      batchNumber: batch.batchNumber,
      sourceType: current.sourceType,
      isRequired: current.isRequired,
      project: "Production Floor",
      sectionLabel: current.productionOperation
        ? `${current.productionOperation.operationCode} · ${current.productionOperation.name}`
        : batch.batchNumber,
      linkedEntity: batch.batchNumber,
    };

    if (current.workItemId) {
      const existingWi = await tx.workItem.findFirst({
        where: { id: current.workItemId, organizationId },
        select: { id: true, metadata: true, startedAt: true, completedAt: true },
      });
      if (existingWi) {
        const mergedMeta =
          existingWi.metadata &&
          typeof existingWi.metadata === "object" &&
          !Array.isArray(existingWi.metadata)
            ? { ...(existingWi.metadata as Record<string, unknown>), ...metadata }
            : metadata;
        await tx.workItem.update({
          where: { id: existingWi.id },
          data: {
            title: workItemTitle,
            description: current.instructions ?? null,
            status: workItemStatus,
            assignedStaffId: current.assignedStaffId,
            assignedByUserId: current.assignedStaffId ? actorUserId : null,
            estimatedMinutes: Math.max(0, current.estimatedMinutes),
            dueAt: current.dueAt ?? batch.scheduledEndAt ?? null,
            startedAt: current.startedAt ?? existingWi.startedAt,
            completedAt:
              workItemStatus === WorkItemStatus.DONE
                ? (current.completedAt ?? current.waivedAt ?? new Date())
                : null,
            completionNotes:
              current.waivedReason
                ? `Waived: ${current.waivedReason}`
                : (current.completionNotes ?? null),
            checklist: checklist as unknown as Prisma.InputJsonValue,
            metadata: mergedMeta as Prisma.InputJsonValue,
          },
        });
        return;
      }
    }

    if (options?.createOnlyIfAssigned && !current.assignedStaffId) {
      return;
    }

    if (!current.assignedStaffId) {
      return;
    }

    const createdWi = await tx.workItem.create({
      data: {
        organizationId,
        itemNumber: generateWorkItemNumber(),
        title: workItemTitle,
        description: current.instructions ?? null,
        sourceType: WorkItemSourceType.PRODUCTION_OPERATION,
        status: workItemStatus,
        priority: mapBatchPriorityToWorkItem(batch.priority),
        locationId: batch.locationId,
        assignedStaffId: current.assignedStaffId,
        assignedByUserId: actorUserId,
        createdByUserId: actorUserId,
        workCenterId: current.productionOperation?.workCenterId ?? null,
        productionBatchId: batch.id,
        productionOperationId: current.productionOperation?.id ?? null,
        estimatedMinutes: Math.max(0, current.estimatedMinutes),
        scheduledStartAt: batch.scheduledStartAt ?? null,
        scheduledEndAt: batch.scheduledEndAt ?? null,
        dueAt: current.dueAt ?? batch.scheduledEndAt ?? null,
        startedAt: current.startedAt,
        completedAt:
          workItemStatus === WorkItemStatus.DONE
            ? (current.completedAt ?? current.waivedAt ?? new Date())
            : null,
        checklist: checklist as unknown as Prisma.InputJsonValue,
        metadata: metadata as Prisma.InputJsonValue,
        tags: ["production", batch.batchNumber],
      },
      select: { id: true },
    });

    await tx.productionBatchTask.update({
      where: { id: current.id },
      data: { workItemId: createdWi.id },
    });
  }

  // ==========================================
  // Required Task Gate on Batch Completion
  // ==========================================

  async assertRequiredTasksCompletedTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    batchId: string,
  ): Promise<void> {
    if (!tx.productionBatchTask) return;

    const openRequired = await tx.productionBatchTask.findMany({
      where: {
        organizationId,
        productionBatchId: batchId,
        isRequired: true,
        status: {
          in: [
            ProductionBatchTaskStatus.TODO,
            ProductionBatchTaskStatus.IN_PROGRESS,
          ],
        },
      },
      include: {
        assignedStaff: { select: STAFF_SUMMARY_SELECT },
        parentTask: { select: { id: true, title: true } },
      },
      orderBy: [{ parentTaskId: "asc" }, { sequence: "asc" }, { createdAt: "asc" }],
    });

    if (openRequired.length === 0) {
      return;
    }

    throw new BadRequestException({
      code: "REQUIRED_TASKS_INCOMPLETE",
      message: `${openRequired.length} required production ${openRequired.length === 1 ? "task is" : "tasks are"} not yet signed off or waived.`,
      blockingTasks: openRequired.map((t) => ({
        id: t.id,
        parentTaskId: t.parentTaskId,
        parentTitle: t.parentTask?.title ?? null,
        title: t.title,
        status: t.status,
        isRequired: t.isRequired,
        sourceType: t.sourceType,
        productionOperationId: t.productionOperationId,
        assignedStaff: t.assignedStaff,
        dueAt: t.dueAt ? t.dueAt.toISOString() : null,
        workItemId: t.workItemId,
      })),
    });
  }

  // ==========================================
  // Batch Task Read & Mutations
  // ==========================================

  async getBatchTasks(tenant: AuthenticatedOrganization, batchId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const batch = await this.prismaService.scoped.productionBatch.findFirst({
      where: { id: batchId, organizationId },
      select: { id: true, batchNumber: true, status: true },
    });
    if (!batch) {
      throw new NotFoundException("Production batch was not found.");
    }

    const roots = await this.prismaService.scoped.productionBatchTask.findMany({
      where: {
        organizationId,
        productionBatchId: batchId,
        parentTaskId: null,
      },
      include: {
        assignedStaff: { select: STAFF_SUMMARY_SELECT },
        completedByStaff: { select: STAFF_SUMMARY_SELECT },
        productionOperation: {
          select: { id: true, operationCode: true, name: true, sequence: true },
        },
        workItem: { select: WORK_ITEM_SUMMARY_SELECT },
        subtasks: {
          include: {
            assignedStaff: { select: STAFF_SUMMARY_SELECT },
            completedByStaff: { select: STAFF_SUMMARY_SELECT },
            productionOperation: {
              select: { id: true, operationCode: true, name: true, sequence: true },
            },
          },
          orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
        },
      },
      orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
    });

    const summary: BatchTaskReadinessSummary = {
      totalTasks: 0,
      topLevelTotal: roots.length,
      subtaskTotal: 0,
      requiredTotal: 0,
      requiredDone: 0,
      requiredOpen: 0,
      unassignedCount: 0,
      doneCount: 0,
      waivedCount: 0,
      inProgressCount: 0,
      todoCount: 0,
      canCompleteBatch: true,
      blockingItems: [],
    };

    const tally = (
      t: {
        id: string;
        parentTaskId: string | null;
        title: string;
        status: ProductionBatchTaskStatus;
        isRequired: boolean;
        sourceType: ProductionTaskSourceType;
        productionOperationId: string | null;
        assignedStaffId: string | null;
        assignedStaff: {
          id: string;
          displayName: string;
          employeeCode: string | null;
          jobTitle: string | null;
        } | null;
        dueAt: Date | null;
        workItemId: string | null;
      },
      parentTitle: string | null,
    ) => {
      summary.totalTasks += 1;
      if (!t.assignedStaffId && t.status !== ProductionBatchTaskStatus.CANCELLED) {
        summary.unassignedCount += 1;
      }
      if (t.status === ProductionBatchTaskStatus.DONE) summary.doneCount += 1;
      else if (t.status === ProductionBatchTaskStatus.WAIVED) summary.waivedCount += 1;
      else if (t.status === ProductionBatchTaskStatus.IN_PROGRESS) summary.inProgressCount += 1;
      else if (t.status === ProductionBatchTaskStatus.TODO) summary.todoCount += 1;

      if (t.isRequired && t.status !== ProductionBatchTaskStatus.CANCELLED) {
        summary.requiredTotal += 1;
        if (
          t.status === ProductionBatchTaskStatus.DONE ||
          t.status === ProductionBatchTaskStatus.WAIVED
        ) {
          summary.requiredDone += 1;
        } else {
          summary.requiredOpen += 1;
          summary.blockingItems.push({
            id: t.id,
            parentTaskId: t.parentTaskId,
            parentTitle,
            title: t.title,
            status: t.status,
            isRequired: t.isRequired,
            sourceType: t.sourceType,
            productionOperationId: t.productionOperationId,
            assignedStaff: t.assignedStaff,
            dueAt: t.dueAt ? t.dueAt.toISOString() : null,
            workItemId: t.workItemId,
          });
        }
      }
    };

    for (const root of roots) {
      tally(root, null);
      summary.subtaskTotal += root.subtasks.length;
      for (const sub of root.subtasks) {
        tally(sub, root.title);
      }
    }
    summary.canCompleteBatch = summary.blockingItems.length === 0;

    return { batch, items: roots, summary };
  }

  async createBatchTask(
    tenant: AuthenticatedOrganization,
    batchId: string,
    input: CreateBatchTaskInput,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const batch = await tx.productionBatch.findFirst({
        where: { id: batchId, organizationId },
        select: {
          id: true,
          batchNumber: true,
          locationId: true,
          priority: true,
          scheduledStartAt: true,
          scheduledEndAt: true,
        },
      });
      if (!batch) {
        throw new NotFoundException("Production batch was not found.");
      }

      if (input.parentTaskId) {
        const parent = await tx.productionBatchTask.findFirst({
          where: {
            id: input.parentTaskId,
            productionBatchId: batchId,
            organizationId,
            parentTaskId: null,
          },
          select: { id: true },
        });
        if (!parent) {
          throw new BadRequestException("Parent batch task was not found.");
        }
      }

      const assignedStaffId = await this.validateStaffBelongsToOrgTx(
        tx,
        organizationId,
        input.assignedStaffId,
      );
      const actorStaffId = await resolveActorStaffIdTx(
        tx,
        organizationId,
        tenant.userId,
      );
      const now = new Date();

      const maxSeq = await tx.productionBatchTask.aggregate({
        where: {
          organizationId,
          productionBatchId: batchId,
          parentTaskId: input.parentTaskId ?? null,
        },
        _max: { sequence: true },
      });

      const created = await tx.productionBatchTask.create({
        data: {
          organizationId,
          productionBatchId: batchId,
          productionOperationId: input.productionOperationId ?? null,
          parentTaskId: input.parentTaskId ?? null,
          sourceType: ProductionTaskSourceType.AD_HOC,
          sequence: input.sequence ?? (maxSeq._max.sequence ?? 0) + 1,
          title: input.title.trim(),
          instructions: input.instructions?.trim() || null,
          estimatedMinutes: Math.max(0, Math.floor(input.estimatedMinutes ?? 0)),
          isRequired: input.isRequired ?? true,
          status: ProductionBatchTaskStatus.TODO,
          assignedStaffId,
          assignedByUserId: assignedStaffId ? tenant.userId : null,
          assignedAt: assignedStaffId ? now : null,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
        },
      });

      await tx.productionBatchTaskEvent.create({
        data: {
          organizationId,
          batchTaskId: created.id,
          productionBatchId: batchId,
          eventType: assignedStaffId
            ? ProductionBatchTaskEventType.ASSIGNED
            : ProductionBatchTaskEventType.CREATED,
          actorUserId: tenant.userId,
          actorStaffId,
          toStaffId: assignedStaffId,
          toStatus: ProductionBatchTaskStatus.TODO,
          note: input.parentTaskId
            ? "Ad-hoc subtask added to batch."
            : "Ad-hoc task added to batch.",
        },
      });

      if (assignedStaffId || input.parentTaskId) {
        await this.syncTaskToWorkItemTx(
          tx,
          organizationId,
          tenant.userId,
          created.id,
          { createOnlyIfAssigned: true, batchContext: batch },
        );
      }

      return tx.productionBatchTask.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          assignedStaff: { select: STAFF_SUMMARY_SELECT },
          completedByStaff: { select: STAFF_SUMMARY_SELECT },
          workItem: { select: WORK_ITEM_SUMMARY_SELECT },
          subtasks: {
            include: {
              assignedStaff: { select: STAFF_SUMMARY_SELECT },
              completedByStaff: { select: STAFF_SUMMARY_SELECT },
            },
            orderBy: [{ sequence: "asc" }],
          },
        },
      });
    });
  }

  async updateBatchTask(
    tenant: AuthenticatedOrganization,
    batchId: string,
    taskId: string,
    input: UpdateBatchTaskInput,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.productionBatchTask.findFirst({
        where: { id: taskId, productionBatchId: batchId, organizationId },
        include: { subtasks: { select: { id: true, assignedStaffId: true } } },
      });
      if (!existing) {
        throw new NotFoundException("Production batch task was not found.");
      }

      const actorStaffId = await resolveActorStaffIdTx(
        tx,
        organizationId,
        tenant.userId,
      );
      const now = new Date();
      const data: Prisma.ProductionBatchTaskUncheckedUpdateInput = {};

      if (input.title !== undefined) data.title = input.title.trim();
      if (input.instructions !== undefined) {
        data.instructions = input.instructions?.trim() || null;
      }
      if (input.estimatedMinutes !== undefined) {
        data.estimatedMinutes = Math.max(0, Math.floor(input.estimatedMinutes));
      }
      if (input.isRequired !== undefined) data.isRequired = input.isRequired;
      if (input.dueAt !== undefined) {
        data.dueAt = input.dueAt ? new Date(input.dueAt) : null;
      }

      let assignmentChanged = false;
      let nextStaffId: string | null | undefined;
      if (input.assignedStaffId !== undefined) {
        nextStaffId = await this.validateStaffBelongsToOrgTx(
          tx,
          organizationId,
          input.assignedStaffId,
        );
        if (nextStaffId !== existing.assignedStaffId) {
          assignmentChanged = true;
          data.assignedStaffId = nextStaffId;
          data.assignedByUserId = nextStaffId ? tenant.userId : null;
          data.assignedAt = nextStaffId ? now : null;
        }
      }

      const updated = await tx.productionBatchTask.update({
        where: { id: existing.id },
        data,
      });

      if (assignmentChanged) {
        await tx.productionBatchTaskEvent.create({
          data: {
            organizationId,
            batchTaskId: existing.id,
            productionBatchId: batchId,
            eventType: existing.assignedStaffId
              ? ProductionBatchTaskEventType.REASSIGNED
              : ProductionBatchTaskEventType.ASSIGNED,
            actorUserId: tenant.userId,
            actorStaffId,
            fromStaffId: existing.assignedStaffId,
            toStaffId: nextStaffId ?? null,
            note: input.note?.trim() || null,
          },
        });

        if (input.applyToSubtasks && existing.subtasks.length > 0) {
          for (const sub of existing.subtasks) {
            if (sub.assignedStaffId === nextStaffId) continue;
            await tx.productionBatchTask.update({
              where: { id: sub.id },
              data: {
                assignedStaffId: nextStaffId ?? null,
                assignedByUserId: nextStaffId ? tenant.userId : null,
                assignedAt: nextStaffId ? now : null,
              },
            });
            await tx.productionBatchTaskEvent.create({
              data: {
                organizationId,
                batchTaskId: sub.id,
                productionBatchId: batchId,
                eventType: sub.assignedStaffId
                  ? ProductionBatchTaskEventType.REASSIGNED
                  : ProductionBatchTaskEventType.ASSIGNED,
                actorUserId: tenant.userId,
                actorStaffId,
                fromStaffId: sub.assignedStaffId,
                toStaffId: nextStaffId ?? null,
                note: input.note?.trim() || "Cascaded from parent task assignment.",
              },
            });
          }
        }
      } else if (Object.keys(data).length > 0) {
        await tx.productionBatchTaskEvent.create({
          data: {
            organizationId,
            batchTaskId: existing.id,
            productionBatchId: batchId,
            eventType: ProductionBatchTaskEventType.UPDATED,
            actorUserId: tenant.userId,
            actorStaffId,
            note: input.note?.trim() || "Task details updated.",
          },
        });
      }

      await this.syncTaskToWorkItemTx(
        tx,
        organizationId,
        tenant.userId,
        updated.id,
        { createOnlyIfAssigned: true },
      );

      return tx.productionBatchTask.findUniqueOrThrow({
        where: { id: updated.id },
        include: {
          assignedStaff: { select: STAFF_SUMMARY_SELECT },
          completedByStaff: { select: STAFF_SUMMARY_SELECT },
          workItem: { select: WORK_ITEM_SUMMARY_SELECT },
          subtasks: {
            include: {
              assignedStaff: { select: STAFF_SUMMARY_SELECT },
              completedByStaff: { select: STAFF_SUMMARY_SELECT },
            },
            orderBy: [{ sequence: "asc" }],
          },
        },
      });
    });
  }

  async bulkAssignBatchTasks(
    tenant: AuthenticatedOrganization,
    batchId: string,
    input: BulkAssignBatchTasksInput,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const batch = await tx.productionBatch.findFirst({
        where: { id: batchId, organizationId },
        select: { id: true },
      });
      if (!batch) {
        throw new NotFoundException("Production batch was not found.");
      }

      const assignedStaffId = await this.validateStaffBelongsToOrgTx(
        tx,
        organizationId,
        input.assignedStaffId,
      );
      const actorStaffId = await resolveActorStaffIdTx(
        tx,
        organizationId,
        tenant.userId,
      );
      const now = new Date();

      const tasks = await tx.productionBatchTask.findMany({
        where: {
          organizationId,
          productionBatchId: batchId,
          id: { in: input.taskIds },
        },
        include: { subtasks: { select: { id: true, assignedStaffId: true } } },
      });

      const rootIdsToSync = new Set<string>();
      let updatedCount = 0;

      for (const task of tasks) {
        if (task.assignedStaffId !== assignedStaffId) {
          await tx.productionBatchTask.update({
            where: { id: task.id },
            data: {
              assignedStaffId,
              assignedByUserId: assignedStaffId ? tenant.userId : null,
              assignedAt: assignedStaffId ? now : null,
            },
          });
          await tx.productionBatchTaskEvent.create({
            data: {
              organizationId,
              batchTaskId: task.id,
              productionBatchId: batchId,
              eventType: task.assignedStaffId
                ? ProductionBatchTaskEventType.REASSIGNED
                : ProductionBatchTaskEventType.ASSIGNED,
              actorUserId: tenant.userId,
              actorStaffId,
              fromStaffId: task.assignedStaffId,
              toStaffId: assignedStaffId,
              note: input.note?.trim() || "Bulk assignment update.",
            },
          });
          updatedCount += 1;
          rootIdsToSync.add(task.parentTaskId ?? task.id);
        }

        if (input.applyToSubtasks && task.subtasks.length > 0) {
          for (const sub of task.subtasks) {
            if (sub.assignedStaffId === assignedStaffId) continue;
            await tx.productionBatchTask.update({
              where: { id: sub.id },
              data: {
                assignedStaffId,
                assignedByUserId: assignedStaffId ? tenant.userId : null,
                assignedAt: assignedStaffId ? now : null,
              },
            });
            await tx.productionBatchTaskEvent.create({
              data: {
                organizationId,
                batchTaskId: sub.id,
                productionBatchId: batchId,
                eventType: sub.assignedStaffId
                  ? ProductionBatchTaskEventType.REASSIGNED
                  : ProductionBatchTaskEventType.ASSIGNED,
                actorUserId: tenant.userId,
                actorStaffId,
                fromStaffId: sub.assignedStaffId,
                toStaffId: assignedStaffId,
                note: input.note?.trim() || "Bulk assignment cascaded to subtask.",
              },
            });
            updatedCount += 1;
            rootIdsToSync.add(task.id);
          }
        }
      }

      for (const rootId of rootIdsToSync) {
        await this.syncTaskToWorkItemTx(
          tx,
          organizationId,
          tenant.userId,
          rootId,
          { createOnlyIfAssigned: true },
        );
      }

      return { updatedCount, assignedStaffId };
    });
  }

  async startBatchTask(
    tenant: AuthenticatedOrganization,
    batchId: string,
    taskId: string,
    note?: string | null,
  ) {
    return this.transitionTaskStatus(tenant, batchId, taskId, {
      targetStatus: ProductionBatchTaskStatus.IN_PROGRESS,
      eventType: ProductionBatchTaskEventType.STARTED,
      note,
    });
  }

  async completeBatchTask(
    tenant: AuthenticatedOrganization,
    batchId: string,
    taskId: string,
    completionNotes?: string | null,
  ) {
    return this.transitionTaskStatus(tenant, batchId, taskId, {
      targetStatus: ProductionBatchTaskStatus.DONE,
      eventType: ProductionBatchTaskEventType.COMPLETED,
      completionNotes,
      note: completionNotes,
    });
  }

  async reopenBatchTask(
    tenant: AuthenticatedOrganization,
    batchId: string,
    taskId: string,
    note?: string | null,
  ) {
    return this.transitionTaskStatus(tenant, batchId, taskId, {
      targetStatus: ProductionBatchTaskStatus.TODO,
      eventType: ProductionBatchTaskEventType.REOPENED,
      note,
    });
  }

  async waiveBatchTask(
    tenant: AuthenticatedOrganization,
    batchId: string,
    taskId: string,
    reason: string,
  ) {
    this.assertCanWaive(tenant);
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3) {
      throw new BadRequestException(
        "A waiver reason (at least 3 characters) is required.",
      );
    }
    return this.transitionTaskStatus(tenant, batchId, taskId, {
      targetStatus: ProductionBatchTaskStatus.WAIVED,
      eventType: ProductionBatchTaskEventType.WAIVED,
      waivedReason: trimmedReason,
      note: trimmedReason,
    });
  }

  private async transitionTaskStatus(
    tenant: AuthenticatedOrganization,
    batchId: string,
    taskId: string,
    params: {
      targetStatus: ProductionBatchTaskStatus;
      eventType: ProductionBatchTaskEventType;
      completionNotes?: string | null;
      waivedReason?: string | null;
      note?: string | null;
    },
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.productionBatchTask.findFirst({
        where: { id: taskId, productionBatchId: batchId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Production batch task was not found.");
      }

      const actorStaffId = await resolveActorStaffIdTx(
        tx,
        organizationId,
        tenant.userId,
      );
      const now = new Date();
      const data: Prisma.ProductionBatchTaskUncheckedUpdateInput = {
        status: params.targetStatus,
      };

      if (params.targetStatus === ProductionBatchTaskStatus.IN_PROGRESS) {
        data.startedAt = existing.startedAt ?? now;
      } else if (params.targetStatus === ProductionBatchTaskStatus.DONE) {
        data.startedAt = existing.startedAt ?? now;
        data.completedAt = now;
        data.completedByUserId = tenant.userId;
        data.completedByStaffId = actorStaffId;
        if (params.completionNotes !== undefined) {
          data.completionNotes = params.completionNotes?.trim() || null;
        }
        data.waivedAt = null;
        data.waivedByUserId = null;
        data.waivedReason = null;
      } else if (params.targetStatus === ProductionBatchTaskStatus.WAIVED) {
        data.waivedAt = now;
        data.waivedByUserId = tenant.userId;
        data.waivedReason = params.waivedReason ?? null;
      } else if (params.targetStatus === ProductionBatchTaskStatus.TODO) {
        data.completedAt = null;
        data.completedByUserId = null;
        data.completedByStaffId = null;
        data.waivedAt = null;
        data.waivedByUserId = null;
        data.waivedReason = null;
      }

      await tx.productionBatchTask.update({
        where: { id: existing.id },
        data,
      });

      await tx.productionBatchTaskEvent.create({
        data: {
          organizationId,
          batchTaskId: existing.id,
          productionBatchId: batchId,
          eventType: params.eventType,
          actorUserId: tenant.userId,
          actorStaffId,
          fromStatus: existing.status,
          toStatus: params.targetStatus,
          note: params.note?.trim() || null,
        },
      });

      await this.syncTaskToWorkItemTx(
        tx,
        organizationId,
        tenant.userId,
        existing.id,
        { createOnlyIfAssigned: true },
      );

      return tx.productionBatchTask.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          assignedStaff: { select: STAFF_SUMMARY_SELECT },
          completedByStaff: { select: STAFF_SUMMARY_SELECT },
          workItem: { select: WORK_ITEM_SUMMARY_SELECT },
          subtasks: {
            include: {
              assignedStaff: { select: STAFF_SUMMARY_SELECT },
              completedByStaff: { select: STAFF_SUMMARY_SELECT },
            },
            orderBy: [{ sequence: "asc" }],
          },
        },
      });
    });
  }

  async listBatchTaskEvents(
    tenant: AuthenticatedOrganization,
    batchId: string,
    taskId?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const batch = await this.prismaService.scoped.productionBatch.findFirst({
      where: { id: batchId, organizationId },
      select: { id: true },
    });
    if (!batch) {
      throw new NotFoundException("Production batch was not found.");
    }

    const items = await this.prismaService.scoped.productionBatchTaskEvent.findMany({
      where: {
        organizationId,
        productionBatchId: batchId,
        ...(taskId ? { batchTaskId: taskId } : {}),
      },
      include: {
        batchTask: {
          select: { id: true, title: true, parentTaskId: true },
        },
        actorStaff: { select: STAFF_SUMMARY_SELECT },
        fromStaff: { select: STAFF_SUMMARY_SELECT },
        toStaff: { select: STAFF_SUMMARY_SELECT },
      },
      orderBy: { createdAt: "desc" },
      take: 250,
    });

    return { items };
  }
}
