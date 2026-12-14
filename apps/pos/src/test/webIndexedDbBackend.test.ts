import { beforeEach, describe, expect, it } from 'vitest';
import {
  resetWebDbCacheForTests,
  webIndexedDbBackend,
} from '@/src/services/webIndexedDbBackend';

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

describe('webIndexedDbBackend POS & Delivery persistence', () => {
  beforeEach(async () => {
    await resetWebDbCacheForTests();
    await deleteDb('scace-pos-db');
  });

  it('signs in operator, locks terminal, and scans barcodes into cart', async () => {
    const initialShift = await webIndexedDbBackend.getShiftSession();
    expect(initialShift.status).toBe('Locked');

    const auth = await webIndexedDbBackend.signInTerminal({
      branchRegister: 'BR-04 Chicago · Register #02',
      email: 'elena.rostova@vektor-ops.com',
      passwordOrPin: '1234',
      keepBound: true,
    });
    expect(auth.authenticated).toBe(true);
    expect(auth.shift.status).toBe('Open');

    const cartBefore = await webIndexedDbBackend.getCart();
    const updatedCart = await webIndexedDbBackend.scanBarcode('6901234555903');
    expect(updatedCart.itemCount).toBe(cartBefore.itemCount + 1);

    const locked = await webIndexedDbBackend.lockTerminal();
    expect(locked.status).toBe('Locked');
  });

  it('completes cash checkout, updates stock/customer spend, and restores stock on PIN-verified refund', async () => {
    await webIndexedDbBackend.signInTerminal({
      branchRegister: 'BR-04 Chicago · Register #02',
      email: 'elena.rostova@vektor-ops.com',
      passwordOrPin: '1234',
      keepBound: true,
    });

    const productsBefore = await webIndexedDbBackend.listProducts();
    const scannerBefore = productsBefore.find((p) => p.id === 'p-01')!;
    const cart = await webIndexedDbBackend.getCart();

    const result = await webIndexedDbBackend.processCheckout({
      tenderMethod: 'Cash',
      amountTendered: cart.totalDue + 50,
    });

    expect(result.receipt.status).toBe('Paid');
    expect(result.receipt.changeDue).toBe(50);
    expect(result.cart.items).toHaveLength(0);

    const productsAfter = await webIndexedDbBackend.listProducts();
    const scannerAfter = productsAfter.find((p) => p.id === 'p-01')!;
    expect(scannerAfter.stockCount).toBe(scannerBefore.stockCount - 2);

    await expect(
      webIndexedDbBackend.refundReceipt(result.receipt.id, '000000'),
    ).rejects.toThrow('Invalid Supervisor PIN');

    const refunded = await webIndexedDbBackend.refundReceipt(result.receipt.id, '999999');
    expect(refunded.status).toBe('Refunded');

    const productsRestored = await webIndexedDbBackend.listProducts();
    expect(productsRestored.find((p) => p.id === 'p-01')!.stockCount).toBe(
      scannerBefore.stockCount,
    );
  });

  it('lists multiple deliveries, accepts QC idempotently, and persists delivery attachments', async () => {
    const deliveries = await webIndexedDbBackend.listDeliveries();
    expect(deliveries).toHaveLength(3);

    const productsBefore = await webIndexedDbBackend.listProducts();
    const scannerBefore = productsBefore.find((p) => p.id === 'p-01')!.stockCount;

    const del1 = deliveries.find((d) => d.id === 'del-1')!;
    const posted = await webIndexedDbBackend.acceptDeliveryQc(del1);
    expect(posted.status).toBe('Posted to Branch');

    const afterFirstPost = (await webIndexedDbBackend.listProducts()).find(
      (p) => p.id === 'p-01',
    )!.stockCount;
    expect(afterFirstPost).toBe(scannerBefore + 30);

    // Second accept call should not double-increment stock
    await webIndexedDbBackend.acceptDeliveryQc(posted);
    const afterSecondPost = (await webIndexedDbBackend.listProducts()).find(
      (p) => p.id === 'p-01',
    )!.stockCount;
    expect(afterSecondPost).toBe(afterFirstPost);

    await expect(
      webIndexedDbBackend.addDeliveryAttachment({
        deliveryId: 'del-1',
        fileName: 'script.sh',
        mimeType: 'application/x-sh',
        sizeBytes: 64,
        dataUrl: 'data:text/plain;base64,ZWNobyBoaQ==',
        source: 'web',
      }),
    ).rejects.toThrow('Unsupported file type');

    const saved = await webIndexedDbBackend.addDeliveryAttachment({
      deliveryId: 'del-1',
      fileName: '../invoice.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
      source: 'web',
    });
    expect(saved.fileName).toBe('invoice.pdf');

    const list = await webIndexedDbBackend.listDeliveryAttachments('del-1');
    expect(list).toHaveLength(1);
    expect((await webIndexedDbBackend.getDeliveryOrder('del-1')).attachmentsCount).toBe(1);

    await webIndexedDbBackend.deleteDeliveryAttachment(saved.id);
    expect(await webIndexedDbBackend.listDeliveryAttachments('del-1')).toHaveLength(0);
  });

  it('creates customers and stock replenishment requests', async () => {
    const customer = await webIndexedDbBackend.addCustomer({
      accountId: 'CUST-999',
      name: 'Rift Valley Logistics',
      phone: '+254 711 000 111',
      email: 'ops@riftvalley.co.ke',
      accountType: 'Corporate',
      priceTier: 'Corporate',
      creditLimit: 25000,
      taxId: 'P051999111X',
    });
    expect(customer.accountId).toBe('CUST-999');

    const req = await webIndexedDbBackend.submitStockRequest({
      requestId: 'REQ-500',
      priority: 'Urgent',
      sourceWarehouse: 'HQ-01',
      sku: 'SKU-5680',
      quantity: 5,
      neededBy: '2026-11-28',
      requestedBy: 'Elena Rostova',
      notes: 'Urgent shelf replacement',
    });
    expect(req.status).toBe('Submitted');
    expect((await webIndexedDbBackend.listStockRequests()).length).toBe(1);
  });

  it('creates, customizes, and tracks deposits and balances on customer preorders', async () => {
    const seeded = await webIndexedDbBackend.listPreorders();
    expect(seeded.length).toBe(3);

    const created = await webIndexedDbBackend.createPreorder({
      orderType: 'Custom Order',
      customerId: 'c-104',
      customerName: 'Meridian Logistics',
      dueDate: '2026-12-22',
      dimensions: '160cm x 80cm',
      specifications: 'Brushed aluminum kiosk stand with barcode holster',
      notes: 'Deliver with calibration report',
      items: [
        {
          productId: null,
          sku: 'CUST-STAND',
          name: 'Custom Kiosk Stand',
          quantity: 2,
          unitPrice: 300,
          customDetails: 'Matte black finish',
        },
      ],
      initialDeposit: 250,
      depositTenderMethod: 'M-Pesa STK',
      depositPaymentCode: 'mp 409',
    });

    expect(created.totalAmount).toBe(600);
    expect(created.depositPaid).toBe(250);
    expect(created.balanceDue).toBe(350);
    expect(created.payments).toHaveLength(1);
    expect(created.payments[0].paymentCode).toBe('MP409');

    await expect(
      webIndexedDbBackend.recordPreorderPayment({
        preorderId: created.id,
        amount: 500,
        tenderMethod: 'Cash',
        note: 'Overpayment',
      }),
    ).rejects.toThrow('cannot exceed the remaining balance due');

    await expect(
      webIndexedDbBackend.recordPreorderPayment({
        preorderId: created.id,
        amount: 100,
        tenderMethod: 'M-Pesa STK',
        paymentCode: '12',
        note: 'Too short',
      }),
    ).rejects.toThrow('at least 3 digits');

    const paid = await webIndexedDbBackend.recordPreorderPayment({
      preorderId: created.id,
      amount: 350,
      tenderMethod: 'Cash',
      paymentCode: '8421',
      note: 'Final settlement',
    });
    expect(paid.depositPaid).toBe(600);
    expect(paid.balanceDue).toBe(0);
    expect(paid.payments).toHaveLength(2);
    expect(paid.payments[1].paymentCode).toBe('8421');

    const updated = await webIndexedDbBackend.updatePreorder({
      id: created.id,
      orderType: 'Custom Order',
      status: 'Ready for Pickup',
      dueDate: '2026-12-24',
      dimensions: '165cm x 80cm',
      specifications: 'Brushed aluminum kiosk stand + dual holster',
      notes: 'Ready at Bay 1',
      items: [
        {
          productId: null,
          sku: 'CUST-STAND',
          name: 'Custom Kiosk Stand',
          quantity: 2,
          unitPrice: 325,
          customDetails: 'Added dual holster',
        },
      ],
    });
    expect(updated.status).toBe('Ready for Pickup');
    expect(updated.totalAmount).toBe(650);
    expect(updated.balanceDue).toBe(50);
  });

  it('records manual payment codes (>= 3 digits) on mobile checkout receipts', async () => {
    await expect(
      webIndexedDbBackend.processCheckout({
        tenderMethod: 'M-Pesa STK',
        paymentCode: '12',
      }),
    ).rejects.toThrow('at least 3 digits');

    const checkout = await webIndexedDbBackend.processCheckout({
      tenderMethod: 'M-Pesa STK',
      paymentCode: 'ubk 902',
    });

    expect(checkout.receipt.paymentCode).toBe('UBK902');
    expect(checkout.receipt.tenderMethod).toBe('M-Pesa STK');
  });

  it('tracks per-variant stock and addon pricing through checkout and refund', async () => {
    await webIndexedDbBackend.clearCart();
    await webIndexedDbBackend.addToCart('p-06', {
      variantId: 'v-p06-lte',
      addonIds: ['add-p06-cradle'],
      quantity: 2,
    });

    const afterBarcode = await webIndexedDbBackend.scanBarcode('6901234510421');
    expect(afterBarcode.items).toHaveLength(2);
    const lteLine = afterBarcode.items.find((i) => i.variantId === 'v-p06-lte')!;
    expect(lteLine.unitPrice).toBe(553); // 495 + 58
    expect(lteLine.addons).toHaveLength(1);

    // Total stock on v-p06-lte is 5; adding another line with 4 more for v-p06-lte must fail
    await expect(
      webIndexedDbBackend.addToCart('p-06', {
        variantId: 'v-p06-lte',
        addonIds: ['add-p06-boot'],
        quantity: 4,
      }),
    ).rejects.toThrow('Insufficient stock for SKU-1042-LT (5 left)');

    const checkout = await webIndexedDbBackend.processCheckout({
      tenderMethod: 'Cash',
      amountTendered: afterBarcode.totalDue + 100,
    });
    const receiptLte = checkout.receipt.items.find((i) => i.variantId === 'v-p06-lte')!;
    expect(receiptLte.variantLabel).toContain('4G LTE');
    expect(receiptLte.addons?.[0].name).toBe('Single-Slot Desktop Charging Dock');

    const afterProducts = await webIndexedDbBackend.listProducts();
    const p06After = afterProducts.find((p) => p.id === 'p-06')!;
    expect(p06After.variants?.find((v) => v.id === 'v-p06-lte')?.stockCount).toBe(3); // 5 - 2
    expect(p06After.variants?.find((v) => v.id === 'v-p06-wifi')?.stockCount).toBe(8); // 9 - 1
    expect(p06After.stockCount).toBe(11);

    await webIndexedDbBackend.refundReceipt(checkout.receipt.id, '999999');
    const restoredProducts = await webIndexedDbBackend.listProducts();
    const p06Restored = restoredProducts.find((p) => p.id === 'p-06')!;
    expect(p06Restored.variants?.find((v) => v.id === 'v-p06-lte')?.stockCount).toBe(5);
    expect(p06Restored.variants?.find((v) => v.id === 'v-p06-wifi')?.stockCount).toBe(9);
  });

  it('queues failed hardware print jobs with fallback flag and supports retry/dismiss/diagnostics', async () => {
    const currentSettings = await webIndexedDbBackend.getSettings();
    await webIndexedDbBackend.updateSettings({
      ...currentSettings,
      printerType: 'tcp',
      printerTarget: '192.168.1.50:9100',
      autoPrintReceipt: true,
    });

    const cart = await webIndexedDbBackend.getCart();
    const checkout = await webIndexedDbBackend.processCheckout({
      tenderMethod: 'Cash',
      amountTendered: cart.totalDue,
    });

    expect(checkout.printed).toBe(false);
    expect(checkout.fallbackToBrowser).toBe(true);
    expect(checkout.failedPrintJobId).toBeTruthy();

    const jobs = await webIndexedDbBackend.listPrintJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].status).toBe('failed');
    expect(jobs[0].attempts).toBe(1);

    const retryRes = await webIndexedDbBackend.retryPrintJob(jobs[0].id);
    expect(retryRes.ok).toBe(false);
    expect(retryRes.fallbackToBrowser).toBe(true);

    const jobsAfterRetry = await webIndexedDbBackend.listPrintJobs();
    expect(jobsAfterRetry[0].attempts).toBe(2);

    const diagRes = await webIndexedDbBackend.runPrinterDiagnostics();
    expect(diagRes.ok).toBe(false);
    expect(diagRes.fallbackToBrowser).toBe(true);
    expect((await webIndexedDbBackend.listPrintJobs()).length).toBe(2);

    const afterDismiss = await webIndexedDbBackend.dismissPrintJob(jobs[0].id);
    expect(afterDismiss).toHaveLength(1);
  });

  it('prints cloud receipt payloads and Z-reports and records retryable jobs on failure', async () => {
    const currentSettings = await webIndexedDbBackend.getSettings();
    const tcpSettings = {
      ...currentSettings,
      printerType: 'tcp' as const,
      printerTarget: '192.168.1.99:9100',
    };
    await webIndexedDbBackend.updateSettings(tcpSettings);
    const [receipt, report] = await Promise.all([
      webIndexedDbBackend.listReceipts().then((list) => list[0]),
      webIndexedDbBackend.getZReport(),
    ]);

    const receiptRes = await webIndexedDbBackend.printReceiptPayload(
      { ...receipt, id: 'cloud-rec-1', receiptNumber: 'RCP-CLOUD-01' },
      tcpSettings,
      true,
    );
    expect(receiptRes.ok).toBe(false);
    expect(receiptRes.jobId).toBeTruthy();

    const zRes = await webIndexedDbBackend.printZReportPayload(report, tcpSettings);
    expect(zRes.ok).toBe(false);
    expect(zRes.jobId).toBeTruthy();

    const jobs = await webIndexedDbBackend.listPrintJobs();
    expect(jobs).toHaveLength(2);
    const retryCloud = await webIndexedDbBackend.retryPrintJob(receiptRes.jobId!);
    expect(retryCloud.fallbackToBrowser).toBe(true);
  });
});

