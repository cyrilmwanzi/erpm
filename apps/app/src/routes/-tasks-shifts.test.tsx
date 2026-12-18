import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { format } from 'date-fns';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatIsoDate } from '@/components/ui/date-picker';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WorkspaceProvider } from '@/lib/store';
import * as workforceApi from '@/lib/workforce-ops-api';
import { StaffShiftsPage } from './shifts';
import { StaffTasksPage } from './tasks';

const mockSession = {
  user: { id: 'usr_1', name: 'Operator', email: 'op@scace.test', role: 'admin' },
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

const todayIso = formatIsoDate(new Date());

const sampleBranch = {
  id: 'loc_1',
  code: 'EWR-01',
  name: 'Newark Hub',
  type: 'Hub' as const,
  city: 'Newark',
  state: 'NJ',
  address: '10 Harbor Blvd',
  managerId: 'stf_1',
  capacityUsed: 400,
  capacityTotal: 1000,
  status: 'Operational' as const,
  zones: [],
};

const sampleStaff = {
  id: 'stf_1',
  name: 'Elena Rostova',
  role: 'Lead Receiver',
  branchId: 'loc_1',
  email: 'elena@scace.test',
  phone: '555-0190',
  status: 'Active' as const,
  avatarColor: '#2563eb',
  initials: 'ER',
  shiftWindow: 'Morning (06:00–14:00)',
  department: 'Receiving',
  twoFactorEnabled: true,
  permissions: [],
  recentActivity: [],
};

function makeTasksData(): workforceApi.TasksWorkspaceData {
  return {
    branches: [sampleBranch],
    staff: [sampleStaff],
    tasks: [
      {
        id: 'wrk_1',
        itemNumber: 'TSK-301',
        title: 'Inspect Inbound PO-8841 Merino Dye Lot',
        description: 'Verify lot count and garment labels.',
        project: 'Warehouse Ops',
        sectionLabel: 'AUDIT',
        priority: 'High',
        status: 'Overdue',
        apiStatus: 'BLOCKED',
        apiPriority: 'HIGH',
        sourceType: 'QUALITY_CHECK',
        slaBreached: true,
        estimatedMinutes: 120,
        actualMinutes: 0,
        tags: ['AUDIT'],
        startDate: todayIso,
        dueDate: todayIso,
        estimatedHours: 2,
        createdAt: todayIso,
        progress: 25,
        assigneeIds: ['stf_1'],
        branchId: 'loc_1',
        attachments: [],
        subtasks: [],
        comments: [],
      },
    ],
  };
}

function makeShiftsData(): workforceApi.ShiftsWorkspaceData {
  return {
    branches: [sampleBranch],
    staff: [sampleStaff],
    shiftWindows: [
      { id: 'tpl_1', label: 'Morning', startTime: '06:00', endTime: '14:00' },
      { id: 'tpl_2', label: 'Afternoon', startTime: '14:00', endTime: '22:00' },
    ],
    templates: [
      {
        id: 'tpl_1',
        organizationId: 'org_live',
        code: 'MORN',
        name: 'Morning',
        description: null,
        startTime: '06:00',
        endTime: '14:00',
        breakMinutes: 30,
        crossesMidnight: false,
        colorHex: null,
        locationId: 'loc_1',
        departmentId: null,
        teamId: null,
        workCenterId: null,
        requiredSkills: [],
        isActive: true,
        createdByUserId: null,
        updatedByUserId: null,
        createdAt: todayIso,
        updatedAt: todayIso,
        department: null,
        location: null,
        team: null,
        workCenter: null,
      },
      {
        id: 'tpl_2',
        organizationId: 'org_live',
        code: 'AFT',
        name: 'Afternoon',
        description: null,
        startTime: '14:00',
        endTime: '22:00',
        breakMinutes: 30,
        crossesMidnight: false,
        colorHex: null,
        locationId: 'loc_1',
        departmentId: null,
        teamId: null,
        workCenterId: null,
        requiredSkills: [],
        isActive: true,
        createdByUserId: null,
        updatedByUserId: null,
        createdAt: todayIso,
        updatedAt: todayIso,
        department: null,
        location: null,
        team: null,
        workCenter: null,
      },
    ],
    shifts: [
      {
        id: 'shf_1',
        shiftNumber: 'SHF-001',
        staffId: 'stf_1',
        staffName: 'Elena Rostova',
        branchId: 'loc_1',
        dayOfWeek: 'Mon',
        shiftWindow: 'Morning (06:00–14:00)',
        startTime: '06:00',
        endTime: '14:00',
        zone: 'Dock A',
        status: 'Confirmed',
        apiStatus: 'PUBLISHED',
        date: todayIso,
        startAt: `${todayIso}T06:00:00.000Z`,
        endAt: `${todayIso}T14:00:00.000Z`,
        title: 'Morning',
        shiftTemplateId: 'tpl_1',
      },
    ],
  };
}

function renderWithRouter(initialPath: '/tasks' | '/shifts') {
  const rootRoute = createRootRoute({
    component: () => (
      <WorkspaceProvider>
        <TooltipProvider>
          <Outlet />
        </TooltipProvider>
      </WorkspaceProvider>
    ),
  });

  const staffIndexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/staff',
    component: () => <div />,
  });

  const staffDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/staff/$staffId',
    component: () => <div />,
  });

  const calendarRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/calendar',
    component: () => <div />,
  });

  const tasksRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/tasks',
    component: StaffTasksPage,
  });

  const shiftsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/shifts',
    component: StaffShiftsPage,
  });

  const routeTree = rootRoute.addChildren([
    staffIndexRoute,
    staffDetailRoute,
    calendarRoute,
    tasksRoute,
    shiftsRoute,
  ]);

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('Tasks Kanban, Editing & Timeline UI (API-backed)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('supports switching to Kanban board, moving cards across columns, Timeline view, and editing tasks via API', async () => {
    let currentData = makeTasksData();
    vi.spyOn(workforceApi, 'fetchTasksWorkspaceData').mockImplementation(async () => currentData);
    vi.spyOn(workforceApi, 'fetchWorkItemComments').mockResolvedValue([]);
    const updateStatusSpy = vi
      .spyOn(workforceApi, 'updateWorkItemTaskStatus')
      .mockImplementation(async (_session, id, status) => {
        if (status === 'DONE') {
          currentData = {
            ...currentData,
            tasks: currentData.tasks.map((t) =>
              t.id === id ? { ...t, status: 'Completed', apiStatus: 'DONE', progress: 100 } : t,
            ),
          };
        }
        return {} as never;
      });
    const updateTaskSpy = vi
      .spyOn(workforceApi, 'updateWorkItemTask')
      .mockImplementation(async (_session, id, input) => {
        currentData = {
          ...currentData,
          tasks: currentData.tasks.map((t) =>
            t.id === id ? { ...t, title: input.title ?? t.title } : t,
          ),
        };
        return {} as never;
      });

    renderWithRouter('/tasks');

    expect(await screen.findByText('Inspect Inbound PO-8841 Merino Dye Lot')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Kanban view' }));

    const overdueCol = await screen.findByRole('region', { name: 'Overdue column' });
    const completedCol = screen.getByRole('region', { name: 'Completed column' });
    expect(overdueCol).toHaveTextContent('TSK-301');

    const card = overdueCol.querySelector('[data-kanban-card="wrk_1"]') as HTMLElement;
    expect(card).toBeTruthy();

    const dataTransferStore: Record<string, string> = {};
    const mockDataTransfer = {
      setData: (k: string, v: string) => {
        dataTransferStore[k] = v;
      },
      getData: (k: string) => dataTransferStore[k] ?? '',
      effectAllowed: 'move',
      dropEffect: 'move',
    };

    fireEvent.dragStart(card, { dataTransfer: mockDataTransfer });
    fireEvent.dragOver(completedCol, { dataTransfer: mockDataTransfer });
    fireEvent.drop(completedCol, { dataTransfer: mockDataTransfer });

    await waitFor(() => {
      expect(updateStatusSpy).toHaveBeenCalledWith(mockSession, 'wrk_1', 'DONE', 'org_live');
      expect(completedCol).toHaveTextContent('TSK-301');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Timeline view' }));
    expect(await screen.findByText('Task & Owner')).toBeInTheDocument();
    expect(screen.getByText(`Today: ${format(new Date(), 'MMM d')}`)).toBeInTheDocument();

    const taskBtns = screen.getAllByRole('button', {
      name: /Inspect Inbound PO-8841 Merino Dye Lot/i,
    });
    fireEvent.click(taskBtns[0]);

    const editBtn = await screen.findByRole('button', { name: /Edit Task/i });
    fireEvent.click(editBtn);

    const titleInput = screen.getByDisplayValue(/Inspect Inbound PO-8841 Merino Dye Lot/i);
    fireEvent.change(titleInput, {
      target: { value: 'Inspect Inbound PO-8841 Merino Dye Lot (Urgent)' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Task Changes' }));

    await waitFor(() => {
      expect(updateTaskSpy).toHaveBeenCalled();
      expect(
        screen.getAllByText('Inspect Inbound PO-8841 Merino Dye Lot (Urgent)').length,
      ).toBeGreaterThan(0);
    });
  });
});

describe('Shifts Custom Time Periods & Timeline UI (API-backed)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('supports Timeline View, 24-Hour Shift Timeline, and Shift Templates customization via API', async () => {
    const data = makeShiftsData();
    vi.spyOn(workforceApi, 'fetchShiftsWorkspaceData').mockResolvedValue(data);
    const updateTplSpy = vi
      .spyOn(workforceApi, 'updateShiftTemplateRecord')
      .mockResolvedValue({} as never);
    const createTplSpy = vi
      .spyOn(workforceApi, 'createShiftTemplateRecord')
      .mockResolvedValue({} as never);

    renderWithRouter('/shifts');

    expect(await screen.findByText('7 days')).toBeInTheDocument();
    expect(await screen.findByText('Elena Rostova')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Timeline View' }));
    expect(await screen.findByText('Staff Member & Load')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '24-Hour Shift Timeline' }));
    expect(await screen.findByText('Active Headcount / Hr')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Shift Windows/i }));
    expect(await screen.findByText('Customize Shift Templates')).toBeInTheDocument();

    const newWinInput = screen.getByPlaceholderText(/Midday Peak or Receiving Prep/i);
    fireEvent.change(newWinInput, { target: { value: 'Midday Peak' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Window Template/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Shift Templates' }));

    await waitFor(() => {
      expect(updateTplSpy).toHaveBeenCalledTimes(2);
      expect(createTplSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({ name: 'Midday Peak' }),
        'org_live',
      );
      expect(screen.queryByText('Customize Shift Templates')).not.toBeInTheDocument();
    });
  });
});
