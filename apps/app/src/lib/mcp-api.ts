import { type AuthSession, createAuthenticatedScaceClient } from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';

export { getApiErrorMessage };

export type McpExecutionMode = 'READ_ONLY' | 'DRAFT_ONLY' | 'APPROVAL_REQUIRED' | 'DIRECT_ALLOWED';
export type McpPrincipalType = 'OAUTH_CLIENT' | 'PAT';
export type McpActionStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'EXECUTED'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'UNDONE'
  | 'FAILED';

export interface McpSecurityPolicyDto {
  id: string | null;
  organizationId: string;
  mcpEnabled: boolean;
  defaultExecutionMode: McpExecutionMode;
  requireHumanApprovalForPublish: boolean;
  requireHumanApprovalForUndo: boolean;
  allowServicePrincipalDirectExecute: boolean;
  allowDraftStagedActions: boolean;
  deniedTools: string[];
  highRiskTools: string[];
  maxBatchSize: number;
  draftTtlHours: number;
  logReadTools: boolean;
  updatedByUserId: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  isDefaultFallback?: boolean;
}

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

export interface McpActionRecordDto {
  id: string;
  organizationId: string;
  actionNumber: string;
  toolName: string;
  category: string;
  isMutation: boolean;
  status: McpActionStatus;
  executionMode: McpExecutionMode;
  authMethod: string;
  actorUserId: string | null;
  oauthClientId: string | null;
  clientId: string | null;
  patId: string | null;
  isServicePrincipal: boolean;
  inputArgs: Record<string, unknown> | null;
  previewSummary: Record<string, unknown> | null;
  resultSummary: Record<string, unknown> | null;
  targetEntityType: string | null;
  targetEntityId: string | null;
  targetEntityIds: string[];
  beforeSnapshot: Record<string, unknown> | null;
  afterSnapshot: Record<string, unknown> | null;
  rollbackStrategy: string | null;
  errorMessage: string | null;
  parentActionId: string | null;
  undoneByActionId: string | null;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  publishedByUserId: string | null;
  publishedAt: string | null;
  undoneByUserId: string | null;
  undoneAt: string | null;
  undoReason: string | null;
  expiresAt: string | null;
  ipAddress: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface McpActionsPage {
  items: McpActionRecordDto[];
  nextCursor: string | null;
}

export interface ListMcpActionsParams {
  status?: McpActionStatus;
  toolName?: string;
  oauthClientId?: string;
  patId?: string;
  onlyUndoable?: boolean;
  limit?: number;
  cursor?: string;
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

export interface McpActionMutationResponse {
  action: McpActionRecordDto;
  result?: unknown;
}

export interface McpUndoActionResponse {
  undoneAction?: McpActionRecordDto;
  undoRecord?: McpActionRecordDto;
  action?: McpActionRecordDto;
  result?: unknown;
}

export interface McpToolSummaryDto {
  name: string;
  title: string;
  description: string;
  category: string;
  isMutation: boolean;
  reversible: boolean;
  inputSchema: Record<string, unknown>;
  policyBehavior: 'READ_ONLY' | 'DRAFT_STAGE_REQUIRED' | 'DIRECT_OR_DRAFT';
}

export interface McpToolsListResponse {
  organizationId: string;
  effectiveExecutionMode: McpExecutionMode;
  effectiveDraftOnly: boolean;
  maxBatchSize: number;
  tools: McpToolSummaryDto[];
}

export const MCP_EXECUTION_MODE_OPTIONS: Array<{
  value: McpExecutionMode;
  label: string;
  description: string;
}> = [
  {
    value: 'READ_ONLY',
    label: 'Read Only',
    description: 'AI agents can only read data; all write and draft actions are blocked.',
  },
  {
    value: 'DRAFT_ONLY',
    label: 'Draft Only',
    description: 'Every mutation is staged as a draft for human approval before applying.',
  },
  {
    value: 'APPROVAL_REQUIRED',
    label: 'Approval Required',
    description: 'Mutations require human approval unless explicitly exempted by policy.',
  },
  {
    value: 'DIRECT_ALLOWED',
    label: 'Direct Allowed',
    description: 'Authorized tools execute immediately while logging snapshots for undo.',
  },
];

export function formatMcpStatusLabel(status: McpActionStatus): string {
  switch (status) {
    case 'DRAFT':
      return 'Draft';
    case 'PENDING_APPROVAL':
      return 'Pending Approval';
    case 'APPROVED':
      return 'Approved';
    case 'EXECUTED':
      return 'Executed';
    case 'PUBLISHED':
      return 'Published';
    case 'REJECTED':
      return 'Rejected';
    case 'UNDONE':
      return 'Undone';
    case 'FAILED':
      return 'Failed';
  }
}

export function getMcpStatusTone(
  status: McpActionStatus,
): 'success' | 'warning' | 'error' | 'info' | 'neutral' {
  switch (status) {
    case 'PUBLISHED':
    case 'EXECUTED':
      return 'success';
    case 'PENDING_APPROVAL':
      return 'warning';
    case 'DRAFT':
    case 'APPROVED':
      return 'info';
    case 'REJECTED':
    case 'FAILED':
      return 'error';
    case 'UNDONE':
      return 'neutral';
  }
}

export function formatMcpExecutionModeLabel(mode: McpExecutionMode): string {
  switch (mode) {
    case 'READ_ONLY':
      return 'Read Only';
    case 'DRAFT_ONLY':
      return 'Draft Only';
    case 'APPROVAL_REQUIRED':
      return 'Approval Required';
    case 'DIRECT_ALLOWED':
      return 'Direct Allowed';
  }
}

export function formatMcpToolLabel(toolName: string): string {
  return toolName
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatMcpCategoryLabel(category: string): string {
  return category
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function formatMcpPrincipalLabel(action: McpActionRecordDto): string {
  if (action.clientId) return action.clientId;
  if (action.oauthClientId) return `OAuth ${action.oauthClientId.slice(0, 8)}`;
  if (action.patId) return `PAT ${action.patId.slice(0, 8)}`;
  return action.authMethod.replace(/_/g, ' ');
}

export function isMcpDraftExpired(action: McpActionRecordDto): boolean {
  if (!action.expiresAt) return false;
  if (
    action.status !== 'DRAFT' &&
    action.status !== 'PENDING_APPROVAL' &&
    action.status !== 'APPROVED'
  ) {
    return false;
  }
  return new Date(action.expiresAt).getTime() < Date.now();
}

export function isMcpDraftReviewable(action: McpActionRecordDto): boolean {
  return action.status === 'DRAFT' || action.status === 'PENDING_APPROVAL';
}

export function isMcpDraftPublishable(action: McpActionRecordDto): boolean {
  return (
    (action.status === 'DRAFT' ||
      action.status === 'PENDING_APPROVAL' ||
      action.status === 'APPROVED') &&
    !isMcpDraftExpired(action)
  );
}

export function isMcpActionUndoable(action: McpActionRecordDto): boolean {
  return (
    (action.status === 'EXECUTED' || action.status === 'PUBLISHED') &&
    Boolean(action.rollbackStrategy) &&
    !action.undoneByActionId
  );
}

export function getMcpActionSummary(action: McpActionRecordDto): string | null {
  const preview = action.previewSummary;
  if (preview && typeof preview === 'object') {
    for (const key of ['summary', 'message', 'description', 'title']) {
      const value = preview[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  }
  const result = action.resultSummary;
  if (result && typeof result === 'object') {
    for (const key of ['summary', 'message', 'description']) {
      const value = result[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  }
  return null;
}

export async function fetchMcpPolicy(
  session: AuthSession,
  organizationId?: string,
): Promise<McpSecurityPolicyDto> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<McpSecurityPolicyDto>({
    method: 'GET',
    path: '/api/v1/mcp/policy',
    options: organizationId ? { organizationId } : undefined,
    responseKind: 'json',
  });
}

export async function updateMcpPolicy(
  session: AuthSession,
  input: UpsertMcpSecurityPolicyInput,
  organizationId?: string,
): Promise<McpSecurityPolicyDto> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<McpSecurityPolicyDto>({
    method: 'PUT',
    path: '/api/v1/mcp/policy',
    body: input,
    options: organizationId ? { organizationId } : undefined,
    responseKind: 'json',
  });
}

export async function listMcpTools(
  session: AuthSession,
  organizationId?: string,
): Promise<McpToolsListResponse> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<McpToolsListResponse>({
    method: 'GET',
    path: '/api/v1/mcp/tools',
    options: organizationId ? { organizationId } : undefined,
    responseKind: 'json',
  });
}

export async function listMcpActions(
  session: AuthSession,
  params: ListMcpActionsParams = {},
  organizationId?: string,
): Promise<McpActionsPage> {
  const sdk = createAuthenticatedScaceClient(session);
  const query: Record<string, unknown> = {
    limit: params.limit ?? 50,
  };
  if (params.status) query.status = params.status;
  if (params.toolName?.trim()) query.toolName = params.toolName.trim();
  if (params.oauthClientId?.trim()) query.oauthClientId = params.oauthClientId.trim();
  if (params.patId?.trim()) query.patId = params.patId.trim();
  if (params.onlyUndoable) query.onlyUndoable = 'true';
  if (params.cursor) query.cursor = params.cursor;

  return sdk.http.request<McpActionsPage>({
    method: 'GET',
    path: '/api/v1/mcp/actions',
    query,
    options: organizationId ? { organizationId } : undefined,
    responseKind: 'json',
  });
}

export async function getMcpAction(
  session: AuthSession,
  actionId: string,
  organizationId?: string,
): Promise<McpActionRecordDto> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<McpActionRecordDto>({
    method: 'GET',
    path: `/api/v1/mcp/actions/${encodeURIComponent(actionId)}`,
    options: organizationId ? { organizationId } : undefined,
    responseKind: 'json',
  });
}

export async function reviewMcpDraft(
  session: AuthSession,
  actionId: string,
  input: ReviewMcpDraftInput,
  organizationId?: string,
): Promise<McpActionMutationResponse> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<McpActionMutationResponse>({
    method: 'POST',
    path: `/api/v1/mcp/actions/${encodeURIComponent(actionId)}/review`,
    body: input,
    options: organizationId ? { organizationId } : undefined,
    responseKind: 'json',
  });
}

export async function publishMcpDraft(
  session: AuthSession,
  actionId: string,
  input: PublishMcpDraftInput = {},
  organizationId?: string,
): Promise<McpActionMutationResponse> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<McpActionMutationResponse>({
    method: 'POST',
    path: `/api/v1/mcp/actions/${encodeURIComponent(actionId)}/publish`,
    body: input,
    options: organizationId ? { organizationId } : undefined,
    responseKind: 'json',
  });
}

export async function undoMcpAction(
  session: AuthSession,
  actionId: string,
  input: UndoMcpActionInput = {},
  organizationId?: string,
): Promise<McpUndoActionResponse> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<McpUndoActionResponse>({
    method: 'POST',
    path: `/api/v1/mcp/actions/${encodeURIComponent(actionId)}/undo`,
    body: input,
    options: organizationId ? { organizationId } : undefined,
    responseKind: 'json',
  });
}

export async function fetchPendingMcpDraftCount(
  session: AuthSession,
  organizationId?: string,
): Promise<number> {
  const [drafts, pending, approved] = await Promise.all([
    listMcpActions(session, { status: 'DRAFT', limit: 50 }, organizationId),
    listMcpActions(session, { status: 'PENDING_APPROVAL', limit: 50 }, organizationId),
    listMcpActions(session, { status: 'APPROVED', limit: 50 }, organizationId),
  ]);
  return drafts.items.length + pending.items.length + approved.items.length;
}
