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
  BranchDetailData,
  BranchesDirectoryData,
  BranchListSummaryRow,
  ErpBranchRecord,
} from '@/lib/branches-api';
import * as branchesApi from '@/lib/branches-api';
import { ThemeProvider } from '@/lib/theme';
import { BranchDetailPage } from './branches/$branchId';
import { BranchesPage } from './branches/index';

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

function makeBranch(overrides: Partial<ErpBranchRecord> = {}): ErpBranchRecord {
  return {
    id: 'loc_1',
    organizationId: 'org_live',
    code: 'EWR-01',
    name: 'Newark Distribution Hub',
    apiType: 'WAREHOUSE',
    type: 'Hub',
    apiStatus: 'ACTIVE',
    status: 'Operational',
    isDefault: true,
    addressLine1: '10 Dock Rd',
    addressLine2: '',
    city: 'Newark',
    state: 'NJ',
    postalCode: '07102',
    country: 'US',
    timezone: 'America/New_York',
    phone: '+1 201 555 0100',
    email: 'ewr@scace.test',
    managerStaffId: 'stf_1',
    capacityTotal: 8000,
    operatingHours: 'Mon–Sat, 06:00–20:00 EST',
    defaultReceivingZone: 'ZONE-01',
    capacityAlertThreshold: 90,
    allowInterBranchTransfers: true,
    autoLowStockAlerts: true,
    zones: [
      {
        id: 'zn_1',
        code: 'ZONE-01',
        name: 'Apparel Racking A',
        temperature: '20°C',
        racks: 32,
        binRange: 'ZONE-01-01 → ZONE-01-32',
        utilizationPct: 60,
        status: 'Operational',
      },
    ],
    notes: '',
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    rawMetadata: null,
    ...overrides,
  };
}

function makeDirectoryRow(overrides: Partial<BranchListSummaryRow> = {}): BranchListSummaryRow {
  return {
    ...makeBranch(),
    storedSkuCount: 2,
    totalUnits: 320,
    reservedUnits: 20,
    availableUnits: 300,
    utilizationPct: 4,
    inventoryValueCents: 1850000,
    ...overrides,
  };
}

function makeBranchDetail(overrides: Partial<BranchDetailData> = {}): BranchDetailData {
  const branch = makeBranch(overrides.branch);
  return {
    branch,
    allBranches: [branch],
    defaultCurrency: 'USD',
    balances: [],
    inventoryRows: [
      {
        itemId: 'itm_1',
        sku: 'COAT-001',
        name: 'Cashmere Overcoat',
        category: 'Apparel',
        unit: 'unit',
        type: 'SELLABLE',
        itemStatus: 'ACTIVE',
        onHandQty: 42,
        reservedQty: 4,
        availableQty: 38,
        reorderPoint: 15,
        costPriceCents: 12000,
        salePriceCents: 34000,
        currency: 'USD',
        stockValueCents: 504000,
        updatedAt: '2026-02-12T00:00:00.000Z',
      },
    ],
    totalUnitsStored: 42,
    reservedUnitsStored: 4,
    availableUnitsStored: 38,
    storedSkuCount: 1,
    lowStockCount: 0,
    inventoryValueCents: 504000,
    utilizationPct: 1,
    assignedStaff: [
      {
        id: 'stf_1',
        employeeCode: 'EMP-01',
        displayName: 'Jordan Blake',
        initials: 'JB',
        avatarColor: '#4F46E5',
        workEmail: 'jordan@scace.test',
        phone: null,
        jobTitle: 'Warehouse Lead',
        departmentName: 'Logistics',
        apiStatus: 'ACTIVE',
        statusLabel: 'Active',
        employmentType: 'FULL_TIME',
        employmentLabel: 'Full-Time',
        locationId: 'loc_1',
        scope: 'Primary',
        zones: 'All Active Zones',
        branchAssignments: [{ branchId: 'loc_1', zones: 'All Active Zones', scope: 'Primary' }],
        rawMetadata: null,
      },
    ],
    unassignedStaff: [
      {
        id: 'stf_2',
        employeeCode: 'EMP-02',
        displayName: 'Elena Rostova',
        initials: 'ER',
        avatarColor: '#0D9488',
        workEmail: 'elena@scace.test',
        phone: null,
        jobTitle: 'Operations Specialist',
        departmentName: 'Operations',
        apiStatus: 'ACTIVE',
        statusLabel: 'Active',
        employmentType: 'FULL_TIME',
        employmentLabel: 'Full-Time',
        locationId: 'loc_2',
        scope: 'Primary',
        zones: 'All Active Zones',
        branchAssignments: [{ branchId: 'loc_2', zones: 'All Active Zones', scope: 'Primary' }],
        rawMetadata: null,
      },
    ],
    inboundPurchaseOrders: [
      {
        id: 'po_1',
        poNumber: 'PO-2026-0042',
        supplierId: 'sup_1',
        supplierName: 'Atelier Textiles',
        supplierCode: 'SUP-01',
        status: 'SUBMITTED',
        statusLabel: 'Submitted',
        currency: 'USD',
        totalCents: 240000,
        expectedAt: '2026-03-01T00:00:00.000Z',
        createdAt: '2026-02-10T00:00:00.000Z',
      },
    ],
    transfers: [
      {
        id: 'tr_1',
        transferNumber: 'TR-2026-009',
        direction: 'OUTBOUND',
        fromLocationId: 'loc_1',
        fromLocationCode: 'EWR-01',
        fromLocationName: 'Newark Distribution Hub',
        toLocationId: 'loc_2',
        toLocationCode: 'SOHO-01',
        toLocationName: 'SoHo Flagship',
        status: 'IN_TRANSIT',
        priority: 'URGENT',
        totalRequestedQty: 10,
        totalDispatchedQty: 10,
        totalReceivedQty: 0,
        createdAt: '2026-02-12T00:00:00.000Z',
      },
    ],
    auditLogs: [],
    ...overrides,
  };
}

function renderBranchesRoute(initialEntry: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <TooltipProvider>
          <Outlet />
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    ),
  });

  const branchesIndexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/branches',
    component: BranchesPage,
  });

  const branchDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/branches/$branchId',
    component: BranchDetailPage,
  });

  const stubRoutes = [
    '/inventory',
    '/items/$itemId',
    '/staff/$staffId',
    '/suppliers/$supplierId',
    '/purchase-orders/$poId',
    '/purchase-orders/new',
    '/manifests/$manifestId',
    '/reception',
    '/transfers',
  ].map((path) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path,
      component: () => <div>Stub {path}</div>,
    }),
  );

  const router = createRouter({
    routeTree: rootRoute.addChildren([branchesIndexRoute, branchDetailRoute, ...stubRoutes]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('Branches & Branch Detail live API routes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders live branches directory, filters, and creates a new branch via API', async () => {
    const dirData: BranchesDirectoryData = {
      branches: [
        makeDirectoryRow(),
        makeDirectoryRow({
          id: 'loc_2',
          code: 'SOHO-01',
          name: 'SoHo Flagship',
          apiType: 'RETAIL_STORE',
          type: 'Flagship',
          isDefault: false,
          totalUnits: 90,
          capacityTotal: 1800,
          utilizationPct: 5,
        }),
      ],
      defaultCurrency: 'USD',
      totalUnitsAcrossNetwork: 410,
      totalSkuPositions: 4,
      activeCount: 2,
      inactiveCount: 0,
      archivedCount: 0,
    };

    const fetchSpy = vi.spyOn(branchesApi, 'fetchBranchesDirectoryData').mockResolvedValue(dirData);
    const createSpy = vi
      .spyOn(branchesApi, 'createBranchLocation')
      .mockResolvedValue(makeBranch({ id: 'loc_3', code: 'BOS-01', name: 'Back Bay Studio' }));
    const archiveSpy = vi
      .spyOn(branchesApi, 'archiveBranchLocation')
      .mockResolvedValue(makeBranch({ id: 'loc_2', apiStatus: 'ARCHIVED', status: 'Archived' }));

    renderBranchesRoute('/branches');

    expect(await screen.findByText('Newark Distribution Hub')).toBeInTheDocument();
    expect(screen.getByText('SoHo Flagship')).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith(mockSession);

    fireEvent.change(screen.getByLabelText('Search locations'), { target: { value: 'SoHo' } });
    expect(screen.queryByText('Newark Distribution Hub')).not.toBeInTheDocument();
    expect(screen.getByText('SoHo Flagship')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search locations'), { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: 'Archive SOHO-01' }));
    await waitFor(() => {
      expect(archiveSpy).toHaveBeenCalledWith(mockSession, 'loc_2');
    });

    fireEvent.click(screen.getByRole('button', { name: /Add Branch/i }));
    fireEvent.change(await screen.findByLabelText(/Branch Code \*/i), {
      target: { value: 'BOS-01' },
    });
    fireEvent.change(screen.getByLabelText(/Location Name \*/i), {
      target: { value: 'Back Bay Studio' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Branch' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({
          code: 'BOS-01',
          name: 'Back Bay Studio',
        }),
      );
    });
  });

  it('renders branch detail not-found state when API returns null', async () => {
    vi.spyOn(branchesApi, 'fetchBranchDetailData').mockResolvedValue(null);

    renderBranchesRoute('/branches/MISSING-LOC');

    expect(await screen.findByText(/Branch "MISSING-LOC" was not found/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Back to Branches/i })).toBeInTheDocument();
  });

  it('supports zones CRUD, inventory, inbound/transfers, staff assignment, and settings updates on branch detail', async () => {
    const detail = makeBranchDetail();
    const fetchSpy = vi.spyOn(branchesApi, 'fetchBranchDetailData').mockResolvedValue(detail);
    const upsertZoneSpy = vi
      .spyOn(branchesApi, 'upsertBranchZone')
      .mockResolvedValue(detail.branch);
    const deleteZoneSpy = vi
      .spyOn(branchesApi, 'deleteBranchZone')
      .mockResolvedValue(detail.branch);
    const assignStaffSpy = vi
      .spyOn(branchesApi, 'assignStaffToBranch')
      .mockResolvedValue(undefined);
    const unassignStaffSpy = vi
      .spyOn(branchesApi, 'unassignStaffFromBranch')
      .mockResolvedValue(undefined);
    const updateBranchSpy = vi
      .spyOn(branchesApi, 'updateBranchLocation')
      .mockResolvedValue(detail.branch);

    renderBranchesRoute('/branches/loc_1');

    expect(
      await screen.findByRole('heading', { name: 'Newark Distribution Hub', level: 1 }),
    ).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith(mockSession, 'loc_1');
    expect(screen.getByText('Apparel Racking A')).toBeInTheDocument();

    // Add storage zone
    fireEvent.click(screen.getByRole('button', { name: /Add Storage Zone/i }));
    fireEvent.change(await screen.findByLabelText(/Zone Code \*/i), {
      target: { value: 'ZONE-02' },
    });
    fireEvent.change(screen.getByLabelText(/Zone Name \*/i), {
      target: { value: 'Inbound Dock Staging' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Zone' }));

    await waitFor(() => {
      expect(upsertZoneSpy).toHaveBeenCalledWith(
        mockSession,
        detail.branch,
        expect.objectContaining({
          code: 'ZONE-02',
          name: 'Inbound Dock Staging',
        }),
      );
    });

    // Delete existing zone
    fireEvent.click(screen.getByRole('button', { name: 'Remove zone ZONE-01' }));
    await waitFor(() => {
      expect(deleteZoneSpy).toHaveBeenCalledWith(mockSession, detail.branch, 'zn_1');
    });

    // Inventory tab
    fireEvent.click(screen.getByRole('tab', { name: /Branch Inventory/i }));
    expect(await screen.findByText('COAT-001')).toBeInTheDocument();
    expect(screen.getByText('Cashmere Overcoat')).toBeInTheDocument();

    // Inbound & Transfers tab
    fireEvent.click(screen.getByRole('tab', { name: /Inbound & Transfers/i }));
    expect(await screen.findByText('PO-2026-0042')).toBeInTheDocument();
    expect(screen.getByText('TR-2026-009')).toBeInTheDocument();

    // Staff & Permissions tab
    fireEvent.click(screen.getByRole('tab', { name: /Staff & Permissions/i }));
    expect(await screen.findByText('jordan@scace.test')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Assign Staff/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Assign to Branch' }));
    await waitFor(() => {
      expect(assignStaffSpy).toHaveBeenCalledWith(
        mockSession,
        'loc_1',
        expect.objectContaining({ id: 'stf_2' }),
        expect.objectContaining({ scope: 'Secondary' }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove Jordan Blake from EWR-01' }));
    await waitFor(() => {
      expect(unassignStaffSpy).toHaveBeenCalledWith(
        mockSession,
        'loc_1',
        expect.objectContaining({ id: 'stf_1' }),
      );
    });

    // Branch Settings tab
    fireEvent.click(screen.getByRole('tab', { name: /Branch Settings/i }));
    const nameInput = await screen.findByLabelText(/Branch Name \*/i);
    fireEvent.change(nameInput, { target: { value: 'Newark Flagship Hub' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Branch Settings' }));

    await waitFor(() => {
      expect(updateBranchSpy).toHaveBeenCalledWith(
        mockSession,
        detail.branch,
        expect.objectContaining({
          name: 'Newark Flagship Hub',
        }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Maintenance Mode' }));
    await waitFor(() => {
      expect(updateBranchSpy).toHaveBeenCalledWith(
        mockSession,
        detail.branch,
        expect.objectContaining({ status: 'INACTIVE' }),
      );
    });
  });
});
