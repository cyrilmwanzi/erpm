import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import type {
  StaffDepartment,
  StaffDetailData,
  StaffDirectoryData,
  StaffLocation,
  StaffRecord,
  StaffWorkSchedule,
} from '@/lib/staff-api';
import * as staffApi from '@/lib/staff-api';
import { WorkspaceProvider } from '@/lib/store';
import { ThemeProvider } from '@/lib/theme';
import { Route as StaffDetailRoute } from './$staffId';
import { Route as StaffIndexRoute } from './index';

const mockSession = {
  user: { id: 'usr_1', name: 'Ava Chen', email: 'ava@scace.test', role: 'owner' },
  tokens: {
    accessToken: 'tok_live',
    expiresAt: Date.now() + 3600_000,
    tokenType: 'Bearer',
    scope: 'openid',
  },
  organization: { id: 'org_live', name: 'Scace Flagship', slug: 'scace-flagship' },
  organizations: [{ id: 'org_live', name: 'Scace Flagship', slug: 'scace-flagship' }],
  apiBaseUrl: 'https://api.scace.test',
  authPortalUrl: 'https://auth.scace.test',
};

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    session: mockSession,
    user: mockSession.user,
    organization: mockSession.organization,
    organizations: mockSession.organizations,
    isLoading: false,
    isAuthenticated: true,
    signIn: vi.fn(),
    signOut: vi.fn(),
    setSession: vi.fn(),
    switchOrganization: vi.fn(),
  }),
}));

const sampleLocation: StaffLocation = {
  id: 'loc_1',
  code: 'NYC-01',
  name: 'SoHo Flagship',
  type: 'RETAIL_STORE',
  status: 'ACTIVE',
  city: 'New York',
  state: 'NY',
  timezone: 'America/New_York',
  isDefault: true,
};

const sampleDept: StaffDepartment = {
  id: 'dept_1',
  name: 'Operations',
  code: 'OPS',
  description: 'Store and hub operations',
  status: 'ACTIVE',
  staffCount: 1,
};

const sampleSchedule: StaffWorkSchedule = {
  id: 'sched_1',
  name: 'Standard 40h',
  timezone: 'America/New_York',
  weeklyCapacityMinutes: 2400,
  isDefault: true,
  isActive: true,
  workingDays: {
    monday: { enabled: true, start: '09:00', end: '17:30', breakMinutes: 30 },
    tuesday: { enabled: true, start: '09:00', end: '17:30', breakMinutes: 30 },
  },
  staffCount: 1,
};

const altSchedule: StaffWorkSchedule = {
  id: 'sched_2',
  name: 'Part-Time 24h',
  timezone: 'America/New_York',
  weeklyCapacityMinutes: 1440,
  isDefault: false,
  isActive: true,
  workingDays: {
    monday: { enabled: true, start: '09:00', end: '17:00', breakMinutes: 0 },
  },
  staffCount: 0,
};

const sampleStaff: StaffRecord = {
  id: 'stf_1',
  organizationId: 'org_live',
  memberId: 'mem_1',
  memberRole: 'owner',
  memberUserId: 'usr_1',
  employeeCode: 'EMP-001',
  firstName: 'Ava',
  lastName: 'Chen',
  displayName: 'Ava Chen',
  initials: 'AC',
  avatarColor: '#4F46E5',
  workEmail: 'ava@scace.test',
  phone: '+1 555-0101',
  jobTitle: 'Operations Director',
  departmentId: 'dept_1',
  department: { id: 'dept_1', name: 'Operations', code: 'OPS' },
  managerStaffId: null,
  manager: null,
  locationId: 'loc_1',
  location: { id: 'loc_1', code: 'NYC-01', name: 'SoHo Flagship', timezone: 'America/New_York' },
  workScheduleId: 'sched_1',
  workSchedule: {
    id: 'sched_1',
    name: 'Standard 40h',
    timezone: 'America/New_York',
    weeklyCapacityMinutes: 2400,
    workingDays: sampleSchedule.workingDays,
  },
  employmentType: 'FULL_TIME',
  status: 'ACTIVE',
  startDate: '2026-01-15T00:00:00.000Z',
  endDate: null,
  timezone: 'America/New_York',
  weeklyCapacityMinutes: 2400,
  skills: ['Inventory', 'POS'],
  bio: 'Leads flagship fulfillment.',
  offboardedAt: null,
  createdAt: '2026-01-15T00:00:00.000Z',
  updatedAt: '2026-01-15T00:00:00.000Z',
  metadata: null,
  branchAssignments: [{ branchId: 'loc_1', zones: 'All Active Zones', scope: 'Primary' }],
  directReports: [],
  teamMemberships: [],
};

function makeDirectoryData(overrides: Partial<StaffDirectoryData> = {}): StaffDirectoryData {
  return {
    organizationId: 'org_live',
    staff: [sampleStaff],
    myStaffId: 'stf_1',
    autoSyncedMe: false,
    departments: [sampleDept],
    locations: [sampleLocation],
    schedules: [sampleSchedule, altSchedule],
    members: [],
    invitations: [],
    canManageInvitations: true,
    ...overrides,
  };
}

function makeDetailData(overrides: Partial<StaffDetailData> = {}): StaffDetailData {
  return {
    organizationId: 'org_live',
    staff: sampleStaff,
    allStaff: [sampleStaff],
    departments: [sampleDept],
    locations: [sampleLocation],
    schedules: [sampleSchedule, altSchedule],
    members: [
      {
        id: 'mem_1',
        role: 'owner',
        createdAt: '2026-01-15T00:00:00.000Z',
        user: {
          id: 'usr_1',
          name: 'Ava Chen',
          email: 'ava@scace.test',
          image: null,
          emailVerified: true,
        },
        permissions: {
          staff: ['create', 'read', 'update', 'archive'],
          location: ['read', 'update'],
        },
      },
    ],
    invitations: [],
    timeOffRequests: [],
    auditLogs: [
      {
        id: 'aud_1',
        actorUserId: 'usr_1',
        actorName: 'Ava Chen',
        action: 'staff.created',
        resourceType: 'StaffProfile',
        resourceId: 'stf_1',
        metadata: null,
        ipAddress: '127.0.0.1',
        createdAt: '2026-01-15T10:00:00.000Z',
      },
    ],
    viewerPermissions: { staff: ['create', 'read', 'update', 'archive'] },
    availableRoles: ['owner', 'admin', 'manager', 'member', 'viewer'],
    canReadAudit: true,
    canManageInvitations: true,
    ...overrides,
  };
}

function renderStaffRoute(initialEntry: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <WorkspaceProvider>
          <TooltipProvider>
            <Outlet />
            <Toaster position="bottom-right" richColors closeButton />
          </TooltipProvider>
        </WorkspaceProvider>
      </ThemeProvider>
    ),
  });

  const StaffIndexComponent = StaffIndexRoute.options.component;
  const StaffDetailComponent = StaffDetailRoute.options.component;
  if (!StaffIndexComponent || !StaffDetailComponent) {
    throw new Error('Missing staff route component');
  }

  const staffIndexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/staff',
    component: StaffIndexComponent,
  });

  const staffDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/staff/$staffId',
    component: () => {
      vi.spyOn(StaffDetailRoute, 'useParams').mockReturnValue({ staffId: 'stf_1' });
      return <StaffDetailComponent />;
    },
  });

  const branchesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/branches/$branchId',
    component: () => <div>Branch View</div>,
  });

  const shiftsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/shifts',
    component: () => <div>Shifts</div>,
  });

  const tasksRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/tasks',
    component: () => <div>Tasks</div>,
  });

  const calendarRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/calendar',
    component: () => <div>Calendar</div>,
  });

  const routeTree = rootRoute.addChildren([
    staffIndexRoute,
    staffDetailRoute,
    branchesRoute,
    shiftsRoute,
    tasksRoute,
    calendarRoute,
  ]);

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('Staff Directory and Detail API-connected routes', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('loads real organization staff on /staff without static seed records and creates a new member with invite', async () => {
    const fetchSpy = vi
      .spyOn(staffApi, 'fetchStaffDirectoryData')
      .mockResolvedValue(makeDirectoryData());
    const createSpy = vi.spyOn(staffApi, 'createStaffEntry').mockResolvedValue({
      staff: {
        ...sampleStaff,
        id: 'stf_2',
        displayName: 'Jordan Blake',
        workEmail: 'jordan@scace.test',
        employeeCode: 'EMP-002',
      },
      inviteStatus: 'sent',
    });

    renderStaffRoute('/staff');

    expect(await screen.findByText('Ava Chen')).toBeInTheDocument();
    expect(screen.queryByText('Elena Rostova')).not.toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Add Staff/i }));

    fireEvent.change(await screen.findByLabelText(/First Name \*/i), {
      target: { value: 'Jordan' },
    });
    fireEvent.change(screen.getByLabelText(/Last Name \*/i), {
      target: { value: 'Blake' },
    });
    fireEvent.change(screen.getByLabelText(/Work Email \*/i), {
      target: { value: 'jordan@scace.test' },
    });
    fireEvent.change(screen.getByLabelText(/Job Title/i), {
      target: { value: 'Warehouse Lead' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Staff Profile/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({
          firstName: 'Jordan',
          lastName: 'Blake',
          workEmail: 'jordan@scace.test',
          jobTitle: 'Warehouse Lead',
          locationId: 'loc_1',
          workScheduleId: 'sched_1',
          sendInvite: true,
        }),
      );
    });
  });

  it('triggers bulk member sync and renders empty/error recovery cleanly on /staff', async () => {
    vi.spyOn(staffApi, 'fetchStaffDirectoryData')
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockResolvedValueOnce(makeDirectoryData({ staff: [] }));
    const syncSpy = vi.spyOn(staffApi, 'syncOrganizationMembers').mockResolvedValue({
      totalMembers: 2,
      linkedCount: 0,
      createdCount: 2,
    });

    renderStaffRoute('/staff');

    expect(await screen.findByText('Network offline')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    expect(await screen.findByText('No staff profiles yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sync Workspace Members/i }));

    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledWith(mockSession);
    });
  });

  it('loads real staff detail, saves profile updates, and offboards staff on /staff/$staffId', async () => {
    vi.spyOn(staffApi, 'fetchStaffDetailData').mockResolvedValue(makeDetailData());
    const updateSpy = vi.spyOn(staffApi, 'updateStaffEntry').mockResolvedValue();
    const offboardSpy = vi.spyOn(staffApi, 'offboardStaffEntry').mockResolvedValue();

    renderStaffRoute('/staff/stf_1');

    expect(await screen.findByDisplayValue('Operations Director')).toBeInTheDocument();
    expect(screen.getByText('EMP-001')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Job Title/i), {
      target: { value: 'VP of Retail Operations' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        mockSession,
        'stf_1',
        expect.objectContaining({
          jobTitle: 'VP of Retail Operations',
          locationId: 'loc_1',
          departmentId: 'dept_1',
        }),
        null,
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Offboard Staff/i }));
    fireEvent.change(await screen.findByLabelText(/Offboarding Reason/i), {
      target: { value: 'End of term' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Offboarding/i }));

    await waitFor(() => {
      expect(offboardSpy).toHaveBeenCalledWith(
        mockSession,
        'stf_1',
        expect.objectContaining({
          reason: 'End of term',
        }),
      );
    });
  });
});
