import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscountDialog } from '@/src/components/pos/DiscountDialog';
import { ReceiptsView } from '@/src/components/pos/ReceiptsView';
import { SplitPaymentDialog } from '@/src/components/pos/SplitPaymentDialog';
import * as utils from '@/src/lib/utils';
import { scaceBridge } from '@/src/services/scaceBridge';
import { clearWebOAuthSession, persistWebOAuthSession } from '@/src/services/scaceSdk';
import { SEED_SHIFT } from '@/src/services/seedData';
import type { Receipt } from '@/src/types/pos';

describe('POS split payments, discounts, overrides, and partial refunds', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearWebOAuthSession();
  });

  afterEach(() => {
    clearWebOAuthSession();
  });

  it('DiscountDialog requires manager PIN and applies percent/fixed discount and line override', () => {
    const onApply = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <DiscountDialog
        open={true}
        onOpenChange={onOpenChange}
        mode="line"
        title="Scanner × 2"
        baseAmount={2000}
        baseUnitPrice={1000}
        quantity={2}
        onApply={onApply}
      />,
    );

    fireEvent.change(screen.getByLabelText(/override unit price/i), { target: { value: '900' } });
    fireEvent.change(screen.getByLabelText(/discount percentage/i), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText(/reason/i), { target: { value: 'Bulk promo' } });

    // Short PIN rejected
    fireEvent.change(screen.getByLabelText(/manager pin/i), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /apply adjustment/i }));
    expect(screen.getByText(/manager pin \(4\+ digits\) is required/i)).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();

    // Valid PIN applies adjustment
    fireEvent.change(screen.getByLabelText(/manager pin/i), { target: { value: '4821' } });
    fireEvent.click(screen.getByRole('button', { name: /apply adjustment/i }));

    expect(onApply).toHaveBeenCalledWith({
      discount: { type: 'PERCENT', value: 10, reason: 'Bulk promo' },
      overrideUnitPrice: 900,
      managerPin: '4821',
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('SplitPaymentDialog balances Cash + M-Pesa Manual tenders and forwards manager PIN when required', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();

    render(
      <SplitPaymentDialog
        open={true}
        onOpenChange={onOpenChange}
        orderNumber="#POS-9001"
        totalDue={1000}
        requiresManagerPin={true}
        onConfirm={onConfirm}
      />,
    );

    // Default rows are 500 Cash + 500 M-Pesa Manual
    const refInput = screen.getByPlaceholderText(/confirmation code \(required\)/i);
    fireEvent.change(refInput, { target: { value: 'UBK12345' } });
    fireEvent.change(screen.getByLabelText(/manager pin/i), { target: { value: '7788' } });

    fireEvent.click(screen.getByRole('button', { name: /charge ksh 1,000/i }));

    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        [
          { channel: 'CASH', amount: 500, cashTendered: 500 },
          { channel: 'MPESA_MANUAL', amount: 500, reference: 'UBK12345' },
        ],
        '7788',
      ),
    );
  });

  it('ReceiptsView partial refund enforces manager PIN and submits per-line RESTOCK/DAMAGED dispositions', async () => {
    const onRefundReceipt = vi.fn().mockResolvedValue(undefined);
    const receipt: Receipt = {
      id: 'rec-part-1',
      receiptNumber: '#RCP-1001',
      createdAt: '2026-12-22T09:00:00.000Z',
      timeLabel: '09:00',
      customerName: 'Wanjiku',
      itemCount: 3,
      items: [
        {
          orderLineId: 'ol-1',
          productId: 'p-1',
          sku: 'SKU-A',
          name: 'Thermal Roll',
          unitPrice: 100,
          quantity: 2,
          lineTotal: 200,
        },
        {
          orderLineId: 'ol-2',
          productId: 'p-2',
          sku: 'SKU-B',
          name: 'Barcode Ribbon',
          unitPrice: 250,
          quantity: 1,
          lineTotal: 250,
        },
      ],
      tenderMethod: 'Split',
      subtotal: 450,
      discountAmount: 0,
      taxAmount: 0,
      totalAmount: 450,
      amountTendered: 450,
      changeDue: 0,
      status: 'Paid',
      cashierName: 'Amina',
    };

    render(
      <ReceiptsView
        shift={SEED_SHIFT}
        receipts={[receipt]}
        heldCount={0}
        requireManagerPin={false}
        onOpenHeldOrders={vi.fn()}
        onReprintReceipt={vi.fn().mockResolvedValue(undefined)}
        onRefundReceipt={onRefundReceipt}
        onPrintZReport={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /refund/i }));
    fireEvent.click(screen.getByRole('button', { name: /partial \(select items\)/i }));

    fireEvent.change(screen.getByLabelText(/refund quantity for thermal roll/i), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByLabelText(/refund quantity for barcode ribbon/i), {
      target: { value: '1' },
    });

    // Toggle second line (Barcode Ribbon) from Restock -> Damaged
    const restockButtons = screen.getAllByRole('button', { name: /^restock$/i });
    fireEvent.click(restockButtons[1]);

    // PIN too short should block even though requireManagerPin={false}
    fireEvent.change(screen.getByLabelText(/supervisor approval pin/i), {
      target: { value: '123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /refund ksh 350/i }));
    expect(screen.getByText(/manager pin \(4\+ digits\) is required/i)).toBeInTheDocument();
    expect(onRefundReceipt).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/supervisor approval pin/i), {
      target: { value: '9911' },
    });
    fireEvent.click(screen.getByRole('button', { name: /refund ksh 350/i }));

    await waitFor(() =>
      expect(onRefundReceipt).toHaveBeenCalledWith('rec-part-1', '9911', {
        reason: undefined,
        refundMethod: 'ORIGINAL',
        lines: [
          { orderLineId: 'ol-1', sku: 'SKU-A', quantity: 1, disposition: 'RESTOCK' },
          { orderLineId: 'ol-2', sku: 'SKU-B', quantity: 1, disposition: 'DAMAGED' },
        ],
      }),
    );
  });

  it('scaceBridge.checkoutSplit forwards tenders, cartDiscount, line manualDiscount, and managerPin', async () => {
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(false);
    persistWebOAuthSession({
      authKind: 'bearer',
      accessToken: 'tok_split_1',
      apiBaseUrl: 'https://api.scace.io',
      organizationId: 'org-1',
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          order: { id: 'ord-split-1', orderNumber: 'POS-SPLIT-1', totalCents: 90000 },
          receipt: {
            id: 'rec-split-1',
            receiptNumber: 'RCP-SPLIT-1',
            status: 'ISSUED',
            totalCents: 90000,
            snapshot: {
              tenders: [
                { channel: 'CASH', amountCents: 40000, status: 'COMPLETED' },
                { channel: 'CARD', amountCents: 50000, status: 'COMPLETED' },
              ],
            },
            lines: [],
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await scaceBridge.checkoutSplit({
      orderNumber: 'POS-SPLIT-1',
      locationId: 'loc-main',
      items: [
        {
          productId: 'item-1',
          sku: 'SKU-1',
          name: 'Scanner',
          unitPrice: 1000,
          quantity: 1,
          lineTotal: 1000,
          manualDiscount: { type: 'PERCENT', value: 5 },
        },
      ],
      tenders: [
        { channel: 'CASH', amount: 400, cashTendered: 500 },
        { channel: 'CARD', amount: 500, reference: 'AUTH-99' },
      ],
      cartDiscount: { type: 'FIXED', value: 50 },
      managerPin: '4321',
      totalDue: 900,
      branchName: 'Nairobi HQ',
      cashierName: 'Amina',
    });

    expect(res.mode).toBe('COMPLETED');
    if (res.mode === 'COMPLETED') {
      expect(res.receipt.tenderMethod).toBe('Split');
      expect(res.receipt.tenders).toHaveLength(2);
    }

    const reqBody = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(reqBody.managerPin).toBe('4321');
    expect(reqBody.cartDiscount).toEqual({ type: 'FIXED', value: 5000 });
    expect(reqBody.lines[0].manualDiscount).toEqual({ type: 'PERCENT', value: 5 });
    expect(reqBody.tenders).toEqual([
      { channel: 'CASH', amountCents: 40000, cashTenderedCents: 50000 },
      { channel: 'CARD', amountCents: 50000, reference: 'AUTH-99' },
    ]);
  });

  it('SplitPaymentDialog supports Cash + M-Pesa STK quick split and respects mpesaEnabled=false', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <SplitPaymentDialog
        open={true}
        onOpenChange={vi.fn()}
        orderNumber="#POS-9002"
        totalDue={1000}
        mpesaEnabled={false}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole('button', { name: /cash \+ m-pesa stk/i })).toBeDisabled();

    rerender(
      <SplitPaymentDialog
        open={true}
        onOpenChange={vi.fn()}
        orderNumber="#POS-9002"
        totalDue={1000}
        defaultPhone="0712345678"
        mpesaEnabled={true}
        onConfirm={onConfirm}
      />,
    );

    const stkPresetBtn = screen.getByRole('button', { name: /cash \+ m-pesa stk/i });
    expect(stkPresetBtn).not.toBeDisabled();
    fireEvent.click(stkPresetBtn);

    const phoneInput = screen.getByLabelText(/m-pesa stk phone/i);
    expect(phoneInput).toHaveValue('0712345678');
    expect(screen.getByText(/sends an stk pin prompt for/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /charge split & send stk/i }));

    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        [
          { channel: 'CASH', amount: 500, cashTendered: 500 },
          { channel: 'MPESA_STK', amount: 500, phoneNumber: '0712345678' },
        ],
        undefined,
      ),
    );
  });

  it('scaceBridge.checkoutSplit returns the STK leg amount (not full order total) in PENDING_MPESA', async () => {
    vi.spyOn(utils, 'isTauriRuntime').mockReturnValue(false);
    persistWebOAuthSession({
      authKind: 'bearer',
      accessToken: 'tok_split_stk',
      apiBaseUrl: 'https://api.scace.io',
      organizationId: 'org-1',
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          checkoutStatus: 'PENDING_MPESA_CONFIRMATION',
          order: { id: 'ord-stk-split', orderNumber: 'POS-STK-SPLIT', totalCents: 100000 },
          transaction: {
            id: 'tx-stk-split',
            status: 'PENDING',
            amountCents: 60000,
            phoneNumber: '254712345678',
          },
          stkResponse: {
            customerMessage: 'Check handset for M-Pesa PIN prompt.',
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await scaceBridge.checkoutSplit({
      orderNumber: 'POS-STK-SPLIT',
      locationId: 'loc-main',
      items: [
        {
          productId: 'item-1',
          sku: 'SKU-1',
          name: 'Scanner',
          unitPrice: 1000,
          quantity: 1,
          lineTotal: 1000,
        },
      ],
      tenders: [
        { channel: 'CASH', amount: 400, cashTendered: 400 },
        { channel: 'MPESA_STK', amount: 600, phoneNumber: '0712345678' },
      ],
      totalDue: 1000,
      branchName: 'Nairobi HQ',
      cashierName: 'Amina',
    });

    expect(res.mode).toBe('PENDING_MPESA');
    if (res.mode === 'PENDING_MPESA') {
      expect(res.pending.totalDue).toBe(600);
    }
  });
});
