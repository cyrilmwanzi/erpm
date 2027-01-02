import type { ScaceSdk } from "@scace/sdk";

export type ProductionTaskSourceType = "RECIPE" | "ROUTING_OPERATION" | "AD_HOC";
export type ProductionBatchTaskStatus =
  | "TODO"
  | "IN_PROGRESS"
  | "DONE"
  | "WAIVED"
  | "CANCELLED";

export type ProductionBatchTaskEventType =
  | "CREATED"
  | "ASSIGNED"
  | "REASSIGNED"
  | "STARTED"
  | "COMPLETED"
  | "REOPENED"
  | "WAIVED"
  | "UPDATED"
  | "SYNCED_FROM_WORKITEM";

export interface StaffOption {
  id: string;
  displayName: string;
  employeeCode?: string | null;
  jobTitle?: string | null;
}

export interface TaskTemplateNode {
  id?: string;
  localId: string;
  sequence: number;
  title: string;
  instructions: string;
  estimatedMinutes: number;
  isRequired: boolean;
  defaultRoleHint: string;
  subtasks: TaskTemplateNode[];
}

export interface PreviewTaskTemplateItem {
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
}

export interface BatchTaskAssignmentDraft {
  sourceTemplateId?: string | null;
  parentTaskRef?: string | null;
  sourceType?: ProductionTaskSourceType;
  routingOperationId?: string | null;
  sequence?: number;
  title?: string;
  instructions?: string | null;
  estimatedMinutes?: number;
  isRequired?: boolean;
  assignedStaffId?: string | null;
  dueAt?: string | null;
  applyToSubtasks?: boolean;
}

export interface BatchTaskRecord {
  id: string;
  productionBatchId: string;
  productionOperationId: string | null;
  sourceTemplateId: string | null;
  parentTaskId: string | null;
  sourceType: ProductionTaskSourceType;
  sequence: number;
  title: string;
  instructions: string | null;
  estimatedMinutes: number;
  isRequired: boolean;
  status: ProductionBatchTaskStatus;
  assignedStaffId: string | null;
  assignedStaff: StaffOption | null;
  assignedAt: string | null;
  dueAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  completedByStaff: StaffOption | null;
  completionNotes: string | null;
  waivedAt: string | null;
  waivedReason: string | null;
  workItemId: string | null;
  workItem?: {
    id: string;
    itemNumber: string;
    status: string;
    dueAt: string | null;
  } | null;
  productionOperation?: {
    id: string;
    operationCode: string;
    name: string;
    sequence: number;
  } | null;
  subtasks: BatchTaskRecord[];
}

export interface BatchTaskBlockingItem {
  id: string;
  parentTaskId: string | null;
  parentTitle: string | null;
  title: string;
  status: ProductionBatchTaskStatus;
  isRequired: boolean;
  sourceType: ProductionTaskSourceType;
  productionOperationId: string | null;
  assignedStaff: StaffOption | null;
  dueAt: string | null;
  workItemId: string | null;
}

export interface BatchTaskSummary {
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
  blockingItems: BatchTaskBlockingItem[];
}

export interface BatchTaskEventRecord {
  id: string;
  batchTaskId: string;
  productionBatchId: string;
  eventType: ProductionBatchTaskEventType;
  actorUserId: string | null;
  actorStaff: StaffOption | null;
  fromStaff: StaffOption | null;
  toStaff: StaffOption | null;
  fromStatus: ProductionBatchTaskStatus | null;
  toStatus: ProductionBatchTaskStatus | null;
  note: string | null;
  createdAt: string;
  batchTask: {
    id: string;
    title: string;
    parentTaskId: string | null;
  };
}

export function extractTaskBlockersFromApiError(err: unknown): BatchTaskBlockingItem[] {
  if (!err || typeof err !== "object") return [];
  const rec = err as {
    code?: string;
    details?: { code?: string; blockingTasks?: BatchTaskBlockingItem[] };
    response?: { data?: { code?: string; blockingTasks?: BatchTaskBlockingItem[] } };
    body?: { code?: string; blockingTasks?: BatchTaskBlockingItem[] };
  };
  const candidates =
    rec.details?.blockingTasks ??
    rec.response?.data?.blockingTasks ??
    rec.body?.blockingTasks ??
    [];
  return Array.isArray(candidates) ? candidates : [];
}

export function makeLocalTaskId(): string {
  return `tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatShortTimestamp(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function fetchOrgStaffOptions(api: ScaceSdk): Promise<StaffOption[]> {
  try {
    const res = await api.staff.listStaff({ limit: 100 });
    const raw = (res as { items?: Array<Record<string, unknown>> }).items ?? [];
    return raw
      .filter((s) => s && typeof s.id === "string" && s.status !== "INACTIVE" && s.status !== "TERMINATED")
      .map((s) => ({
        id: String(s.id),
        displayName: String(s.displayName ?? s.name ?? "Staff"),
        employeeCode: typeof s.employeeCode === "string" ? s.employeeCode : null,
        jobTitle: typeof s.jobTitle === "string" ? s.jobTitle : null,
      }));
  } catch {
    return [];
  }
}

export function formatTaskStatusLabel(status: ProductionBatchTaskStatus): string {
  switch (status) {
    case "DONE":
      return "Signed off";
    case "WAIVED":
      return "Waived";
    case "IN_PROGRESS":
      return "In progress";
    case "CANCELLED":
      return "Cancelled";
    case "TODO":
    default:
      return "Open";
  }
}

export function formatTaskEventLabel(eventType: ProductionBatchTaskEventType): string {
  switch (eventType) {
    case "CREATED":
      return "Created";
    case "ASSIGNED":
      return "Assigned";
    case "REASSIGNED":
      return "Reassigned";
    case "STARTED":
      return "Started";
    case "COMPLETED":
      return "Signed off";
    case "REOPENED":
      return "Reopened";
    case "WAIVED":
      return "Waived";
    case "UPDATED":
      return "Updated";
    case "SYNCED_FROM_WORKITEM":
      return "Synced from ERP";
  }
}

export function canUserWaiveTasks(user?: {
  serverRole?: string;
  role?: string;
  permissions?: Record<string, string[]>;
} | null): boolean {
  if (!user) return false;
  const prodPerms = user.permissions?.production;
  if (Array.isArray(prodPerms)) {
    return prodPerms.includes("qc") || prodPerms.includes("release");
  }
  const roleUpper = `${user.serverRole ?? ""} ${user.role ?? ""}`.toUpperCase();
  return (
    roleUpper.includes("OWNER") ||
    roleUpper.includes("ADMIN") ||
    roleUpper.includes("MANAGER") ||
    roleUpper.includes("SUPERVISOR") ||
    roleUpper.includes("LEAD") ||
    roleUpper.includes("QA")
  );
}
