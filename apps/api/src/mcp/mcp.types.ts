import type {
  McpActionStatus,
  McpExecutionMode,
  McpPrincipalType,
} from "@scace/db";
import type { OrgPermissionRequirement } from "../auth/permissions.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";

export interface UpsertMcpSecurityPolicyInput {
  mcpEnabled?: boolean;
  defaultExecutionMode?: McpExecutionMode;
  requireHumanApprovalForPublish?: boolean;
  requireHumanApprovalForUndo?: boolean;
  allowServicePrincipalDirectExecute?: boolean;
  allowDraftStagedActions?: boolean;
  deniedTools?: string[];
  highRiskTools?: string[];
  maxBatchSize?: number;
  draftTtlHours?: number;
  logReadTools?: boolean;
}

export interface UpsertMcpClientRuleInput {
  principalType: McpPrincipalType;
  oauthClientId?: string | null;
  patId?: string | null;
  isActive?: boolean;
  executionMode?: McpExecutionMode;
  draftOnly?: boolean;
  allowedTools?: string[];
  deniedTools?: string[];
  requireApprovalForTools?: string[];
  maxBatchSize?: number | null;
  notes?: string | null;
}

export interface ListMcpClientRulesQuery {
  principalType?: McpPrincipalType;
  isActive?: boolean;
}

export interface ListMcpActionsQuery {
  status?: McpActionStatus;
  toolName?: string;
  oauthClientId?: string;
  patId?: string;
  onlyUndoable?: boolean;
  limit?: number;
  cursor?: string;
}

export interface CallMcpToolInput {
  arguments?: Record<string, unknown>;
  mode?: "AUTO" | "DRAFT" | "DIRECT";
  note?: string | null;
}

export interface ReviewMcpDraftInput {
  approve: boolean;
  publishNow?: boolean;
  note?: string | null;
}

export interface PublishMcpDraftInput {
  note?: string | null;
  overrideConflicts?: boolean;
}

export interface UndoMcpActionInput {
  reason?: string | null;
  force?: boolean;
}

export interface McpToolExecutionResult {
  resultSummary: Record<string, unknown>;
  targetEntityType?: string | null;
  targetEntityId?: string | null;
  targetEntityIds?: string[];
  beforeSnapshot?: Record<string, unknown> | null;
  afterSnapshot?: Record<string, unknown> | null;
  rollbackStrategy?: string | null;
}

export interface McpToolDefinition {
  name: string;
  category:
    | "MCP_GOVERNANCE"
    | "ORGANIZATION"
    | "WORKFORCE"
    | "SHIFT_SCHEDULING"
    | "WORKFORCE_LOAD"
    | "ATTENDANCE_SWAPS"
    | "MANAGER_APPROVALS"
    | "CATALOG_ITEMS"
    | "INVENTORY_TRANSFERS"
    | "PROCUREMENT";
  title: string;
  description: string;
  isMutation: boolean;
  reversible: boolean;
  requiredPermissions: OrgPermissionRequirement;
  inputJsonSchema: Record<string, unknown>;
  parseArgs: (raw: unknown) => Record<string, unknown>;
  checkBatchSize?: (args: Record<string, unknown>) => number;
  preview: (
    tenant: AuthenticatedOrganization,
    args: Record<string, unknown>,
  ) => Promise<Record<string, unknown>>;
  execute: (
    tenant: AuthenticatedOrganization,
    args: Record<string, unknown>,
    ipAddress?: string,
  ) => Promise<McpToolExecutionResult>;
}

export interface EffectiveMcpCallerPolicy {
  mcpEnabled: boolean;
  executionMode: McpExecutionMode;
  effectiveDraftOnly: boolean;
  requireHumanApprovalForPublish: boolean;
  requireHumanApprovalForUndo: boolean;
  allowServicePrincipalDirectExecute: boolean;
  allowDraftStagedActions: boolean;
  maxBatchSize: number;
  draftTtlHours: number;
  logReadTools: boolean;
  orgDeniedTools: string[];
  highRiskTools: string[];
  matchedRule: {
    id: string;
    principalType: McpPrincipalType;
    oauthClientId: string | null;
    patId: string | null;
    isActive: boolean;
    executionMode: McpExecutionMode;
    draftOnly: boolean;
    allowedTools: string[];
    deniedTools: string[];
    requireApprovalForTools: string[];
    maxBatchSize: number | null;
  } | null;
}

export interface McpJsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}
