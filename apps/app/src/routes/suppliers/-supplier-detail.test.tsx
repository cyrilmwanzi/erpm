import { Toaster } from '@scace/ui/sonner';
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
import { WorkspaceProvider } from '@/lib/store';
import type {
  ErpSupplierRecord,
  SupplierDetailData,
  SuppliersDirectoryData,
} from '@/lib/suppliers-api';
import * as suppliersApi from '@/lib/suppliers-api';
import { ThemeProvider } from '@/lib/theme';
import { SupplierDetailPage } from './$supplierId';
import { SuppliersPage } from './index';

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

function makeSupplier(overrides: Partial<ErpSupplierRecord> = {}): ErpSupplierRecord {
  return {
    id: 'sup_1',
    code: 'APEX-TX',
    name: 'Apex Textile Group',
    apiStatus: 'ACTIVE',
    status: 'Active',
    email: 'ops@apextextile.co',
    phone: '+1 (212) 555-0190',
    website: 'https://apextextile.co',
    taxId: 'US-99-123456',
    paymentTermsDays: 30,
    paymentTerms: 'Net 30',
    currency: 'USD',
    leadTimeDays: 10,
    addressLine1: '400 Mill Way',
    city: 'Newark',
    state: 'NJ',
    postalCode: '07102',
    country: 'US',
    notes: 'Primary knitwear partner',
    archivedAt: null,
    createdAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    category: 'Apparel & Knitwear',
    contactName: 'Marcus Vance',
    discountTerms: '2/10 Net 30',
    incoterms: 'DDP — Newark Hub',
    contractRenewal: '2027-06-30',
    primaryBranchId: 'loc_1',
    minOrderValue: 1500,
    rating: 4.8,
    onTimeRate: 97,
    fillRatePct: 98,
    defectRatePct: 0.5,
    contacts: [
      {
        id: 'cnt_1',
        name: 'Marcus Vance',
        role: 'Account Director',
        department: 'Account Rep',
        email: 'ops@apextextile.co',
        phone: '+1 (212) 555-0190',
        isPrimary: true,
      },
    ],
    documents: [],
    vendorNotes: [],
    rawMetadata: null,
    ...overrides,
  };
}

function makeDetailData(overrides: Partial<SupplierDetailData> = {}): SupplierDetailData {
  const supplier = makeSupplier(overrides.supplier);
  return {
    supplier,
    defaultCurrency: 'USD',
    branches: [
      {
        id: 'loc_1',
        code: 'EWR-01',
        name: 'Newark Hub',
        type: 'Hub',
        city: 'Newark',
        state: 'NJ',
        address: '10 Dock Rd',
        managerId: '',
        capacityUsed: 0,
        capacityTotal: 1000,
        status: 'Operational',
        zones: [],
      },
    ],
    supplierItems: [
      {
        mappingId: 'map_1',
        itemId: 'itm_1',
        sku: 'KNIT-001',
        name: 'Merino Crewneck Sweater',
        type: 'SELLABLE',
        itemStatus: 'ACTIVE',
        unitOfMeasure: 'unit',
        category: 'Apparel',
        packId: null,
        packCode: null,
        packName: null,
        unitsPerPack: null,
        supplierSku: 'APX-KNIT-01',
        unitCost: 48,
        unitCostCents: 4800,
        retailPrice: 145,
        currency: 'USD',
        minOrderQty: 10,
        leadTimeDays: 10,
        isPreferred: true,
        isActive: true,
        notes: '',
        reorderPoint: 30,
        stockByBranch: { loc_1: 12 },
        totalStock: 12,
      },
    ],
    catalogItems: [
      {
        id: 'itm_1',
        sku: 'KNIT-001',
        name: 'Merino Crewneck Sweater',
        type: 'physical',
        category: 'Apparel',
        unit: 'unit',
        costBasis: 48,
        unitPrice: 145,
        reorderPoint: 30,
        supplierId: 'sup_1',
        status: 'Active',
        description: '',
        stockByBranch: { loc_1: 12 },
        variants: [],
        pricingTiers: [],
      },
      {
        id: 'itm_2',
        sku: 'COT-002',
        name: 'Heavyweight Tee',
        type: 'physical',
        category: 'Apparel',
        unit: 'unit',
        costBasis: 14,
        unitPrice: 45,
        reorderPoint: 50,
        supplierId: '',
        status: 'Active',
        description: '',
        stockByBranch: { loc_1: 80 },
        variants: [],
        pricingTiers: [],
      },
    ],
    unlinkedSuppliedCatalogItems: [],
    purchaseOrders: [
      {
        id: 'po_1',
        poNumber: 'PO-4001',
        supplierId: 'sup_1',
        locationId: 'loc_1',
        locationCode: 'EWR-01',
        locationName: 'Newark Hub',
        apiStatus: 'DRAFT',
        statusLabel: 'Draft',
        currency: 'USD',
        subtotal: 960,
        tax: 0,
        total: 960,
        expectedAt: '2026-03-10T12:00:00.000Z',
        submittedAt: null,
        cancelledAt: null,
        createdAt: '2026-02-20T12:00:00.000Z',
        notes: 'Initial spring restock',
      },
    ],
    vendorBills: [
      {
        id: 'bill_1',
        billNumber: 'INV-881',
        purchaseOrderId: 'po_1',
        apiStatus: 'OPEN',
        statusLabel: 'Open',
        currency: 'USD',
        total: 2400,
        paidAmount: 0,
        balanceDue: 2400,
        issuedAt: '2026-02-15T00:00:00.000Z',
        dueAt: '2026-03-17T00:00:00.000Z',
        notes: '',
      },
    ],
    auditLogs: [
      {
        id: 'aud_1',
        action: 'supplier.created',
        resourceType: 'Supplier',
        resourceId: 'sup_1',
        actorUserId: 'usr_1',
        ipAddress: '127.0.0.1',
        createdAt: '2026-01-10T00:00:00.000Z',
        summary: 'Apex Textile Group · Code APEX-TX',
      },
    ],
    ...overrides,
  };
}

function renderSupplierRoute(initialEntry: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <WorkspaceProvider>
          <TooltipProvider>
            <Outlet />
            <Toaster />
          </TooltipProvider>
        </WorkspaceProvider>
      </ThemeProvider>
    ),
  });

  const suppliersIndexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/suppliers',
    component: SuppliersPage,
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
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('Suppliers directory and detail routes (live Scace API)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads suppliers directory from API and creates a new supplier', async () => {
    const baseSupplier = makeSupplier();
    const directoryData: SuppliersDirectoryData = {
      suppliers: [
        {
          ...baseSupplier,
          poCount: 3,
          openPoCount: 1,
          billCount: 1,
          billedSpend: 2400,
          orderedSpend: 2400,
          openApBalance: 2400,
          ytdSpend: 2400,
        },
      ],
      branches: makeDetailData().branches,
      defaultCurrency: 'USD',
      totalOpenPoCount: 1,
      totalOpenApBalance: 2400,
      totalYtdSpend: 2400,
    };

    const fetchDirSpy = vi
      .spyOn(suppliersApi, 'fetchSuppliersDirectoryData')
      .mockResolvedValue(directoryData);
    const createSpy = vi
      .spyOn(suppliersApi, 'createSupplierRecord')
      .mockResolvedValue(makeSupplier({ id: 'sup_2', code: 'KYT-DY', name: 'Kyoto Dye Works' }));

    renderSupplierRoute('/suppliers');

    expect(await screen.findByText('Apex Textile Group')).toBeInTheDocument();
    expect(screen.getByText('APEX-TX')).toBeInTheDocument();
    expect(fetchDirSpy).toHaveBeenCalledWith(mockSession);

    fireEvent.click(screen.getByRole('button', { name: /Add Supplier/i }));
    fireEvent.change(await screen.findByLabelText(/Supplier Name/i), {
      target: { value: 'Kyoto Dye Works' },
    });
    fireEvent.change(screen.getByLabelText(/Vendor Code/i), {
      target: { value: 'KYT-DY' },
    });
    const submitAddBtn = screen.getAllByRole('button', { name: 'Add Supplier' }).at(-1);
    expect(submitAddBtn).toBeDefined();
    if (submitAddBtn) {
      fireEvent.click(submitAddBtn);
    }

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({
          name: 'Kyoto Dye Works',
          code: 'KYT-DY',
        }),
      );
    });
  });

  it('shows not-found view when API returns null for supplier detail', async () => {
    vi.spyOn(suppliersApi, 'fetchSupplierDetailData').mockResolvedValue(null);

    renderSupplierRoute('/suppliers/sup_missing');

    expect(await screen.findByText(/Supplier sup_missing was not found/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Back to Suppliers/i })).toBeInTheDocument();
  });

  it('renders live supplier detail, submits POs, manages SKU matrix, contacts, docs, and notes', async () => {
    const detail = makeDetailData();
    const fetchSpy = vi.spyOn(suppliersApi, 'fetchSupplierDetailData').mockResolvedValue(detail);
    const createPoSpy = vi
      .spyOn(suppliersApi, 'createSupplierPurchaseOrder')
      .mockResolvedValue({ id: 'po_2', poNumber: 'PO-4002', status: 'SUBMITTED' });
    const submitPoSpy = vi
      .spyOn(suppliersApi, 'submitSupplierPurchaseOrder')
      .mockResolvedValue({ id: 'po_1', poNumber: 'PO-4001', status: 'SUBMITTED' });
    const upsertSkuSpy = vi
      .spyOn(suppliersApi, 'upsertSupplierItemMapping')
      .mockResolvedValue(undefined);
    const removeSkuSpy = vi
      .spyOn(suppliersApi, 'removeSupplierItemMapping')
      .mockResolvedValue(undefined);
    const updateSupSpy = vi
      .spyOn(suppliersApi, 'updateSupplierRecord')
      .mockResolvedValue(detail.supplier);

    renderSupplierRoute('/suppliers/sup_1');

    // Header & Overview SLA tab
    expect(await screen.findByText('Apex Textile Group')).toBeInTheDocument();
    expect(screen.getByText('Vendor SLA & Quality Scorecard')).toBeInTheDocument();
    expect(screen.getByText('Purchase Allocation by Branch')).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith(mockSession, 'sup_1');

    // Quick Restock PO creation
    fireEvent.click(screen.getByRole('button', { name: /Quick Restock/i }));
    expect(await screen.findByText('Draft Restock Purchase Order')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Issue Purchase Order' }));

    await waitFor(() => {
      expect(createPoSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({
          supplierId: 'sup_1',
          locationId: 'loc_1',
          submitImmediately: true,
        }),
      );
    });

    // Purchase Orders & Bills tab -> submit draft PO
    fireEvent.click(screen.getByRole('tab', { name: /POs & Bills/i }));
    expect(await screen.findByText('PO-4001')).toBeInTheDocument();
    expect(screen.getByText('INV-881')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Submit PO' }));
    await waitFor(() => {
      expect(submitPoSpy).toHaveBeenCalledWith(mockSession, 'po_1');
    });

    // Supplied SKUs -> Edit Cost & Remove Mapping
    fireEvent.click(screen.getByRole('tab', { name: /Supplied SKUs/i }));
    const editCostBtn = await screen.findByRole('button', { name: 'Edit Cost' });
    fireEvent.click(editCostBtn);

    const costInput = await screen.findByLabelText(/Unit Cost/i);
    fireEvent.change(costInput, { target: { value: '62' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update SKU' }));

    await waitFor(() => {
      expect(upsertSkuSpy).toHaveBeenCalledWith(
        mockSession,
        'sup_1',
        expect.objectContaining({
          itemId: 'itm_1',
          unitCost: 62,
        }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Unlink KNIT-001' }));
    await waitFor(() => {
      expect(removeSkuSpy).toHaveBeenCalledWith(mockSession, 'sup_1', 'itm_1');
    });

    // Contacts -> Add Contact
    fireEvent.click(screen.getByRole('tab', { name: /Contacts/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Add Contact/i }));
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Claire Moreau' } });
    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'claire@apextextile.co' },
    });
    const submitContactBtn = screen.getAllByRole('button', { name: 'Add Contact' }).at(-1);
    expect(submitContactBtn).toBeDefined();
    if (submitContactBtn) {
      fireEvent.click(submitContactBtn);
    }

    await waitFor(() => {
      expect(updateSupSpy).toHaveBeenCalledWith(
        mockSession,
        'sup_1',
        expect.anything(),
        expect.objectContaining({
          erpPatch: expect.objectContaining({
            contacts: expect.arrayContaining([
              expect.objectContaining({ name: 'Claire Moreau', email: 'claire@apextextile.co' }),
            ]),
          }),
        }),
      );
    });

    // Compliance & Docs -> Add Document
    fireEvent.click(screen.getByRole('tab', { name: /Compliance & Docs/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Add Document/i }));
    fireEvent.change(screen.getByLabelText(/Document Title/i), {
      target: { value: '2027 General Liability COI' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Document' }));
    await waitFor(() => {
      expect(updateSupSpy).toHaveBeenCalledWith(
        mockSession,
        'sup_1',
        expect.anything(),
        expect.objectContaining({
          erpPatch: expect.objectContaining({
            documents: expect.arrayContaining([
              expect.objectContaining({ title: '2027 General Liability COI' }),
            ]),
          }),
        }),
      );
    });

    // Notes & Audit -> Log QBR Note
    fireEvent.click(screen.getByRole('tab', { name: /Notes & Audit/i }));
    expect(await screen.findByText('supplier.created')).toBeInTheDocument();
    const noteBox = await screen.findByPlaceholderText(/Record SLA review notes/i);
    fireEvent.change(noteBox, {
      target: { value: 'Negotiated 3% rebate above $250k annual volume.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Vendor Note/i }));
    await waitFor(() => {
      expect(updateSupSpy).toHaveBeenCalledWith(
        mockSession,
        'sup_1',
        expect.anything(),
        expect.objectContaining({
          erpPatch: expect.objectContaining({
            vendorNotes: expect.arrayContaining([
              expect.objectContaining({
                author: 'Ava Chen',
                text: 'Negotiated 3% rebate above $250k annual volume.',
              }),
            ]),
          }),
        }),
      );
    });
  });

  it('shows archived banner and restores archived supplier', async () => {
    const archivedDetail = makeDetailData({
      supplier: makeSupplier({
        apiStatus: 'ARCHIVED',
        status: 'Archived',
        archivedAt: '2026-02-22T00:00:00.000Z',
      }),
    });
    vi.spyOn(suppliersApi, 'fetchSupplierDetailData').mockResolvedValue(archivedDetail);
    const restoreSpy = vi
      .spyOn(suppliersApi, 'restoreSupplierRecord')
      .mockResolvedValue(makeSupplier());

    renderSupplierRoute('/suppliers/sup_1');

    expect(
      await screen.findByText(/This supplier was archived on Feb 22, 2026/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Restore Supplier' }));
    await waitFor(() => {
      expect(restoreSpy).toHaveBeenCalledWith(
        mockSession,
        'sup_1',
        'ACTIVE',
        'Restored from supplier detail view',
      );
    });
  });
});
