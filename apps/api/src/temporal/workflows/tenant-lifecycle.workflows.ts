import {
  condition,
  defineQuery,
  defineSignal,
  proxyActivities,
  setHandler,
  workflowInfo,
} from "@temporalio/workflow";
import type {
  BillingLifecycleWorkflowInput,
  BillingWorkflowState,
  OnboardingWorkflowState,
  OrganizationOnboardingWorkflowInput,
  TemporalActivities,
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

export const onboardingCompletedSignal = defineSignal("onboardingCompleted");
export const skipOnboardingRemindersSignal = defineSignal(
  "skipOnboardingReminders",
);
export const getOnboardingWorkflowStateQuery =
  defineQuery<OnboardingWorkflowState>("getOnboardingWorkflowState");

export async function organizationOnboardingWorkflow(
  input: OrganizationOnboardingWorkflowInput,
): Promise<OnboardingWorkflowState> {
  const info = workflowInfo();
  const state: OnboardingWorkflowState = {
    organizationId: input.organizationId,
    defaultsVerified: false,
    schedulesProvisioned: false,
    welcomeSent: false,
    completed: false,
    skippedReminders: false,
  };

  setHandler(onboardingCompletedSignal, () => {
    state.completed = true;
  });
  setHandler(skipOnboardingRemindersSignal, () => {
    state.skippedReminders = true;
  });
  setHandler(getOnboardingWorkflowStateQuery, () => state);

  try {
    const provisioned =
      await activities.provisionOrganizationOnboardingActivity({
        organizationId: input.organizationId,
        ownerUserId: input.ownerUserId ?? null,
        ownerEmail: input.ownerEmail ?? null,
      });

    state.defaultsVerified = provisioned.defaultsVerified;
    state.schedulesProvisioned = provisioned.schedulesProvisioned;

    await activities.emitOrganizationNotificationActivity({
      organizationId: input.organizationId,
      eventType: "ORGANIZATION_ONBOARDING_STARTED",
      subject: `Welcome to Scace (${input.organizationName ?? input.organizationId})`,
      message: `Workspace automation and default workflows have been initialized for ${input.organizationName ?? input.organizationId}.`,
      entityType: "Organization",
      entityId: input.organizationId,
      targetRoles: ["owner", "admin"],
    });
    state.welcomeSent = true;

    if (provisioned.setupRemaining) {
      const reminderWaitMs =
        Math.max(1, input.sendReminderAfterHours ?? 24) * 60 * 60 * 1000;
      const doneEarly = await condition(
        () => state.completed || state.skippedReminders,
        reminderWaitMs,
      );
      if (!doneEarly) {
        const recheck =
          await activities.provisionOrganizationOnboardingActivity({
            organizationId: input.organizationId,
            ownerUserId: input.ownerUserId ?? null,
            ownerEmail: input.ownerEmail ?? null,
          });
        if (recheck.setupRemaining) {
          await activities.emitOrganizationNotificationActivity({
            organizationId: input.organizationId,
            eventType: "ORGANIZATION_ONBOARDING_REMINDER",
            subject: `Complete setup for ${input.organizationName ?? input.organizationId}`,
            message:
              "Add your first inventory location and team members to activate full operations automation.",
            entityType: "Organization",
            entityId: input.organizationId,
            targetRoles: ["owner", "admin"],
          });
        }
      }
    }

    state.completed = true;

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "ORGANIZATION_ONBOARDING",
      status: "COMPLETED",
      result: state as unknown as Record<string, unknown>,
    });

    return state;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "ORGANIZATION_ONBOARDING",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export const paymentReceivedSignal = defineSignal("paymentReceived");
export const subscriptionActivatedSignal = defineSignal(
  "subscriptionActivated",
);
export const cancelBillingWorkflowSignal = defineSignal(
  "cancelBillingWorkflow",
);
export const getBillingWorkflowStateQuery = defineQuery<BillingWorkflowState>(
  "getBillingWorkflowState",
);

export async function billingLifecycleWorkflow(
  input: BillingLifecycleWorkflowInput,
): Promise<BillingWorkflowState> {
  const info = workflowInfo();
  const state: BillingWorkflowState = {
    organizationId: input.organizationId,
    status: "UNKNOWN",
    paymentReceived: false,
    activated: false,
    cancelled: false,
    remindersSent: 0,
  };

  setHandler(paymentReceivedSignal, () => {
    state.paymentReceived = true;
    state.activated = true;
  });
  setHandler(subscriptionActivatedSignal, () => {
    state.activated = true;
  });
  setHandler(cancelBillingWorkflowSignal, () => {
    state.cancelled = true;
  });
  setHandler(getBillingWorkflowStateQuery, () => state);

  try {
    const entitlement = await activities.evaluateBillingLifecycleActivity({
      organizationId: input.organizationId,
    });
    state.status = entitlement.status;

    if (
      entitlement.status === "TRIALING" &&
      entitlement.daysRemainingInTrial !== null &&
      entitlement.daysRemainingInTrial <= 3
    ) {
      state.remindersSent += 1;
      await activities.emitOrganizationNotificationActivity({
        organizationId: input.organizationId,
        eventType: "BILLING_TRIAL_EXPIRING",
        subject: "Your Scace trial is ending soon",
        message: `Your trial ends in ${entitlement.daysRemainingInTrial} day(s). Upgrade your plan to avoid service interruption.`,
        entityType: "OrganizationSubscription",
        entityId: input.subscriptionId ?? input.organizationId,
        targetRoles: ["owner", "admin"],
      });
    } else if (entitlement.inGracePeriod) {
      state.remindersSent += 1;
      await activities.emitOrganizationNotificationActivity({
        organizationId: input.organizationId,
        eventType: "BILLING_GRACE_PERIOD_WARNING",
        subject: "Action required: subscription in grace period",
        message: `Your subscription is currently in its grace period (${entitlement.daysRemainingInGrace ?? 0} day(s) remaining).`,
        entityType: "OrganizationSubscription",
        entityId: input.subscriptionId ?? input.organizationId,
        targetRoles: ["owner", "admin"],
      });
    } else if (entitlement.isLockedOut) {
      state.remindersSent += 1;
      await activities.emitOrganizationNotificationActivity({
        organizationId: input.organizationId,
        eventType: "BILLING_SUBSCRIPTION_SUSPENDED",
        subject: "Subscription suspended due to expired trial or unpaid invoice",
        message:
          "Complete subscription payment in Organization Billing to restore full write access.",
        entityType: "OrganizationSubscription",
        entityId: input.subscriptionId ?? input.organizationId,
        targetRoles: ["owner", "admin"],
      });
    }

    if (input.mode === "SUBSCRIPTION_WATCH" && !state.activated) {
      await condition(
        () => state.activated || state.paymentReceived || state.cancelled,
        24 * 60 * 60 * 1000,
      );
    }

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "BILLING_LIFECYCLE",
      status: state.cancelled ? "CANCELLED" : "COMPLETED",
      result: state as unknown as Record<string, unknown>,
    });

    return state;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "BILLING_LIFECYCLE",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
