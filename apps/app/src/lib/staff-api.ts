import type { ScaceSdk } from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';
import type { StaffBranchAssignment, StaffMember, StaffStatus } from '@/types/erp';

export { getApiErrorMessage };

export type ApiStaffStatus = 'ACTIVE' | 'OFFBOARDED' | 'ON_LEAVE' | 'PREBOARDING';
export type ApiEmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACTOR' | 'INTERN';
export type OrgRole = 'owner' | 'admin' | 'manager' | 'member' | 'viewer';
export type ApiLeaveType = 'VACATION' | 'SICK' | 'PERSONAL' | 'PARENTAL' | 'UNPAID' | 'OTHER';
export type ApiTimeOffStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface WorkingDaySchedule {
  enabled: boolean;
  start: string;
  end: string;
  breakMinutes: number;
}

export interface StaffDepartment {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: 'ACTIVE' | 'ARCHIVED';
  staffCount: number;
}

export interface StaffLocation {
  id: string;
  code: string;
  name: string;
  type: 'RETAIL_STORE' | 'WAREHOUSE';
  status: 'ACTIVE' | 'ARCHIVED' | 'INACTIVE';
  city: string | null;
  state: string | null;
  timezone: string | null;
  isDefault: boolean;
}

export interface StaffWorkSchedule {
  id: string;
  name: string;
  timezone: string;
  weeklyCapacityMinutes: number;
  isDefault: boolean;
  isActive: boolean;
  workingDays: Record<string, WorkingDaySchedule>;
  staffCount: number;
}

export interface StaffOrgMember {
  id: string;
  role: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    emailVerified: boolean;
  };
  permissions: Record<string, string[]>;
}

export interface StaffPendingInvitation {
  id: string;
  email: string;
  role: string | null;
  status: string;
  expiresAt: string;
  createdAt: string;
  invitedBy: {
    id: string;
    name: string;
    email: string;
  };
}

export interface StaffTimeOffRecord {
  id: string;
  staffId: string;
  leaveType: ApiLeaveType;
  startDate: string;
  endDate: string;
  totalMinutes: number;
  status: ApiTimeOffStatus;
  reason: string | null;
  reviewedByName: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export interface StaffAuditEntry {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface StaffTeamMembershipRecord {
  id: string;
  teamId: string;
  teamName: string;
  teamSlug: string;
  teamKind: 'DEPARTMENT' | 'PROJECT' | 'RESOURCE_POOL';
  roleInTeam: string;
  allocationPct: number;
  isActive: boolean;
}

export interface StaffRecord {
  id: string;
  organizationId: string;
  memberId: string | null;
  memberRole: string | null;
  memberUserId: string | null;
  employeeCode: string | null;
  firstName: string;
  lastName: string;
  displayName: string;
  initials: string;
  avatarColor: string;
  workEmail: string;
  phone: string | null;
  jobTitle: string | null;
  departmentId: string | null;
  department: { id: string; name: string; code: string } | null;
  managerStaffId: string | null;
  manager: {
    id: string;
    displayName: string;
    jobTitle: string | null;
    workEmail?: string;
  } | null;
  locationId: string | null;
  location: { id: string; code: string; name: string; timezone: string | null } | null;
  workScheduleId: string | null;
  workSchedule: {
    id: string;
    name: string;
    timezone: string;
    weeklyCapacityMinutes: number;
    workingDays?: Record<string, WorkingDaySchedule>;
  } | null;
  employmentType: ApiEmploymentType;
  status: ApiStaffStatus;
  startDate: string | null;
  endDate: string | null;
  timezone: string;
  weeklyCapacityMinutes: number;
  skills: string[];
  bio: string | null;
  offboardedAt: string | null;
  createdAt: string;
  updatedAt: string;
  metadata: Record<string, unknown> | null;
  branchAssignments: StaffBranchAssignment[];
  directReports: {
    id: string;
    displayName: string;
    jobTitle: string | null;
    status: ApiStaffStatus;
  }[];
  teamMemberships: StaffTeamMembershipRecord[];
}

export interface StaffDirectoryData {
  organizationId: string;
  staff: StaffRecord[];
  myStaffId: string | null;
  autoSyncedMe: boolean;
  departments: StaffDepartment[];
  locations: StaffLocation[];
  schedules: StaffWorkSchedule[];
  members: StaffOrgMember[];
  invitations: StaffPendingInvitation[];
  canManageInvitations: boolean;
}

export interface StaffDetailData {
  organizationId: string;
  staff: StaffRecord;
  allStaff: StaffRecord[];
  departments: StaffDepartment[];
  locations: StaffLocation[];
  schedules: StaffWorkSchedule[];
  members: StaffOrgMember[];
  invitations: StaffPendingInvitation[];
  timeOffRequests: StaffTimeOffRecord[];
  auditLogs: StaffAuditEntry[];
  viewerPermissions: Record<string, string[]>;
  availableRoles: OrgRole[];
  canReadAudit: boolean;
  canManageInvitations: boolean;
}

export interface CreateStaffEntryInput {
  firstName: string;
  lastName: string;
  displayName?: string;
  workEmail: string;
  employeeCode?: string;
  phone?: string;
  jobTitle?: string;
  departmentId?: string | null;
  managerStaffId?: string | null;
  locationId?: string | null;
  workScheduleId?: string | null;
  employmentType?: ApiEmploymentType;
  status?: 'ACTIVE' | 'PREBOARDING';
  startDate?: string;
  timezone?: string;
  skills?: string[];
  bio?: string;
  sendInvite?: boolean;
  inviteRole?: OrgRole;
}

export interface CreateStaffEntryResult {
  staff: StaffRecord;
  inviteStatus: 'not_requested' | 'already_member' | 'sent' | 'failed';
  inviteWarning?: string;
}

export interface UpdateStaffEntryInput {
  firstName?: string;
  lastName?: string;
  displayName?: string;
  employeeCode?: string | null;
  workEmail?: string;
  phone?: string | null;
  jobTitle?: string | null;
  departmentId?: string | null;
  managerStaffId?: string | null;
  locationId?: string | null;
  employmentType?: ApiEmploymentType;
  status?: ApiStaffStatus;
  startDate?: string | null;
  endDate?: string | null;
  timezone?: string;
  weeklyCapacityMinutes?: number;
  skills?: string[];
  bio?: string | null;
  branchAssignments?: StaffBranchAssignment[];
}

export const STAFF_STATUS_LABELS: Record<ApiStaffStatus, string> = {
  ACTIVE: 'Active',
  PREBOARDING: 'Preboarding',
  ON_LEAVE: 'On Leave',
  OFFBOARDED: 'Offboarded',
};

export const EMPLOYMENT_TYPE_LABELS: Record<ApiEmploymentType, string> = {
  FULL_TIME: 'Full-Time',
  PART_TIME: 'Part-Time',
  CONTRACTOR: 'Contractor',
  INTERN: 'Intern',
};

export const ORG_ROLE_LABELS: Record<OrgRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  manager: 'Manager',
  member: 'Member',
  viewer: 'Viewer',
};

const AVATAR_PALETTE = [
  '#4F46E5',
  '#0D9488',
  '#2563EB',
  '#7C3AED',
  '#D97706',
  '#059669',
  '#DC2626',
  '#475569',
];

function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? '#4F46E5';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return (parts[0]?.slice(0, 2) ?? 'SC').toUpperCase();
  return `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`.toUpperCase();
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function requireClientForOrganization(session: AuthSession | null): {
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

function parseWorkingDays(raw: unknown): Record<string, WorkingDaySchedule> {
  if (!isPlainRecord(raw)) return {};
  const result: Record<string, WorkingDaySchedule> = {};
  for (const [day, val] of Object.entries(raw)) {
    if (!isPlainRecord(val)) continue;
    result[day] = {
      enabled: Boolean(val.enabled),
      start: typeof val.start === 'string' ? val.start : '09:00',
      end: typeof val.end === 'string' ? val.end : '17:00',
      breakMinutes: typeof val.breakMinutes === 'number' ? val.breakMinutes : 0,
    };
  }
  return result;
}

function extractBranchAssignments(
  metadata: unknown,
  primaryLocationId: string | null,
): StaffBranchAssignment[] {
  const secondary: StaffBranchAssignment[] = [];
  if (isPlainRecord(metadata) && isPlainRecord(metadata.erp)) {
    const rawList = metadata.erp.assignedBranches;
    if (Array.isArray(rawList)) {
      for (const entry of rawList) {
        if (!isPlainRecord(entry) || typeof entry.branchId !== 'string') continue;
        secondary.push({
          branchId: entry.branchId,
          zones:
            typeof entry.zones === 'string' && entry.zones.trim()
              ? entry.zones
              : 'All Active Zones',
          scope: entry.scope === 'Primary' ? 'Primary' : 'Secondary',
        });
      }
    }
  }

  if (!primaryLocationId) {
    return secondary;
  }

  const existingPrimary = secondary.find((a) => a.branchId === primaryLocationId);
  const others = secondary
    .filter((a) => a.branchId !== primaryLocationId)
    .map((a) => ({ ...a, scope: 'Secondary' as const }));

  return [
    {
      branchId: primaryLocationId,
      zones: existingPrimary?.zones ?? 'All Active Zones',
      scope: 'Primary',
    },
    ...others,
  ];
}

export function mergeBranchAssignmentsIntoMetadata(
  existingMetadata: unknown,
  assignments: StaffBranchAssignment[],
): Record<string, unknown> {
  const base = isPlainRecord(existingMetadata) ? { ...existingMetadata } : {};
  const prevErp = isPlainRecord(base.erp) ? { ...base.erp } : {};
  return {
    ...base,
    erp: {
      ...prevErp,
      assignedBranches: assignments,
    },
  };
}

type RawStaffLike = {
  id: string;
  organizationId: string;
  memberId: string | null;
  employeeCode: string | null;
  firstName: string;
  lastName: string;
  displayName: string;
  workEmail: string;
  phone: string | null;
  jobTitle: string | null;
  departmentId: string | null;
  department: { id: string; name: string; code: string } | null;
  managerStaffId: string | null;
  manager: { id: string; displayName: string; jobTitle: string | null; workEmail?: string } | null;
  locationId: string | null;
  location?: { id: string; code: string; name: string; timezone: string | null } | null;
  workScheduleId: string | null;
  workSchedule: {
    id: string;
    name: string;
    timezone: string;
    weeklyCapacityMinutes: number;
    workingDays?: unknown;
  } | null;
  member?: { id: string; role: string; userId: string } | null;
  employmentType: ApiEmploymentType;
  status: ApiStaffStatus;
  startDate: string | null;
  endDate: string | null;
  timezone: string;
  weeklyCapacityMinutes: number;
  skills: string[];
  bio: string | null;
  offboardedAt: string | null;
  createdAt: string;
  updatedAt: string;
  metadata: unknown;
  directReports?: {
    id: string;
    displayName: string;
    jobTitle: string | null;
    status: ApiStaffStatus;
  }[];
  teamMemberships?: {
    id: string;
    teamId: string;
    roleInTeam: string;
    allocationPct: number;
    isActive: boolean;
    team: {
      id: string;
      name: string;
      slug: string;
      kind: 'DEPARTMENT' | 'PROJECT' | 'RESOURCE_POOL';
    };
  }[];
};

function mapRawStaff(raw: RawStaffLike, locationMap?: Map<string, StaffLocation>): StaffRecord {
  const resolvedLocation =
    raw.location ??
    (raw.locationId
      ? (() => {
          const loc = locationMap?.get(raw.locationId);
          return loc
            ? { id: loc.id, code: loc.code, name: loc.name, timezone: loc.timezone }
            : null;
        })()
      : null);

  const meta = isPlainRecord(raw.metadata) ? raw.metadata : null;
  const displayName = raw.displayName?.trim() || `${raw.firstName} ${raw.lastName}`.trim();

  return {
    id: raw.id,
    organizationId: raw.organizationId,
    memberId: raw.memberId,
    memberRole: raw.member?.role ?? null,
    memberUserId: raw.member?.userId ?? null,
    employeeCode: raw.employeeCode,
    firstName: raw.firstName,
    lastName: raw.lastName,
    displayName,
    initials: getInitials(displayName),
    avatarColor: getAvatarColor(raw.id || raw.workEmail),
    workEmail: raw.workEmail,
    phone: raw.phone,
    jobTitle: raw.jobTitle,
    departmentId: raw.departmentId,
    department: raw.department,
    managerStaffId: raw.managerStaffId,
    manager: raw.manager,
    locationId: raw.locationId,
    location: resolvedLocation,
    workScheduleId: raw.workScheduleId,
    workSchedule: raw.workSchedule
      ? {
          id: raw.workSchedule.id,
          name: raw.workSchedule.name,
          timezone: raw.workSchedule.timezone,
          weeklyCapacityMinutes: raw.workSchedule.weeklyCapacityMinutes,
          ...(raw.workSchedule.workingDays !== undefined
            ? { workingDays: parseWorkingDays(raw.workSchedule.workingDays) }
            : {}),
        }
      : null,
    employmentType: raw.employmentType,
    status: raw.status,
    startDate: raw.startDate,
    endDate: raw.endDate,
    timezone: raw.timezone,
    weeklyCapacityMinutes: raw.weeklyCapacityMinutes,
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    bio: raw.bio,
    offboardedAt: raw.offboardedAt,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    metadata: meta,
    branchAssignments: extractBranchAssignments(meta, raw.locationId),
    directReports: Array.isArray(raw.directReports) ? raw.directReports : [],
    teamMemberships: Array.isArray(raw.teamMemberships)
      ? raw.teamMemberships.map((tm) => ({
          id: tm.id,
          teamId: tm.teamId,
          teamName: tm.team.name,
          teamSlug: tm.team.slug,
          teamKind: tm.team.kind,
          roleInTeam: tm.roleInTeam,
          allocationPct: tm.allocationPct,
          isActive: tm.isActive,
        }))
      : [],
  };
}

const API_STATUS_TO_MEMBER_STATUS: Record<ApiStaffStatus, StaffStatus> = {
  ACTIVE: 'Active',
  ON_LEAVE: 'On Leave',
  PREBOARDING: 'Invited',
  OFFBOARDED: 'Suspended',
};

export function mapStaffProfileToMember(
  raw: RawStaffLike,
  locationNamesById?: Map<string, string>,
): StaffMember {
  const displayName = raw.displayName?.trim() || `${raw.firstName} ${raw.lastName}`.trim();
  const branchId = raw.locationId ?? 'ALL';
  const branchLabel =
    raw.location?.name ?? (raw.locationId ? locationNamesById?.get(raw.locationId) : undefined);

  return {
    id: raw.id,
    name: displayName,
    initials: getInitials(displayName),
    email: raw.workEmail,
    role:
      raw.jobTitle ||
      (raw.member?.role
        ? (ORG_ROLE_LABELS[raw.member.role as OrgRole] ?? raw.member.role)
        : 'Staff Member'),
    branchId,
    department: raw.department?.name ?? branchLabel ?? 'Operations',
    status: API_STATUS_TO_MEMBER_STATUS[raw.status] ?? 'Active',
    avatarColor: getAvatarColor(raw.id || raw.workEmail),
    phone: raw.phone ?? '',
    defaultShift: raw.workSchedule?.name,
    twoFactorEnabled: false,
    assignedBranches: extractBranchAssignments(
      isPlainRecord(raw.metadata) ? raw.metadata : null,
      raw.locationId,
    ),
    permissions: [],
    recentActivity: [],
  };
}

function mapLocations(
  items: Awaited<ReturnType<ScaceSdk['locations']['listLocations']>>['items'],
): StaffLocation[] {
  return items.map((loc) => ({
    id: loc.id,
    code: loc.code,
    name: loc.name,
    type: loc.type,
    status: loc.status,
    city: loc.city,
    state: loc.state,
    timezone: loc.timezone,
    isDefault: loc.isDefault,
  }));
}

function mapDepartments(
  items: Awaited<ReturnType<ScaceSdk['departments']['listDepartments']>>['items'],
): StaffDepartment[] {
  return items.map((dept) => ({
    id: dept.id,
    name: dept.name,
    code: dept.code,
    description: dept.description,
    status: dept.status,
    staffCount: dept._count?.staffMembers ?? 0,
  }));
}

function mapSchedules(
  items: Awaited<ReturnType<ScaceSdk['schedules']['listSchedules']>>['items'],
): StaffWorkSchedule[] {
  return items.map((sched) => ({
    id: sched.id,
    name: sched.name,
    timezone: sched.timezone,
    weeklyCapacityMinutes: sched.weeklyCapacityMinutes,
    isDefault: sched.isDefault,
    isActive: sched.isActive,
    workingDays: parseWorkingDays(sched.workingDays),
    staffCount: sched._count?.staffProfiles ?? 0,
  }));
}

export async function fetchStaffDirectoryData(
  session: AuthSession | null,
): Promise<StaffDirectoryData> {
  const { sdk, organizationId } = requireClientForOrganization(session);

  const [staffRes, departmentsRes, locationsRes, schedulesRes, membersRes, invitationsRes] =
    await Promise.all([
      sdk.staff.listStaff({ limit: 100 }),
      sdk.departments
        .listDepartments({ status: 'ACTIVE', limit: 100 })
        .catch(() => ({ items: [] })),
      sdk.locations.listLocations({ limit: 100 }).catch(() => ({ items: [] })),
      sdk.schedules.listSchedules().catch(() => ({ items: [] })),
      sdk.organizations.listMembers().catch(() => ({ items: [] })),
      sdk.organizations
        .listInvitations({ status: 'pending' })
        .then((res) => ({ ok: true as const, items: res.items }))
        .catch(() => ({ ok: false as const, items: [] as StaffPendingInvitation[] })),
    ]);

  let myStaffId: string | null = null;
  let autoSyncedMe = false;
  let staffItems = staffRes.items;

  // Auto-sync the current workspace user if they do not yet have a staff profile in this org
  const currentUserId = session?.user?.id;
  const currentEmail = session?.user?.email?.trim().toLowerCase();
  const hasCurrentUserProfile = staffItems.some(
    (s) =>
      (currentUserId && s.member?.userId === currentUserId) ||
      (currentEmail && s.workEmail.trim().toLowerCase() === currentEmail),
  );

  if (!hasCurrentUserProfile) {
    try {
      const mine = await sdk.staff.getMyProfile();
      myStaffId = mine.id;
      autoSyncedMe = true;
      const refreshed = await sdk.staff.listStaff({ limit: 100 });
      staffItems = refreshed.items;
    } catch {
      // Non-fatal: e.g. service principal or restricted role
    }
  } else {
    const matched = staffItems.find(
      (s) =>
        (currentUserId && s.member?.userId === currentUserId) ||
        (currentEmail && s.workEmail.trim().toLowerCase() === currentEmail),
    );
    myStaffId = matched?.id ?? null;
  }

  const locations = mapLocations(locationsRes.items);
  const locationMap = new Map(locations.map((loc) => [loc.id, loc]));
  const staff = staffItems.map((raw) => mapRawStaff(raw, locationMap));

  return {
    organizationId,
    staff,
    myStaffId,
    autoSyncedMe,
    departments: mapDepartments(departmentsRes.items),
    locations,
    schedules: mapSchedules(schedulesRes.items),
    members: membersRes.items,
    invitations: invitationsRes.items,
    canManageInvitations: invitationsRes.ok,
  };
}

export async function syncOrganizationMembers(
  session: AuthSession | null,
): Promise<{ totalMembers: number; linkedCount: number; createdCount: number }> {
  const { sdk } = requireClientForOrganization(session);
  const result = await sdk.staff.syncMembersToStaff();
  return {
    totalMembers: result.totalMembers,
    linkedCount: result.linkedCount,
    createdCount: result.createdCount,
  };
}

export async function createStaffEntry(
  session: AuthSession | null,
  input: CreateStaffEntryInput,
): Promise<CreateStaffEntryResult> {
  const { sdk } = requireClientForOrganization(session);

  const normalizedEmail = input.workEmail.trim().toLowerCase();
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim() || '-';
  const displayName =
    input.displayName?.trim() || `${firstName} ${lastName === '-' ? '' : lastName}`.trim();

  const existingMembers = await sdk.organizations
    .listMembers()
    .then((res) => res.items)
    .catch(() => [] as StaffOrgMember[]);
  const matchedMember = existingMembers.find(
    (m) => m.user.email.trim().toLowerCase() === normalizedEmail,
  );

  const created = await sdk.staff.createStaff({
    firstName,
    lastName,
    displayName,
    workEmail: normalizedEmail,
    ...(matchedMember ? { memberId: matchedMember.id } : {}),
    ...(input.employeeCode?.trim()
      ? { employeeCode: input.employeeCode.trim().toUpperCase() }
      : {}),
    ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
    ...(input.jobTitle?.trim() ? { jobTitle: input.jobTitle.trim() } : {}),
    ...(input.departmentId ? { departmentId: input.departmentId } : {}),
    ...(input.managerStaffId ? { managerStaffId: input.managerStaffId } : {}),
    ...(input.locationId ? { locationId: input.locationId } : {}),
    ...(input.workScheduleId ? { workScheduleId: input.workScheduleId } : {}),
    ...(input.employmentType ? { employmentType: input.employmentType } : {}),
    ...(input.status ? { status: input.status } : {}),
    ...(input.startDate ? { startDate: input.startDate } : {}),
    ...(input.timezone?.trim() ? { timezone: input.timezone.trim() } : {}),
    ...(input.skills && input.skills.length > 0 ? { skills: input.skills } : {}),
    ...(input.bio?.trim() ? { bio: input.bio.trim() } : {}),
  });

  let inviteStatus: CreateStaffEntryResult['inviteStatus'] = 'not_requested';
  let inviteWarning: string | undefined;

  if (input.sendInvite) {
    if (matchedMember) {
      inviteStatus = 'already_member';
    } else {
      try {
        await sdk.organizations.createInvitation({
          email: normalizedEmail,
          role: input.inviteRole ?? 'member',
        });
        inviteStatus = 'sent';
      } catch (err) {
        inviteStatus = 'failed';
        inviteWarning = getApiErrorMessage(
          err,
          'Staff profile was created, but sending the workspace invitation failed.',
        );
      }
    }
  }

  return {
    staff: mapRawStaff(created),
    inviteStatus,
    inviteWarning,
  };
}

export async function createDepartmentInline(
  session: AuthSession | null,
  input: { name: string; code: string; description?: string },
): Promise<StaffDepartment> {
  const { sdk } = requireClientForOrganization(session);
  const created = await sdk.departments.createDepartment({
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
  });
  return {
    id: created.id,
    name: created.name,
    code: created.code,
    description: created.description,
    status: created.status,
    staffCount: 0,
  };
}

export async function cancelOrganizationInvitation(
  session: AuthSession | null,
  invitationId: string,
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  await sdk.organizations.cancelInvitation(invitationId);
}

export async function sendOrganizationInvitation(
  session: AuthSession | null,
  input: { email: string; role: OrgRole; resend?: boolean },
): Promise<StaffPendingInvitation> {
  const { sdk } = requireClientForOrganization(session);
  const created = await sdk.organizations.createInvitation({
    email: input.email.trim().toLowerCase(),
    role: input.role,
    ...(input.resend ? { resend: true } : {}),
  });
  return {
    id: created.id,
    email: created.email,
    role: created.role,
    status: created.status,
    expiresAt: created.expiresAt,
    createdAt: created.createdAt,
    invitedBy: {
      id: session?.user?.id ?? '',
      name: session?.user?.name ?? 'Workspace Admin',
      email: session?.user?.email ?? '',
    },
  };
}

export async function fetchStaffDetailData(
  session: AuthSession | null,
  staffId: string,
): Promise<StaffDetailData> {
  const { sdk, organizationId } = requireClientForOrganization(session);

  const [
    staffRaw,
    allStaffRes,
    departmentsRes,
    locationsRes,
    schedulesRes,
    membersRes,
    invitationsRes,
    timeOffRes,
    auditRes,
    permissionsRes,
  ] = await Promise.all([
    sdk.staff.getStaff(staffId),
    sdk.staff.listStaff({ limit: 100 }).catch(() => ({ items: [] })),
    sdk.departments.listDepartments({ status: 'ACTIVE', limit: 100 }).catch(() => ({ items: [] })),
    sdk.locations.listLocations({ limit: 100 }).catch(() => ({ items: [] })),
    sdk.schedules.listSchedules().catch(() => ({ items: [] })),
    sdk.organizations.listMembers().catch(() => ({ items: [] })),
    sdk.organizations
      .listInvitations({ status: 'pending' })
      .then((res) => ({ ok: true as const, items: res.items }))
      .catch(() => ({ ok: false as const, items: [] as StaffPendingInvitation[] })),
    sdk.timeOff.listTimeOff({ staffId, limit: 50 }).catch(() => ({ items: [] })),
    sdk.organizations
      .getAuditLogs({ limit: 100 })
      .then((res) => ({ ok: true as const, items: res.items }))
      .catch(() => ({
        ok: false as const,
        items: [] as Awaited<ReturnType<ScaceSdk['organizations']['getAuditLogs']>>['items'],
      })),
    sdk.organizations
      .getPermissions()
      .catch(() => ({ permissions: {}, availableRoles: [] as OrgRole[] })),
  ]);

  const locations = mapLocations(locationsRes.items);
  const locationMap = new Map(locations.map((loc) => [loc.id, loc]));
  const staff = mapRawStaff(staffRaw, locationMap);
  const allStaff = allStaffRes.items.map((raw) => mapRawStaff(raw, locationMap));
  const members = membersRes.items;
  const memberByUserId = new Map(members.map((m) => [m.user.id, m.user]));

  const filteredAudit: StaffAuditEntry[] = auditRes.items
    .filter((entry) => {
      if (entry.resourceId === staffId) return true;
      if (isPlainRecord(entry.metadata) && entry.metadata.staffId === staffId) return true;
      if (staff.memberUserId && entry.actorUserId === staff.memberUserId) return true;
      return false;
    })
    .map((entry) => {
      const actor = entry.actorUserId ? memberByUserId.get(entry.actorUserId) : undefined;
      return {
        id: entry.id,
        actorUserId: entry.actorUserId,
        actorName: actor?.name ?? actor?.email ?? null,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        metadata: isPlainRecord(entry.metadata) ? entry.metadata : null,
        ipAddress: entry.ipAddress,
        createdAt: entry.createdAt,
      };
    });

  const timeOffRequests: StaffTimeOffRecord[] = timeOffRes.items.map((req) => ({
    id: req.id,
    staffId: req.staffId,
    leaveType: req.leaveType,
    startDate: req.startDate,
    endDate: req.endDate,
    totalMinutes: req.totalMinutes,
    status: req.status,
    reason: req.reason,
    reviewedByName: req.reviewedByStaff?.displayName ?? null,
    reviewNote: req.reviewNote,
    createdAt: req.createdAt,
  }));

  return {
    organizationId,
    staff,
    allStaff,
    departments: mapDepartments(departmentsRes.items),
    locations,
    schedules: mapSchedules(schedulesRes.items),
    members,
    invitations: invitationsRes.items,
    timeOffRequests,
    auditLogs: filteredAudit,
    viewerPermissions: permissionsRes.permissions ?? {},
    availableRoles:
      permissionsRes.availableRoles && permissionsRes.availableRoles.length > 0
        ? (permissionsRes.availableRoles as OrgRole[])
        : ['owner', 'admin', 'manager', 'member', 'viewer'],
    canReadAudit: auditRes.ok,
    canManageInvitations: invitationsRes.ok,
  };
}

export async function updateStaffEntry(
  session: AuthSession | null,
  staffId: string,
  input: UpdateStaffEntryInput,
  existingMetadata?: unknown,
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  const metadataPatch =
    input.branchAssignments !== undefined
      ? mergeBranchAssignmentsIntoMetadata(existingMetadata, input.branchAssignments)
      : undefined;

  await sdk.staff.updateStaff(staffId, {
    ...(input.firstName !== undefined ? { firstName: input.firstName.trim() } : {}),
    ...(input.lastName !== undefined ? { lastName: input.lastName.trim() || '-' } : {}),
    ...(input.displayName !== undefined ? { displayName: input.displayName.trim() } : {}),
    ...(input.employeeCode !== undefined
      ? {
          employeeCode: input.employeeCode?.trim() ? input.employeeCode.trim().toUpperCase() : null,
        }
      : {}),
    ...(input.workEmail !== undefined ? { workEmail: input.workEmail.trim().toLowerCase() } : {}),
    ...(input.phone !== undefined
      ? { phone: input.phone?.trim() ? input.phone.trim() : null }
      : {}),
    ...(input.jobTitle !== undefined
      ? { jobTitle: input.jobTitle?.trim() ? input.jobTitle.trim() : null }
      : {}),
    ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
    ...(input.managerStaffId !== undefined ? { managerStaffId: input.managerStaffId } : {}),
    ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
    ...(input.employmentType !== undefined ? { employmentType: input.employmentType } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.startDate !== undefined ? { startDate: input.startDate || null } : {}),
    ...(input.endDate !== undefined ? { endDate: input.endDate || null } : {}),
    ...(input.timezone !== undefined ? { timezone: input.timezone.trim() } : {}),
    ...(input.weeklyCapacityMinutes !== undefined
      ? { weeklyCapacityMinutes: input.weeklyCapacityMinutes }
      : {}),
    ...(input.skills !== undefined ? { skills: input.skills } : {}),
    ...(input.bio !== undefined ? { bio: input.bio?.trim() ? input.bio.trim() : null } : {}),
    ...(metadataPatch !== undefined ? { metadata: metadataPatch } : {}),
  });
}

export async function assignStaffWorkSchedule(
  session: AuthSession | null,
  staffId: string,
  workScheduleId: string,
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  await sdk.staff.assignSchedule(staffId, { workScheduleId });
}

export async function offboardStaffEntry(
  session: AuthSession | null,
  staffId: string,
  input: { endDate?: string; reason?: string },
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  await sdk.staff.offboardStaff(staffId, {
    ...(input.endDate?.trim() ? { endDate: input.endDate.trim() } : {}),
    ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
  });
}

export async function updateMemberOrganizationRole(
  session: AuthSession | null,
  memberId: string,
  role: OrgRole,
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  await sdk.organizations.updateMemberRole(memberId, { role });
}

export async function createStaffTimeOffRequest(
  session: AuthSession | null,
  input: {
    staffId: string;
    leaveType: ApiLeaveType;
    startDate: string;
    endDate: string;
    reason?: string;
  },
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  await sdk.timeOff.requestTimeOff({
    staffId: input.staffId,
    leaveType: input.leaveType,
    startDate: input.startDate,
    endDate: input.endDate,
    ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
  });
}

export async function reviewStaffTimeOffRequest(
  session: AuthSession | null,
  requestId: string,
  decision: 'APPROVED' | 'REJECTED',
  reviewNote?: string,
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  if (decision === 'APPROVED') {
    await sdk.timeOff.approveTimeOff(requestId, reviewNote ? { reviewNote } : undefined);
  } else {
    await sdk.timeOff.rejectTimeOff(requestId, reviewNote ? { reviewNote } : undefined);
  }
}
