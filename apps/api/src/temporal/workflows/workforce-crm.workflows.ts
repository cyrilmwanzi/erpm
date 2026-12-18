import {
  condition,
  defineQuery,
  defineSignal,
  proxyActivities,
  setHandler,
  workflowInfo,
} from "@temporalio/workflow";
import type {
  ActivityExecutionSummary,
  ApprovalEscalationState,
  ApprovalEscalationWorkflowInput,
  CrmSyncWorkflowInput,
  StaffShiftAutomationWorkflowInput,
  TemporalActivities,
  WorkItemSlaState,
  WorkItemSlaWorkflowInput,
} from "../temporal.types.js";

const activities = proxyActivities<TemporalActivities>({
  startToCloseTimeout: "3 minutes",
  retry: {
    initialInterval: "5s",
    backoffCoefficient: 2,
    maximumInterval: "2m",
    maximumAttempts: 5,
  },
});

export const shiftClaimedSignal = defineSignal("shiftClaimed");
export const cancelShiftAutomationSignal = defineSignal(
  "cancelShiftAutomation",
);

export async function staffShiftAutomationWorkflow(
  input: StaffShiftAutomationWorkflowInput,
): Promise<ActivityExecutionSummary> {
  const info = workflowInfo();
  let cancelled = false;
  let claimed = false;

  setHandler(shiftClaimedSignal, () => {
    claimed = true;
  });
  setHandler(cancelShiftAutomationSignal, () => {
    cancelled = true;
  });

  try {
    const result = await activities.runStaffShiftAutomationActivity({
      organizationId: input.organizationId,
      shiftId: input.shiftId ?? null,
      lookaheadHours: input.lookaheadHours ?? 24,
    });

    if (
      input.shiftId &&
      input.escalateOpenShiftMinutes &&
      input.escalateOpenShiftMinutes > 0 &&
      !cancelled &&
      !claimed
    ) {
      const resolvedEarly = await condition(
        () => claimed || cancelled,
        input.escalateOpenShiftMinutes * 60 * 1000,
      );
      if (!resolvedEarly && !cancelled) {
        await activities.emitOrganizationNotificationActivity({
          organizationId: input.organizationId,
          eventType: "STAFF_OPEN_SHIFT_UNFILLED",
          subject: "Open shift remains unclaimed",
          message: `Open shift ${input.shiftId} has remained unclaimed after ${input.escalateOpenShiftMinutes} minutes.`,
          entityType: "StaffShift",
          entityId: input.shiftId,
          targetRoles:
            input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
        });
      }
    }

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "STAFF_SHIFT_AUTOMATION",
      status: cancelled ? "CANCELLED" : "COMPLETED",
      result: result as unknown as Record<string, unknown>,
    });

    return result;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "STAFF_SHIFT_AUTOMATION",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export const workItemCompletedSignal = defineSignal("workItemCompleted");
export const workItemDueUpdatedSignal = defineSignal<[{ dueAt: string | null }]>(
  "workItemDueUpdated",
);
export const cancelWorkItemSlaSignal = defineSignal("cancelWorkItemSla");
export const getWorkItemSlaStateQuery = defineQuery<WorkItemSlaState>(
  "getWorkItemSlaState",
);

export async function workItemSlaWorkflow(
  input: WorkItemSlaWorkflowInput,
): Promise<WorkItemSlaState> {
  const info = workflowInfo();
  const state: WorkItemSlaState = {
    organizationId: input.organizationId,
    workItemId: input.workItemId ?? null,
    completed: false,
    cancelled: false,
    escalated: false,
    dueAt: input.dueAt ?? null,
  };

  setHandler(workItemCompletedSignal, () => {
    state.completed = true;
  });
  setHandler(workItemDueUpdatedSignal, (payload) => {
    state.dueAt = payload.dueAt;
  });
  setHandler(cancelWorkItemSlaSignal, () => {
    state.cancelled = true;
  });
  setHandler(getWorkItemSlaStateQuery, () => state);

  try {
    if (input.workItemId && state.dueAt) {
      const waitMs = Math.max(10_000, Date.parse(state.dueAt) - Date.now());
      const doneEarly = await condition(
        () => state.completed || state.cancelled,
        waitMs,
      );
      if (!doneEarly && !state.cancelled) {
        const sweep = await activities.sweepWorkItemSlasActivity({
          organizationId: input.organizationId,
          workItemId: input.workItemId,
        });
        if (sweep.completed) {
          state.completed = true;
        } else if (sweep.overdueCount > 0) {
          state.escalated = true;
          await activities.emitOrganizationNotificationActivity({
            organizationId: input.organizationId,
            eventType: "WORK_ITEM_SLA_OVERDUE",
            subject: `Work item overdue: ${input.title ?? input.workItemId}`,
            message: `Work item ${input.title ?? input.workItemId} has passed its due timestamp.`,
            entityType: "WorkItem",
            entityId: input.workItemId,
            targetRoles:
              input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
          });
        }
      }
    } else {
      const sweep = await activities.sweepWorkItemSlasActivity({
        organizationId: input.organizationId,
        workItemId: input.workItemId ?? null,
      });
      state.completed = sweep.completed;
      if (sweep.overdueCount > 0) {
        state.escalated = true;
      }
    }

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "WORK_ITEM_SLA",
      status: state.cancelled ? "CANCELLED" : "COMPLETED",
      result: state as unknown as Record<string, unknown>,
    });

    return state;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "WORK_ITEM_SLA",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export async function crmSyncWorkflow(
  input: CrmSyncWorkflowInput,
): Promise<ActivityExecutionSummary> {
  const info = workflowInfo();
  try {
    const result = await activities.runCrmSyncActivity({
      organizationId: input.organizationId,
      mode: input.mode ?? "FULL_SYNC",
      webhookEventId: input.webhookEventId ?? null,
    });

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "CRM_SYNC",
      status: "COMPLETED",
      result: result as unknown as Record<string, unknown>,
    });

    return result;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "CRM_SYNC",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export const approvalResolvedSignal = defineSignal("approvalResolved");
export const cancelApprovalEscalationSignal = defineSignal(
  "cancelApprovalEscalation",
);
export const getApprovalEscalationStateQuery =
  defineQuery<ApprovalEscalationState>("getApprovalEscalationState");

export async function approvalEscalationWorkflow(
  input: ApprovalEscalationWorkflowInput,
): Promise<ApprovalEscalationState> {
  const info = workflowInfo();
  const state: ApprovalEscalationState = {
    organizationId: input.organizationId,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    resolved: false,
    cancelled: false,
    escalated: false,
    overdueCount: 0,
  };

  setHandler(approvalResolvedSignal, () => {
    state.resolved = true;
  });
  setHandler(cancelApprovalEscalationSignal, () => {
    state.cancelled = true;
  });
  setHandler(getApprovalEscalationStateQuery, () => state);

  try {
    if (input.entityType && input.entityId) {
      const waitMs = Math.max(
        60_000,
        (input.escalateAfterMinutes ?? 240) * 60 * 1000,
      );
      const resolvedEarly = await condition(
        () => state.resolved || state.cancelled,
        waitMs,
      );
      if (!resolvedEarly && !state.cancelled) {
        const check = await activities.checkPendingApprovalStatusActivity({
          organizationId: input.organizationId,
          entityType: input.entityType,
          entityId: input.entityId,
        });
        if (!check.stillPending) {
          state.resolved = true;
        } else {
          state.escalated = true;
          state.overdueCount = 1;
          await activities.emitOrganizationNotificationActivity({
            organizationId: input.organizationId,
            eventType: "MANAGER_APPROVAL_OVERDUE",
            subject: `Manager approval overdue: ${input.title ?? `${input.entityType} (${input.entityId})`}`,
            message: `Pending ${input.entityType} (${input.entityId}) has exceeded the ${input.escalateAfterMinutes ?? 240}-minute approval SLA.`,
            entityType: input.entityType,
            entityId: input.entityId,
            targetRoles:
              input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
          });
        }
      }
    } else {
      const sweep = await activities.sweepOverdueApprovalsActivity({
        organizationId: input.organizationId,
        escalateAfterMinutes: input.escalateAfterMinutes,
      });
      state.overdueCount = sweep.overdueCount;
      state.escalated = sweep.overdueCount > 0;
      state.resolved = sweep.overdueCount === 0;
    }

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "APPROVAL_ESCALATION",
      status: state.cancelled ? "CANCELLED" : "COMPLETED",
      result: state as unknown as Record<string, unknown>,
    });

    return state;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "APPROVAL_ESCALATION",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
