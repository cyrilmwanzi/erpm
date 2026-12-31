import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeliveriesView } from '@/src/components/pos/DeliveriesView';
import { MobileMoneyDialog } from '@/src/components/pos/MobileMoneyDialog';
import { ReceiptCustomizationView } from '@/src/components/pos/ReceiptCustomizationView';
import { ReceiptsView } from '@/src/components/pos/ReceiptsView';
import { SalesRegisterView } from '@/src/components/pos/SalesRegisterView';
import { SettingsView } from '@/src/components/pos/SettingsView';
import { StockReceivingView } from '@/src/components/pos/StockReceivingView';
import { ThermalReceiptDialog } from '@/src/components/pos/ThermalReceiptDialog';
import {
  SEED_CUSTOMERS,
  SEED_DELIVERIES,
  SEED_PREORDERS,
  SEED_PRODUCTS,
  SEED_RECEIPTS,
  SEED_SETTINGS,
  SEED_SHIFT,
} from '@/src/services/seedData';
import type { CartState } from '@/src/types/pos';

describe('Scace POS UI views', () => {
  it('filters deliveries, supports Quick Accept and Inspect & QC navigation', async () => {
    const onInspect = vi.fn();
    const onQuickAccept = vi.fn().mockResolvedValue(undefined);

    render(
      <DeliveriesView
        shift={SEED_SHIFT}
        deliveries={SEED_DELIVERIES}
        onBackToRegister={vi.fn()}
        onInspectDelivery={onInspect}
        onQuickAcceptDelivery={onQuickAccept}
      />,
    );

    expect(screen.getByText('PO-2026-0842')).toBeInTheDocument();
    expect(screen.getByText('PO-2026-0845')).toBeInTheDocument();
    expect(screen.getByText('PO-2026-0839')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/search po, grn, or supplier/i), {
      target: { value: 'Kestrel' },
    });
    expect(screen.getByText('PO-2026-0845')).toBeInTheDocument();
    expect(screen.queryByText('PO-2026-0842')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /inspect & qc/i }));
    expect(onInspect).toHaveBeenCalledWith('del-2');

    fireEvent.click(screen.getByRole('button', { name: /accept delivery/i }));
    await waitFor(() => expect(onQuickAccept).toHaveBeenCalledTimes(1));
  });

  it('renders StockReceivingView with delivery attachment upload & QR button', () => {
    render(
      <StockReceivingView
        shift={SEED_SHIFT}
        deliveryOrder={SEED_DELIVERIES[0]}
        attachments={[
          {
            id: 'att-1',
            deliveryId: 'del-1',
            fileName: 'waybill-0842.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 24576,
            dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
            source: 'android-qr',
            uploadedAt: '2026-11-27T10:30:00Z',
          },
        ]}
        onBackToDeliveries={vi.fn()}
        onAcceptAndPost={vi.fn().mockResolvedValue(undefined)}
        onFlagDiscrepancy={vi.fn().mockResolvedValue(undefined)}
        onAddAttachment={vi.fn().mockResolvedValue(undefined)}
        onDeleteAttachment={vi.fn().mockResolvedValue(undefined)}
        onMobileAttachmentReceived={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByText(/delivery documents & photos \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText('waybill-0842.pdf')).toBeInTheDocument();
    expect(screen.getByText(/android qr/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /upload from phone \(qr\)/i })).toBeInTheDocument();
  });

  it('keeps SalesRegisterView catalog scrollable independently and triggers add-to-cart', () => {
    const onAddToCart = vi.fn().mockResolvedValue(undefined);
    const cart: CartState = {
      orderNumber: '#POS-4082',
      customerName: 'Meridian Logistics',
      items: [],
      itemCount: 0,
      subtotal: 0,
      discountRate: 0.05,
      discountAmount: 0,
      taxRate: 0.0825,
      taxAmount: 0,
      totalDue: 0,
    };

    render(
      <SalesRegisterView
        shift={SEED_SHIFT}
        settings={SEED_SETTINGS}
        products={SEED_PRODUCTS.slice(0, 6)}
        customers={SEED_CUSTOMERS}
        cart={cart}
        heldCount={1}
        selectedTender="Cash"
        onSelectTender={vi.fn()}
        onAddToCart={onAddToCart}
        onScanBarcode={vi.fn().mockResolvedValue(undefined)}
        onUpdateQty={vi.fn().mockResolvedValue(undefined)}
        onSelectCustomer={vi.fn().mockResolvedValue(undefined)}
        onCharge={vi.fn()}
        onHoldSale={vi.fn().mockResolvedValue(undefined)}
        onClearCart={vi.fn().mockResolvedValue(undefined)}
        onOpenDrawer={vi.fn().mockResolvedValue(undefined)}
        onOpenHeldOrders={vi.fn()}
        onOpenCameraScanner={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /^card$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^cash$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^mobile$/i })).toBeInTheDocument();

    const productBtn = screen.getByRole('button', { name: /industrial barcode scanner x4/i });
    fireEvent.click(productBtn);
    expect(onAddToCart).toHaveBeenCalledWith('p-01');
  });

  it('updates live thermal preview and saves receipt customization settings', async () => {
    const onSaveSettings = vi.fn().mockResolvedValue(undefined);
    const onPrintTestReceipt = vi.fn().mockResolvedValue(undefined);

    render(
      <ReceiptCustomizationView
        shift={SEED_SHIFT}
        settings={SEED_SETTINGS}
        onSaveSettings={onSaveSettings}
        onPrintTestReceipt={onPrintTestReceipt}
      />,
    );

    const nameInput = screen.getByLabelText(/business display name/i);
    fireEvent.change(nameInput, { target: { value: 'KESTREL RETAIL' } });
    expect(screen.getByText('KESTREL RETAIL')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '58mm' }));
    expect(screen.getByText('58mm · 32 cols')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch', { name: /show digital verification qr/i }));
    expect(screen.getByText(/scan for e-receipt/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /print test slip/i }));
    await waitFor(() =>
      expect(onPrintTestReceipt).toHaveBeenCalledWith(
        expect.objectContaining({
          receiptBusinessName: 'KESTREL RETAIL',
          receiptPaperWidth: '58mm',
          receiptShowQrCode: true,
        }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: /save layout/i }));
    await waitFor(() =>
      expect(onSaveSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          receiptBusinessName: 'KESTREL RETAIL',
          receiptPaperWidth: '58mm',
          receiptShowQrCode: true,
        }),
      ),
    );
  });

  it('switches to Preorders & Custom Orders tab in ReceiptsView and creates/records deposits', async () => {
    const onCreatePreorder = vi.fn().mockResolvedValue(undefined);
    const onUpdatePreorder = vi.fn().mockResolvedValue(undefined);
    const onRecordPreorderPayment = vi.fn().mockResolvedValue(undefined);

    render(
      <ReceiptsView
        shift={SEED_SHIFT}
        receipts={SEED_RECEIPTS}
        preorders={SEED_PREORDERS}
        customers={SEED_CUSTOMERS}
        products={SEED_PRODUCTS}
        heldCount={2}
        requireManagerPin={true}
        onOpenHeldOrders={vi.fn()}
        onReprintReceipt={vi.fn().mockResolvedValue(undefined)}
        onRefundReceipt={vi.fn().mockResolvedValue(undefined)}
        onPrintZReport={vi.fn().mockResolvedValue(undefined)}
        onCreatePreorder={onCreatePreorder}
        onUpdatePreorder={onUpdatePreorder}
        onRecordPreorderPayment={onRecordPreorderPayment}
      />,
    );

    const preordersTab = screen.getByRole('tab', { name: /preorders & custom orders/i });
    fireEvent.click(preordersTab);

    expect(screen.getByText('#PRE-1041')).toBeInTheDocument();
    expect(screen.getByText('240cm x 210cm x 35cm')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /new preorder \/ custom order/i }));
    fireEvent.change(screen.getByLabelText(/dimensions \/ sizing/i), {
      target: { value: '100cm x 50cm' },
    });
    fireEvent.change(screen.getByLabelText(/material \/ technical specs/i), {
      target: { value: 'Anodized enclosure' },
    });

    const itemCombobox = screen.getByRole('combobox', { name: /item \/ custom description/i });
    fireEvent.change(itemCombobox, { target: { value: 'Scanner X4' } });
    const matchedOption = screen.getByRole('button', {
      name: /industrial barcode scanner x4/i,
    });
    fireEvent.click(matchedOption);

    expect(itemCombobox).toHaveValue('Industrial Barcode Scanner X4');

    fireEvent.change(screen.getByLabelText(/initial deposit paid/i), {
      target: { value: '100' },
    });
    fireEvent.change(screen.getByLabelText(/manual payment code/i), {
      target: { value: '4092' },
    });

    fireEvent.click(screen.getByRole('button', { name: /create order/i }));
    await waitFor(() =>
      expect(onCreatePreorder).toHaveBeenCalledWith(
        expect.objectContaining({
          dimensions: '100cm x 50cm',
          specifications: 'Anodized enclosure',
          initialDeposit: 100,
          depositPaymentCode: '4092',
          items: expect.arrayContaining([
            expect.objectContaining({
              productId: 'p-01',
              sku: 'SKU-4012',
              name: 'Industrial Barcode Scanner X4',
              unitPrice: 168.5,
            }),
          ]),
        }),
      ),
    );

    const customizeButtons = screen.getAllByRole('button', { name: /customize \/ pay/i });
    fireEvent.click(customizeButtons[0]);

    expect(screen.getByText(/record deposit \/ balance payment/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/amount \(ksh\)/i), {
      target: { value: '150' },
    });
    fireEvent.change(screen.getByLabelText(/payment code \(min 3 digits\)/i), {
      target: { value: 'mp512' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^record$/i }));
    await waitFor(() =>
      expect(onRecordPreorderPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          preorderId: 'pre-1041',
          amount: 150,
          paymentCode: 'MP512',
        }),
      ),
    );

    fireEvent.change(screen.getByLabelText(/dimensions \/ sizing/i), {
      target: { value: '245cm x 215cm x 35cm' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save order changes/i }));
    await waitFor(() =>
      expect(onUpdatePreorder).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'pre-1041',
          dimensions: '245cm x 215cm x 35cm',
        }),
      ),
    );
  });

  it('supports manual payment code entry with minimum 3 digits in MobileMoneyDialog', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);

    render(
      <MobileMoneyDialog
        open
        onOpenChange={vi.fn()}
        orderNumber="#POS-4090"
        tillNumber="409281"
        totalDue={520}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /manual payment code/i }));

    const codeInput = screen.getByLabelText(/manual payment code/i);
    const submitBtn = screen.getByRole('button', { name: /confirm payment code/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(codeInput, { target: { value: '12' } });
    expect(submitBtn).toBeDisabled();
    expect(screen.getByText(/enter at least 3 digits/i)).toBeInTheDocument();

    fireEvent.change(codeInput, { target: { value: 'tx409' } });
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith('M-Pesa STK', '+254 712 348 910', 'TX409'),
    );
  });

  it('opens variant and addon selector when clicking configurable catalog items', async () => {
    const onAddToCart = vi.fn().mockResolvedValue(undefined);
    const cart: CartState = {
      orderNumber: '#POS-4091',
      customerName: 'Meridian Logistics',
      items: [],
      itemCount: 0,
      subtotal: 0,
      discountRate: 0.05,
      discountAmount: 0,
      taxRate: 0.0825,
      taxAmount: 0,
      totalDue: 0,
    };

    render(
      <SalesRegisterView
        shift={SEED_SHIFT}
        settings={SEED_SETTINGS}
        products={SEED_PRODUCTS.slice(0, 6)}
        customers={SEED_CUSTOMERS}
        cart={cart}
        heldCount={0}
        selectedTender="Cash"
        onSelectTender={vi.fn()}
        onAddToCart={onAddToCart}
        onScanBarcode={vi.fn().mockResolvedValue(undefined)}
        onUpdateQty={vi.fn().mockResolvedValue(undefined)}
        onSelectCustomer={vi.fn().mockResolvedValue(undefined)}
        onCharge={vi.fn()}
        onHoldSale={vi.fn().mockResolvedValue(undefined)}
        onClearCart={vi.fn().mockResolvedValue(undefined)}
        onOpenDrawer={vi.fn().mockResolvedValue(undefined)}
        onOpenHeldOrders={vi.fn()}
        onOpenCameraScanner={vi.fn()}
      />,
    );

    // Click configurable product p-06 (Handheld Rugged POS Terminal)
    fireEvent.click(screen.getByRole('button', { name: /handheld rugged pos terminal/i }));

    expect(screen.getByRole('radio', { name: /4g lte \+ dual sim/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /uhf rfid pistol grip/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: /4g lte \+ dual sim/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /single-slot desktop charging dock/i }));
    fireEvent.click(screen.getByRole('button', { name: /add to sale/i }));

    await waitFor(() =>
      expect(onAddToCart).toHaveBeenCalledWith('p-06', {
        variantId: 'v-p06-lte',
        addonIds: ['add-p06-cradle'],
        quantity: 1,
      }),
    );
  });

  it('renders ThermalReceiptDialog with 58mm data attribute, fallback notice, and variant/addons', () => {
    const receipt = {
      ...SEED_RECEIPTS[0],
      items: [
        {
          productId: 'p-06',
          sku: 'SKU-1042-LT',
          name: 'Handheld Rugged POS Terminal',
          variantId: 'v-p06-lte',
          variantLabel: '4G LTE + Dual SIM · 64GB',
          addons: [{ addonId: 'add-p06-cradle', name: 'Charging Dock', price: 58 }],
          unitPrice: 553,
          quantity: 1,
          lineTotal: 553,
        },
      ],
    };

    render(
      <ThermalReceiptDialog
        open
        onOpenChange={vi.fn()}
        receipt={receipt}
        zReport={null}
        settings={{ ...SEED_SETTINGS, receiptPaperWidth: '58mm' }}
        fallbackReason="Hardware printer offline. Opening 58mm browser slip."
      />,
    );

    expect(screen.getByText(/hardware printer offline/i)).toBeInTheDocument();
    expect(screen.getByText(/variant: 4g lte \+ dual sim/i)).toBeInTheDocument();
    expect(screen.getByText(/\+ charging dock/i)).toBeInTheDocument();
    const printArea = document.getElementById('thermal-receipt-print-area');
    expect(printArea).toHaveAttribute('data-paper-width', '58mm');
  });

  it('renders SettingsView print queue retry controls and printer diagnostics action', async () => {
    const onRetryPrintJob = vi.fn().mockResolvedValue(undefined);
    const onDismissPrintJob = vi.fn().mockResolvedValue(undefined);
    const onRunPrinterDiagnostics = vi.fn().mockResolvedValue(undefined);

    render(
      <SettingsView
        shift={SEED_SHIFT}
        settings={SEED_SETTINGS}
        salesCountToday={12}
        serialPorts={[]}
        printJobs={[
          {
            id: 'pj-1',
            jobType: 'receipt',
            targetId: 'r-1',
            referenceNumber: '#POS-4081',
            paperWidth: '80mm',
            printerType: 'tcp',
            printerTarget: '192.168.1.50:9100',
            status: 'failed',
            attempts: 2,
            lastError: 'Printer socket timeout on 192.168.1.50:9100',
            createdAt: '2026-12-10T08:00:00Z',
            updatedAt: '2026-12-10T08:01:00Z',
          },
        ]}
        onSaveSettings={vi.fn().mockResolvedValue(undefined)}
        onLockTerminal={vi.fn().mockResolvedValue(undefined)}
        onOpenDrawerTest={vi.fn().mockResolvedValue(undefined)}
        onPrintZReport={vi.fn().mockResolvedValue(undefined)}
        onTriggerTestScan={vi.fn().mockResolvedValue(undefined)}
        onRetryPrintJob={onRetryPrintJob}
        onDismissPrintJob={onDismissPrintJob}
        onRunPrinterDiagnostics={onRunPrinterDiagnostics}
      />,
    );

    expect(screen.getByText('#POS-4081')).toBeInTheDocument();
    expect(screen.getByText(/printer socket timeout/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^retry$/i }));
    await waitFor(() => expect(onRetryPrintJob).toHaveBeenCalledWith('pj-1'));

    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    await waitFor(() => expect(onDismissPrintJob).toHaveBeenCalledWith('pj-1'));

    fireEvent.click(screen.getByRole('button', { name: /test print & diagnostics/i }));
    await waitFor(() => expect(onRunPrinterDiagnostics).toHaveBeenCalledTimes(1));
  });

  it('creates and attaches a new customer inline from the preorder form', async () => {
    const onCreatePreorder = vi.fn().mockResolvedValue(undefined);
    const onCreateCustomer = vi.fn().mockResolvedValue({
      id: 'cust-inline-999',
      accountId: 'CUST-999',
      name: 'Rift Valley Furnishings',
      phone: '+254 700 123 456',
      email: 'orders@riftvalley.example',
      accountType: 'Corporate',
      priceTier: 'Corporate',
      creditLimit: 0,
      balanceDue: 0,
      lastVisit: 'Today',
    });

    render(
      <ReceiptsView
        shift={SEED_SHIFT}
        receipts={SEED_RECEIPTS}
        preorders={SEED_PREORDERS}
        customers={SEED_CUSTOMERS}
        products={SEED_PRODUCTS}
        heldCount={0}
        requireManagerPin={false}
        onOpenHeldOrders={vi.fn()}
        onReprintReceipt={vi.fn().mockResolvedValue(undefined)}
        onRefundReceipt={vi.fn().mockResolvedValue(undefined)}
        onPrintZReport={vi.fn().mockResolvedValue(undefined)}
        onCreatePreorder={onCreatePreorder}
        onCreateCustomer={onCreateCustomer}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /preorders & custom orders/i }));
    fireEvent.click(screen.getByRole('button', { name: /new preorder \/ custom order/i }));

    fireEvent.click(screen.getByRole('button', { name: /new customer/i }));
    fireEvent.click(screen.getByRole('button', { name: /^corporate$/i }));
    fireEvent.change(screen.getByLabelText(/customer \/ company name/i), {
      target: { value: 'Rift Valley Furnishings' },
    });
    fireEvent.change(screen.getByLabelText(/^phone$/i), {
      target: { value: '+254 700 123 456' },
    });
    fireEvent.change(screen.getByLabelText(/email \(optional\)/i), {
      target: { value: 'orders@riftvalley.example' },
    });

    fireEvent.click(screen.getByRole('button', { name: /create & attach/i }));
    await waitFor(() =>
      expect(onCreateCustomer).toHaveBeenCalledWith({
        name: 'Rift Valley Furnishings',
        phone: '+254 700 123 456',
        email: 'orders@riftvalley.example',
        accountType: 'Corporate',
      }),
    );

    const customerTrigger = screen.getByRole('combobox', { name: /customer account/i });
    await waitFor(() => {
      expect(customerTrigger).toHaveTextContent('Rift Valley Furnishings');
      expect(customerTrigger).not.toHaveTextContent('cust-inline-999');
    });

    fireEvent.change(screen.getByRole('combobox', { name: /item \/ custom description/i }), {
      target: { value: 'Custom Oak Reception Desk' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create order/i }));

    await waitFor(() =>
      expect(onCreatePreorder).toHaveBeenCalledWith(
        expect.objectContaining({
          customerId: 'cust-inline-999',
          customerName: 'Rift Valley Furnishings',
        }),
      ),
    );
  });
});
