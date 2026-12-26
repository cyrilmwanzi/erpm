import type { SdkBinaryResponse } from '@scace/sdk';

/**
 * Extracts a safe filename from a Content-Disposition header with traversal and
 * character sanitization, falling back to a sanitized default name.
 */
export function extractSafeFilename(
  contentDisposition: string | null | undefined,
  fallback: string,
): string {
  const safeFallback = sanitizeFilename(fallback, 'document.pdf');
  if (!contentDisposition) {
    return safeFallback;
  }

  // Prefer RFC 5987 filename*=UTF-8''... if present.
  const utf8Match = contentDisposition.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      const decoded = decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
      const candidate = sanitizeFilename(decoded, safeFallback);
      if (candidate) return candidate;
    } catch {
      // Ignore malformed percent-encoding and fall through.
    }
  }

  const plainMatch = contentDisposition.match(/filename\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\s]+))/i);
  const raw = plainMatch?.[1] ?? plainMatch?.[2] ?? plainMatch?.[3];
  if (!raw) {
    return safeFallback;
  }
  return sanitizeFilename(raw, safeFallback);
}

function sanitizeFilename(raw: string, fallback: string): string {
  // Strip any directory components and unsafe control/path characters.
  const withoutControlChars = Array.from(raw.split(/[\\/]/).pop() ?? '')
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join('');

  const base = withoutControlChars
    .replace(/[<>:"|?*]/g, '')
    .replace(/\s+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .trim();

  if (!base) {
    return fallback;
  }

  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

function isPdfHeader(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 // F
  );
}

/**
 * Downloads a binary PDF SDK response using a temporary Blob URL.
 * Validates the payload is a non-empty PDF before triggering download.
 * Returns the resolved filename that was used.
 */
export function triggerBinaryPdfDownload(
  binary: SdkBinaryResponse,
  fallbackFilename: string,
): string {
  const filename = extractSafeFilename(binary.contentDisposition, fallbackFilename);
  if (!binary.data || binary.data.byteLength === 0) {
    throw new Error('The server returned an empty PDF document.');
  }
  if (!isPdfHeader(binary.data)) {
    throw new Error('The server did not return a valid PDF document.');
  }
  const rawBlob = binary.blob();
  const pdfBlob =
    rawBlob.type === 'application/pdf' ? rawBlob : new Blob([rawBlob], { type: 'application/pdf' });
  const url = URL.createObjectURL(pdfBlob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    // Give the browser a moment to start reading the blob before revoking.
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
  return filename;
}

export function formatMoneyInputFromCents(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return '';
  return (cents / 100).toFixed(2);
}

export function parseMoneyToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export function parseOptionalPositiveInt(raw: string): number | undefined {
  const cleaned = raw.trim();
  if (!cleaned) return undefined;
  const num = Number.parseInt(cleaned, 10);
  if (!Number.isFinite(num) || num < 1) return undefined;
  return num;
}

export function parseOptionalNonNegativeInt(raw: string): number | undefined {
  const cleaned = raw.trim();
  if (!cleaned) return undefined;
  const num = Number.parseInt(cleaned, 10);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return num;
}

export function toDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toIsoOrNull(dateTimeLocalOrDate: string): string | null {
  const trimmed = dateTimeLocalOrDate.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function toDateOnlyInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toISOString().slice(0, 10);
}

export function formatShortDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function humanizeEnum(value: string | null | undefined): string {
  if (!value) return '—';
  return value
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}
