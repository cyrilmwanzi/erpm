import { type AuthSession, createAuthenticatedScaceClient } from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';

export { getApiErrorMessage };

export type CrmProvisioningStatus = 'NOT_PROVISIONED' | 'PENDING' | 'PROVISIONED' | 'FAILED';

export type CrmConnectionMode = 'PLATFORM_MANAGED' | 'CUSTOM_OVERRIDE';

export interface CrmConnectionStatus {
  configured: boolean;
  id?: string;
  organizationId: string;
  provider: 'CUSTOMERMATES';
  connectionMode: CrmConnectionMode;
  provisioningStatus: CrmProvisioningStatus;
  baseUrl: string | null;
  workspaceId: string | null;
  externalWorkspaceSlug: string | null;
  usesPlatformApiKey: boolean;
  apiKeyMasked: string | null;
  hasWebhookSecret: boolean;
  webhookCallbackPath: string;
  isEnabled: boolean;
  sandboxMode: boolean;
  provisionedAt: string | null;
  lastProvisionAttemptAt: string | null;
  lastProvisionError: string | null;
  lastTestedAt?: string | null;
  lastTestStatus?: string | null;
  lastTestMessage?: string | null;
  createdAt?: string;
  updatedAt?: string;
  platformConfigured: boolean;
  platformEnabled: boolean;
  autoProvisionEnabled: boolean;
  canProvision: boolean;
  canResetToPlatform: boolean;
}

export interface UpsertCrmConnectionInput {
  baseUrl: string;
  workspaceId?: string | null;
  apiKey?: string;
  webhookSecret?: string | null;
  isEnabled?: boolean;
  sandboxMode?: boolean;
}

export interface ProvisionWorkspaceOutcome {
  provisioned: boolean;
  status:
    | 'PROVISIONED'
    | 'ALREADY_PROVISIONED'
    | 'SKIPPED_CUSTOM_OVERRIDE'
    | 'PLATFORM_UNCONFIGURED'
    | 'FAILED';
  organizationId: string;
  workspaceId: string | null;
  externalWorkspaceSlug: string | null;
  detail: string;
  connection: CrmConnectionStatus | null;
}

export interface TestCrmConnectionResult {
  reachable: boolean;
  mode: 'live' | 'sandbox';
  detail: string;
  connection: CrmConnectionStatus;
}

export interface PlatformCrmConfigStats {
  totalOrganizations: number;
  provisionedManagedCount: number;
  pendingManagedCount: number;
  failedManagedCount: number;
  customOverrideCount: number;
  unprovisionedCount: number;
}

export interface PlatformCrmConfigStatus {
  configured: boolean;
  source: 'database' | 'environment' | 'unconfigured';
  provider: 'CUSTOMERMATES';
  isEnabled: boolean;
  autoProvisionOnOrgCreate: boolean;
  baseUrl: string | null;
  hasProvisioningApiKey: boolean;
  provisioningApiKeyMasked: string | null;
  hasWebhookSecret: boolean;
  defaultSandboxMode: boolean;
  workspaceSlugPrefix: string;
  lastTestedAt: string | null;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
  updatedAt: string | null;
  stats: PlatformCrmConfigStats;
}

export interface UpsertPlatformCrmConfigInput {
  isEnabled?: boolean;
  autoProvisionOnOrgCreate?: boolean;
  baseUrl?: string | null;
  provisioningApiKey?: string | null;
  webhookSecret?: string | null;
  defaultSandboxMode?: boolean;
  workspaceSlugPrefix?: string;
}

export interface TestPlatformCrmResult {
  reachable: boolean;
  mode: 'live' | 'sandbox';
  detail: string;
  source: 'database' | 'environment' | 'unconfigured';
  baseUrl: string;
  config: PlatformCrmConfigStatus;
}

export interface PlatformCrmOrganizationRow {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  createdAt: string;
  provisioningStatus: CrmProvisioningStatus;
  connectionMode: CrmConnectionMode | null;
  workspaceId: string | null;
  externalWorkspaceSlug: string | null;
  usesPlatformApiKey: boolean;
  isEnabled: boolean;
  sandboxMode: boolean;
  provisionedAt: string | null;
  lastProvisionAttemptAt: string | null;
  lastProvisionError: string | null;
}

export interface PlatformCrmOrganizationsPage {
  items: PlatformCrmOrganizationRow[];
  nextCursor: string | null;
}

export interface ProvisionMissingResult {
  totalCandidates: number;
  provisionedCount: number;
  failedCount: number;
  results: Array<{
    organizationId: string;
    organizationName: string;
    status: string;
    workspaceId: string | null;
    detail: string;
  }>;
}

// ==========================================
// Organization-level CRM Connection API
// ==========================================

export async function fetchCrmConnection(
  session: AuthSession,
  organizationId?: string,
): Promise<CrmConnectionStatus> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<CrmConnectionStatus>({
    method: 'GET',
    path: '/api/v1/crm/connection',
    ...(organizationId ? { options: { organizationId } } : {}),
    responseKind: 'json',
  });
}

export async function upsertCrmConnection(
  session: AuthSession,
  input: UpsertCrmConnectionInput,
): Promise<CrmConnectionStatus> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<CrmConnectionStatus>({
    method: 'PUT',
    path: '/api/v1/crm/connection',
    body: input,
    responseKind: 'json',
  });
}

export async function provisionCrmWorkspace(
  session: AuthSession,
  forceRetry = false,
): Promise<ProvisionWorkspaceOutcome> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<ProvisionWorkspaceOutcome>({
    method: 'POST',
    path: '/api/v1/crm/provision',
    body: { forceRetry },
    responseKind: 'json',
  });
}

export async function resetCrmToManagedConnection(
  session: AuthSession,
): Promise<ProvisionWorkspaceOutcome> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<ProvisionWorkspaceOutcome>({
    method: 'POST',
    path: '/api/v1/crm/connection/reset-managed',
    body: {},
    responseKind: 'json',
  });
}

export async function testCrmConnection(session: AuthSession): Promise<TestCrmConnectionResult> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<TestCrmConnectionResult>({
    method: 'POST',
    path: '/api/v1/crm/connection/test',
    body: {},
    responseKind: 'json',
  });
}

export async function deleteCrmConnection(
  session: AuthSession,
): Promise<{ deleted: boolean; organizationId: string }> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<{ deleted: boolean; organizationId: string }>({
    method: 'DELETE',
    path: '/api/v1/crm/connection',
    responseKind: 'json',
  });
}

// ==========================================
// System Admin Platform CRM API
// ==========================================

export async function fetchPlatformCrmConfig(
  session: AuthSession,
): Promise<PlatformCrmConfigStatus> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<PlatformCrmConfigStatus>({
    method: 'GET',
    path: '/api/v1/system/crm',
    responseKind: 'json',
  });
}

export async function upsertPlatformCrmConfig(
  session: AuthSession,
  input: UpsertPlatformCrmConfigInput,
): Promise<PlatformCrmConfigStatus> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<PlatformCrmConfigStatus>({
    method: 'PUT',
    path: '/api/v1/system/crm',
    body: input,
    responseKind: 'json',
  });
}

export async function testPlatformCrmConnection(
  session: AuthSession,
): Promise<TestPlatformCrmResult> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<TestPlatformCrmResult>({
    method: 'POST',
    path: '/api/v1/system/crm/test',
    body: {},
    responseKind: 'json',
  });
}

export async function listPlatformCrmOrganizations(
  session: AuthSession,
  params: {
    search?: string;
    status?: CrmProvisioningStatus;
    limit?: number;
    cursor?: string;
  } = {},
): Promise<PlatformCrmOrganizationsPage> {
  const sdk = createAuthenticatedScaceClient(session);
  const query: Record<string, unknown> = { limit: params.limit ?? 25 };
  if (params.search && params.search.trim().length > 0) {
    query.search = params.search.trim();
  }
  if (params.status) {
    query.status = params.status;
  }
  if (params.cursor) {
    query.cursor = params.cursor;
  }
  return sdk.http.request<PlatformCrmOrganizationsPage>({
    method: 'GET',
    path: '/api/v1/system/crm/organizations',
    query,
    responseKind: 'json',
  });
}

export async function provisionPlatformOrgCrm(
  session: AuthSession,
  organizationId: string,
): Promise<ProvisionWorkspaceOutcome> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<ProvisionWorkspaceOutcome>({
    method: 'POST',
    path: `/api/v1/system/crm/organizations/${encodeURIComponent(organizationId)}/provision`,
    body: {},
    responseKind: 'json',
  });
}

export async function provisionMissingPlatformCrms(
  session: AuthSession,
): Promise<ProvisionMissingResult> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<ProvisionMissingResult>({
    method: 'POST',
    path: '/api/v1/system/crm/provision-missing',
    body: {},
    responseKind: 'json',
  });
}
