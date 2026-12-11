import { describe, expect, it } from 'vitest';
import {
  buildCartLineKey,
  formatKsh,
  getProductEffectiveStock,
  getProductPriceSummary,
  isConfigurableProduct,
  isTauriRuntime,
  isValidPaymentCode,
  normalizePaymentCode,
  roundCurrency,
  sanitizeEscposText,
  wrapEscposText,
} from '@/src/lib/utils';
import { SEED_PRODUCTS, SEED_RECEIPTS, SEED_SETTINGS } from '@/src/services/seedData';
import {
  buildDiagnosticsEscposBytes,
  buildDrawerKickBytes,
  buildReceiptEscposBytes,
  buildZReportEscposBytes,
} from '@/src/services/webHardware';

function containsSubsequence(haystack: Uint8Array, needle: number[]): boolean {
  for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    let matched = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

describe('POS formatting & hardware ESC/POS builders', () => {
  it('validates and normalizes manual payment codes requiring at least 3 digits', () => {
    expect(normalizePaymentCode(' tx 409 ')).toBe('TX409');
    expect(isValidPaymentCode('12')).toBe(false);
    expect(isValidPaymentCode('AB12')).toBe(false);
    expect(isValidPaymentCode('ABC')).toBe(false);
    expect(isValidPaymentCode('123')).toBe(true);
    expect(isValidPaymentCode('mp409')).toBe(true);
    expect(isValidPaymentCode('UBK-8421')).toBe(true);
  });

  it('formats Kenyan Shilling currency cleanly', () => {
    expect(formatKsh(168.5)).toBe('Ksh 168.50');
    expect(formatKsh(0)).toBe('Ksh 0.00');
    expect(formatKsh(Number.NaN)).toBe('Ksh 0.00');
  });

  it('rounds currency to 2 decimal places', () => {
    expect(roundCurrency(10.005)).toBe(10.01);
    expect(roundCurrency(168.5 * 0.0825)).toBe(13.9);
  });

  it('detects non-Tauri runtime in standard browser/test environments', () => {
    expect(isTauriRuntime()).toBe(false);
  });

  it('computes variant cart keys, effective stock, and price ranges', () => {
    expect(buildCartLineKey('p-06', 'v-p06-lte', ['add-b', 'add-a'])).toBe(
      'p-06::v-p06-lte::add-a,add-b',
    );
    const simple = SEED_PRODUCTS.find((p) => p.id === 'p-01')!;
    const configurable = SEED_PRODUCTS.find((p) => p.id === 'p-06')!;
    expect(isConfigurableProduct(simple)).toBe(false);
    expect(isConfigurableProduct(configurable)).toBe(true);
    expect(getProductEffectiveStock(configurable)).toBe(14);
    expect(getProductEffectiveStock(configurable, 'v-p06-lte')).toBe(5);
    expect(getProductPriceSummary(configurable)).toEqual({
      minPrice: 420,
      maxPrice: 640,
      hasRange: true,
    });
  });

  it('sanitizes curly punctuation and wraps ESC/POS lines to roll width', () => {
    expect(sanitizeEscposText('“Scace”—POS × 2')).toBe('"Scace"-POS x 2');
    const wrapped = wrapEscposText('Handheld Rugged POS Terminal with Extra Long Warranty', 24);
    expect(wrapped.length).toBeGreaterThan(1);
    expect(wrapped.every((line) => line.length <= 24)).toBe(true);
  });

  it('builds valid ESC/POS receipt bytes with native Code128, QR, and variant/addons', () => {
    const receiptWithVariant = {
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
    const qrSettings = { ...SEED_SETTINGS, receiptShowBarcode: true, receiptShowQrCode: true };
    const bytes = buildReceiptEscposBytes(receiptWithVariant, qrSettings);
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);
    expect(bytes.slice(-4)).toEqual(new Uint8Array([0x1d, 0x56, 66, 0]));
    // Native GS k 73 Code128
    expect(containsSubsequence(bytes, [0x1d, 0x6b, 73])).toBe(true);
    // Native GS ( k Model 2 QR
    expect(containsSubsequence(bytes, [0x1d, 0x28, 0x6b, 4, 0, 49, 65, 50, 0])).toBe(true);
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('SCACE POS');
    expect(decoded).toContain('Variant: 4G LTE + Dual SIM');
    expect(decoded).toContain('+ Charging Dock');
    expect(decoded).not.toContain('[BARCODE:');
  });

  it('applies receipt customization and 58mm column width to ESC/POS bytes', () => {
    const customSettings = {
      ...SEED_SETTINGS,
      receiptBusinessName: 'VEKTOR HUB',
      receiptFooterMessage: 'Warranty valid 30 days',
      receiptPaperWidth: '58mm' as const,
      receiptShowCashier: false,
      receiptShowCustomer: false,
      receiptShowTaxBreakdown: false,
      receiptShowBarcode: false,
    };
    const bytes = buildReceiptEscposBytes(SEED_RECEIPTS[0], customSettings);
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('VEKTOR HUB');
    expect(decoded).toContain('Warranty valid 30 days');
    expect(decoded).toContain('--------------------------------\n');
    expect(decoded).not.toContain('Cashier:');
    expect(decoded).not.toContain('Customer:');
    expect(decoded).not.toContain('Subtotal');
  });

  it('builds RJ12 drawer kick pulse, diagnostics ruler, and Z-Report ESC/POS bytes', () => {
    expect(buildDrawerKickBytes()).toEqual(new Uint8Array([0x1b, 0x70, 0, 25, 250]));
    const diagBytes = buildDiagnosticsEscposBytes({ ...SEED_SETTINGS, receiptPaperWidth: '58mm' });
    const diagDecoded = new TextDecoder().decode(diagBytes);
    expect(diagDecoded).toContain('WIDTH 58mm (32 COLS)');

    const zBytes = buildZReportEscposBytes(
      {
        shiftId: 'SHIFT-0402',
        branchName: 'BR-04 Chicago',
        registerName: 'Register #02',
        cashierName: 'Elena Rostova',
        openedAt: '08:00',
        generatedAt: '2026-11-27 12:00:00',
        totalSalesCount: 14,
        refundedCount: 1,
        grossSales: 5120,
        cardTotal: 2800,
        mpesaTotal: 1475,
        cashTotal: 845,
        openingFloat: 500,
        expectedDrawerBalance: 1345,
      },
      '58mm',
    );
    const decoded = new TextDecoder().decode(zBytes);
    expect(decoded).toContain('SHIFT Z-REPORT');
    expect(decoded).toContain('--------------------------------\n');
    expect(decoded).toContain('GROSS SALES');
  });
});
