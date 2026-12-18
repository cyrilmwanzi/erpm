import { log, proxyActivities, workflowInfo } from "@temporalio/workflow";
import type {
  CustomRuleWorkflowInput,
  CustomRuleWorkflowResult,
  TemporalActivities,
} from "../temporal.types.js";

const activities = proxyActivities<TemporalActivities>({
  startToCloseTimeout: "5 minutes",
  retry: {
    initialInterval: "3s",
    backoffCoefficient: 2,
    maximumInterval: "1m",
    maximumAttempts: 4,
  },
});

export async function customRuleWorkflow(
  input: CustomRuleWorkflowInput,
): Promise<CustomRuleWorkflowResult> {
  const info = workflowInfo();
  log.info("Starting customRuleWorkflow", {
    organizationId: input.organizationId,
    customWorkflowId: input.customWorkflowId,
    customCode: input.customCode,
    workflowId: info.workflowId,
  });

  try {
    const result = await activities.executeCustomWorkflowStepsActivity(input);

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "CUSTOM_RULE",
      status: result.ok ? "COMPLETED" : "FAILED",
      result: result as unknown as Record<string, unknown>,
    });

    return result;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "CUSTOM_RULE",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
