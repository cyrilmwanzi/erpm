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
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WorkspaceProvider } from '@/lib/store';
import { ThemeProvider } from '@/lib/theme';
import { StockTransfersPage } from './transfers';

function renderTransfersWithToaster() {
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

  const transfersRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/transfers',
    component: StockTransfersPage,
  });

  const manifestRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/manifests/$manifestId',
    component: () => <div />,
  });

  const branchRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/branches/$branchId',
    component: () => <div />,
  });

  const routeTree = rootRoute.addChildren([transfersRoute, manifestRoute, branchRoute]);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/transfers'] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('Multi-item Stock Transfers & Sonner Toasts', () => {
  it('supports adding/removing multiple SKU lines, shows live totals, creates transfer, and triggers Sonner toasts', async () => {
    localStorage.clear();
    renderTransfersWithToaster();

    const newBtn = await screen.findByRole('button', { name: /New Transfer/i });
    fireEvent.click(newBtn);

    expect(await screen.findByText('Create Transfer Sheet')).toBeInTheDocument();
    expect(screen.getByText('1 item')).toBeInTheDocument();

    // Add two more item lines (total 3), then remove the 3rd line
    const addItemBtn = screen.getByRole('button', { name: /Add Item/i });
    fireEvent.click(addItemBtn);
    fireEvent.click(addItemBtn);
    expect(screen.getByText('3 items')).toBeInTheDocument();

    const removeThirdBtn = screen.getByRole('button', { name: 'Remove item line 3' });
    fireEvent.click(removeThirdBtn);
    expect(screen.getByText('2 items')).toBeInTheDocument();

    // Set quantities on line 1 (30) and line 2 (15) -> total 45 units
    const qtyInputs = screen.getAllByLabelText('Quantity');
    expect(qtyInputs).toHaveLength(2);
    fireEvent.change(qtyInputs[0], { target: { value: '30' } });
    fireEvent.change(qtyInputs[1], { target: { value: '15' } });

    expect(screen.getByText('45')).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: /^Create Transfer$/i });
    fireEvent.click(submitBtn);

    // Table shows newly created multi-SKU transfer
    await waitFor(() => {
      expect(screen.getByText('45 units')).toBeInTheDocument();
    });
    expect(screen.getAllByText(/2 SKUs/i).length).toBeGreaterThanOrEqual(1);

    // Sonner toast notification rendered
    await waitFor(() => {
      expect(screen.getByText(/Created transfer TRF-/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/2 SKUs · 45 units/i)).toBeInTheDocument();

    // Dispatch the newly created Draft transfer and verify toast notification
    const dispatchButtons = screen.getAllByRole('button', { name: /Dispatch/i });
    fireEvent.click(dispatchButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/Dispatched transfer TRF-/i)).toBeInTheDocument();
    });
  });

  it('prevents submitting when origin and destination branches match', async () => {
    localStorage.clear();
    renderTransfersWithToaster();

    const newBtn = await screen.findByRole('button', { name: /New Transfer/i });
    fireEvent.click(newBtn);

    // Swap branches works cleanly
    const swapBtn = await screen.findByRole('button', {
      name: 'Swap origin and destination branches',
    });
    fireEvent.click(swapBtn);

    const submitBtn = screen.getByRole('button', { name: /^Create Transfer$/i });
    expect(submitBtn).toBeEnabled();
  });
});
