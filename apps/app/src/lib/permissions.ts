import type { AuthSession } from './auth';

export const ERP_STATEMENTS = {
  organization: ['update', 'delete'],
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
  team: ['read', 'create', 'update', 'archive'],
  ac: ['read', 'create', 'update', 'delete'],
  organizationSettings: ['read', 'update'],
  auditLog: ['read'],
  erpWorkspace: ['read', 'create', 'update', 'delete'],
  item: ['read', 'create', 'update', 'archive'],
  location: ['read', 'create', 'update', 'archive'],
  inventory: ['read', 'adjust', 'transfer', 'approveTransfer', 'manageExpiry', 'writeOff'],
  supplier: ['read', 'create', 'update', 'archive'],
  purchaseOrder: ['read', 'create', 'update', 'submit', 'receive', 'qc', 'accept', 'cancel'],
  vendorBill: ['read', 'create', 'update', 'pay', 'void'],
  storage: ['read', 'upload', 'delete', 'manage'],
  staff: ['read', 'create', 'update', 'archive', 'selfUpdate'],
  department: ['read', 'create', 'update', 'archive'],
  timeOff: ['read', 'request', 'approve'],
  calendar: ['read', 'manage'],
  crm: ['read', 'create', 'update', 'delete', 'configure'],
  pricing: ['read', 'create', 'update', 'archive', 'quote'],
  customer: ['read', 'create', 'update', 'archive'],
  customerPo: ['read', 'create', 'update', 'confirm', 'cancel'],
  order: ['read', 'create', 'update', 'confirm', 'fulfill', 'posCheckout', 'cancel'],
  invoice: ['read', 'create', 'issue', 'void'],
  payment: ['read', 'record', 'void', 'configure', 'reconcile'],
  receipt: ['read'],
  fulfillment: [
    'read',
    'create',
    'update',
    'confirm',
    'dispatch',
    'recordAttempt',
    'recordPod',
    'complete',
    'cancel',
    'configure',
  ],
  deliveryFleet: ['read', 'create', 'update', 'archive'],
  deliveryRun: ['read', 'create', 'assign', 'dispatch', 'reconcile', 'cancel'],
  deliveryCarrier: ['read', 'create', 'update', 'dispatch', 'configure'],
  staffJob: ['read', 'create', 'assign', 'update', 'complete', 'cancel'],
  workShift: [
    'read',
    'create',
    'update',
    'publish',
    'approveSwap',
    'approveAttendance',
    'managePolicy',
    'lockTimesheet',
    'acknowledgeHandover',
    'clockIn',
    'cancel',
  ],
  workItem: [
    'read',
    'create',
    'assign',
    'update',
    'logTime',
    'submitReview',
    'approve',
    'complete',
    'cancel',
  ],
  performanceReview: ['read', 'create', 'selfAssess', 'evaluate', 'calibrate', 'manageCycles'],
  notification: ['read', 'send', 'configureTemplates'],
  apiToken: ['read', 'create', 'revoke'],
  oauthClient: ['read', 'create', 'update', 'revoke', 'manageKeys'],
  device: ['read', 'create', 'approve', 'update', 'revoke', 'checkIn', 'manageCheckIns'],
  ssoConfig: ['read', 'configure'],
  production: [
    'read',
    'create',
    'update',
    'release',
    'schedule',
    'consume',
    'qc',
    'costing',
    'complete',
    'cancel',
  ],
  report: ['read', 'export', 'schedule'],
  communication: ['read', 'manage', 'dispatch'],
  billing: ['read', 'manage'],
  workflow: ['read', 'trigger', 'manage', 'schedule'],
  mcp: ['read', 'execute', 'stageDraft', 'publish', 'undo', 'configure'],
  kra: ['read', 'configure', 'sync', 'retry'],
} as const;

export type ErpResource = keyof typeof ERP_STATEMENTS;
export type ErpPermissionsMap = Partial<Record<ErpResource, string[]>>;
export type OrgPermissionRequirement = {
  [K in ErpResource]?: readonly (typeof ERP_STATEMENTS)[K][number][];
};

type RoleName = 'owner' | 'admin' | 'manager' | 'member' | 'viewer';

const FULL_PERMISSIONS: Record<ErpResource, string[]> = Object.fromEntries(
  Object.entries(ERP_STATEMENTS).map(([resource, actions]) => [resource, [...actions]]),
) as Record<ErpResource, string[]>;

const ADMIN_PERMISSIONS: Record<ErpResource, string[]> = {
  ...FULL_PERMISSIONS,
  organization: ['update'],
};

const MANAGER_PERMISSIONS: Record<ErpResource, string[]> = {
  organization: [],
  member: ['create', 'update'],
  invitation: ['create', 'cancel'],
  team: ['read', 'create', 'update', 'archive'],
  ac: ['read'],
  organizationSettings: ['read'],
  auditLog: ['read'],
  erpWorkspace: ['read', 'create', 'update'],
  item: ['read', 'create', 'update', 'archive'],
  location: ['read', 'create', 'update', 'archive'],
  inventory: ['read', 'adjust', 'transfer', 'approveTransfer', 'manageExpiry', 'writeOff'],
  supplier: ['read', 'create', 'update', 'archive'],
  purchaseOrder: ['read', 'create', 'update', 'submit', 'receive', 'qc', 'accept', 'cancel'],
  vendorBill: ['read', 'create', 'update', 'pay', 'void'],
  storage: ['read', 'upload', 'delete'],
  staff: ['read', 'create', 'update', 'archive', 'selfUpdate'],
  department: ['read', 'create', 'update', 'archive'],
  timeOff: ['read', 'request', 'approve'],
  calendar: ['read', 'manage'],
  crm: ['read', 'create', 'update', 'delete'],
  pricing: ['read', 'create', 'update', 'quote'],
  customer: ['read', 'create', 'update', 'archive'],
  customerPo: ['read', 'create', 'update', 'confirm', 'cancel'],
  order: ['read', 'create', 'update', 'confirm', 'fulfill', 'posCheckout', 'cancel'],
  invoice: ['read', 'create', 'issue', 'void'],
  payment: ['read', 'record', 'void', 'reconcile'],
  receipt: ['read'],
  fulfillment: [
    'read',
    'create',
    'update',
    'confirm',
    'dispatch',
    'recordAttempt',
    'recordPod',
    'complete',
    'cancel',
    'configure',
  ],
  deliveryFleet: ['read', 'create', 'update', 'archive'],
  deliveryRun: ['read', 'create', 'assign', 'dispatch', 'reconcile', 'cancel'],
  deliveryCarrier: ['read', 'create', 'update', 'dispatch', 'configure'],
  staffJob: ['read', 'create', 'assign', 'update', 'complete', 'cancel'],
  workShift: [
    'read',
    'create',
    'update',
    'publish',
    'approveSwap',
    'approveAttendance',
    'lockTimesheet',
    'acknowledgeHandover',
    'clockIn',
    'cancel',
  ],
  workItem: [
    'read',
    'create',
    'assign',
    'update',
    'logTime',
    'submitReview',
    'approve',
    'complete',
    'cancel',
  ],
  performanceReview: ['read', 'create', 'selfAssess', 'evaluate', 'calibrate', 'manageCycles'],
  notification: ['read', 'send', 'configureTemplates'],
  apiToken: ['read', 'create', 'revoke'],
  oauthClient: ['read'],
  device: ['read', 'create', 'approve', 'update', 'revoke', 'checkIn', 'manageCheckIns'],
  ssoConfig: [],
  production: [
    'read',
    'create',
    'update',
    'release',
    'schedule',
    'consume',
    'qc',
    'costing',
    'complete',
    'cancel',
  ],
  report: ['read', 'export', 'schedule'],
  communication: ['read', 'manage', 'dispatch'],
  billing: ['read'],
  workflow: ['read', 'trigger', 'schedule'],
  mcp: ['read', 'execute', 'stageDraft', 'publish', 'undo'],
  kra: ['read', 'sync', 'retry'],
};

const MEMBER_PERMISSIONS: Record<ErpResource, string[]> = {
  organization: [],
  member: [],
  invitation: [],
  team: ['read'],
  ac: ['read'],
  organizationSettings: ['read'],
  auditLog: [],
  erpWorkspace: ['read', 'create', 'update'],
  item: ['read', 'create', 'update'],
  location: ['read'],
  inventory: ['read', 'adjust', 'transfer'],
  supplier: ['read'],
  purchaseOrder: ['read', 'create', 'update', 'receive'],
  vendorBill: ['read', 'create'],
  storage: ['read', 'upload'],
  staff: ['read', 'selfUpdate'],
  department: ['read'],
  timeOff: ['read', 'request'],
  calendar: ['read'],
  crm: ['read', 'create', 'update', 'delete'],
  pricing: ['read', 'quote'],
  customer: ['read', 'create', 'update'],
  customerPo: ['read', 'create', 'update', 'confirm'],
  order: ['read', 'create', 'update', 'confirm', 'fulfill', 'posCheckout'],
  invoice: ['read', 'create', 'issue'],
  payment: ['read', 'record'],
  receipt: ['read'],
  fulfillment: [
    'read',
    'create',
    'update',
    'confirm',
    'dispatch',
    'recordAttempt',
    'recordPod',
    'complete',
  ],
  deliveryFleet: ['read'],
  deliveryRun: ['read', 'create', 'assign', 'dispatch'],
  deliveryCarrier: ['read', 'dispatch'],
  staffJob: ['read', 'create', 'update', 'complete'],
  workShift: ['read', 'clockIn'],
  workItem: ['read', 'create', 'update', 'logTime', 'submitReview', 'complete'],
  performanceReview: ['read', 'selfAssess'],
  notification: ['read', 'send'],
  apiToken: ['read', 'create', 'revoke'],
  oauthClient: [],
  device: ['read', 'revoke', 'checkIn'],
  ssoConfig: [],
  production: ['read', 'create', 'update', 'consume', 'complete'],
  report: ['read', 'export'],
  communication: ['read'],
  billing: ['read'],
  workflow: ['read', 'trigger'],
  mcp: ['read', 'execute', 'stageDraft'],
  kra: ['read'],
};

const VIEWER_PERMISSIONS: Record<ErpResource, string[]> = {
  organization: [],
  member: [],
  invitation: [],
  team: ['read'],
  ac: ['read'],
  organizationSettings: ['read'],
  auditLog: [],
  erpWorkspace: ['read'],
  item: ['read'],
  location: ['read'],
  inventory: ['read'],
  supplier: ['read'],
  purchaseOrder: ['read'],
  vendorBill: ['read'],
  storage: ['read'],
  staff: ['read'],
  department: ['read'],
  timeOff: ['read'],
  calendar: ['read'],
  crm: ['read'],
  pricing: ['read'],
  customer: ['read'],
  customerPo: ['read'],
  order: ['read'],
  invoice: ['read'],
  payment: ['read'],
  receipt: ['read'],
  fulfillment: ['read'],
  deliveryFleet: ['read'],
  deliveryRun: ['read'],
  deliveryCarrier: ['read'],
  staffJob: ['read'],
  workShift: ['read'],
  workItem: ['read'],
  performanceReview: ['read'],
  notification: ['read'],
  apiToken: [],
  oauthClient: [],
  device: ['read'],
  ssoConfig: [],
  production: ['read'],
  report: ['read'],
  communication: [],
  billing: [],
  workflow: ['read'],
  mcp: ['read'],
  kra: ['read'],
};

const ROLE_PERMISSION_MAP: Record<RoleName, Record<ErpResource, string[]>> = {
  owner: FULL_PERMISSIONS,
  admin: ADMIN_PERMISSIONS,
  manager: MANAGER_PERMISSIONS,
  member: MEMBER_PERMISSIONS,
  viewer: VIEWER_PERMISSIONS,
};

function parseRoleNames(roleValue: string | undefined | null): RoleName[] {
  if (!roleValue) return [];
  return roleValue
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part): part is RoleName => part in ROLE_PERMISSION_MAP);
}

export function getResolvedPermissionsForRole(
  roleValue: string | undefined | null,
): ErpPermissionsMap {
  const roles = parseRoleNames(roleValue);
  if (roles.length === 0) {
    return {};
  }
  const merged = new Map<ErpResource, Set<string>>();
  for (const role of roles) {
    const perms = ROLE_PERMISSION_MAP[role];
    for (const resource of Object.keys(perms) as ErpResource[]) {
      const existing = merged.get(resource) ?? new Set<string>();
      for (const action of perms[resource] ?? []) {
        existing.add(action);
      }
      merged.set(resource, existing);
    }
  }
  const out: ErpPermissionsMap = {};
  for (const [resource, actions] of merged.entries()) {
    out[resource] = Array.from(actions);
  }
  return out;
}

export function getEffectivePermissions(
  session: AuthSession | null | undefined,
): ErpPermissionsMap | null {
  if (!session?.user?.id) {
    return null;
  }
  // When the backend /api/v1/me hydrated activePermissions (already intersected with token scopes),
  // treat it as authoritative. An explicit `null` means the user has no active organization membership.
  if (session.permissions === null) {
    return {};
  }
  if (session.permissions && typeof session.permissions === 'object') {
    return session.permissions;
  }
  // Fallback for partial unit test session mocks or sessions without hydrated permissions:
  // derive permissions from the active organization role, defaulting to least-privilege 'member'.
  const roleStr = session.user.role || 'member';
  const resolved = getResolvedPermissionsForRole(roleStr);
  return Object.keys(resolved).length > 0 ? resolved : MEMBER_PERMISSIONS;
}

export function hasErpPermission(
  session: AuthSession | null | undefined,
  required: OrgPermissionRequirement,
): boolean {
  const effective = getEffectivePermissions(session);
  if (!effective) {
    return false;
  }
  for (const [resource, actions] of Object.entries(required) as [
    ErpResource,
    readonly string[] | undefined,
  ][]) {
    if (!actions || actions.length === 0) {
      continue;
    }
    const granted = effective[resource] ?? [];
    if (!actions.every((action) => granted.includes(action))) {
      return false;
    }
  }
  return true;
}

export function hasAnyErpPermission(
  session: AuthSession | null | undefined,
  requirements: readonly OrgPermissionRequirement[],
): boolean {
  if (requirements.length === 0) return true;
  return requirements.some((req) => hasErpPermission(session, req));
}
