import type {
  DevicesCreateDeviceInput,
  DevicesListActivityResponse,
  DevicesListDevicesQuery,
  DevicesUpdateDeviceInput,
} from '@scace/sdk';
import type { StatusTone } from '@/components/erp/StatusBadge';
import { type AuthSession, createAuthenticatedScaceClient } from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';

export { getApiErrorMessage };

export type RegisteredDeviceType =
  'POS_TERMINAL' | 'PRODUCTION_KIOSK' | 'ANDROID' | 'SCANNER' | 'SYSTEM_AGENT';

export type RegisteredDeviceStatus = 'PENDING_INITIALIZATION' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';

export interface DeviceLocationSummary {
  id: string;
  code: string;
  name: string;
  type?: string;
  status?: string;
}

export interface DeviceWorkCenterSummary {
  id: string;
  code: string;
  name: string;
  status?: string;
  locationId?: string;
}

export interface ActiveCheckInSessionSummary {
  id: string;
  staffId: string;
  userId: string;
  memberId: string;
  checkInMethod: string;
  checkedInAt: string;
  lastActivityAt: string | null;
  expiresAt: string;
  staff?: {
    id: string;
    employeeCode: string | null;
    displayName: string;
    jobTitle: string | null;
  } | null;
}

export interface RegisteredDeviceRecord {
  id: string;
  organizationId: string;
  locationId: string | null;
  workCenterId: string | null;
  deviceType: RegisteredDeviceType;
  deviceCode: string | null;
  deviceIdentifier: string;
  name: string;
  status: RegisteredDeviceStatus;
  allowedScopes: string[];
  requireUserCheckIn: boolean;
  restrictToBranchStaff: boolean;
  checkInTtlMinutes: number;
  idleTimeoutMinutes: number;
  ipAllowlist: string[];
  trusted: boolean;
  credentialPrefix: string | null;
  osVersion: string | null;
  appVersion: string | null;
  initializedAt: string | null;
  lastSeenAt: string | null;
  lastIp: string | null;
  createdAt: string;
  updatedAt: string;
  location: DeviceLocationSummary | null;
  workCenter: DeviceWorkCenterSummary | null;
  checkInSessions: ActiveCheckInSessionSummary[];
}

export interface SetupCredentialPayload {
  deviceId: string;
  deviceName: string;
  deviceCode: string | null;
  deviceType: RegisteredDeviceType;
  setupCode: string;
  setupToken: string;
  setupExpiresAt: string;
  warning: string;
}

export interface DeviceListResult {
  items: RegisteredDeviceRecord[];
  nextCursor: string | null;
}

export const DEVICE_TYPE_LABELS: Record<RegisteredDeviceType, string> = {
  POS_TERMINAL: 'POS Terminal',
  PRODUCTION_KIOSK: 'Production Kiosk',
  ANDROID: 'Android App',
  SCANNER: 'Scanner',
  SYSTEM_AGENT: 'System Agent',
};

export const DEVICE_STATUS_LABELS: Record<RegisteredDeviceStatus, string> = {
  PENDING_INITIALIZATION: 'Pending Setup',
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  REVOKED: 'Revoked',
};

export function getDeviceStatusTone(status: RegisteredDeviceStatus): StatusTone {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'PENDING_INITIALIZATION':
      return 'warning';
    case 'SUSPENDED':
      return 'error';
    case 'REVOKED':
      return 'neutral';
    default:
      return 'neutral';
  }
}

export function formatDeviceTypeLabel(type: RegisteredDeviceType): string {
  return DEVICE_TYPE_LABELS[type] ?? type;
}

export function formatDeviceStatusLabel(status: RegisteredDeviceStatus): string {
  return DEVICE_STATUS_LABELS[status] ?? status;
}

export function formatRelativeLastSeen(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) return 'Just now';
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export async function listRegisteredDevices(
  session: AuthSession,
  query: DevicesListDevicesQuery = {},
): Promise<DeviceListResult> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.devices.listDevices({
    limit: query.limit ?? 100,
    ...(query.deviceType ? { deviceType: query.deviceType } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.locationId ? { locationId: query.locationId } : {}),
    ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
    ...(query.search?.trim() ? { search: query.search.trim() } : {}),
    ...(query.cursor ? { cursor: query.cursor } : {}),
  });
  return {
    items: (res.items ?? []) as unknown as RegisteredDeviceRecord[],
    nextCursor: typeof res.nextCursor === 'string' ? res.nextCursor : null,
  };
}

export async function createRegisteredDevice(
  session: AuthSession,
  input: DevicesCreateDeviceInput,
): Promise<SetupCredentialPayload> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.devices.createDevice(input);
  const device = res.device as unknown as RegisteredDeviceRecord;
  return {
    deviceId: device.id,
    deviceName: device.name || input.name,
    deviceCode: device.deviceCode ?? null,
    deviceType: device.deviceType ?? input.deviceType,
    setupCode: res.setupCode,
    setupToken: res.setupToken,
    setupExpiresAt: res.setupExpiresAt,
    warning: res.warning,
  };
}

export async function issueDeviceSetupToken(
  session: AuthSession,
  device: Pick<RegisteredDeviceRecord, 'id' | 'name' | 'deviceCode' | 'deviceType'>,
  expiresInMinutes: number,
): Promise<SetupCredentialPayload> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.devices.issueSetupToken(device.id, { expiresInMinutes });
  return {
    deviceId: res.deviceId,
    deviceName: device.name,
    deviceCode: res.deviceCode ?? device.deviceCode,
    deviceType: device.deviceType,
    setupCode: res.setupCode,
    setupToken: res.setupToken,
    setupExpiresAt: res.setupExpiresAt,
    warning: res.warning,
  };
}

export async function updateRegisteredDevice(
  session: AuthSession,
  deviceId: string,
  input: DevicesUpdateDeviceInput,
): Promise<RegisteredDeviceRecord> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = await sdk.devices.updateDevice(deviceId, input);
  return res as unknown as RegisteredDeviceRecord;
}

export async function forceCheckOutDevice(
  session: AuthSession,
  deviceId: string,
  reason?: string,
): Promise<{ deviceId: string; revokedSessions: number; checkedOutAt: string }> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.devices.forceCheckOut(deviceId, reason ? { reason } : {});
}

export async function revokeRegisteredDevice(
  session: AuthSession,
  deviceId: string,
  reason?: string,
): Promise<unknown> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.devices.revokeDevicePost(deviceId, reason ? { reason } : {});
}

export async function fetchDeviceActivity(
  session: AuthSession,
  deviceId: string,
  limit = 25,
): Promise<DevicesListActivityResponse> {
  const sdk = createAuthenticatedScaceClient(session);
  return sdk.devices.listActivity(deviceId, { limit });
}

export async function listDeviceLocations(session: AuthSession): Promise<DeviceLocationSummary[]> {
  const sdk = createAuthenticatedScaceClient(session);
  const res = (await sdk.locations.listLocations({ limit: 100 })) as unknown as {
    locations?: DeviceLocationSummary[];
    items?: DeviceLocationSummary[];
  };
  const rows = Array.isArray(res.locations)
    ? res.locations
    : Array.isArray(res.items)
      ? res.items
      : [];
  return rows.map((loc) => ({
    id: String(loc.id),
    code: String(loc.code ?? ''),
    name: String(loc.name ?? 'Location'),
    type: loc.type,
    status: loc.status,
  }));
}
