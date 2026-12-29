import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomersView } from '@/src/components/pos/CustomersView';
import { MobileMoneyDialog } from '@/src/components/pos/MobileMoneyDialog';
import { SalesRegisterView } from '@/src/components/pos/SalesRegisterView';
import { SignInView } from '@/src/components/pos/SignInView';
import { ThermalReceiptDialog } from '@/src/components/pos/ThermalReceiptDialog';
import * as utils from '@/src/lib/utils';
import {
  centsToCurrency,
  currencyToCents,
  mapScaceAddonGroups,
  mapScaceCustomer,
  mapScaceItemsAndBalancesToProducts,
  mapScaceReceipt,
  mapScaceShiftWorkspace,
  normalizeKenyaMpesaPhone,
  scaceBridge,
} from '@/src/services/scaceBridge';
import {
  BROWSER_STORAGE_KEYS,
  clearBrowserPairing,
  clearWebOAuthSession,
  createScaceClient,
  onScaceSessionExpired,
  persistBrowserCheckInToken,
  persistBrowserPairing,
  persistWebOAuthSession,
  scaceSdk,
} from '@/src/services/scaceSdk';
import { tauriBackend } from '@/src/services/tauriBackend';
import { SEED_CUSTOMERS, SEED_PRODUCTS, SEED_RECEIPTS, SEED_SETTINGS, SEED_SHIFT } from '@/src/services/seedData';
import type { CartState, Customer, ScacePendingMpesaCheckout } from '@/src/types/pos';

describe('Scace Cloud SDK & Bridge', () => {
  beforeEach(() => {
    clearBrowserPairing();
    clearWebOAuthSession();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    onScaceSessionExpired(null);
  });

  it('attaches device credential, check-in token, and X-Location-Id headers and clears token on 403 DEVICE_CHECKIN_REQUIRED', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 'DEVICE_CHECKIN_REQUIRED',
            message: 'Cashier session expired',
          }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json', 'x-request-id': 'req-403' },
          },
        ),
      );

    const expiredSpy = vi.fn();
    onScaceSessionExpired(expiredSpy);

    persistBrowserPairing({
      apiBaseUrl: 'https://api.scace.io',
      credential: 'scace_dev_secret_123',
      locationId: 'loc-nairobi-01',
    });
    persistBrowserCheckInToken('scace_dchk_live_456');

    await scaceSdk.items.listItems({ limit: 10 });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url1, init1] = fetchSpy.mock.calls[0];
    const headers1 = new Headers(init1?.headers);
    expect(String(url1)).toContain('https://api.scace.io/api/v1/items');
    expect(headers1.get('Authorization')).toBe('Bearer scace_dev_secret_123');
    expect(headers1.get('X-Device-Checkin-Token')).toBe('scace_dchk_live_456');
    expect(headers1.get('X-Location-Id')).toBe('loc-nairobi-01');

    await expect(
      scaceSdk.orders.posCheckout({
        orderNumber: 'POS-1',
        locationId: 'loc-nairobi-01',
        lines: [],
      }),
    ).rejects.toThrow(/cashier session expired/i);

    expect(sessionStorage.getItem(BROWSER_STORAGE_KEYS.checkInToken)).toBeNull();
    expect(expiredSpy).toHaveBeenCalledTimes(1);
  });

  it('throws DEVICE_NOT_INITIALIZED before hitting network if unpaired', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const client = createScaceClient({ baseUrl: 'https://api.scace.io' });

    const res = await client.safe(client.devices.getCurrentContext());
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('DEVICE_NOT_INITIALIZED');
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('converts minor units, normalizes Kenya M-Pesa phone numbers, and maps Scace catalog + balances + addons + shift workspace', () => {
    expect(centsToCurrency(12550)).toBe(125.5);
    expect(currencyToCents(125.5)).toBe(12550);
    expect(normalizeKenyaMpesaPhone('0712 348 910')).toBe('254712348910');
    expect(normalizeKenyaMpesaPhone('+254 712 348 910')).toBe('254712348910');
    expect(normalizeKenyaMpesaPhone('712348910')).toBe('254712348910');

    const products = mapScaceItemsAndBalancesToProducts(
      {
        items: [
          {
            id: 'tpl-1',
            variantKind: 'TEMPLATE',
            name: 'Rugged Terminal Template',
            sku: 'TPL-1',
          },
          {
            id: 'var-1',
            variantKind: 'VARIANT',
            parentItemId: 'tpl-1',
            variantName: '4G LTE',
            sku: 'SKU-VAR-1',
            sellingPriceCents: 45000,
          },
          {
            id: 'std-1',
            variantKind: 'STANDARD',
            name: 'Thermal Roll Pack',
            sku: 'SKU-STD-1',
            sellingPriceCents: 1200,
            category: { name: 'Supplies' },
          },
        ],
      },
      {
        balances: [
          { itemId: 'var-1', availableQty: 8 },
          { itemId: 'std-1', onHandQty: 25, reservedQty: 5 },
        ],
      },
    );

    expect(products).toHaveLength(2);
    const variantProduct = products.find((p) => p.scaceTemplateId === 'tpl-1');
    expect(variantProduct?.variants).toHaveLength(1);
    expect(variantProduct?.variants?.[0]).toMatchObject({
      id: 'var-1',
      label: '4G LTE',
      unitPrice: 450,
      stockCount: 8,
    });
    const stdProduct = products.find((p) => p.id === 'std-1');
    expect(stdProduct?.unitPrice).toBe(12);
    expect(stdProduct?.stockCount).toBe(20);

    const mappedAddons = mapScaceAddonGroups({
      addonGroups: [
        {
          id: 'grp-1',
          name: 'Hardware Protection',
          required: true,
          minSelections: 1,
          maxSelections: 1,
          options: [
            { id: 'opt-1', name: '1-Year Care', extraPriceCents: 1500, isActive: true },
            { id: 'opt-disabled', name: 'Hidden', extraPriceCents: 500, isActive: false },
          ],
        },
      ],
    });
    expect(mappedAddons.addonGroups[0].options).toHaveLength(1);
    expect(mappedAddons.addons[0].price).toBe(15);

    const ws = mapScaceShiftWorkspace({
      activeAttendance: { id: 'att-99', status: 'ON_BREAK', clockInAt: '2026-12-10T07:00:00Z' },
      activeShift: { id: 'sh-1', name: 'Morning Cashier Shift' },
    });
    expect(ws).toMatchObject({
      attendanceId: 'att-99',
      status: 'ON_BREAK',
      shiftName: 'Morning Cashier Shift',
    });
  });

  it('recovers committed cash receipt after 409 conflict using deterministic orderNumber lookup', async () => {
    persistBrowserPairing({
      apiBaseUrl: 'https://api.scace.io',
      credential: 'scace_dev_secret_123',
      locationId: 'loc-1',
    });
    persistBrowserCheckInToken('scace_dchk_live_456');

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 'CONFLICT', message: 'Duplicate orderNumber' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            orders: [{ id: 'ord-99', orderNumber: 'POS-20261210-ABCD12', receipts: [{ id: 'rec-99' }] }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            receipt: {
              id: 'rec-99',
              orderId: 'ord-99',
              receiptNumber: 'RCP-0099',
              totalCents: 50000,
              subtotalCents: 50000,
              cashTenderedCents: 50000,
              paymentMethod: 'CASH',
              lines: [{ itemId: 'p-1', name: 'Scanner', quantity: 1, unitPriceCents: 50000 }],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const result = await scaceBridge.checkoutCash({
      orderNumber: 'POS-20261210-ABCD12',
      locationId: 'loc-1',
      items: [
        {
          productId: 'p-1',
          sku: 'SKU-1',
          name: 'Scanner',
          unitPrice: 500,
          quantity: 1,
          lineTotal: 500,
        },
      ],
      cashTendered: 500,
      branchName: 'Nairobi HQ',
      cashierName: 'Amina',
    });

    expect(result.receipt.receiptNumber).toBe('RCP-0099');
    expect(result.receipt.cloudReceiptId).toBe('rec-99');
    expect(result.receipt.totalAmount).toBe(500);
  });

  it('persists held orders, stock transfer requests, delivery QC + multipart files, preorders, and receipt refunds via Scace SDK', async () => {
    persistBrowserPairing({
      apiBaseUrl: 'https://api.scace.io',
      credential: 'scace_dev_secret_123',
      locationId: 'loc-main',
    });
    persistBrowserCheckInToken('scace_dchk_live_456');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // 1. holdOrder
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            order: {
              id: 'ord-hold-1',
              orderNumber: 'POS-HOLD-01',
              totalCents: 15000,
              lines: [{ itemId: 'item-1', sku: 'SKU-1', description: 'Label Roll', quantity: 2, unitPriceCents: 7500 }],
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      // 2. createStockTransferRequest
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            transferRequest: {
              id: 'tr-1',
              requestNumber: 'REQ-3108',
              fromLocationId: 'loc-wh',
              toLocationId: 'loc-main',
              status: 'SUBMITTED',
              priority: 'URGENT',
              lines: [{ item: { sku: 'SKU-1', name: 'Label Roll' }, requestedQty: 10 }],
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      // 3. submitQcInspection
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      // 4. acceptDelivery
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            delivery: {
              id: 'del-10',
              status: 'ACCEPTED',
              poNumber: 'PO-10',
              receiptNumber: 'GRN-10',
              lines: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      // 5. uploadDeliveryAttachment (multipart)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            attachment: {
              id: 'att-55',
              storedObjectId: 'obj-55',
              fileName: 'waybill.pdf',
              mimeType: 'application/pdf',
              sizeBytes: 1200,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      // 6. refundReceipt
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            receipt: {
              id: 'rec-55',
              receiptNumber: 'RCP-0055',
              status: 'VOIDED',
              totalCents: 15000,
              lines: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const held = await scaceBridge.holdOrder({
      orderNumber: 'POS-HOLD-01',
      locationId: 'loc-main',
      items: [
        {
          productId: 'item-1',
          sku: 'SKU-1',
          name: 'Label Roll',
          unitPrice: 75,
          quantity: 2,
          lineTotal: 150,
        },
      ],
    });
    expect(held.id).toBe('ord-hold-1');
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/api/v1/orders/pos/hold');

    const createdReq = await scaceBridge.createStockTransferRequest({
      request: {
        requestId: 'REQ-3108',
        priority: 'Urgent',
        sourceWarehouse: 'Warehouse B',
        sku: 'SKU-1',
        quantity: 10,
        neededBy: '2026-12-20',
        requestedBy: 'Amina',
        notes: 'Need urgently',
      },
      fromLocationId: 'loc-wh',
      toLocationId: 'loc-main',
      itemId: 'item-1',
    });
    expect(createdReq[0].requestId).toBe('REQ-3108');
    expect(String(fetchSpy.mock.calls[1][0])).toContain('/api/v1/inventory/transfer-requests');

    const acceptedDel = await scaceBridge.submitDeliveryQcAndAccept(
      {
        id: 'del-10',
        poNumber: 'PO-10',
        grnNumber: 'GRN-10',
        supplierName: 'Acme',
        deliveredAt: '2026-12-10',
        status: 'Pending QC Sign-Off',
        inspectorName: 'Amina',
        batchRef: 'LOT-1',
        qcNotes: 'Good',
        checklistPackaging: true,
        checklistBatch: true,
        checklistQuantities: true,
        checklistNoDamage: true,
        lines: [
          {
            deliveryLineId: 'dline-1',
            productId: 'item-1',
            sku: 'SKU-1',
            name: 'Label Roll',
            unitPrice: 75,
            orderedQty: 10,
            deliveredQty: 10,
            passedQty: 10,
            damagedQty: 0,
          },
        ],
      },
      { acceptAfterQc: true, locationId: 'loc-main' },
    );
    expect(acceptedDel.status).toBe('Posted to Branch');

    const uploaded = await scaceBridge.uploadDeliveryAttachment({
      deliveryId: 'del-10',
      fileName: 'waybill.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1200,
      dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
      source: 'web',
    });
    expect(uploaded.objectId).toBe('obj-55');
    const uploadedForm = fetchSpy.mock.calls[4][1]?.body as FormData;
    expect(uploadedForm).toBeInstanceOf(FormData);
    expect(uploadedForm.get('caption')).toBe('Uploaded via web');
    expect(uploadedForm.get('notes')).toBeNull();

    const refunded = await scaceBridge.refundReceipt(
      'rec-55',
      { managerPin: '654321' },
      'Nairobi HQ',
      'Amina',
    );
    expect(refunded.status).toBe('Refunded');
    expect(String(fetchSpy.mock.calls[5][0])).toContain('/api/v1/receipts/rec-55/refund');
  });

  it('maps real backend /api/v1/work-shifts/my-workspace payloads and passes shiftId & checklist items on clock-in/out', async () => {
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(false);
    persistWebOAuthSession({
      authKind: 'bearer',
      accessToken: 'sess_tok_1',
      apiBaseUrl: 'https://api.scace.io',
      organizationId: 'org-1',
    });

    const realWorkspace = {
      staff: {
        id: 'staff-1',
        displayName: 'Amina Hassan',
        employeeCode: 'EMP-01',
      },
      activeAttendance: null,
      activeOrUpcomingShift: {
        id: 'shift-101',
        shiftNumber: 'SH-2026-09',
        title: 'Morning Counter Shift',
        startAt: '2026-12-11T08:00:00.000Z',
        endAt: '2026-12-11T17:00:00.000Z',
        status: 'PUBLISHED',
        location: { id: 'loc-nbo', name: 'Nairobi Flagship' },
        workCenter: { id: 'wc-1', name: 'Counter Till #1' },
      },
      policy: {
        requireScheduledShiftForClockIn: true,
        geofenceRequired: false,
        deviceCheckInRequired: false,
      },
      checkInReadiness: {
        canClockIn: true,
        reasons: [],
        windowOpensAt: '2026-12-11T07:45:00.000Z',
        windowClosesAt: '2026-12-11T09:00:00.000Z',
      },
    };

    const mapped = mapScaceShiftWorkspace(realWorkspace);
    expect(mapped).toMatchObject({
      shiftId: 'shift-101',
      shiftNumber: 'SH-2026-09',
      shiftName: 'Morning Counter Shift',
      shiftStatus: 'PUBLISHED',
      shiftLocationName: 'Nairobi Flagship',
      workCenterName: 'Counter Till #1',
      staffId: 'staff-1',
      staffName: 'Amina Hassan',
      employeeCode: 'EMP-01',
      hasStaffProfile: true,
      hasAvailableShift: true,
      canClockIn: true,
      status: 'OFF_SHIFT',
      attendanceId: null,
    });

    const missingStaffMapped = mapScaceShiftWorkspace({
      staff: null,
      activeAttendance: null,
      activeOrUpcomingShift: null,
      checkInReadiness: { canClockIn: false, reasons: ['No staff profile linked to caller.'] },
    });
    expect(missingStaffMapped.hasStaffProfile).toBe(false);
    expect(missingStaffMapped.hasAvailableShift).toBe(false);
    expect(missingStaffMapped.canClockIn).toBe(false);
    expect(missingStaffMapped.readinessReasons).toEqual(['No staff profile linked to caller.']);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ attendance: { id: 'att-77', status: 'CLOCKED_IN' } }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...realWorkspace,
            activeAttendance: {
              id: 'att-77',
              shiftId: 'shift-101',
              status: 'CLOCKED_IN',
              clockedInAt: '2026-12-11T08:02:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ attendance: { id: 'att-77', status: 'CLOCKED_OUT' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(realWorkspace), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const clockedIn = await scaceBridge.clockInShift({
      shiftId: 'shift-101',
      locationId: 'loc-nbo',
      verificationMethod: 'SELF',
    });
    expect(clockedIn.status).toBe('CLOCKED_IN');
    expect(clockedIn.attendanceId).toBe('att-77');
    const clockInBody = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body ?? '{}'));
    expect(clockInBody).toMatchObject({
      shiftId: 'shift-101',
      locationId: 'loc-nbo',
      verificationMethod: 'SELF',
    });

    const clockedOut = await scaceBridge.clockOutShift('att-77', 'Till balanced', [
      { label: 'Counted cash drawer', completed: true },
    ]);
    expect(clockedOut.status).toBe('OFF_SHIFT');
    const clockOutBody = JSON.parse(String(fetchSpy.mock.calls[2][1]?.body ?? '{}'));
    expect(clockOutBody.handoverChecklist).toEqual([
      { id: 'chk-1', label: 'Counted cash drawer', done: true },
    ]);
  });

  it('supports Web Email sign-in, bearer vs OAuth2 org switching, and Desktop account auth status normalization', async () => {
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(false);
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            token: 'ba_session_tok',
            user: { id: 'usr-1', name: 'Amina', email: 'amina@scace.io' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: { id: 'usr-1', name: 'Amina', email: 'amina@scace.io' },
            activeOrganizationId: 'org-1',
            organizations: [
              { id: 'org-1', name: 'Meridian Retail', role: 'OWNER' },
              { id: 'org-2', name: 'East Coast Hub', role: 'MANAGER' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'org-2', name: 'East Coast Hub' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ locations: [{ id: 'loc-mba', name: 'Mombasa Branch' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const profile = await scaceBridge.signInWebWithEmail({
      apiBaseUrl: 'https://api.scace.io',
      email: 'amina@scace.io',
      password: 'secret-password',
    });
    expect(profile.user.email).toBe('amina@scace.io');
    expect(profile.activeOrganizationId).toBe('org-1');
    expect(scaceSdk.getAuthType()).toBe('bearer');

    const switched = await scaceBridge.switchWebOrganization('org-2');
    expect(switched.requiresOAuthReauth).toBe(false);
    expect(switched.locations[0]?.id).toBe('loc-mba');

    // Now simulate OAuth2 token bound to org-1 switching to org-2
    persistWebOAuthSession({
      authKind: 'oauth2',
      accessToken: 'oauth_org1',
      tokenOrganizationId: 'org-1',
      organizationId: 'org-1',
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
    });
    const reauthSwitch = await scaceBridge.switchWebOrganization('org-2');
    expect(reauthSwitch.requiresOAuthReauth).toBe(true);
    expect(reauthSwitch.authorizeUrl).toContain('organization_id=org-2');

    // Desktop Tauri normalization for USER_SESSION
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(true);
    vi.spyOn(tauriBackend, 'posGetAuthStatus').mockResolvedValueOnce({
      paired: false,
      authMethod: 'user_session',
      hasCheckinToken: false,
      hasUserSession: true,
      apiBaseUrl: 'https://api.scace.io',
      boundLocationId: 'loc-mba',
      boundOrganizationId: 'org-2',
    });
    const status = await scaceBridge.getMachineAuthStatus();
    expect(status).toMatchObject({
      isPaired: false,
      authKind: 'USER_SESSION',
      hasUserSession: true,
      boundLocationId: 'loc-mba',
      boundOrganizationId: 'org-2',
    });
    expect(fetchSpy).toHaveBeenCalledTimes(4);
  });
});

describe('Scace Cloud UI Flows', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses Web OAuth PKCE redirect + organization/branch selection exclusively in browser runtime with no demo mode', async () => {
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(false);
    const onStartWebOAuth = vi.fn().mockResolvedValue(undefined);
    const onSelectWebOrganization = vi.fn().mockResolvedValue(undefined);
    const onConfirmWebBranch = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <SignInView
        apiBaseUrl="https://api.scace.io"
        authPortalUrl="https://auth.scace.io"
        onStartWebOAuth={onStartWebOAuth}
      />,
    );

    expect(screen.queryByRole('button', { name: /switch to local demo/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/setup code or setup token/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /device code/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /sign in with scace auth/i }));
    await waitFor(() =>
      expect(onStartWebOAuth).toHaveBeenCalledWith({
        apiBaseUrl: 'https://api.scace.io',
        authPortalUrl: 'https://auth.scace.io',
      }),
    );

    rerender(
      <SignInView
        webUser={{ id: 'usr-1', name: 'Amina Hassan', email: 'amina@scace.io' }}
        organizations={[
          { id: 'org-1', name: 'Meridian Retail', role: 'OWNER' },
          { id: 'org-2', name: 'East Coast Hub', role: 'CASHIER' },
        ]}
        selectedOrganizationId="org-1"
        locations={[
          { id: 'loc-nairobi', code: 'NBO-01', name: 'Nairobi Flagship' },
          { id: 'loc-mombasa', code: 'MBA-02', name: 'Mombasa Branch' },
        ]}
        selectedLocationId="loc-nairobi"
        onSelectWebOrganization={onSelectWebOrganization}
        onConfirmWebBranch={onConfirmWebBranch}
      />,
    );

    expect(screen.getByText(/select workspace & branch/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /open register/i }));
    await waitFor(() => expect(onConfirmWebBranch).toHaveBeenCalledWith('loc-nairobi'));
  });

  it('requires Setup Code / Token exclusively on unprovisioned Desktop Tauri runtime before Cashier PIN Check-In', async () => {
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(true);

    const onPairTerminal = vi.fn().mockResolvedValue(undefined);
    const onOperatorCheckIn = vi
      .fn()
      .mockRejectedValueOnce(new Error('Multiple staff share that PIN. Provide employee code.'))
      .mockResolvedValueOnce(undefined);

    const { rerender } = render(
      <SignInView
        isPaired={false}
        onPairTerminal={onPairTerminal}
        onOperatorCheckIn={onOperatorCheckIn}
      />,
    );

    expect(screen.queryByRole('button', { name: /sign in with scace auth/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /switch to local demo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /device code/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /account sign-in/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/scace api host/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/setup code or setup token/i), {
      target: { value: 'ABCD-1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: /initialize & pair terminal/i }));

    await waitFor(() =>
      expect(onPairTerminal).toHaveBeenCalledWith(
        expect.objectContaining({
          setupCode: 'ABCD-1234',
        }),
      ),
    );

    // Paired state transitions to Cashier PIN / Badge Check-In
    rerender(
      <SignInView
        isPaired={true}
        deviceContext={{
          device: {
            id: 'dev-1',
            deviceCode: 'POS-01',
            name: 'Counter Till #1',
            deviceType: 'POS_TERMINAL',
            status: 'ACTIVE',
          },
          branch: { id: 'loc-1', name: 'Nairobi Flagship' },
          requireUserCheckIn: true,
        }}
        onPairTerminal={onPairTerminal}
        onOperatorCheckIn={onOperatorCheckIn}
      />,
    );

    fireEvent.change(screen.getByLabelText(/cashier pin/i), { target: { value: '4829' } });
    fireEvent.click(screen.getByRole('button', { name: /check in & open register/i }));

    await waitFor(() =>
      expect(screen.getByLabelText(/employee code \(disambiguation\)/i)).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText(/employee code \(disambiguation\)/i), {
      target: { value: 'EMP-014' },
    });
    fireEvent.click(screen.getByRole('button', { name: /check in & open register/i }));

    await waitFor(() =>
      expect(onOperatorCheckIn).toHaveBeenLastCalledWith({
        pin: '4829',
        employeeCode: 'EMP-014',
      }),
    );
  });

  it('handles async Cloud M-Pesa STK flow, Verify Status Now, Sandbox Simulator, and Cancel & Switch to Cash', async () => {
    const pending: ScacePendingMpesaCheckout = {
      orderId: 'ord-stk-1',
      orderNumber: 'POS-20261210-STK01',
      totalDue: 1200,
      customerMessage: 'Accept M-Pesa prompt on 254712348910',
      simulated: true,
      transaction: {
        id: 'tx-stk-1',
        transactionNumber: 'TXN-001',
        status: 'PENDING',
        amountCents: 120000,
        phoneNumber: '254712348910',
      },
    };

    const onStartCloudStk = vi.fn().mockResolvedValue(pending);
    const onVerifyCloudStatus = vi.fn().mockResolvedValue({
      ...pending.transaction,
      status: 'PENDING',
    });
    const onSimulateCloudCallback = vi.fn().mockResolvedValue(undefined);
    const onPollCloudTransaction = vi.fn().mockResolvedValue({
      ...pending.transaction,
      status: 'SUCCEEDED',
      mpesaReceiptNumber: 'UBK40912ZX',
    });
    const onCloudStkSettled = vi.fn().mockResolvedValue(undefined);
    const onCancelCloudOrder = vi.fn().mockResolvedValue(undefined);
    const onSwitchToCash = vi.fn();

    render(
      <MobileMoneyDialog
        open
        onOpenChange={vi.fn()}
        orderNumber="POS-20261210-STK01"
        tillNumber="409281"
        totalDue={1200}
        onConfirm={vi.fn().mockResolvedValue(undefined)}
        onStartCloudStk={onStartCloudStk}
        onPollCloudTransaction={onPollCloudTransaction}
        onVerifyCloudStatus={onVerifyCloudStatus}
        onSimulateCloudCallback={onSimulateCloudCallback}
        onCloudStkSettled={onCloudStkSettled}
        onCancelCloudOrder={onCancelCloudOrder}
        onSwitchToCash={onSwitchToCash}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /send stk push/i }));
    await waitFor(() => expect(onStartCloudStk).toHaveBeenCalledTimes(1));

    expect(screen.getByText(/awaiting m-pesa pin confirmation/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /verify status now/i }));
    await waitFor(() => expect(onVerifyCloudStatus).toHaveBeenCalledWith('tx-stk-1'));

    fireEvent.click(screen.getByRole('button', { name: /sandbox stk callback simulator/i }));
    fireEvent.click(screen.getByRole('button', { name: /simulate success/i }));

    await waitFor(() => expect(onSimulateCloudCallback).toHaveBeenCalledWith('tx-stk-1', 'SUCCESS'));
    await waitFor(() =>
      expect(onCloudStkSettled).toHaveBeenCalledWith(
        pending,
        expect.objectContaining({ status: 'SUCCEEDED', mpesaReceiptNumber: 'UBK40912ZX' }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: /cancel & switch to cash/i }));
    await waitFor(() => expect(onCancelCloudOrder).toHaveBeenCalledWith('ord-stk-1'));
    expect(onSwitchToCash).toHaveBeenCalledTimes(1);
  });

  it('supports Cashier Shift Clock-In/Out, Promo Codes, and Offline Cloud recovery in SalesRegisterView', async () => {
    const onClockInShift = vi.fn().mockResolvedValue(undefined);
    const onApplyPromoCode = vi.fn().mockResolvedValue(undefined);
    const onRetryCloudHealth = vi.fn().mockResolvedValue(undefined);
    const cart: CartState = {
      orderNumber: 'POS-20261210-XYZ123',
      customerName: 'Walk-In Customer',
      items: [
        {
          productId: 'p-01',
          sku: 'SKU-4012',
          name: 'Industrial Barcode Scanner X4',
          unitPrice: 168.5,
          quantity: 1,
          lineTotal: 168.5,
        },
      ],
      itemCount: 1,
      subtotal: 168.5,
      discountRate: 0,
      discountAmount: 0,
      taxRate: 0,
      taxAmount: 0,
      totalDue: 168.5,
      quoteCurrency: 'KES',
    };

    render(
      <SalesRegisterView
        shift={SEED_SHIFT}
        settings={SEED_SETTINGS}
        products={SEED_PRODUCTS.slice(0, 3)}
        customers={SEED_CUSTOMERS}
        cart={cart}
        heldCount={0}
        selectedTender="Cash"
        onSelectTender={vi.fn()}
        onAddToCart={vi.fn().mockResolvedValue(undefined)}
        onScanBarcode={vi.fn().mockResolvedValue(undefined)}
        onUpdateQty={vi.fn().mockResolvedValue(undefined)}
        onSelectCustomer={vi.fn().mockResolvedValue(undefined)}
        onCharge={vi.fn()}
        onHoldSale={vi.fn().mockResolvedValue(undefined)}
        onClearCart={vi.fn().mockResolvedValue(undefined)}
        onOpenDrawer={vi.fn().mockResolvedValue(undefined)}
        onOpenHeldOrders={vi.fn()}
        onOpenCameraScanner={vi.fn()}
        cloudOnline={false}
        shiftWorkspace={{ status: 'OFF_SHIFT' }}
        onRetryCloudHealth={onRetryCloudHealth}
        onClockInShift={onClockInShift}
        onApplyPromoCode={onApplyPromoCode}
      />,
    );

    expect(screen.getByText(/unable to reach api\.scace\.io/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry health/i }));
    await waitFor(() => expect(onRetryCloudHealth).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: /clock in/i }));
    await waitFor(() => expect(onClockInShift).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByPlaceholderText(/promo code/i), {
      target: { value: 'welcome10' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^apply$/i }));
    await waitFor(() => expect(onApplyPromoCode).toHaveBeenCalledWith('WELCOME10'));
  });

  it('renders Official Cloud Receipt tab inside a sandboxed iframe and triggers PDF download', async () => {
    const onLoadCloudReceiptHtml = vi.fn().mockResolvedValue('<html><body>Official Scace Receipt</body></html>');
    const onDownloadCloudReceiptPdf = vi.fn().mockResolvedValue(undefined);

    render(
      <ThermalReceiptDialog
        open
        onOpenChange={vi.fn()}
        receipt={{
          ...SEED_RECEIPTS[0],
          cloudReceiptId: 'rec-cloud-1',
        }}
        zReport={null}
        settings={SEED_SETTINGS}
        onLoadCloudReceiptHtml={onLoadCloudReceiptHtml}
        onDownloadCloudReceiptPdf={onDownloadCloudReceiptPdf}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /official cloud receipt/i }));
    await waitFor(() => expect(onLoadCloudReceiptHtml).toHaveBeenCalledWith('rec-cloud-1'));

    const iframe = await screen.findByTitle(/official receipt/i);
    expect(iframe).toHaveAttribute('sandbox', '');

    fireEvent.click(screen.getByRole('button', { name: /^pdf$/i }));
    await waitFor(() =>
      expect(onDownloadCloudReceiptPdf).toHaveBeenCalledWith('rec-cloud-1', SEED_RECEIPTS[0].receiptNumber),
    );
  });

  it('supports Email Sign-In on Web and hides Account Sign-In on unprovisioned Desktop', async () => {
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(false);
    const onSignInWebWithEmail = vi.fn().mockResolvedValue(undefined);

    const { unmount } = render(
      <SignInView
        apiBaseUrl="https://api.scace.io"
        onStartWebOAuth={vi.fn().mockResolvedValue(undefined)}
        onSignInWebWithEmail={onSignInWebWithEmail}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /email sign-in/i }));
    fireEvent.change(screen.getByLabelText(/organization email/i), {
      target: { value: 'cashier@meridian.co.ke' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'Pass1234!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in with email/i }));
    await waitFor(() =>
      expect(onSignInWebWithEmail).toHaveBeenCalledWith({
        apiBaseUrl: 'https://api.scace.io',
        email: 'cashier@meridian.co.ke',
        password: 'Pass1234!',
      }),
    );
    unmount();

    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(true);
    render(
      <SignInView
        apiBaseUrl="https://api.scace.io"
        isPaired={false}
        onPairTerminal={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.queryByRole('tab', { name: /account sign-in/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /device code/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/setup code or setup token/i)).toBeInTheDocument();
  });

  it('highlights available scheduled shift check-in in SalesRegisterView', async () => {
    const onClockInShift = vi.fn().mockResolvedValue(undefined);
    const cart: CartState = {
      orderNumber: 'POS-20261211-SHIFT1',
      customerName: 'Walk-In Customer',
      items: [],
      itemCount: 0,
      subtotal: 0,
      discountRate: 0,
      discountAmount: 0,
      taxRate: 0,
      taxAmount: 0,
      totalDue: 0,
      quoteCurrency: 'KES',
    };

    render(
      <SalesRegisterView
        shift={SEED_SHIFT}
        settings={SEED_SETTINGS}
        products={SEED_PRODUCTS.slice(0, 2)}
        customers={SEED_CUSTOMERS}
        cart={cart}
        heldCount={0}
        selectedTender="Cash"
        onSelectTender={vi.fn()}
        onAddToCart={vi.fn().mockResolvedValue(undefined)}
        onScanBarcode={vi.fn().mockResolvedValue(undefined)}
        onUpdateQty={vi.fn().mockResolvedValue(undefined)}
        onSelectCustomer={vi.fn().mockResolvedValue(undefined)}
        onCharge={vi.fn()}
        onHoldSale={vi.fn().mockResolvedValue(undefined)}
        onClearCart={vi.fn().mockResolvedValue(undefined)}
        onOpenDrawer={vi.fn().mockResolvedValue(undefined)}
        onOpenHeldOrders={vi.fn()}
        onOpenCameraScanner={vi.fn()}
        cloudOnline
        shiftWorkspace={{
          status: 'OFF_SHIFT',
          shiftId: 'shift-101',
          shiftName: 'Morning Counter Shift',
          workCenterName: 'Till #1',
          hasStaffProfile: true,
          hasAvailableShift: true,
          canClockIn: true,
          scheduledStart: '2026-12-11T08:00:00.000Z',
          scheduledEnd: '2026-12-11T17:00:00.000Z',
        }}
        onClockInShift={onClockInShift}
      />,
    );

    expect(screen.getByText(/shift available/i)).toBeInTheDocument();
    expect(screen.getByText(/morning counter shift/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /clock in to shift/i }));
    await waitFor(() => expect(onClockInShift).toHaveBeenCalledTimes(1));
  });

  it('paginates all catalog items, branch balances, and variant multi-branch stocks, and preserves hasAddons', async () => {
    persistBrowserPairing({
      apiBaseUrl: 'https://api.scace.io',
      credential: 'scace_dev_secret_123',
      locationId: 'loc-nbo',
    });
    persistBrowserCheckInToken('scace_dchk_live_456');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/v1/items')) {
          if (url.includes('cursor=cur-items-2')) {
            return new Response(
              JSON.stringify({
                items: [
                  {
                    id: 'var-esp-s',
                    variantKind: 'VARIANT',
                    parentItemId: 'tpl-2',
                    variantName: 'Single Group',
                    sku: 'ESP-1G',
                    sellingPriceCents: 150000,
                  },
                  {
                    id: 'var-esp-d',
                    variantKind: 'VARIANT',
                    parentItemId: 'tpl-2',
                    variantName: 'Dual Group',
                    sku: 'ESP-2G',
                    sellingPriceCents: 240000,
                  },
                ],
                nextCursor: null,
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
          }
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: 'tpl-2',
                  variantKind: 'TEMPLATE',
                  name: 'Espresso Machine Pro',
                  sku: 'ESP-TPL',
                  _count: { addonGroupBindings: 2 },
                  imageUrl: 'https://cdn.scace.io/espresso.png',
                },
              ],
              nextCursor: 'cur-items-2',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.includes('cursor=cur-bal-2')) {
          return new Response(
            JSON.stringify({
              balances: [{ itemId: 'var-esp-d', onHandQty: 7, reservedQty: 2 }],
              nextCursor: null,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            balances: [{ itemId: 'var-esp-s', availableQty: 3 }],
            nextCursor: 'cur-bal-2',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });

    const baseProducts = await scaceBridge.fetchCatalogAndStock('loc-nbo');
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    expect(baseProducts).toHaveLength(1);
    expect(baseProducts[0]).toMatchObject({
      scaceTemplateId: 'tpl-2',
      hasAddons: true,
      imageUrl: 'https://cdn.scace.io/espresso.png',
      stockCount: 8,
    });
    expect(utils.isConfigurableProduct(baseProducts[0])).toBe(true);

    // Multi-branch enrichment across Warehouse + HQ secondary branches
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('locationId=loc-hq')) {
        return new Response(
          JSON.stringify({
            balances: [
              { itemId: 'var-esp-s', availableQty: 4 },
              { itemId: 'var-esp-d', availableQty: 6 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('locationId=loc-wh')) {
        return new Response(
          JSON.stringify({
            balances: [
              { itemId: 'var-esp-s', availableQty: 12 },
              { itemId: 'var-esp-d', availableQty: 8 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          balances: [
            { itemId: 'var-esp-s', availableQty: 3 },
            { itemId: 'var-esp-d', availableQty: 5 },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const enriched = await scaceBridge.enrichProductsWithMultiBranchStock(
      baseProducts,
      [
        { id: 'loc-nbo', code: 'NBO', name: 'Nairobi Branch', type: 'RETAIL_STORE' },
        { id: 'loc-hq', code: 'HQ', name: 'Main HQ', type: 'HQ' },
        { id: 'loc-wh', code: 'WH', name: 'Central Warehouse', type: 'WAREHOUSE' },
      ],
      'loc-nbo',
    );
    expect(enriched[0].hqStock).toBe(10);
    expect(enriched[0].whStock).toBe(20);
    expect(enriched[0].variants?.[0].hqStock).toBe(4);
    expect(enriched[0].variants?.[1].whStock).toBe(8);
  });

  it('normalizes Corporate/Retail customers, omits empty optional fields on creation, and maps manual Airtel/M-Pesa receipts faithfully', async () => {
    const corpCust = mapScaceCustomer({
      id: 'cust-1',
      code: 'CUST-101',
      name: 'Meridian Logistics',
      phone: '+254700111222',
      type: 'BUSINESS',
      customerSegment: 'Corporate',
      metadata: { creditLimitCents: 2500000 },
      balanceDueCents: 50000,
    });
    expect(corpCust).toMatchObject({
      accountType: 'Corporate',
      priceTier: 'Corporate',
      creditLimit: 25000,
      balanceDue: 500,
    });

    persistBrowserPairing({
      apiBaseUrl: 'https://api.scace.io',
      credential: 'scace_dev_secret_123',
      locationId: 'loc-nbo',
    });
    persistBrowserCheckInToken('scace_dchk_live_456');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            customer: {
              id: 'cust-new',
              code: 'C-88',
              name: 'Safari Traders',
              type: 'BUSINESS',
              metadata: { creditLimitCents: 500000 },
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            receipt: {
              id: 'rec-airtel-1',
              orderId: 'ord-airtel-1',
              receiptNumber: 'RCP-7701',
              totalCents: 185000,
              subtotalCents: 185000,
              cashTenderedCents: 185000,
              snapshot: {
                paymentMethod: 'MPESA',
                paymentChannel: 'AIRTEL_MONEY',
                reference: 'AT772019',
                phoneNumber: '254733111222',
                lines: [
                  {
                    itemId: 'item-1',
                    name: 'Barcode Printer',
                    quantity: 1,
                    unitPriceCents: 185000,
                    variantAttributes: [{ optionCode: 'COLOR', valueName: 'Matte Black' }],
                    selectedAddons: [{ addonOptionId: 'add-1', name: 'Extra Ribbon', extraPriceCents: 1500 }],
                  },
                ],
              },
              payment: {
                method: 'MPESA',
                reference: 'AT772019',
                status: 'VOIDED',
              },
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const created = await scaceBridge.createCustomer({
      name: 'Safari Traders',
      email: '   ',
      type: 'Corporate',
      customerSegment: 'Corporate',
      creditLimit: 5000,
    });
    expect(created.accountType).toBe('Corporate');
    const createBody = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body ?? '{}'));
    expect(createBody.type).toBe('BUSINESS');
    expect(createBody.email).toBeUndefined();
    expect(createBody.metadata).toEqual({ creditLimitCents: 500000 });

    const checkoutRes = await scaceBridge.checkoutCash({
      orderNumber: 'POS-20261214-AIR1',
      locationId: 'loc-nbo',
      items: [
        {
          productId: 'item-1',
          sku: 'PRT-1',
          name: 'Barcode Printer',
          unitPrice: 1850,
          quantity: 1,
          lineTotal: 1850,
        },
      ],
      cashTendered: 1850,
      paymentChannel: 'AIRTEL_MONEY',
      manualPayment: true,
      reference: 'AT772019',
      mpesaPhone: '254733111222',
      branchName: 'Nairobi Branch',
      cashierName: 'Amina',
    });
    const checkoutBody = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body ?? '{}'));
    expect(checkoutBody).toMatchObject({
      paymentMethod: 'MPESA',
      paymentChannel: 'AIRTEL_MONEY',
      manualPayment: true,
      reference: 'AT772019',
      mpesaPhoneNumber: '254733111222',
    });
    expect(checkoutRes.receipt.tenderMethod).toBe('Airtel Money');
    expect(checkoutRes.receipt.paymentCode).toBe('AT772019');
    expect(checkoutRes.receipt.mpesaPhone).toBe('254733111222');
    expect(checkoutRes.receipt.status).toBe('Refunded');
    expect(checkoutRes.receipt.items[0].variantLabel).toBe('Matte Black');
    expect(checkoutRes.receipt.items[0].addons?.[0]).toMatchObject({
      addonId: 'add-1',
      name: 'Extra Ribbon',
      price: 15,
    });

    const mappedReceipt = mapScaceReceipt(
      {
        id: 'rec-mp',
        receiptNumber: 'RCP-7702',
        totalCents: 45000,
        payment: { method: 'MPESA', reference: 'UBK4455' },
        lines: [],
      },
      'Nairobi',
      'Amina',
    );
    expect(mappedReceipt.tenderMethod).toBe('M-Pesa STK');
    expect(mappedReceipt.paymentCode).toBe('UBK4455');
  });

  it('attaches GPS coordinates on shift clockInShift and renders Walk-In selector, geofence badge, CustomersView filter, and Z-Report native print', async () => {
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(false);
    persistWebOAuthSession({
      authKind: 'bearer',
      accessToken: 'sess_tok_geo',
      apiBaseUrl: 'https://api.scace.io',
      organizationId: 'org-1',
    });

    const originalGeolocation = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: (pos: GeolocationPosition) => void) =>
          success({
            coords: { latitude: -1.2921, longitude: 36.8219 },
          } as GeolocationPosition),
      },
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ attendance: { id: 'att-geo-1', status: 'CLOCKED_IN' } }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            activeAttendance: {
              id: 'att-geo-1',
              status: 'CLOCKED_IN',
              geofenceStatus: 'OUTSIDE_GEOFENCE',
              approvalStatus: 'PENDING_APPROVAL',
              checkInDistanceMeters: 312,
            },
            checkInReadiness: {
              geofenceEnforcementMode: 'WARN',
              effectiveGeofenceRadiusMeters: 150,
              geofenceConfigured: true,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    try {
      const wsAfterClockIn = await scaceBridge.clockInShift({
        locationId: 'loc-nbo',
        allowUnscheduledOverride: true,
      });
      const body = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body ?? '{}'));
      expect(body).toMatchObject({
        locationId: 'loc-nbo',
        allowUnscheduledOverride: true,
        latitude: -1.2921,
        longitude: 36.8219,
      });
      expect(wsAfterClockIn).toMatchObject({
        activeAttendanceGeofenceStatus: 'OUTSIDE_GEOFENCE',
        activeAttendanceApprovalStatus: 'PENDING_APPROVAL',
        activeAttendanceDistanceMeters: 312,
        geofenceEnforcementMode: 'WARN',
        effectiveGeofenceRadiusMeters: 150,
      });
    } finally {
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: originalGeolocation,
      });
    }

    // CustomersView case-insensitive BUSINESS filter
    const onAttachToCart = vi.fn().mockResolvedValue(undefined);
    const { unmount: unmountCust } = render(
      <CustomersView
        shift={SEED_SHIFT}
        customers={[
          ...SEED_CUSTOMERS,
          {
            id: 'cust-bus-1',
            accountId: 'BUS-1',
            name: 'Savannah Builders Ltd',
            phone: '+254722111000',
            email: 'accounts@savannah.co.ke',
            accountType: 'BUSINESS' as Customer['accountType'],
            priceTier: 'Corporate',
            creditLimit: 50000,
            balanceDue: 0,
            lifetimeSpend: 12000,
            taxId: 'P0511',
          },
        ]}
        onBackToRegister={vi.fn()}
        onAttachToCart={onAttachToCart}
        onAddCustomer={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: /corporate/i }));
    expect(screen.getByText('Savannah Builders Ltd')).toBeInTheDocument();
    unmountCust();

    // SalesRegisterView unscheduled override & Walk-In Customer always present + hasAddons item sheet
    const onClockInShift = vi.fn().mockResolvedValue(undefined);
    const onLoadItemAddons = vi.fn().mockResolvedValue({
      addonGroups: [
        {
          addonGroupId: 'grp-milk',
          name: 'Milk Choice',
          required: false,
          minSelections: 0,
          maxSelections: 1,
          options: [{ addonOptionId: 'opt-oat', name: 'Oat Milk', price: 80, sku: 'OAT' }],
        },
      ],
      addons: [{ id: 'opt-oat', addonGroupId: 'grp-milk', name: 'Oat Milk', price: 80, sku: 'OAT' }],
    });

    const { unmount: unmountRegister } = render(
      <SalesRegisterView
        shift={SEED_SHIFT}
        settings={SEED_SETTINGS}
        products={[
          {
            id: 'prod-addon-only',
            sku: 'LATTE-1',
            barcode: '111222333',
            name: 'Flat White',
            category: 'Beverages',
            unitPrice: 350,
            stockCount: 25,
            hqStock: 25,
            whStock: 0,
            isService: false,
            hasAddons: true,
          },
        ]}
        customers={SEED_CUSTOMERS}
        cart={{
          orderNumber: 'POS-20261214-W1',
          customerName: 'Meridian Logistics',
          items: [],
          itemCount: 0,
          subtotal: 0,
          discountRate: 0,
          discountAmount: 0,
          taxRate: 0,
          taxAmount: 0,
          totalDue: 0,
        }}
        heldCount={0}
        selectedTender="Cash"
        onSelectTender={vi.fn()}
        onAddToCart={vi.fn().mockResolvedValue(undefined)}
        onScanBarcode={vi.fn().mockResolvedValue(undefined)}
        onUpdateQty={vi.fn().mockResolvedValue(undefined)}
        onSelectCustomer={vi.fn().mockResolvedValue(undefined)}
        onCharge={vi.fn()}
        onHoldSale={vi.fn().mockResolvedValue(undefined)}
        onClearCart={vi.fn().mockResolvedValue(undefined)}
        onOpenDrawer={vi.fn().mockResolvedValue(undefined)}
        onOpenHeldOrders={vi.fn()}
        onOpenCameraScanner={vi.fn()}
        cloudOnline
        onLoadItemAddons={onLoadItemAddons}
        shiftWorkspace={{
          status: 'OFF_SHIFT',
          hasStaffProfile: true,
          hasAvailableShift: false,
          requireScheduledShiftForClockIn: true,
          geofenceConfigured: true,
          geofenceEnforcementMode: 'WARN',
          effectiveGeofenceRadiusMeters: 200,
        }}
        onClockInShift={onClockInShift}
      />,
    );

    expect(screen.getByText(/geofence 200m \(WARN\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /override shift/i }));
    await waitFor(() =>
      expect(onClockInShift).toHaveBeenCalledWith({ allowUnscheduledOverride: true }),
    );

    fireEvent.click(screen.getByRole('button', { name: /flat white/i }));
    await waitFor(() => expect(onLoadItemAddons).toHaveBeenCalledWith('prod-addon-only'));
    unmountRegister();

    // ThermalReceiptDialog Z-Report + Send ESC/POS native button
    const onNativePrint = vi.fn().mockResolvedValue(undefined);
    render(
      <ThermalReceiptDialog
        open
        onOpenChange={vi.fn()}
        receipt={null}
        zReport={{
          shiftId: 'SHIFT-Z1',
          branchName: 'Nairobi Branch',
          registerName: 'Reg #01',
          cashierName: 'Amina',
          openedAt: '08:00',
          generatedAt: '17:00',
          totalSalesCount: 8,
          refundedCount: 1,
          grossSales: 9500,
          cardTotal: 0,
          mpesaTotal: 5500,
          cashTotal: 4000,
          openingFloat: 1000,
          expectedDrawerBalance: 5000,
        }}
        settings={SEED_SETTINGS}
        onNativePrint={onNativePrint}
      />,
    );
    expect(screen.getByText(/shift z-report slip/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /send esc\/pos/i }));
    await waitFor(() => expect(onNativePrint).toHaveBeenCalledTimes(1));
  });

  it('omits unsupported pos:read/pos:write scopes from Web OAuth authorize URL, sends phoneNumber on resend STK, and tracks the new transaction ID', async () => {
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(false);

    const authorizeUrl = new URL(
      await scaceBridge.startWebOAuth({
        apiBaseUrl: 'https://api.scace.io',
        authPortalUrl: 'https://auth.scace.io',
      }),
    );
    expect(authorizeUrl.searchParams.get('client_id')).toBe('scace_pos_web');
    expect(authorizeUrl.searchParams.get('scope')).toBeNull();

    persistWebOAuthSession({
      authKind: 'bearer',
      accessToken: 'sess_tok_resend',
      apiBaseUrl: 'https://api.scace.io',
      authPortalUrl: 'https://auth.scace.io',
      organizationId: 'org-1',
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/v1/orders/ord-stk-1/payments/mpesa/stk-push')) {
        const body = JSON.parse(String(init?.body ?? '{}'));
        expect(body).toEqual({ phoneNumber: '254712345678' });
        expect(body.mpesaPhoneNumber).toBeUndefined();
        return new Response(
          JSON.stringify({
            transaction: {
              id: 'tx-stk-2',
              transactionNumber: 'TXN-002',
              status: 'PENDING',
              amountCents: 120000,
              phoneNumber: '254712345678',
            },
            stkResponse: { customerMessage: 'Re-sent prompt' },
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/api/v1/deliveries/del-iso/qc')) {
        const body = JSON.parse(String(init?.body ?? '{}'));
        expect(body.lines[0].expiresAt).toBe('2027-06-30T00:00:00.000Z');
        return new Response(
          JSON.stringify({ id: 'del-iso', status: 'QC_COMPLETED', lines: [] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/api/v1/deliveries/del-iso')) {
        return new Response(
          JSON.stringify({ id: 'del-iso', status: 'QC_COMPLETED', lines: [] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    });

    const resendRes = await scaceBridge.resendOrderMpesaStk('ord-stk-1', '0712345678');
    expect(resendRes.transaction?.id).toBe('tx-stk-2');

    await scaceBridge.submitDeliveryQcAndAccept({
      id: 'del-iso',
      poNumber: 'PO-ISO',
      grnNumber: 'GRN-ISO',
      supplierName: 'Test Supplier',
      deliveredAt: '2026-12-20',
      status: 'Pending QC Sign-Off',
      inspectorName: 'Amina',
      batchRef: 'LOT-ISO',
      qcNotes: '',
      checklistPackaging: true,
      checklistBatch: true,
      checklistQuantities: true,
      checklistNoDamage: true,
      lines: [
        {
          deliveryLineId: 'dl-1',
          productId: 'p-1',
          sku: 'SKU-1',
          name: 'Test Item',
          unitPrice: 100,
          orderedQty: 5,
          deliveredQty: 5,
          passedQty: 5,
          damagedQty: 0,
          expiresAt: '2027-06-30',
        },
      ],
    });
    expect(fetchSpy).toHaveBeenCalled();

    const pending: ScacePendingMpesaCheckout = {
      orderId: 'ord-stk-1',
      orderNumber: 'POS-RESEND-1',
      totalDue: 1200,
      customerMessage: 'Initial prompt',
      simulated: true,
      transaction: {
        id: 'tx-stk-1',
        status: 'PENDING',
        amountCents: 120000,
        phoneNumber: '254712345678',
      },
    };
    const onVerifyCloudStatus = vi.fn().mockResolvedValue({
      id: 'tx-stk-2',
      status: 'PENDING',
      amountCents: 120000,
      phoneNumber: '254712345678',
    });
    const onResendCloudStk = vi.fn().mockResolvedValue({
      transaction: {
        id: 'tx-stk-2',
        status: 'PENDING',
        amountCents: 120000,
        phoneNumber: '254712345678',
      },
    });

    render(
      <MobileMoneyDialog
        open
        onOpenChange={vi.fn()}
        orderNumber="POS-RESEND-1"
        tillNumber="409281"
        totalDue={1200}
        onConfirm={vi.fn().mockResolvedValue(undefined)}
        onStartCloudStk={vi.fn().mockResolvedValue(pending)}
        onVerifyCloudStatus={onVerifyCloudStatus}
        onResendCloudStk={onResendCloudStk}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /send stk push/i }));
    await waitFor(() => expect(screen.getByText(/awaiting m-pesa pin confirmation/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /resend stk/i }));
    await waitFor(() => expect(onResendCloudStk).toHaveBeenCalledWith('ord-stk-1', '+254 712 348 910'));

    fireEvent.click(screen.getByRole('button', { name: /verify status now/i }));
    await waitFor(() => expect(onVerifyCloudStatus).toHaveBeenCalledWith('tx-stk-2'));
  });

  it('maps API salePriceCents and effectivePricing prices and hides RAW_MATERIAL items unless marked sellable', () => {
    const products = mapScaceItemsAndBalancesToProducts(
      {
        items: [
          {
            id: 'fg-1',
            variantKind: 'STANDARD',
            type: 'FINISHED_GOOD',
            name: 'Roasted Coffee 250g',
            sku: 'COF-250',
            salePriceCents: 65000,
            visibleInPos: true,
          },
          {
            id: 'tpl-price',
            variantKind: 'TEMPLATE',
            type: 'FINISHED_GOOD',
            name: 'T-Shirt',
            sku: 'TSH-TPL',
            salePriceCents: 120000,
          },
          {
            id: 'var-override',
            variantKind: 'VARIANT',
            parentItemId: 'tpl-price',
            variantName: 'XL',
            sku: 'TSH-XL',
            salePriceOverrideCents: 145000,
          },
          {
            id: 'var-effective',
            variantKind: 'VARIANT',
            parentItemId: 'tpl-price',
            variantName: 'M',
            sku: 'TSH-M',
            effectivePricing: { salePriceCents: 125000 },
          },
          {
            id: 'raw-hidden-default',
            variantKind: 'STANDARD',
            type: 'RAW_MATERIAL',
            name: 'Green Coffee Beans',
            sku: 'RM-GREEN',
            salePriceCents: 40000,
            // Prisma default visibleInPos: true, no explicit posCheckout opt-in
            visibleInPos: true,
          },
          {
            id: 'raw-hidden-rule',
            variantKind: 'STANDARD',
            type: 'RAW_MATERIAL',
            name: 'Kraft Packaging Bag',
            sku: 'RM-BAG',
            salePriceCents: 5000,
            visibleInPos: true,
            metadata: {
              erp: {
                channelFlags: { posCheckout: true },
                fulfillmentRules: { hideFromPos: true },
              },
            },
          },
          {
            id: 'raw-sellable',
            variantKind: 'STANDARD',
            type: 'RAW_MATERIAL',
            name: 'Whole Milk 1L',
            sku: 'RM-MILK',
            salePriceCents: 18000,
            visibleInPos: true,
            metadata: {
              erp: {
                channelFlags: { posCheckout: true },
                fulfillmentRules: { hideFromPos: false },
              },
            },
          },
        ],
      },
      { balances: [] },
    );

    const ids = products.map((p) => p.id);
    expect(ids).toContain('fg-1');
    expect(ids).toContain('raw-sellable');
    expect(ids).not.toContain('raw-hidden-default');
    expect(ids).not.toContain('raw-hidden-rule');

    expect(products.find((p) => p.id === 'fg-1')?.unitPrice).toBe(650);
    expect(products.find((p) => p.id === 'raw-sellable')?.unitPrice).toBe(180);

    const tpl = products.find((p) => p.scaceTemplateId === 'tpl-price');
    expect(tpl?.variants?.find((v) => v.id === 'var-override')?.unitPrice).toBe(1450);
    expect(tpl?.variants?.find((v) => v.id === 'var-effective')?.unitPrice).toBe(1250);
  });
});
