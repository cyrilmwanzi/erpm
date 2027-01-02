import {
  Prisma,
  ProductionBatchTaskEventType,
  ProductionBatchTaskStatus,
  WorkItemStatus,
} from "@scace/db";

export interface WorkItemChecklistEntry {
  id: string;
  batchSubtaskId?: string;
  label: string;
  title: string;
  done: boolean;
  completed: boolean;
  isRequired?: boolean;
  assignedStaffId?: string | null;
  assigneeName?: string | null;
  completedAt?: string | null;
  completedByName?: string | null;
}

export function buildWorkItemChecklistFromSubtasks(
  subtasks: Array<{
    id: string;
    title: string;
    status: ProductionBatchTaskStatus;
    isRequired: boolean;
    assignedStaffId: string | null;
    assignedStaff?: { displayName: string } | null;
    completedAt: Date | null;
    completedByStaff?: { displayName: string } | null;
  }>,
): WorkItemChecklistEntry[] {
  return subtasks.map((sub) => {
    const done =
      sub.status === ProductionBatchTaskStatus.DONE ||
      sub.status === ProductionBatchTaskStatus.WAIVED;
    return {
      id: sub.id,
      batchSubtaskId: sub.id,
      label: sub.title,
      title: sub.title,
      done,
      completed: done,
      isRequired: sub.isRequired,
      assignedStaffId: sub.assignedStaffId,
      assigneeName: sub.assignedStaff?.displayName ?? null,
      completedAt: sub.completedAt ? sub.completedAt.toISOString() : null,
      completedByName: sub.completedByStaff?.displayName ?? null,
    };
  });
}

export function mapBatchTaskStatusToWorkItemStatus(
  status: ProductionBatchTaskStatus,
): WorkItemStatus {
  switch (status) {
    case ProductionBatchTaskStatus.DONE:
    case ProductionBatchTaskStatus.WAIVED:
      return WorkItemStatus.DONE;
    case ProductionBatchTaskStatus.IN_PROGRESS:
      return WorkItemStatus.IN_PROGRESS;
    case ProductionBatchTaskStatus.CANCELLED:
      return WorkItemStatus.CANCELLED;
    case ProductionBatchTaskStatus.TODO:
    default:
      return WorkItemStatus.TODO;
  }
}

export function mapWorkItemStatusToBatchTaskStatus(
  status: WorkItemStatus,
): ProductionBatchTaskStatus | null {
  switch (status) {
    case WorkItemStatus.DONE:
      return ProductionBatchTaskStatus.DONE;
    case WorkItemStatus.IN_PROGRESS:
    case WorkItemStatus.IN_REVIEW:
      return ProductionBatchTaskStatus.IN_PROGRESS;
    case WorkItemStatus.CANCELLED:
      return ProductionBatchTaskStatus.CANCELLED;
    case WorkItemStatus.TODO:
    case WorkItemStatus.BACKLOG:
      return ProductionBatchTaskStatus.TODO;
    default:
      return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export async function resolveActorStaffIdTx(
  tx: Prisma.TransactionClient,
  organizationId: string,
  userId?: string | null,
): Promise<string | null> {
  if (!userId || !tx.staffProfile) return null;
  const staff = await tx.staffProfile.findFirst({
    where: { organizationId, userId },
    select: { id: true },
  });
  return staff?.id ?? null;
}

/**
 * Mirrors updates made in the ERP Workforce WorkItem view back into the linked
 * ProductionBatchTask and its subtasks (matched by checklist item id/batchSubtaskId).
 * Guarded so it is a safe no-op if the WorkItem is not linked to a batch task.
 */
export async function syncBatchTaskFromWorkItemUpdateTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    actorUserId?: string | null;
    workItem: {
      id: string;
      status: WorkItemStatus;
      assignedStaffId: string | null;
      checklist?: unknown;
      metadata?: unknown;
      completionNotes?: string | null;
    };
    syncAssignee?: boolean;
    syncStatus?: boolean;
    syncChecklist?: boolean;
  },
): Promise<void> {
  if (!tx.productionBatchTask || !tx.productionBatchTaskEvent) {
    return;
  }

  const meta = asRecord(params.workItem.metadata);
  const metaBatchTaskId =
    typeof meta?.batchTaskId === "string" && meta.batchTaskId.trim()
      ? meta.batchTaskId.trim()
      : null;

  const task = await tx.productionBatchTask.findFirst({
    where: {
      organizationId: params.organizationId,
      parentTaskId: null,
      OR: [
        { workItemId: params.workItem.id },
        ...(metaBatchTaskId ? [{ id: metaBatchTaskId }] : []),
      ],
    },
    include: {
      subtasks: {
        orderBy: { sequence: "asc" },
      },
    },
  });

  if (!task) return;

  const now = new Date();
  const actorStaffId = await resolveActorStaffIdTx(
    tx,
    params.organizationId,
    params.actorUserId,
  );

  const taskUpdates: Prisma.ProductionBatchTaskUncheckedUpdateInput = {};
  const eventsToCreate: Prisma.ProductionBatchTaskEventUncheckedCreateInput[] = [];

  if (
    params.syncAssignee &&
    params.workItem.assignedStaffId !== task.assignedStaffId
  ) {
    taskUpdates.assignedStaffId = params.workItem.assignedStaffId;
    taskUpdates.assignedByUserId = params.actorUserId ?? null;
    taskUpdates.assignedAt = params.workItem.assignedStaffId ? now : null;
    eventsToCreate.push({
      organizationId: params.organizationId,
      batchTaskId: task.id,
      productionBatchId: task.productionBatchId,
      eventType: ProductionBatchTaskEventType.SYNCED_FROM_WORKITEM,
      actorUserId: params.actorUserId ?? null,
      actorStaffId,
      fromStaffId: task.assignedStaffId,
      toStaffId: params.workItem.assignedStaffId,
      note: params.workItem.assignedStaffId
        ? "Assignee updated from ERP Workforce task."
        : "Assignee cleared from ERP Workforce task.",
      metadata: { workItemId: params.workItem.id } as Prisma.InputJsonValue,
    });
  }

  if (params.syncStatus) {
    const mappedStatus = mapWorkItemStatusToBatchTaskStatus(
      params.workItem.status,
    );
    // Do not downgrade a supervisor WAIVED task when a WorkItem mirrors DONE.
    const shouldSkipWaived =
      task.status === ProductionBatchTaskStatus.WAIVED &&
      mappedStatus === ProductionBatchTaskStatus.DONE;

    if (mappedStatus && mappedStatus !== task.status && !shouldSkipWaived) {
      taskUpdates.status = mappedStatus;
      if (mappedStatus === ProductionBatchTaskStatus.IN_PROGRESS && !task.startedAt) {
        taskUpdates.startedAt = now;
      }
      if (mappedStatus === ProductionBatchTaskStatus.DONE) {
        taskUpdates.startedAt = task.startedAt ?? now;
        taskUpdates.completedAt = now;
        taskUpdates.completedByUserId = params.actorUserId ?? null;
        taskUpdates.completedByStaffId = actorStaffId;
        if (params.workItem.completionNotes !== undefined) {
          taskUpdates.completionNotes = params.workItem.completionNotes;
        }
      } else if (mappedStatus === ProductionBatchTaskStatus.TODO) {
        taskUpdates.completedAt = null;
        taskUpdates.completedByUserId = null;
        taskUpdates.completedByStaffId = null;
      }

      eventsToCreate.push({
        organizationId: params.organizationId,
        batchTaskId: task.id,
        productionBatchId: task.productionBatchId,
        eventType: ProductionBatchTaskEventType.SYNCED_FROM_WORKITEM,
        actorUserId: params.actorUserId ?? null,
        actorStaffId,
        fromStatus: task.status,
        toStatus: mappedStatus,
        note: `Status synced from ERP Workforce task (${params.workItem.status}).`,
        metadata: { workItemId: params.workItem.id } as Prisma.InputJsonValue,
      });
    }
  }

  if (Object.keys(taskUpdates).length > 0) {
    await tx.productionBatchTask.update({
      where: { id: task.id },
      data: taskUpdates,
    });
  }

  if (params.syncChecklist && Array.isArray(params.workItem.checklist)) {
    const subtasksById = new Map(task.subtasks.map((s) => [s.id, s]));
    for (const rawEntry of params.workItem.checklist) {
      const entry = asRecord(rawEntry);
      if (!entry) continue;
      const candidateId =
        typeof entry.batchSubtaskId === "string" && entry.batchSubtaskId
          ? entry.batchSubtaskId
          : typeof entry.id === "string" && entry.id
            ? entry.id
            : null;
      if (!candidateId) continue;
      const sub = subtasksById.get(candidateId);
      if (!sub) continue;

      const isDone = Boolean(entry.done ?? entry.completed);
      if (isDone && sub.status !== ProductionBatchTaskStatus.DONE && sub.status !== ProductionBatchTaskStatus.WAIVED) {
        await tx.productionBatchTask.update({
          where: { id: sub.id },
          data: {
            status: ProductionBatchTaskStatus.DONE,
            startedAt: sub.startedAt ?? now,
            completedAt: now,
            completedByUserId: params.actorUserId ?? null,
            completedByStaffId: actorStaffId,
          },
        });
        eventsToCreate.push({
          organizationId: params.organizationId,
          batchTaskId: sub.id,
          productionBatchId: task.productionBatchId,
          eventType: ProductionBatchTaskEventType.SYNCED_FROM_WORKITEM,
          actorUserId: params.actorUserId ?? null,
          actorStaffId,
          fromStatus: sub.status,
          toStatus: ProductionBatchTaskStatus.DONE,
          note: "Subtask checked off in ERP Workforce task checklist.",
          metadata: { workItemId: params.workItem.id } as Prisma.InputJsonValue,
        });
      } else if (!isDone && sub.status === ProductionBatchTaskStatus.DONE) {
        await tx.productionBatchTask.update({
          where: { id: sub.id },
          data: {
            status: ProductionBatchTaskStatus.TODO,
            completedAt: null,
            completedByUserId: null,
            completedByStaffId: null,
          },
        });
        eventsToCreate.push({
          organizationId: params.organizationId,
          batchTaskId: sub.id,
          productionBatchId: task.productionBatchId,
          eventType: ProductionBatchTaskEventType.SYNCED_FROM_WORKITEM,
          actorUserId: params.actorUserId ?? null,
          actorStaffId,
          fromStatus: sub.status,
          toStatus: ProductionBatchTaskStatus.TODO,
          note: "Subtask reopened from ERP Workforce task checklist.",
          metadata: { workItemId: params.workItem.id } as Prisma.InputJsonValue,
        });
      }
    }
  }

  if (eventsToCreate.length > 0) {
    await tx.productionBatchTaskEvent.createMany({
      data: eventsToCreate,
    });
  }
}
