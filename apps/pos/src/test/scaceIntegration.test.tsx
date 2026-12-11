import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileMoneyDialog } from '@/src/components/pos/MobileMoneyDialog';
import { SalesRegisterView } from '@/src/components/pos/SalesRegisterView';
import { SignInView } from '@/src/components/pos/SignInView';
import { ThermalReceiptDialog } from '@/src/components/pos/ThermalReceiptDialog';
import {
  centsToCurrency,
  currencyToCents,
  mapScaceAddonGroups,
  mapScaceItemsAndBalancesToProducts,
  mapScaceShiftWorkspace,
  normalizeKenyaMpesaPhone,
  scaceBridge,
} from '@/src/services/scaceBridge';
import {
  BROWSER_STORAGE_KEYS,
  clearBrowserPairing,
  createScaceClient,
  onScaceSessionExpired,
  persistBrowserCheckInToken,
  persistBrowserPairing,
  scaceSdk,
} from '@/src/services/scaceSdk';
import { SEED_CUSTOMERS, SEED_PRODUCTS, SEED_RECEIPTS, SEED_SETTINGS, SEED_SHIFT } from '@/src/services/seedData';
import type { CartState, ScacePendingMpesaCheckout } from '@/src/types/pos';

describe('Scace Cloud SDK & Bridge', () => {
  beforeEach(() => {
    clearBrowserPairing();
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
    const headers1 = (init1?.headers ?? {}) as Record<string, string>;
    expect(url1).toContain('https://api.scace.io/api/v1/items');
    expect(headers1['Authorization']).toBe('Bearer scace_dev_secret_123');
    expect(headers1['X-Device-Checkin-Token']).toBe('scace_dchk_live_456');
    expect(headers1['X-Location-Id']).toBe('loc-nairobi-01');

    await expect(scaceSdk.orders.posCheckout({ orderNumber: 'POS-1' })).rejects.toThrow(
      /cashier session expired/i,
    );

    expect(sessionStorage.getItem(BROWSER_STORAGE_KEYS.checkInToken)).toBeNull();
    expect(expiredSpy).toHaveBeenCalledTimes(1);
  });

  it('throws DEVICE_NOT_INITIALIZED before hitting network if unpaired', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const client = createScaceClient({ baseUrl: 'https://api.scace.io' });

    const res = await client.safe(client.devices.getCurrentContext());
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe('DEVICE_NOT_INITIALIZED');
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
});

describe('Scace Cloud UI Flows', () => {
  it('supports Cloud Terminal Pairing, Cashier PIN check-in with disambiguation, and mode switching', async () => {
    const onPairTerminal = vi.fn().mockResolvedValue(undefined);
    const onOperatorCheckIn = vi
      .fn()
      .mockRejectedValueOnce(new Error('Multiple staff share that PIN. Provide employee code.'))
      .mockResolvedValueOnce(undefined);
    const onSwitchMode = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <SignInView
        defaultBranchRegister="BR-04 Chicago · Register #02"
        defaultEmail="amina@scace.io"
        onSignIn={vi.fn()}
        connectionMode="cloud"
        isPaired={false}
        onPairTerminal={onPairTerminal}
        onOperatorCheckIn={onOperatorCheckIn}
        onSwitchConnectionMode={onSwitchMode}
      />,
    );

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

    rerender(
      <SignInView
        defaultBranchRegister="BR-04 Chicago · Register #02"
        defaultEmail="amina@scace.io"
        onSignIn={vi.fn()}
        connectionMode="cloud"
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
        onSwitchConnectionMode={onSwitchMode}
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

    fireEvent.click(screen.getByRole('button', { name: /switch to local demo/i }));
    await waitFor(() => expect(onSwitchMode).toHaveBeenCalledWith('demo'));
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
        connectionMode="cloud"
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
});
