import { isTauriRuntime, roundCurrency } from '@/src/lib/utils';
import {
  BROWSER_STORAGE_KEYS,
  DEFAULT_SCACE_API_URL,
  DEFAULT_SCACE_AUTH_URL,
  ScaceApiError,
  clearBrowserCheckInToken,
  clearBrowserPairing,
  clearWebOAuthSession,
  completeWebOAuthCallback,
  getOrCreateBrowserHardwareId,
  getStoredAuthPortalUrl,
  getStoredBrowserApiUrl,
  getStoredWebOAuthSession,
  hasPendingWebOAuthCallback,
  normalizeScaceError,
  persistBrowserCheckInToken,
  persistBrowserPairing,
  persistSelectedWebBranch,
  persistSelectedWebOrganization,
  persistWebOAuthSession,
  restoreBrowserDeviceAuth,
  restoreWebOAuthSession,
  scaceSdk,
  setStoredAuthPortalUrl,
  setStoredBrowserApiUrl,
  startWebOAuthSignIn,
} from '@/src/services/scaceSdk';
import { tauriBackend } from '@/src/services/tauriBackend';
import type {
  CartItem,
  Customer,
  DeliveryAttachment,
  DeliveryOrder,
  DeliveryQcLine,
  HeldOrder,
  HeldOrderItem,
  MobileUploadSession,
  NewDeliveryAttachmentRequest,
  NewPreorderRequest,
  NewStockRequest,
  PosConnectionMode,
  Preorder,
  ManualDiscount,
  PosSplitTenderInput,
  PreorderItem,
  PreorderPayment,
  Product,
  ProductAddon,
  ProductLocationStock,
  ProductVariant,
  Receipt,
  ReceiptRefundLineInput,
  ReceiptRefundRecord,
  ReceiptTender,
  KraReceiptFiscalInfo,
  RecordPreorderPaymentRequest,
  ScaceAddonGroup,
  ScaceAddonOption,
  ScaceBranchInfo,
  ScaceCheckInInput,
  ScaceDeviceCodePoll,
  ScaceDeviceCodeStart,
  ScaceDeviceContext,
  ScaceDeviceInfo,
  ScaceMachineAuthStatus,
  ScaceMpesaSimulatorOutcome,
  ScaceMpesaTransaction,
  ScaceOrganizationSummary,
  ScacePairingInput,
  ScacePendingMpesaCheckout,
  ScaceShiftWorkspace,
  ScaceStockTransfer,
  ScaceUserSignInInput,
  ScaceWebOAuthSession,
  ScaceWebProfile,
  StockRequest,
  UpdatePreorderRequest,
  ZReportSummary,
} from '@/src/types/pos';

export function centsToCurrency(cents: unknown): number {
  const num = Number(cents ?? 0);
  if (!Number.isFinite(num)) return 0;
  return roundCurrency(num / 100);
}

export function currencyToCents(amount: unknown): number {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function normalizeKenyaMpesaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254') && digits.length >= 12) {
    return digits.slice(0, 12);
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return digits;
}

export function buildDeterministicOrderNumber(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
      : Math.random().toString(36).slice(2, 8).toUpperCase();
  return `POS-${yyyy}${mm}${dd}-${suffix}`;
}

export function getStoredConnectionMode(): PosConnectionMode {
  return 'cloud';
}

export function setStoredConnectionMode(_mode: PosConnectionMode): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(BROWSER_STORAGE_KEYS.connectionMode, 'cloud');
  }
}

function asArray<T = Record<string, unknown>>(
  payload: unknown,
  keys = ['items', 'data', 'records', 'results'],
): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    for (const key of keys) {
      if (Array.isArray(obj[key])) {
        return obj[key] as T[];
      }
    }
  }
  return [];
}

function extractItemPriceCents(raw: Record<string, unknown>): number {
  const effectivePricing =
    raw.effectivePricing && typeof raw.effectivePricing === 'object'
      ? (raw.effectivePricing as Record<string, unknown>)
      : null;
  const parentItem =
    raw.parentItem && typeof raw.parentItem === 'object'
      ? (raw.parentItem as Record<string, unknown>)
      : null;
  const candidates = [
    raw.salePriceOverrideCents,
    effectivePricing?.salePriceCents,
    effectivePricing?.effectiveSalePriceCents,
    raw.salePriceCents,
    raw.sellingPriceCents,
    raw.unitPriceCents,
    raw.retailPriceCents,
    raw.priceCents,
    raw.defaultPriceCents,
    raw.inheritParentPricing !== false ? parentItem?.salePriceCents : undefined,
  ];
  for (const c of candidates) {
    if (c !== undefined && c !== null && Number.isFinite(Number(c))) {
      return Number(c);
    }
  }
  return 0;
}

function isItemSellableInPos(
  raw: Record<string, unknown>,
  parentMeta?: Record<string, unknown> | null,
): boolean {
  if (raw.visibleInPos === false) return false;

  const itemType = String(raw.type ?? raw.itemType ?? parentMeta?.type ?? '').toUpperCase();
  if (itemType !== 'RAW_MATERIAL') {
    return true;
  }

  const readErpFlags = (src?: Record<string, unknown> | null) => {
    const metadata =
      src?.metadata && typeof src.metadata === 'object' && !Array.isArray(src.metadata)
        ? (src.metadata as Record<string, unknown>)
        : null;
    const erp =
      metadata?.erp && typeof metadata.erp === 'object' && !Array.isArray(metadata.erp)
        ? (metadata.erp as Record<string, unknown>)
        : null;
    const channelFlags =
      erp?.channelFlags && typeof erp.channelFlags === 'object' && !Array.isArray(erp.channelFlags)
        ? (erp.channelFlags as Record<string, unknown>)
        : null;
    const fulfillmentRules =
      erp?.fulfillmentRules &&
      typeof erp.fulfillmentRules === 'object' &&
      !Array.isArray(erp.fulfillmentRules)
        ? (erp.fulfillmentRules as Record<string, unknown>)
        : null;
    return { channelFlags, fulfillmentRules };
  };

  const own = readErpFlags(raw);
  const parent = readErpFlags(parentMeta);
  const hideFromPos = own.fulfillmentRules?.hideFromPos ?? parent.fulfillmentRules?.hideFromPos;
  if (hideFromPos === true) return false;

  const posCheckout = own.channelFlags?.posCheckout ?? parent.channelFlags?.posCheckout;
  if (posCheckout === false) return false;
  if (posCheckout === true) return true;

  return raw.isSellable === true;
}

export function mapScaceAddonGroups(payload: unknown): {
  addonGroups: ScaceAddonGroup[];
  addons: ProductAddon[];
} {
  const rawGroups = asArray<Record<string, unknown>>(payload, [
    'addonGroups',
    'groups',
    'items',
    'data',
  ]);
  const addonGroups: ScaceAddonGroup[] = [];
  const flatAddons: ProductAddon[] = [];

  for (const g of rawGroups) {
    const groupId = String(g.id ?? g.addonGroupId ?? '');
    if (!groupId) continue;
    const rawOptions = asArray<Record<string, unknown>>(
      g.options ?? g.addonOptions ?? [],
      ['options', 'items'],
    );
    const options: ScaceAddonOption[] = rawOptions
      .filter((o) => o && o.isActive !== false)
      .map((o) => {
        const optId = String(o.id ?? o.addonOptionId ?? '');
        const extraPriceCents = Number(o.extraPriceCents ?? o.priceCents ?? 0);
        const price = centsToCurrency(extraPriceCents);
        flatAddons.push({
          id: optId,
          addonGroupId: groupId,
          name: String(o.name ?? o.label ?? 'Add-on'),
          sku: typeof o.sku === 'string' ? o.sku : undefined,
          price,
        });
        return {
          addonOptionId: optId,
          name: String(o.name ?? o.label ?? 'Add-on'),
          sku: typeof o.sku === 'string' ? o.sku : undefined,
          extraPriceCents,
          price,
        };
      });

    addonGroups.push({
      addonGroupId: groupId,
      name: String(g.name ?? 'Options'),
      required: Boolean(g.required),
      minSelections: Number(g.minSelections ?? (g.required ? 1 : 0)),
      maxSelections: Number(g.maxSelections ?? Math.max(options.length, 1)),
      options,
    });
  }

  return { addonGroups, addons: flatAddons };
}

function toSafePosImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function normalizeDisplayType(raw: unknown): 'SELECT' | 'COLOR' | 'SIZE' | 'TEXT' {
  const upper = String(raw ?? 'SELECT').toUpperCase();
  if (upper === 'COLOR' || upper === 'SIZE' || upper === 'TEXT') return upper;
  return 'SELECT';
}

function extractVariantAttributes(raw: Record<string, unknown>) {
  const source = Array.isArray(raw.variantAttributes)
    ? (raw.variantAttributes as Array<Record<string, unknown>>)
    : Array.isArray(raw.attributes)
      ? (raw.attributes as Array<Record<string, unknown>>)
      : [];

  return source
    .map((entry) => {
      const opt =
        entry.option && typeof entry.option === 'object'
          ? (entry.option as Record<string, unknown>)
          : null;
      const val =
        entry.optionValue && typeof entry.optionValue === 'object'
          ? (entry.optionValue as Record<string, unknown>)
          : null;
      const optionId = String(entry.optionId ?? opt?.id ?? '');
      const optionValueId = String(entry.optionValueId ?? val?.id ?? '');
      const optionCode = String(entry.optionCode ?? opt?.code ?? optionId);
      const optionName = String(entry.optionName ?? opt?.name ?? optionCode);
      const displayType = normalizeDisplayType(entry.displayType ?? opt?.displayType);
      const valueCode = String(entry.valueCode ?? val?.code ?? '');
      const valueLabel = String(
        entry.valueLabel ?? entry.valueName ?? val?.label ?? entry.value ?? valueCode,
      );
      const rawHex = entry.swatchHex ?? val?.swatchHex;
      const swatchHex =
        typeof rawHex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(rawHex.trim())
          ? rawHex.trim()
          : null;

      if (!optionId || !optionValueId || !valueLabel) return null;
      return {
        optionId,
        optionCode,
        optionName,
        displayType,
        optionValueId,
        valueCode: valueCode || valueLabel.toUpperCase(),
        valueLabel,
        swatchHex,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
}

export function mapScaceItemsAndBalancesToProducts(
  itemsPayload: unknown,
  balancesPayload: unknown,
): Product[] {
  const rawItems = asArray<Record<string, unknown>>(itemsPayload, ['items', 'data', 'results']);
  const rawBalances = asArray<Record<string, unknown>>(balancesPayload, [
    'balances',
    'items',
    'data',
  ]);

  const stockByItemId = new Map<string, number>();
  for (const bal of rawBalances) {
    const itemId = String(
      bal.itemId ?? (bal.item as Record<string, unknown> | undefined)?.id ?? '',
    );
    if (!itemId) continue;
    const available =
      bal.availableQty !== undefined
        ? Number(bal.availableQty)
        : Number(bal.onHandQty ?? 0) - Number(bal.reservedQty ?? 0);
    stockByItemId.set(itemId, Math.max(0, Number.isFinite(available) ? available : 0));
  }

  const variantsByParent = new Map<string, ProductVariant[]>();
  const standaloneItems: Record<string, unknown>[] = [];
  const parentMetadata = new Map<string, Record<string, unknown>>();

  for (const raw of rawItems) {
    const variantKind = String(raw.variantKind ?? 'STANDARD').toUpperCase();
    const id = String(raw.id ?? '');
    if (!id) continue;

    if (variantKind === 'TEMPLATE') {
      parentMetadata.set(id, raw);
      continue;
    }

    const parentId =
      typeof raw.parentItemId === 'string' && raw.parentItemId ? raw.parentItemId : null;
    if (variantKind === 'VARIANT' && parentId) {
      if (raw.parentItem && typeof raw.parentItem === 'object') {
        parentMetadata.set(parentId, raw.parentItem as Record<string, unknown>);
      }
      if (!isItemSellableInPos(raw, parentMetadata.get(parentId) ?? null)) {
        continue;
      }

      const stockCount = stockByItemId.get(id) ?? 0;
      const unitPrice = centsToCurrency(extractItemPriceCents(raw));
      const structuredAttrs = extractVariantAttributes(raw);
      const attrs = structuredAttrs.length
        ? structuredAttrs.map((a) => a.valueLabel).join(' · ')
        : Array.isArray(raw.attributes)
          ? (raw.attributes as Array<Record<string, unknown>>)
              .map((a) => String(a.valueLabel ?? a.valueName ?? a.valueCode ?? a.value ?? ''))
              .filter(Boolean)
              .join(' · ')
          : '';
      const variantLabel = String(raw.variantName ?? (attrs || raw.name || raw.sku || 'Variant'));

      const effectivePricing =
        raw.effectivePricing && typeof raw.effectivePricing === 'object'
          ? (raw.effectivePricing as Record<string, unknown>)
          : null;
      const rawPriceSource =
        typeof effectivePricing?.salePriceSource === 'string'
          ? effectivePricing.salePriceSource
          : typeof raw.priceSource === 'string'
            ? raw.priceSource
            : undefined;
      const priceDeltaLabel =
        raw.salePriceOverrideCents !== null && raw.salePriceOverrideCents !== undefined
          ? 'Custom price'
          : rawPriceSource === 'DELTA_CALC'
            ? 'Adjusted price'
            : rawPriceSource === 'PRICE_BOOK'
              ? 'Price book'
              : null;

      const existing = variantsByParent.get(parentId) ?? [];
      existing.push({
        id,
        label: variantLabel,
        sku: String(raw.sku ?? id),
        barcode: String(raw.barcode ?? raw.sku ?? ''),
        unitPrice,
        stockCount,
        hqStock: stockCount,
        whStock: 0,
        ...(structuredAttrs.length > 0 ? { attributes: structuredAttrs } : {}),
        imageUrl: toSafePosImageUrl(raw.imageUrl),
        visibleInPos: raw.visibleInPos !== false,
        priceSource: rawPriceSource,
        priceDeltaLabel,
      });
      variantsByParent.set(parentId, existing);
      continue;
    }

    if (!isItemSellableInPos(raw)) {
      continue;
    }
    standaloneItems.push(raw);
  }

  const products: Product[] = [];

  for (const raw of standaloneItems) {
    const id = String(raw.id);
    const isService =
      Boolean(raw.isService) ||
      String(raw.type ?? raw.itemType ?? '').toUpperCase() === 'SERVICE' ||
      raw.trackInventory === false;
    const stockCount = isService ? 999 : (stockByItemId.get(id) ?? 0);
    const unitPrice = centsToCurrency(extractItemPriceCents(raw));
    const categoryName =
      typeof raw.category === 'string'
        ? raw.category
        : String((raw.category as Record<string, unknown> | undefined)?.name ?? 'All Items');

    const hasAddons =
      Number((raw._count as Record<string, unknown> | undefined)?.addonGroupBindings ?? 0) > 0;
    const imageUrl = toSafePosImageUrl(raw.imageUrl);

    products.push({
      id,
      sku: String(raw.sku ?? id),
      barcode: String(raw.barcode ?? raw.sku ?? ''),
      name: String(raw.name ?? 'Unnamed Item'),
      category: categoryName,
      unitPrice,
      stockCount,
      hqStock: stockCount,
      whStock: 0,
      isService,
      hasAddons,
      imageUrl,
      variantKind: String(raw.variantKind ?? 'STANDARD'),
    });
  }

  for (const [parentId, variants] of variantsByParent.entries()) {
    if (variants.length === 0) continue;
    const meta = parentMetadata.get(parentId);
    const firstVar = variants[0];
    const totalStock = variants.reduce((sum, v) => sum + v.stockCount, 0);
    const isService =
      Boolean(meta?.isService) || String(meta?.type ?? '').toUpperCase() === 'SERVICE';
    const categoryName =
      typeof meta?.category === 'string'
        ? meta.category
        : String((meta?.category as Record<string, unknown> | undefined)?.name ?? 'Hardware');
    const hasAddons =
      Number((meta?._count as Record<string, unknown> | undefined)?.addonGroupBindings ?? 0) > 0;
    const imageUrl = toSafePosImageUrl(meta?.imageUrl) ?? firstVar.imageUrl ?? null;

    products.push({
      id: firstVar.id,
      scaceTemplateId: parentId,
      sku: String(meta?.sku ?? firstVar.sku),
      barcode: String(meta?.barcode ?? firstVar.barcode),
      name: String(meta?.name ?? firstVar.label),
      category: categoryName,
      unitPrice: firstVar.unitPrice,
      stockCount: totalStock,
      hqStock: totalStock,
      whStock: 0,
      isService,
      hasAddons,
      imageUrl,
      variantKind: 'VARIANT',
      variants,
    });
  }

  return products;
}

export function mapScaceCustomer(raw: Record<string, unknown>): Customer {
  const id = String(raw.id ?? '');
  const rawType = String(raw.type ?? raw.accountType ?? 'INDIVIDUAL').toUpperCase();
  const accountType =
    rawType === 'BUSINESS' || rawType === 'CORPORATE' ? 'Corporate' : 'Retail';
  const meta =
    raw.metadata && typeof raw.metadata === 'object'
      ? (raw.metadata as Record<string, unknown>)
      : null;
  const creditLimitCents =
    raw.creditLimitCents ?? meta?.creditLimitCents ?? 0;

  return {
    id,
    accountId: String(raw.code ?? id),
    name: String(raw.name ?? 'Customer'),
    phone: String(raw.phone ?? ''),
    email: String(raw.email ?? ''),
    accountType,
    priceTier: String(raw.customerSegment ?? (accountType === 'Corporate' ? 'Corporate' : 'Retail')),
    creditLimit: centsToCurrency(creditLimitCents),
    lifetimeSpend: centsToCurrency(raw.lifetimeSpendCents ?? 0),
    balanceDue: centsToCurrency(raw.balanceDueCents ?? 0),
    taxId: String(raw.taxId ?? ''),
  };
}

export function mapScaceReceipt(
  raw: Record<string, unknown>,
  fallbackBranchName = 'Scace Branch',
  fallbackCashier = 'Cashier',
): Receipt {
  const id = String(raw.id ?? '');
  const snap =
    raw.snapshot && typeof raw.snapshot === 'object'
      ? (raw.snapshot as Record<string, unknown>)
      : null;
  const paymentObj =
    raw.payment && typeof raw.payment === 'object'
      ? (raw.payment as Record<string, unknown>)
      : null;
  const orderObj =
    raw.order && typeof raw.order === 'object'
      ? (raw.order as Record<string, unknown>)
      : null;

  const createdAt = String(
    raw.issuedAt ?? snap?.issuedAt ?? raw.createdAt ?? new Date().toISOString(),
  );
  const dateObj = new Date(createdAt);
  const timeLabel = Number.isNaN(dateObj.getTime())
    ? '--:--'
    : dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const rawLines = asArray<Record<string, unknown>>(
    raw.lines ?? raw.items ?? snap?.lines ?? [],
    ['lines', 'items'],
  );

  const items = rawLines.map((line) => {
    const qty = Number(line.quantity ?? 1);
    const unitPrice = centsToCurrency(line.unitPriceCents ?? line.netUnitPriceCents ?? 0);
    const lineTotal =
      line.lineTotalCents !== undefined
        ? centsToCurrency(line.lineTotalCents)
        : roundCurrency(unitPrice * qty);

    const rawVariantAttrs = Array.isArray(line.variantAttributes)
      ? (line.variantAttributes as Array<Record<string, unknown>>)
          .map((a) => String(a.valueLabel ?? a.valueName ?? a.valueCode ?? a.value ?? ''))
          .filter(Boolean)
          .join(' · ')
      : '';
    const variantLabel =
      typeof line.variantName === 'string'
        ? line.variantName
        : typeof line.variantLabel === 'string'
          ? line.variantLabel
          : rawVariantAttrs || null;

    const rawAddons = Array.isArray(line.selectedAddons)
      ? (line.selectedAddons as Array<Record<string, unknown>>)
      : Array.isArray(line.addons)
        ? (line.addons as Array<Record<string, unknown>>)
        : [];
    const addons = rawAddons
      .map((a, idx) => ({
        addonId: String(a.addonOptionId ?? a.addonId ?? a.id ?? `addon-${idx}`),
        addonGroupId: typeof a.addonGroupId === 'string' ? a.addonGroupId : undefined,
        name: String(a.name ?? a.optionName ?? 'Add-on'),
        price:
          a.extraPriceCents !== undefined
            ? centsToCurrency(a.extraPriceCents)
            : a.unitPriceDeltaCents !== undefined
              ? centsToCurrency(a.unitPriceDeltaCents)
              : a.unitPriceCents !== undefined
                ? centsToCurrency(a.unitPriceCents)
                : Number(a.price ?? 0),
      }))
      .filter((a) => Boolean(a.name));

    return {
      orderLineId:
        typeof line.orderLineId === 'string'
          ? line.orderLineId
          : typeof line.id === 'string'
            ? line.id
            : null,
      productId: String(line.itemId ?? line.productId ?? ''),
      sku: String(line.sku ?? line.itemSku ?? ''),
      name: String(line.description ?? line.itemName ?? line.name ?? 'Item'),
      variantLabel,
      ...(addons.length > 0 ? { addons } : {}),
      unitPrice,
      ...(line.discountCents !== undefined
        ? { discountAmount: centsToCurrency(line.discountCents) }
        : {}),
      quantity: qty,
      lineTotal,
    };
  });

  const paymentChannelUpper = String(
    snap?.paymentChannel ?? raw.paymentChannel ?? '',
  )
    .trim()
    .toUpperCase();
  const paymentMethodRaw = String(
    snap?.paymentMethod ??
      raw.paymentMethod ??
      raw.tenderMethod ??
      paymentObj?.method ??
      'CASH',
  ).trim();
  const paymentMethodUpper = paymentMethodRaw.toUpperCase();
  const paymentNotesUpper = String(paymentObj?.notes ?? snap?.notes ?? '').toUpperCase();

  const hasMultipleTenders =
    (Array.isArray(snap?.tenders) && snap.tenders.length > 1) ||
    (Array.isArray(raw.tenders) && raw.tenders.length > 1);
  let tenderMethod: string;
  if (
    hasMultipleTenders ||
    paymentChannelUpper === 'SPLIT' ||
    paymentMethodUpper === 'SPLIT'
  ) {
    tenderMethod = 'Split';
  } else if (
    paymentChannelUpper === 'AIRTEL_MONEY' ||
    paymentMethodUpper.includes('AIRTEL') ||
    (paymentMethodUpper === 'MPESA' && paymentNotesUpper.includes('AIRTEL'))
  ) {
    tenderMethod = 'Airtel Money';
  } else if (
    paymentChannelUpper === 'MPESA_STK' ||
    paymentChannelUpper === 'MPESA_MANUAL' ||
    paymentMethodUpper === 'MPESA' ||
    paymentMethodUpper === 'M-PESA' ||
    paymentMethodUpper === 'M-PESA STK' ||
    paymentMethodUpper === 'MPESA_STK' ||
    paymentMethodUpper === 'MPESA_MANUAL'
  ) {
    tenderMethod = 'M-Pesa STK';
  } else if (paymentChannelUpper === 'CARD' || paymentMethodUpper === 'CARD') {
    tenderMethod = 'Card';
  } else if (paymentChannelUpper === 'CASH' || paymentMethodUpper === 'CASH') {
    tenderMethod = 'Cash';
  } else {
    tenderMethod = paymentMethodRaw;
  }

  const subtotal = centsToCurrency(
    raw.subtotalCents ?? snap?.subtotalCents ?? 0,
  );
  const discountAmount = centsToCurrency(
    raw.discountCents ?? raw.discountAmountCents ?? snap?.discountTotalCents ?? 0,
  );
  const taxAmount = centsToCurrency(
    raw.taxCents ?? raw.taxAmountCents ?? snap?.taxCents ?? 0,
  );
  const totalAmount = centsToCurrency(
    raw.totalCents ?? raw.amountCents ?? snap?.totalCents ?? 0,
  );
  const amountTendered =
    raw.cashTenderedCents !== undefined
      ? centsToCurrency(raw.cashTenderedCents)
      : snap?.cashTenderedCents !== undefined
        ? centsToCurrency(snap.cashTenderedCents)
        : totalAmount;
  const changeDue = centsToCurrency(
    raw.changeGivenCents ?? snap?.changeGivenCents ?? 0,
  );

  const customerObj =
    (raw.customer as Record<string, unknown> | undefined) ??
    (snap?.customer as Record<string, unknown> | undefined);
  const customerName = String(
    raw.customerName ?? customerObj?.companyName ?? customerObj?.name ?? 'Walk-In Customer',
  );
  const cashierObj = raw.cashier as Record<string, unknown> | undefined;
  const cashierName = String(
    raw.cashierName ?? cashierObj?.displayName ?? cashierObj?.name ?? fallbackCashier,
  );

  const paymentStatusUpper = String(
    raw.status ?? paymentObj?.status ?? 'COMPLETED',
  ).toUpperCase();
  const isRefunded =
    paymentStatusUpper === 'VOIDED' ||
    paymentStatusUpper === 'REFUNDED' ||
    Boolean(paymentObj?.voidedAt);

  const paymentCode =
    typeof raw.mpesaReceiptNumber === 'string' && raw.mpesaReceiptNumber.trim()
      ? raw.mpesaReceiptNumber
      : typeof snap?.mpesaReceiptNumber === 'string' && snap.mpesaReceiptNumber.trim()
        ? snap.mpesaReceiptNumber
        : typeof raw.reference === 'string' && raw.reference.trim()
          ? raw.reference
          : typeof snap?.reference === 'string' && snap.reference.trim()
            ? snap.reference
            : typeof paymentObj?.reference === 'string' && paymentObj.reference.trim()
              ? paymentObj.reference
              : null;

  const mpesaPhone =
    typeof raw.mpesaPhoneNumber === 'string' && raw.mpesaPhoneNumber.trim()
      ? raw.mpesaPhoneNumber
      : typeof snap?.phoneNumber === 'string' && snap.phoneNumber.trim()
        ? snap.phoneNumber
        : null;

  const rawTenders = Array.isArray(snap?.tenders)
    ? (snap!.tenders as Array<Record<string, unknown>>)
    : Array.isArray(raw.tenders)
      ? (raw.tenders as Array<Record<string, unknown>>)
      : [];
  const tenders: ReceiptTender[] = rawTenders.map((t) => ({
    channel: String(t.channel ?? 'CASH') as ReceiptTender['channel'],
    label: String(t.label ?? t.channel ?? 'Cash'),
    amount: centsToCurrency(t.amountCents ?? 0),
    cashTendered: centsToCurrency(t.cashTenderedCents ?? t.amountCents ?? 0),
    changeGiven: centsToCurrency(t.changeGivenCents ?? 0),
    reference: typeof t.reference === 'string' ? t.reference : null,
    phoneNumber: typeof t.phoneNumber === 'string' ? t.phoneNumber : null,
    paymentNumber: typeof t.paymentNumber === 'string' ? t.paymentNumber : null,
    status: typeof t.status === 'string' ? t.status : undefined,
  }));

  const rawRefunds = Array.isArray(snap?.refunds)
    ? (snap!.refunds as Array<Record<string, unknown>>)
    : Array.isArray(raw.refunds)
      ? (raw.refunds as Array<Record<string, unknown>>)
      : [];
  const refunds: ReceiptRefundRecord[] = rawRefunds.map((rf, idx) => ({
    id: String(rf.id ?? `rfnd-${idx}`),
    refundedAt: String(rf.refundedAt ?? createdAt),
    amount: centsToCurrency(rf.amountCents ?? 0),
    refundMethod: String(rf.refundMethod ?? 'ORIGINAL'),
    reason: String(rf.reason ?? ''),
    isPartial: Boolean(rf.isPartial),
    lines: Array.isArray(rf.lines)
      ? (rf.lines as Array<Record<string, unknown>>).map((rl) => ({
          orderLineId: String(rl.orderLineId ?? ''),
          sku: String(rl.sku ?? ''),
          name: String(rl.name ?? rl.sku ?? 'Item'),
          quantity: Number(rl.quantity ?? 0),
          amount: centsToCurrency(rl.amountCents ?? 0),
          disposition: rl.disposition === 'DAMAGED' ? 'DAMAGED' : 'RESTOCK',
        }))
      : [],
  }));

  const rawRefundStatus = String(
    snap?.refundStatus ?? raw.refundStatus ?? (isRefunded ? 'REFUNDED' : 'NONE'),
  ).toUpperCase();
  const refundStatus: Receipt['refundStatus'] =
    rawRefundStatus === 'REFUNDED' || isRefunded
      ? 'REFUNDED'
      : rawRefundStatus === 'PARTIALLY_REFUNDED'
        ? 'PARTIALLY_REFUNDED'
        : 'NONE';
  const refundedAmount = centsToCurrency(
    snap?.refundedAmountCents ?? raw.refundedAmountCents ?? 0,
  );
  const displayStatus: Receipt['status'] =
    refundStatus === 'REFUNDED'
      ? 'Refunded'
      : refundStatus === 'PARTIALLY_REFUNDED'
        ? 'Partially Refunded'
        : 'Paid';

  const rawKraFiscal =
    (raw.kraFiscal as Record<string, unknown> | undefined | null) ??
    (snap?.kraFiscal as Record<string, unknown> | undefined | null) ??
    null;
  const kraFiscal: KraReceiptFiscalInfo | null =
    rawKraFiscal && typeof rawKraFiscal === 'object'
      ? {
          status: String(rawKraFiscal.status ?? 'PENDING'),
          provider: typeof rawKraFiscal.provider === 'string' ? rawKraFiscal.provider : null,
          environment:
            typeof rawKraFiscal.environment === 'string' ? rawKraFiscal.environment : null,
          cuInvoiceNumber:
            typeof rawKraFiscal.cuInvoiceNumber === 'string'
              ? rawKraFiscal.cuInvoiceNumber
              : null,
          sdcId: typeof rawKraFiscal.sdcId === 'string' ? rawKraFiscal.sdcId : null,
          mrcNo: typeof rawKraFiscal.mrcNo === 'string' ? rawKraFiscal.mrcNo : null,
          internalData:
            typeof rawKraFiscal.internalData === 'string' ? rawKraFiscal.internalData : null,
          receiptSignature:
            typeof rawKraFiscal.receiptSignature === 'string'
              ? rawKraFiscal.receiptSignature
              : null,
          qrCodePayload:
            typeof rawKraFiscal.qrCodePayload === 'string' ? rawKraFiscal.qrCodePayload : null,
          verificationUrl:
            typeof rawKraFiscal.verificationUrl === 'string'
              ? rawKraFiscal.verificationUrl
              : null,
          originalCuInvoiceNo:
            typeof rawKraFiscal.originalCuInvoiceNo === 'string'
              ? rawKraFiscal.originalCuInvoiceNo
              : null,
          fiscalizedAt:
            typeof rawKraFiscal.fiscalizedAt === 'string' ? rawKraFiscal.fiscalizedAt : null,
          submissionId:
            typeof rawKraFiscal.submissionId === 'string' ? rawKraFiscal.submissionId : null,
          lastErrorMessage:
            typeof rawKraFiscal.lastErrorMessage === 'string'
              ? rawKraFiscal.lastErrorMessage
              : null,
        }
      : null;

  return {
    id,
    cloudReceiptId: id,
    cloudOrderId:
      typeof raw.orderId === 'string'
        ? raw.orderId
        : typeof orderObj?.id === 'string'
          ? orderObj.id
          : null,
    receiptNumber: String(raw.receiptNumber ?? snap?.receiptNumber ?? `#${id.slice(0, 8)}`),
    createdAt,
    timeLabel,
    customerName: customerName || fallbackBranchName,
    itemCount: items.reduce((s, l) => s + l.quantity, 0) || Number(raw.itemCount ?? 1),
    items,
    tenderMethod,
    ...(tenders.length > 0 ? { tenders } : {}),
    subtotal: subtotal || totalAmount,
    discountAmount,
    taxAmount,
    totalAmount,
    amountTendered,
    changeDue,
    mpesaPhone,
    paymentCode,
    status: displayStatus,
    refundStatus,
    refundedAmount,
    ...(refunds.length > 0 ? { refunds } : {}),
    cashierName,
    ...(kraFiscal ? { kraFiscal } : {}),
  };
}

export function mapScaceShiftWorkspace(raw: unknown): ScaceShiftWorkspace {
  if (!raw || typeof raw !== 'object') {
    return { status: 'OFF_SHIFT', hasAvailableShift: false, canClockIn: false, readinessReasons: [] };
  }
  const obj = raw as Record<string, unknown>;
  const activeLog =
    (obj.activeAttendance as Record<string, unknown> | undefined | null) ??
    (obj.openAttendance as Record<string, unknown> | undefined | null) ??
    (obj.attendance as Record<string, unknown> | undefined | null) ??
    (typeof obj.id === 'string' || typeof obj.attendanceId === 'string' || typeof obj.clockInAt === 'string'
      ? obj
      : null);
  const shiftObj =
    (obj.activeShift as Record<string, unknown> | undefined | null) ??
    (obj.activeOrUpcomingShift as Record<string, unknown> | undefined | null) ??
    (obj.shift as Record<string, unknown> | undefined | null);
  const staffObj = obj.staff as Record<string, unknown> | undefined | null;
  const policyObj = obj.policy as Record<string, unknown> | undefined | null;
  const readinessObj = obj.checkInReadiness as Record<string, unknown> | undefined | null;

  const attendanceId =
    typeof activeLog?.id === 'string'
      ? activeLog.id
      : typeof obj.attendanceId === 'string'
        ? obj.attendanceId
        : null;

  const rawStatus = String(
    activeLog?.status ?? obj.attendanceStatus ?? (attendanceId ? 'CLOCKED_IN' : 'OFF_SHIFT'),
  ).toUpperCase();

  const shiftId =
    typeof shiftObj?.id === 'string'
      ? shiftObj.id
      : typeof activeLog?.shiftId === 'string'
        ? activeLog.shiftId
        : typeof obj.shiftId === 'string'
          ? obj.shiftId
          : null;

  const shiftLocation = shiftObj?.location as Record<string, unknown> | undefined | null;
  const workCenter = shiftObj?.workCenter as Record<string, unknown> | undefined | null;

  const readinessReasons = Array.isArray(readinessObj?.reasons)
    ? readinessObj.reasons.filter((r): r is string => typeof r === 'string')
    : [];

  const canClockIn =
    typeof readinessObj?.canClockIn === 'boolean'
      ? readinessObj.canClockIn
      : rawStatus === 'OFF_SHIFT' || rawStatus === 'CLOCKED_OUT';

  return {
    attendanceId,
    shiftId,
    shiftNumber: typeof shiftObj?.shiftNumber === 'string' ? shiftObj.shiftNumber : null,
    shiftName:
      typeof shiftObj?.title === 'string'
        ? shiftObj.title
        : typeof shiftObj?.name === 'string'
          ? shiftObj.name
          : typeof shiftObj?.shiftNumber === 'string'
            ? shiftObj.shiftNumber
            : typeof obj.shiftName === 'string'
              ? obj.shiftName
              : null,
    shiftStatus: typeof shiftObj?.status === 'string' ? shiftObj.status : null,
    shiftLocationName: typeof shiftLocation?.name === 'string' ? shiftLocation.name : null,
    workCenterName: typeof workCenter?.name === 'string' ? workCenter.name : null,
    status: rawStatus,
    clockedInAt:
      typeof activeLog?.clockInAt === 'string'
        ? activeLog.clockInAt
        : typeof activeLog?.clockedInAt === 'string'
          ? activeLog.clockedInAt
          : null,
    breakStartedAt: typeof activeLog?.breakStartedAt === 'string' ? activeLog.breakStartedAt : null,
    scheduledStart:
      typeof shiftObj?.startAt === 'string'
        ? shiftObj.startAt
        : typeof shiftObj?.startTime === 'string'
          ? shiftObj.startTime
          : null,
    scheduledEnd:
      typeof shiftObj?.endAt === 'string'
        ? shiftObj.endAt
        : typeof shiftObj?.endTime === 'string'
          ? shiftObj.endTime
          : null,
    locationId:
      typeof activeLog?.locationId === 'string'
        ? activeLog.locationId
        : typeof shiftLocation?.id === 'string'
          ? shiftLocation.id
          : null,
    staffId: typeof staffObj?.id === 'string' ? staffObj.id : null,
    staffName: typeof staffObj?.displayName === 'string' ? staffObj.displayName : null,
    employeeCode: typeof staffObj?.employeeCode === 'string' ? staffObj.employeeCode : null,
    hasStaffProfile: staffObj === null ? false : true,
    hasAvailableShift: Boolean(shiftId),
    canClockIn,
    readinessReasons,
    windowOpensAt:
      typeof readinessObj?.windowOpensAt === 'string' ? readinessObj.windowOpensAt : null,
    windowClosesAt:
      typeof readinessObj?.windowClosesAt === 'string' ? readinessObj.windowClosesAt : null,
    requireScheduledShiftForClockIn: Boolean(policyObj?.requireScheduledShiftForClockIn),
    geofenceRequired: Boolean(readinessObj?.geofenceRequired),
    geofenceEnforcementMode:
      typeof readinessObj?.geofenceEnforcementMode === 'string'
        ? readinessObj.geofenceEnforcementMode
        : typeof policyObj?.geofenceEnforcementMode === 'string'
          ? policyObj.geofenceEnforcementMode
          : undefined,
    geofenceConfigured:
      typeof readinessObj?.geofenceConfigured === 'boolean'
        ? readinessObj.geofenceConfigured
        : undefined,
    effectiveGeofenceRadiusMeters:
      typeof readinessObj?.effectiveGeofenceRadiusMeters === 'number'
        ? readinessObj.effectiveGeofenceRadiusMeters
        : null,
    targetLocation: (() => {
      const locSource =
        (readinessObj?.targetLocation as Record<string, unknown> | undefined | null) ??
        shiftLocation;
      if (!locSource) return null;
      return {
        id: String(locSource.id ?? ''),
        code: typeof locSource.code === 'string' ? locSource.code : null,
        name: String(locSource.name ?? 'Branch'),
        latitude: typeof locSource.latitude === 'number' ? locSource.latitude : null,
        longitude: typeof locSource.longitude === 'number' ? locSource.longitude : null,
        geofenceRadiusMeters:
          typeof locSource.geofenceRadiusMeters === 'number'
            ? locSource.geofenceRadiusMeters
            : null,
      };
    })(),
    activeAttendanceGeofenceStatus:
      typeof activeLog?.geofenceStatus === 'string' ? activeLog.geofenceStatus : null,
    activeAttendanceApprovalStatus:
      typeof activeLog?.approvalStatus === 'string' ? activeLog.approvalStatus : null,
    activeAttendanceDistanceMeters:
      typeof activeLog?.checkInDistanceMeters === 'number'
        ? activeLog.checkInDistanceMeters
        : typeof activeLog?.distanceMeters === 'number'
          ? activeLog.distanceMeters
          : null,
    deviceCheckInRequired: Boolean(readinessObj?.deviceCheckInRequired),
  };
}

export function mapScaceHeldOrder(raw: Record<string, unknown>): HeldOrder {
  const id = String(raw.id ?? '');
  const rawLines = asArray<Record<string, unknown>>(raw.lines ?? raw.items ?? [], [
    'lines',
    'items',
  ]);
  const items: HeldOrderItem[] = rawLines.map((line, index) => {
    const itemObj = line.item as Record<string, unknown> | undefined;
    const productId = String(line.itemId ?? line.productId ?? itemObj?.id ?? '');
    const qty = Number(line.quantity ?? 1);
    const unitPrice = centsToCurrency(line.unitPriceCents ?? line.overrideUnitPriceCents ?? 0);
    const rawAddons = asArray<Record<string, unknown>>(line.addons ?? [], ['addons']);
    const addons = rawAddons.map((a) => ({
      addonId: String(a.addonOptionId ?? a.id ?? ''),
      addonGroupId: typeof a.addonGroupId === 'string' ? a.addonGroupId : undefined,
      name: String(a.optionName ?? a.name ?? 'Add-on'),
      price: centsToCurrency(a.extraPriceCents ?? 0),
    }));
    return {
      lineKey: `${productId}-${index}`,
      productId,
      sku: String(line.sku ?? itemObj?.sku ?? productId),
      name: String(line.description ?? line.itemName ?? itemObj?.name ?? 'Item'),
      unitPrice,
      quantity: qty,
      addons: addons.length > 0 ? addons : undefined,
    };
  });
  const customerObj = raw.customer as Record<string, unknown> | undefined;
  const totalAmount = centsToCurrency(
    raw.totalCents ??
      raw.grandTotalCents ??
      currencyToCents(items.reduce((s, l) => s + l.unitPrice * l.quantity, 0)),
  );
  const created = String(raw.updatedAt ?? raw.createdAt ?? new Date().toISOString());
  const dateObj = new Date(created);
  const parkedAt = Number.isNaN(dateObj.getTime())
    ? created
    : dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return {
    id,
    orderNumber: String(raw.orderNumber ?? `#HOLD-${id.slice(0, 6)}`),
    customerName: String(raw.customerName ?? customerObj?.name ?? 'Walk-In Customer'),
    customerId: typeof raw.customerId === 'string' ? raw.customerId : null,
    locationId: typeof raw.locationId === 'string' ? raw.locationId : null,
    promoCodes: Array.isArray(raw.promoCodes)
      ? raw.promoCodes.filter((p): p is string => typeof p === 'string')
      : undefined,
    parkedAt,
    items,
    totalAmount,
  };
}

export function mapScaceTransferRequest(raw: Record<string, unknown>): StockRequest[] {
  const id = String(raw.id ?? '');
  const requestId = String(raw.requestNumber ?? id.slice(0, 8));
  const fromLoc = raw.fromLocation as Record<string, unknown> | undefined;
  const toLoc = raw.toLocation as Record<string, unknown> | undefined;
  const requester = raw.requestedByUser as Record<string, unknown> | undefined;
  const rawStatus = String(raw.status ?? 'SUBMITTED').toUpperCase();
  const statusLabel =
    rawStatus === 'SUBMITTED'
      ? 'Submitted'
      : rawStatus === 'APPROVED'
        ? 'Approved'
        : rawStatus === 'CONVERTED'
          ? 'Dispatched'
          : rawStatus === 'REJECTED'
            ? 'Rejected'
            : rawStatus === 'CANCELLED'
              ? 'Cancelled'
              : rawStatus;

  const rawPriority = String(raw.priority ?? 'NORMAL').toUpperCase();
  const priority =
    rawPriority === 'URGENT' || rawPriority === 'HIGH' ? 'Urgent' : 'Standard';

  const lines = asArray<Record<string, unknown>>(raw.lines ?? [], ['lines']);
  const sourceWarehouse = String(
    fromLoc?.name ?? raw.fromLocationName ?? raw.fromLocationId ?? 'Central Warehouse',
  );
  const neededByRaw = typeof raw.neededByAt === 'string' ? raw.neededByAt : '';
  const neededBy = neededByRaw ? neededByRaw.slice(0, 10) : 'ASAP';
  const requestedBy = String(
    requester?.name ?? requester?.email ?? raw.requestedByName ?? 'Branch Operator',
  );

  if (lines.length === 0) {
    return [
      {
        id,
        requestId,
        priority,
        sourceWarehouse,
        fromLocationId: typeof raw.fromLocationId === 'string' ? raw.fromLocationId : undefined,
        toLocationId: typeof raw.toLocationId === 'string' ? raw.toLocationId : undefined,
        fromLocationName: sourceWarehouse,
        sku: String(raw.sku ?? '-'),
        productName: String(raw.productName ?? 'Replenishment Request'),
        quantity: Number(raw.quantity ?? 0),
        neededBy,
        requestedBy,
        notes: String(raw.notes ?? raw.reason ?? ''),
        status: statusLabel,
        rawStatus,
        createdAt: String(raw.createdAt ?? new Date().toISOString()),
      },
    ];
  }

  return lines.map((line, index) => {
    const itemObj = line.item as Record<string, unknown> | undefined;
    return {
      id: lines.length === 1 ? id : `${id}:${index}`,
      requestId,
      priority,
      sourceWarehouse,
      fromLocationId: typeof raw.fromLocationId === 'string' ? raw.fromLocationId : undefined,
      toLocationId: typeof toLoc?.id === 'string' ? toLoc.id : typeof raw.toLocationId === 'string' ? raw.toLocationId : undefined,
      fromLocationName: sourceWarehouse,
      sku: String(itemObj?.sku ?? line.sku ?? '-'),
      productName: String(itemObj?.name ?? line.itemName ?? 'Catalog Item'),
      quantity: Number(line.requestedQty ?? line.quantity ?? 0),
      neededBy,
      requestedBy,
      notes: String(line.notes ?? raw.notes ?? raw.reason ?? ''),
      status: statusLabel,
      rawStatus,
      createdAt: String(raw.createdAt ?? new Date().toISOString()),
    };
  });
}

export function mapScaceTransfer(raw: Record<string, unknown>): ScaceStockTransfer {
  const fromLoc = raw.fromLocation as Record<string, unknown> | undefined;
  const toLoc = raw.toLocation as Record<string, unknown> | undefined;
  const rawLines = asArray<Record<string, unknown>>(raw.lines ?? [], ['lines']);

  return {
    id: String(raw.id ?? ''),
    transferNumber: String(raw.transferNumber ?? raw.id ?? ''),
    status: String(raw.status ?? 'IN_TRANSIT'),
    fromLocationId: String(raw.fromLocationId ?? fromLoc?.id ?? ''),
    fromLocationName: String(fromLoc?.name ?? raw.fromLocationId ?? 'Source Branch'),
    toLocationId: String(raw.toLocationId ?? toLoc?.id ?? ''),
    toLocationName: String(toLoc?.name ?? raw.toLocationId ?? 'Destination Branch'),
    priority: String(raw.priority ?? 'NORMAL'),
    notes: typeof raw.notes === 'string' ? raw.notes : undefined,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    lines: rawLines.map((line) => {
      const itemObj = line.item as Record<string, unknown> | undefined;
      return {
        itemId: String(line.itemId ?? itemObj?.id ?? ''),
        sku: String(itemObj?.sku ?? line.sku ?? ''),
        name: String(itemObj?.name ?? line.itemName ?? 'Item'),
        quantity: Number(line.requestedQty ?? line.quantity ?? line.dispatchedQty ?? 0),
        dispatchedQty: line.dispatchedQty !== undefined ? Number(line.dispatchedQty) : undefined,
        receivedGoodQty:
          line.receivedGoodQty !== undefined ? Number(line.receivedGoodQty) : undefined,
        damagedQty: line.damagedQty !== undefined ? Number(line.damagedQty) : undefined,
      };
    }),
  };
}

export function mapScaceDeliveryOrder(raw: Record<string, unknown>): DeliveryOrder {
  const id = String(raw.id ?? '');
  const poObj = raw.purchaseOrder as Record<string, unknown> | undefined;
  const supplierObj =
    (raw.supplier as Record<string, unknown> | undefined) ??
    (poObj?.supplier as Record<string, unknown> | undefined);
  const rawStatus = String(raw.status ?? 'PENDING_QC').toUpperCase();

  let status: DeliveryOrder['status'] = 'Pending QC Sign-Off';
  if (rawStatus === 'ACCEPTED') {
    status = 'Posted to Branch';
  } else if (rawStatus === 'PARTIALLY_ACCEPTED' || rawStatus === 'REJECTED') {
    status = 'Discrepancy Flagged';
  }

  const rawLines = asArray<Record<string, unknown>>(raw.lines ?? [], ['lines']);
  const lines: DeliveryQcLine[] = rawLines.map((line) => {
    const itemObj = line.item as Record<string, unknown> | undefined;
    const poLine = line.purchaseOrderLine as Record<string, unknown> | undefined;
    const delivered = Number(
      line.receivedBaseQty ?? line.receivedQty ?? line.deliveredQty ?? 0,
    );
    const accepted =
      line.acceptedBaseQty !== undefined && line.acceptedBaseQty !== null
        ? Number(line.acceptedBaseQty)
        : rawStatus === 'PENDING_QC'
          ? delivered
          : Number(line.passedQty ?? 0);
    const rejected =
      line.rejectedBaseQty !== undefined && line.rejectedBaseQty !== null
        ? Number(line.rejectedBaseQty)
        : Number(line.quarantinedBaseQty ?? line.damagedQty ?? Math.max(0, delivered - accepted));
    return {
      deliveryLineId: String(line.id ?? line.deliveryLineId ?? ''),
      itemId: String(line.itemId ?? itemObj?.id ?? ''),
      productId: String(line.itemId ?? itemObj?.id ?? line.id ?? ''),
      sku: String(itemObj?.sku ?? line.sku ?? ''),
      name: String(itemObj?.name ?? line.itemName ?? line.name ?? 'Delivery Item'),
      unitPrice: centsToCurrency(
        line.unitCostCents ?? poLine?.unitCostCents ?? itemObj?.costPriceCents ?? 0,
      ),
      orderedQty: Number(poLine?.orderedBaseQty ?? poLine?.orderedQty ?? line.orderedQty ?? delivered),
      deliveredQty: delivered,
      passedQty: accepted,
      damagedQty: rejected,
      lotNumber: typeof line.lotNumber === 'string' ? line.lotNumber : undefined,
      expiresAt: typeof line.expiresAt === 'string' ? line.expiresAt : undefined,
    };
  });

  const attachmentsList = asArray<Record<string, unknown>>(raw.attachments ?? raw.files ?? [], [
    'attachments',
    'files',
  ]);
  const firstLot = lines.find((l) => l.lotNumber)?.lotNumber ?? '';

  return {
    id,
    poNumber: String(poObj?.poNumber ?? raw.poNumber ?? `PO-${id.slice(0, 6)}`),
    grnNumber: String(raw.receiptNumber ?? raw.grnNumber ?? `GRN-${id.slice(0, 6)}`),
    supplierName: String(supplierObj?.name ?? raw.supplierName ?? 'Supplier'),
    deliveredAt: String(raw.receivedAt ?? raw.createdAt ?? new Date().toISOString()),
    status,
    inspectorName: String(
      (raw.inspectedByUser as Record<string, unknown> | undefined)?.name ??
        raw.inspectorName ??
        'Branch Receiver',
    ),
    batchRef: String(raw.batchRef ?? firstLot),
    qcNotes: String(raw.qcNotes ?? raw.acceptanceNotes ?? ''),
    checklistPackaging: rawStatus === 'ACCEPTED' || rawStatus === 'QC_COMPLETED',
    checklistBatch: Boolean(firstLot) || rawStatus === 'ACCEPTED',
    checklistQuantities: rawStatus === 'ACCEPTED' || rawStatus === 'QC_COMPLETED',
    checklistNoDamage: rawStatus === 'ACCEPTED',
    lines,
    attachmentsCount:
      typeof raw.attachmentsCount === 'number' ? raw.attachmentsCount : attachmentsList.length,
  };
}

export function mapScaceDeliveryAttachment(
  raw: Record<string, unknown>,
  deliveryId: string,
): DeliveryAttachment {
  const storedObj = raw.storedObject as Record<string, unknown> | undefined;
  const attachmentId = String(raw.id ?? raw.attachmentId ?? '');
  const objectId = String(
    raw.storedObjectId ?? raw.objectId ?? storedObj?.id ?? attachmentId,
  );
  return {
    id: attachmentId || objectId,
    attachmentId: attachmentId || undefined,
    objectId: objectId || undefined,
    deliveryId: String(raw.deliveryId ?? deliveryId),
    fileName: String(raw.fileName ?? storedObj?.fileName ?? storedObj?.originalName ?? 'attachment'),
    mimeType: String(raw.mimeType ?? storedObj?.mimeType ?? 'application/octet-stream'),
    sizeBytes: Number(raw.sizeBytes ?? storedObj?.sizeBytes ?? 0),
    dataUrl: typeof raw.dataUrl === 'string' ? raw.dataUrl : '',
    notes: typeof raw.notes === 'string' ? raw.notes : undefined,
    source: String(raw.source ?? 'web'),
    uploadedAt: String(raw.createdAt ?? raw.uploadedAt ?? new Date().toISOString()),
  };
}

function mapApiOrderStatusToPreorderStatus(
  orderStatusRaw: string,
  fulfillmentStatusRaw?: string,
  productionStatusRaw?: string,
  planningStatusRaw?: string,
): Preorder['status'] {
  const os = orderStatusRaw.toUpperCase();
  const fs = (fulfillmentStatusRaw ?? '').toUpperCase();
  const ps = (productionStatusRaw ?? '').toUpperCase();
  const pls = (planningStatusRaw ?? '').toUpperCase();

  if (os === 'CANCELLED' || fs === 'CANCELLED' || pls === 'CANCELLED') return 'Cancelled';
  if (os === 'COMPLETED' || os === 'FULFILLED' || fs === 'COMPLETED') return 'Completed';
  if (fs === 'READY' || fs === 'READY_FOR_PICKUP' || pls === 'READY' || ps === 'COMPLETED') {
    return 'Ready for Pickup';
  }
  if (
    pls === 'UNPLANNED' ||
    pls === 'PENDING_REVIEW' ||
    pls === 'AWAITING_RESTOCK'
  ) {
    return 'Pending';
  }
  if (
    pls === 'IN_PRODUCTION' ||
    pls === 'SCHEDULED' ||
    ps === 'IN_PROGRESS' ||
    ps === 'SCHEDULED' ||
    fs === 'IN_PROGRESS'
  ) {
    return 'In Production';
  }
  return 'Pending';
}

export function mapScaceOrderToPreorder(raw: Record<string, unknown>): Preorder {
  const id = String(raw.id ?? '');
  const customerObj = raw.customer as Record<string, unknown> | undefined;
  const fulfillment = raw.fulfillment as Record<string, unknown> | undefined;
  const prodOrders = asArray<Record<string, unknown>>(
    raw.productionBatches ?? raw.productionOrders ?? [],
    ['productionBatches', 'productionOrders'],
  );
  const invoices = asArray<Record<string, unknown>>(raw.invoices ?? [], ['invoices']);
  const firstInvoice = invoices[0];

  const rawLines = asArray<Record<string, unknown>>(raw.lines ?? [], ['lines']);
  let firstDims = '';
  let firstSpecs = '';

  const items: PreorderItem[] = rawLines.map((line, index) => {
    const itemObj = line.item as Record<string, unknown> | undefined;
    const specs = (line.customizationSpecs as Record<string, unknown> | undefined) ?? undefined;
    if (!firstDims && typeof specs?.dimensions === 'string') firstDims = specs.dimensions;
    if (!firstSpecs && typeof specs?.specifications === 'string') {
      firstSpecs = specs.specifications;
    }
    const rawAddons = asArray<Record<string, unknown>>(line.addons ?? [], ['addons']);
    const mappedAddons = rawAddons.map((addon) => ({
      id: typeof addon.id === 'string' ? addon.id : undefined,
      addonGroupId: typeof addon.addonGroupId === 'string' ? addon.addonGroupId : undefined,
      addonOptionId: typeof addon.addonOptionId === 'string' ? addon.addonOptionId : undefined,
      groupName: typeof addon.groupName === 'string' ? addon.groupName : undefined,
      optionName: String(addon.optionName ?? addon.name ?? 'Add-on'),
      quantity: Number(addon.quantity ?? 1),
      unitPriceDelta: centsToCurrency(addon.unitPriceDeltaCents ?? 0),
      totalPriceDelta: centsToCurrency(addon.totalPriceDeltaCents ?? 0),
      productionInstructions:
        typeof addon.productionInstructions === 'string'
          ? addon.productionInstructions
          : null,
    }));
    const qty = Number(line.quantity ?? 1);
    const unitPrice = centsToCurrency(line.unitPriceCents ?? line.overrideUnitPriceCents ?? 0);
    return {
      id: String(line.id ?? `${id}-line-${index}`),
      productId: typeof line.itemId === 'string' ? line.itemId : itemObj?.id ? String(itemObj.id) : null,
      variantId: typeof specs?.variantId === 'string' ? specs.variantId : null,
      variantName: typeof specs?.variantName === 'string' ? specs.variantName : null,
      sku: String(line.sku ?? itemObj?.sku ?? 'CUSTOM'),
      name: String(line.name ?? line.description ?? itemObj?.name ?? 'Custom Item'),
      quantity: qty,
      unitPrice,
      customDetails: String(line.customNotes ?? ''),
      addons: mappedAddons,
      addonsTotal: centsToCurrency(line.addonsTotalCents ?? 0),
      lineTotal: centsToCurrency(line.lineTotalCents ?? currencyToCents(unitPrice * qty)),
    };
  });

  const rawPayments = asArray<Record<string, unknown>>(
    raw.payments ?? firstInvoice?.payments ?? [],
    ['payments'],
  );
  const payments: PreorderPayment[] = rawPayments.map((p, index) => {
    const methodRaw = String(p.method ?? 'CASH').toUpperCase();
    return {
      id: String(p.id ?? `${id}-pay-${index}`),
      amount: centsToCurrency(p.amountCents ?? 0),
      tenderMethod: methodRaw === 'MPESA' ? 'M-Pesa STK' : 'Cash',
      paymentCode: typeof p.reference === 'string' ? p.reference : null,
      paidAt: String(p.paidAt ?? p.createdAt ?? new Date().toISOString()),
      cashierName: String((p.recordedBy as Record<string, unknown> | undefined)?.name ?? 'Cashier'),
      note: String(p.notes ?? ''),
    };
  });

  const totalAmount = centsToCurrency(raw.totalCents ?? 0);
  const paidFromPayments = payments.reduce((sum, p) => sum + p.amount, 0);
  const depositPaid =
    raw.paidAmountCents !== undefined
      ? centsToCurrency(raw.paidAmountCents)
      : firstInvoice?.paidAmountCents !== undefined
        ? centsToCurrency(firstInvoice.paidAmountCents)
        : paidFromPayments;
  const balanceDue = Math.max(0, roundCurrency(totalAmount - depositPaid));

  const dueAt = String(
    fulfillment?.scheduledFulfillmentAt ??
      fulfillment?.slotWindowStart ??
      raw.dueAt ??
      raw.createdAt ??
      new Date().toISOString(),
  );

  const apiOrderType = String(raw.orderType ?? 'PREORDER').toUpperCase();

  return {
    id,
    orderNumber: String(raw.orderNumber ?? `#${id.slice(0, 8)}`),
    orderType: apiOrderType === 'CUSTOM' ? 'Custom Order' : 'Preorder',
    customerId: String(raw.customerId ?? customerObj?.id ?? ''),
    customerName: String(customerObj?.name ?? raw.customerName ?? 'Walk-In Customer'),
    customerPhone: String(customerObj?.phone ?? raw.customerPhone ?? ''),
    status: mapApiOrderStatusToPreorderStatus(
      String(raw.status ?? 'CONFIRMED'),
      typeof fulfillment?.status === 'string' ? fulfillment.status : undefined,
      typeof prodOrders[0]?.status === 'string' ? prodOrders[0].status : undefined,
      typeof raw.planningStatus === 'string' ? raw.planningStatus : undefined,
    ),
    planningStatus: typeof raw.planningStatus === 'string' ? raw.planningStatus : null,
    workflowStatus: typeof fulfillment?.status === 'string' ? fulfillment.status : null,
    depositStatus: typeof fulfillment?.depositStatus === 'string' ? fulfillment.depositStatus : null,
    depositRequired: centsToCurrency(
      fulfillment?.depositRequiredCents ?? raw.depositRequiredCents ?? 0,
    ),
    readyAt: typeof fulfillment?.readyAt === 'string' ? fulfillment.readyAt : null,
    fulfillmentId: typeof fulfillment?.id === 'string' ? fulfillment.id : null,
    invoiceId: typeof firstInvoice?.id === 'string' ? firstInvoice.id : null,
    slotAt:
      typeof fulfillment?.slotWindowStart === 'string' ? fulfillment.slotWindowStart : dueAt,
    dueDate: dueAt.slice(0, 10),
    dimensions: firstDims,
    specifications: firstSpecs,
    notes: String(raw.notes ?? ''),
    items,
    batches: prodOrders.map((b) => ({
      id: String(b.id ?? ''),
      batchNumber: String(b.batchNumber ?? b.id ?? ''),
      orderLineId: typeof b.orderLineId === 'string' ? b.orderLineId : null,
      status: String(b.status ?? 'PLANNED'),
      plannedOutputQty: Number(b.plannedOutputQty ?? 0),
      actualOutputQty:
        typeof b.actualOutputQty === 'number' ? b.actualOutputQty : null,
      completedAt: typeof b.completedAt === 'string' ? b.completedAt : null,
    })),
    totalAmount,
    depositPaid: roundCurrency(depositPaid),
    balanceDue,
    payments,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw.updatedAt ?? raw.createdAt ?? new Date().toISOString()),
    createdBy: String(
      (raw.createdByUser as Record<string, unknown> | undefined)?.name ?? 'POS Operator',
    ),
  };
}

export function buildScaceQuoteLines(items: CartItem[], includeManualDiscounts = false) {
  return items.map((item) => ({
    itemId: item.variantId || item.productId,
    quantity: item.quantity,
    packId: null,
    overrideUnitPriceCents:
      typeof item.overrideUnitPrice === 'number' && item.overrideUnitPrice >= 0
        ? currencyToCents(item.overrideUnitPrice)
        : null,
    ...(includeManualDiscounts && item.manualDiscount && item.manualDiscount.value > 0
      ? {
          manualDiscount: {
            type: item.manualDiscount.type,
            value:
              item.manualDiscount.type === 'FIXED'
                ? currencyToCents(item.manualDiscount.value)
                : item.manualDiscount.value,
            ...(item.manualDiscount.reason?.trim()
              ? { reason: item.manualDiscount.reason.trim() }
              : {}),
          },
        }
      : {}),
    description: item.variantLabel ? `${item.name} (${item.variantLabel})` : item.name,
    addonSelections:
      item.addonSelections && item.addonSelections.length > 0
        ? item.addonSelections
        : undefined,
  }));
}

async function bytesToDataUrl(bytes: Uint8Array, mimeType: string): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType || 'application/octet-stream' });
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    return URL.createObjectURL(blob);
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBytes(dataUrl: string, fallbackFile?: File): Promise<{
  bytes: Uint8Array;
  base64: string;
}> {
  if (fallbackFile) {
    const ab = await fallbackFile.arrayBuffer();
    const bytes = new Uint8Array(ab);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return { bytes, base64: btoa(binary) };
  }
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, base64 };
}

export const scaceBridge = {
  initOnMount: (): ScaceWebOAuthSession | null => {
    if (!isTauriRuntime()) {
      const oauth = restoreWebOAuthSession();
      if (oauth) return oauth;
      restoreBrowserDeviceAuth();
    }
    return null;
  },

  // --- Endpoints & Config ---
  getApiBaseUrl: async (): Promise<string> => {
    if (isTauriRuntime()) {
      return tauriBackend.posGetApiBaseUrl();
    }
    return getStoredBrowserApiUrl();
  },

  setApiBaseUrl: async (url: string): Promise<string> => {
    const normalized = url.trim().replace(/\/+$/, '') || DEFAULT_SCACE_API_URL;
    if (isTauriRuntime()) {
      return tauriBackend.posSetApiBaseUrl(normalized);
    }
    return setStoredBrowserApiUrl(normalized);
  },

  getAuthPortalUrl: (): string => getStoredAuthPortalUrl() || DEFAULT_SCACE_AUTH_URL,

  setAuthPortalUrl: (url: string): string => setStoredAuthPortalUrl(url),

  checkHealth: async (): Promise<{ ok: boolean; message?: string }> => {
    try {
      if (isTauriRuntime()) {
        await tauriBackend.posHealthCheck();
      } else {
        await scaceSdk.health.check();
      }
      return { ok: true };
    } catch (err) {
      const apiErr = normalizeScaceError(err);
      return { ok: false, message: apiErr.message };
    }
  },

  // --- Web OAuth 2.1 PKCE Authorization Flow (Web Only) ---
  hasWebOAuthCallback: (search?: string): boolean => {
    if (isTauriRuntime()) return false;
    return hasPendingWebOAuthCallback(search);
  },

  getStoredWebSession: (): ScaceWebOAuthSession | null => {
    if (isTauriRuntime()) return null;
    return restoreWebOAuthSession() ?? getStoredWebOAuthSession();
  },

  startWebOAuth: async (params?: {
    apiBaseUrl?: string;
    authPortalUrl?: string;
    organizationId?: string;
  }): Promise<string> => {
    if (isTauriRuntime()) {
      throw new Error('Desktop POS uses machine authorization exclusively.');
    }
    return startWebOAuthSignIn(params);
  },

  completeWebOAuthCallback: async (search?: string): Promise<ScaceWebOAuthSession> => {
    if (isTauriRuntime()) {
      throw new Error('Desktop POS uses machine authorization exclusively.');
    }
    return completeWebOAuthCallback(search);
  },

  fetchWebProfile: async (): Promise<ScaceWebProfile> => {
    if (isTauriRuntime()) {
      throw new Error('Use fetchDesktopUserProfile in Desktop runtime.');
    }
    restoreWebOAuthSession();
    const res = (await scaceSdk.auth.me()) as Record<string, unknown>;
    const rawUser = (res.user as Record<string, unknown> | undefined) ?? {};
    const rawOrgs = asArray<Record<string, unknown>>(res.organizations ?? [], ['organizations']);
    const organizations: ScaceOrganizationSummary[] = rawOrgs.map((o) => ({
      id: String(o.id ?? ''),
      name: String(o.name ?? 'Organization'),
      slug: typeof o.slug === 'string' ? o.slug : null,
      logo: typeof o.logo === 'string' ? o.logo : null,
      role: typeof o.role === 'string' ? o.role : undefined,
      memberId: typeof o.memberId === 'string' ? o.memberId : undefined,
    }));
    const storedOrg =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(BROWSER_STORAGE_KEYS.selectedOrgId)
        : null;
    const validStoredOrg =
      storedOrg && organizations.some((o) => o.id === storedOrg) ? storedOrg : null;
    const session = getStoredWebOAuthSession();
    const tokenOrg =
      session?.authKind !== 'bearer' &&
      session?.tokenOrganizationId &&
      organizations.some((o) => o.id === session.tokenOrganizationId)
        ? session.tokenOrganizationId
        : null;
    const activeOrg =
      tokenOrg ||
      (typeof res.activeOrganizationId === 'string' &&
      organizations.some((o) => o.id === res.activeOrganizationId)
        ? res.activeOrganizationId
        : null) ||
      validStoredOrg ||
      organizations[0]?.id ||
      null;
    if (activeOrg) {
      persistSelectedWebOrganization(activeOrg);
    }
    return {
      user: {
        id: String(rawUser.id ?? ''),
        name: typeof rawUser.name === 'string' ? rawUser.name : null,
        email: typeof rawUser.email === 'string' ? rawUser.email : null,
        image: typeof rawUser.image === 'string' ? rawUser.image : null,
      },
      activeOrganizationId: activeOrg,
      organizations,
    };
  },

  signInWebWithEmail: async (input: ScaceUserSignInInput): Promise<ScaceWebProfile> => {
    if (isTauriRuntime()) {
      throw new Error('Use signInDesktopUser in Desktop runtime.');
    }
    const apiBaseUrl = input.apiBaseUrl?.trim()
      ? setStoredBrowserApiUrl(input.apiBaseUrl)
      : getStoredBrowserApiUrl();
    const res = (await scaceSdk.auth.signInWithEmail({
      email: input.email.trim(),
      password: input.password,
    })) as unknown as {
      token?: string;
      user?: { id?: string; name?: string | null; email?: string | null; image?: string | null };
    };
    if (!res?.token) {
      throw new Error('Authentication succeeded without a session token.');
    }
    persistWebOAuthSession({
      authKind: 'bearer',
      accessToken: res.token,
      apiBaseUrl,
      authPortalUrl: getStoredAuthPortalUrl(),
      user: res.user
        ? {
            id: String(res.user.id ?? ''),
            name: res.user.name ?? null,
            email: res.user.email ?? null,
            image: res.user.image ?? null,
          }
        : null,
    });
    return scaceBridge.fetchWebProfile();
  },

  switchWebOrganization: async (
    organizationId: string,
  ): Promise<{
    requiresOAuthReauth: boolean;
    authorizeUrl?: string;
    locations: ScaceBranchInfo[];
  }> => {
    const existingSession = getStoredWebOAuthSession();
    persistSelectedWebOrganization(organizationId);
    persistSelectedWebBranch(null);

    if (existingSession?.authKind === 'bearer') {
      await scaceSdk.auth.setActiveOrganization({ organizationId }).catch(() => undefined);
      const locs = await scaceBridge.listLocations();
      return { requiresOAuthReauth: false, locations: locs };
    }

    if (
      existingSession?.tokenOrganizationId &&
      existingSession.tokenOrganizationId !== organizationId
    ) {
      const authorizeUrl = await startWebOAuthSignIn({
        apiBaseUrl: existingSession.apiBaseUrl || getStoredBrowserApiUrl(),
        authPortalUrl: existingSession.authPortalUrl || getStoredAuthPortalUrl(),
        organizationId,
      });
      return { requiresOAuthReauth: true, authorizeUrl, locations: [] };
    }

    try {
      const locs = await scaceBridge.listLocations();
      return { requiresOAuthReauth: false, locations: locs };
    } catch (err) {
      const apiErr = normalizeScaceError(err);
      if (apiErr.statusCode === 403) {
        const authorizeUrl = await startWebOAuthSignIn({
          apiBaseUrl: existingSession?.apiBaseUrl || getStoredBrowserApiUrl(),
          authPortalUrl: existingSession?.authPortalUrl || getStoredAuthPortalUrl(),
          organizationId,
        });
        return { requiresOAuthReauth: true, authorizeUrl, locations: [] };
      }
      throw err;
    }
  },

  selectWebOrganization: (organizationId: string) => {
    persistSelectedWebOrganization(organizationId);
    persistSelectedWebBranch(null);
  },

  selectWebBranch: (locationId: string) => {
    persistSelectedWebBranch(locationId);
  },

  signOutWebSession: () => {
    clearWebOAuthSession({ revokeRemote: true });
  },

  // --- Desktop User Organization Sign-In (Rust Keychain Better Auth Bearer Session) ---
  signInDesktopUser: async (input: ScaceUserSignInInput): Promise<ScaceWebProfile> => {
    if (!isTauriRuntime()) {
      throw new Error('Desktop user sign-in requires Tauri desktop runtime.');
    }
    const res = await tauriBackend.posUserSignInEmail({
      apiBaseUrl: input.apiBaseUrl?.trim() || undefined,
      email: input.email.trim(),
      password: input.password,
    });
    const rawUser = (res.user as Record<string, unknown> | undefined) ?? {};
    const rawOrgs = asArray<Record<string, unknown>>(res.organizations ?? [], ['organizations']);
    const organizations: ScaceOrganizationSummary[] = rawOrgs.map((o) => ({
      id: String(o.id ?? ''),
      name: String(o.name ?? 'Organization'),
      slug: typeof o.slug === 'string' ? o.slug : null,
      logo: typeof o.logo === 'string' ? o.logo : null,
      role: typeof o.role === 'string' ? o.role : undefined,
      memberId: typeof o.memberId === 'string' ? o.memberId : undefined,
    }));
    const activeOrganizationId =
      (typeof res.activeOrganizationId === 'string' && res.activeOrganizationId) ||
      organizations[0]?.id ||
      null;
    return {
      user: {
        id: String(rawUser.id ?? ''),
        name: typeof rawUser.name === 'string' ? rawUser.name : null,
        email: typeof rawUser.email === 'string' ? rawUser.email : null,
        image: typeof rawUser.image === 'string' ? rawUser.image : null,
      },
      activeOrganizationId,
      organizations,
    };
  },

  fetchDesktopUserProfile: async (): Promise<ScaceWebProfile> => {
    if (!isTauriRuntime()) {
      throw new Error('Desktop user profile requires Tauri desktop runtime.');
    }
    const res = await tauriBackend.posUserGetMe();
    const rawUser = (res.user as Record<string, unknown> | undefined) ?? {};
    const rawOrgs = asArray<Record<string, unknown>>(res.organizations ?? [], ['organizations']);
    const organizations: ScaceOrganizationSummary[] = rawOrgs.map((o) => ({
      id: String(o.id ?? ''),
      name: String(o.name ?? 'Organization'),
      slug: typeof o.slug === 'string' ? o.slug : null,
      logo: typeof o.logo === 'string' ? o.logo : null,
      role: typeof o.role === 'string' ? o.role : undefined,
      memberId: typeof o.memberId === 'string' ? o.memberId : undefined,
    }));
    const activeOrganizationId =
      (typeof res.activeOrganizationId === 'string' && res.activeOrganizationId) ||
      organizations[0]?.id ||
      null;
    return {
      user: {
        id: String(rawUser.id ?? ''),
        name: typeof rawUser.name === 'string' ? rawUser.name : null,
        email: typeof rawUser.email === 'string' ? rawUser.email : null,
        image: typeof rawUser.image === 'string' ? rawUser.image : null,
      },
      activeOrganizationId,
      organizations,
    };
  },

  selectDesktopOrganization: async (organizationId: string): Promise<ScaceBranchInfo[]> => {
    await tauriBackend.posUserSetOrganization(organizationId);
    return scaceBridge.listLocations();
  },

  selectDesktopBranch: async (locationId: string | null): Promise<void> => {
    await tauriBackend.posSetBoundLocation(locationId);
  },

  signOutDesktopUser: async (): Promise<void> => {
    await tauriBackend.posUserSignOut();
  },

  // --- Desktop Machine Authorization Flow (Setup Code + RFC 8628 Device Code + Staff Check-In) ---
  getMachineAuthStatus: async (): Promise<ScaceMachineAuthStatus> => {
    if (isTauriRuntime()) {
      const raw = await tauriBackend.posGetAuthStatus();
      const authMethod = raw.authMethod ?? '';
      const authKind: ScaceMachineAuthStatus['authKind'] =
        authMethod === 'device_credential'
          ? 'DEVICE_CREDENTIAL'
          : authMethod === 'oauth_device'
            ? 'OAUTH_BEARER'
            : authMethod === 'user_session'
              ? 'USER_SESSION'
              : 'NONE';
      return {
        isPaired: Boolean(raw.paired),
        authKind,
        hasCheckinToken: Boolean(raw.hasCheckinToken),
        hasUserSession: Boolean(raw.hasUserSession),
        apiBaseUrl: raw.apiBaseUrl,
        boundLocationId: raw.boundLocationId ?? null,
        boundOrganizationId: raw.boundOrganizationId ?? null,
      };
    }
    return {
      isPaired: Boolean(localStorage.getItem(BROWSER_STORAGE_KEYS.deviceCredential)),
      authKind: localStorage.getItem(BROWSER_STORAGE_KEYS.deviceCredential)
        ? 'DEVICE_CREDENTIAL'
        : 'NONE',
      hasCheckinToken: Boolean(sessionStorage.getItem(BROWSER_STORAGE_KEYS.checkInToken)),
      apiBaseUrl: getStoredBrowserApiUrl(),
      boundLocationId: localStorage.getItem(BROWSER_STORAGE_KEYS.boundLocationId),
      boundOrganizationId: localStorage.getItem(BROWSER_STORAGE_KEYS.selectedOrgId),
    };
  },

  isPaired: async (): Promise<boolean> => {
    if (isTauriRuntime()) {
      return tauriBackend.posIsPaired();
    }
    return Boolean(getStoredWebOAuthSession() || localStorage.getItem(BROWSER_STORAGE_KEYS.deviceCredential));
  },

  initializeDevice: async (input: ScacePairingInput) => {
    const apiBaseUrl = (input.apiBaseUrl?.trim() || DEFAULT_SCACE_API_URL).replace(/\/+$/, '');
    if (isTauriRuntime()) {
      return (await tauriBackend.posInitializeDevice({
        apiBaseUrl,
        setupCode: input.setupCode?.trim() || undefined,
        setupToken: input.setupToken?.trim() || undefined,
        terminalName: input.terminalName?.trim() || undefined,
        appVersion: input.appVersion ?? '4.12.0',
      })) as unknown as ScaceDeviceContext;
    }

    setStoredBrowserApiUrl(apiBaseUrl);
    const res = (await scaceSdk.devices.initialize({
      setupCode: input.setupCode?.trim() || undefined,
      setupToken: input.setupToken?.trim() || undefined,
      deviceIdentifier: getOrCreateBrowserHardwareId(),
      name: input.terminalName?.trim() || undefined,
      osVersion: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'Browser',
      appVersion: input.appVersion ?? import.meta.env.VITE_APP_VERSION ?? '4.12.0',
    })) as Record<string, any>;

    const deviceRaw = (res.device ?? {}) as Record<string, unknown>;
    const branchId =
      res.branch?.id ??
      (typeof deviceRaw.locationId === 'string' ? deviceRaw.locationId : null);

    persistBrowserPairing({
      apiBaseUrl,
      credential: res.credential,
      locationId: branchId,
    });

    const device: ScaceDeviceInfo = {
      id: String(deviceRaw.id ?? 'device-current'),
      deviceCode: String(deviceRaw.deviceCode ?? deviceRaw.code ?? 'POS-DEV'),
      name:
        typeof deviceRaw.name === 'string'
          ? deviceRaw.name
          : (input.terminalName ?? 'Scace POS Terminal'),
      deviceType: String(deviceRaw.deviceType ?? 'POS_REGISTER'),
      status: String(deviceRaw.status ?? 'ACTIVE'),
      locationId: branchId,
    };

    const branch: ScaceBranchInfo | null = res.branch
      ? {
          id: res.branch.id,
          code: res.branch.code,
          name: res.branch.name,
          type: res.branch.type,
        }
      : branchId
        ? {
            id: branchId,
            name: 'Default Branch',
            code: 'MAIN',
          }
        : null;

    return {
      device,
      branch,
      workCenter: res.workCenter ?? null,
      requireUserCheckIn: res.requireUserCheckIn,
      isUserCheckedIn: false,
    } satisfies ScaceDeviceContext;
  },

  startDeviceCodeFlow: async (params?: {
    apiBaseUrl?: string;
    organizationSlug?: string;
    organizationId?: string;
    terminalName?: string;
  }): Promise<ScaceDeviceCodeStart> => {
    if (!isTauriRuntime()) {
      throw new Error('Device code flow is exclusively for desktop terminals.');
    }
    return tauriBackend.posStartDeviceCodeFlow({
      apiBaseUrl: params?.apiBaseUrl?.trim() || undefined,
      organizationSlug: params?.organizationSlug?.trim() || undefined,
      organizationId: params?.organizationId?.trim() || undefined,
      terminalName: params?.terminalName?.trim() || undefined,
    });
  },

  pollDeviceCodeToken: async (deviceCode: string): Promise<ScaceDeviceCodePoll> => {
    if (!isTauriRuntime()) {
      throw new Error('Device code flow is exclusively for desktop terminals.');
    }
    return tauriBackend.posPollDeviceCodeToken(deviceCode);
  },

  unpairDevice: async (): Promise<void> => {
    if (isTauriRuntime()) {
      await tauriBackend.posUnpairDevice();
    } else {
      clearBrowserPairing();
    }
  },

  getDeviceContext: async (): Promise<ScaceDeviceContext> => {
    if (isTauriRuntime()) {
      return (await tauriBackend.posGetDeviceContext()) as unknown as ScaceDeviceContext;
    }
    restoreBrowserDeviceAuth();
    const ctx = (await scaceSdk.devices.getCurrentContext()) as unknown as ScaceDeviceContext;
    if (ctx.branch?.id || ctx.device?.locationId) {
      const loc = ctx.branch?.id ?? ctx.device?.locationId ?? undefined;
      if (loc) {
        localStorage.setItem(BROWSER_STORAGE_KEYS.boundLocationId, loc);
        scaceSdk.setLocationId(loc);
      }
    }
    return ctx;
  },

  operatorCheckIn: async (input: ScaceCheckInInput): Promise<ScaceDeviceContext> => {
    if (isTauriRuntime()) {
      const res = (await tauriBackend.posOperatorCheckIn({
        pin: input.pin?.trim() || undefined,
        badgeCode: input.badgeCode?.trim() || undefined,
        employeeCode: input.employeeCode?.trim() || undefined,
        staffId: input.staffId?.trim() || undefined,
      })) as Record<string, unknown>;
      return {
        device: res.device as ScaceDeviceContext['device'],
        branch: res.branch as ScaceDeviceContext['branch'],
        operator: res.operator as ScaceDeviceContext['operator'],
        checkInSession: res.checkInSession as ScaceDeviceContext['checkInSession'],
        expiresAt: typeof res.expiresAt === 'string' ? res.expiresAt : null,
        requireUserCheckIn: true,
        isUserCheckedIn: true,
      };
    }

    const res = (await scaceSdk.devices.checkIn({
      pin: input.pin?.trim() || undefined,
      badgeCode: input.badgeCode?.trim() || undefined,
      employeeCode: input.employeeCode?.trim() || undefined,
      staffId: input.staffId?.trim() || undefined,
    })) as unknown as {
      checkInSession: ScaceDeviceContext['checkInSession'];
      checkInToken: string;
      expiresAt: string;
      device: ScaceDeviceContext['device'];
      branch: ScaceDeviceContext['branch'];
      workCenter?: { id: string; name?: string } | null;
      operator: ScaceDeviceContext['operator'];
    };
    persistBrowserCheckInToken(res.checkInToken);
    return {
      device: res.device,
      branch: res.branch,
      workCenter: res.workCenter ?? null,
      operator: res.operator,
      checkInSession: res.checkInSession,
      expiresAt: res.expiresAt,
      requireUserCheckIn: true,
      isUserCheckedIn: true,
    };
  },

  operatorCheckOut: async (reason = 'END_OF_SHIFT'): Promise<void> => {
    try {
      if (isTauriRuntime()) {
        await tauriBackend.posOperatorCheckOut(reason);
      } else {
        await scaceSdk.devices.checkOut({ reason });
      }
    } finally {
      if (!isTauriRuntime()) {
        clearBrowserCheckInToken();
      }
    }
  },

  // --- Locations & Multi-Branch Stock / Transfers ---
  listLocations: async (): Promise<ScaceBranchInfo[]> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posListLocations()
      : await scaceSdk.locations.listLocations({ status: 'ACTIVE', limit: 100 });
    return asArray<Record<string, unknown>>(payload, ['locations', 'items', 'data']).map((loc) => ({
      id: String(loc.id ?? ''),
      code: typeof loc.code === 'string' ? loc.code : undefined,
      name: String(loc.name ?? loc.code ?? 'Branch'),
      type: typeof loc.type === 'string' ? loc.type : undefined,
      address: typeof loc.address === 'string' ? loc.address : null,
      phone: typeof loc.phone === 'string' ? loc.phone : null,
      timezone: typeof loc.timezone === 'string' ? loc.timezone : null,
    }));
  },

  fetchCatalogAndStock: async (locationId: string, search?: string): Promise<Product[]> => {
    const fetchAllItems = async (): Promise<Record<string, unknown>[]> => {
      const all: Record<string, unknown>[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 20; page++) {
        const payload = isTauriRuntime()
          ? await tauriBackend.posListItems({ search, cursor, limit: 100, includeTemplates: false })
          : await scaceSdk.items.listItems({
              status: 'ACTIVE',
              includeTemplates: 'false' as const,
              search,
              cursor,
              limit: 100,
            });
        const rows = asArray<Record<string, unknown>>(payload, ['items', 'data', 'results']);
        all.push(...rows);
        const nextCursor =
          payload && typeof payload === 'object'
            ? ((payload as Record<string, unknown>).nextCursor as string | null | undefined)
            : null;
        if (!nextCursor || rows.length === 0) break;
        cursor = nextCursor;
      }
      return all;
    };

    const fetchAllBalances = async (locId: string): Promise<Record<string, unknown>[]> => {
      const all: Record<string, unknown>[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 20; page++) {
        const payload = isTauriRuntime()
          ? await tauriBackend.posGetBranchBalances(locId, undefined, undefined, cursor)
          : await scaceSdk.inventory.listBalances({ locationId: locId, cursor, limit: 100 });
        const rows = asArray<Record<string, unknown>>(payload, ['balances', 'items', 'data']);
        all.push(...rows);
        const nextCursor =
          payload && typeof payload === 'object'
            ? ((payload as Record<string, unknown>).nextCursor as string | null | undefined)
            : null;
        if (!nextCursor || rows.length === 0) break;
        cursor = nextCursor;
      }
      return all;
    };

    const [itemsList, balancesList] = await Promise.all([
      fetchAllItems(),
      fetchAllBalances(locationId),
    ]);

    return mapScaceItemsAndBalancesToProducts(
      { items: itemsList },
      { balances: balancesList },
    );
  },

  enrichProductsWithMultiBranchStock: async (
    products: Product[],
    locations: ScaceBranchInfo[],
    activeLocationId: string,
  ): Promise<Product[]> => {
    if (products.length === 0 || locations.length === 0) return products;
    const targetLocations = locations.slice(0, 8);
    const settled = await Promise.allSettled(
      targetLocations.map(async (loc) => {
        const allBalances: Record<string, unknown>[] = [];
        let cursor: string | undefined;
        for (let page = 0; page < 20; page++) {
          const payload = isTauriRuntime()
            ? await tauriBackend.posGetBranchBalances(loc.id, undefined, undefined, cursor)
            : await scaceSdk.inventory.listBalances({ locationId: loc.id, cursor, limit: 100 });
          const rows = asArray<Record<string, unknown>>(payload, ['balances', 'items', 'data']);
          allBalances.push(...rows);
          const nextCursor =
            payload && typeof payload === 'object'
              ? ((payload as Record<string, unknown>).nextCursor as string | null | undefined)
              : null;
          if (!nextCursor || rows.length === 0) break;
          cursor = nextCursor;
        }
        return {
          loc,
          balances: allBalances,
        };
      }),
    );

    const qtyMap = new Map<string, Map<string, { availableQty: number; onHandQty: number }>>();
    for (const entry of settled) {
      if (entry.status !== 'fulfilled') continue;
      const locMap = new Map<string, { availableQty: number; onHandQty: number }>();
      for (const bal of entry.value.balances) {
        const itemId = String(
          bal.itemId ?? (bal.item as Record<string, unknown> | undefined)?.id ?? '',
        );
        if (!itemId) continue;
        const onHandQty = Number(bal.onHandQty ?? 0);
        const availableQty =
          bal.availableQty !== undefined
            ? Number(bal.availableQty)
            : Math.max(0, onHandQty - Number(bal.reservedQty ?? 0));
        locMap.set(itemId, { availableQty, onHandQty });
      }
      qtyMap.set(entry.value.loc.id, locMap);
    }

    const otherLocs = targetLocations.filter((l) => l.id !== activeLocationId);
    const secondaryA = otherLocs[0];
    const secondaryB = otherLocs[1];

    return products.map((product) => {
      const variants = product.variants?.length ? product.variants : null;
      const sumItemIdsForLoc = (locId: string) => {
        const locMap = qtyMap.get(locId);
        if (!locMap) return null;
        if (!variants) {
          return locMap.get(product.id) ?? { availableQty: 0, onHandQty: 0 };
        }
        let availableQty = 0;
        let onHandQty = 0;
        for (const v of variants) {
          const hit = locMap.get(v.id);
          if (hit) {
            availableQty += hit.availableQty;
            onHandQty += hit.onHandQty;
          }
        }
        return { availableQty, onHandQty };
      };

      const locationStocks: ProductLocationStock[] = targetLocations.map((loc) => {
        const found = sumItemIdsForLoc(loc.id);
        return {
          locationId: loc.id,
          locationName: loc.name,
          availableQty: product.isService ? 999 : (found?.availableQty ?? 0),
          onHandQty: product.isService ? 999 : (found?.onHandQty ?? 0),
        };
      });

      const updatedVariants = variants
        ? variants.map((v) => ({
            ...v,
            stockCount: qtyMap.get(activeLocationId)?.get(v.id)?.availableQty ?? v.stockCount,
            hqStock: secondaryA
              ? (qtyMap.get(secondaryA.id)?.get(v.id)?.availableQty ?? v.hqStock)
              : v.hqStock,
            whStock: secondaryB
              ? (qtyMap.get(secondaryB.id)?.get(v.id)?.availableQty ?? v.whStock)
              : v.whStock,
          }))
        : undefined;

      const activeEntry = sumItemIdsForLoc(activeLocationId);
      const secAEntry = secondaryA ? sumItemIdsForLoc(secondaryA.id) : undefined;
      const secBEntry = secondaryB ? sumItemIdsForLoc(secondaryB.id) : undefined;
      return {
        ...product,
        ...(updatedVariants ? { variants: updatedVariants } : {}),
        stockCount: product.isService
          ? product.stockCount
          : (activeEntry?.availableQty ?? product.stockCount),
        hqStock: secAEntry?.availableQty ?? product.hqStock,
        whStock: secBEntry?.availableQty ?? product.whStock,
        locationStocks,
      };
    });
  },

  listStockRequests: async (toLocationId?: string): Promise<StockRequest[]> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posListTransferRequests({ toLocationId })
      : await scaceSdk.inventory.listTransferRequests({ toLocationId, limit: 50 });
    const rows = asArray<Record<string, unknown>>(payload, [
      'transferRequests',
      'requests',
      'items',
      'data',
    ]);
    return rows.flatMap(mapScaceTransferRequest);
  },

  createStockTransferRequest: async (params: {
    request: NewStockRequest;
    fromLocationId: string;
    toLocationId: string;
    itemId: string;
  }): Promise<StockRequest[]> => {
    const neededIso = params.request.neededBy
      ? new Date(`${params.request.neededBy}T12:00:00Z`).toISOString()
      : null;
    const priority =
      params.request.priority.toLowerCase() === 'urgent' ? 'URGENT' : 'NORMAL';

    const body = {
      requestNumber: params.request.requestId.trim() || undefined,
      fromLocationId: params.fromLocationId,
      toLocationId: params.toLocationId,
      priority,
      neededByAt: neededIso && !Number.isNaN(new Date(neededIso).getTime()) ? neededIso : null,
      reason: params.request.notes.trim() || 'Branch stock replenishment from POS',
      notes: params.request.notes.trim() || null,
      submitImmediately: true,
      lines: [
        {
          itemId: params.itemId,
          requestedQty: Math.max(1, Math.round(params.request.quantity)),
          notes: params.request.notes.trim() || null,
        },
      ],
    };

    const created = isTauriRuntime()
      ? await tauriBackend.posCreateTransferRequest(body)
      : await scaceSdk.inventory.createTransferRequest(body as never);

    const createdObj = created as Record<string, unknown>;
    const record =
      (createdObj.transferRequest as Record<string, unknown> | undefined) ??
      createdObj;
    const id = String(record.id ?? '');
    if (id && String(record.status ?? '').toUpperCase() === 'DRAFT') {
      const submitted = isTauriRuntime()
        ? await tauriBackend.posSubmitTransferRequest(id)
        : await scaceSdk.inventory.submitTransferRequest(id);
      const subObj = submitted as Record<string, unknown>;
      const subRecord =
        (subObj.transferRequest as Record<string, unknown> | undefined) ??
        subObj;
      return mapScaceTransferRequest(subRecord);
    }

    return mapScaceTransferRequest(record);
  },

  listIncomingTransfers: async (toLocationId?: string): Promise<ScaceStockTransfer[]> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posListTransfers({ toLocationId })
      : await scaceSdk.inventory.listTransfers({ toLocationId, limit: 50 });
    return asArray<Record<string, unknown>>(payload, ['transfers', 'items', 'data']).map(
      mapScaceTransfer,
    );
  },

  receiveStockTransfer: async (
    transferId: string,
    body?: {
      lines?: Array<{
        itemId: string;
        receivedGoodQty: number;
        damagedQty?: number;
        varianceNotes?: string;
      }>;
      closeWithVariance?: boolean;
      notes?: string;
    },
  ) => {
    return isTauriRuntime()
      ? tauriBackend.posReceiveTransfer(transferId, body ?? {})
      : scaceSdk.inventory.receiveTransfer(transferId, (body ?? {}) as never);
  },

  // --- Deliveries QC, Multipart Attachments & Desktop LAN QR ---
  listDeliveries: async (locationId?: string): Promise<DeliveryOrder[]> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posListDeliveries({ locationId })
      : await scaceSdk.deliveries.listDeliveries({ locationId, limit: 50 });
    return asArray<Record<string, unknown>>(payload, ['deliveries', 'items', 'data']).map(
      mapScaceDeliveryOrder,
    );
  },

  getDelivery: async (deliveryId: string): Promise<DeliveryOrder> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posGetDelivery(deliveryId)
      : await scaceSdk.deliveries.getDelivery(deliveryId);
    const payloadObj = payload as Record<string, unknown>;
    const raw =
      (payloadObj.delivery as Record<string, unknown> | undefined) ??
      (payloadObj.goodsReceipt as Record<string, unknown> | undefined) ??
      payloadObj;
    return mapScaceDeliveryOrder(raw);
  },

  submitDeliveryQcAndAccept: async (
    order: DeliveryOrder,
    options?: { acceptAfterQc?: boolean; locationId?: string; isDiscrepancy?: boolean },
  ): Promise<DeliveryOrder> => {
    const qcBody = {
      qcNotes: order.qcNotes || (options?.isDiscrepancy ? 'Discrepancy flagged from POS' : 'QC passed at branch POS'),
      lines: order.lines
        .filter((l) => Boolean(l.deliveryLineId))
        .map((line) => ({
          deliveryLineId: line.deliveryLineId as string,
          acceptedBaseQty: Math.max(0, Math.round(line.passedQty)),
          rejectedBaseQty: Math.max(0, Math.round(line.damagedQty)),
          rejectionDisposition:
            line.damagedQty > 0 ? ('SUPPLIER_CLAIM' as const) : undefined,
          defectReasonCode: line.damagedQty > 0 ? 'DAMAGED_OR_SHORT' : null,
          qcNotes: order.qcNotes || null,
          lotNumber: order.batchRef?.trim() || line.lotNumber || null,
          expiresAt: (() => {
            const raw = line.expiresAt?.trim();
            if (!raw) return null;
            if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T00:00:00.000Z`;
            const parsed = new Date(raw);
            return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
          })(),
        })),
    };

    if (qcBody.lines.length > 0) {
      if (isTauriRuntime()) {
        await tauriBackend.posRecordDeliveryQc(order.id, qcBody);
      } else {
        await scaceSdk.deliveries.submitQcInspection(order.id, qcBody as never);
      }
    }

    if (options?.acceptAfterQc) {
      const acceptBody = {
        locationId: options.locationId || undefined,
        acceptanceNotes: order.qcNotes || 'Accepted into branch inventory via POS',
        defaultClaimType: 'CREDIT' as const,
      };
      const accepted = isTauriRuntime()
        ? await tauriBackend.posAcceptDelivery(order.id, acceptBody)
        : await scaceSdk.deliveries.acceptDelivery(order.id, acceptBody as never);
      const acceptedObj = accepted as Record<string, unknown>;
      const raw =
        (acceptedObj.delivery as Record<string, unknown> | undefined) ??
        (acceptedObj.goodsReceipt as Record<string, unknown> | undefined) ??
        acceptedObj;
      return mapScaceDeliveryOrder(raw);
    }

    return scaceBridge.getDelivery(order.id);
  },

  listDeliveryAttachments: async (deliveryId: string): Promise<DeliveryAttachment[]> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posListDeliveryFiles(deliveryId)
      : await scaceSdk.deliveries.listDeliveryFiles(deliveryId);
    const rows = asArray<Record<string, unknown>>(payload, ['files', 'attachments', 'items', 'data']);
    return rows.map((row) => mapScaceDeliveryAttachment(row, deliveryId));
  },

  uploadDeliveryAttachment: async (
    req: NewDeliveryAttachmentRequest,
  ): Promise<DeliveryAttachment> => {
    if (isTauriRuntime()) {
      const { base64 } = await dataUrlToBytes(req.dataUrl, req.file);
      const res = await tauriBackend.posUploadDeliveryFile({
        deliveryId: req.deliveryId,
        fileName: req.fileName,
        mimeType: req.mimeType,
        base64Data: base64,
        notes: req.notes ?? `Uploaded via ${req.source}`,
      });
      const raw =
        (res.attachment as Record<string, unknown> | undefined) ??
        (res.file as Record<string, unknown> | undefined) ??
        res;
      return {
        ...mapScaceDeliveryAttachment(raw, req.deliveryId),
        dataUrl: req.dataUrl,
      };
    }

    const { bytes } = await dataUrlToBytes(req.dataUrl);
    const fileInput =
      req.file ??
      new Blob([new Uint8Array(bytes).buffer as ArrayBuffer], {
        type: req.mimeType || 'application/octet-stream',
      });
    const res = await scaceSdk.http.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/deliveries/${encodeURIComponent(req.deliveryId)}/files`,
      multipart: {
        file: fileInput,
        filename: req.fileName,
        mimeType: req.mimeType,
        fields: {
          caption: req.notes ?? `Uploaded via ${req.source}`,
        },
      },
    });
    const raw =
      (res.attachment as Record<string, unknown> | undefined) ??
      (res.file as Record<string, unknown> | undefined) ??
      res;
    return {
      ...mapScaceDeliveryAttachment(raw, req.deliveryId),
      dataUrl: req.dataUrl,
    };
  },

  deleteDeliveryAttachment: async (
    deliveryId: string,
    attachmentId: string,
  ): Promise<void> => {
    if (isTauriRuntime()) {
      await tauriBackend.posDeleteDeliveryFile(deliveryId, attachmentId);
    } else {
      await scaceSdk.deliveries.removeDeliveryFile(deliveryId, attachmentId);
    }
  },

  fetchStorageObjectDataUrl: async (objectId: string, mimeType: string): Promise<string> => {
    if (isTauriRuntime()) {
      const bytes = await tauriBackend.posGetStorageObjectContent(objectId);
      return bytesToDataUrl(new Uint8Array(bytes), mimeType);
    }
    const bin = await scaceSdk.storage.downloadDirect(objectId);
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      return URL.createObjectURL(bin.blob());
    }
    return bytesToDataUrl(bin.data, bin.contentType ?? mimeType);
  },

  startDeliveryMobileUploadSession: async (params: {
    deliveryId: string;
    poNumber: string;
    supplierName: string;
  }): Promise<MobileUploadSession> => {
    if (!isTauriRuntime()) {
      throw new Error('LAN mobile QR upload bridge is available in the Desktop POS app.');
    }
    return tauriBackend.posStartDeliveryMobileUpload(params);
  },

  // --- Catalog Addons / Variants / Customers / Cart ---
  fetchItemAddonGroups: async (itemId: string) => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posGetItemAddons(itemId)
      : await scaceSdk.addons.getItemAddons(itemId);
    return mapScaceAddonGroups(payload);
  },

  resolveTemplateVariant: async (
    templateId: string,
    attributes: Array<{ optionCode: string; valueCode: string }>,
  ) => {
    return isTauriRuntime()
      ? tauriBackend.posResolveVariant(templateId, attributes)
      : scaceSdk.variants.resolveByAttributes(templateId, { attributes });
  },

  fetchCustomers: async (search?: string): Promise<Customer[]> => {
    const allRows: Record<string, unknown>[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      const payload = isTauriRuntime()
        ? await tauriBackend.posSearchCustomers(search, cursor, 100)
        : await scaceSdk.customers.listCustomers({
            search: search?.trim() || undefined,
            status: 'ACTIVE',
            cursor,
            limit: 100,
          });
      const rows = asArray<Record<string, unknown>>(payload, ['customers', 'items', 'data']);
      allRows.push(...rows);
      const nextCursor =
        payload && typeof payload === 'object'
          ? ((payload as Record<string, unknown>).nextCursor as string | null | undefined)
          : null;
      if (!nextCursor || rows.length === 0) break;
      cursor = nextCursor;
    }
    return allRows.map(mapScaceCustomer);
  },

  createCustomer: async (input: {
    name: string;
    phone?: string;
    email?: string;
    type?: string;
    customerSegment?: string;
    creditLimit?: number;
    taxId?: string;
    code?: string;
  }): Promise<Customer> => {
    const rawType = String(input.type ?? 'INDIVIDUAL').trim().toUpperCase();
    const normalizedType =
      rawType === 'BUSINESS' || rawType === 'CORPORATE' ? 'BUSINESS' : 'INDIVIDUAL';
    const cleanEmail = input.email?.trim() || undefined;
    const cleanPhone = input.phone?.trim() || undefined;
    const cleanTaxId = input.taxId?.trim() || undefined;
    const cleanCode = input.code?.trim().replace(/[^A-Za-z0-9._-]/g, '') || undefined;
    const cleanSegment = input.customerSegment?.trim() || undefined;
    const creditLimitCents =
      typeof input.creditLimit === 'number' && input.creditLimit > 0
        ? currencyToCents(input.creditLimit)
        : 0;

    const body = {
      name: input.name.trim(),
      type: normalizedType,
      ...(cleanCode ? { code: cleanCode } : {}),
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      ...(cleanEmail ? { email: cleanEmail } : {}),
      ...(cleanTaxId ? { taxId: cleanTaxId } : {}),
      ...(cleanSegment ? { customerSegment: cleanSegment } : {}),
      ...(creditLimitCents > 0 ? { metadata: { creditLimitCents } } : {}),
    };

    const payload = isTauriRuntime()
      ? await tauriBackend.posCreateCustomer(body)
      : ((await scaceSdk.customers.createCustomer(body as never)) as unknown as Record<
          string,
          unknown
        >);
    const raw = (payload.customer as Record<string, unknown> | undefined) ?? payload;
    return mapScaceCustomer(raw);
  },

  quoteCart: async (params: {
    items: CartItem[];
    customerSegment?: string | null;
    promoCodes?: string[];
  }): Promise<{
    subtotal: number;
    discountAmount: number;
    taxAmount: number;
    totalDue: number;
    currency: string;
  }> => {
    if (params.items.length === 0) {
      return { subtotal: 0, discountAmount: 0, taxAmount: 0, totalDue: 0, currency: 'KES' };
    }
    const body = {
      direction: 'SALES',
      channel: 'POS',
      currency: 'KES',
      priceBookId: null,
      customerSegment: params.customerSegment ?? null,
      promoCodes: params.promoCodes ?? [],
      lines: buildScaceQuoteLines(params.items),
    };
    const res = isTauriRuntime()
      ? await tauriBackend.posQuoteCart(body)
      : ((await scaceSdk.pricing.calculateQuote(body as never)) as unknown as Record<
          string,
          unknown
        >);

    const quote = (res.quote as Record<string, unknown> | undefined) ?? res;
    return {
      subtotal: centsToCurrency(quote.subtotalCents ?? quote.netSubtotalCents ?? 0),
      discountAmount: centsToCurrency(quote.discountCents ?? quote.discountTotalCents ?? 0),
      taxAmount: centsToCurrency(quote.taxCents ?? quote.taxTotalCents ?? 0),
      totalDue: centsToCurrency(quote.totalCents ?? quote.grandTotalCents ?? 0),
      currency: String(quote.currency ?? 'KES'),
    };
  },

  // --- Held Orders ---
  listHeldOrders: async (locationId?: string): Promise<HeldOrder[]> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posListHeldOrders(locationId)
      : await scaceSdk.orders.listOrders({
          channel: 'POS',
          status: 'DRAFT',
          locationId,
          limit: 50,
        });
    return asArray<Record<string, unknown>>(payload, ['orders', 'items', 'data']).map(
      mapScaceHeldOrder,
    );
  },

  holdOrder: async (params: {
    heldOrderId?: string | null;
    orderNumber: string;
    locationId: string;
    customerId?: string | null;
    promoCodes?: string[];
    items: CartItem[];
    notes?: string;
  }): Promise<HeldOrder> => {
    const body = {
      orderNumber: params.orderNumber,
      locationId: params.locationId,
      customerId: params.customerId ?? null,
      priceBookId: null,
      promoCodes: params.promoCodes ?? [],
      currency: 'KES',
      taxCents: 0,
      notes: params.notes ?? null,
      lines: buildScaceQuoteLines(params.items),
    };
    const res = isTauriRuntime()
      ? params.heldOrderId
        ? await tauriBackend.posUpdateHeldOrder(params.heldOrderId, body)
        : await tauriBackend.posHoldOrder(body)
      : params.heldOrderId
        ? ((await scaceSdk.orders.updateHeldPosOrder(
            params.heldOrderId,
            body as never,
          )) as unknown as Record<string, unknown>)
        : ((await scaceSdk.orders.holdPosOrder(body as never)) as unknown as Record<
            string,
            unknown
          >);
    const raw = (res.order as Record<string, unknown> | undefined) ?? res;
    return mapScaceHeldOrder(raw);
  },

  discardHeldOrder: async (heldOrderId: string) => {
    return scaceBridge.cancelOrder(heldOrderId, 'POS_HELD_ORDER_DISCARDED');
  },

  // --- Checkout & M-Pesa ---
  checkoutCash: async (params: {
    orderNumber: string;
    heldOrderId?: string | null;
    locationId: string;
    customerId?: string | null;
    promoCodes?: string[];
    items: CartItem[];
    cashTendered: number;
    branchName: string;
    cashierName: string;
    paymentChannel?: 'CASH' | 'MPESA_MANUAL' | 'AIRTEL_MONEY' | 'CARD';
    manualPayment?: boolean;
    reference?: string | null;
    mpesaPhone?: string | null;
    notes?: string | null;
    cartDiscount?: ManualDiscount | null;
    managerPin?: string | null;
  }): Promise<{ receipt: Receipt }> => {
    const isManualMobile =
      params.paymentChannel === 'MPESA_MANUAL' ||
      params.paymentChannel === 'AIRTEL_MONEY' ||
      Boolean(params.manualPayment);
    const body = {
      orderNumber: params.orderNumber,
      ...(params.heldOrderId ? { heldOrderId: params.heldOrderId } : {}),
      locationId: params.locationId,
      customerId: params.customerId ?? null,
      priceBookId: null,
      promoCodes: params.promoCodes ?? [],
      currency: 'KES',
      taxCents: 0,
      paymentMethod: isManualMobile ? 'MPESA' : 'CASH',
      ...(isManualMobile ? { manualPayment: true } : {}),
      ...(params.paymentChannel ? { paymentChannel: params.paymentChannel } : {}),
      ...(params.reference?.trim() ? { reference: params.reference.trim() } : {}),
      ...(params.mpesaPhone?.trim() ? { mpesaPhoneNumber: params.mpesaPhone.trim() } : {}),
      ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
      ...(params.cartDiscount && params.cartDiscount.value > 0
        ? {
            cartDiscount: {
              type: params.cartDiscount.type,
              value:
                params.cartDiscount.type === 'FIXED'
                  ? currencyToCents(params.cartDiscount.value)
                  : params.cartDiscount.value,
              ...(params.cartDiscount.reason?.trim()
                ? { reason: params.cartDiscount.reason.trim() }
                : {}),
            },
          }
        : {}),
      ...(params.managerPin?.trim() ? { managerPin: params.managerPin.trim() } : {}),
      cashTenderedCents: currencyToCents(params.cashTendered),
      lines: buildScaceQuoteLines(params.items, true),
    };

    try {
      const res = isTauriRuntime()
        ? await tauriBackend.posCheckout(body)
        : ((await scaceSdk.orders.posCheckout(body as never)) as unknown as Record<
            string,
            unknown
          >);

      const receiptRaw = (res.receipt as Record<string, unknown> | undefined) ?? res;
      const mergedReceiptRaw =
        res.kraFiscal && !receiptRaw.kraFiscal
          ? { ...receiptRaw, kraFiscal: res.kraFiscal }
          : receiptRaw;
      return {
        receipt: mapScaceReceipt(mergedReceiptRaw, params.branchName, params.cashierName),
      };
    } catch (err) {
      const apiErr = normalizeScaceError(err);
      if (apiErr.statusCode === 409) {
        const ordersPayload = isTauriRuntime()
          ? await tauriBackend.posListOrders({
              search: params.orderNumber,
              locationId: params.locationId,
              limit: 5,
            })
          : await scaceSdk.orders.listOrders({
              search: params.orderNumber,
              locationId: params.locationId,
              limit: 5,
            });
        const matchedOrder = asArray<Record<string, unknown>>(ordersPayload, [
          'orders',
          'items',
          'data',
        ]).find((o) => String(o.orderNumber ?? '') === params.orderNumber);
        const existingReceiptId = asArray<Record<string, unknown>>(
          matchedOrder?.receipts ?? [],
          ['receipts'],
        )[0]?.id;
        if (typeof existingReceiptId === 'string') {
          const rec = await scaceBridge.getReceipt(
            existingReceiptId,
            params.branchName,
            params.cashierName,
          );
          return { receipt: rec };
        }
      }
      throw apiErr;
    }
  },

  startMpesaCheckout: async (params: {
    orderNumber: string;
    heldOrderId?: string | null;
    locationId: string;
    customerId?: string | null;
    promoCodes?: string[];
    items: CartItem[];
    mpesaPhone: string;
    totalDue: number;
    cartDiscount?: ManualDiscount | null;
    managerPin?: string | null;
  }): Promise<ScacePendingMpesaCheckout> => {
    const normalizedPhone = normalizeKenyaMpesaPhone(params.mpesaPhone);
    const body = {
      orderNumber: params.orderNumber,
      ...(params.heldOrderId ? { heldOrderId: params.heldOrderId } : {}),
      locationId: params.locationId,
      customerId: params.customerId ?? null,
      priceBookId: null,
      promoCodes: params.promoCodes ?? [],
      currency: 'KES',
      taxCents: 0,
      paymentMethod: 'MPESA',
      mpesaPhoneNumber: normalizedPhone,
      ...(params.cartDiscount && params.cartDiscount.value > 0
        ? {
            cartDiscount: {
              type: params.cartDiscount.type,
              value:
                params.cartDiscount.type === 'FIXED'
                  ? currencyToCents(params.cartDiscount.value)
                  : params.cartDiscount.value,
              ...(params.cartDiscount.reason?.trim()
                ? { reason: params.cartDiscount.reason.trim() }
                : {}),
            },
          }
        : {}),
      ...(params.managerPin?.trim() ? { managerPin: params.managerPin.trim() } : {}),
      lines: buildScaceQuoteLines(params.items, true),
    };

    const res = isTauriRuntime()
      ? await tauriBackend.posCheckout(body)
      : ((await scaceSdk.orders.posCheckout(body as never)) as unknown as Record<
          string,
          unknown
        >);

    const order = (res.order as Record<string, unknown> | undefined) ?? {};
    const tx = (res.transaction as Record<string, unknown> | undefined) ?? {};
    const stk = (res.stkResponse as Record<string, unknown> | undefined) ?? {};

    return {
      orderId: String(order.id ?? ''),
      orderNumber: String(order.orderNumber ?? params.orderNumber),
      totalDue: centsToCurrency(order.totalCents ?? currencyToCents(params.totalDue)),
      transaction: {
        id: String(tx.id ?? ''),
        transactionNumber:
          typeof tx.transactionNumber === 'string' ? tx.transactionNumber : undefined,
        status: String(tx.status ?? 'PENDING'),
        checkoutRequestId:
          typeof tx.checkoutRequestId === 'string' ? tx.checkoutRequestId : undefined,
        amountCents: Number(tx.amountCents ?? currencyToCents(params.totalDue)),
        phoneNumber: String(tx.phoneNumber ?? normalizedPhone),
        expiresAt: typeof tx.expiresAt === 'string' ? tx.expiresAt : undefined,
      },
      customerMessage:
        typeof stk.customerMessage === 'string'
          ? stk.customerMessage
          : 'Check customer phone for M-Pesa PIN prompt.',
      simulated: Boolean(stk.simulated),
    };
  },

  checkoutSplit: async (params: {
    orderNumber: string;
    heldOrderId?: string | null;
    locationId: string;
    customerId?: string | null;
    promoCodes?: string[];
    items: CartItem[];
    tenders: PosSplitTenderInput[];
    branchName: string;
    cashierName: string;
    totalDue: number;
    cartDiscount?: ManualDiscount | null;
    managerPin?: string | null;
    notes?: string | null;
  }): Promise<
    | { mode: 'COMPLETED'; receipt: Receipt }
    | { mode: 'PENDING_MPESA'; pending: ScacePendingMpesaCheckout }
  > => {
    const formattedTenders = params.tenders.map((t) => ({
      channel: t.channel,
      amountCents: currencyToCents(t.amount),
      ...(t.channel === 'CASH'
        ? { cashTenderedCents: currencyToCents(t.cashTendered ?? t.amount) }
        : {}),
      ...(t.reference?.trim() ? { reference: t.reference.trim() } : {}),
      ...(t.phoneNumber?.trim()
        ? { phoneNumber: normalizeKenyaMpesaPhone(t.phoneNumber) }
        : {}),
    }));
    const body = {
      orderNumber: params.orderNumber,
      ...(params.heldOrderId ? { heldOrderId: params.heldOrderId } : {}),
      locationId: params.locationId,
      customerId: params.customerId ?? null,
      priceBookId: null,
      promoCodes: params.promoCodes ?? [],
      currency: 'KES',
      taxCents: 0,
      tenders: formattedTenders,
      ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
      ...(params.cartDiscount && params.cartDiscount.value > 0
        ? {
            cartDiscount: {
              type: params.cartDiscount.type,
              value:
                params.cartDiscount.type === 'FIXED'
                  ? currencyToCents(params.cartDiscount.value)
                  : params.cartDiscount.value,
              ...(params.cartDiscount.reason?.trim()
                ? { reason: params.cartDiscount.reason.trim() }
                : {}),
            },
          }
        : {}),
      ...(params.managerPin?.trim() ? { managerPin: params.managerPin.trim() } : {}),
      lines: buildScaceQuoteLines(params.items, true),
    };

    const res = isTauriRuntime()
      ? await tauriBackend.posCheckout(body)
      : ((await scaceSdk.orders.posCheckout(body as never)) as unknown as Record<
          string,
          unknown
        >);

    if (res.checkoutStatus === 'PENDING_MPESA_CONFIRMATION') {
      const order = (res.order as Record<string, unknown> | undefined) ?? {};
      const tx = (res.transaction as Record<string, unknown> | undefined) ?? {};
      const stk = (res.stkResponse as Record<string, unknown> | undefined) ?? {};
      const stkLeg = formattedTenders.find((t) => t.channel === 'MPESA_STK');
      return {
        mode: 'PENDING_MPESA',
        pending: {
          orderId: String(order.id ?? ''),
          orderNumber: String(order.orderNumber ?? params.orderNumber),
          totalDue: centsToCurrency(
            tx.amountCents ?? stkLeg?.amountCents ?? order.totalCents ?? currencyToCents(params.totalDue),
          ),
          transaction: {
            id: String(tx.id ?? ''),
            transactionNumber:
              typeof tx.transactionNumber === 'string' ? tx.transactionNumber : undefined,
            status: String(tx.status ?? 'PENDING'),
            checkoutRequestId:
              typeof tx.checkoutRequestId === 'string' ? tx.checkoutRequestId : undefined,
            amountCents: Number(tx.amountCents ?? stkLeg?.amountCents ?? currencyToCents(params.totalDue)),
            phoneNumber: String(tx.phoneNumber ?? stkLeg?.phoneNumber ?? ''),
            expiresAt: typeof tx.expiresAt === 'string' ? tx.expiresAt : undefined,
          },
          customerMessage:
            typeof stk.customerMessage === 'string'
              ? stk.customerMessage
              : 'Check customer phone for M-Pesa PIN prompt.',
          simulated: Boolean(stk.simulated),
        },
      };
    }

    const receiptRaw = (res.receipt as Record<string, unknown> | undefined) ?? res;
    const mergedReceiptRaw =
      res.kraFiscal && !receiptRaw.kraFiscal
        ? { ...receiptRaw, kraFiscal: res.kraFiscal }
        : receiptRaw;
    return {
      mode: 'COMPLETED',
      receipt: mapScaceReceipt(mergedReceiptRaw, params.branchName, params.cashierName),
    };
  },

  getMpesaTransaction: async (transactionId: string): Promise<ScaceMpesaTransaction> => {
    const raw = isTauriRuntime()
      ? await tauriBackend.posGetMpesaTransaction(transactionId)
      : await scaceSdk.mpesa.getTransaction(transactionId);
    return raw as unknown as ScaceMpesaTransaction;
  },

  queryMpesaStatus: async (transactionId: string): Promise<ScaceMpesaTransaction> => {
    const raw = isTauriRuntime()
      ? await tauriBackend.posQueryMpesaStatus(transactionId)
      : await scaceSdk.mpesa.queryStatus(transactionId);
    return raw as unknown as ScaceMpesaTransaction;
  },

  resendOrderMpesaStk: async (
    orderId: string,
    mpesaPhone: string,
  ): Promise<{ transaction?: ScaceMpesaTransaction; stkResponse?: Record<string, unknown> }> => {
    const normalizedPhone = normalizeKenyaMpesaPhone(mpesaPhone);
    if (!normalizedPhone) {
      throw new Error('A valid M-Pesa phone number is required to resend STK push.');
    }
    const body = { phoneNumber: normalizedPhone };
    const res = isTauriRuntime()
      ? await tauriBackend.posInitiateOrderMpesaStk(orderId, body)
      : ((await scaceSdk.orders.initiateOrderMpesaStkPush(orderId, body)) as unknown as Record<
          string,
          unknown
        >);
    const txRaw = res?.transaction as Record<string, unknown> | undefined;
    const transaction: ScaceMpesaTransaction | undefined =
      txRaw && typeof txRaw.id === 'string' && txRaw.id
        ? {
            id: txRaw.id,
            transactionNumber:
              typeof txRaw.transactionNumber === 'string' ? txRaw.transactionNumber : undefined,
            status: String(txRaw.status ?? 'PENDING'),
            checkoutRequestId:
              typeof txRaw.checkoutRequestId === 'string' ? txRaw.checkoutRequestId : undefined,
            amountCents: Number(txRaw.amountCents ?? 0),
            phoneNumber: String(txRaw.phoneNumber ?? normalizedPhone),
            expiresAt: typeof txRaw.expiresAt === 'string' ? txRaw.expiresAt : undefined,
          }
        : undefined;
    return {
      transaction,
      stkResponse: res?.stkResponse as Record<string, unknown> | undefined,
    };
  },

  cancelOrder: async (orderId: string, reason = 'POS_SWITCH_TO_CASH') => {
    return isTauriRuntime()
      ? tauriBackend.posCancelOrder(orderId, reason)
      : scaceSdk.orders.cancelB2bOrder(orderId, { reason });
  },

  simulateMpesaCallback: async (
    transactionId: string,
    outcome: ScaceMpesaSimulatorOutcome,
  ) => {
    return isTauriRuntime()
      ? tauriBackend.posSimulateMpesaCallback(transactionId, outcome)
      : scaceSdk.mpesa.simulateStkCallback({ transactionId, outcome });
  },

  // --- Preorders & Custom Orders ---
  listPreorders: async (locationId?: string): Promise<Preorder[]> => {
    const [preordersPayload, customPayload] = await Promise.all([
      isTauriRuntime()
        ? tauriBackend.posListOrders({ orderType: 'PREORDER', locationId, limit: 50 })
        : scaceSdk.orders.listOrders({ orderType: 'PREORDER', locationId, limit: 50 }),
      isTauriRuntime()
        ? tauriBackend.posListOrders({ orderType: 'CUSTOM', locationId, limit: 50 })
        : scaceSdk.orders.listOrders({ orderType: 'CUSTOM', locationId, limit: 50 }),
    ]);

    const merged = [
      ...asArray<Record<string, unknown>>(preordersPayload, ['orders', 'items', 'data']),
      ...asArray<Record<string, unknown>>(customPayload, ['orders', 'items', 'data']),
    ];
    const seen = new Set<string>();
    const deduped: Preorder[] = [];
    for (const raw of merged) {
      const mapped = mapScaceOrderToPreorder(raw);
      if (!mapped.id || seen.has(mapped.id)) continue;
      seen.add(mapped.id);
      deduped.push(mapped);
    }
    deduped.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return deduped;
  },

  createPlannedPreorder: async (
    req: NewPreorderRequest,
    locationId: string,
    fallbackProducts: Product[],
  ): Promise<Preorder> => {
    const isCustom = req.orderType === 'Custom Order';
    const dueDateIso = req.dueDate
      ? new Date(`${req.dueDate}T14:00:00Z`).toISOString()
      : new Date(Date.now() + 86_400_000).toISOString();

    const validFallbackItemId =
      fallbackProducts.find((p) => !p.variantKind || p.variantKind !== 'TEMPLATE')?.id ??
      fallbackProducts[0]?.id;

    const plannedLines = req.items.map((item) => {
      const resolvedItemId =
        item.variantId ||
        item.productId ||
        fallbackProducts.find((p) => p.sku === item.sku)?.id ||
        validFallbackItemId;
      if (!resolvedItemId) {
        throw new Error('Select at least one catalog item for a preorder or custom order.');
      }
      const specsPayload: Record<string, unknown> = {};
      if (req.dimensions) specsPayload.dimensions = req.dimensions;
      if (req.specifications) specsPayload.specifications = req.specifications;
      if (item.name) specsPayload.itemTitle = item.name;
      if (item.variantId) specsPayload.variantId = item.variantId;
      if (item.variantName) specsPayload.variantName = item.variantName;
      const hasSpecs = Object.keys(specsPayload).length > 0;
      return {
        itemId: resolvedItemId,
        quantity: Math.max(1, Math.round(item.quantity)),
        isCustom,
        addonSelections: item.addonSelections?.length ? item.addonSelections : undefined,
        customizationSpecs: hasSpecs ? specsPayload : null,
        customNotes: item.customDetails || item.name || null,
        requestedDueAt: dueDateIso,
        overrideUnitPriceCents:
          !item.addonSelections?.length && item.unitPrice > 0
            ? currencyToCents(item.unitPrice)
            : null,
      };
    });

    const initialDepositCents =
      req.initialDeposit > 0 ? currencyToCents(req.initialDeposit) : 0;
    const body = {
      locationId,
      customerId: req.customerId || null,
      orderType: isCustom ? ('CUSTOM' as const) : ('PREORDER' as const),
      currency: 'KES',
      notes: req.notes || null,
      preparationNotes: req.specifications || null,
      scheduledTargetAt: dueDateIso,
      fulfillmentType: isCustom ? ('PICKUP' as const) : ('PREORDER' as const),
      ...(initialDepositCents > 0
        ? {
            depositRequiredCents: initialDepositCents,
            ...(req.depositTenderMethod === 'Cash'
              ? { cashPaymentCents: initialDepositCents }
              : {}),
          }
        : {}),
      lines: plannedLines,
    };

    const res = isTauriRuntime()
      ? await tauriBackend.posCreatePlannedOrder(body)
      : await scaceSdk.orderPlanning.createPlannedOrder(body as never);

    const orderRaw =
      (res.order as Record<string, unknown> | undefined) ??
      (res as Record<string, unknown>);
    const mapped = mapScaceOrderToPreorder(orderRaw);

    if (initialDepositCents > 0 && req.depositTenderMethod !== 'Cash') {
      await scaceBridge.recordPreorderPayment({
        preorderId: mapped.id,
        preorder: mapped,
        amount: req.initialDeposit,
        tenderMethod: req.depositTenderMethod,
        paymentCode: req.depositPaymentCode,
        note: 'Initial preorder deposit',
      });
      const updated = isTauriRuntime()
        ? await tauriBackend.posGetOrder(mapped.id)
        : await scaceSdk.orders.getOrder(mapped.id);
      const updatedObj = updated as Record<string, unknown>;
      const rawUpdated =
        (updatedObj.order as Record<string, unknown> | undefined) ??
        updatedObj;
      return mapScaceOrderToPreorder(rawUpdated);
    }

    return mapped;
  },

  updatePreorder: async (
    req: UpdatePreorderRequest,
    previous?: Preorder,
  ): Promise<Preorder> => {
    if (req.dueDate && req.dueDate !== previous?.dueDate) {
      const slotStart = new Date(`${req.dueDate}T14:00:00Z`).toISOString();
      const reschedBody = {
        slotWindowStart: slotStart,
        scheduledTargetAt: slotStart,
        overrideCapacity: true,
        overrideReason: 'Updated via POS register',
      };
      if (isTauriRuntime()) {
        await tauriBackend.posRescheduleOrderSlot(req.id, reschedBody);
      } else {
        await scaceSdk.orderPlanning.rescheduleOrderSlot(req.id, reschedBody as never);
      }
    }

    if (req.status !== previous?.status) {
      if (req.status === 'In Production') {
        const body = { autoAssignOperators: true, notes: req.notes || null };
        if (isTauriRuntime()) {
          await tauriBackend.posScheduleOrderProduction(req.id, body);
        } else {
          await scaceSdk.orderPlanning.schedulePreorderProduction(req.id, body as never);
        }
      } else if (req.status === 'Ready for Pickup') {
        const body = { notes: req.notes || 'Marked Ready via POS' };
        if (isTauriRuntime()) {
          await tauriBackend.posCompleteOrderProduction(req.id, body);
        } else {
          await scaceSdk.orderPlanning.completePreorderProduction(req.id, body as never);
        }
      } else if (req.status === 'Cancelled') {
        if (isTauriRuntime()) {
          await tauriBackend.posCancelOrder(req.id, 'Cancelled via POS');
        } else {
          await scaceSdk.orderPlanning.cancelOrderPlanning(req.id, {
            reason: 'Cancelled via POS',
          });
        }
      }
    }

    const refreshed = isTauriRuntime()
      ? await tauriBackend.posGetOrder(req.id)
      : await scaceSdk.orders.getOrder(req.id);
    const refreshedObj = refreshed as Record<string, unknown>;
    const raw =
      (refreshedObj.order as Record<string, unknown> | undefined) ??
      refreshedObj;
    return mapScaceOrderToPreorder(raw);
  },

  recordPreorderPayment: async (
    req: RecordPreorderPaymentRequest & { preorder?: Preorder },
  ): Promise<Preorder> => {
    const amountCents = currencyToCents(req.amount);
    const isManualCode = Boolean(req.paymentCode?.trim());
    const fulfillmentId = req.preorder?.fulfillmentId;

    if (fulfillmentId && !isManualCode && req.tenderMethod !== 'Cash' && req.preorder?.customerPhone) {
      const body = {
        phoneNumber: normalizeKenyaMpesaPhone(req.preorder.customerPhone),
        amountCents,
      };
      if (isTauriRuntime()) {
        await tauriBackend.posInitiateFulfillmentMpesaStk(fulfillmentId, body);
      } else {
        await scaceSdk.fulfillments.initiateFulfillmentMpesaStkPush(fulfillmentId, body as never);
      }
    } else if (fulfillmentId) {
      const body = {
        method: 'CASH' as const,
        amountCents,
        cashTenderedCents: amountCents,
        reference: req.paymentCode?.trim() || null,
        notes: req.note || `${req.tenderMethod} deposit via POS`,
      };
      if (isTauriRuntime()) {
        await tauriBackend.posRecordFulfillmentPayment(fulfillmentId, body);
      } else {
        await scaceSdk.fulfillments.recordCashPayment(fulfillmentId, body as never);
      }
    } else {
      let invoiceId = req.preorder?.invoiceId;
      if (!invoiceId) {
        const invRes = isTauriRuntime()
          ? await tauriBackend.posCreateOrderInvoice(req.preorderId, { status: 'ISSUED' })
          : await scaceSdk.orders.createInvoiceFromOrder(req.preorderId, { status: 'ISSUED' });
        const invResObj = invRes as Record<string, unknown>;
        const inv =
          (invResObj.invoice as Record<string, unknown> | undefined) ??
          invResObj;
        invoiceId = String(inv.id ?? '');
      }
      if (invoiceId) {
        const payBody = {
          method: 'CASH' as const,
          amountCents,
          cashTenderedCents: amountCents,
          reference: req.paymentCode?.trim() || null,
          notes: req.note || `${req.tenderMethod} deposit via POS`,
        };
        if (isTauriRuntime()) {
          await tauriBackend.posRecordInvoicePayment(invoiceId, payBody);
        } else {
          await scaceSdk.invoices.recordCashPayment(invoiceId, payBody as never);
        }
      }
    }

    const refreshed = isTauriRuntime()
      ? await tauriBackend.posGetOrder(req.preorderId)
      : await scaceSdk.orders.getOrder(req.preorderId);
    const refreshedObj = refreshed as Record<string, unknown>;
    const raw =
      (refreshedObj.order as Record<string, unknown> | undefined) ??
      refreshedObj;
    return mapScaceOrderToPreorder(raw);
  },

  sendPreorderToProduction: async (orderId: string, notes?: string): Promise<Preorder> => {
    const body = { autoAssignOperators: true, notes: notes || null };
    if (isTauriRuntime()) {
      await tauriBackend.posScheduleOrderProduction(orderId, body);
    } else {
      await scaceSdk.orderPlanning.schedulePreorderProduction(orderId, body as never);
    }
    const refreshed = isTauriRuntime()
      ? await tauriBackend.posGetOrder(orderId)
      : await scaceSdk.orders.getOrder(orderId);
    const refreshedObj = refreshed as Record<string, unknown>;
    const raw =
      (refreshedObj.order as Record<string, unknown> | undefined) ?? refreshedObj;
    return mapScaceOrderToPreorder(raw);
  },

  completePreorderPickup: async (
    orderId: string,
    fulfillmentId: string,
    notes?: string,
  ): Promise<Preorder> => {
    const body = notes ? { notes } : {};
    if (isTauriRuntime()) {
      await tauriBackend.posConfirmPickupHandoff(fulfillmentId, body);
    } else {
      await scaceSdk.fulfillments.confirmPickupHandoff(fulfillmentId, body as never);
    }
    const refreshed = isTauriRuntime()
      ? await tauriBackend.posGetOrder(orderId)
      : await scaceSdk.orders.getOrder(orderId);
    const refreshedObj = refreshed as Record<string, unknown>;
    const raw =
      (refreshedObj.order as Record<string, unknown> | undefined) ?? refreshedObj;
    return mapScaceOrderToPreorder(raw);
  },

  getFulfillmentPolicySettings: async (): Promise<{
    preorderProductionRouting: 'AUTO_ON_SUBMIT' | 'AUTO_AFTER_DEPOSIT' | 'MANUAL_PUSH';
    requireFullPaymentForPickup: boolean;
  }> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posGetFulfillmentSettings()
      : ((await scaceSdk.fulfillments.getSettings()) as Record<string, unknown>);
    const routing = String(payload.preorderProductionRouting ?? 'AUTO_ON_SUBMIT');
    return {
      preorderProductionRouting:
        routing === 'AUTO_AFTER_DEPOSIT' || routing === 'MANUAL_PUSH'
          ? routing
          : 'AUTO_ON_SUBMIT',
      requireFullPaymentForPickup:
        typeof payload.requireFullPaymentForPickup === 'boolean'
          ? payload.requireFullPaymentForPickup
          : true,
    };
  },

  updateFulfillmentPolicySettings: async (patch: {
    preorderProductionRouting?: 'AUTO_ON_SUBMIT' | 'AUTO_AFTER_DEPOSIT' | 'MANUAL_PUSH';
    requireFullPaymentForPickup?: boolean;
  }): Promise<{
    preorderProductionRouting: 'AUTO_ON_SUBMIT' | 'AUTO_AFTER_DEPOSIT' | 'MANUAL_PUSH';
    requireFullPaymentForPickup: boolean;
  }> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posUpdateFulfillmentSettings(patch)
      : ((await scaceSdk.fulfillments.updateSettings(patch as never)) as Record<
          string,
          unknown
        >);
    const routing = String(payload.preorderProductionRouting ?? 'AUTO_ON_SUBMIT');
    return {
      preorderProductionRouting:
        routing === 'AUTO_AFTER_DEPOSIT' || routing === 'MANUAL_PUSH'
          ? routing
          : 'AUTO_ON_SUBMIT',
      requireFullPaymentForPickup:
        typeof payload.requireFullPaymentForPickup === 'boolean'
          ? payload.requireFullPaymentForPickup
          : true,
    };
  },

  // --- Receipts & Refunds ---
  listReceipts: async (branchName: string, cashierName: string): Promise<Receipt[]> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posListReceipts({ limit: 50 })
      : await scaceSdk.receipts.listReceipts({ limit: 50 });
    return asArray<Record<string, unknown>>(payload, ['receipts', 'items', 'data']).map((r) =>
      mapScaceReceipt(r, branchName, cashierName),
    );
  },

  getReceipt: async (
    receiptId: string,
    branchName: string,
    cashierName: string,
  ): Promise<Receipt> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posGetReceipt(receiptId)
      : await scaceSdk.receipts.getReceipt(receiptId);
    const payloadObj = payload as Record<string, unknown>;
    const raw =
      (payloadObj.receipt as Record<string, unknown> | undefined) ??
      payloadObj;
    return mapScaceReceipt(raw, branchName, cashierName);
  },

  getReceiptHtml: async (receiptId: string): Promise<string> => {
    return isTauriRuntime()
      ? tauriBackend.posGetReceiptHtml(receiptId)
      : scaceSdk.receipts.getReceiptHtml(receiptId);
  },

  getReceiptPdfBytes: async (receiptId: string): Promise<Uint8Array> => {
    if (isTauriRuntime()) {
      const arr = await tauriBackend.posGetReceiptPdf(receiptId);
      return new Uint8Array(arr);
    }
    const bin = await scaceSdk.receipts.getReceiptPdf(receiptId);
    return bin.data;
  },

  refundReceipt: async (
    receiptId: string,
    params: {
      reason?: string;
      managerPin: string;
      refundMethod?: 'ORIGINAL' | 'CASH' | 'MPESA_MANUAL' | 'AIRTEL_MONEY' | 'CARD';
      lines?: ReceiptRefundLineInput[];
    },
    branchName = 'Scace Branch',
    cashierName = 'Cashier',
  ): Promise<Receipt> => {
    const trimmedPin = params?.managerPin?.trim() ?? '';
    if (trimmedPin.length < 4) {
      throw new Error('Manager PIN (4+ digits) is required to authorize a refund.');
    }
    const body = {
      ...(params.reason ? { reason: params.reason } : { reason: 'Customer refund at POS' }),
      managerPin: trimmedPin,
      ...(params.refundMethod ? { refundMethod: params.refundMethod } : {}),
      ...(params.lines && params.lines.length > 0 ? { lines: params.lines } : {}),
    };
    const res = isTauriRuntime()
      ? await tauriBackend.posRefundReceipt(receiptId, body)
      : await scaceSdk.receipts.refundReceipt(receiptId, body);
    const resObj = res as Record<string, unknown>;
    const raw =
      (resObj.receipt as Record<string, unknown> | undefined) ??
      resObj;
    return mapScaceReceipt(raw, branchName, cashierName);
  },

  // --- Work Shifts & Z-Report ---
  getShiftWorkspace: async (
    deviceId?: string,
    locationId?: string,
  ): Promise<ScaceShiftWorkspace> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posGetShiftWorkspace({ deviceId, locationId })
      : await scaceSdk.workShifts.getMyShiftWorkspace();
    return mapScaceShiftWorkspace(payload);
  },

  getCurrentCoordinates: async (): Promise<{ latitude: number; longitude: number } | null> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return null;
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (coords: { latitude: number; longitude: number } | null) => {
        if (!settled) {
          settled = true;
          resolve(coords);
        }
      };
      const timer = setTimeout(() => done(null), 4500);
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            clearTimeout(timer);
            done({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
          },
          () => {
            clearTimeout(timer);
            done(null);
          },
          { enableHighAccuracy: true, timeout: 4000, maximumAge: 30_000 },
        );
      } catch {
        clearTimeout(timer);
        done(null);
      }
    });
  },

  clockInShift: async (params: {
    deviceId?: string;
    deviceCheckInSessionId?: string;
    locationId: string;
    shiftId?: string | null;
    verificationMethod?: 'SELF' | 'KIOSK_PIN' | 'KIOSK_BADGE';
    allowUnscheduledOverride?: boolean;
    latitude?: number;
    longitude?: number;
  }): Promise<ScaceShiftWorkspace> => {
    const resolvedMethod =
      params.verificationMethod ?? (params.deviceCheckInSessionId ? 'KIOSK_PIN' : 'SELF');
    let lat = params.latitude;
    let lng = params.longitude;
    if (lat === undefined || lng === undefined) {
      const gps = await scaceBridge.getCurrentCoordinates();
      if (gps) {
        lat = gps.latitude;
        lng = gps.longitude;
      }
    }
    const body = {
      ...(params.deviceId ? { deviceId: params.deviceId } : {}),
      ...(params.deviceCheckInSessionId
        ? { deviceCheckInSessionId: params.deviceCheckInSessionId }
        : {}),
      ...(params.shiftId ? { shiftId: params.shiftId } : {}),
      locationId: params.locationId,
      verificationMethod: resolvedMethod,
      ...(typeof lat === 'number' && typeof lng === 'number'
        ? { latitude: lat, longitude: lng }
        : {}),
      ...(params.allowUnscheduledOverride ? { allowUnscheduledOverride: true } : {}),
    };
    const payload = isTauriRuntime()
      ? await tauriBackend.posShiftClockIn(body)
      : await scaceSdk.workShifts.clockIn(body as never);
    return scaceBridge
      .getShiftWorkspace(params.deviceId, params.locationId)
      .catch(() => mapScaceShiftWorkspace(payload));
  },

  toggleShiftBreak: async (
    attendanceId: string,
    action: 'START' | 'END',
    notes?: string,
  ): Promise<ScaceShiftWorkspace> => {
    const body = { action, notes };
    const payload = isTauriRuntime()
      ? await tauriBackend.posShiftToggleBreak(attendanceId, body)
      : await scaceSdk.workShifts.toggleBreak(attendanceId, body as never);
    return scaceBridge.getShiftWorkspace().catch(() => mapScaceShiftWorkspace(payload));
  },

  clockOutShift: async (
    attendanceId: string,
    handoverNotes?: string,
    handoverChecklist?: Array<{ id?: string; label: string; done?: boolean; completed?: boolean }>,
  ): Promise<ScaceShiftWorkspace> => {
    const gps = await scaceBridge.getCurrentCoordinates().catch(() => null);
    const formattedChecklist = handoverChecklist?.map((item, idx) => ({
      id: item.id?.trim() || `chk-${idx + 1}`,
      label: item.label,
      done: Boolean(item.done ?? item.completed ?? false),
    }));
    const body = {
      ...(gps ? { latitude: gps.latitude, longitude: gps.longitude } : {}),
      ...(handoverNotes ? { handoverNotes } : {}),
      ...(formattedChecklist && formattedChecklist.length > 0
        ? { handoverChecklist: formattedChecklist }
        : {}),
    };
    const payload = isTauriRuntime()
      ? await tauriBackend.posShiftClockOut(attendanceId, body)
      : await scaceSdk.workShifts.clockOut(attendanceId, body as never);
    return scaceBridge.getShiftWorkspace().catch(() => mapScaceShiftWorkspace(payload));
  },

  getZReportSummary: async (
    context: ScaceDeviceContext,
    receipts: Receipt[],
  ): Promise<ZReportSummary> => {
    let mpesaTotal = 0;
    let cashTotal = 0;
    let cardTotal = 0;
    let refundedCount = 0;
    for (const r of receipts) {
      if (r.status === 'Refunded') {
        refundedCount += 1;
        continue;
      }
      if (r.status === 'Partially Refunded') {
        refundedCount += 1;
      }
      const netRatio =
        r.totalAmount > 0 && r.refundedAmount
          ? Math.max(0, (r.totalAmount - r.refundedAmount) / r.totalAmount)
          : 1;
      if (r.tenders && r.tenders.length > 0) {
        for (const t of r.tenders) {
          const val = t.amount * netRatio;
          if (t.channel === 'CASH') cashTotal += val;
          else if (t.channel === 'CARD') cardTotal += val;
          else mpesaTotal += val;
        }
      } else if (r.tenderMethod.includes('M-Pesa') || r.tenderMethod.includes('Airtel')) {
        mpesaTotal += r.totalAmount * netRatio;
      } else if (r.tenderMethod.includes('Card')) {
        cardTotal += r.totalAmount * netRatio;
      } else {
        cashTotal += r.totalAmount * netRatio;
      }
    }

    try {
      const today = new Date().toISOString().slice(0, 10);
      const report = isTauriRuntime()
        ? await tauriBackend.posGetSalesMpesaReport({
            locationId: context.branch?.id,
            from: `${today}T00:00:00.000Z`,
          })
        : ((await scaceSdk.reports.getSalesMpesaReport({
            locationId: context.branch?.id,
            from: `${today}T00:00:00.000Z`,
            channel: 'POS',
          })) as unknown as Record<string, unknown>);
      const summary = (report.summary as Record<string, unknown> | undefined) ?? report;
      if (summary.cashSalesCents !== undefined || summary.mpesaSalesCents !== undefined) {
        const cashFromReport = centsToCurrency(summary.cashSalesCents ?? 0);
        const mpesaFromReport = centsToCurrency(summary.mpesaSalesCents ?? 0);
        return {
          shiftId: context.checkInSession?.id ?? 'CLOUD-SHIFT',
          branchName: context.branch?.name ?? 'Scace Branch',
          registerName: context.device?.name || context.device?.deviceCode || 'POS Terminal',
          cashierName:
            context.operator?.displayName || context.operator?.name || 'Checked-In Operator',
          openedAt: context.checkInSession?.checkedInAt ?? new Date().toISOString(),
          generatedAt: new Date().toISOString(),
          totalSalesCount:
            Number(summary.paidOrderCount ?? summary.orderCount ?? 0) ||
            receipts.filter((r) => r.status !== 'Refunded').length,
          refundedCount,
          grossSales: roundCurrency(cashFromReport + mpesaFromReport),
          cardTotal: 0,
          mpesaTotal: mpesaFromReport,
          cashTotal: cashFromReport,
          openingFloat: 0,
          expectedDrawerBalance: cashFromReport,
        };
      }
    } catch {
      // Fall back to computed live receipts total if sales-mpesa report endpoint is unavailable
    }

    const grossSales = roundCurrency(mpesaTotal + cashTotal + cardTotal);
    return {
      shiftId: context.checkInSession?.id ?? 'CLOUD-SHIFT',
      branchName: context.branch?.name ?? 'Scace Branch',
      registerName: context.device?.name || context.device?.deviceCode || 'POS Terminal',
      cashierName:
        context.operator?.displayName || context.operator?.name || 'Checked-In Operator',
      openedAt: context.checkInSession?.checkedInAt ?? new Date().toISOString(),
      generatedAt: new Date().toISOString(),
      totalSalesCount: receipts.filter((r) => r.status !== 'Refunded').length,
      refundedCount,
      grossSales,
      cardTotal: roundCurrency(cardTotal),
      mpesaTotal: roundCurrency(mpesaTotal),
      cashTotal: roundCurrency(cashTotal),
      openingFloat: 0,
      expectedDrawerBalance: roundCurrency(cashTotal),
    };
  },

  formatError: (err: unknown): ScaceApiError => normalizeScaceError(err),
};
