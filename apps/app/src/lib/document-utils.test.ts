import { describe, expect, it, vi } from 'vitest';
import {
  extractSafeFilename,
  formatMoneyInputFromCents,
  humanizeEnum,
  parseMoneyToCents,
  triggerBinaryPdfDownload,
} from './document-utils';

describe('document-utils', () => {
  describe('extractSafeFilename', () => {
    it('extracts quoted Content-Disposition filename', () => {
      expect(extractSafeFilename('attachment; filename="INV-2026-001.pdf"', 'fallback.pdf')).toBe(
        'INV-2026-001.pdf',
      );
    });

    it('prefers RFC 5987 filename* UTF-8 encoding', () => {
      expect(
        extractSafeFilename(
          'attachment; filename="plain.pdf"; filename*=UTF-8\'\'invoice%202026%2F01.pdf',
          'fallback.pdf',
        ),
      ).toBe('01.pdf');
    });

    it('strips path traversal and unsafe characters', () => {
      expect(
        extractSafeFilename('attachment; filename="../../etc/inv:bad*?.pdf"', 'fallback.pdf'),
      ).toBe('invbad.pdf');
    });

    it('appends .pdf when missing and falls back when header is absent', () => {
      expect(extractSafeFilename('attachment; filename="invoice-99"', 'fallback.pdf')).toBe(
        'invoice-99.pdf',
      );
      expect(extractSafeFilename(null, 'invoice-42')).toBe('invoice-42.pdf');
    });
  });

  describe('money and enum helpers', () => {
    it('converts between cents and decimal input strings', () => {
      expect(formatMoneyInputFromCents(12550)).toBe('125.50');
      expect(parseMoneyToCents('1,234.56')).toBe(123456);
      expect(parseMoneyToCents('')).toBeNull();
      expect(parseMoneyToCents('-5')).toBeNull();
    });

    it('humanizes API enum labels', () => {
      expect(humanizeEnum('PARTIALLY_PAID')).toBe('Partially Paid');
      expect(humanizeEnum('OUT_FOR_DELIVERY')).toBe('Out For Delivery');
      expect(humanizeEnum(null)).toBe('—');
    });
  });

  describe('triggerBinaryPdfDownload', () => {
    it('creates a PDF blob URL, clicks anchor, and schedules revoke', () => {
      vi.useFakeTimers();
      const createObjectURL = vi.fn(() => 'blob:mock-pdf-url');
      const revokeObjectURL = vi.fn();
      const originalCreate = URL.createObjectURL;
      const originalRevoke = URL.revokeObjectURL;
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      const binary = {
        data: new Uint8Array([37, 80, 68, 70]),
        contentType: 'application/pdf',
        contentDisposition: 'attachment; filename="INV-007.pdf"',
        etag: null,
        arrayBuffer: () => new ArrayBuffer(4),
        blob: () => new Blob(['%PDF'], { type: 'application/pdf' }),
      };

      try {
        const filename = triggerBinaryPdfDownload(binary, 'fallback.pdf');
        expect(filename).toBe('INV-007.pdf');
        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(clickSpy).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(1000);
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-pdf-url');
      } finally {
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
        clickSpy.mockRestore();
        vi.useRealTimers();
      }
    });

    it('throws when the server returns an empty or non-PDF payload', () => {
      const makeBinary = (bytes: Uint8Array<ArrayBuffer>, contentType = 'application/pdf') => ({
        data: bytes,
        contentType,
        contentDisposition: 'attachment; filename="INV-007.pdf"',
        etag: null,
        arrayBuffer: () => bytes.buffer,
        blob: () => new Blob([bytes], { type: contentType }),
      });

      expect(() => triggerBinaryPdfDownload(makeBinary(new Uint8Array([])), 'inv.pdf')).toThrow(
        /empty PDF/i,
      );
      expect(() =>
        triggerBinaryPdfDownload(
          makeBinary(
            new Uint8Array(new TextEncoder().encode('<!DOCTYPE html><html>Login</html>')),
            'text/html',
          ),
          'inv.pdf',
        ),
      ).toThrow(/valid PDF/i);
    });
  });
});
