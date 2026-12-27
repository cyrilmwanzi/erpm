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
import * as inventoryApi from '@/lib/inventory-api';
import * as procurementApi from '@/lib/procurement-api';
import { WorkspaceProvider } from '@/lib/store';
import { ThemeProvider } from '@/lib/theme';
import type { Branch, CatalogItem, Supplier } from '@/types/erp';
import { Route as InventoryRoute } from './inventory';
import { Route as ManifestRoute } from './manifests/$manifestId';
import { Route as PoDetailRoute } from './purchase-orders/$poId';
import { Route as PoNewRoute } from './purchase-orders/new';
import { Route as ReceptionRoute } from './reception';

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

const sampleBranch: Branch = {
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

const sampleBranchB: Branch = {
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

const sampleSupplier: Supplier = {
  id: 'sup_1',
  code: 'SUP-01',
  name: 'Atelier Textiles',
  category: 'Catalog Supplier',
  contactName: 'Atelier',
  email: 'vendor@atelier.test',
  phone: '555-0100',
  leadTimeDays: 10,
  rating: 4.9,
  onTimeRate: 97,
  status: 'Active',
  city: 'Milan',
};

const sampleItem: CatalogItem = {
  id: 'itm_1',
  sku: 'COAT-001',
  name: 'Cashmere Overcoat',
  type: 'physical',
  variantKind: 'STANDARD',
  category: 'Apparel',
  unit: 'unit',
  costBasis: 120,
  unitPrice: 340,
  reorderPoint: 15,
  supplierId: 'sup_1',
  status: 'Active',
  description: 'Double-faced cashmere coat',
  stockByBranch: { loc_1: 42 },
  variants: [],
  pricingTiers: [],
};

const samplePoSummary: procurementApi.ApiPurchaseOrderSummary = {
  id: 'po_1',
  organizationId: 'org_live',
  poNumber: 'PO-2026-0042',
  supplierId: 'sup_1',
  locationId: 'loc_1',
  status: 'SUBMITTED',
  currency: 'USD',
  subtotalCents: 120000,
  taxCents: 0,
  totalCents: 120000,
  notes: 'Priority inbound dock',
  expectedAt: '2026-12-20T00:00:00.000Z',
  submittedAt: '2026-12-12T10:00:00.000Z',
  submittedByUserId: 'usr_1',
  cancelledAt: null,
  createdByUserId: 'usr_1',
  updatedByUserId: 'usr_1',
  createdAt: '2026-12-12T09:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z',
  supplier: { id: 'sup_1', code: 'SUP-01', name: 'Atelier Textiles' },
  location: { id: 'loc_1', code: 'EWR-01', name: 'Newark Hub', type: 'WAREHOUSE' },
};

const sampleDelivery: procurementApi.ApiDeliveryRecord = {
  id: 'del_1',
  organizationId: 'org_live',
  receiptNumber: 'GRN-2026-0011',
  purchaseOrderId: 'po_1',
  locationId: 'loc_1',
  status: 'PENDING_QC',
  carrier: 'DHL Freight',
  trackingNumber: 'AWB-7741',
  packingSlipNumber: 'PS-991',
  notes: null,
  receivedByUserId: 'usr_1',
  receivedAt: '2026-12-12T12:00:00.000Z',
  deliveredAt: '2026-12-12T12:00:00.000Z',
  qcStartedAt: null,
  qcCompletedAt: null,
  qcByUserId: null,
  qcNotes: null,
  acceptedAt: null,
  acceptedByUserId: null,
  acceptanceNotes: null,
  cancelledAt: null,
  createdAt: '2026-12-12T12:00:00.000Z',
  updatedAt: '2026-12-12T12:00:00.000Z',
  location: { id: 'loc_1', code: 'EWR-01', name: 'Newark Hub', type: 'WAREHOUSE' },
  purchaseOrder: {
    id: 'po_1',
    poNumber: 'PO-2026-0042',
    status: 'SUBMITTED',
    currency: 'USD',
    supplier: { id: 'sup_1', code: 'SUP-01', name: 'Atelier Textiles' },
  },
  documentAttachments: [],
  lines: [
    {
      id: 'dline_1',
      organizationId: 'org_live',
      goodsReceiptId: 'del_1',
      purchaseOrderLineId: 'pol_1',
      itemId: 'itm_1',
      packId: null,
      supplierItemId: null,
      supplierBatchNumber: null,
      unitsPerPack: 1,
      unitId: null,
      conversionFactorDecimal: null,
      packQtyDecimal: null,
      looseBaseQtyDecimal: null,
      receivedBaseQtyDecimal: null,
      acceptedBaseQtyDecimal: null,
      packQty: 0,
      looseBaseQty: 10,
      receivedQty: 10,
      receivedBaseQty: 10,
      unitCostCents: 12000,
      lotNumber: 'LOT-A1',
      batchCode: null,
      manufacturedAt: null,
      expiresAt: null,
      serialNumbers: null,
      qcStatus: 'PENDING',
      acceptedBaseQty: 0,
      rejectedBaseQty: 0,
      quarantinedBaseQty: 0,
      rejectionDisposition: null,
      defectReasonCode: null,
      qcNotes: null,
      qcInspectedByUserId: null,
      qcInspectedAt: null,
      billedBaseQty: 0,
      createdAt: '2026-12-12T12:00:00.000Z',
      updatedAt: '2026-12-12T12:00:00.000Z',
      item: {
        id: 'itm_1',
        name: 'Cashmere Overcoat',
        sku: 'COAT-001',
        type: 'SELLABLE',
        unitOfMeasure: 'unit',
      },
      pack: null,
      supplierItem: null,
      documentAttachments: [],
      deliveredBreakdown: {
        unitsPerPack: 1,
        packQty: 0,
        looseBaseQty: 10,
        totalBaseQty: 10,
        packEquivalentCeil: 10,
        formattedSummary: '10 units',
      },
      acceptedBreakdown: {
        unitsPerPack: 1,
        packQty: 0,
        looseBaseQty: 0,
        totalBaseQty: 0,
        packEquivalentCeil: 0,
        formattedSummary: '0 units',
      },
      billableRemainingBaseQty: 0,
    },
  ],
};

const samplePoDetail: procurementApi.ApiPurchaseOrderDetail = {
  ...samplePoSummary,
  supplier: { id: 'sup_1', code: 'SUP-01', name: 'Atelier Textiles', email: 'vendor@atelier.test' },
  lines: [
    {
      id: 'pol_1',
      organizationId: 'org_live',
      purchaseOrderId: 'po_1',
      itemId: 'itm_1',
      packId: null,
      unitsPerPack: 1,
      unitId: null,
      conversionFactorDecimal: null,
      orderedQtyDecimal: null,
      orderedBaseQtyDecimal: null,
      receivedBaseQtyDecimal: null,
      acceptedBaseQtyDecimal: null,
      orderedBaseQty: 10,
      receivedBaseQty: 0,
      acceptedBaseQty: 0,
      rejectedBaseQty: 0,
      quarantinedBaseQty: 0,
      creditedClaimBaseQty: 0,
      billedBaseQty: 0,
      supplierSku: 'AT-901',
      description: null,
      orderedQty: 10,
      receivedQty: 0,
      unitCostCents: 12000,
      lineTotalCents: 120000,
      pricingSnapshot: null,
      createdAt: '2026-12-12T09:00:00.000Z',
      updatedAt: '2026-12-12T09:00:00.000Z',
      pendingQcBaseQty: 0,
      openBaseQty: 10,
      openBreakdown: {
        unitsPerPack: 1,
        packQty: 0,
        looseBaseQty: 10,
        totalBaseQty: 10,
        packEquivalentCeil: 10,
        formattedSummary: '10 units',
      },
      billableRemainingBaseQty: 0,
      item: {
        id: 'itm_1',
        name: 'Cashmere Overcoat',
        sku: 'COAT-001',
        trackInventory: true,
        type: 'SELLABLE',
        unitOfMeasure: 'unit',
      },
      pack: null,
    },
  ],
  goodsReceipts: [],
};

function renderRoute(initialEntry: string) {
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

  const InventoryComp = InventoryRoute.options.component;
  const ManifestComp = ManifestRoute.options.component;
  const ReceptionComp = ReceptionRoute.options.component;
  const PoNewComp = PoNewRoute.options.component;
  const PoDetailComp = PoDetailRoute.options.component;

  if (!InventoryComp || !ManifestComp || !ReceptionComp || !PoNewComp || !PoDetailComp) {
    throw new Error('Missing route component');
  }

  const inventoryRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/inventory',
    component: InventoryComp,
  });

  const manifestRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/manifests/$manifestId',
    component: () => {
      vi.spyOn(ManifestRoute, 'useParams').mockReturnValue({ manifestId: 'trf_1' });
      return <ManifestComp />;
    },
  });

  const receptionRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/reception',
    component: ReceptionComp,
  });

  const poNewRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/purchase-orders/new',
    component: () => {
      vi.spyOn(PoNewRoute, 'useSearch').mockReturnValue({});
      return <PoNewComp />;
    },
  });

  const poDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/purchase-orders/$poId',
    component: () => {
      vi.spyOn(PoDetailRoute, 'useParams').mockReturnValue({ poId: 'po_1' });
      return <PoDetailComp />;
    },
  });

  const itemRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/items/$itemId',
    component: () => <div />,
  });

  const newItemRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/items/new',
    component: () => <div />,
  });

  const transfersRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/transfers',
    component: () => <div />,
  });

  const branchRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/branches/$branchId',
    component: () => <div />,
  });

  const supplierRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/suppliers/$supplierId',
    component: () => <div />,
  });

  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings',
    component: () => <div />,
  });

  const routeTree = rootRoute.addChildren([
    inventoryRoute,
    manifestRoute,
    receptionRoute,
    poNewRoute,
    poDetailRoute,
    itemRoute,
    newItemRoute,
    transfersRoute,
    branchRoute,
    supplierRoute,
    settingsRoute,
  ]);

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('Inventory, Manifest, and Goods Reception API routes', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('loads live balances & valuations on /inventory and commits stock adjustment', async () => {
    vi.spyOn(inventoryApi, 'fetchInventoryOverviewData').mockResolvedValue({
      items: [sampleItem],
      branches: [sampleBranch],
      balances: [
        {
          itemId: 'itm_1',
          locationId: 'loc_1',
          onHandQty: 42,
          reservedQty: 6,
          availableQty: 36,
          updatedAt: '2026-12-12T10:00:00.000Z',
        },
      ],
      movements: [],
      currency: 'USD',
    });

    const adjustSpy = vi.spyOn(inventoryApi, 'adjustInventoryStock').mockResolvedValue({
      balance: {
        id: 'bal_1',
        organizationId: 'org_live',
        itemId: 'itm_1',
        locationId: 'loc_1',
        onHandQty: 52,
        reservedQty: 6,
        availableQty: 46,
        updatedAt: '2026-12-12T10:15:00.000Z',
      },
      movement: {
        id: 'mov_1',
        organizationId: 'org_live',
        itemId: 'itm_1',
        locationId: 'loc_1',
        type: 'ADJUSTMENT',
        quantityDelta: 10,
        reason: 'Cycle count reconciliation',
        createdAt: '2026-12-12T10:15:00.000Z',
      },
    } as Awaited<ReturnType<typeof inventoryApi.adjustInventoryStock>>);

    renderRoute('/inventory');

    expect(await screen.findByText('Cashmere Overcoat')).toBeInTheDocument();
    expect(screen.getByText('6 reserved')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Adjust/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Commit Adjustment/i }));

    await waitFor(() => {
      expect(adjustSpy).toHaveBeenCalledWith(mockSession, {
        itemId: 'itm_1',
        locationId: 'loc_1',
        quantityDelta: 10,
        reason: 'Cycle count reconciliation',
      });
    });
  });

  it('loads transfer manifest & packing list lots on /manifests/$manifestId and dispatches', async () => {
    const draftTransfer: inventoryApi.ApiTransferDetail = {
      id: 'trf_1',
      organizationId: 'org_live',
      transferNumber: 'TRF-2026-0099',
      transferRequestId: null,
      fromLocationId: 'loc_1',
      toLocationId: 'loc_2',
      status: 'DRAFT',
      priority: 'HIGH',
      isStockReserved: true,
      reservedAt: null,
      closedAt: null,
      notes: 'Urgent winter restock',
      packingNotes: 'Wrap pallets',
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
          id: 'tl_1',
          organizationId: 'org_live',
          stockTransferId: 'trf_1',
          itemId: 'itm_1',
          quantity: 12,
          requestedQty: 12,
          approvedQty: 12,
          reservedQty: 12,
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
      ],
    };

    const packingList: inventoryApi.ApiTransferPackingList = {
      generatedAt: '2026-12-12T10:00:00.000Z',
      organization: { id: 'org_live', name: 'Scace Flagship' },
      transfer: {
        id: 'trf_1',
        transferNumber: 'TRF-2026-0099',
        status: 'DRAFT',
        priority: 'HIGH',
        isStockReserved: true,
        notes: 'Urgent winter restock',
        packingNotes: 'Wrap pallets',
        carrierName: null,
        vehicleNumber: null,
        trackingNumber: null,
        sealNumber: null,
        packageCount: null,
        totalWeightKg: null,
        createdAt: '2026-12-12T10:00:00.000Z',
        reservedAt: null,
        dispatchedAt: null,
        receivedAt: null,
        closedAt: null,
        cancelledAt: null,
      },
      transferRequest: null,
      fromLocation: {
        id: 'loc_1',
        code: 'EWR-01',
        name: 'Newark Hub',
        type: 'WAREHOUSE',
        addressLine1: null,
        addressLine2: null,
        city: null,
        state: null,
        postalCode: null,
        country: null,
        phone: null,
        email: null,
      },
      toLocation: {
        id: 'loc_2',
        code: 'SOHO-01',
        name: 'SoHo Flagship',
        type: 'RETAIL_STORE',
        addressLine1: null,
        addressLine2: null,
        city: null,
        state: null,
        postalCode: null,
        country: null,
        phone: null,
        email: null,
      },
      totals: {
        lineCount: 1,
        totalRequestedQty: 12,
        totalApprovedQty: 12,
        totalReservedQty: 12,
        totalDispatchedQty: 0,
        totalReceivedQty: 0,
        totalDamagedOrLostQty: 0,
        totalRemainingToDispatchQty: 12,
        totalInTransitQty: 0,
      },
      lines: [
        {
          lineNumber: 1,
          lineId: 'tl_1',
          itemId: 'itm_1',
          sku: 'COAT-001',
          name: 'Cashmere Overcoat',
          unitOfMeasure: 'unit',
          requestedQty: 12,
          approvedQty: 12,
          reservedQty: 12,
          dispatchedQty: 0,
          receivedQty: 0,
          damagedOrLostQty: 0,
          remainingToDispatchQty: 12,
          inTransitQty: 0,
          varianceReason: 'NONE',
          varianceNotes: null,
          lots: [
            {
              stockLotId: 'lot_1',
              lotNumber: 'LOT-901',
              batchCode: null,
              expiresAt: null,
              quantity: 12,
              source: 'SUGGESTED',
            },
          ],
        },
      ],
    };

    vi.spyOn(inventoryApi, 'fetchTransferManifestData').mockResolvedValue({
      transfer: draftTransfer,
      packingList,
      branches: [sampleBranch, sampleBranchB],
    });
    const dispatchSpy = vi
      .spyOn(inventoryApi, 'dispatchStockTransfer')
      .mockResolvedValue({ ...draftTransfer, status: 'IN_TRANSIT' });

    renderRoute('/manifests/trf_1');

    expect(await screen.findByText('TRF-2026-0099')).toBeInTheDocument();
    expect(screen.getByText(/LOT-901/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Dispatch Transfer/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm Dispatch/i }));

    await waitFor(() => {
      expect(dispatchSpy).toHaveBeenCalledWith(mockSession, 'trf_1', expect.any(Object));
    });
  });

  it('loads Purchase Orders and QC Deliveries on /reception and submits QC inspection', async () => {
    vi.spyOn(procurementApi, 'fetchReceptionHubData').mockResolvedValue({
      purchaseOrders: [samplePoSummary],
      deliveries: [sampleDelivery],
      quarantineHolds: [],
      supplierClaims: [],
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
      currency: 'USD',
    });

    const qcSpy = vi.spyOn(procurementApi, 'submitDeliveryQc').mockResolvedValue({
      ...sampleDelivery,
      status: 'QC_COMPLETED',
    } as Awaited<ReturnType<typeof procurementApi.submitDeliveryQc>>);

    renderRoute('/reception');

    expect(await screen.findByText('PO-2026-0042')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Goods Deliveries \(QC\)/i }));
    expect(await screen.findByText('GRN-2026-0011')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Inspect QC/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Submit QC Inspection/i }));

    await waitFor(() => {
      expect(qcSpy).toHaveBeenCalledWith(
        mockSession,
        'del_1',
        expect.objectContaining({
          lines: [
            expect.objectContaining({
              deliveryLineId: 'dline_1',
              acceptedBaseQty: 10,
              rejectedBaseQty: 0,
              quarantinedBaseQty: 0,
            }),
          ],
        }),
      );
    });
  });

  it('creates and issues a Purchase Order via /purchase-orders/new', async () => {
    vi.spyOn(procurementApi, 'fetchCreatePoReferenceData').mockResolvedValue({
      suppliers: [sampleSupplier],
      branches: [sampleBranch],
      items: [sampleItem],
      currency: 'USD',
    });
    const createSpy = vi
      .spyOn(procurementApi, 'createPurchaseOrder')
      .mockResolvedValue(samplePoDetail);
    vi.spyOn(procurementApi, 'fetchPurchaseOrderDetailData').mockResolvedValue({
      po: samplePoDetail,
      deliveryPreview: null,
      deliveries: [],
      quarantineHolds: [],
      supplierClaims: [],
      branches: [sampleBranch],
    });

    renderRoute('/purchase-orders/new');

    const issueBtn = await screen.findByRole('button', { name: /Issue Purchase Order/i });
    fireEvent.click(issueBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({
          supplierId: 'sup_1',
          locationId: 'loc_1',
          submitImmediately: true,
          expectedAt: expect.stringMatching(/T00:00:00\.000Z$/),
          lines: [expect.objectContaining({ itemId: 'itm_1', orderedQty: 50 })],
        }),
      );
    });
  });

  it('logs a staged QC delivery on /purchase-orders/$poId', async () => {
    vi.spyOn(procurementApi, 'fetchPurchaseOrderDetailData').mockResolvedValue({
      po: samplePoDetail,
      deliveryPreview: {
        purchaseOrderId: 'po_1',
        poNumber: 'PO-2026-0042',
        status: 'SUBMITTED',
        currency: 'USD',
        supplier: { id: 'sup_1', code: 'SUP-01', name: 'Atelier Textiles', currency: 'USD' },
        defaultLocation: { id: 'loc_1', code: 'EWR-01', name: 'Newark Hub', type: 'WAREHOUSE' },
        canReceiveDelivery: true,
        lines: [
          {
            purchaseOrderLineId: 'pol_1',
            itemId: 'itm_1',
            sku: 'COAT-001',
            itemName: 'Cashmere Overcoat',
            baseUnitOfMeasure: 'unit',
            orderedPack: null,
            unitsPerPack: 1,
            orderedQty: 10,
            orderedBaseQty: 10,
            orderedSummary: {
              unitsPerPack: 1,
              packQty: 0,
              looseBaseQty: 10,
              totalBaseQty: 10,
              packEquivalentCeil: 10,
              formattedSummary: '10 units',
            },
            acceptedBaseQty: 0,
            rejectedBaseQty: 0,
            quarantinedBaseQty: 0,
            creditedClaimBaseQty: 0,
            pendingQcBaseQty: 0,
            openBaseQty: 10,
            openBreakdown: {
              unitsPerPack: 1,
              packQty: 0,
              looseBaseQty: 10,
              totalBaseQty: 10,
              packEquivalentCeil: 10,
              formattedSummary: '10 units',
            },
            unitCostCents: 12000,
            availablePacks: [],
          },
        ],
      },
      deliveries: [sampleDelivery],
      quarantineHolds: [],
      supplierClaims: [],
      branches: [sampleBranch],
    });

    const stageSpy = vi.spyOn(procurementApi, 'createPoDelivery').mockResolvedValue(sampleDelivery);

    renderRoute('/purchase-orders/po_1');

    expect(await screen.findByText('PO-2026-0042')).toBeInTheDocument();
    expect(screen.getByText('GRN-2026-0011')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Log Staged Delivery \(QC\)/i }));

    await waitFor(() => {
      expect(stageSpy).toHaveBeenCalledWith(
        mockSession,
        'po_1',
        expect.objectContaining({
          locationId: 'loc_1',
          lines: [
            expect.objectContaining({
              purchaseOrderLineId: 'pol_1',
              baseQty: 10,
            }),
          ],
        }),
      );
    });
  });
});
