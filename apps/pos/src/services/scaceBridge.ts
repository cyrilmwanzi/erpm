import { isTauriRuntime, roundCurrency } from '@/src/lib/utils';
import {
  BROWSER_STORAGE_KEYS,
  DEFAULT_SCACE_API_URL,
  ScaceApiError,
  clearBrowserCheckInToken,
  clearBrowserPairing,
  getOrCreateBrowserHardwareId,
  getStoredBrowserApiUrl,
  normalizeScaceError,
  persistBrowserCheckInToken,
  persistBrowserPairing,
  restoreBrowserDeviceAuth,
  scaceSdk,
} from '@/src/services/scaceSdk';
import { tauriBackend } from '@/src/services/tauriBackend';
import type {
  CartItem,
  Customer,
  PosConnectionMode,
  Product,
  ProductAddon,
  ProductVariant,
  Receipt,
  ScaceAddonGroup,
  ScaceAddonOption,
  ScaceCheckInInput,
  ScaceDeviceContext,
  ScaceMpesaSimulatorOutcome,
  ScaceMpesaTransaction,
  ScacePairingInput,
  ScacePendingMpesaCheckout,
  ScaceShiftWorkspace,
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
  if (typeof localStorage === 'undefined') return 'cloud';
  const stored = localStorage.getItem(BROWSER_STORAGE_KEYS.connectionMode);
  return stored === 'demo' ? 'demo' : 'cloud';
}

export function setStoredConnectionMode(mode: PosConnectionMode): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(BROWSER_STORAGE_KEYS.connectionMode, mode);
  }
}

function asArray<T = Record<string, unknown>>(payload: unknown, keys = ['items', 'data', 'records', 'results']): T[] {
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
  const candidates = [
    raw.sellingPriceCents,
    raw.unitPriceCents,
    raw.retailPriceCents,
    raw.priceCents,
    raw.defaultPriceCents,
  ];
  for (const c of candidates) {
    if (c !== undefined && c !== null && Number.isFinite(Number(c))) {
      return Number(c);
    }
  }
  return 0;
}

export function mapScaceAddonGroups(payload: unknown): {
  addonGroups: ScaceAddonGroup[];
  addons: ProductAddon[];
} {
  const rawGroups = asArray<Record<string, unknown>>(payload, ['addonGroups', 'groups', 'items', 'data']);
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

export function mapScaceItemsAndBalancesToProducts(
  itemsPayload: unknown,
  balancesPayload: unknown,
): Product[] {
  const rawItems = asArray<Record<string, unknown>>(itemsPayload, ['items', 'data', 'results']);
  const rawBalances = asArray<Record<string, unknown>>(balancesPayload, ['balances', 'items', 'data']);

  const stockByItemId = new Map<string, number>();
  for (const bal of rawBalances) {
    const itemId = String(bal.itemId ?? (bal.item as Record<string, unknown> | undefined)?.id ?? '');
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

    const parentId = typeof raw.parentItemId === 'string' && raw.parentItemId ? raw.parentItemId : null;
    if (variantKind === 'VARIANT' && parentId) {
      const stockCount = stockByItemId.get(id) ?? 0;
      const unitPrice = centsToCurrency(extractItemPriceCents(raw));
      const attrs = Array.isArray(raw.attributes)
        ? (raw.attributes as Array<Record<string, unknown>>)
            .map((a) => String(a.valueLabel ?? a.valueName ?? a.valueCode ?? a.value ?? ''))
            .filter(Boolean)
            .join(' · ')
        : '';
      const variantLabel = String(raw.variantName ?? (attrs || raw.name || raw.sku || 'Variant'));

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
      });
      variantsByParent.set(parentId, existing);
      if (raw.parentItem && typeof raw.parentItem === 'object') {
        parentMetadata.set(parentId, raw.parentItem as Record<string, unknown>);
      }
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
      variantKind: String(raw.variantKind ?? 'STANDARD'),
    });
  }

  for (const [parentId, variants] of variantsByParent.entries()) {
    const meta = parentMetadata.get(parentId);
    const firstVar = variants[0];
    const totalStock = variants.reduce((sum, v) => sum + v.stockCount, 0);
    const isService = Boolean(meta?.isService) || String(meta?.type ?? '').toUpperCase() === 'SERVICE';
    const categoryName =
      typeof meta?.category === 'string'
        ? meta.category
        : String((meta?.category as Record<string, unknown> | undefined)?.name ?? 'Hardware');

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
      variantKind: 'VARIANT',
      variants,
    });
  }

  return products;
}

export function mapScaceCustomer(raw: Record<string, unknown>): Customer {
  const id = String(raw.id ?? '');
  return {
    id,
    accountId: String(raw.code ?? id),
    name: String(raw.name ?? 'Customer'),
    phone: String(raw.phone ?? ''),
    email: String(raw.email ?? ''),
    accountType: String(raw.type ?? 'RETAIL'),
    priceTier: String(raw.customerSegment ?? 'Retail'),
    creditLimit: centsToCurrency(raw.creditLimitCents ?? 0),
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
  const createdAt = String(raw.createdAt ?? raw.issuedAt ?? new Date().toISOString());
  const dateObj = new Date(createdAt);
  const timeLabel = Number.isNaN(dateObj.getTime())
    ? '--:--'
    : dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const rawLines = asArray<Record<string, unknown>>(
    raw.lines ?? raw.items ?? (raw.snapshot as Record<string, unknown> | undefined)?.lines ?? [],
    ['lines', 'items'],
  );

  const items = rawLines.map((line) => {
    const qty = Number(line.quantity ?? 1);
    const unitPrice = centsToCurrency(line.unitPriceCents ?? line.netUnitPriceCents ?? 0);
    const lineTotal =
      line.lineTotalCents !== undefined
        ? centsToCurrency(line.lineTotalCents)
        : roundCurrency(unitPrice * qty);
    return {
      productId: String(line.itemId ?? line.productId ?? ''),
      sku: String(line.sku ?? line.itemSku ?? ''),
      name: String(line.description ?? line.itemName ?? line.name ?? 'Item'),
      variantLabel: typeof line.variantName === 'string' ? line.variantName : null,
      unitPrice,
      quantity: qty,
      lineTotal,
    };
  });

  const paymentMethodRaw = String(raw.paymentMethod ?? raw.tenderMethod ?? 'CASH').toUpperCase();
  const tenderMethod = paymentMethodRaw === 'MPESA' ? 'M-Pesa STK' : paymentMethodRaw === 'CASH' ? 'Cash' : paymentMethodRaw;

  const subtotal = centsToCurrency(raw.subtotalCents ?? 0);
  const discountAmount = centsToCurrency(raw.discountCents ?? raw.discountAmountCents ?? 0);
  const taxAmount = centsToCurrency(raw.taxCents ?? raw.taxAmountCents ?? 0);
  const totalAmount = centsToCurrency(raw.totalCents ?? raw.amountCents ?? 0);
  const amountTendered =
    raw.cashTenderedCents !== undefined
      ? centsToCurrency(raw.cashTenderedCents)
      : totalAmount;
  const changeDue = centsToCurrency(raw.changeGivenCents ?? 0);

  const customerObj = raw.customer as Record<string, unknown> | undefined;
  const customerName = String(
    raw.customerName ?? customerObj?.name ?? 'Walk-In Customer',
  );
  const cashierObj = raw.cashier as Record<string, unknown> | undefined;
  const cashierName = String(
    raw.cashierName ?? cashierObj?.displayName ?? cashierObj?.name ?? fallbackCashier,
  );

  return {
    id,
    cloudReceiptId: id,
    cloudOrderId: typeof raw.orderId === 'string' ? raw.orderId : null,
    receiptNumber: String(raw.receiptNumber ?? `#${id.slice(0, 8)}`),
    createdAt,
    timeLabel,
    customerName: customerName || fallbackBranchName,
    itemCount: items.reduce((s, l) => s + l.quantity, 0) || Number(raw.itemCount ?? 1),
    items,
    tenderMethod,
    subtotal: subtotal || totalAmount,
    discountAmount,
    taxAmount,
    totalAmount,
    amountTendered,
    changeDue,
    mpesaPhone: typeof raw.mpesaPhoneNumber === 'string' ? raw.mpesaPhoneNumber : null,
    paymentCode: typeof raw.mpesaReceiptNumber === 'string'
      ? raw.mpesaReceiptNumber
      : typeof raw.reference === 'string'
        ? raw.reference
        : null,
    status: String(raw.status ?? 'ISSUED').toUpperCase() === 'VOIDED' ? 'Refunded' : 'Paid',
    cashierName,
  };
}

export function mapScaceShiftWorkspace(raw: unknown): ScaceShiftWorkspace {
  if (!raw || typeof raw !== 'object') {
    return { status: 'OFF_SHIFT' };
  }
  const obj = raw as Record<string, unknown>;
  const activeLog =
    (obj.activeAttendance as Record<string, unknown> | undefined) ??
    (obj.openAttendance as Record<string, unknown> | undefined) ??
    (obj.attendance as Record<string, unknown> | undefined) ??
    obj;
  const shiftObj =
    (obj.activeShift as Record<string, unknown> | undefined) ??
    (obj.shift as Record<string, unknown> | undefined);

  const attendanceId =
    typeof activeLog.id === 'string'
      ? activeLog.id
      : typeof obj.attendanceId === 'string'
        ? obj.attendanceId
        : null;

  const rawStatus = String(
    activeLog.status ?? obj.attendanceStatus ?? (attendanceId ? 'CLOCKED_IN' : 'OFF_SHIFT'),
  ).toUpperCase();

  return {
    attendanceId,
    shiftId: typeof shiftObj?.id === 'string' ? shiftObj.id : typeof obj.shiftId === 'string' ? obj.shiftId : null,
    shiftName:
      typeof shiftObj?.name === 'string'
        ? shiftObj.name
        : typeof obj.shiftName === 'string'
          ? obj.shiftName
          : null,
    status: rawStatus,
    clockedInAt: typeof activeLog.clockInAt === 'string' ? activeLog.clockInAt : typeof activeLog.clockedInAt === 'string' ? activeLog.clockedInAt : null,
    breakStartedAt: typeof activeLog.breakStartedAt === 'string' ? activeLog.breakStartedAt : null,
    scheduledStart: typeof shiftObj?.startTime === 'string' ? shiftObj.startTime : null,
    scheduledEnd: typeof shiftObj?.endTime === 'string' ? shiftObj.endTime : null,
    locationId: typeof activeLog.locationId === 'string' ? activeLog.locationId : null,
  };
}

export function buildScaceQuoteLines(items: CartItem[]) {
  return items.map((item) => ({
    itemId: item.variantId || item.productId,
    quantity: item.quantity,
    packId: null,
    overrideUnitPriceCents: null,
    description: item.variantLabel ? `${item.name} (${item.variantLabel})` : item.name,
    addonSelections:
      item.addonSelections && item.addonSelections.length > 0
        ? item.addonSelections
        : undefined,
  }));
}

export const scaceBridge = {
  initOnMount: () => {
    if (!isTauriRuntime()) {
      restoreBrowserDeviceAuth();
    }
  },

  isPaired: async (): Promise<boolean> => {
    if (isTauriRuntime()) {
      return tauriBackend.posIsPaired();
    }
    restoreBrowserDeviceAuth();
    return Boolean(localStorage.getItem(BROWSER_STORAGE_KEYS.deviceCredential));
  },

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
    localStorage.setItem(BROWSER_STORAGE_KEYS.apiBaseUrl, normalized);
    scaceSdk.setBaseUrl(normalized);
    return normalized;
  },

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

    localStorage.setItem(BROWSER_STORAGE_KEYS.apiBaseUrl, apiBaseUrl);
    scaceSdk.setBaseUrl(apiBaseUrl);
    const res = await scaceSdk.devices.initialize({
      setupCode: input.setupCode?.trim() || undefined,
      setupToken: input.setupToken?.trim() || undefined,
      deviceIdentifier: getOrCreateBrowserHardwareId(),
      name: input.terminalName?.trim() || undefined,
      osVersion: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'Browser',
      appVersion: input.appVersion ?? import.meta.env.VITE_APP_VERSION ?? '4.12.0',
    });

    persistBrowserPairing({
      apiBaseUrl,
      credential: res.credential,
      locationId: res.branch?.id ?? res.device?.locationId ?? null,
    });

    return {
      device: res.device,
      branch: res.branch,
      workCenter: res.workCenter ?? null,
      requireUserCheckIn: res.requireUserCheckIn,
      isUserCheckedIn: false,
    } satisfies ScaceDeviceContext;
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
    const ctx = await scaceSdk.devices.getCurrentContext();
    if (ctx.branch?.id || ctx.device?.locationId) {
      const loc = ctx.branch?.id ?? ctx.device?.locationId ?? undefined;
      if (loc) {
        localStorage.setItem(BROWSER_STORAGE_KEYS.boundLocationId, loc);
        scaceSdk.setBoundLocationId(loc);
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

    const res = await scaceSdk.devices.checkIn({
      pin: input.pin?.trim() || undefined,
      badgeCode: input.badgeCode?.trim() || undefined,
      employeeCode: input.employeeCode?.trim() || undefined,
      staffId: input.staffId?.trim() || undefined,
    });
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

  fetchCatalogAndStock: async (locationId: string, search?: string): Promise<Product[]> => {
    const [itemsPayload, balancesPayload] = await Promise.all([
      isTauriRuntime()
        ? tauriBackend.posListItems({ search, limit: 100, includeTemplates: false })
        : scaceSdk.items.listItems({ status: 'ACTIVE', includeTemplates: false, search, limit: 100 }),
      isTauriRuntime()
        ? tauriBackend.posGetBranchBalances(locationId)
        : scaceSdk.inventory.listBalances({ locationId, limit: 100 }),
    ]);

    return mapScaceItemsAndBalancesToProducts(itemsPayload, balancesPayload);
  },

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
    const payload = isTauriRuntime()
      ? await tauriBackend.posSearchCustomers(search)
      : await scaceSdk.customers.listCustomers({ search, status: 'ACTIVE', limit: 50 });
    return asArray<Record<string, unknown>>(payload, ['customers', 'items', 'data']).map(
      mapScaceCustomer,
    );
  },

  createCustomer: async (input: {
    name: string;
    phone?: string;
    email?: string;
    type?: string;
    customerSegment?: string;
    taxId?: string;
    code?: string;
  }): Promise<Customer> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posCreateCustomer(input)
      : await scaceSdk.customers.createCustomer(input);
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
      : await scaceSdk.pricing.calculateQuote(body);

    const quote = (res.quote as Record<string, unknown> | undefined) ?? res;
    return {
      subtotal: centsToCurrency(quote.subtotalCents ?? quote.netSubtotalCents ?? 0),
      discountAmount: centsToCurrency(quote.discountCents ?? quote.discountTotalCents ?? 0),
      taxAmount: centsToCurrency(quote.taxCents ?? quote.taxTotalCents ?? 0),
      totalDue: centsToCurrency(quote.totalCents ?? quote.grandTotalCents ?? 0),
      currency: String(quote.currency ?? 'KES'),
    };
  },

  checkoutCash: async (params: {
    orderNumber: string;
    locationId: string;
    customerId?: string | null;
    promoCodes?: string[];
    items: CartItem[];
    cashTendered: number;
    branchName: string;
    cashierName: string;
  }): Promise<{ receipt: Receipt }> => {
    const body = {
      orderNumber: params.orderNumber,
      locationId: params.locationId,
      customerId: params.customerId ?? null,
      priceBookId: null,
      promoCodes: params.promoCodes ?? [],
      currency: 'KES',
      taxCents: 0,
      paymentMethod: 'CASH',
      cashTenderedCents: currencyToCents(params.cashTendered),
      lines: buildScaceQuoteLines(params.items),
    };

    try {
      const res = isTauriRuntime()
        ? await tauriBackend.posCheckout(body)
        : await scaceSdk.orders.posCheckout(body);

      const receiptRaw = (res.receipt as Record<string, unknown> | undefined) ?? res;
      return {
        receipt: mapScaceReceipt(receiptRaw, params.branchName, params.cashierName),
      };
    } catch (err) {
      const apiErr = normalizeScaceError(err);
      if (apiErr.statusCode === 409) {
        // Recover committed order/receipt via deterministic orderNumber lookup
        const ordersPayload = isTauriRuntime()
          ? await tauriBackend.posListOrders({ search: params.orderNumber, locationId: params.locationId, limit: 5 })
          : await scaceSdk.orders.listOrders({ search: params.orderNumber, locationId: params.locationId, limit: 5 });
        const matchedOrder = asArray<Record<string, unknown>>(ordersPayload, ['orders', 'items', 'data']).find(
          (o) => String(o.orderNumber ?? '') === params.orderNumber,
        );
        const existingReceiptId =
          asArray<Record<string, unknown>>(matchedOrder?.receipts ?? [], ['receipts'])[0]?.id;
        if (typeof existingReceiptId === 'string') {
          const rec = await scaceBridge.getReceipt(existingReceiptId, params.branchName, params.cashierName);
          return { receipt: rec };
        }
      }
      throw apiErr;
    }
  },

  startMpesaCheckout: async (params: {
    orderNumber: string;
    locationId: string;
    customerId?: string | null;
    promoCodes?: string[];
    items: CartItem[];
    mpesaPhone: string;
    totalDue: number;
  }): Promise<ScacePendingMpesaCheckout> => {
    const normalizedPhone = normalizeKenyaMpesaPhone(params.mpesaPhone);
    const body = {
      orderNumber: params.orderNumber,
      locationId: params.locationId,
      customerId: params.customerId ?? null,
      priceBookId: null,
      promoCodes: params.promoCodes ?? [],
      currency: 'KES',
      taxCents: 0,
      paymentMethod: 'MPESA',
      mpesaPhoneNumber: normalizedPhone,
      lines: buildScaceQuoteLines(params.items),
    };

    const res = isTauriRuntime()
      ? await tauriBackend.posCheckout(body)
      : await scaceSdk.orders.posCheckout(body);

    const order = (res.order as Record<string, unknown> | undefined) ?? {};
    const tx = (res.transaction as Record<string, unknown> | undefined) ?? {};
    const stk = (res.stkResponse as Record<string, unknown> | undefined) ?? {};

    return {
      orderId: String(order.id ?? ''),
      orderNumber: String(order.orderNumber ?? params.orderNumber),
      totalDue: centsToCurrency(order.totalCents ?? currencyToCents(params.totalDue)),
      transaction: {
        id: String(tx.id ?? ''),
        transactionNumber: typeof tx.transactionNumber === 'string' ? tx.transactionNumber : undefined,
        status: String(tx.status ?? 'PENDING'),
        checkoutRequestId: typeof tx.checkoutRequestId === 'string' ? tx.checkoutRequestId : undefined,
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

  resendOrderMpesaStk: async (orderId: string, mpesaPhone?: string) => {
    const body = mpesaPhone ? { mpesaPhoneNumber: normalizeKenyaMpesaPhone(mpesaPhone) } : {};
    return isTauriRuntime()
      ? tauriBackend.posInitiateOrderMpesaStk(orderId, body)
      : scaceSdk.orders.initiateOrderMpesaStkPush(orderId, body);
  },

  cancelOrder: async (orderId: string, reason = 'POS_SWITCH_TO_CASH') => {
    return isTauriRuntime()
      ? tauriBackend.posCancelOrder(orderId, reason)
      : scaceSdk.orders.cancelOrder(orderId, { reason });
  },

  simulateMpesaCallback: async (
    transactionId: string,
    outcome: ScaceMpesaSimulatorOutcome,
  ) => {
    return isTauriRuntime()
      ? tauriBackend.posSimulateMpesaCallback(transactionId, outcome)
      : scaceSdk.mpesa.simulateStkCallback({ transactionId, outcome });
  },

  listReceipts: async (branchName: string, cashierName: string): Promise<Receipt[]> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posListReceipts({ limit: 50 })
      : await scaceSdk.receipts.listReceipts({ limit: 50 });
    return asArray<Record<string, unknown>>(payload, ['receipts', 'items', 'data']).map((r) =>
      mapScaceReceipt(r, branchName, cashierName),
    );
  },

  getReceipt: async (receiptId: string, branchName: string, cashierName: string): Promise<Receipt> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posGetReceipt(receiptId)
      : await scaceSdk.receipts.getReceipt(receiptId);
    const raw = (payload.receipt as Record<string, unknown> | undefined) ?? payload;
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
    return scaceSdk.receipts.getReceiptPdf(receiptId);
  },

  getShiftWorkspace: async (deviceId?: string, locationId?: string): Promise<ScaceShiftWorkspace> => {
    const payload = isTauriRuntime()
      ? await tauriBackend.posGetShiftWorkspace({ deviceId, locationId })
      : await scaceSdk.workShifts.getMyShiftWorkspace({ deviceId, locationId });
    return mapScaceShiftWorkspace(payload);
  },

  clockInShift: async (params: {
    deviceId: string;
    deviceCheckInSessionId?: string;
    locationId: string;
  }): Promise<ScaceShiftWorkspace> => {
    const body = {
      deviceId: params.deviceId,
      deviceCheckInSessionId: params.deviceCheckInSessionId,
      locationId: params.locationId,
      verificationMethod: 'KIOSK_PIN',
    };
    const payload = isTauriRuntime()
      ? await tauriBackend.posShiftClockIn(body)
      : await scaceSdk.workShifts.clockIn(body);
    return mapScaceShiftWorkspace(payload);
  },

  toggleShiftBreak: async (
    attendanceId: string,
    action: 'START' | 'END',
    notes?: string,
  ): Promise<ScaceShiftWorkspace> => {
    const body = { action, notes };
    const payload = isTauriRuntime()
      ? await tauriBackend.posShiftToggleBreak(attendanceId, body)
      : await scaceSdk.workShifts.toggleBreak(attendanceId, body);
    return mapScaceShiftWorkspace(payload);
  },

  clockOutShift: async (
    attendanceId: string,
    handoverNotes?: string,
    handoverChecklist?: Array<{ label: string; completed: boolean }>,
  ): Promise<ScaceShiftWorkspace> => {
    const body = { handoverNotes, handoverChecklist };
    const payload = isTauriRuntime()
      ? await tauriBackend.posShiftClockOut(attendanceId, body)
      : await scaceSdk.workShifts.clockOut(attendanceId, body);
    return mapScaceShiftWorkspace(payload);
  },

  getZReportSummary: async (
    context: ScaceDeviceContext,
    receipts: Receipt[],
  ): Promise<ZReportSummary> => {
    let mpesaTotal = 0;
    let cashTotal = 0;
    let refundedCount = 0;
    for (const r of receipts) {
      if (r.status === 'Refunded') {
        refundedCount += 1;
        continue;
      }
      if (r.tenderMethod.includes('M-Pesa') || r.tenderMethod.includes('Airtel')) {
        mpesaTotal += r.totalAmount;
      } else {
        cashTotal += r.totalAmount;
      }
    }
    const grossSales = roundCurrency(mpesaTotal + cashTotal);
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
      cardTotal: 0,
      mpesaTotal: roundCurrency(mpesaTotal),
      cashTotal: roundCurrency(cashTotal),
      openingFloat: 0,
      expectedDrawerBalance: roundCurrency(cashTotal),
    };
  },

  formatError: (err: unknown): ScaceApiError => normalizeScaceError(err),
};
