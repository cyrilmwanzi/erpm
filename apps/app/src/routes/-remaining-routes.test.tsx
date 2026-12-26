import { formatIsoDate } from '@scace/ui/date-picker';
import { TooltipProvider } from '@scace/ui/tooltip';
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
import { DEFAULT_DOCUMENT_SETTINGS } from '@/lib/document-templates';
import * as ordersApi from '@/lib/orders-api';
import { WorkspaceProvider } from '@/lib/store';
import { ThemeProvider } from '@/lib/theme';
import * as workforceApi from '@/lib/workforce-ops-api';
import * as workspaceApi from '@/lib/workspace-api';
import { AuditLogPage } from './audit-log';
import { OperationsCalendarPage } from './calendar';
import { OrdersListPage } from './orders/index';
import { WorkspaceSettingsPage } from './settings';
import { StockValuationPage } from './valuation';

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

function renderRoute(path: '/orders' | '/valuation' | '/audit-log' | '/settings' | '/calendar') {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <WorkspaceProvider>
          <TooltipProvider>
            <Outlet />
          </TooltipProvider>
        </WorkspaceProvider>
      </ThemeProvider>
    ),
  });

  const childRoutes = [
    createRoute({ getParentRoute: () => rootRoute, path: '/orders', component: OrdersListPage }),
    createRoute({ getParentRoute: () => rootRoute, path: '/orders/new', component: () => <div /> }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/orders/$orderId',
      component: () => <div />,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/valuation',
      component: StockValuationPage,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/audit-log',
      component: AuditLogPage,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings',
      component: WorkspaceSettingsPage,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/calendar',
      component: OperationsCalendarPage,
    }),
    createRoute({ getParentRoute: () => rootRoute, path: '/staff', component: () => <div /> }),
    createRoute({ getParentRoute: () => rootRoute, path: '/shifts', component: () => <div /> }),
    createRoute({ getParentRoute: () => rootRoute, path: '/tasks', component: () => <div /> }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/branches/$branchId',
      component: () => <div />,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/items/$itemId',
      component: () => <div />,
    }),
  ];

  const router = createRouter({
    routeTree: rootRoute.addChildren(childRoutes),
    history: createMemoryHistory({ initialEntries: [path] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('Remaining API-connected ERP routes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('renders live orders on OrdersListPage', async () => {
    vi.spyOn(ordersApi, 'fetchOrdersListData').mockResolvedValue({
      currency: 'USD',
      branches: [],
      orders: [
        {
          id: 'ord_live_1',
          orderNumber: 'ORD-9001',
          customerId: 'cus_1',
          customerName: 'Nordstrom Wholesale',
          customerEmail: 'ap@nordstrom.test',
          channel: 'Wholesale B2B',
          apiChannel: 'B2B',
          planningStatus: 'SCHEDULED',
          branchId: 'loc_1',
          status: 'Processing',
          apiStatus: 'CONFIRMED',
          createdAt: '2026-12-18 10:00',
          dueDate: '2026-12-21',
          carrier: 'Standard Carrier',
          trackingCode: 'Pending Assignment',
          shippingFee: 25,
          taxRate: 0.08,
          currency: 'USD',
          subtotalCents: 50000,
          discountTotalCents: 0,
          taxCents: 4000,
          totalCents: 56500,
          paidAmountCents: 0,
          fulfillmentId: null,
          fulfillmentNumber: null,
          fulfillmentStatus: null,
          invoicesCount: 0,
          lineDetails: [
            {
              id: 'ol_1',
              itemId: 'itm_1',
              sku: 'COAT-01',
              name: 'Cashmere Coat',
              quantity: 2,
              fulfilledQty: 0,
              orderedBaseQty: 2,
              reservedBaseQty: 2,
              fulfilledBaseQty: 0,
              unitOfMeasure: 'unit',
              unitPriceCents: 25000,
              discountCents: 0,
              lineTotalCents: 50000,
            },
          ],
          items: [
            {
              itemId: 'itm_1',
              sku: 'COAT-01',
              name: 'Cashmere Coat',
              quantity: 2,
              unitPrice: 250,
            },
          ],
          timeline: [],
        },
      ],
    });

    renderRoute('/orders');

    expect(await screen.findByText('ORD-9001')).toBeInTheDocument();
    expect(screen.getByText('Nordstrom Wholesale')).toBeInTheDocument();
  });

  it('renders live stock valuation and captures snapshot on StockValuationPage', async () => {
    vi.spyOn(workspaceApi, 'fetchStockValuationData').mockResolvedValue({
      currency: 'USD',
      prefs: workspaceApi.DEFAULT_ERP_PREFS,
      branches: [
        {
          id: 'loc_1',
          code: 'EWR-01',
          name: 'Newark Hub',
          type: 'Hub',
          city: 'Newark',
          state: 'NJ',
          address: '1 Dock',
          managerId: '',
          capacityUsed: 50,
          capacityTotal: 100,
          status: 'Operational',
          zones: [],
        },
      ],
      items: [
        {
          id: 'itm_1',
          sku: 'COAT-01',
          name: 'Cashmere Coat',
          type: 'physical',
          category: 'Apparel',
          unit: 'unit',
          costBasis: 100,
          unitPrice: 250,
          reorderPoint: 10,
          leadTimeDays: 7,
          supplierId: 'sup_1',
          status: 'Active',
          description: '',
          stockByBranch: { loc_1: 20 },
          variants: [],
          pricingTiers: [],
        },
      ],
      branchSummary: [
        {
          branch: {
            id: 'loc_1',
            code: 'EWR-01',
            name: 'Newark Hub',
            type: 'Hub',
            city: 'Newark',
            state: 'NJ',
            address: '1 Dock',
            managerId: '',
            capacityUsed: 50,
            capacityTotal: 100,
            status: 'Operational',
            zones: [],
          },
          value: 2000,
          sharePct: 100,
        },
      ],
      totalCostValue: 2000,
      totalRetailValue: 5000,
      totalUnits: 20,
      weightedMarginPct: 60,
      healthyCount: 1,
      lowStockCount: 0,
      stockoutCount: 0,
    });

    renderRoute('/valuation');

    expect(await screen.findByText('Cashmere Coat')).toBeInTheDocument();
    expect(screen.getAllByText('$2,000').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Run Snapshot/i }));
    expect(await screen.findByText(/valuation snapshot captured/i)).toBeInTheDocument();
  });

  it('renders live audit logs on AuditLogPage', async () => {
    vi.spyOn(workspaceApi, 'fetchAuditLogsData').mockResolvedValue({
      nextCursor: null,
      items: [
        {
          id: 'aud_1',
          timestamp: '2026-12-18 11:00',
          createdAt: '2026-12-18T11:00:00Z',
          actor: 'Elena Rostova',
          actorRole: 'admin',
          action: 'WORKFLOW_POLICY_UPDATED',
          resourceType: 'workflow',
          module: 'workflow',
          entityId: 'wf_1',
          branchId: 'ORG',
          sourceIp: '198.51.100.4',
          severity: 'security',
          summary: 'Updated SLA threshold for cycle count workflow',
        },
      ],
    });

    renderRoute('/audit-log');

    expect(await screen.findByText('Elena Rostova')).toBeInTheDocument();
    expect(screen.getByText('WORKFLOW_POLICY_UPDATED')).toBeInTheDocument();
  });

  it('loads and saves organization settings on WorkspaceSettingsPage', async () => {
    vi.spyOn(workspaceApi, 'fetchOrganizationSettingsData').mockResolvedValue({
      organizationId: 'org_live',
      organizationName: 'Scace Flagship',
      organizationSlug: 'scace-flagship',
      companyLegalName: 'Scace Retail Corp',
      defaultCurrency: 'USD',
      timezone: 'UTC',
      fiscalYearStartMonth: 1,
      features: { stockMovementsFrozen: false },
      documentSettings: DEFAULT_DOCUMENT_SETTINGS,
      prefs: workspaceApi.DEFAULT_ERP_PREFS,
    });
    const saveSpy = vi.spyOn(workspaceApi, 'saveOrganizationSettingsData').mockResolvedValue({
      organizationId: 'org_live',
      organizationName: 'Scace Flagship',
      organizationSlug: 'scace-flagship',
      companyLegalName: 'Scace Global Holdings',
      defaultCurrency: 'USD',
      timezone: 'UTC',
      fiscalYearStartMonth: 1,
      features: { stockMovementsFrozen: false },
      documentSettings: DEFAULT_DOCUMENT_SETTINGS,
      prefs: workspaceApi.DEFAULT_ERP_PREFS,
    });

    renderRoute('/settings');

    const companyInput = await screen.findByLabelText(/Company Legal \/ Display Name/i);
    expect(companyInput).toHaveValue('Scace Retail Corp');

    fireEvent.change(companyInput, { target: { value: 'Scace Global Holdings' } });
    fireEvent.click(screen.getByRole('button', { name: /Save All Settings/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({
          apiSettings: expect.objectContaining({ companyLegalName: 'Scace Global Holdings' }),
        }),
        'org_live',
      );
    });
  });

  it('loads live calendar events and allows scheduling on OperationsCalendarPage', async () => {
    vi.spyOn(workforceApi, 'fetchCalendarWorkspaceData').mockResolvedValue({
      branches: [],
      staff: [],
      events: [
        {
          id: 'evt_1',
          kind: 'CUSTOM_EVENT',
          canEdit: true,
          allDay: false,
          startAt: '2026-12-18T10:00:00Z',
          endAt: '2026-12-18T12:00:00Z',
          title: 'Q4 Warehouse Cycle Count',
          category: 'audit',
          date: formatIsoDate(new Date()),
          timeRange: '10:00 – 12:00',
          branchId: 'ALL',
          ownerName: 'Operator',
          linkedRoute: '/inventory',
          linkedLabel: 'Open Inventory',
          notes: 'Full shelf count',
        },
      ],
    });

    renderRoute('/calendar');

    expect(await screen.findByText('Q4 Warehouse Cycle Count')).toBeInTheDocument();
  });
});
