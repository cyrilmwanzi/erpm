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
import { SupplierDetailPage } from './$supplierId';

function renderSupplierDetail(supplierId = 'SUP-014') {
  const rootRoute = createRootRoute({
    component: () => (
      <WorkspaceProvider>
        <TooltipProvider>
          <Outlet />
        </TooltipProvider>
      </WorkspaceProvider>
    ),
  });

  const suppliersIndexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/suppliers',
    component: () => <div />,
  });

  const supplierDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/suppliers/$supplierId',
    component: SupplierDetailPage,
  });

  const branchDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/branches/$branchId',
    component: () => <div />,
  });

  const poNewRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/purchase-orders/new',
    component: () => <div />,
  });

  const poDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/purchase-orders/$poId',
    component: () => <div />,
  });

  const itemDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/items/$itemId',
    component: () => <div />,
  });

  const routeTree = rootRoute.addChildren([
    suppliersIndexRoute,
    supplierDetailRoute,
    branchDetailRoute,
    poNewRoute,
    poDetailRoute,
    itemDetailRoute,
  ]);

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [`/suppliers/${supplierId}`] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('SupplierDetailPage extended procurement & vendor hub features', () => {
  it('renders SLA scorecard, creates a quick restock PO, updates SKU cost, manages contacts, documents, and QBR notes', async () => {
    localStorage.clear();
    renderSupplierDetail('SUP-014');

    // Header & Overview SLA tab
    expect(await screen.findByText('Apex Textile Group')).toBeInTheDocument();
    expect(screen.getByText('Vendor SLA & Quality Scorecard')).toBeInTheDocument();
    expect(screen.getByText('Purchase Allocation by Branch')).toBeInTheDocument();

    // Quick Restock PO creation
    fireEvent.click(screen.getByRole('button', { name: /Quick Restock/i }));
    expect(await screen.findByText('Draft Restock Purchase Order')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Issue Purchase Order' }));

    await waitFor(() => {
      expect(screen.queryByText('Draft Restock Purchase Order')).not.toBeInTheDocument();
    });

    // Supplied SKUs -> Edit Cost
    fireEvent.click(screen.getByRole('tab', { name: /Supplied SKUs/i }));
    const editCostButtons = await screen.findAllByRole('button', { name: 'Edit Cost' });
    fireEvent.click(editCostButtons[0]);

    const costInput = await screen.findByLabelText(/Unit Cost Basis/i);
    fireEvent.change(costInput, { target: { value: '62' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update SKU' }));

    await waitFor(() => {
      expect(screen.getByText('$62')).toBeInTheDocument();
    });

    // Contacts -> Add Contact and set Primary
    fireEvent.click(screen.getByRole('tab', { name: /Contacts/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Add Contact/i }));

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Claire Moreau' } });
    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'claire@apextextile.co' },
    });
    const submitAddContact = screen.getAllByRole('button', { name: 'Add Contact' }).at(-1);
    expect(submitAddContact).toBeTruthy();
    if (submitAddContact) fireEvent.click(submitAddContact);

    expect(await screen.findByText('Claire Moreau')).toBeInTheDocument();

    // Compliance & Docs -> Add Document
    fireEvent.click(screen.getByRole('tab', { name: /Compliance & Docs/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Add Document/i }));
    fireEvent.change(screen.getByLabelText(/Document Title/i), {
      target: { value: '2027 General Liability COI' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Document' }));
    expect(await screen.findByText('2027 General Liability COI')).toBeInTheDocument();

    // Notes & Audit -> Log QBR Note
    fireEvent.click(screen.getByRole('tab', { name: /Notes & Audit/i }));
    const noteBox = await screen.findByPlaceholderText(/Record SLA review notes/i);
    fireEvent.change(noteBox, {
      target: { value: 'Negotiated 3% rebate above $250k annual volume.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Vendor Note/i }));
    expect(
      await screen.findByText('Negotiated 3% rebate above $250k annual volume.'),
    ).toBeInTheDocument();
  });
});
