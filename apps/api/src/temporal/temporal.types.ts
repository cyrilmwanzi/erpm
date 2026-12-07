export const WORKFLOW_AUTOMATION_TYPES = [
  "EXPIRY_SCAN",
  "SCHEDULED_REPORTS",
  "COMMUNICATION_OUTBOX",
  "ORDER_FULFILLMENT",
  "PROCUREMENT_LIFECYCLE",
  "PRODUCTION_BATCH",
  "PREORDER_PRODUCTION",
  "BILLING_LIFECYCLE",
  "ORGANIZATION_ONBOARDING",
  "STAFF_SHIFT_AUTOMATION",
  "WORK_ITEM_SLA",
  "APPROVAL_ESCALATION",
  "CRM_SYNC",
] as const;

export type WorkflowAutomationTypeValue =
  (typeof WORKFLOW_AUTOMATION_TYPES)[number];

export const TEMPORAL_WORKFLOW_NAMES: Record<
  WorkflowAutomationTypeValue,
  string
> = {
  EXPIRY_SCAN: "expiryScanWorkflow",
  SCHEDULED_REPORTS: "scheduledReportWorkflow",
  COMMUNICATION_OUTBOX: "communicationOutboxWorkflow",
  ORDER_FULFILLMENT: "orderFulfillmentWorkflow",
  PROCUREMENT_LIFECYCLE: "procurementLifecycleWorkflow",
  PRODUCTION_BATCH: "productionBatchWorkflow",
  PREORDER_PRODUCTION: "preorderProductionWorkflow",
  BILLING_LIFECYCLE: "billingLifecycleWorkflow",
  ORGANIZATION_ONBOARDING: "organizationOnboardingWorkflow",
  STAFF_SHIFT_AUTOMATION: "staffShiftAutomationWorkflow",
  WORK_ITEM_SLA: "workItemSlaWorkflow",
  APPROVAL_ESCALATION: "approvalEscalationWorkflow",
  CRM_SYNC: "crmSyncWorkflow",
};

export interface WorkflowCatalogItem {
  workflowType: WorkflowAutomationTypeValue;
  workflowName: string;
  title: string;
  category: "SCHEDULER" | "COMMERCE_OPS" | "TENANT_BILLING" | "WORKFORCE_CRM";
  description: string;
  supportsSchedule: boolean;
  defaultScheduleEnabled: boolean;
  defaultIntervalMinutes: number | null;
  defaultCronExpression: string | null;
  signals: string[];
  queries: string[];
}

export const WORKFLOW_CATALOG: readonly WorkflowCatalogItem[] = [
  {
    workflowType: "EXPIRY_SCAN",
    workflowName: TEMPORAL_WORKFLOW_NAMES.EXPIRY_SCAN,
    title: "Inventory Expiry Scan & Alert Escalation",
    category: "SCHEDULER",
    description:
      "Scans stock lots against organization expiry policies, raises alerts, quarantines expired stock, and escalates unresolved critical lots.",
    supportsSchedule: true,
    defaultScheduleEnabled: true,
    defaultIntervalMinutes: 60,
    defaultCronExpression: null,
    signals: [],
    queries: [],
  },
  {
    workflowType: "SCHEDULED_REPORTS",
    workflowName: TEMPORAL_WORKFLOW_NAMES.SCHEDULED_REPORTS,
    title: "Scheduled Reports Compilation & Dispatch",
    category: "SCHEDULER",
    description:
      "Executes due organization report schedules, exports artifacts to object storage, and delivers report notifications.",
    supportsSchedule: true,
    defaultScheduleEnabled: true,
    defaultIntervalMinutes: 15,
    defaultCronExpression: null,
    signals: [],
    queries: [],
  },
  {
    workflowType: "COMMUNICATION_OUTBOX",
    workflowName: TEMPORAL_WORKFLOW_NAMES.COMMUNICATION_OUTBOX,
    title: "Communication Outbox Dispatcher",
    category: "SCHEDULER",
    description:
      "Dispatches queued organization emails and webhook deliveries with durable retry handling.",
    supportsSchedule: true,
    defaultScheduleEnabled: true,
    defaultIntervalMinutes: 5,
    defaultCronExpression: null,
    signals: [],
    queries: [],
  },
  {
    workflowType: "ORDER_FULFILLMENT",
    workflowName: TEMPORAL_WORKFLOW_NAMES.ORDER_FULFILLMENT,
    title: "Order-to-Fulfillment Orchestration",
    category: "COMMERCE_OPS",
    description:
      "Coordinates confirmed order payment monitoring, fulfillment readiness, delivery SLA escalation timers, and completion signals.",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    signals: [
      "orderPaymentConfirmed",
      "fulfillmentUpdated",
      "deliveryCompleted",
      "cancelOrderWorkflow",
    ],
    queries: ["getOrderWorkflowState"],
  },
  {
    workflowType: "PROCUREMENT_LIFECYCLE",
    workflowName: TEMPORAL_WORKFLOW_NAMES.PROCUREMENT_LIFECYCLE,
    title: "Procurement & Receiving Lifecycle",
    category: "COMMERCE_OPS",
    description:
      "Tracks submitted purchase orders through expected delivery deadlines, goods receipt, quality checks, and vendor bill follow-ups.",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    signals: [
      "goodsReceived",
      "qcCompleted",
      "vendorBillPaid",
      "cancelProcurementWorkflow",
    ],
    queries: ["getProcurementWorkflowState"],
  },
  {
    workflowType: "PRODUCTION_BATCH",
    workflowName: TEMPORAL_WORKFLOW_NAMES.PRODUCTION_BATCH,
    title: "Production Batch Execution",
    category: "COMMERCE_OPS",
    description:
      "Monitors released production batches across scheduled operations, QC checkpoints, and target completion deadlines.",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    signals: [
      "operationCompleted",
      "qcPassed",
      "batchCompleted",
      "cancelProductionWorkflow",
    ],
    queries: ["getProductionWorkflowState"],
  },
  {
    workflowType: "PREORDER_PRODUCTION",
    workflowName: TEMPORAL_WORKFLOW_NAMES.PREORDER_PRODUCTION,
    title: "Pre-Order Production, Restock & Staff Scheduling",
    category: "COMMERCE_OPS",
    description:
      "Notifies managers on pre-order placement, validates raw material stock, pauses until restocked when short, creates tasks and balanced staff shifts for production, and marks the pre-order ready upon completion.",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    signals: [
      "materialsRestocked",
      "scheduleUpdated",
      "productionCompleted",
      "cancelPreorderWorkflow",
    ],
    queries: ["getPreorderWorkflowState"],
  },
  {
    workflowType: "BILLING_LIFECYCLE",
    workflowName: TEMPORAL_WORKFLOW_NAMES.BILLING_LIFECYCLE,
    title: "Subscription Trial & Grace Lifecycle",
    category: "TENANT_BILLING",
    description:
      "Runs trial countdown reminders, grace-period notifications, and subscription entitlement checks.",
    supportsSchedule: true,
    defaultScheduleEnabled: true,
    defaultIntervalMinutes: null,
    defaultCronExpression: "0 8 * * *",
    signals: ["paymentReceived", "subscriptionActivated", "cancelBillingWorkflow"],
    queries: ["getBillingWorkflowState"],
  },
  {
    workflowType: "ORGANIZATION_ONBOARDING",
    workflowName: TEMPORAL_WORKFLOW_NAMES.ORGANIZATION_ONBOARDING,
    title: "Organization Onboarding Automation",
    category: "TENANT_BILLING",
    description:
      "Initializes workspace defaults, provisions default Temporal schedules, verifies storage/trial readiness, and sends setup milestone reminders.",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    signals: ["onboardingCompleted", "skipOnboardingReminders"],
    queries: ["getOnboardingWorkflowState"],
  },
  {
    workflowType: "STAFF_SHIFT_AUTOMATION",
    workflowName: TEMPORAL_WORKFLOW_NAMES.STAFF_SHIFT_AUTOMATION,
    title: "Staff Shift & Roster Automation",
    category: "WORKFORCE_CRM",
    description:
      "Sends upcoming shift reminders, flags unfilled open shifts, and notifies managers about pending swap or leave requests.",
    supportsSchedule: true,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: 60,
    defaultCronExpression: null,
    signals: ["shiftClaimed", "cancelShiftAutomation"],
    queries: [],
  },
  {
    workflowType: "WORK_ITEM_SLA",
    workflowName: TEMPORAL_WORKFLOW_NAMES.WORK_ITEM_SLA,
    title: "Work Item SLA & Escalation",
    category: "WORKFORCE_CRM",
    description:
      "Monitors work item due dates and blocked states, escalating overdue items until completion.",
    supportsSchedule: true,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: 60,
    defaultCronExpression: null,
    signals: ["workItemCompleted", "workItemDueUpdated", "cancelWorkItemSla"],
    queries: ["getWorkItemSlaState"],
  },
  {
    workflowType: "APPROVAL_ESCALATION",
    workflowName: TEMPORAL_WORKFLOW_NAMES.APPROVAL_ESCALATION,
    title: "Enterprise Shift & Work Item Approval Escalation",
    category: "WORKFORCE_CRM",
    description:
      "Monitors pending attendance exceptions, work-item reviews, shift swaps, and handovers, escalating overdue manager approvals until resolved.",
    supportsSchedule: true,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: 30,
    defaultCronExpression: null,
    signals: ["approvalResolved", "cancelApprovalEscalation"],
    queries: ["getApprovalEscalationState"],
  },
  {
    workflowType: "CRM_SYNC",
    workflowName: TEMPORAL_WORKFLOW_NAMES.CRM_SYNC,
    title: "CRM Bridge & Webhook Sync",
    category: "WORKFORCE_CRM",
    description:
      "Synchronizes catalog/staff mappings and retries failed CRM webhook deliveries with durable backoff.",
    supportsSchedule: true,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: 30,
    defaultCronExpression: null,
    signals: [],
    queries: [],
  },
];

export function sanitizeWorkflowIdSegment(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9._:-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned.length > 0 ? cleaned.slice(0, 96) : "default";
}

export function buildOrgWorkflowId(
  organizationId: string,
  workflowType: WorkflowAutomationTypeValue,
  entityRef?: string,
): string {
  const org = sanitizeWorkflowIdSegment(organizationId);
  const ref = entityRef ? sanitizeWorkflowIdSegment(entityRef) : "run";
  return `org:${org}:${workflowType}:${ref}`;
}

export function buildOrgScheduleId(
  organizationId: string,
  workflowType: WorkflowAutomationTypeValue,
): string {
  const org = sanitizeWorkflowIdSegment(organizationId);
  return `org-schedule:${org}:${workflowType}`;
}

export interface BaseOrgWorkflowInput {
  organizationId: string;
  workflowId?: string;
  triggeredByUserId?: string | null;
  triggerSource?: string;
}

export interface ExpiryScanWorkflowInput extends BaseOrgWorkflowInput {
  triggerMode?: "SCHEDULED" | "MANUAL";
  escalateCriticalAfterMinutes?: number;
}

export interface ScheduledReportWorkflowInput extends BaseOrgWorkflowInput {
  scheduleId?: string | null;
  triggerMode?: "SCHEDULED" | "MANUAL";
}

export interface CommunicationOutboxWorkflowInput extends BaseOrgWorkflowInput {
  batchSize?: number;
}

export interface OrderFulfillmentWorkflowInput extends BaseOrgWorkflowInput {
  orderId: string;
  orderNumber?: string | null;
  channel?: string | null;
  requiresPayment?: boolean;
  paymentSlaHours?: number;
  fulfillmentSlaHours?: number;
}

export interface OrderWorkflowState {
  organizationId: string;
  orderId: string;
  paymentConfirmed: boolean;
  fulfillmentStatus: string;
  delivered: boolean;
  cancelled: boolean;
  escalationsSent: number;
  lastUpdatedAt: string;
}

export interface ProcurementLifecycleWorkflowInput extends BaseOrgWorkflowInput {
  purchaseOrderId: string;
  poNumber?: string | null;
  expectedAt?: string | null;
  followUpHours?: number;
}

export interface ProcurementWorkflowState {
  organizationId: string;
  purchaseOrderId: string;
  goodsReceived: boolean;
  qcCompleted: boolean;
  vendorBillPaid: boolean;
  cancelled: boolean;
  overdueEscalated: boolean;
}

export interface ProductionBatchWorkflowInput extends BaseOrgWorkflowInput {
  batchId: string;
  batchNumber?: string | null;
  scheduledStartAt?: string | null;
  targetCompletionHours?: number;
}

export interface ProductionWorkflowState {
  organizationId: string;
  batchId: string;
  completedOperations: string[];
  qcPassed: boolean;
  batchCompleted: boolean;
  cancelled: boolean;
  slaEscalated: boolean;
}

export interface PreorderMaterialShortfallItem {
  componentItemId: string;
  sku: string;
  name: string;
  requiredQty: number;
  availableQty: number;
  shortfallQty: number;
}

export interface PreorderProductionWorkflowInput extends BaseOrgWorkflowInput {
  orderId: string;
  orderNumber?: string | null;
  locationId?: string | null;
  autoAssignOperators?: boolean;
  createPrepJob?: boolean;
  maxStaffUtilizationPct?: number;
  restockFollowUpHours?: number;
  productionSlaHours?: number;
}

export interface PreorderWorkflowState {
  organizationId: string;
  orderId: string;
  orderNumber: string | null;
  stage:
    | "INITIALIZING"
    | "AWAITING_RESTOCK"
    | "MATERIALS_READY"
    | "IN_PRODUCTION"
    | "READY"
    | "CANCELLED";
  materialsReady: boolean;
  shortfalls: PreorderMaterialShortfallItem[];
  batchIds: string[];
  workItemIds: string[];
  assignedShiftIds: string[];
  assignedStaffIds: string[];
  restockSignalsReceived: number;
  productionCompleted: boolean;
  cancelled: boolean;
  lastUpdatedAt: string;
}

export interface BillingLifecycleWorkflowInput extends BaseOrgWorkflowInput {
  subscriptionId?: string | null;
  mode?: "SWEEP" | "SUBSCRIPTION_WATCH";
  trialEndsAt?: string | null;
  gracePeriodEndsAt?: string | null;
}

export interface BillingWorkflowState {
  organizationId: string;
  status: string;
  paymentReceived: boolean;
  activated: boolean;
  cancelled: boolean;
  remindersSent: number;
}

export interface OrganizationOnboardingWorkflowInput
  extends BaseOrgWorkflowInput {
  organizationName?: string | null;
  organizationSlug?: string | null;
  ownerUserId?: string | null;
  ownerEmail?: string | null;
  sendReminderAfterHours?: number;
}

export interface OnboardingWorkflowState {
  organizationId: string;
  defaultsVerified: boolean;
  schedulesProvisioned: boolean;
  welcomeSent: boolean;
  completed: boolean;
  skippedReminders: boolean;
}

export interface StaffShiftAutomationWorkflowInput extends BaseOrgWorkflowInput {
  shiftId?: string | null;
  lookaheadHours?: number;
  escalateOpenShiftMinutes?: number;
}

export interface WorkItemSlaWorkflowInput extends BaseOrgWorkflowInput {
  workItemId?: string | null;
  title?: string | null;
  dueAt?: string | null;
}

export interface WorkItemSlaState {
  organizationId: string;
  workItemId: string | null;
  completed: boolean;
  cancelled: boolean;
  escalated: boolean;
  dueAt: string | null;
}

export type ApprovalEscalationEntityType =
  | "ATTENDANCE_APPROVAL"
  | "WORK_ITEM_REVIEW"
  | "SHIFT_SWAP"
  | "SHIFT_HANDOVER";

export interface ApprovalEscalationWorkflowInput extends BaseOrgWorkflowInput {
  entityType?: ApprovalEscalationEntityType | null;
  entityId?: string | null;
  title?: string | null;
  escalateAfterMinutes?: number;
}

export interface ApprovalEscalationState {
  organizationId: string;
  entityType: ApprovalEscalationEntityType | null;
  entityId: string | null;
  resolved: boolean;
  cancelled: boolean;
  escalated: boolean;
  overdueCount: number;
}

export interface CrmSyncWorkflowInput extends BaseOrgWorkflowInput {
  mode?: "WEBHOOK_RETRY" | "CATALOG_SYNC" | "FULL_SYNC";
  webhookEventId?: string | null;
}

export interface ActivityExecutionSummary {
  ok: boolean;
  summary: string;
  processedCount?: number;
  details?: Record<string, unknown>;
}

export interface TemporalActivities {
  recordWorkflowLifecycle(input: {
    organizationId: string;
    workflowId: string;
    workflowType: WorkflowAutomationTypeValue;
    status:
      | "RUNNING"
      | "COMPLETED"
      | "FAILED"
      | "CANCELLED"
      | "FALLBACK_EXECUTED";
    result?: Record<string, unknown>;
    errorMessage?: string | null;
  }): Promise<void>;

  runExpiryScanActivity(input: {
    organizationId: string;
    triggerMode?: "SCHEDULED" | "MANUAL";
  }): Promise<ActivityExecutionSummary>;

  escalateCriticalExpiriesActivity(input: {
    organizationId: string;
  }): Promise<ActivityExecutionSummary>;

  runScheduledReportsActivity(input: {
    organizationId: string;
    scheduleId?: string | null;
    triggerMode?: "SCHEDULED" | "MANUAL";
  }): Promise<ActivityExecutionSummary>;

  dispatchOutboxActivity(input: {
    organizationId: string;
    batchSize?: number;
  }): Promise<ActivityExecutionSummary>;

  emitOrganizationNotificationActivity(input: {
    organizationId: string;
    eventType: string;
    subject: string;
    message: string;
    entityType?: string;
    entityId?: string;
    targetRoles?: string[];
    payload?: Record<string, unknown>;
  }): Promise<ActivityExecutionSummary>;

  verifyOrderFulfillmentStatusActivity(input: {
    organizationId: string;
    orderId: string;
  }): Promise<{
    exists: boolean;
    status: string;
    isPaid: boolean;
    isFulfilled: boolean;
  }>;

  verifyProcurementStatusActivity(input: {
    organizationId: string;
    purchaseOrderId: string;
  }): Promise<{
    exists: boolean;
    status: string;
    isReceived: boolean;
  }>;

  verifyProductionBatchStatusActivity(input: {
    organizationId: string;
    batchId: string;
  }): Promise<{
    exists: boolean;
    status: string;
    qcStatus: string;
  }>;

  evaluateBillingLifecycleActivity(input: {
    organizationId: string;
  }): Promise<{
    status: string;
    inGracePeriod: boolean;
    isLockedOut: boolean;
    daysRemainingInTrial: number | null;
    daysRemainingInGrace: number | null;
  }>;

  provisionOrganizationOnboardingActivity(input: {
    organizationId: string;
    ownerUserId?: string | null;
    ownerEmail?: string | null;
  }): Promise<{
    defaultsVerified: boolean;
    schedulesProvisioned: boolean;
    setupRemaining: boolean;
  }>;

  runStaffShiftAutomationActivity(input: {
    organizationId: string;
    shiftId?: string | null;
    lookaheadHours?: number;
  }): Promise<ActivityExecutionSummary>;

  sweepWorkItemSlasActivity(input: {
    organizationId: string;
    workItemId?: string | null;
  }): Promise<{
    overdueCount: number;
    completed: boolean;
    summary: string;
  }>;

  checkPendingApprovalStatusActivity(input: {
    organizationId: string;
    entityType: ApprovalEscalationEntityType;
    entityId: string;
  }): Promise<{
    exists: boolean;
    stillPending: boolean;
    summary: string;
  }>;

  sweepOverdueApprovalsActivity(input: {
    organizationId: string;
    escalateAfterMinutes?: number;
  }): Promise<{
    overdueCount: number;
    byType: Record<string, number>;
    summary: string;
  }>;

  runCrmSyncActivity(input: {
    organizationId: string;
    mode?: "WEBHOOK_RETRY" | "CATALOG_SYNC" | "FULL_SYNC";
    webhookEventId?: string | null;
  }): Promise<ActivityExecutionSummary>;

  evaluatePreorderStockAndNotifyActivity(input: {
    organizationId: string;
    orderId: string;
    notifyOnPlaced?: boolean;
    notifyOnShortfall?: boolean;
  }): Promise<{
    exists: boolean;
    cancelled: boolean;
    alreadyReady: boolean;
    materialsReady: boolean;
    orderNumber: string | null;
    planningStatus: string;
    shortfalls: PreorderMaterialShortfallItem[];
  }>;

  preparePreorderProductionAndScheduleStaffActivity(input: {
    organizationId: string;
    orderId: string;
    autoAssignOperators?: boolean;
    maxStaffUtilizationPct?: number;
  }): Promise<{
    ok: boolean;
    materialsReady: boolean;
    planningStatus: string;
    batchIds: string[];
    workItemIds: string[];
    assignedShiftIds: string[];
    assignedStaffIds: string[];
    shortfalls: PreorderMaterialShortfallItem[];
  }>;

  finalizePreorderReadyActivity(input: {
    organizationId: string;
    orderId: string;
  }): Promise<{
    ok: boolean;
    orderId: string;
    planningStatus: string;
    fulfillmentStatus: string;
    readyNotified: boolean;
  }>;
}
