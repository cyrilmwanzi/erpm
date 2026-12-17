import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '@/lib/auth';
import * as authLib from '@/lib/auth';
import {
  archiveBranchLocation,
  assignStaffToBranch,
  type BranchStaffMemberRow,
  createBranchLocation,
  deleteBranchZone,
  fetchBranchDetailData,
  fetchBranchesDirectoryData,
  mapApiLocationToErpBranch,
  restoreBranchLocation,
  unassignStaffFromBranch,
  updateBranchLocation,
  upsertBranchZone,
} from '@/lib/branches-api';

const mockSession: AuthSession = {
  user: { id: 'usr_1', name: 'Ava Chen', email: 'ava@scace.test', role: 'owner' },
  tokens: {
    accessToken: 'tok_live_123',
    expiresAt: Date.now() + 3600_000,
    tokenType: 'Bearer',
    scope: 'openid',
  },
  organization: { id: 'org_1', name: 'Scace Flagship', slug: 'scace-flagship' },
  organizations: [{ id: 'org_1', name: 'Scace Flagship', slug: 'scace-flagship' }],
  apiBaseUrl: 'https://api.scace.test',
  authPortalUrl: 'https://auth.scace.test',
};

function makeRawLocation(overrides: Record<string, unknown> = {}) {
  return {
    id: 'loc_1',
    organizationId: 'org_1',
    code: 'EWR-01',
    name: 'Newark Distribution Hub',
    type: 'WAREHOUSE' as const,
    status: 'ACTIVE' as const,
    isDefault: true,
    addressLine1: '10 Dock Rd',
    addressLine2: null,
    city: 'Newark',
    state: 'NJ',
    postalCode: '07102',
    country: 'US',
    timezone: 'America/New_York',
    latitude: null,
    longitude: null,
    geofenceRadiusMeters: null,
    phone: '+1 201 555 0100',
    email: 'ewr@scace.test',
    metadata: {
      erp: {
        facilitySubtype: 'Hub',
        capacityTotal: 8000,
        operatingHours: 'Mon–Sat, 06:00–20:00 EST',
        defaultReceivingZone: 'ZONE-01',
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
      },
    },
    createdByUserId: 'usr_1',
    updatedByUserId: 'usr_1',
    archivedAt: null,
    archivedByUserId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('branches-api live integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('aggregates live locations, balances, valuation, and status counts in directory fetch', async () => {
    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      locations: {
        listLocations: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            makeRawLocation(),
            makeRawLocation({
              id: 'loc_2',
              code: 'SOHO-01',
              name: 'SoHo Flagship',
              type: 'RETAIL_STORE',
              status: 'INACTIVE',
              isDefault: false,
              metadata: { erp: { facilitySubtype: 'Flagship', capacityTotal: 1800 } },
            }),
          ],
          nextCursor: null,
        }),
      },
      inventory: {
        listBalances: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'bal_1',
              organizationId: 'org_1',
              itemId: 'itm_1',
              locationId: 'loc_1',
              onHandQty: 120,
              reservedQty: 20,
              availableQty: 100,
              updatedAt: '2026-02-10T00:00:00.000Z',
            },
          ],
          nextCursor: null,
        }),
      },
      items: {
        listItems: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'itm_1',
              sku: 'COAT-001',
              name: 'Wool Overcoat',
              type: 'SELLABLE',
              status: 'ACTIVE',
              unitOfMeasure: 'unit',
              currency: 'USD',
              costPriceCents: 10000,
              salePriceCents: 28000,
              reorderPoint: 15,
              variantKind: 'STANDARD',
              metadata: null,
            },
          ],
          nextCursor: null,
        }),
      },
      organizations: {
        getCurrentOrganization: vi.fn().mockResolvedValue({
          settings: { defaultCurrency: 'USD' },
        }),
      },
    } as never);

    const directory = await fetchBranchesDirectoryData(mockSession);

    expect(directory.activeCount).toBe(1);
    expect(directory.inactiveCount).toBe(1);
    expect(directory.archivedCount).toBe(0);
    expect(directory.totalUnitsAcrossNetwork).toBe(120);
    expect(directory.totalSkuPositions).toBe(1);
    expect(directory.branches[0]).toMatchObject({
      id: 'loc_1',
      code: 'EWR-01',
      type: 'Hub',
      totalUnits: 120,
      storedSkuCount: 1,
      inventoryValueCents: 1200000,
      utilizationPct: 2,
    });
    expect(directory.branches[1]).toMatchObject({
      id: 'loc_2',
      type: 'Flagship',
      status: 'Maintenance',
    });
  });

  it('creates branch location with sanitized code, subtype, and default storage zone', async () => {
    const createLocation = vi.fn().mockImplementation(async (payload: Record<string, unknown>) =>
      makeRawLocation({
        id: 'loc_new',
        code: payload.code,
        name: payload.name,
        type: payload.type,
        isDefault: payload.isDefault,
        metadata: payload.metadata,
      }),
    );

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      locations: { createLocation },
    } as never);

    const created = await createBranchLocation(mockSession, {
      code: 'br bos 08',
      name: 'Back Bay Flagship',
      type: 'Flagship',
      city: 'Boston',
      state: 'MA',
      capacityTotal: 2200,
      isDefault: true,
    });

    expect(createLocation).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'BR-BOS-08',
        name: 'Back Bay Flagship',
        type: 'RETAIL_STORE',
        status: 'ACTIVE',
        isDefault: true,
      }),
    );
    expect(created.type).toBe('Flagship');
    expect(created.capacityTotal).toBe(2200);
    expect(created.zones).toHaveLength(1);
    expect(created.zones[0]?.code).toBe('ZONE-01');
  });

  it('hydrates branch detail including balances, staff, open POs, and transfers', async () => {
    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      locations: {
        getLocation: vi.fn().mockResolvedValue(makeRawLocation()),
        listLocations: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [makeRawLocation()],
          nextCursor: null,
        }),
      },
      inventory: {
        listBalances: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'bal_1',
              itemId: 'itm_1',
              locationId: 'loc_1',
              onHandQty: 45,
              reservedQty: 5,
              availableQty: 40,
              updatedAt: '2026-02-12T00:00:00.000Z',
            },
          ],
          nextCursor: null,
        }),
        listTransfers: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'tr_1',
              transferNumber: 'TR-100',
              fromLocationId: 'loc_1',
              fromLocation: { id: 'loc_1', code: 'EWR-01', name: 'Newark Hub' },
              toLocationId: 'loc_2',
              toLocation: { id: 'loc_2', code: 'SOHO-01', name: 'SoHo Flagship' },
              status: 'IN_TRANSIT',
              priority: 'HIGH',
              lines: [
                {
                  id: 'trl_1',
                  itemId: 'itm_1',
                  quantity: 15,
                  requestedQty: 15,
                  dispatchedQty: 15,
                  receivedQty: 0,
                },
              ],
              createdAt: '2026-02-10T00:00:00.000Z',
            },
          ],
          nextCursor: null,
        }),
      },
      items: {
        listItems: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'itm_1',
              sku: 'KNIT-001',
              name: 'Merino Crewneck',
              type: 'SELLABLE',
              status: 'ACTIVE',
              unitOfMeasure: 'unit',
              currency: 'USD',
              costPriceCents: 4000,
              salePriceCents: 12000,
              reorderPoint: 10,
              variantKind: 'STANDARD',
              metadata: { erp: { category: 'Knitwear' } },
            },
          ],
          nextCursor: null,
        }),
      },
      staff: {
        listStaff: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'stf_1',
              organizationId: 'org_1',
              employeeCode: 'EMP-01',
              firstName: 'Jordan',
              lastName: 'Blake',
              displayName: 'Jordan Blake',
              workEmail: 'jordan@scace.test',
              phone: null,
              jobTitle: 'Warehouse Lead',
              department: { id: 'd_1', name: 'Logistics', code: 'LOG' },
              locationId: 'loc_1',
              employmentType: 'FULL_TIME',
              status: 'ACTIVE',
              metadata: null,
            },
            {
              id: 'stf_2',
              organizationId: 'org_1',
              employeeCode: 'EMP-02',
              firstName: 'Elena',
              lastName: 'Rostova',
              displayName: 'Elena Rostova',
              workEmail: 'elena@scace.test',
              phone: null,
              jobTitle: 'Store Manager',
              department: { id: 'd_2', name: 'Retail', code: 'RET' },
              locationId: 'loc_2',
              employmentType: 'FULL_TIME',
              status: 'ACTIVE',
              metadata: null,
            },
          ],
          nextCursor: null,
        }),
      },
      purchaseOrders: {
        listPurchaseOrders: vi.fn().mockResolvedValue({
          organizationId: 'org_1',
          items: [
            {
              id: 'po_1',
              poNumber: 'PO-2026-01',
              supplierId: 'sup_1',
              supplier: { id: 'sup_1', name: 'Apex Textile', code: 'APEX' },
              locationId: 'loc_1',
              status: 'SUBMITTED',
              currency: 'USD',
              totalCents: 180000,
              expectedAt: '2026-03-01T00:00:00.000Z',
              createdAt: '2026-02-01T00:00:00.000Z',
            },
          ],
          nextCursor: null,
        }),
      },
      organizations: {
        getAuditLogs: vi.fn().mockResolvedValue({ items: [] }),
        getCurrentOrganization: vi.fn().mockResolvedValue({
          settings: { defaultCurrency: 'USD' },
        }),
      },
    } as never);

    const detail = await fetchBranchDetailData(mockSession, 'loc_1');
    expect(detail).not.toBeNull();
    expect(detail?.storedSkuCount).toBe(1);
    expect(detail?.totalUnitsStored).toBe(45);
    expect(detail?.assignedStaff).toHaveLength(1);
    expect(detail?.unassignedStaff).toHaveLength(1);
    expect(detail?.inboundPurchaseOrders).toHaveLength(1);
    expect(detail?.transfers).toHaveLength(1);
  });

  it('persists zone upsert/delete, settings update, archive, restore, and staff assignment', async () => {
    const branch = mapApiLocationToErpBranch(makeRawLocation());
    const updateLocation = vi.fn().mockImplementation(async (_id, body: Record<string, unknown>) =>
      makeRawLocation({
        ...(body.name ? { name: body.name } : {}),
        ...(body.metadata ? { metadata: body.metadata } : {}),
      }),
    );
    const archiveLocation = vi
      .fn()
      .mockResolvedValue(makeRawLocation({ status: 'ARCHIVED', isDefault: false }));
    const restoreLocation = vi.fn().mockResolvedValue(makeRawLocation({ status: 'ACTIVE' }));
    const updateStaff = vi.fn().mockResolvedValue({});

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      locations: {
        updateLocation,
        archiveLocation,
        restoreLocation,
      },
      staff: {
        updateStaff,
      },
    } as never);

    const updatedWithZone = await upsertBranchZone(mockSession, branch, {
      code: 'ZONE-02',
      name: 'Cold Storage Dock',
      temperature: '4°C',
      racks: 12,
      utilizationPct: 30,
      status: 'Receiving',
    });
    expect(updatedWithZone.zones).toHaveLength(2);

    await expect(
      upsertBranchZone(mockSession, updatedWithZone, {
        code: 'ZONE-01',
        name: 'Duplicate',
        temperature: '20°C',
        racks: 10,
        utilizationPct: 10,
        status: 'Operational',
      }),
    ).rejects.toThrow(/already exists/i);

    const afterDelete = await deleteBranchZone(mockSession, updatedWithZone, 'zn_1');
    expect(afterDelete.zones).toHaveLength(1);

    await updateBranchLocation(mockSession, branch, {
      name: 'Newark Mega Hub',
      erpPatch: { capacityTotal: 10000 },
    });
    expect(updateLocation).toHaveBeenCalledWith(
      'loc_1',
      expect.objectContaining({ name: 'Newark Mega Hub' }),
    );

    const staffMember: BranchStaffMemberRow = {
      id: 'stf_2',
      employeeCode: 'EMP-02',
      displayName: 'Elena Rostova',
      initials: 'ER',
      avatarColor: '#2563EB',
      workEmail: 'elena@scace.test',
      phone: null,
      jobTitle: 'Manager',
      departmentName: 'Retail',
      apiStatus: 'ACTIVE',
      statusLabel: 'Active',
      employmentType: 'FULL_TIME',
      employmentLabel: 'Full-Time',
      locationId: 'loc_2',
      scope: 'Primary',
      zones: 'All Active Zones',
      branchAssignments: [{ branchId: 'loc_2', zones: 'All Active Zones', scope: 'Primary' }],
      rawMetadata: null,
    };

    await assignStaffToBranch(mockSession, 'loc_1', staffMember, {
      scope: 'Primary',
      zones: 'Dock & Racks',
    });
    expect(updateStaff).toHaveBeenCalledWith(
      'stf_2',
      expect.objectContaining({
        locationId: 'loc_1',
        metadata: expect.objectContaining({
          erp: expect.objectContaining({
            assignedBranches: [
              { branchId: 'loc_1', zones: 'Dock & Racks', scope: 'Primary' },
              { branchId: 'loc_2', zones: 'All Active Zones', scope: 'Secondary' },
            ],
          }),
        }),
      }),
    );

    await unassignStaffFromBranch(mockSession, 'loc_2', staffMember);
    expect(updateStaff).toHaveBeenCalledWith(
      'stf_2',
      expect.objectContaining({
        locationId: null,
      }),
    );

    const archived = await archiveBranchLocation(mockSession, 'loc_1', 'End of lease');
    expect(archived.apiStatus).toBe('ARCHIVED');
    const restored = await restoreBranchLocation(mockSession, 'loc_1', 'ACTIVE');
    expect(restored.apiStatus).toBe('ACTIVE');
  });
});
