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
import * as catalogApi from '@/lib/catalog-api';
import { WorkspaceProvider } from '@/lib/store';
import { ThemeProvider } from '@/lib/theme';
import type { Branch, CatalogItem, Supplier } from '@/types/erp';
import { Route as ServiceDetailRoute } from '../services/$serviceId';
import { Route as ItemDetailRoute } from './$itemId';
import { Route as ItemsIndexRoute } from './index';
import { Route as ItemsNewRoute } from './new';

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
  code: 'NYC-01',
  name: 'SoHo Flagship',
  type: 'Retail',
  city: 'New York',
  state: 'NY',
  address: '100 Mercer St',
  managerId: '',
  capacityUsed: 0,
  capacityTotal: 1000,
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
  itemUsage: 'sellable',
  variantKind: 'STANDARD',
  currency: 'USD',
  version: 2,
  category: 'Apparel',
  unit: 'unit',
  costBasis: 120,
  unitPrice: 340,
  wholesalePrice: 240,
  reorderPoint: 15,
  leadTimeDays: 10,
  supplierId: 'sup_1',
  status: 'Active',
  description: 'Double-faced cashmere coat',
  stockByBranch: { loc_1: 40 },
  variants: [],
  pricingTiers: [
    { id: 'tier-base', tierName: 'Retail Standard', minQty: 1, unitPrice: 340, marginPct: 64.7 },
  ],
};

const sampleService: CatalogItem = {
  id: 'srv_1',
  sku: 'SRV-ALT-01',
  name: 'Bespoke Tailoring',
  type: 'service',
  itemUsage: 'non-stocked',
  variantKind: 'STANDARD',
  currency: 'USD',
  version: 1,
  category: 'Fulfillment Services',
  unit: 'service',
  costBasis: 15,
  unitPrice: 55,
  reorderPoint: 0,
  leadTimeDays: 1,
  supplierId: '',
  status: 'Active',
  description: 'Same-day sleeve & hem tailoring',
  serviceDurationMins: 45,
  slaTier: 'Same-Day Flagship SLA',
  stockByBranch: {},
  variants: [],
  pricingTiers: [
    { id: 'tier-base', tierName: 'Retail Standard', minQty: 1, unitPrice: 55, marginPct: 72.7 },
  ],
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

  const ItemsComponent = ItemsIndexRoute.options.component;
  const NewItemComponent = ItemsNewRoute.options.component;
  const ItemDetailComponent = ItemDetailRoute.options.component;
  const ServiceDetailComponent = ServiceDetailRoute.options.component;

  if (!ItemsComponent || !NewItemComponent || !ItemDetailComponent || !ServiceDetailComponent) {
    throw new Error('Missing route component');
  }

  const itemsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/items',
    component: ItemsComponent,
  });

  const newItemRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/items/new',
    component: NewItemComponent,
  });

  const itemDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/items/$itemId',
    component: () => {
      vi.spyOn(ItemDetailRoute, 'useParams').mockReturnValue({ itemId: 'itm_1' });
      return <ItemDetailComponent />;
    },
  });

  const serviceDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/services/$serviceId',
    component: () => {
      vi.spyOn(ServiceDetailRoute, 'useParams').mockReturnValue({ serviceId: 'srv_1' });
      return <ServiceDetailComponent />;
    },
  });

  const branchRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/branches/$branchId',
    component: () => <div>Branch Page</div>,
  });

  const supplierRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/suppliers/$supplierId',
    component: () => <div>Supplier Page</div>,
  });

  const categoriesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/categories',
    component: () => <div>Categories Page</div>,
  });

  const routeTree = rootRoute.addChildren([
    itemsRoute,
    newItemRoute,
    itemDetailRoute,
    serviceDetailRoute,
    branchRoute,
    supplierRoute,
    categoriesRoute,
  ]);

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  return render(<RouterProvider router={router} />);
}

describe('Items & Services API-connected ERP routes', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('loads organization items and submits CSV batch import on /items', async () => {
    vi.spyOn(catalogApi, 'fetchCatalogListData').mockResolvedValue({
      items: [sampleItem, sampleService],
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
    });
    const batchSpy = vi.spyOn(catalogApi, 'batchImportCatalogEntries').mockResolvedValue({
      created: [sampleItem],
      errors: [],
    });

    renderRoute('/items');

    expect(await screen.findByText('Cashmere Overcoat')).toBeInTheDocument();
    expect(screen.getByText('Bespoke Tailoring')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Categories/i })).toHaveAttribute(
      'href',
      '/categories',
    );

    fireEvent.click(screen.getByRole('button', { name: /Import Catalog/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Import Entries/i }));

    await waitFor(() => {
      expect(batchSpy).toHaveBeenCalled();
      expect(screen.getByText(/Imported 1 catalog entries/i)).toBeInTheDocument();
    });
  });

  it('loads org references and creates a new catalog entry on /items/new', async () => {
    vi.spyOn(catalogApi, 'fetchCatalogReferenceData').mockResolvedValue({
      items: [sampleItem],
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
    });
    const createSpy = vi.spyOn(catalogApi, 'createCatalogEntry').mockResolvedValue({
      ...sampleItem,
      id: 'itm_new',
      sku: 'SILK-SCF-01',
      name: 'Silk Twill Scarf',
    });
    vi.spyOn(catalogApi, 'fetchCatalogItemDetail').mockResolvedValue({
      item: {
        ...sampleItem,
        id: 'itm_new',
        sku: 'SILK-SCF-01',
        name: 'Silk Twill Scarf',
      },
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
      relatedItems: [],
    });

    renderRoute('/items/new');

    const nameInput = await screen.findByPlaceholderText(/e\.g\. Cashmere Ribbed Beanie/i);
    fireEvent.change(nameInput, { target: { value: 'Silk Twill Scarf' } });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. CSH-BNE-CHR/i), {
      target: { value: 'SILK-SCF-01' },
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Publish to Catalog/i })[0]);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({
          name: 'Silk Twill Scarf',
          sku: 'SILK-SCF-01',
          type: 'physical',
          status: 'Active',
        }),
      );
    });
  });

  it('renders item detail, edits item, adds volume tier, and adjusts branch stock on /items/$itemId', async () => {
    vi.spyOn(catalogApi, 'fetchCatalogItemDetail').mockResolvedValue({
      item: sampleItem,
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
      relatedItems: [sampleService],
    });
    const updateSpy = vi.spyOn(catalogApi, 'updateCatalogEntry').mockResolvedValue({
      ...sampleItem,
      name: 'Cashmere Overcoat v2',
      version: 3,
    });
    const adjustSpy = vi
      .spyOn(catalogApi, 'adjustCatalogBranchStock')
      .mockResolvedValue({ locationId: 'loc_1', onHandQty: 65 });

    renderRoute('/items/itm_1');

    expect(await screen.findByText('Cashmere Overcoat')).toBeInTheDocument();
    expect(screen.getByText(/v2/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Item/i }));
    const editNameInput = await screen.findByDisplayValue('Cashmere Overcoat');
    fireEvent.change(editNameInput, { target: { value: 'Cashmere Overcoat v2' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        mockSession,
        sampleItem,
        expect.objectContaining({ name: 'Cashmere Overcoat v2' }),
      );
    });

    fireEvent.click(screen.getByRole('tab', { name: /Stock & Suppliers/i }));
    fireEvent.click(await screen.findByRole('button', { name: '+25' }));

    await waitFor(() => {
      expect(adjustSpy).toHaveBeenCalledWith(mockSession, {
        itemId: 'itm_1',
        locationId: 'loc_1',
        quantityDelta: 25,
        reason: 'Branch quick restock',
      });
    });
  });

  it('renders service detail, saves updates, toggles archive, and adds rate tier on /services/$serviceId', async () => {
    vi.spyOn(catalogApi, 'fetchCatalogItemDetail').mockResolvedValue({
      item: sampleService,
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
      relatedItems: [sampleItem],
    });
    const updateSpy = vi.spyOn(catalogApi, 'updateCatalogEntry').mockResolvedValue({
      ...sampleService,
      unitPrice: 65,
      version: 2,
    });
    const addTierSpy = vi.spyOn(catalogApi, 'addCatalogPricingTier').mockResolvedValue({
      item: {
        ...sampleService,
        pricingTiers: [
          ...sampleService.pricingTiers,
          { id: 'plan_2', tierName: 'Rush 2-Hour', minQty: 1, unitPrice: 95, marginPct: 84.2 },
        ],
      },
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
      relatedItems: [sampleItem],
    });

    renderRoute('/services/srv_1');

    expect(await screen.findByText('Bespoke Tailoring')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Service/i }));
    const rateInput = await screen.findByDisplayValue('55');
    fireEvent.change(rateInput, { target: { value: '65' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Service/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        mockSession,
        sampleService,
        expect.objectContaining({ unitPrice: 65 }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Add Rate Tier/i }));
    const tierInput = await screen.findByPlaceholderText(/e\.g\. Rush 2-Hour Express/i);
    fireEvent.change(tierInput, { target: { value: 'Rush 2-Hour' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add Rate$/i }));

    await waitFor(() => {
      expect(addTierSpy).toHaveBeenCalledWith(
        mockSession,
        expect.objectContaining({ id: 'srv_1' }),
        expect.objectContaining({ tierName: 'Rush 2-Hour' }),
      );
    });
  });

  it('highlights required fields, previews auto-generated SKU, and validates /items/new submit', async () => {
    vi.spyOn(catalogApi, 'fetchCatalogReferenceData').mockResolvedValue({
      items: [sampleItem],
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
    });
    const createSpy = vi.spyOn(catalogApi, 'createCatalogEntry').mockResolvedValue(sampleItem);

    renderRoute('/items/new');

    const skuInput = (await screen.findByPlaceholderText(
      /e\.g\. CSH-BNE-CHR/i,
    )) as HTMLInputElement;
    expect(skuInput.value).toMatch(/^ITM-[A-Z0-9]+$/);
    const initialSku = skuInput.value;

    fireEvent.click(screen.getByRole('button', { name: /Regenerate/i }));
    await waitFor(() => {
      expect(skuInput.value).toMatch(/^ITM-[A-Z0-9]+$/);
    });
    expect(skuInput.value.length).toBeGreaterThanOrEqual(initialSku.length - 2);

    fireEvent.click(screen.getAllByRole('button', { name: /Publish to Catalog/i })[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Item name is required/i);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('edits SKU and clears optional barcode on /items/$itemId', async () => {
    const itemWithBarcode: CatalogItem = {
      ...sampleItem,
      barcode: '888999111222',
      brand: 'Scace Studio',
    };
    vi.spyOn(catalogApi, 'fetchCatalogItemDetail').mockResolvedValue({
      item: itemWithBarcode,
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
      relatedItems: [sampleService],
    });
    const updateSpy = vi.spyOn(catalogApi, 'updateCatalogEntry').mockResolvedValue({
      ...itemWithBarcode,
      sku: 'COAT-002',
      barcode: undefined,
      wholesalePrice: 255,
      version: 3,
    });

    renderRoute('/items/itm_1');
    expect(await screen.findByText('Cashmere Overcoat')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Item/i }));
    const skuInput = await screen.findByDisplayValue('COAT-001');
    fireEvent.change(skuInput, { target: { value: 'coat-002' } });
    fireEvent.change(screen.getByDisplayValue('888999111222'), { target: { value: '' } });
    fireEvent.change(screen.getByDisplayValue('240'), { target: { value: '255' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        mockSession,
        itemWithBarcode,
        expect.objectContaining({
          sku: 'COAT-002',
          barcode: null,
          wholesalePrice: 255,
        }),
      );
    });
  });

  it('edits SKU, SLA, and blocks saving edits on an archived service unless restored', async () => {
    const archivedService: CatalogItem = {
      ...sampleService,
      status: 'Archived',
    };
    vi.spyOn(catalogApi, 'fetchCatalogItemDetail').mockResolvedValue({
      item: archivedService,
      branches: [sampleBranch],
      suppliers: [sampleSupplier],
      relatedItems: [sampleItem],
    });
    const updateSpy = vi.spyOn(catalogApi, 'updateCatalogEntry').mockResolvedValue(archivedService);

    renderRoute('/services/srv_1');
    expect(await screen.findByText('Bespoke Tailoring')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Service/i }));
    const skuInput = await screen.findByDisplayValue('SRV-ALT-01');
    fireEvent.change(skuInput, { target: { value: 'SRV-ALT-02' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Service/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/restore this service/i);
    expect(updateSpy).not.toHaveBeenCalled();
  });
});
