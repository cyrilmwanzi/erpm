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
import * as inventoryApi from '@/lib/inventory-api';
import { WorkspaceProvider } from '@/lib/store';
import { ThemeProvider } from '@/lib/theme';
import type { Branch, CatalogItem } from '@/types/erp';
import { StockTransfersPage } from './transfers';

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

const branchA: Branch = {
  id: 'loc_1',
  code: 'EWR-01',
  name: 'Newark Hub',
  type: 'Hub',
  city: 'Newark',
  state: 'NJ',
  address: '100 Port St',
  managerId: '',
  capacityUsed: 0,
  capacityTotal: 5000,
  status: 'Operational',
  zones: [],
};

const branchB: Branch = {
  id: 'loc_2',
  code: 'SOHO-01',
  name: 'SoHo Flagship',
  type: 'Retail',
  city: 'New York',
  state: 'NY',
  address: '100 Mercer St',
  managerId: '',
  capacityUsed: 0,
  capacityTotal: 1500,
  status: 'Operational',
  zones: [],
};

const item1: CatalogItem = {
  id: 'itm_1',
  sku: 'COAT-001',
  name: 'Cashmere Overcoat',
  type: 'physical',
  variantKind: 'STANDARD',
  category: 'Apparel',
  unit: 'unit',
  costBasis: 120,
  unitPrice: 340,
  reorderPoint: 10,
  supplierId: 'sup_1',
  status: 'Active',
  description: 'Overcoat',
  stockByBranch: { loc_1: 100, loc_2: 10 },
  variants: [],
  pricingTiers: [],
};

const item2: CatalogItem = {
  id: 'itm_2',
  sku: 'BOOT-002',
  name: 'Chelsea Boot',
  type: 'physical',
  variantKind: 'STANDARD',
  category: 'Footwear',
  unit: 'pair',
  costBasis: 90,
  unitPrice: 260,
  reorderPoint: 12,
  supplierId: 'sup_1',
  status: 'Active',
  description: 'Leather boot',
  stockByBranch: { loc_1: 80, loc_2: 5 },
  variants: [],
  pricingTiers: [],
};

const makeTransfer = (
  overrides?: Partial<inventoryApi.ApiTransferRecord>,
): inventoryApi.ApiTransferRecord => ({
  id: 'trf_1',
  organizationId: 'org_live',
  transferNumber: 'TRF-2026-0001',
  transferRequestId: null,
  fromLocationId: 'loc_1',
  toLocationId: 'loc_2',
  status: 'DRAFT',
  priority: 'NORMAL',
  isStockReserved: true,
  reservedAt: null,
  closedAt: null,
  notes: 'Initial rebalance',
  packingNotes: null,
  carrierName: null,
  vehicleNumber: null,
  trackingNumber: null,
  sealNumber: null,
  packageCount: null,
  totalWeightKg: null,
  dispatchedAt: null,
  receivedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  createdByUserId: 'usr_1',
  dispatchedByUserId: null,
  receivedByUserId: null,
  cancelledByUserId: null,
  createdAt: '2026-12-12T10:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z',
  fromLocation: { id: 'loc_1', code: 'EWR-01', name: 'Newark Hub', type: 'WAREHOUSE' },
  toLocation: { id: 'loc_2', code: 'SOHO-01', name: 'SoHo Flagship', type: 'RETAIL_STORE' },
  transferRequest: null,
  lines: [
    {
      id: 'tline_1',
      organizationId: 'org_live',
      stockTransferId: 'trf_1',
      itemId: 'itm_1',
      quantity: 30,
      requestedQty: 30,
      approvedQty: 30,
      reservedQty: 30,
      dispatchedQty: 0,
      receivedQty: 0,
      damagedOrLostQty: 0,
      varianceReason: 'NONE',
      varianceNotes: null,
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
      item: {
        id: 'itm_1',
        sku: 'COAT-001',
        name: 'Cashmere Overcoat',
        unitOfMeasure: 'unit',
      },
    },
    {
      id: 'tline_2',
      organizationId: 'org_live',
      stockTransferId: 'trf_1',
      itemId: 'itm_2',
      quantity: 15,
      requestedQty: 15,
      approvedQty: 15,
      reservedQty: 15,
      dispatchedQty: 0,
      receivedQty: 0,
      damagedOrLostQty: 0,
      varianceReason: 'NONE',
      varianceNotes: null,
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
      item: {
        id: 'itm_2',
        sku: 'BOOT-002',
        name: 'Chelsea Boot',
        unitOfMeasure: 'pair',
      },
    },
  ],
  ...overrides,
});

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

describe('API-connected Stock Transfers Hub', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('supports adding/removing multiple SKU lines, creates API transfer, dispatches, and downloads packing list', async () => {
    const initialList: inventoryApi.ApiTransferRecord[] = [];
    const createdTransfer = makeTransfer();
    const dispatchedTransfer = makeTransfer({
      status: 'IN_TRANSIT',
      dispatchedAt: '2026-12-12T11:00:00.000Z',
      lines: createdTransfer.lines.map((l) => ({ ...l, dispatchedQty: l.approvedQty })),
    });

    const fetchSpy = vi
      .spyOn(inventoryApi, 'fetchTransfersHubData')
      .mockResolvedValueOnce({
        transfers: initialList,
        branches: [branchA, branchB],
        items: [item1, item2],
        balances: [
          {
            itemId: 'itm_1',
            locationId: 'loc_1',
            onHandQty: 100,
            reservedQty: 0,
            availableQty: 100,
            updatedAt: '2026-12-12T10:00:00.000Z',
          },
          {
            itemId: 'itm_2',
            locationId: 'loc_1',
            onHandQty: 80,
            reservedQty: 0,
            availableQty: 80,
            updatedAt: '2026-12-12T10:00:00.000Z',
          },
        ],
        currency: 'USD',
      })
      .mockResolvedValueOnce({
        transfers: [createdTransfer],
        branches: [branchA, branchB],
        items: [item1, item2],
        balances: [],
        currency: 'USD',
      })
      .mockResolvedValue({
        transfers: [dispatchedTransfer],
        branches: [branchA, branchB],
        items: [item1, item2],
        balances: [],
        currency: 'USD',
      });

    const createSpy = vi
      .spyOn(inventoryApi, 'createStockTransfer')
      .mockResolvedValue(createdTransfer);
    const dispatchSpy = vi
      .spyOn(inventoryApi, 'dispatchStockTransfer')
      .mockResolvedValue(dispatchedTransfer);
    const downloadSpy = vi
      .spyOn(inventoryApi, 'downloadTransferPackingListFile')
      .mockResolvedValue('TRF-2026-0001.pdf');

    renderTransfersWithToaster();

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalled();
    });

    const newBtn = await screen.findByRole('button', { name: /New Transfer/i });
    await waitFor(() => expect(newBtn).toBeEnabled());
    fireEvent.click(newBtn);

    expect(await screen.findByText('Create Transfer Sheet')).toBeInTheDocument();
    expect(screen.getByText('1 item')).toBeInTheDocument();

    // Add two more item lines (total 3), then remove the 3rd line
    const addItemBtn = screen.getByRole('button', { name: /Add Item/i });
    fireEvent.click(addItemBtn);
    fireEvent.click(addItemBtn);
    expect(screen.getByText(/3 items/)).toBeInTheDocument();

    const removeThirdBtn = screen.getByRole('button', { name: 'Remove item line 3' });
    fireEvent.click(removeThirdBtn);
    expect(screen.getByText(/2 items/)).toBeInTheDocument();

    // Set quantities on line 1 (30) and line 2 (15) -> total 45 units
    const qtyInputs = screen.getAllByLabelText('Quantity');
    expect(qtyInputs).toHaveLength(2);
    fireEvent.change(qtyInputs[0], { target: { value: '30' } });
    fireEvent.change(qtyInputs[1], { target: { value: '15' } });
    expect(screen.getByText('45')).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: /^Create Transfer$/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({
          fromLocationId: 'loc_1',
          toLocationId: 'loc_2',
          lines: [
            { itemId: 'itm_1', quantity: 30 },
            { itemId: 'itm_2', quantity: 15 },
          ],
        }),
      );
    });

    expect(await screen.findByText('45 units')).toBeInTheDocument();
    expect(screen.getByText(/Created transfer TRF-2026-0001/i)).toBeInTheDocument();

    // Dispatch draft transfer
    fireEvent.click(screen.getByRole('button', { name: /Dispatch/i }));
    await waitFor(() => {
      expect(dispatchSpy).toHaveBeenCalledWith(mockSession, 'trf_1', expect.any(Object));
      expect(screen.getByText(/Dispatched transfer TRF-2026-0001/i)).toBeInTheDocument();
    });

    // Download packing list PDF
    fireEvent.click(
      screen.getByRole('button', { name: 'Download packing list PDF for TRF-2026-0001' }),
    );
    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith(mockSession, 'trf_1', 'pdf', 'TRF-2026-0001');
    });
  });

  it('swaps origin and destination branches cleanly in the Create Transfer Sheet', async () => {
    vi.spyOn(inventoryApi, 'fetchTransfersHubData').mockResolvedValue({
      transfers: [],
      branches: [branchA, branchB],
      items: [item1, item2],
      balances: [],
      currency: 'USD',
    });

    renderTransfersWithToaster();

    const newBtn = await screen.findByRole('button', { name: /New Transfer/i });
    await waitFor(() => expect(newBtn).toBeEnabled());
    fireEvent.click(newBtn);

    const swapBtn = await screen.findByRole('button', {
      name: 'Swap origin and destination branches',
    });
    fireEvent.click(swapBtn);

    const submitBtn = screen.getByRole('button', { name: /^Create Transfer$/i });
    expect(submitBtn).toBeEnabled();
  });
});
