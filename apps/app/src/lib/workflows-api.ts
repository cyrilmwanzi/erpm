import type {
  ScaceSdk,
  WorkflowsCancelWorkflowResponse,
  WorkflowsCreateCustomWorkflowInput,
  WorkflowsCreateCustomWorkflowResponse,
  WorkflowsDeleteCustomWorkflowResponse,
  WorkflowsGetOverviewResponse,
  WorkflowsGetRunResponse,
  WorkflowsListRunsQuery,
  WorkflowsListRunsResponse,
  WorkflowsProvisionWorkflowsInput,
  WorkflowsProvisionWorkflowsResponse,
  WorkflowsResetPolicyResponse,
  WorkflowsSignalWorkflowResponse,
  WorkflowsStartWorkflowInput,
  WorkflowsStartWorkflowResponse,
  WorkflowsTriggerCustomWorkflowResponse,
  WorkflowsTriggerPolicyResponse,
  WorkflowsUpdateCustomWorkflowInput,
  WorkflowsUpdateCustomWorkflowResponse,
  WorkflowsUpsertPolicyInput,
  WorkflowsUpsertPolicyResponse,
} from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';

export { getApiErrorMessage };

export type WorkflowStatusInfo = WorkflowsGetOverviewResponse['status'];
export type WorkflowBundleInfo = WorkflowsGetOverviewResponse['bundles'][number];
export type WorkflowPolicyRecord = WorkflowsGetOverviewResponse['policies'][number];
export type WorkflowConfigField = WorkflowPolicyRecord['configFields'][number];
export type WorkflowStageSpec = WorkflowPolicyRecord['stages'][number];
export type WorkflowMetricsData = WorkflowsGetOverviewResponse['metrics'];
export type WorkflowTypeMetrics = WorkflowMetricsData['byWorkflowType'][number];
export type WorkflowRunRecord = WorkflowsListRunsResponse['items'][number];
export type WorkflowRunDetail = WorkflowsGetRunResponse;
export type WorkflowAutomationType = WorkflowPolicyRecord['workflowType'];
export type WorkflowCategory = WorkflowPolicyRecord['category'];
export type WorkflowTriggerMode = WorkflowPolicyRecord['triggerMode'];
export type WorkflowBundleCode = WorkflowBundleInfo['code'];
export type WorkflowExecutionStatus = WorkflowRunRecord['status'];

export type CustomRuleTriggerType = NonNullable<WorkflowsCreateCustomWorkflowInput['triggerType']>;
export type CustomRuleStepType = WorkflowsCreateCustomWorkflowInput['steps'][number]['type'];

export interface CustomWorkflowStep {
  id: string;
  type: CustomRuleStepType;
  label: string;
  config: Record<string, unknown>;
}

export interface CustomWorkflowConditions {
  locationId?: string | null;
  minThresholdCount?: number | null;
  onlyWhenConditionMatches?: boolean;
}

export interface CustomWorkflowRecord {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string | null;
  category: string;
  isEnabled: boolean;
  triggerType: CustomRuleTriggerType | string;
  scheduleEnabled: boolean;
  cronExpression: string | null;
  intervalMinutes: number | null;
  timezone: string;
  temporalScheduleId: string | null;
  conditions: CustomWorkflowConditions | null;
  steps: CustomWorkflowStep[];
  dedupeWindowSeconds: number;
  lastTriggeredAt: string | null;
  lastCompletedAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface WorkflowLocationOption {
  id: string;
  code: string;
  name: string;
}

export interface WorkflowsOverviewData {
  status: WorkflowStatusInfo;
  bundles: WorkflowBundleInfo[];
  policies: WorkflowPolicyRecord[];
  customWorkflows: CustomWorkflowRecord[];
  metrics: WorkflowMetricsData;
  locations: WorkflowLocationOption[];
}

function requireClient(session: AuthSession | null): {
  sdk: ScaceSdk;
  organizationId: string;
} {
  if (!isSessionAuthenticated(session) || !session) {
    throw new Error('Authentication required. Please sign in to Scace ERP.');
  }
  const organizationId = session.organization?.id;
  if (!organizationId) {
    throw new Error('No active organization selected. Select or join an organization first.');
  }
  return {
    sdk: createAuthenticatedScaceClient(session),
    organizationId,
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeCustomWorkflow(
  raw: WorkflowsGetOverviewResponse['customWorkflows'][number],
): CustomWorkflowRecord {
  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const steps: CustomWorkflowStep[] = rawSteps
    .filter((entry): entry is Record<string, unknown> => isPlainRecord(entry))
    .map((entry, idx) => ({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id : `step_${idx + 1}`,
      type: typeof entry.type === 'string' ? (entry.type as CustomRuleStepType) : 'NOTIFY_ROLES',
      label:
        typeof entry.label === 'string' && entry.label.trim() ? entry.label : `Step ${idx + 1}`,
      config: isPlainRecord(entry.config) ? entry.config : {},
    }));

  const rawCond = isPlainRecord(raw.conditions) ? raw.conditions : null;
  const conditions: CustomWorkflowConditions | null = rawCond
    ? {
        locationId: typeof rawCond.locationId === 'string' ? rawCond.locationId : null,
        minThresholdCount:
          typeof rawCond.minThresholdCount === 'number' ? rawCond.minThresholdCount : null,
        onlyWhenConditionMatches:
          typeof rawCond.onlyWhenConditionMatches === 'boolean'
            ? rawCond.onlyWhenConditionMatches
            : true,
      }
    : null;

  return {
    ...raw,
    conditions,
    steps,
  };
}

export const WORKFLOW_CATEGORY_LABELS: Record<WorkflowCategory, string> = {
  SCHEDULER: 'Schedulers',
  COMMERCE_OPS: 'Commerce Ops',
  TENANT_BILLING: 'Tenant & Billing',
  WORKFORCE_CRM: 'Workforce & CRM',
};

export const WORKFLOW_TRIGGER_MODE_LABELS: Record<WorkflowTriggerMode, string> = {
  SCHEDULED: 'Scheduled',
  EVENT_DRIVEN: 'Event-driven',
  HYBRID: 'Hybrid',
};

export const CUSTOM_RULE_TRIGGER_LABELS: Record<CustomRuleTriggerType, string> = {
  MANUAL: 'Manual trigger',
  SCHEDULE: 'Recurring schedule',
  LOW_STOCK_THRESHOLD: 'Low-stock threshold check',
  EXPIRY_THRESHOLD: 'Near-expiry stock check',
  OVERDUE_APPROVALS: 'Overdue approvals check',
  ORDER_SLA_BREACH: 'Order SLA breach check',
};

export const CUSTOM_RULE_STEP_LABELS: Record<CustomRuleStepType, string> = {
  NOTIFY_ROLES: 'Notify roles',
  CREATE_WORK_ITEM: 'Create work item',
  TRIGGER_WORKFLOW: 'Trigger built-in workflow',
  DISPATCH_WEBHOOK: 'Dispatch webhook',
  AUDIT_CHECKPOINT: 'Record audit checkpoint',
};

export const ORGANIZATION_ROLE_OPTIONS = [
  { value: 'owner', label: 'Owner' },
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'supervisor', label: 'Supervisor' },
  { value: 'staff', label: 'Staff' },
] as const;

export function formatCategoryLabel(category: WorkflowCategory): string {
  return WORKFLOW_CATEGORY_LABELS[category] ?? category;
}

export function formatTriggerModeLabel(mode: WorkflowTriggerMode): string {
  return WORKFLOW_TRIGGER_MODE_LABELS[mode] ?? mode;
}

export function formatWorkflowRunStatus(status: string | null | undefined): string {
  switch (status) {
    case 'RUNNING':
      return 'Running';
    case 'COMPLETED':
      return 'Completed';
    case 'FALLBACK_EXECUTED':
      return 'Fallback Executed';
    case 'FAILED':
      return 'Failed';
    case 'CANCELLED':
      return 'Cancelled';
    case 'TIMED_OUT':
      return 'Timed Out';
    case 'TERMINATED':
      return 'Terminated';
    default:
      return 'Idle';
  }
}

export function getStatusToneForWorkflowStatus(
  status: string | null | undefined,
): 'success' | 'warning' | 'error' | 'info' | 'neutral' {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'RUNNING':
      return 'info';
    case 'FALLBACK_EXECUTED':
    case 'CANCELLED':
      return 'warning';
    case 'FAILED':
    case 'TIMED_OUT':
    case 'TERMINATED':
      return 'error';
    default:
      return 'neutral';
  }
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${(ms / 60_000).toFixed(1)} min`;
}

export function formatScheduleSummary(policy: {
  supportsSchedule?: boolean;
  scheduleEnabled: boolean;
  cronExpression: string | null;
  intervalMinutes: number | null;
  timezone?: string;
}): string {
  if (policy.supportsSchedule === false) return 'Event-driven only';
  if (!policy.scheduleEnabled) return 'Schedule paused';
  if (policy.intervalMinutes) {
    if (policy.intervalMinutes >= 60 && policy.intervalMinutes % 60 === 0) {
      const hrs = policy.intervalMinutes / 60;
      return `Every ${hrs}h (${policy.timezone || 'UTC'})`;
    }
    return `Every ${policy.intervalMinutes}m (${policy.timezone || 'UTC'})`;
  }
  if (policy.cronExpression) {
    return `Cron ${policy.cronExpression} (${policy.timezone || 'UTC'})`;
  }
  return 'Schedule enabled';
}

export async function fetchWorkflowsOverview(
  session: AuthSession | null,
): Promise<WorkflowsOverviewData> {
  const { sdk } = requireClient(session);
  const [overview, locationsRes] = await Promise.all([
    sdk.workflows.getOverview(),
    sdk.locations
      .listLocations({ limit: 100 })
      .catch(() => ({ items: [] as Array<{ id: string; code: string; name: string }> })),
  ]);

  return {
    status: overview.status,
    bundles: overview.bundles,
    policies: overview.policies,
    customWorkflows: overview.customWorkflows.map(normalizeCustomWorkflow),
    metrics: overview.metrics,
    locations: locationsRes.items.map((loc) => ({
      id: loc.id,
      code: loc.code,
      name: loc.name,
    })),
  };
}

export async function fetchWorkflowRuns(
  session: AuthSession | null,
  query: WorkflowsListRunsQuery = {},
): Promise<WorkflowsListRunsResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.listRuns(query);
}

export async function fetchWorkflowRunDetail(
  session: AuthSession | null,
  workflowId: string,
): Promise<WorkflowRunDetail> {
  const { sdk } = requireClient(session);
  return sdk.workflows.getRun(workflowId);
}

export async function provisionWorkflowBundle(
  session: AuthSession | null,
  input: WorkflowsProvisionWorkflowsInput,
): Promise<WorkflowsProvisionWorkflowsResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.provisionWorkflows(input);
}

export async function upsertWorkflowPolicy(
  session: AuthSession | null,
  workflowType: WorkflowAutomationType,
  input: WorkflowsUpsertPolicyInput,
): Promise<WorkflowsUpsertPolicyResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.upsertPolicy(workflowType, input);
}

export async function resetWorkflowPolicy(
  session: AuthSession | null,
  workflowType: WorkflowAutomationType,
): Promise<WorkflowsResetPolicyResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.resetPolicy(workflowType);
}

export async function pauseWorkflowSchedule(
  session: AuthSession | null,
  workflowType: WorkflowAutomationType,
): Promise<WorkflowsUpsertPolicyResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.pauseSchedule(workflowType);
}

export async function resumeWorkflowSchedule(
  session: AuthSession | null,
  workflowType: WorkflowAutomationType,
): Promise<WorkflowsUpsertPolicyResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.resumeSchedule(workflowType);
}

export async function triggerWorkflowPolicy(
  session: AuthSession | null,
  workflowType: WorkflowAutomationType,
): Promise<WorkflowsTriggerPolicyResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.triggerPolicy(workflowType);
}

export async function createCustomWorkflowRule(
  session: AuthSession | null,
  input: WorkflowsCreateCustomWorkflowInput,
): Promise<WorkflowsCreateCustomWorkflowResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.createCustomWorkflow(input);
}

export async function updateCustomWorkflowRule(
  session: AuthSession | null,
  customWorkflowId: string,
  input: WorkflowsUpdateCustomWorkflowInput,
): Promise<WorkflowsUpdateCustomWorkflowResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.updateCustomWorkflow(customWorkflowId, input);
}

export async function deleteCustomWorkflowRule(
  session: AuthSession | null,
  customWorkflowId: string,
): Promise<WorkflowsDeleteCustomWorkflowResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.deleteCustomWorkflow(customWorkflowId);
}

export async function triggerCustomWorkflowRule(
  session: AuthSession | null,
  customWorkflowId: string,
): Promise<WorkflowsTriggerCustomWorkflowResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.triggerCustomWorkflow(customWorkflowId);
}

export async function startWorkflowRun(
  session: AuthSession | null,
  input: WorkflowsStartWorkflowInput,
): Promise<WorkflowsStartWorkflowResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.startWorkflow(input);
}

export async function signalWorkflowRun(
  session: AuthSession | null,
  workflowId: string,
  signalName: string,
  payload?: unknown,
): Promise<WorkflowsSignalWorkflowResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.signalWorkflow(workflowId, { signalName, payload });
}

export async function cancelWorkflowRun(
  session: AuthSession | null,
  workflowId: string,
): Promise<WorkflowsCancelWorkflowResponse> {
  const { sdk } = requireClient(session);
  return sdk.workflows.cancelWorkflow(workflowId);
}
