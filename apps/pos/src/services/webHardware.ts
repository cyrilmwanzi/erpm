import { sanitizeEscposText, wrapEscposText } from '@/src/lib/utils';
import type { HardwareActionResult, Receipt, TerminalSettings, ZReportSummary } from '@/src/types/pos';

interface SerialPortInfo {
  usbVendorId?: number;
  usbProductId?: number;
}

interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close?: () => Promise<void>;
  getInfo?: () => SerialPortInfo;
  addEventListener?: (event: string, cb: () => void) => void;
  writable: WritableStream<Uint8Array> | null;
}

type NavigatorWithSerial = Omit<Navigator, 'serial'> & {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
    getPorts?: () => Promise<SerialPortLike[]>;
  };
};

let activeSerialPort: SerialPortLike | null = null;
let activeSerialLabel = '';

function describeSerialPort(port: SerialPortLike): string {
  const info = port.getInfo?.();
  if (info?.usbVendorId && info?.usbProductId) {
    const vid = info.usbVendorId.toString(16).padStart(4, '0').toUpperCase();
    const pid = info.usbProductId.toString(16).padStart(4, '0').toUpperCase();
    return `USB Serial (${vid}:${pid})`;
  }
  return 'Web Serial Printer';
}

function attachDisconnectListener(port: SerialPortLike): void {
  port.addEventListener?.('disconnect', () => {
    if (activeSerialPort === port) {
      activeSerialPort = null;
      activeSerialLabel = '';
    }
  });
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function hasConnectedWebSerialPrinter(): boolean {
  return activeSerialPort !== null && activeSerialPort.writable !== null;
}

export function getWebSerialPrinterLabel(): string {
  return activeSerialLabel;
}

export async function disconnectWebSerialPrinter(): Promise<void> {
  const port = activeSerialPort;
  activeSerialPort = null;
  activeSerialLabel = '';
  if (port?.close) {
    await port.close().catch(() => undefined);
  }
}

export async function reconnectWebSerialPrinter(baudRate = 9600): Promise<HardwareActionResult> {
  const nav = navigator as NavigatorWithSerial;
  if (!nav.serial?.getPorts) {
    return {
      ok: false,
      fallbackToBrowser: true,
      message: 'Web Serial port recovery is unavailable in this browser.',
    };
  }
  try {
    const ports = await nav.serial.getPorts();
    if (!ports.length) {
      return {
        ok: false,
        fallbackToBrowser: true,
        message: 'No previously paired Web Serial printer found. Click Pair Web Serial Printer first.',
      };
    }
    const port = ports[0];
    if (!port.writable) {
      await port.open({ baudRate });
    }
    attachDisconnectListener(port);
    activeSerialPort = port;
    activeSerialLabel = describeSerialPort(port);
    return {
      ok: true,
      message: `Reconnected ${activeSerialLabel} at ${baudRate} baud.`,
    };
  } catch (err) {
    activeSerialPort = null;
    activeSerialLabel = '';
    const msg = err instanceof Error ? err.message : 'Unable to reopen Web Serial port';
    return { ok: false, fallbackToBrowser: true, message: msg };
  }
}

export async function connectWebSerialPrinter(baudRate = 9600): Promise<HardwareActionResult> {
  const nav = navigator as NavigatorWithSerial;
  if (!nav.serial) {
    return {
      ok: false,
      fallbackToBrowser: true,
      message: 'Web Serial API is unavailable in this browser. Use Chromium or the Tauri desktop app.',
    };
  }
  try {
    const port = await nav.serial.requestPort();
    if (!port.writable) {
      await port.open({ baudRate });
    }
    attachDisconnectListener(port);
    activeSerialPort = port;
    activeSerialLabel = describeSerialPort(port);
    return { ok: true, message: `Connected ${activeSerialLabel} at ${baudRate} baud.` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Port selection cancelled';
    return { ok: false, fallbackToBrowser: true, message: msg };
  }
}

export async function writeEscposToWebSerial(
  bytes: Uint8Array,
  timeoutMs = 4500,
): Promise<HardwareActionResult> {
  if (!activeSerialPort || !activeSerialPort.writable) {
    return {
      ok: false,
      fallbackToBrowser: true,
      message: 'No Web Serial printer connected. Opening browser thermal slip fallback.',
    };
  }
  let writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    writer = activeSerialPort.writable.getWriter();
    await Promise.race([
      writer.write(bytes),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Thermal printer write timed out')), timeoutMs);
      }),
    ]);
    return {
      ok: true,
      message: `Sent ${bytes.length} ESC/POS bytes via ${activeSerialLabel || 'Web Serial'}.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Web Serial write failed';
    activeSerialPort = null;
    activeSerialLabel = '';
    return {
      ok: false,
      fallbackToBrowser: true,
      message: `Serial printer error (${msg}). Falling back to browser slip.`,
    };
  } finally {
    if (timer) clearTimeout(timer);
    try {
      writer?.releaseLock();
    } catch {
      // Ignore release errors when stream aborted
    }
  }
}

const ESC = 0x1b;
const GS = 0x1d;
const encoder = new TextEncoder();

function formatEscposPair(left: string, right: string, cols: number): string {
  const safeLeft = sanitizeEscposText(left);
  const safeRight = sanitizeEscposText(right);
  if (safeLeft.length + safeRight.length + 1 > cols) {
    const maxLeft = Math.max(4, cols - safeRight.length - 1);
    const trimmedLeft = safeLeft.slice(0, maxLeft);
    const gap = Math.max(1, cols - trimmedLeft.length - safeRight.length);
    return `${trimmedLeft}${' '.repeat(gap)}${safeRight}\n`;
  }
  const gap = cols - safeLeft.length - safeRight.length;
  return `${safeLeft}${' '.repeat(gap)}${safeRight}\n`;
}

function buildCode128Commands(rawCode: string): Uint8Array[] {
  const clean = sanitizeEscposText(rawCode).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24) || 'POS';
  // Code 128 subset B prefix: '{B'
  const payload = encoder.encode(`{B${clean}`);
  return [
    new Uint8Array([GS, 0x68, 56]), // Height 56 dots
    new Uint8Array([GS, 0x77, 2]), // Module width 2
    new Uint8Array([GS, 0x48, 2]), // HRI text below barcode
    new Uint8Array([GS, 0x6b, 73, payload.length]), // Code 128 (fn 73)
    payload,
    encoder.encode('\n'),
  ];
}

function buildQrCodeCommands(content: string): Uint8Array[] {
  const clean = sanitizeEscposText(content);
  const data = encoder.encode(clean);
  const totalLen = data.length + 3;
  const pL = totalLen & 0xff;
  const pH = (totalLen >> 8) & 0xff;
  return [
    // Model 2
    new Uint8Array([GS, 0x28, 0x6b, 4, 0, 49, 65, 50, 0]),
    // Module size 5
    new Uint8Array([GS, 0x28, 0x6b, 3, 0, 49, 67, 5]),
    // Error correction Level M (49)
    new Uint8Array([GS, 0x28, 0x6b, 3, 0, 49, 69, 49]),
    // Store symbol data
    new Uint8Array([GS, 0x28, 0x6b, pL, pH, 49, 80, 48]),
    data,
    // Print stored QR symbol
    new Uint8Array([GS, 0x28, 0x6b, 3, 0, 49, 81, 48]),
    encoder.encode('\n'),
  ];
}

export function buildReceiptEscposBytes(receipt: Receipt, settings: TerminalSettings): Uint8Array {
  const cols = settings.receiptPaperWidth === '58mm' ? 32 : 42;
  const divider = `${'-'.repeat(cols)}\n`;
  const businessName = sanitizeEscposText(settings.receiptBusinessName?.trim() || 'SCACE POS');

  const parts: Uint8Array[] = [];
  const push = (bytes: number[] | string | Uint8Array) => {
    if (bytes instanceof Uint8Array) {
      parts.push(bytes);
    } else if (typeof bytes === 'string') {
      parts.push(encoder.encode(sanitizeEscposText(bytes)));
    } else {
      parts.push(new Uint8Array(bytes));
    }
  };
  const pushWrapped = (text: string, indent = '') => {
    const innerWidth = Math.max(10, cols - indent.length);
    for (const line of wrapEscposText(text, innerWidth)) {
      push(`${indent}${line}\n`);
    }
  };

  push([ESC, 0x40]); // Initialize printer
  push([ESC, 0x61, 1]); // Center align
  push([ESC, 0x45, 1, GS, 0x21, 0x11]); // Bold + double size
  pushWrapped(businessName);
  push([GS, 0x21, 0x00, ESC, 0x45, 0]);

  if (settings.receiptHeaderSubtitle?.trim()) {
    pushWrapped(settings.receiptHeaderSubtitle);
  }
  if (settings.receiptAddressLine?.trim()) {
    pushWrapped(settings.receiptAddressLine);
  }
  if (settings.receiptPhone?.trim()) {
    pushWrapped(`Tel: ${settings.receiptPhone.trim()}`);
  }
  if (settings.receiptTaxPin?.trim()) {
    pushWrapped(settings.receiptTaxPin);
  }

  pushWrapped(`${settings.branchLocation} - ${settings.registerNumber}`);
  pushWrapped(`Receipt ${receipt.receiptNumber}  ${receipt.timeLabel}`);
  if (settings.receiptShowCashier) {
    pushWrapped(`Cashier: ${receipt.cashierName}`);
  }
  if (settings.receiptShowCustomer) {
    pushWrapped(`Customer: ${receipt.customerName}`);
  }

  push([ESC, 0x61, 0]); // Left align
  push(divider);

  for (const item of receipt.items) {
    pushWrapped(item.name);
    if (item.variantLabel?.trim()) {
      pushWrapped(`Variant: ${item.variantLabel.trim()}`, '  ');
    }
    if (item.addons && item.addons.length > 0) {
      for (const addon of item.addons) {
        push(
          formatEscposPair(
            `  + ${addon.name}`,
            `Ksh ${addon.price.toFixed(2)}`,
            cols,
          ),
        );
      }
    }
    const qtyPrice = `  ${item.quantity} x ${item.unitPrice.toFixed(2)}`;
    const total = `Ksh ${item.lineTotal.toFixed(2)}`;
    push(formatEscposPair(qtyPrice, total, cols));
  }

  push(divider);
  if (settings.receiptShowTaxBreakdown) {
    push(formatEscposPair('Subtotal', `Ksh ${receipt.subtotal.toFixed(2)}`, cols));
    if (receipt.discountAmount > 0) {
      push(formatEscposPair('Discount', `-Ksh ${receipt.discountAmount.toFixed(2)}`, cols));
    }
    push(formatEscposPair('Sales Tax', `Ksh ${receipt.taxAmount.toFixed(2)}`, cols));
  }
  push([ESC, 0x45, 1]);
  push(formatEscposPair('TOTAL', `Ksh ${receipt.totalAmount.toFixed(2)}`, cols));
  push([ESC, 0x45, 0]);
  push(formatEscposPair('Tender', receipt.tenderMethod, cols));
  push(formatEscposPair('Amount Tendered', `Ksh ${receipt.amountTendered.toFixed(2)}`, cols));
  if (receipt.changeDue > 0) {
    push(formatEscposPair('Change Due', `Ksh ${receipt.changeDue.toFixed(2)}`, cols));
  }
  if (receipt.mpesaPhone) {
    pushWrapped(`Mobile Ref: ${receipt.mpesaPhone}`);
  }
  if (receipt.paymentCode) {
    pushWrapped(`Payment Code: ${receipt.paymentCode}`);
  }

  if (receipt.kraFiscal && receipt.kraFiscal.status !== 'SKIPPED') {
    push([ESC, 0x61, 0]);
    push(divider);
    if (receipt.kraFiscal.status === 'FISCALIZED') {
      pushWrapped('KRA eTIMS CONTROL UNIT');
      if (receipt.kraFiscal.cuInvoiceNumber) {
        pushWrapped(`CU Inv No: ${receipt.kraFiscal.cuInvoiceNumber}`);
      }
      if (receipt.kraFiscal.sdcId) {
        pushWrapped(`SDC ID: ${receipt.kraFiscal.sdcId}`);
      }
      if (receipt.kraFiscal.mrcNo) {
        pushWrapped(`MRC No: ${receipt.kraFiscal.mrcNo}`);
      }
      if (receipt.kraFiscal.receiptSignature) {
        pushWrapped(`CU Sig: ${receipt.kraFiscal.receiptSignature}`);
      }
    } else {
      pushWrapped(`KRA eTIMS: Queued (${receipt.kraFiscal.status})`);
    }
  }

  push([ESC, 0x61, 1]);
  if (settings.receiptShowBarcode) {
    push('\n');
    for (const cmd of buildCode128Commands(receipt.receiptNumber.replace(/^#/, ''))) {
      push(cmd);
    }
  }
  const kraQrTarget =
    receipt.kraFiscal?.status === 'FISCALIZED'
      ? receipt.kraFiscal.verificationUrl || receipt.kraFiscal.qrCodePayload || null
      : null;
  if (kraQrTarget || settings.receiptShowQrCode) {
    const verifyUrl =
      kraQrTarget ||
      `https://verify.scace-pos.local/r/${encodeURIComponent(receipt.receiptNumber)}`;
    for (const cmd of buildQrCodeCommands(verifyUrl)) {
      push(cmd);
    }
    push(kraQrTarget ? 'Verify on KRA eTIMS\n' : 'Scan for e-Receipt\n');
  }

  const footerMsg = settings.receiptFooterMessage?.trim() || 'Thank you for your business';
  push('\n');
  pushWrapped(footerMsg);
  if (settings.receiptPromoLine?.trim()) {
    pushWrapped(settings.receiptPromoLine);
  }
  push('Powered by Scace POS\n\n\n\n');
  push([GS, 0x56, 66, 0]);

  const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function buildDrawerKickBytes(): Uint8Array {
  return new Uint8Array([ESC, 0x70, 0, 25, 250]);
}

export function buildZReportEscposBytes(
  report: ZReportSummary,
  paperWidth: '80mm' | '58mm' | string = '80mm',
): Uint8Array {
  const cols = paperWidth === '58mm' ? 32 : 42;
  const divider = `${'-'.repeat(cols)}\n`;
  const parts: Uint8Array[] = [];
  const push = (bytes: number[] | string) => {
    parts.push(
      typeof bytes === 'string'
        ? encoder.encode(sanitizeEscposText(bytes))
        : new Uint8Array(bytes),
    );
  };

  push([ESC, 0x40, ESC, 0x61, 1, ESC, 0x45, 1]);
  push('SCACE POS - SHIFT Z-REPORT\n');
  push([ESC, 0x45, 0]);
  push(`${report.branchName} / ${report.registerName}\n`);
  push(`Shift: ${report.shiftId}  Opened: ${report.openedAt}\n`);
  push(`Cashier: ${report.cashierName}\n`);
  push([ESC, 0x61, 0]);
  push(divider);
  push(formatEscposPair('Sales Count', String(report.totalSalesCount), cols));
  push(formatEscposPair('Refunds', String(report.refundedCount), cols));
  push(formatEscposPair('Mobile Total', `Ksh ${report.mpesaTotal.toFixed(2)}`, cols));
  push(formatEscposPair('Cash Total', `Ksh ${report.cashTotal.toFixed(2)}`, cols));
  push(divider);
  push([ESC, 0x45, 1]);
  push(formatEscposPair('GROSS SALES', `Ksh ${report.grossSales.toFixed(2)}`, cols));
  push(formatEscposPair('EXPECTED DRAWER', `Ksh ${report.expectedDrawerBalance.toFixed(2)}`, cols));
  push([ESC, 0x45, 0]);
  push('\n\n\n\n');
  push([GS, 0x56, 66, 0]);

  const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function buildDiagnosticsEscposBytes(settings: TerminalSettings): Uint8Array {
  const cols = settings.receiptPaperWidth === '58mm' ? 32 : 42;
  const ruler = Array.from({ length: cols }, (_, idx) => ((idx + 1) % 10)).join('');
  const sampleReceipt: Receipt = {
    id: 'diag-sample',
    receiptNumber: '#POS-TEST',
    createdAt: new Date().toISOString(),
    timeLabel: 'TEST',
    customerName: 'Diagnostics Check',
    itemCount: 1,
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
    tenderMethod: 'Cash',
    subtotal: 553,
    discountAmount: 0,
    taxAmount: 0,
    totalAmount: 553,
    amountTendered: 553,
    changeDue: 0,
    mpesaPhone: null,
    paymentCode: null,
    status: 'Paid',
    cashierName: 'Thermal Test',
  };

  const base = buildReceiptEscposBytes(sampleReceipt, settings);
  const headerPrefix = encoder.encode(`WIDTH ${settings.receiptPaperWidth} (${cols} COLS)\n${ruler}\n`);
  const out = new Uint8Array(2 + headerPrefix.length + base.length);
  out.set([ESC, 0x40], 0);
  out.set(headerPrefix, 2);
  out.set(base, 2 + headerPrefix.length);
  return out;
}

export function isCameraBarcodeSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
}
