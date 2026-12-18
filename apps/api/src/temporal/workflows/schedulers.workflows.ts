import { log, proxyActivities, workflowInfo } from "@temporalio/workflow";
import type {
  ActivityExecutionSummary,
  CommunicationOutboxWorkflowInput,
  ExpiryScanWorkflowInput,
  ScheduledReportWorkflowInput,
  TemporalActivities,
} from "../temporal.types.js";

const activities = proxyActivities<TemporalActivities>({
  startToCloseTimeout: "5 minutes",
  retry: {
    initialInterval: "5s",
    backoffCoefficient: 2,
    maximumInterval: "2m",
    maximumAttempts: 5,
  },
});

export async function expiryScanWorkflow(
  input: ExpiryScanWorkflowInput,
): Promise<ActivityExecutionSummary> {
  const info = workflowInfo();
  log.info("Starting expiryScanWorkflow", {
    organizationId: input.organizationId,
    workflowId: info.workflowId,
  });

  try {
    const result = await activities.runExpiryScanActivity({
      organizationId: input.organizationId,
      triggerMode: input.triggerMode ?? "SCHEDULED",
    });

    const escalation = await activities.escalateCriticalExpiriesActivity({
      organizationId: input.organizationId,
      targetRoles: input.targetRoles,
    });

    const combined: ActivityExecutionSummary = {
      ok: result.ok && escalation.ok,
      summary: `${result.summary} ${escalation.summary}`.trim(),
      processedCount:
        (result.processedCount ?? 0) + (escalation.processedCount ?? 0),
      details: {
        scan: result.details ?? {},
        escalation: escalation.details ?? {},
      },
    };

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "EXPIRY_SCAN",
      status: "COMPLETED",
      result: combined as unknown as Record<string, unknown>,
    });

    return combined;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "EXPIRY_SCAN",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export async function scheduledReportWorkflow(
  input: ScheduledReportWorkflowInput,
): Promise<ActivityExecutionSummary> {
  const info = workflowInfo();
  log.info("Starting scheduledReportWorkflow", {
    organizationId: input.organizationId,
    scheduleId: input.scheduleId ?? null,
    workflowId: info.workflowId,
  });

  try {
    const result = await activities.runScheduledReportsActivity({
      organizationId: input.organizationId,
      scheduleId: input.scheduleId ?? null,
      triggerMode: input.triggerMode ?? "SCHEDULED",
    });

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "SCHEDULED_REPORTS",
      status: "COMPLETED",
      result: result as unknown as Record<string, unknown>,
    });

    return result;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "SCHEDULED_REPORTS",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export async function communicationOutboxWorkflow(
  input: CommunicationOutboxWorkflowInput,
): Promise<ActivityExecutionSummary> {
  const info = workflowInfo();
  try {
    const result = await activities.dispatchOutboxActivity({
      organizationId: input.organizationId,
      batchSize: input.batchSize ?? 25,
    });

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "COMMUNICATION_OUTBOX",
      status: "COMPLETED",
      result: result as unknown as Record<string, unknown>,
    });

    return result;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "COMMUNICATION_OUTBOX",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
