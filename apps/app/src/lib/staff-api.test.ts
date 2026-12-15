import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '@/lib/auth';
import * as authLib from '@/lib/auth';
import {
  assignStaffWorkSchedule,
  createStaffEntry,
  fetchStaffDirectoryData,
  offboardStaffEntry,
  updateMemberOrganizationRole,
  updateStaffEntry,
} from '@/lib/staff-api';

const mockSession: AuthSession = {
  user: { id: 'usr_1', name: 'Ava Chen', email: 'ava@scace.test', role: 'owner' },
  tokens: {
    accessToken: 'tok_live_123',
    expiresAt: Date.now() + 3600_000,
    tokenType: 'Bearer',
    scope: 'openid',
  },
  organization: { id: 'org_1', name: 'Scace Flagship', slug: 'scace-flagship' },
  organizations: [{ id: 'org_1', name: 'Scace Flagship', slug: 'scace-flagship' }],
  apiBaseUrl: 'https://api.scace.test',
  authPortalUrl: 'https://auth.scace.test',
};

function makeRawStaff(overrides: Record<string, unknown> = {}) {
  return {
    id: 'stf_1',
    organizationId: 'org_1',
    memberId: 'mem_1',
    employeeCode: 'EMP-001',
    firstName: 'Ava',
    lastName: 'Chen',
    displayName: 'Ava Chen',
    workEmail: 'ava@scace.test',
    phone: '+1 555-0101',
    jobTitle: 'Operations Director',
    departmentId: 'dept_1',
    department: { id: 'dept_1', name: 'Operations', code: 'OPS' },
    managerStaffId: null,
    manager: null,
    locationId: 'loc_1',
    workScheduleId: 'sched_1',
    workSchedule: {
      id: 'sched_1',
      name: 'Standard 40h',
      timezone: 'America/New_York',
      weeklyCapacityMinutes: 2400,
    },
    member: { id: 'mem_1', role: 'owner', userId: 'usr_1' },
    employmentType: 'FULL_TIME',
    status: 'ACTIVE',
    startDate: '2026-01-15T00:00:00.000Z',
    endDate: null,
    timezone: 'America/New_York',
    weeklyCapacityMinutes: 2400,
    skills: ['Inventory', 'POS'],
    bio: null,
    offboardedAt: null,
    createdAt: '2026-01-15T00:00:00.000Z',
    updatedAt: '2026-01-15T00:00:00.000Z',
    metadata: null,
    ...overrides,
  };
}

describe('staff-api organization bridge', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-syncs current user via getMyProfile when missing and resolves branch metadata', async () => {
    const getMyProfile = vi.fn().mockResolvedValue(makeRawStaff());
    const listStaff = vi
      .fn()
      .mockResolvedValueOnce({ organizationId: 'org_1', items: [], nextCursor: null })
      .mockResolvedValueOnce({
        organizationId: 'org_1',
        items: [makeRawStaff()],
        nextCursor: null,
      });

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      staff: { getMyProfile, listStaff },
      departments: {
        listDepartments: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'dept_1',
              organizationId: 'org_1',
              name: 'Operations',
              code: 'OPS',
              description: null,
              parentDepartmentId: null,
              leadStaffId: null,
              status: 'ACTIVE',
              archivedAt: null,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
              _count: { childDepartments: 0, staffMembers: 1 },
              leadStaff: null,
            },
          ],
        }),
      },
      locations: {
        listLocations: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'loc_1',
              organizationId: 'org_1',
              code: 'NYC-01',
              name: 'SoHo Flagship',
              type: 'RETAIL_STORE',
              status: 'ACTIVE',
              isDefault: true,
              city: 'New York',
              state: 'NY',
              timezone: 'America/New_York',
            },
          ],
        }),
      },
      schedules: {
        listSchedules: vi.fn().mockResolvedValue({ organizationId: 'org_1', items: [] }),
      },
      organizations: {
        listMembers: vi.fn().mockResolvedValue({ organizationId: 'org_1', items: [] }),
        listInvitations: vi.fn().mockRejectedValue(new Error('Forbidden')),
      },
    } as never);

    const data = await fetchStaffDirectoryData(mockSession);

    expect(getMyProfile).toHaveBeenCalledTimes(1);
    expect(listStaff).toHaveBeenCalledTimes(2);
    expect(data.autoSyncedMe).toBe(true);
    expect(data.myStaffId).toBe('stf_1');
    expect(data.canManageInvitations).toBe(false);
    expect(data.staff[0]?.location?.code).toBe('NYC-01');
  });

  it('creates a staff profile and dispatches an email invitation for new members', async () => {
    const createStaff = vi.fn().mockResolvedValue(
      makeRawStaff({
        id: 'stf_2',
        memberId: null,
        member: null,
        firstName: 'Jordan',
        lastName: 'Blake',
        displayName: 'Jordan Blake',
        workEmail: 'jordan@scace.test',
        employeeCode: 'EMP-002',
      }),
    );
    const createInvitation = vi.fn().mockResolvedValue({ id: 'inv_1' });

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      staff: { createStaff },
      organizations: {
        listMembers: vi.fn().mockResolvedValue({ organizationId: 'org_1', items: [] }),
        createInvitation,
      },
    } as never);

    const res = await createStaffEntry(mockSession, {
      firstName: 'Jordan',
      lastName: 'Blake',
      workEmail: 'JORDAN@scace.test',
      employeeCode: 'emp-002',
      locationId: 'loc_1',
      sendInvite: true,
      inviteRole: 'manager',
    });

    expect(createStaff).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Jordan',
        lastName: 'Blake',
        workEmail: 'jordan@scace.test',
        employeeCode: 'EMP-002',
        locationId: 'loc_1',
      }),
    );
    expect(createInvitation).toHaveBeenCalledWith({
      email: 'jordan@scace.test',
      role: 'manager',
    });
    expect(res.inviteStatus).toBe('sent');
  });

  it('preserves created staff profile with a non-fatal warning when invite fails', async () => {
    const createStaff = vi.fn().mockResolvedValue(
      makeRawStaff({
        id: 'stf_3',
        memberId: null,
        member: null,
        workEmail: 'pending@scace.test',
      }),
    );
    const createInvitation = vi.fn().mockRejectedValue(new Error('Pending invitation exists'));

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      staff: { createStaff },
      organizations: {
        listMembers: vi.fn().mockResolvedValue({ organizationId: 'org_1', items: [] }),
        createInvitation,
      },
    } as never);

    const res = await createStaffEntry(mockSession, {
      firstName: 'Sam',
      lastName: 'Rivera',
      workEmail: 'pending@scace.test',
      sendInvite: true,
    });

    expect(res.staff.id).toBe('stf_3');
    expect(res.inviteStatus).toBe('failed');
    expect(res.inviteWarning).toContain('Pending invitation exists');
  });

  it('persists profile edits, branch metadata, schedules, role updates, and offboarding', async () => {
    const updateStaff = vi.fn().mockResolvedValue({});
    const assignSchedule = vi.fn().mockResolvedValue({});
    const offboardStaff = vi.fn().mockResolvedValue({});
    const updateMemberRole = vi.fn().mockResolvedValue({});

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      staff: { updateStaff, assignSchedule, offboardStaff },
      organizations: { updateMemberRole },
    } as never);

    await updateStaffEntry(
      mockSession,
      'stf_1',
      {
        jobTitle: 'VP Operations',
        locationId: 'loc_2',
        branchAssignments: [{ branchId: 'loc_2', zones: 'All Active Zones', scope: 'Primary' }],
      },
      { existingFlag: true },
    );
    expect(updateStaff).toHaveBeenCalledWith(
      'stf_1',
      expect.objectContaining({
        jobTitle: 'VP Operations',
        locationId: 'loc_2',
        metadata: {
          existingFlag: true,
          erp: {
            assignedBranches: [{ branchId: 'loc_2', zones: 'All Active Zones', scope: 'Primary' }],
          },
        },
      }),
    );

    await assignStaffWorkSchedule(mockSession, 'stf_1', 'sched_2');
    expect(assignSchedule).toHaveBeenCalledWith('stf_1', { workScheduleId: 'sched_2' });

    await updateMemberOrganizationRole(mockSession, 'mem_1', 'admin');
    expect(updateMemberRole).toHaveBeenCalledWith('mem_1', { role: 'admin' });

    await offboardStaffEntry(mockSession, 'stf_1', {
      endDate: '2026-12-31',
      reason: 'Contract completed',
    });
    expect(offboardStaff).toHaveBeenCalledWith('stf_1', {
      endDate: '2026-12-31',
      reason: 'Contract completed',
    });
  });
});
