import { type AuthSession, createAuthenticatedScaceClient } from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';

export { getApiErrorMessage };

export type KraProviderType = 'DIRECT_ETIMS' | 'DIGITAX' | 'CUSTOM_REST';
export type KraEnvironment = 'SANDBOX' | 'PRODUCTION';
export type KraFailureMode = 'ASYNC_RETRY' | 'STRICT_BLOCK';
export type KraAvailabilityMode = 'ALL_ORGS' | 'PLAN_GATED';
export type KraTaxCode = 'A' | 'B' | 'C' | 'D' | 'E';
export type KraDocumentType =
  | 'ITEM_REGISTRATION'
  | 'SALES_INVOICE'
  | 'POS_RECEIPT'
  | 'CREDIT_NOTE_INVOICE_VOID'
  | 'CREDIT_NOTE_RECEIPT_REFUND'
  | 'STOCK_MOVEMENT';
export type KraSubmissionStatus =
  | 'PENDING'
  | 'QUEUED'
  | 'SUBMITTING'
  | 'FISCALIZED'
  | 'FAILED_RETRYABLE'
  | 'FAILED_PERMANENT'
  | 'SKIPPED';

export const KRA_PROVIDER_OPTIONS: Array<{
  value: KraProviderType;
  label: string;
  description: string;
}> = [
  {
    value: 'DIRECT_ETIMS',
    label: 'Direct KRA eTIMS OSCU / VSCU',
    description: 'Connect directly to KRA eTIMS endpoints using taxpayer PIN, bhfId, and CMC key.',
  },
  {
    value: 'DIGITAX',
    label: 'DigiTax TSP API',
    description: 'Route eTIMS fiscalization through the DigiTax Tax Service Provider gateway.',
  },
  {
    value: 'CUSTOM_REST',
    label: 'Custom REST Adapter',
    description: 'Use your own HTTPS middleware webhook with optional HMAC-SHA256 request signing.',
  },
];

export const KRA_TAX_CODE_OPTIONS: Array<{ value: KraTaxCode; label: string }> = [
  { value: 'B', label: 'B — Standard VAT (16%)' },
  { value: 'A', label: 'A — Exempt (0%)' },
  { value: 'C', label: 'C — Zero-Rated Export (0%)' },
  { value: 'D', label: 'D — Non-VAT / Other' },
  { value: 'E', label: 'E — Special Rate (8%)' },
];

export const KRA_ITEM_TYPE_OPTIONS = [
  { value: '2', label: '2 — Finished / Retail Product' },
  { value: '1', label: '1 — Raw Material' },
  { value: '3', label: '3 — Service' },
] as const;

export const KRA_PIN_REGEX = /^[AP][0-9]{9}[A-Z]$/;

export interface KraDocumentFiscalSummary {
  status: KraSubmissionStatus;
  provider: string | null;
  environment: string | null;
  cuInvoiceNumber: string | null;
  sdcId: string | null;
  mrcNo: string | null;
  internalData: string | null;
  receiptSignature: string | null;
  qrCodePayload: string | null;
  verificationUrl: string | null;
  originalCuInvoiceNo: string | null;
  fiscalizedAt: string | null;
  submissionId: string | null;
  lastErrorMessage: string | null;
}

export interface OrganizationKraEntitlement {
  platformAllowed: boolean;
  reason: string | null;
  availabilityMode: KraAvailabilityMode;
  planCode: string;
  planName: string;
  planAllowsKra: boolean;
  allowedProviders: KraProviderType[];
  defaultProvider: KraProviderType;
  defaultEnvironment: KraEnvironment;
  allowOrgCustomRest: boolean;
}

export interface OrganizationKraConfigDto {
  id: string;
  organizationId: string;
  isEnabled: boolean;
  provider: KraProviderType;
  environment: KraEnvironment;
  failureMode: KraFailureMode;
  autoSyncItems: boolean;
  autoSyncStock: boolean;
  kraPin: string | null;
  taxpayerName: string | null;
  defaultBranchId: string;
  deviceSerialNumber: string | null;
  hasCmcKey: boolean;
  maskedCmcKey: string | null;
  hasApiKey: boolean;
  maskedApiKey: string | null;
  hasApiSecret: boolean;
  maskedApiSecret: string | null;
  customEndpointUrl: string | null;
  hasCustomWebhookSecret: boolean;
  maskedCustomWebhookSecret: string | null;
  lastInitializedAt: string | null;
  lastConnectionTestAt: string | null;
  lastConnectionStatus: string | null;
  lastConnectionError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KraBranchUnitDto {
  id: string;
  locationId: string | null;
  locationName: string | null;
  locationCode: string | null;
  branchId: string;
  branchName: string | null;
  deviceSerialNumber: string | null;
  sdcId: string | null;
  mrcNo: string | null;
  hasCmcKey: boolean;
  maskedCmcKey: string | null;
  lastInvoiceSequence: number;
  lastReceiptSequence: number;
  isInitialized: boolean;
  lastInitializedAt: string | null;
}

export interface OrganizationKraStatus {
  entitlement: OrganizationKraEntitlement;
  config: OrganizationKraConfigDto | null;
  branches: KraBranchUnitDto[];
  stats: {
    fiscalized: number;
    pending: number;
    failed: number;
    total: number;
  };
}

export interface UpsertOrgKraConfigInput {
  isEnabled?: boolean;
  provider?: KraProviderType;
  environment?: KraEnvironment;
  failureMode?: KraFailureMode;
  autoSyncItems?: boolean;
  autoSyncStock?: boolean;
  kraPin?: string | null;
  taxpayerName?: string | null;
  defaultBranchId?: string;
  deviceSerialNumber?: string | null;
  cmcKey?: string | null;
  apiKey?: string | null;
  apiSecret?: string | null;
  customEndpointUrl?: string | null;
  customWebhookSecret?: string | null;
}

export interface UpsertKraBranchInput {
  locationId?: string | null;
  branchId: string;
  branchName?: string | null;
  deviceSerialNumber?: string | null;
  cmcKey?: string | null;
}

export interface KraInitTestResult {
  ok: boolean;
  provider: KraProviderType;
  environment: KraEnvironment;
  mode: 'live' | 'sandbox';
  branchId: string;
  sdcId: string | null;
  mrcNo: string | null;
  detail: string;
}

export interface KraComplianceSubmissionDto {
  id: string;
  organizationId: string;
  documentType: KraDocumentType;
  entityType: string;
  entityId: string;
  documentNumber: string;
  provider: KraProviderType;
  environment: KraEnvironment;
  status: KraSubmissionStatus;
  idempotencyKey: string;
  branchId: string | null;
  cuInvoiceNumber: string | null;
  sdcId: string | null;
  mrcNo: string | null;
  internalData: string | null;
  receiptSignature: string | null;
  qrCodePayload: string | null;
  verificationUrl: string | null;
  originalCuInvoiceNo: string | null;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  fiscalizedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KraSubmissionsPage {
  items: KraComplianceSubmissionDto[];
  nextCursor: string | null;
}

export interface PlatformKraConfigStatus {
  availabilityMode: KraAvailabilityMode;
  allowedProviders: KraProviderType[];
  effectiveAllowedProviders: KraProviderType[];
  defaultProvider: KraProviderType;
  defaultEnvironment: KraEnvironment;
  allowOrgCustomRest: boolean;
  hasPlatformApiKey: boolean;
  maskedPlatformApiKey: string | null;
  platformEtimsBaseUrl: string | null;
  platformDigitaxBaseUrl: string | null;
  platformCustomRestUrl: string | null;
  updatedAt: string;
  envConfig: {
    enabledProviders: KraProviderType[];
    defaultProvider: KraProviderType;
    defaultAvailability: string;
    requestTimeoutMs: number;
    allowPrivateUrls: boolean;
    outboxWorkerEnabled: boolean;
    etimsSandboxUrl: string | null;
    etimsProdUrl: string | null;
    digitaxBaseUrl: string | null;
    customRestDefaultUrl: string | null;
    hasEnvEtimsApiKey: boolean;
    hasEnvDigitaxApiKey: boolean;
  };
}

export interface UpsertPlatformKraConfigInput {
  availabilityMode?: KraAvailabilityMode;
  allowedProviders?: KraProviderType[];
  defaultProvider?: KraProviderType;
  defaultEnvironment?: KraEnvironment;
  platformApiKey?: string | null;
  platformEtimsBaseUrl?: string | null;
  platformDigitaxBaseUrl?: string | null;
  platformCustomRestUrl?: string | null;
  allowOrgCustomRest?: boolean;
}

export interface BillingPlanKraRow {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  isDefaultTrial: boolean;
  monthlyPriceCents: number;
  currency: string;
  kraCompliance: boolean;
}

export interface PlatformKraOrganizationRow {
  organizationId: string;
  name: string;
  slug: string;
  planName: string;
  planCode: string;
  platformAllowed: boolean;
  overrideKraCompliance: boolean | null;
  orgConfig: {
    isEnabled: boolean;
    provider: KraProviderType;
    environment: KraEnvironment;
    failureMode: KraFailureMode;
    kraPin: string | null;
    lastConnectionStatus: string | null;
    lastConnectionTestAt: string | null;
  } | null;
  counts: {
    fiscalized: number;
    pending: number;
    failed: number;
  };
}

export interface PlatformKraOrganizationsPage {
  items: PlatformKraOrganizationRow[];
  nextCursor: string | null;
}

// ==========================================
// Helpers
// ==========================================

export function formatKraProviderLabel(
  provider: KraProviderType | string | null | undefined,
): string {
  switch (provider) {
    case 'DIRECT_ETIMS':
      return 'Direct eTIMS';
    case 'DIGITAX':
      return 'DigiTax TSP';
    case 'CUSTOM_REST':
      return 'Custom REST';
    default:
      return provider || 'Unknown';
  }
}

export function formatKraDocumentTypeLabel(type: KraDocumentType | string): string {
  switch (type) {
    case 'ITEM_REGISTRATION':
      return 'Item Registration';
    case 'SALES_INVOICE':
      return 'Sales Invoice';
    case 'POS_RECEIPT':
      return 'POS Receipt';
    case 'CREDIT_NOTE_INVOICE_VOID':
      return 'Credit Note (Void)';
    case 'CREDIT_NOTE_RECEIPT_REFUND':
      return 'Credit Note (Refund)';
    case 'STOCK_MOVEMENT':
      return 'Stock Movement';
    default:
      return type;
  }
}

export function formatKraStatusLabel(status: KraSubmissionStatus | string): string {
  switch (status) {
    case 'FISCALIZED':
      return 'Fiscalized';
    case 'QUEUED':
      return 'Queued';
    case 'PENDING':
      return 'Pending';
    case 'SUBMITTING':
      return 'Submitting';
    case 'FAILED_RETRYABLE':
      return 'Retry Scheduled';
    case 'FAILED_PERMANENT':
      return 'Failed';
    case 'SKIPPED':
      return 'Skipped';
    default:
      return status;
  }
}

// ==========================================
// Organization KRA API
// ==========================================

export async function fetchOrgKraConfig(
  session: AuthSession,
  organizationId?: string,
): Promise<OrganizationKraStatus> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<OrganizationKraStatus>({
    method: 'GET',
    path: '/api/v1/kra/config',
    ...(organizationId ? { options: { organizationId } } : {}),
    responseKind: 'json',
  });
}

export async function fetchOrgKraEntitlement(
  session: AuthSession,
  organizationId?: string,
): Promise<OrganizationKraEntitlement> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<OrganizationKraEntitlement>({
    method: 'GET',
    path: '/api/v1/kra/entitlement',
    ...(organizationId ? { options: { organizationId } } : {}),
    responseKind: 'json',
  });
}

export async function upsertOrgKraConfig(
  session: AuthSession,
  input: UpsertOrgKraConfigInput,
  organizationId?: string,
): Promise<OrganizationKraStatus> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<OrganizationKraStatus>({
    method: 'PUT',
    path: '/api/v1/kra/config',
    ...(organizationId ? { options: { organizationId } } : {}),
    body: input,
    responseKind: 'json',
  });
}

export async function upsertOrgKraBranches(
  session: AuthSession,
  branches: UpsertKraBranchInput[],
  organizationId?: string,
): Promise<OrganizationKraStatus> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<OrganizationKraStatus>({
    method: 'PUT',
    path: '/api/v1/kra/branches',
    ...(organizationId ? { options: { organizationId } } : {}),
    body: { branches },
    responseKind: 'json',
  });
}

export async function initializeKraDevice(
  session: AuthSession,
  branchId?: string,
  organizationId?: string,
): Promise<KraInitTestResult> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<KraInitTestResult>({
    method: 'POST',
    path: '/api/v1/kra/initialize',
    ...(organizationId ? { options: { organizationId } } : {}),
    body: branchId ? { branchId } : {},
    responseKind: 'json',
  });
}

export async function testOrgKraConnection(
  session: AuthSession,
  branchId?: string,
  organizationId?: string,
): Promise<KraInitTestResult> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<KraInitTestResult>({
    method: 'POST',
    path: '/api/v1/kra/test',
    ...(organizationId ? { options: { organizationId } } : {}),
    body: branchId ? { branchId } : {},
    responseKind: 'json',
  });
}

export async function syncKraCatalogItem(
  session: AuthSession,
  itemId: string,
  organizationId?: string,
): Promise<{ item: unknown; submission: KraDocumentFiscalSummary | null }> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<{ item: unknown; submission: KraDocumentFiscalSummary | null }>({
    method: 'POST',
    path: `/api/v1/kra/items/${encodeURIComponent(itemId)}/sync`,
    ...(organizationId ? { options: { organizationId } } : {}),
    body: {},
    responseKind: 'json',
  });
}

export async function syncPendingKraItemsBulk(
  session: AuthSession,
  limit = 50,
  organizationId?: string,
): Promise<{
  attempted: number;
  synced: number;
  failed: number;
  errors: Array<{ itemId: string; sku: string; error: string }>;
}> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request({
    method: 'POST',
    path: '/api/v1/kra/items/sync-pending',
    ...(organizationId ? { options: { organizationId } } : {}),
    body: { limit },
    responseKind: 'json',
  });
}

export async function listKraSubmissions(
  session: AuthSession,
  params: {
    documentType?: KraDocumentType;
    status?: KraSubmissionStatus;
    search?: string;
    limit?: number;
    cursor?: string;
  } = {},
  organizationId?: string,
): Promise<KraSubmissionsPage> {
  const sdk = createAuthenticatedScaceClient(session);
  const query: Record<string, unknown> = { limit: params.limit ?? 25 };
  if (params.documentType) query.documentType = params.documentType;
  if (params.status) query.status = params.status;
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.cursor) query.cursor = params.cursor;
  return sdk.http.request<KraSubmissionsPage>({
    method: 'GET',
    path: '/api/v1/kra/submissions',
    ...(organizationId ? { options: { organizationId } } : {}),
    query,
    responseKind: 'json',
  });
}

export async function retryKraSubmission(
  session: AuthSession,
  submissionId: string,
  organizationId?: string,
): Promise<KraComplianceSubmissionDto> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<KraComplianceSubmissionDto>({
    method: 'POST',
    path: `/api/v1/kra/submissions/${encodeURIComponent(submissionId)}/retry`,
    ...(organizationId ? { options: { organizationId } } : {}),
    body: {},
    responseKind: 'json',
  });
}

export async function retryAllPendingKraSubmissions(
  session: AuthSession,
  organizationId?: string,
): Promise<{ attempted: number; fiscalized: number; remaining: number }> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request({
    method: 'POST',
    path: '/api/v1/kra/submissions/retry-pending',
    ...(organizationId ? { options: { organizationId } } : {}),
    body: {},
    responseKind: 'json',
  });
}

// ==========================================
// System Admin Platform KRA API
// ==========================================

export async function fetchPlatformKraConfig(
  session: AuthSession,
): Promise<PlatformKraConfigStatus> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<PlatformKraConfigStatus>({
    method: 'GET',
    path: '/api/v1/system/kra',
    responseKind: 'json',
  });
}

export async function upsertPlatformKraConfig(
  session: AuthSession,
  input: UpsertPlatformKraConfigInput,
): Promise<PlatformKraConfigStatus> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<PlatformKraConfigStatus>({
    method: 'PUT',
    path: '/api/v1/system/kra',
    body: input,
    responseKind: 'json',
  });
}

export async function listPlatformKraPlans(session: AuthSession): Promise<BillingPlanKraRow[]> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.http.request<{ items: BillingPlanKraRow[] }>({
    method: 'GET',
    path: '/api/v1/system/kra/plans',
    responseKind: 'json',
  });
  return res.items ?? [];
}

export async function setPlatformPlanKraFeature(
  session: AuthSession,
  planId: string,
  kraCompliance: boolean,
): Promise<BillingPlanKraRow[]> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.http.request<{ items: BillingPlanKraRow[] }>({
    method: 'PUT',
    path: `/api/v1/system/kra/plans/${encodeURIComponent(planId)}`,
    body: { kraCompliance },
    responseKind: 'json',
  });
  return res.items ?? [];
}

export async function listPlatformKraOrganizations(
  session: AuthSession,
  params: { search?: string; limit?: number; cursor?: string } = {},
): Promise<PlatformKraOrganizationsPage> {
  const sdk = createAuthenticatedScaceClient(session);
  const query: Record<string, unknown> = { limit: params.limit ?? 25 };
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.cursor) query.cursor = params.cursor;
  return sdk.http.request<PlatformKraOrganizationsPage>({
    method: 'GET',
    path: '/api/v1/system/kra/organizations',
    query,
    responseKind: 'json',
  });
}

export async function setPlatformOrgKraOverride(
  session: AuthSession,
  organizationId: string,
  kraCompliance: boolean | null,
  reason?: string | null,
): Promise<OrganizationKraEntitlement> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.http.request<OrganizationKraEntitlement>({
    method: 'PUT',
    path: `/api/v1/system/kra/organizations/${encodeURIComponent(organizationId)}/override`,
    body: {
      kraCompliance,
      ...(reason !== undefined ? { reason } : {}),
    },
    responseKind: 'json',
  });
}
