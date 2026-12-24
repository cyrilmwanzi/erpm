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
  "CUSTOM_RULE",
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
  CUSTOM_RULE: "customRuleWorkflow",
};

export type WorkflowBundleCode =
  | "STARTER"
  | "COMMERCE"
  | "WORKFORCE"
  | "FULL_ENTERPRISE";

export interface WorkflowStageSpec {
  key: string;
  title: string;
  description: string;
  kind: "TRIGGER" | "VALIDATION" | "ACTION" | "WAIT" | "ESCALATION";
}

export interface WorkflowConfigFieldSchema {
  key: string;
  label: string;
  description: string;
  type: "number" | "boolean" | "string" | "select" | "roles";
  defaultValue: string | number | boolean | string[];
  min?: number;
  max?: number;
  unit?: string;
  options?: Array<{ value: string; label: string }>;
}

export interface WorkflowBundleSpec {
  code: WorkflowBundleCode;
  name: string;
  description: string;
  workflowTypes: WorkflowAutomationTypeValue[];
  enableSchedules: boolean;
}

export interface WorkflowCatalogItem {
  workflowType: WorkflowAutomationTypeValue;
  workflowName: string;
  title: string;
  category: "SCHEDULER" | "COMMERCE_OPS" | "TENANT_BILLING" | "WORKFORCE_CRM";
  description: string;
  triggerMode: "SCHEDULED" | "EVENT_DRIVEN" | "HYBRID";
  recommendedBundle: WorkflowBundleCode;
  supportsSchedule: boolean;
  defaultScheduleEnabled: boolean;
  defaultIntervalMinutes: number | null;
  defaultCronExpression: string | null;
  defaultDedupeWindowSeconds: number;
  defaultConfig: Record<string, unknown>;
  configFields: WorkflowConfigFieldSchema[];
  stages: WorkflowStageSpec[];
  signals: string[];
  queries: string[];
}

export const WORKFLOW_PROVISIONING_BUNDLES: readonly WorkflowBundleSpec[] = [
  {
    code: "STARTER",
    name: "Core Operations Starter",
    description:
      "Essential background hygiene: expiry scanning, scheduled reports, communication outbox dispatch, and billing lifecycle monitoring.",
    workflowTypes: [
      "EXPIRY_SCAN",
      "SCHEDULED_REPORTS",
      "COMMUNICATION_OUTBOX",
      "BILLING_LIFECYCLE",
    ],
    enableSchedules: true,
  },
  {
    code: "COMMERCE",
    name: "Commerce & Supply Chain",
    description:
      "Order fulfillment SLAs, procurement receiving follow-ups, production batch tracking, preorder material orchestration, and expiry scans.",
    workflowTypes: [
      "EXPIRY_SCAN",
      "ORDER_FULFILLMENT",
      "PROCUREMENT_LIFECYCLE",
      "PRODUCTION_BATCH",
      "PREORDER_PRODUCTION",
    ],
    enableSchedules: true,
  },
  {
    code: "WORKFORCE",
    name: "Workforce & Approvals",
    description:
      "Open shift escalation, work-item SLA monitoring, overdue manager approval sweeps, and CRM staff/catalog sync.",
    workflowTypes: [
      "STAFF_SHIFT_AUTOMATION",
      "WORK_ITEM_SLA",
      "APPROVAL_ESCALATION",
      "CRM_SYNC",
    ],
    enableSchedules: true,
  },
  {
    code: "FULL_ENTERPRISE",
    name: "Full Enterprise ERP Suite",
    description:
      "Provisions and synchronizes all 13 built-in operational, commerce, workforce, compliance, and billing workflows.",
    workflowTypes: [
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
    ],
    enableSchedules: true,
  },
];

export const WORKFLOW_CATALOG: readonly WorkflowCatalogItem[] = [
  {
    workflowType: "EXPIRY_SCAN",
    workflowName: TEMPORAL_WORKFLOW_NAMES.EXPIRY_SCAN,
    title: "Inventory Expiry Scan & Alert Escalation",
    category: "SCHEDULER",
    description:
      "Scans stock lots against organization expiry policies, raises alerts, quarantines expired stock, and escalates unresolved critical lots.",
    triggerMode: "HYBRID",
    recommendedBundle: "STARTER",
    supportsSchedule: true,
    defaultScheduleEnabled: true,
    defaultIntervalMinutes: 60,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 300,
    defaultConfig: {
      escalateCriticalAfterMinutes: 120,
      dedupeWindowSeconds: 300,
      targetRoles: ["owner", "admin", "manager"],
    },
    configFields: [
      {
        key: "escalateCriticalAfterMinutes",
        label: "Critical escalation delay",
        description: "Minutes before unresolved expired lots escalate to managers.",
        type: "number",
        defaultValue: 120,
        min: 15,
        max: 2880,
        unit: "min",
      },
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Minimum interval before another scan run starts for this org.",
        type: "number",
        defaultValue: 300,
        min: 0,
        max: 86400,
        unit: "sec",
      },
      {
        key: "targetRoles",
        label: "Alert recipient roles",
        description: "Organization roles notified when critical lot expiries remain open.",
        type: "roles",
        defaultValue: ["owner", "admin", "manager"],
      },
    ],
    stages: [
      {
        key: "scan-lots",
        title: "Evaluate lot expiries",
        description: "Scans active stock lots against org shelf-life thresholds.",
        kind: "ACTION",
      },
      {
        key: "auto-quarantine",
        title: "Quarantine expired stock",
        description: "Locks expired inventory lots from saleable availability.",
        kind: "VALIDATION",
      },
      {
        key: "escalate-critical",
        title: "Escalate open alerts",
        description: "Counts unresolved critical lots and raises escalation notices.",
        kind: "ESCALATION",
      },
    ],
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
    triggerMode: "HYBRID",
    recommendedBundle: "STARTER",
    supportsSchedule: true,
    defaultScheduleEnabled: true,
    defaultIntervalMinutes: 15,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 180,
    defaultConfig: {
      dedupeWindowSeconds: 180,
    },
    configFields: [
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Prevents duplicate scheduled report sweeps within this cooldown.",
        type: "number",
        defaultValue: 180,
        min: 0,
        max: 3600,
        unit: "sec",
      },
    ],
    stages: [
      {
        key: "find-due",
        title: "Identify due schedules",
        description: "Finds report definitions whose next run timestamp has elapsed.",
        kind: "TRIGGER",
      },
      {
        key: "compile-export",
        title: "Compile & store artifacts",
        description: "Generates CSV/PDF outputs and persists report run metadata.",
        kind: "ACTION",
      },
      {
        key: "deliver",
        title: "Dispatch notifications",
        description: "Sends completed report links to configured subscribers.",
        kind: "ACTION",
      },
    ],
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
    triggerMode: "HYBRID",
    recommendedBundle: "STARTER",
    supportsSchedule: true,
    defaultScheduleEnabled: true,
    defaultIntervalMinutes: 5,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 60,
    defaultConfig: {
      batchSize: 25,
      dedupeWindowSeconds: 60,
    },
    configFields: [
      {
        key: "batchSize",
        label: "Dispatch batch size",
        description: "Maximum outbox messages processed per execution cycle.",
        type: "number",
        defaultValue: 25,
        min: 5,
        max: 250,
        unit: "items",
      },
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Suppresses overlapping outbox runs during this window.",
        type: "number",
        defaultValue: 60,
        min: 0,
        max: 3600,
        unit: "sec",
      },
    ],
    stages: [
      {
        key: "claim-batch",
        title: "Claim pending events",
        description: "Selects pending email and webhook messages up to batch size.",
        kind: "TRIGGER",
      },
      {
        key: "dispatch-retry",
        title: "Deliver with backoff",
        description: "Dispatches outbound payloads and records delivery attempts.",
        kind: "ACTION",
      },
    ],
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
    triggerMode: "EVENT_DRIVEN",
    recommendedBundle: "COMMERCE",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 300,
    defaultConfig: {
      paymentSlaHours: 24,
      fulfillmentSlaHours: 48,
      dedupeWindowSeconds: 300,
      targetRoles: ["owner", "admin", "manager"],
    },
    configFields: [
      {
        key: "paymentSlaHours",
        label: "Payment SLA window",
        description: "Hours before an unpaid confirmed order triggers a payment reminder.",
        type: "number",
        defaultValue: 24,
        min: 1,
        max: 720,
        unit: "hrs",
      },
      {
        key: "fulfillmentSlaHours",
        label: "Fulfillment SLA window",
        description: "Hours allowed for order packing and delivery before SLA breach alert.",
        type: "number",
        defaultValue: 48,
        min: 1,
        max: 720,
        unit: "hrs",
      },
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Prevents duplicate orchestration starts for the same order.",
        type: "number",
        defaultValue: 300,
        min: 0,
        max: 86400,
        unit: "sec",
      },
      {
        key: "targetRoles",
        label: "SLA breach recipient roles",
        description: "Roles notified when payment or fulfillment SLA timers expire.",
        type: "roles",
        defaultValue: ["owner", "admin", "manager"],
      },
    ],
    stages: [
      {
        key: "verify-order",
        title: "Verify payment & status",
        description: "Checks initial order payment settlement and fulfillment state.",
        kind: "VALIDATION",
      },
      {
        key: "payment-wait",
        title: "Await payment signal",
        description: "Waits up to payment SLA hours before issuing payment reminder.",
        kind: "WAIT",
      },
      {
        key: "fulfillment-wait",
        title: "Monitor fulfillment SLA",
        description: "Tracks dispatch completion or raises breach notification.",
        kind: "ESCALATION",
      },
    ],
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
    triggerMode: "EVENT_DRIVEN",
    recommendedBundle: "COMMERCE",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 300,
    defaultConfig: {
      followUpHours: 72,
      dedupeWindowSeconds: 300,
      targetRoles: ["owner", "admin", "manager"],
    },
    configFields: [
      {
        key: "followUpHours",
        label: "Delivery follow-up window",
        description: "Fallback hours before overdue PO delivery escalates when no ETA is set.",
        type: "number",
        defaultValue: 72,
        min: 1,
        max: 720,
        unit: "hrs",
      },
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Cooldown window preventing redundant PO lifecycle starts.",
        type: "number",
        defaultValue: 300,
        min: 0,
        max: 86400,
        unit: "sec",
      },
      {
        key: "targetRoles",
        label: "Escalation recipient roles",
        description: "Roles notified when supplier deliveries become overdue.",
        type: "roles",
        defaultValue: ["owner", "admin", "manager"],
      },
    ],
    stages: [
      {
        key: "await-receipt",
        title: "Await goods receipt",
        description: "Waits for expected supplier delivery date or goodsReceived signal.",
        kind: "WAIT",
      },
      {
        key: "check-overdue",
        title: "Verify receipt & escalate",
        description: "Confirms GRN receipt in ERP or alerts procurement managers.",
        kind: "ESCALATION",
      },
      {
        key: "bill-followup",
        title: "Track vendor bill",
        description: "Monitors QC verification and vendor bill settlement.",
        kind: "ACTION",
      },
    ],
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
    triggerMode: "EVENT_DRIVEN",
    recommendedBundle: "COMMERCE",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 300,
    defaultConfig: {
      targetCompletionHours: 48,
      dedupeWindowSeconds: 300,
      targetRoles: ["owner", "admin", "manager"],
    },
    configFields: [
      {
        key: "targetCompletionHours",
        label: "Target completion SLA",
        description: "Hours before an unfinished batch triggers a production SLA alert.",
        type: "number",
        defaultValue: 48,
        min: 1,
        max: 720,
        unit: "hrs",
      },
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Suppresses duplicate workflows for the same batch.",
        type: "number",
        defaultValue: 300,
        min: 0,
        max: 86400,
        unit: "sec",
      },
      {
        key: "targetRoles",
        label: "Escalation recipient roles",
        description: "Roles notified if batch completion exceeds SLA.",
        type: "roles",
        defaultValue: ["owner", "admin", "manager"],
      },
    ],
    stages: [
      {
        key: "track-ops",
        title: "Track batch operations",
        description: "Captures operationCompleted and qcPassed execution signals.",
        kind: "WAIT",
      },
      {
        key: "sla-guard",
        title: "Verify batch completion",
        description: "Checks live batch status at SLA deadline and escalates delays.",
        kind: "ESCALATION",
      },
    ],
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
    triggerMode: "EVENT_DRIVEN",
    recommendedBundle: "COMMERCE",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 300,
    defaultConfig: {
      autoAssignOperators: true,
      maxStaffUtilizationPct: 85,
      restockFollowUpHours: 12,
      productionSlaHours: 48,
      dedupeWindowSeconds: 300,
    },
    configFields: [
      {
        key: "autoAssignOperators",
        label: "Auto-assign available operators",
        description: "Automatically allocate eligible staff to generated production shifts.",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "maxStaffUtilizationPct",
        label: "Max staff utilization cap",
        description: "Upper utilization threshold used when balancing operator assignments.",
        type: "number",
        defaultValue: 85,
        min: 20,
        max: 100,
        unit: "%",
      },
      {
        key: "restockFollowUpHours",
        label: "Restock reminder interval",
        description: "Hours before alerting managers if raw materials remain out of stock.",
        type: "number",
        defaultValue: 12,
        min: 1,
        max: 168,
        unit: "hrs",
      },
      {
        key: "productionSlaHours",
        label: "Production SLA target",
        description: "Target turnaround window once materials are ready for production.",
        type: "number",
        defaultValue: 48,
        min: 1,
        max: 720,
        unit: "hrs",
      },
    ],
    stages: [
      {
        key: "evaluate-stock",
        title: "Evaluate material readiness",
        description: "Checks component inventory and notifies managers of shortfalls.",
        kind: "VALIDATION",
      },
      {
        key: "wait-restock",
        title: "Pause for restock (if short)",
        description: "Holds orchestration until materialsRestocked signal arrives.",
        kind: "WAIT",
      },
      {
        key: "schedule-staff",
        title: "Provision batches & shifts",
        description: "Creates production batches, work items, and balanced shifts.",
        kind: "ACTION",
      },
      {
        key: "finalize-ready",
        title: "Finalize pre-order ready",
        description: "Transitions order planning status to READY upon completion.",
        kind: "ACTION",
      },
    ],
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
    triggerMode: "HYBRID",
    recommendedBundle: "STARTER",
    supportsSchedule: true,
    defaultScheduleEnabled: true,
    defaultIntervalMinutes: null,
    defaultCronExpression: "0 8 * * *",
    defaultDedupeWindowSeconds: 3600,
    defaultConfig: {
      dedupeWindowSeconds: 3600,
      targetRoles: ["owner", "admin"],
    },
    configFields: [
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Avoids duplicate billing notices within the cooldown interval.",
        type: "number",
        defaultValue: 3600,
        min: 60,
        max: 86400,
        unit: "sec",
      },
      {
        key: "targetRoles",
        label: "Billing alert recipient roles",
        description: "Roles receiving trial expiry and grace-period notices.",
        type: "roles",
        defaultValue: ["owner", "admin"],
      },
    ],
    stages: [
      {
        key: "evaluate-entitlement",
        title: "Evaluate entitlement state",
        description: "Checks remaining trial days, grace window, and lockout status.",
        kind: "VALIDATION",
      },
      {
        key: "notify-billing",
        title: "Dispatch billing notices",
        description: "Alerts account owners prior to trial expiry or grace termination.",
        kind: "ESCALATION",
      },
    ],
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
    triggerMode: "EVENT_DRIVEN",
    recommendedBundle: "FULL_ENTERPRISE",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 1800,
    defaultConfig: {
      sendReminderAfterHours: 24,
      dedupeWindowSeconds: 1800,
      targetRoles: ["owner", "admin"],
    },
    configFields: [
      {
        key: "sendReminderAfterHours",
        label: "Setup reminder delay",
        description: "Hours before reminding owners if locations or team remain unconfigured.",
        type: "number",
        defaultValue: 24,
        min: 1,
        max: 336,
        unit: "hrs",
      },
    ],
    stages: [
      {
        key: "provision-defaults",
        title: "Provision workspace defaults",
        description: "Initializes default schedules, billing trial, and workspace settings.",
        kind: "ACTION",
      },
      {
        key: "welcome-notice",
        title: "Send welcome brief",
        description: "Notifies workspace owners that automation defaults are active.",
        kind: "ACTION",
      },
      {
        key: "milestone-check",
        title: "Follow up on setup",
        description: "Verifies location/team readiness after reminder delay.",
        kind: "WAIT",
      },
    ],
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
    triggerMode: "HYBRID",
    recommendedBundle: "WORKFORCE",
    supportsSchedule: true,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: 60,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 600,
    defaultConfig: {
      lookaheadHours: 24,
      escalateOpenShiftMinutes: 60,
      dedupeWindowSeconds: 600,
      targetRoles: ["owner", "admin", "manager"],
    },
    configFields: [
      {
        key: "lookaheadHours",
        label: "Roster lookahead window",
        description: "Hours ahead scanned for upcoming shifts, open slots, and swaps.",
        type: "number",
        defaultValue: 24,
        min: 1,
        max: 336,
        unit: "hrs",
      },
      {
        key: "escalateOpenShiftMinutes",
        label: "Open shift escalation wait",
        description: "Minutes an open shift can remain unclaimed before escalation.",
        type: "number",
        defaultValue: 60,
        min: 5,
        max: 1440,
        unit: "min",
      },
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Minimum delay between repeated shift automation sweeps.",
        type: "number",
        defaultValue: 600,
        min: 0,
        max: 86400,
        unit: "sec",
      },
      {
        key: "targetRoles",
        label: "Roster alert recipient roles",
        description: "Roles alerted about unclaimed open shifts and swap queues.",
        type: "roles",
        defaultValue: ["owner", "admin", "manager"],
      },
    ],
    stages: [
      {
        key: "scan-roster",
        title: "Scan upcoming shifts",
        description: "Reviews upcoming shifts, unclaimed open slots, and swap requests.",
        kind: "ACTION",
      },
      {
        key: "open-shift-watch",
        title: "Monitor open shift claim",
        description: "Waits for shiftClaimed signal before escalating unfilled shifts.",
        kind: "ESCALATION",
      },
    ],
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
    triggerMode: "HYBRID",
    recommendedBundle: "WORKFORCE",
    supportsSchedule: true,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: 60,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 300,
    defaultConfig: {
      dedupeWindowSeconds: 300,
      targetRoles: ["owner", "admin", "manager"],
    },
    configFields: [
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Prevents duplicate SLA sweeps within this cooldown window.",
        type: "number",
        defaultValue: 300,
        min: 0,
        max: 86400,
        unit: "sec",
      },
      {
        key: "targetRoles",
        label: "SLA escalation recipient roles",
        description: "Roles alerted when work items miss their due timestamp.",
        type: "roles",
        defaultValue: ["owner", "admin", "manager"],
      },
    ],
    stages: [
      {
        key: "wait-due",
        title: "Track due deadline",
        description: "Monitors item completion signal until scheduled due timestamp.",
        kind: "WAIT",
      },
      {
        key: "sweep-overdue",
        title: "Sweep & escalate SLAs",
        description: "Marks overdue work items and notifies responsible managers.",
        kind: "ESCALATION",
      },
    ],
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
    triggerMode: "HYBRID",
    recommendedBundle: "WORKFORCE",
    supportsSchedule: true,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: 30,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 300,
    defaultConfig: {
      escalateAfterMinutes: 240,
      dedupeWindowSeconds: 300,
      targetRoles: ["owner", "admin", "manager"],
    },
    configFields: [
      {
        key: "escalateAfterMinutes",
        label: "Approval escalation SLA",
        description: "Minutes a pending approval stays open before manager escalation.",
        type: "number",
        defaultValue: 240,
        min: 5,
        max: 10080,
        unit: "min",
      },
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Cooldown window before another sweep starts.",
        type: "number",
        defaultValue: 300,
        min: 0,
        max: 86400,
        unit: "sec",
      },
      {
        key: "targetRoles",
        label: "Escalation recipient roles",
        description: "Approver roles alerted on overdue exceptions and handovers.",
        type: "roles",
        defaultValue: ["owner", "admin", "manager"],
      },
    ],
    stages: [
      {
        key: "monitor-pending",
        title: "Monitor pending approval",
        description: "Waits for approvalResolved signal within configured SLA window.",
        kind: "WAIT",
      },
      {
        key: "verify-and-escalate",
        title: "Sweep overdue queues",
        description: "Checks attendance, review, swap, and handover queues and alerts leads.",
        kind: "ESCALATION",
      },
    ],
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
    triggerMode: "HYBRID",
    recommendedBundle: "WORKFORCE",
    supportsSchedule: true,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: 30,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 300,
    defaultConfig: {
      mode: "FULL_SYNC",
      dedupeWindowSeconds: 300,
    },
    configFields: [
      {
        key: "mode",
        label: "Sync execution mode",
        description: "Scope performed on scheduled or manual CRM bridge runs.",
        type: "select",
        defaultValue: "FULL_SYNC",
        options: [
          { value: "FULL_SYNC", label: "Full Sync (Catalog & Webhooks)" },
          { value: "CATALOG_SYNC", label: "Catalog Push Only" },
          { value: "WEBHOOK_RETRY", label: "Webhook Verification & Retry" },
        ],
      },
      {
        key: "dedupeWindowSeconds",
        label: "Deduplication cooldown",
        description: "Prevents back-to-back CRM bridge sync bursts.",
        type: "number",
        defaultValue: 300,
        min: 0,
        max: 86400,
        unit: "sec",
      },
    ],
    stages: [
      {
        key: "check-connection",
        title: "Verify CRM connection",
        description: "Checks whether the organization CRM bridge integration is enabled.",
        kind: "VALIDATION",
      },
      {
        key: "sync-records",
        title: "Sync catalog & webhooks",
        description: "Pushes updated catalog items and verifies recent webhook events.",
        kind: "ACTION",
      },
    ],
    signals: [],
    queries: [],
  },
  {
    workflowType: "CUSTOM_RULE",
    workflowName: TEMPORAL_WORKFLOW_NAMES.CUSTOM_RULE,
    title: "Custom Organization Rule Pipeline",
    category: "WORKFORCE_CRM",
    description:
      "Executes organization-defined trigger conditions and multi-step operational actions cleanly on schedule or on demand.",
    triggerMode: "HYBRID",
    recommendedBundle: "FULL_ENTERPRISE",
    supportsSchedule: false,
    defaultScheduleEnabled: false,
    defaultIntervalMinutes: null,
    defaultCronExpression: null,
    defaultDedupeWindowSeconds: 300,
    defaultConfig: {
      dedupeWindowSeconds: 300,
    },
    configFields: [
      {
        key: "dedupeWindowSeconds",
        label: "Default deduplication cooldown",
        description: "Baseline cooldown window applied to custom rule executions.",
        type: "number",
        defaultValue: 300,
        min: 0,
        max: 86400,
        unit: "sec",
      },
    ],
    stages: [
      {
        key: "evaluate-conditions",
        title: "Evaluate rule conditions",
        description: "Checks organization thresholds (branch scope, low stock, or open items).",
        kind: "VALIDATION",
      },
      {
        key: "execute-steps",
        title: "Run configured actions",
        description: "Executes ordered steps: notify roles, create tasks, or trigger sweeps.",
        kind: "ACTION",
      },
    ],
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

export function buildOrgCustomScheduleId(
  organizationId: string,
  customWorkflowId: string,
): string {
  const org = sanitizeWorkflowIdSegment(organizationId);
  const ref = sanitizeWorkflowIdSegment(customWorkflowId);
  return `org-custom-schedule:${org}:${ref}`;
}

export interface BaseOrgWorkflowInput {
  organizationId: string;
  workflowId?: string;
  triggeredByUserId?: string | null;
  triggerSource?: string;
  dedupeWindowSeconds?: number;
  targetRoles?: string[];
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
    | "AWAITING_DEPOSIT"
    | "MANUAL_QUEUE"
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

export type CustomRuleTriggerType =
  | "MANUAL"
  | "SCHEDULE"
  | "LOW_STOCK_THRESHOLD"
  | "EXPIRY_THRESHOLD"
  | "OVERDUE_APPROVALS"
  | "ORDER_SLA_BREACH";

export type CustomRuleStepType =
  | "NOTIFY_ROLES"
  | "CREATE_WORK_ITEM"
  | "TRIGGER_WORKFLOW"
  | "DISPATCH_WEBHOOK"
  | "AUDIT_CHECKPOINT";

export interface CustomRuleWorkflowStep {
  id?: string;
  type: CustomRuleStepType;
  label: string;
  config: Record<string, unknown>;
}

export interface CustomRuleWorkflowConditions {
  locationId?: string | null;
  minThresholdCount?: number | null;
  onlyWhenConditionMatches?: boolean;
}

export interface CustomRuleWorkflowInput extends BaseOrgWorkflowInput {
  customWorkflowId: string;
  customCode: string;
  customName: string;
  triggerType?: CustomRuleTriggerType;
  conditions?: CustomRuleWorkflowConditions | null;
  steps?: CustomRuleWorkflowStep[];
}

export interface CustomRuleWorkflowResult extends ActivityExecutionSummary {
  customWorkflowId: string;
  matchedCondition: boolean;
  executedSteps: Array<{
    stepIndex: number;
    type: CustomRuleStepType;
    label: string;
    ok: boolean;
    summary: string;
  }>;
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
    targetRoles?: string[];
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

  executeCustomWorkflowStepsActivity(
    input: CustomRuleWorkflowInput,
  ): Promise<CustomRuleWorkflowResult>;
}
