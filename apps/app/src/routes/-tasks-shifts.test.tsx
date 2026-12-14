import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WorkspaceProvider } from '@/lib/store';
import { StaffShiftsPage } from './shifts';
import { StaffTasksPage } from './tasks';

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
    tasksRoute,
    shiftsRoute,
  ]);

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('Tasks Kanban, Editing & Timeline UI', () => {
  it('supports switching to Kanban board, moving cards across columns, Timeline view, and editing tasks', async () => {
    localStorage.clear();
    renderWithRouter('/tasks');

    // Switch to Board (Kanban) view
    const boardBtn = await screen.findByRole('button', { name: 'Kanban view' });
    fireEvent.click(boardBtn);

    const overdueCol = await screen.findByRole('region', { name: 'Overdue column' });
    const completedCol = screen.getByRole('region', { name: 'Completed column' });
    expect(overdueCol).toHaveTextContent('TSK-301');

    // Drag and drop TSK-301 from Overdue column into Completed column
    const card301 = overdueCol.querySelector('[data-kanban-card="TSK-301"]') as HTMLElement;
    expect(card301).toBeTruthy();

    const dataTransferStore: Record<string, string> = {};
    const mockDataTransfer = {
      setData: (k: string, v: string) => {
        dataTransferStore[k] = v;
      },
      getData: (k: string) => dataTransferStore[k] ?? '',
      effectAllowed: 'move',
      dropEffect: 'move',
    };

    fireEvent.dragStart(card301, { dataTransfer: mockDataTransfer });
    fireEvent.dragOver(completedCol, { dataTransfer: mockDataTransfer });
    fireEvent.drop(completedCol, { dataTransfer: mockDataTransfer });

    await waitFor(() => {
      expect(completedCol).toHaveTextContent('TSK-301');
    });

    // Switch to Timeline view
    fireEvent.click(screen.getByRole('button', { name: 'Timeline view' }));
    expect(await screen.findByText('Task & Owner')).toBeInTheDocument();
    expect(screen.getByText('Today: Dec 13')).toBeInTheDocument();

    // Open TSK-301 inspector from timeline row and edit its title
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
      expect(
        screen.getAllByText('Inspect Inbound PO-8841 Merino Dye Lot (Urgent)').length,
      ).toBeGreaterThan(0);
    });
  });
});

describe('Shifts Custom Time Periods & Timeline UI', () => {
  it('supports switching custom schedule periods, Timeline View (Multi-Day + 24-Hour), and Shift Windows sheet', async () => {
    localStorage.clear();
    renderWithRouter('/shifts');

    // Default 7 days -> change end date via DatePicker to Dec 18, 2026 (12 days custom period)
    expect(await screen.findByText('7 days')).toBeInTheDocument();
    const endDatePicker = screen.getByRole('button', { name: 'Schedule period end date' });
    fireEvent.click(endDatePicker);
    const day18 = await screen.findByRole('button', { name: /December 18th, 2026/i });
    fireEvent.click(day18);

    await waitFor(() => {
      expect(screen.getByText('12 days')).toBeInTheDocument();
    });

    // Switch to Timeline View
    fireEvent.click(screen.getByRole('button', { name: 'Timeline View' }));
    expect(await screen.findByText('Staff Member & Load')).toBeInTheDocument();

    // Switch to 24-Hour Shift Timeline
    fireEvent.click(screen.getByRole('button', { name: '24-Hour Shift Timeline' }));
    expect(await screen.findByText('Active Headcount / Hr')).toBeInTheDocument();

    // Open Shift Windows customization drawer and add a custom shift period
    fireEvent.click(screen.getByRole('button', { name: /Shift Windows/i }));
    expect(await screen.findByText('Customize Shift Time Periods')).toBeInTheDocument();
    const newWinInput = screen.getByPlaceholderText(/Midday Peak or Receiving Prep/i);
    fireEvent.change(newWinInput, { target: { value: 'Midday Peak' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Window Template/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Shift Windows' }));

    await waitFor(() => {
      expect(screen.queryByText('Customize Shift Time Periods')).not.toBeInTheDocument();
    });
  });
});
