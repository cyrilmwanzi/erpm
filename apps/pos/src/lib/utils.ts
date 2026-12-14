import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Product } from '@/src/types/pos';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatKsh(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `Ksh ${safe.toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function normalizePaymentCode(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

export function isValidPaymentCode(raw: string): boolean {
  const code = normalizePaymentCode(raw);
  if (!/^[A-Z0-9-]{3,}$/.test(code)) {
    return false;
  }
  const digitCount = (code.match(/\d/g) ?? []).length;
  return digitCount >= 3;
}

export function buildCartLineKey(
  productId: string,
  variantId?: string | null,
  addonIds?: string[],
): string {
  const sortedAddons = [...(addonIds ?? [])]
    .map((id) => id.trim())
    .filter(Boolean)
    .sort();
  return `${productId}::${variantId?.trim() || 'default'}::${sortedAddons.join(',')}`;
}

export function isConfigurableProduct(product: Product): boolean {
  return Boolean(
    (product.variants && product.variants.length > 0) ||
      (product.addons && product.addons.length > 0) ||
      (product.addonGroups && product.addonGroups.length > 0) ||
      product.hasAddons,
  );
}

export function getProductEffectiveStock(product: Product, variantId?: string | null): number {
  if (product.isService) return 999;
  if (product.variants && product.variants.length > 0) {
    if (variantId) {
      return product.variants.find((v) => v.id === variantId)?.stockCount ?? 0;
    }
    return product.variants.reduce((sum, v) => sum + Math.max(0, v.stockCount), 0);
  }
  return product.stockCount;
}

export function getProductPriceSummary(product: Product): {
  minPrice: number;
  maxPrice: number;
  hasRange: boolean;
} {
  if (product.variants && product.variants.length > 0) {
    const prices = product.variants.map((v) => v.unitPrice);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    return {
      minPrice,
      maxPrice,
      hasRange: Math.abs(maxPrice - minPrice) > 0.001,
    };
  }
  return {
    minPrice: product.unitPrice,
    maxPrice: product.unitPrice,
    hasRange: false,
  };
}

export function sanitizeEscposText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00B7/g, '·')
    .replace(/[^\x20-\x7E\n]/g, (ch) => (ch === '·' ? '-' : '?'));
}

export function wrapEscposText(text: string, maxCols: number): string[] {
  const width = Math.max(8, maxCols);
  const clean = sanitizeEscposText(text).trim();
  if (!clean) return [];

  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';

    for (const word of words) {
      if (word.length > width) {
        if (current) {
          lines.push(current);
          current = '';
        }
        for (let i = 0; i < word.length; i += width) {
          lines.push(word.slice(i, i + width));
        }
        continue;
      }
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= width) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) {
      lines.push(current);
    }
  }
  return lines;
}
