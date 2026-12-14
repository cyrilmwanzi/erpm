import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  AddToCartSelection,
  AuthRequest,
  AuthResponse,
  CartItem,
  CartState,
  CheckoutRequest,
  CheckoutResult,
  Customer,
  DeliveryAttachment,
  DeliveryOrder,
  HardwareActionResult,
  HeldOrder,
  MobileUploadSession,
  NewCustomerRequest,
  NewDeliveryAttachmentRequest,
  NewPreorderRequest,
  NewStockRequest,
  Preorder,
  PreorderItem,
  PreorderPayment,
  PrintJob,
  Product,
  Receipt,
  ReceiptItem,
  RecordPreorderPaymentRequest,
  SelectedAddon,
  SerialPortInfoDto,
  ShiftSession,
  StockRequest,
  TerminalSettings,
  UpdatePreorderRequest,
  ZReportSummary,
} from '@/src/types/pos';
import {
  buildCartLineKey,
  isValidPaymentCode,
  normalizePaymentCode,
  roundCurrency,
} from '@/src/lib/utils';
import {
  SEED_CUSTOMERS,
  SEED_DELIVERIES,
  SEED_HELD_ORDERS,
  SEED_PREORDERS,
  SEED_PRODUCTS,
  SEED_RECEIPTS,
  SEED_SETTINGS,
  SEED_SHIFT,
} from './seedData';
import {
  buildDiagnosticsEscposBytes,
  buildDrawerKickBytes,
  buildReceiptEscposBytes,
  buildZReportEscposBytes,
  hasConnectedWebSerialPrinter,
  reconnectWebSerialPrinter,
  writeEscposToWebSerial,
} from './webHardware';

interface CartMetaItem {
  lineKey?: string;
  productId: string;
  sku: string;
  name: string;
  variantId?: string | null;
  variantLabel?: string | null;
  baseUnitPrice?: number;
  addons?: SelectedAddon[];
  unitPrice: number;
  quantity: number;
}

interface CartMetaRecord {
  id: 'active';
  orderNumber: string;
  nextSeq: number;
  customerName: string;
  items: CartMetaItem[];
}

interface ScacePosDbSchema extends DBSchema {
  products: { key: string; value: Product };
  cartMeta: { key: string; value: CartMetaRecord };
  heldOrders: { key: string; value: HeldOrder };
  receipts: { key: string; value: Receipt };
  shift: { key: string; value: ShiftSession & { id: 'current' } };
  settings: { key: string; value: TerminalSettings & { id: 'current' } };
  customers: { key: string; value: Customer };
  stockRequests: { key: string; value: StockRequest };
  deliveryOrders: { key: string; value: DeliveryOrder };
  deliveryAttachments: { key: string; value: DeliveryAttachment };
  preorders: { key: string; value: Preorder };
  printJobs: { key: string; value: PrintJob };
}

let dbPromise: Promise<IDBPDatabase<ScacePosDbSchema>> | null = null;

export async function resetWebDbCacheForTests(): Promise<void> {
  if (dbPromise) {
    const existing = await dbPromise.catch(() => null);
    existing?.close();
    dbPromise = null;
  }
}

async function getDb(): Promise<IDBPDatabase<ScacePosDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<ScacePosDbSchema>('scace-pos-db', 5, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('products')) {
          db.createObjectStore('products', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('cartMeta')) {
          db.createObjectStore('cartMeta', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('heldOrders')) {
          db.createObjectStore('heldOrders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('receipts')) {
          db.createObjectStore('receipts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('shift')) {
          db.createObjectStore('shift', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('customers')) {
          db.createObjectStore('customers', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('stockRequests')) {
          db.createObjectStore('stockRequests', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('deliveryOrders')) {
          db.createObjectStore('deliveryOrders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('deliveryAttachments')) {
          db.createObjectStore('deliveryAttachments', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('preorders')) {
          db.createObjectStore('preorders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('printJobs')) {
          db.createObjectStore('printJobs', { keyPath: 'id' });
        }
      },
    });
  }

  const db = await dbPromise;
  const count = await db.count('products');
  if (count === 0) {
    const tx = db.transaction(
      [
        'products',
        'cartMeta',
        'heldOrders',
        'receipts',
        'shift',
        'settings',
        'customers',
        'deliveryOrders',
        'preorders',
      ],
      'readwrite',
    );
    for (const p of SEED_PRODUCTS) {
      await tx.objectStore('products').put(p);
    }
    await tx.objectStore('cartMeta').put({
      id: 'active',
      orderNumber: '#POS-4082',
      nextSeq: 4083,
      customerName: 'Meridian Logistics',
      items: [
        {
          lineKey: buildCartLineKey('p-01'),
          productId: 'p-01',
          sku: 'SKU-4012',
          name: 'Industrial Barcode Scanner X4',
          variantId: null,
          variantLabel: null,
          baseUnitPrice: 168.5,
          addons: [],
          unitPrice: 168.5,
          quantity: 2,
        },
        {
          lineKey: buildCartLineKey('p-03'),
          productId: 'p-03',
          sku: 'SKU-2218',
          name: 'Thermal Shipping Label Roll (1000ct)',
          variantId: null,
          variantLabel: null,
          baseUnitPrice: 28.4,
          addons: [],
          unitPrice: 28.4,
          quantity: 5,
        },
        {
          lineKey: buildCartLineKey('p-09'),
          productId: 'p-09',
          sku: 'SRV-201',
          name: 'On-Site Scanner Calibration',
          variantId: null,
          variantLabel: null,
          baseUnitPrice: 125.0,
          addons: [],
          unitPrice: 125.0,
          quantity: 1,
        },
      ],
    });
    for (const h of SEED_HELD_ORDERS) {
      await tx.objectStore('heldOrders').put(h);
    }
    for (const r of SEED_RECEIPTS) {
      await tx.objectStore('receipts').put(r);
    }
    for (const c of SEED_CUSTOMERS) {
      await tx.objectStore('customers').put(c);
    }
    for (const del of SEED_DELIVERIES) {
      await tx.objectStore('deliveryOrders').put(del);
    }
    for (const pre of SEED_PREORDERS) {
      await tx.objectStore('preorders').put(pre);
    }
    await tx.objectStore('shift').put({ ...SEED_SHIFT, id: 'current' });
    await tx.objectStore('settings').put({ ...SEED_SETTINGS, id: 'current' });
    await tx.done;
  } else {
    const customerCount = await db.count('customers');
    if (customerCount === 0) {
      const tx = db.transaction('customers', 'readwrite');
      for (const c of SEED_CUSTOMERS) {
        await tx.store.put(c);
      }
      await tx.done;
    }

    const preorderCount = await db.count('preorders');
    if (preorderCount === 0) {
      const tx = db.transaction('preorders', 'readwrite');
      for (const pre of SEED_PREORDERS) {
        await tx.store.put(pre);
      }
      await tx.done;
    }

    const existingDeliveries = await db.getAll('deliveryOrders');
    const existingDeliveryIds = new Set(existingDeliveries.map((d) => d.id));
    for (const del of SEED_DELIVERIES) {
      if (!existingDeliveryIds.has(del.id)) {
        await db.put('deliveryOrders', del);
      }
    }

    const existingProducts = await db.getAll('products');
    const seedMap = new Map(SEED_PRODUCTS.map((s) => [s.id, s]));
    const needsBackfill = existingProducts.some((p) => {
      const seed = seedMap.get(p.id);
      return (
        typeof p.hqStock !== 'number' ||
        typeof p.whStock !== 'number' ||
        (seed?.variants && !p.variants) ||
        (seed?.addons && !p.addons)
      );
    });
    if (needsBackfill) {
      const tx = db.transaction('products', 'readwrite');
      for (const p of existingProducts) {
        const seed = seedMap.get(p.id);
        await tx.store.put({
          ...p,
          hqStock: typeof p.hqStock === 'number' ? p.hqStock : (seed?.hqStock ?? 20),
          whStock: typeof p.whStock === 'number' ? p.whStock : (seed?.whStock ?? 45),
          variants: p.variants ?? seed?.variants,
          addons: p.addons ?? seed?.addons,
          name: seed?.variants ? seed.name : p.name,
        });
      }
      await tx.done;
    }

    const existingSettings = await db.get('settings', 'current');
    if (existingSettings && !existingSettings.receiptBusinessName) {
      await db.put('settings', {
        ...SEED_SETTINGS,
        ...existingSettings,
        id: 'current',
      });
    }
  }
  return db;
}

function corporateDiscountRate(customerName: string, customers: Customer[]): number {
  const found = customers.find((c) => c.name === customerName);
  if (found) {
    return found.priceTier === 'Corporate' || found.priceTier === 'Enterprise' ? 0.05 : 0;
  }
  if (
    customerName === 'Meridian Logistics' ||
    customerName === 'Northstar Retail Group' ||
    customerName === 'Kestrel Freight Systems'
  ) {
    return 0.05;
  }
  return 0;
}

function computeCartState(
  meta: CartMetaRecord,
  settings: TerminalSettings,
  customers: Customer[],
): CartState {
  const items: CartItem[] = meta.items.map((item) => ({
    ...item,
    lineKey:
      item.lineKey ||
      buildCartLineKey(
        item.productId,
        item.variantId,
        item.addons?.map((a) => a.addonId),
      ),
    lineTotal: roundCurrency(item.unitPrice * item.quantity),
  }));
  const itemCount = items.reduce((acc, i) => acc + i.quantity, 0);
  const subtotal = roundCurrency(items.reduce((acc, i) => acc + i.lineTotal, 0));
  const discountRate = corporateDiscountRate(meta.customerName, customers);
  const discountAmount = roundCurrency(subtotal * discountRate);
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxRate = settings.taxRate / 100;
  const taxAmount = roundCurrency(taxable * taxRate);
  const totalDue = roundCurrency(taxable + taxAmount);

  return {
    orderNumber: meta.orderNumber,
    customerName: meta.customerName,
    items,
    itemCount,
    subtotal,
    discountRate,
    discountAmount,
    taxRate,
    taxAmount,
    totalDue,
  };
}

async function recordPrintJob(
  db: IDBPDatabase<ScacePosDbSchema>,
  input: {
    jobType: PrintJob['jobType'];
    targetId: string;
    referenceNumber: string;
    settings: TerminalSettings;
    status: PrintJob['status'];
    lastError: string;
    existingJobId?: string;
  },
): Promise<PrintJob> {
  const nowIso = new Date().toISOString();
  const existing = input.existingJobId
    ? await db.get('printJobs', input.existingJobId)
    : undefined;
  const job: PrintJob = existing
    ? {
        ...existing,
        paperWidth: input.settings.receiptPaperWidth,
        printerType: input.settings.printerType,
        printerTarget: input.settings.printerTarget,
        status: input.status,
        attempts: existing.attempts + 1,
        lastError: input.lastError,
        updatedAt: nowIso,
      }
    : {
        id: `pj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        jobType: input.jobType,
        targetId: input.targetId,
        referenceNumber: input.referenceNumber,
        paperWidth: input.settings.receiptPaperWidth,
        printerType: input.settings.printerType,
        printerTarget: input.settings.printerTarget,
        status: input.status,
        attempts: 1,
        lastError: input.lastError,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
  await db.put('printJobs', job);
  return job;
}

async function dispatchWebHardwarePayload(
  bytes: Uint8Array,
  settings: TerminalSettings,
): Promise<HardwareActionResult> {
  if (hasConnectedWebSerialPrinter()) {
    return writeEscposToWebSerial(bytes);
  }
  if (settings.printerType === 'serial') {
    const recovered = await reconnectWebSerialPrinter(settings.printerBaud || 9600);
    if (recovered.ok) {
      return writeEscposToWebSerial(bytes);
    }
    return {
      ok: false,
      fallbackToBrowser: true,
      message: recovered.message,
    };
  }
  if (settings.printerType === 'tcp') {
    return {
      ok: false,
      fallbackToBrowser: true,
      message: `Network TCP printer (${settings.printerTarget}) requires desktop bridge or Web Serial; opening browser thermal slip.`,
    };
  }
  return {
    ok: true,
    message: `Prepared ${bytes.length} ESC/POS bytes for ${settings.receiptPaperWidth} browser thermal print.`,
  };
}

export const webIndexedDbBackend = {
  async getShiftSession(): Promise<ShiftSession> {
    const db = await getDb();
    const record = await db.get('shift', 'current');
    if (!record) throw new Error('Shift session missing');
    const { id: _id, ...shift } = record;
    return shift;
  },

  async signInTerminal(req: AuthRequest): Promise<AuthResponse> {
    const email = req.email.trim();
    const pin = req.passwordOrPin.trim();
    if (!email || pin.length < 4) {
      throw new Error('Enter a valid operator email/ID and at least a 4-character PIN or password.');
    }

    const parts = req.branchRegister.split('·').map((s) => s.trim());
    const branchName = parts[0] || 'BR-04 Chicago';
    const registerName = parts[1] || 'Register #02';
    const cashierName = email.toLowerCase().includes('elena')
      ? 'Elena Rostova'
      : email
          .split('@')[0]
          .split('.')
          .map((seg) => (seg ? seg[0].toUpperCase() + seg.slice(1) : ''))
          .join(' ');

    const db = await getDb();
    const current = (await db.get('shift', 'current')) ?? { ...SEED_SHIFT, id: 'current' as const };
    const updated = {
      ...current,
      branchName,
      registerName,
      cashierName,
      cashierEmail: email,
      status: 'Open',
    };
    await db.put('shift', updated);

    if (req.keepBound) {
      const settings = await db.get('settings', 'current');
      if (settings) {
        await db.put('settings', {
          ...settings,
          branchLocation: branchName,
          registerNumber: registerName,
        });
      }
    }

    const { id: _id, ...shift } = updated;
    return {
      authenticated: true,
      shift,
      message: 'Shift unlocked and terminal bound.',
    };
  },

  async lockTerminal(): Promise<ShiftSession> {
    const db = await getDb();
    const current = (await db.get('shift', 'current')) ?? { ...SEED_SHIFT, id: 'current' as const };
    const updated = { ...current, status: 'Locked' };
    await db.put('shift', updated);
    const { id: _id, ...shift } = updated;
    return shift;
  },

  async listProducts(): Promise<Product[]> {
    const db = await getDb();
    const items = await db.getAll('products');
    return items.sort((a, b) => a.id.localeCompare(b.id));
  },

  async getCart(): Promise<CartState> {
    const db = await getDb();
    const [meta, settings, customers] = await Promise.all([
      db.get('cartMeta', 'active'),
      db.get('settings', 'current'),
      db.getAll('customers'),
    ]);
    if (!meta || !settings) throw new Error('Cart state not initialized');
    return computeCartState(meta, settings, customers);
  },

  async addToCart(productId: string, selection?: AddToCartSelection): Promise<CartState> {
    const db = await getDb();
    const product = await db.get('products', productId);
    if (!product) throw new Error('Product not found in branch catalog.');
    const [meta, settings, customers] = await Promise.all([
      db.get('cartMeta', 'active'),
      db.get('settings', 'current'),
      db.getAll('customers'),
    ]);
    if (!meta || !settings) throw new Error('Cart state missing');

    const hasVariants = Boolean(product.variants && product.variants.length > 0);
    let selectedVariant = null;
    if (hasVariants && product.variants) {
      if (selection?.variantId) {
        selectedVariant = product.variants.find((v) => v.id === selection.variantId) ?? null;
        if (!selectedVariant) {
          throw new Error(`Variant '${selection.variantId}' not found for ${product.name}.`);
        }
      } else {
        selectedVariant =
          product.variants.find((v) => v.stockCount > 0) ?? product.variants[0];
      }
    }

    const availableAddons = product.addons ?? [];
    const requestedAddonSet = new Set(selection?.addonIds ?? []);
    const selectedAddons: SelectedAddon[] = availableAddons
      .filter((a) => requestedAddonSet.has(a.id))
      .map((a) => ({ addonId: a.id, name: a.name, price: a.price }));

    const variantId = selectedVariant?.id ?? null;
    const lineKey = buildCartLineKey(
      product.id,
      variantId,
      selectedAddons.map((a) => a.addonId),
    );
    const addQty = Math.max(1, Math.round(selection?.quantity ?? 1));

    const existingSameVariantQty = meta.items
      .filter((i) => i.productId === product.id && (i.variantId ?? null) === variantId)
      .reduce((sum, i) => sum + i.quantity, 0);

    const availableStock = selectedVariant ? selectedVariant.stockCount : product.stockCount;
    const stockSku = selectedVariant ? selectedVariant.sku : product.sku;

    if (!product.isService && existingSameVariantQty + addQty > availableStock) {
      throw new Error(`Insufficient stock for ${stockSku} (${availableStock} left).`);
    }

    const baseUnitPrice = selectedVariant ? selectedVariant.unitPrice : product.unitPrice;
    const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0);
    const unitPrice = roundCurrency(baseUnitPrice + addonsTotal);

    const existing = meta.items.find(
      (i) =>
        (i.lineKey || buildCartLineKey(i.productId, i.variantId, i.addons?.map((a) => a.addonId))) ===
        lineKey,
    );

    if (existing) {
      existing.quantity += addQty;
    } else {
      meta.items.push({
        lineKey,
        productId: product.id,
        sku: stockSku,
        name: product.name,
        variantId,
        variantLabel: selectedVariant?.label ?? null,
        baseUnitPrice,
        addons: selectedAddons,
        unitPrice,
        quantity: addQty,
      });
    }
    await db.put('cartMeta', meta);
    return computeCartState(meta, settings, customers);
  },

  async scanBarcode(code: string): Promise<CartState> {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) throw new Error('Empty barcode scan.');
    const products = await this.listProducts();

    for (const product of products) {
      if (product.variants && product.variants.length > 0) {
        const matchedVariant = product.variants.find(
          (v) => v.barcode.toUpperCase() === trimmed || v.sku.toUpperCase() === trimmed,
        );
        if (matchedVariant) {
          return this.addToCart(product.id, { variantId: matchedVariant.id });
        }
      }
    }

    const match = products.find(
      (p) => p.barcode.toUpperCase() === trimmed || p.sku.toUpperCase() === trimmed,
    );
    if (!match) throw new Error(`No product matches barcode or SKU '${code.trim()}'.`);
    return this.addToCart(match.id);
  },

  async updateCartQty(lineKeyOrProductId: string, quantity: number): Promise<CartState> {
    const db = await getDb();
    const [meta, settings, customers] = await Promise.all([
      db.get('cartMeta', 'active'),
      db.get('settings', 'current'),
      db.getAll('customers'),
    ]);
    if (!meta || !settings) throw new Error('Cart state missing');

    const matchesLine = (item: CartMetaItem) => {
      const key =
        item.lineKey ||
        buildCartLineKey(item.productId, item.variantId, item.addons?.map((a) => a.addonId));
      return key === lineKeyOrProductId || item.productId === lineKeyOrProductId;
    };

    const target = meta.items.find(matchesLine);
    if (!target) {
      return computeCartState(meta, settings, customers);
    }

    if (quantity <= 0) {
      const targetKey =
        target.lineKey ||
        buildCartLineKey(target.productId, target.variantId, target.addons?.map((a) => a.addonId));
      meta.items = meta.items.filter((i) => {
        const key =
          i.lineKey ||
          buildCartLineKey(i.productId, i.variantId, i.addons?.map((a) => a.addonId));
        return key !== targetKey;
      });
      await db.put('cartMeta', meta);
      return computeCartState(meta, settings, customers);
    }

    const product = await db.get('products', target.productId);
    if (!product) throw new Error('Product not found.');

    const variant = target.variantId
      ? product.variants?.find((v) => v.id === target.variantId) ?? null
      : null;
    const availableStock = variant ? variant.stockCount : product.stockCount;
    const stockSku = variant ? variant.sku : product.sku;

    const targetKey =
      target.lineKey ||
      buildCartLineKey(target.productId, target.variantId, target.addons?.map((a) => a.addonId));
    const otherLinesQty = meta.items
      .filter((i) => {
        const key =
          i.lineKey ||
          buildCartLineKey(i.productId, i.variantId, i.addons?.map((a) => a.addonId));
        return (
          key !== targetKey &&
          i.productId === target.productId &&
          (i.variantId ?? null) === (target.variantId ?? null)
        );
      })
      .reduce((sum, i) => sum + i.quantity, 0);

    if (!product.isService && otherLinesQty + quantity > availableStock) {
      throw new Error(`Only ${availableStock} units available for ${stockSku}.`);
    }

    target.quantity = quantity;
    await db.put('cartMeta', meta);
    return computeCartState(meta, settings, customers);
  },

  async setCartCustomer(customerName: string): Promise<CartState> {
    const db = await getDb();
    const [meta, settings, customers] = await Promise.all([
      db.get('cartMeta', 'active'),
      db.get('settings', 'current'),
      db.getAll('customers'),
    ]);
    if (!meta || !settings) throw new Error('Cart state missing');
    meta.customerName = customerName;
    await db.put('cartMeta', meta);
    return computeCartState(meta, settings, customers);
  },

  async clearCart(): Promise<CartState> {
    const db = await getDb();
    const [meta, settings, customers] = await Promise.all([
      db.get('cartMeta', 'active'),
      db.get('settings', 'current'),
      db.getAll('customers'),
    ]);
    if (!meta || !settings) throw new Error('Cart state missing');
    meta.items = [];
    await db.put('cartMeta', meta);
    return computeCartState(meta, settings, customers);
  },

  async listHeldOrders(): Promise<HeldOrder[]> {
    const db = await getDb();
    const all = await db.getAll('heldOrders');
    return all.reverse();
  },

  async holdCurrentSale(): Promise<CartState> {
    const db = await getDb();
    const [meta, settings, customers] = await Promise.all([
      db.get('cartMeta', 'active'),
      db.get('settings', 'current'),
      db.getAll('customers'),
    ]);
    if (!meta || !settings) throw new Error('Cart state missing');
    const cart = computeCartState(meta, settings, customers);
    if (cart.items.length === 0) throw new Error('Cannot hold an empty cart.');

    const held: HeldOrder = {
      id: `held-${Date.now()}`,
      orderNumber: cart.orderNumber,
      customerName: cart.customerName,
      parkedAt: 'Just now',
      items: meta.items.map((i) => ({ ...i })),
      totalAmount: cart.totalDue,
    };
    await db.put('heldOrders', held);

    const updatedMeta: CartMetaRecord = {
      id: 'active',
      orderNumber: `#POS-${meta.nextSeq}`,
      nextSeq: meta.nextSeq + 1,
      customerName: 'Walk-in Customer',
      items: [],
    };
    await db.put('cartMeta', updatedMeta);
    return computeCartState(updatedMeta, settings, customers);
  },

  async resumeHeldOrder(heldId: string): Promise<CartState> {
    const db = await getDb();
    const [held, meta, settings, customers] = await Promise.all([
      db.get('heldOrders', heldId),
      db.get('cartMeta', 'active'),
      db.get('settings', 'current'),
      db.getAll('customers'),
    ]);
    if (!held || !meta || !settings) throw new Error('Held order not found.');

    const updatedMeta: CartMetaRecord = {
      ...meta,
      orderNumber: held.orderNumber,
      customerName: held.customerName,
      items: held.items.map((i) => ({ ...i })),
    };
    await db.put('cartMeta', updatedMeta);
    await db.delete('heldOrders', heldId);
    return computeCartState(updatedMeta, settings, customers);
  },

  async discardHeldOrder(heldId: string): Promise<HeldOrder[]> {
    const db = await getDb();
    await db.delete('heldOrders', heldId);
    return this.listHeldOrders();
  },

  async processCheckout(req: CheckoutRequest): Promise<CheckoutResult> {
    const db = await getDb();
    const [meta, settings, shift, customers] = await Promise.all([
      db.get('cartMeta', 'active'),
      db.get('settings', 'current'),
      db.get('shift', 'current'),
      db.getAll('customers'),
    ]);
    if (!meta || !settings || !shift) throw new Error('Terminal state missing');

    const cart = computeCartState(meta, settings, customers);
    if (cart.items.length === 0) {
      throw new Error('Cart is empty. Scan or tap at least one product before charging.');
    }

    const rawPaymentCode = req.paymentCode?.trim() ?? '';
    const paymentCode = rawPaymentCode ? normalizePaymentCode(rawPaymentCode) : '';
    if (paymentCode && !isValidPaymentCode(paymentCode)) {
      throw new Error('Payment code must contain at least 3 digits.');
    }

    let amountTendered = cart.totalDue;
    if (req.tenderMethod === 'Cash') {
      const cash = req.amountTendered ?? 0;
      if (cash + 0.001 < cart.totalDue) {
        throw new Error(`Cash received (Ksh ${cash.toFixed(2)}) is less than total due (Ksh ${cart.totalDue.toFixed(2)}).`);
      }
      amountTendered = roundCurrency(cash);
    } else if (req.tenderMethod === 'M-Pesa STK' || req.tenderMethod === 'Airtel Money') {
      const phone = (req.mpesaPhone ?? '').trim();
      if (!paymentCode && phone.length < 9) {
        throw new Error('Enter a valid customer mobile money phone number or manual payment code (min 3 digits).');
      }
    }

    const changeDue = roundCurrency(Math.max(0, amountTendered - cart.totalDue));
    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const receiptItems: ReceiptItem[] = cart.items.map((i) => ({ ...i }));

    const receipt: Receipt = {
      id: `r-${Date.now()}`,
      receiptNumber: cart.orderNumber,
      createdAt: now.toISOString(),
      timeLabel,
      customerName: cart.customerName,
      itemCount: cart.itemCount,
      items: receiptItems,
      tenderMethod: req.tenderMethod,
      subtotal: cart.subtotal,
      discountAmount: cart.discountAmount,
      taxAmount: cart.taxAmount,
      totalAmount: cart.totalDue,
      amountTendered,
      changeDue,
      mpesaPhone: req.mpesaPhone?.trim() || null,
      paymentCode: paymentCode || null,
      status: 'Paid',
      cashierName: shift.cashierName,
    };

    for (const item of cart.items) {
      const product = await db.get('products', item.productId);
      if (product && !product.isService) {
        if (item.variantId && product.variants && product.variants.length > 0) {
          product.variants = product.variants.map((v) =>
            v.id === item.variantId
              ? { ...v, stockCount: Math.max(0, v.stockCount - item.quantity) }
              : v,
          );
          product.stockCount = product.variants.reduce(
            (sum, v) => sum + Math.max(0, v.stockCount),
            0,
          );
        } else {
          product.stockCount = Math.max(0, product.stockCount - item.quantity);
        }
        await db.put('products', product);
      }
    }

    const matchedCustomer = customers.find((c) => c.name === receipt.customerName);
    if (matchedCustomer) {
      await db.put('customers', {
        ...matchedCustomer,
        lifetimeSpend: roundCurrency(matchedCustomer.lifetimeSpend + receipt.totalAmount),
      });
    }

    await db.put('receipts', receipt);

    const updatedMeta: CartMetaRecord = {
      id: 'active',
      orderNumber: `#POS-${meta.nextSeq}`,
      nextSeq: meta.nextSeq + 1,
      customerName: 'Walk-in Customer',
      items: [],
    };
    await db.put('cartMeta', updatedMeta);

    let printed = false;
    let drawerOpened = false;
    let fallbackToBrowser = false;
    let failedPrintJobId: string | undefined;
    let hardwareMessage = 'Sale recorded in IndexedDB';

    const receiptBytes = buildReceiptEscposBytes(receipt, settings);
    const payload =
      req.tenderMethod === 'Cash' && settings.autoOpenDrawer
        ? new Uint8Array([...receiptBytes, ...buildDrawerKickBytes()])
        : receiptBytes;

    if (settings.autoPrintReceipt) {
      if (hasConnectedWebSerialPrinter() || settings.printerType === 'serial' || settings.printerType === 'tcp') {
        const dispatchRes = await dispatchWebHardwarePayload(payload, settings);
        printed = dispatchRes.ok;
        drawerOpened = dispatchRes.ok && req.tenderMethod === 'Cash' && settings.autoOpenDrawer;
        hardwareMessage = dispatchRes.message;
        if (!dispatchRes.ok) {
          fallbackToBrowser = true;
          const job = await recordPrintJob(db, {
            jobType: 'receipt',
            targetId: receipt.id,
            referenceNumber: receipt.receiptNumber,
            settings,
            status: 'failed',
            lastError: dispatchRes.message,
          });
          failedPrintJobId = job.id;
        }
      } else {
        fallbackToBrowser = true;
        hardwareMessage = `Prepared ${receipt.receiptNumber} (${settings.receiptPaperWidth}) for browser print.`;
      }
    } else if (req.tenderMethod === 'Cash' && settings.autoOpenDrawer && hasConnectedWebSerialPrinter()) {
      const drawerRes = await writeEscposToWebSerial(buildDrawerKickBytes());
      drawerOpened = drawerRes.ok;
      hardwareMessage = drawerRes.message;
    }

    return {
      receipt,
      cart: computeCartState(updatedMeta, settings, customers),
      printed,
      drawerOpened,
      hardwareMessage,
      fallbackToBrowser,
      failedPrintJobId,
    };
  },

  async listReceipts(): Promise<Receipt[]> {
    const db = await getDb();
    const all = await db.getAll('receipts');
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async reprintReceipt(receiptId: string): Promise<HardwareActionResult> {
    const db = await getDb();
    const receipt = await db.get('receipts', receiptId);
    const settings = await db.get('settings', 'current');
    if (!receipt || !settings) throw new Error('Receipt not found.');

    const bytes = buildReceiptEscposBytes(receipt, settings);
    if (hasConnectedWebSerialPrinter() || settings.printerType === 'serial' || settings.printerType === 'tcp') {
      const res = await dispatchWebHardwarePayload(bytes, settings);
      if (!res.ok) {
        const job = await recordPrintJob(db, {
          jobType: 'receipt',
          targetId: receipt.id,
          referenceNumber: receipt.receiptNumber,
          settings,
          status: 'failed',
          lastError: res.message,
        });
        return { ...res, jobId: job.id };
      }
      return res;
    }
    return {
      ok: true,
      fallbackToBrowser: true,
      message: `Prepared ${receipt.receiptNumber} (${settings.receiptPaperWidth}) thermal slip for browser print.`,
    };
  },

  async printReceiptPayload(
    receipt: Receipt,
    draftSettings?: TerminalSettings,
    kickDrawer = false,
  ): Promise<HardwareActionResult> {
    const db = await getDb();
    const settings = draftSettings ?? (await this.getSettings());
    const receiptBytes = buildReceiptEscposBytes(receipt, settings);
    const bytes =
      kickDrawer && settings.autoOpenDrawer
        ? new Uint8Array([...receiptBytes, ...buildDrawerKickBytes()])
        : receiptBytes;

    if (hasConnectedWebSerialPrinter() || settings.printerType === 'serial' || settings.printerType === 'tcp') {
      const res = await dispatchWebHardwarePayload(bytes, settings);
      if (!res.ok) {
        await db.put('receipts', receipt);
        const job = await recordPrintJob(db, {
          jobType: 'receipt',
          targetId: receipt.id,
          referenceNumber: receipt.receiptNumber,
          settings,
          status: 'failed',
          lastError: res.message,
        });
        return { ...res, jobId: job.id };
      }
      return res;
    }

    if (kickDrawer && settings.autoOpenDrawer && hasConnectedWebSerialPrinter()) {
      await writeEscposToWebSerial(buildDrawerKickBytes());
    }

    return {
      ok: true,
      fallbackToBrowser: true,
      message: `Prepared ${receipt.receiptNumber} (${settings.receiptPaperWidth}) thermal slip for browser print.`,
    };
  },

  async refundReceipt(receiptId: string, managerPin?: string): Promise<Receipt> {
    const db = await getDb();
    const settings = await db.get('settings', 'current');
    const receipt = await db.get('receipts', receiptId);
    if (!receipt || !settings) throw new Error('Receipt not found.');

    if (settings.requireManagerPinForRefunds) {
      if ((managerPin ?? '').trim() !== settings.managerPin) {
        throw new Error('Invalid Supervisor PIN. Refund authorization denied.');
      }
    }
    if (receipt.status === 'Refunded') {
      throw new Error('This receipt has already been refunded.');
    }

    const updated: Receipt = { ...receipt, status: 'Refunded' };
    await db.put('receipts', updated);

    for (const item of receipt.items) {
      const product = await db.get('products', item.productId);
      if (product && !product.isService) {
        if (item.variantId && product.variants && product.variants.length > 0) {
          product.variants = product.variants.map((v) =>
            v.id === item.variantId ? { ...v, stockCount: v.stockCount + item.quantity } : v,
          );
          product.stockCount = product.variants.reduce(
            (sum, v) => sum + Math.max(0, v.stockCount),
            0,
          );
        } else {
          product.stockCount += item.quantity;
        }
        await db.put('products', product);
      }
    }
    return updated;
  },

  async getZReport(): Promise<ZReportSummary> {
    const db = await getDb();
    const shift = await db.get('shift', 'current');
    const receipts = await this.listReceipts();
    if (!shift) throw new Error('Shift missing');

    let totalSalesCount = 0;
    let refundedCount = 0;
    let grossSales = 0;
    let cardTotal = 0;
    let mpesaTotal = 0;
    let cashTotal = 0;

    for (const r of receipts) {
      if (r.status === 'Refunded') {
        refundedCount += 1;
        continue;
      }
      totalSalesCount += 1;
      grossSales += r.totalAmount;
      if (r.tenderMethod === 'Card') cardTotal += r.totalAmount;
      else if (r.tenderMethod === 'M-Pesa STK' || r.tenderMethod === 'Airtel Money') mpesaTotal += r.totalAmount;
      else if (r.tenderMethod === 'Cash') cashTotal += r.totalAmount;
    }

    return {
      shiftId: shift.shiftId,
      branchName: shift.branchName,
      registerName: shift.registerName,
      cashierName: shift.cashierName,
      openedAt: shift.openedAt,
      generatedAt: new Date().toLocaleString(),
      totalSalesCount,
      refundedCount,
      grossSales: roundCurrency(grossSales),
      cardTotal: roundCurrency(cardTotal),
      mpesaTotal: roundCurrency(mpesaTotal),
      cashTotal: roundCurrency(cashTotal),
      openingFloat: shift.openingFloat,
      expectedDrawerBalance: roundCurrency(shift.openingFloat + cashTotal),
    };
  },

  async printZReport(): Promise<HardwareActionResult> {
    const [report, settings] = await Promise.all([this.getZReport(), this.getSettings()]);
    return this.printZReportPayload(report, settings);
  },

  async printZReportPayload(
    report: ZReportSummary,
    draftSettings?: TerminalSettings,
  ): Promise<HardwareActionResult> {
    const db = await getDb();
    const settings = draftSettings ?? (await this.getSettings());
    const bytes = buildZReportEscposBytes(report, settings.receiptPaperWidth);
    if (hasConnectedWebSerialPrinter() || settings.printerType === 'serial' || settings.printerType === 'tcp') {
      const res = await dispatchWebHardwarePayload(bytes, settings);
      if (!res.ok) {
        const job = await recordPrintJob(db, {
          jobType: 'z-report',
          targetId: report.shiftId,
          referenceNumber: `Z-${report.shiftId}`,
          settings,
          status: 'failed',
          lastError: res.message,
        });
        return { ...res, jobId: job.id };
      }
      return res;
    }
    return {
      ok: true,
      fallbackToBrowser: true,
      message: 'Shift Z-Report ready for browser thermal print.',
    };
  },

  async listPrintJobs(): Promise<PrintJob[]> {
    const db = await getDb();
    const all = await db.getAll('printJobs');
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async retryPrintJob(jobId: string): Promise<HardwareActionResult> {
    const db = await getDb();
    const job = await db.get('printJobs', jobId);
    if (!job) throw new Error('Print job not found.');
    const settings = await this.getSettings();

    let bytes: Uint8Array;
    if (job.jobType === 'z-report') {
      const report = await this.getZReport();
      bytes = buildZReportEscposBytes(report, settings.receiptPaperWidth);
    } else if (job.jobType === 'diagnostics') {
      bytes = buildDiagnosticsEscposBytes(settings);
    } else {
      const receipt = await db.get('receipts', job.targetId);
      if (!receipt) throw new Error(`Receipt '${job.referenceNumber}' no longer exists.`);
      bytes = buildReceiptEscposBytes(receipt, settings);
    }

    const res = await dispatchWebHardwarePayload(bytes, settings);
    if (res.ok && settings.printerType !== 'browser') {
      await recordPrintJob(db, {
        jobType: job.jobType,
        targetId: job.targetId,
        referenceNumber: job.referenceNumber,
        settings,
        status: 'completed',
        lastError: '',
        existingJobId: job.id,
      });
    } else if (!res.ok) {
      await recordPrintJob(db, {
        jobType: job.jobType,
        targetId: job.targetId,
        referenceNumber: job.referenceNumber,
        settings,
        status: 'failed',
        lastError: res.message,
        existingJobId: job.id,
      });
    }
    return { ...res, jobId: job.id };
  },

  async dismissPrintJob(jobId: string): Promise<PrintJob[]> {
    const db = await getDb();
    await db.delete('printJobs', jobId);
    return this.listPrintJobs();
  },

  async clearCompletedPrintJobs(): Promise<PrintJob[]> {
    const db = await getDb();
    const all = await db.getAll('printJobs');
    for (const job of all) {
      if (job.status === 'completed') {
        await db.delete('printJobs', job.id);
      }
    }
    return this.listPrintJobs();
  },

  async runPrinterDiagnostics(draftSettings?: TerminalSettings): Promise<HardwareActionResult> {
    const db = await getDb();
    const settings = draftSettings ?? (await this.getSettings());
    const bytes = buildDiagnosticsEscposBytes(settings);

    if (hasConnectedWebSerialPrinter() || settings.printerType === 'serial' || settings.printerType === 'tcp') {
      const res = await dispatchWebHardwarePayload(bytes, settings);
      if (!res.ok) {
        const job = await recordPrintJob(db, {
          jobType: 'diagnostics',
          targetId: 'diag-sample',
          referenceNumber: '#POS-TEST',
          settings,
          status: 'failed',
          lastError: res.message,
        });
        return { ...res, jobId: job.id };
      }
      return res;
    }

    return {
      ok: true,
      fallbackToBrowser: true,
      message: `Generated ${bytes.length} diagnostic ESC/POS bytes (${settings.receiptPaperWidth}).`,
    };
  },

  async getSettings(): Promise<TerminalSettings> {
    const db = await getDb();
    const record = await db.get('settings', 'current');
    if (!record) throw new Error('Settings missing');
    const { id: _id, ...settings } = record;
    return { ...SEED_SETTINGS, ...settings };
  },

  async updateSettings(next: TerminalSettings): Promise<TerminalSettings> {
    const db = await getDb();
    await db.put('settings', { ...next, id: 'current' });
    const shift = await db.get('shift', 'current');
    if (shift) {
      await db.put('shift', {
        ...shift,
        branchName: next.branchLocation,
        registerName: next.registerNumber,
      });
    }
    return next;
  },

  async openCashDrawer(): Promise<HardwareActionResult> {
    if (hasConnectedWebSerialPrinter()) {
      return writeEscposToWebSerial(buildDrawerKickBytes());
    }
    return {
      ok: true,
      message: 'Drawer kick pulse simulated in Web mode (connect a Web Serial printer in Settings for physical RJ12 pulse).',
    };
  },

  async listSerialPorts(): Promise<SerialPortInfoDto[]> {
    return [];
  },

  async emitTestBarcode(code: string): Promise<HardwareActionResult> {
    return { ok: true, message: `Scanned barcode ${code}` };
  },

  async listCustomers(): Promise<Customer[]> {
    const db = await getDb();
    const all = await db.getAll('customers');
    const orderMap = new Map(SEED_CUSTOMERS.map((c, idx) => [c.id, idx]));
    return all.sort((a, b) => {
      const ia = orderMap.get(a.id) ?? 999;
      const ib = orderMap.get(b.id) ?? 999;
      if (ia !== ib) return ia - ib;
      return a.accountId.localeCompare(b.accountId);
    });
  },

  async addCustomer(req: NewCustomerRequest): Promise<Customer> {
    const name = req.name.trim();
    if (!name) throw new Error('Customer or company name is required.');
    const db = await getDb();
    const existing = await db.getAll('customers');
    const accId = req.accountId.trim();
    if (existing.some((c) => c.accountId.toLowerCase() === accId.toLowerCase())) {
      throw new Error(`Account ID ${accId} already exists.`);
    }
    const customer: Customer = {
      id: `c-${Date.now()}`,
      accountId: accId,
      name,
      phone: req.phone.trim() || '—',
      email: req.email.trim(),
      accountType: req.accountType.trim(),
      priceTier: req.priceTier.trim(),
      creditLimit: roundCurrency(req.creditLimit || 0),
      lifetimeSpend: 0,
      balanceDue: 0,
      taxId: req.taxId.trim(),
    };
    await db.put('customers', customer);
    return customer;
  },

  async listStockRequests(): Promise<StockRequest[]> {
    const db = await getDb();
    const all = await db.getAll('stockRequests');
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async submitStockRequest(req: NewStockRequest): Promise<StockRequest> {
    if (req.quantity <= 0) {
      throw new Error('Transfer quantity must be greater than zero.');
    }
    const db = await getDb();
    const products = await db.getAll('products');
    const matched = products.find(
      (p) => p.sku === req.sku || p.variants?.some((v) => v.sku === req.sku),
    );
    const stockReq: StockRequest = {
      id: `sr-${Date.now()}`,
      requestId: req.requestId.trim(),
      priority: req.priority,
      sourceWarehouse: req.sourceWarehouse,
      sku: req.sku,
      productName: matched?.name ?? req.sku,
      quantity: req.quantity,
      neededBy: req.neededBy,
      requestedBy: req.requestedBy,
      notes: req.notes,
      status: 'Submitted',
      createdAt: new Date().toISOString(),
    };
    await db.put('stockRequests', stockReq);
    return stockReq;
  },

  async listDeliveries(): Promise<DeliveryOrder[]> {
    const db = await getDb();
    const [orders, attachments] = await Promise.all([
      db.getAll('deliveryOrders'),
      db.getAll('deliveryAttachments'),
    ]);
    const counts = new Map<string, number>();
    for (const att of attachments) {
      counts.set(att.deliveryId, (counts.get(att.deliveryId) ?? 0) + 1);
    }
    return orders
      .map((order) => ({
        ...order,
        attachmentsCount: counts.get(order.id) ?? 0,
      }))
      .sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt) || a.id.localeCompare(b.id));
  },

  async getDeliveryOrder(deliveryId = 'del-1'): Promise<DeliveryOrder> {
    const db = await getDb();
    const [record, attachments] = await Promise.all([
      db.get('deliveryOrders', deliveryId),
      db.getAll('deliveryAttachments'),
    ]);
    if (!record) throw new Error(`Delivery order '${deliveryId}' not found.`);
    const attachmentsCount = attachments.filter((a) => a.deliveryId === record.id).length;
    return { ...record, attachmentsCount };
  },

  async acceptDeliveryQc(order: DeliveryOrder): Promise<DeliveryOrder> {
    const db = await getDb();
    const existing = await db.get('deliveryOrders', order.id);
    if (!existing) {
      throw new Error(`Delivery order '${order.id}' not found.`);
    }
    if (existing.status !== 'Posted to Branch') {
      for (const line of order.lines) {
        if (line.passedQty > 0) {
          const prod = await db.get('products', line.productId);
          if (prod) {
            if (prod.variants && prod.variants.length > 0) {
              const matchedVar =
                prod.variants.find((v) => v.sku === line.sku) ?? prod.variants[0];
              prod.variants = prod.variants.map((v) =>
                v.id === matchedVar.id ? { ...v, stockCount: v.stockCount + line.passedQty } : v,
              );
              prod.stockCount = prod.variants.reduce((sum, v) => sum + Math.max(0, v.stockCount), 0);
              await db.put('products', prod);
            } else {
              await db.put('products', {
                ...prod,
                stockCount: prod.stockCount + line.passedQty,
              });
            }
          }
        }
      }
    }
    const next: DeliveryOrder = {
      ...order,
      status: 'Posted to Branch',
    };
    await db.put('deliveryOrders', next);
    return this.getDeliveryOrder(next.id);
  },

  async flagDeliveryDiscrepancy(order: DeliveryOrder): Promise<DeliveryOrder> {
    const db = await getDb();
    const next: DeliveryOrder = {
      ...order,
      status: 'Discrepancy Flagged',
    };
    await db.put('deliveryOrders', next);
    return this.getDeliveryOrder(next.id);
  },

  async listDeliveryAttachments(deliveryId: string): Promise<DeliveryAttachment[]> {
    const db = await getDb();
    const all = await db.getAll('deliveryAttachments');
    return all
      .filter((a) => a.deliveryId === deliveryId)
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  },

  async addDeliveryAttachment(req: NewDeliveryAttachmentRequest): Promise<DeliveryAttachment> {
    const allowedMime = new Set([
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/webp',
    ]);
    const mime = req.mimeType.trim().toLowerCase();
    if (!allowedMime.has(mime)) {
      throw new Error(`Unsupported file type '${req.mimeType}'. Upload PDF, PNG, JPG, or WebP files.`);
    }
    if (req.sizeBytes <= 0 || req.sizeBytes > 10 * 1024 * 1024) {
      throw new Error('Attachment must be between 1 byte and 10 MB.');
    }
    if (!req.dataUrl.startsWith('data:')) {
      throw new Error('Invalid attachment payload encoding.');
    }

    const db = await getDb();
    const delivery = await db.get('deliveryOrders', req.deliveryId);
    if (!delivery) {
      throw new Error(`Delivery order '${req.deliveryId}' not found.`);
    }

    const sanitizedName =
      req.fileName
        .split(/[/\\]/)
        .pop()
        ?.replace(/[^a-zA-Z0-9._ -]/g, '_')
        .trim()
        .slice(0, 120) || 'delivery-attachment';

    const attachment: DeliveryAttachment = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      deliveryId: req.deliveryId,
      fileName: sanitizedName,
      mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
      sizeBytes: req.sizeBytes,
      dataUrl: req.dataUrl,
      source: req.source || 'web',
      uploadedAt: new Date().toISOString(),
    };
    await db.put('deliveryAttachments', attachment);
    return attachment;
  },

  async deleteDeliveryAttachment(attachmentId: string): Promise<void> {
    const db = await getDb();
    await db.delete('deliveryAttachments', attachmentId);
  },

  async startMobileUploadSession(deliveryId: string): Promise<MobileUploadSession> {
    await this.getDeliveryOrder(deliveryId);
    throw new Error(
      'QR phone upload relay requires the Scace POS desktop app (Rust LAN server). Attach documents directly using the file button in the browser.',
    );
  },

  async stopMobileUploadSession(_token: string): Promise<void> {
    // No-op in browser mode; Tauri desktop stops the Rust LAN upload server.
  },

  async listPreorders(): Promise<Preorder[]> {
    const db = await getDb();
    const all = await db.getAll('preorders');
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createPreorder(req: NewPreorderRequest): Promise<Preorder> {
    const db = await getDb();
    const [customers, existingPreorders, shift] = await Promise.all([
      db.getAll('customers'),
      db.getAll('preorders'),
      db.get('shift', 'current'),
    ]);

    const customerName = req.customerName.trim();
    if (!customerName) {
      throw new Error('Please select a customer for this order.');
    }
    if (!req.items.length) {
      throw new Error('Add at least one item or custom line to the order.');
    }

    const items: PreorderItem[] = req.items.map((item, idx) => {
      const name = item.name.trim();
      if (!name) {
        throw new Error(`Item #${idx + 1} requires a description.`);
      }
      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        throw new Error(`Quantity for "${name}" must be greater than zero.`);
      }
      if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
        throw new Error(`Unit price for "${name}" cannot be negative.`);
      }
      const qty = Math.round(item.quantity);
      const unitPrice = roundCurrency(item.unitPrice);
      return {
        id: `pi-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        productId: item.productId ?? null,
        sku: item.sku.trim() || `CUST-${String(idx + 1).padStart(2, '0')}`,
        name,
        quantity: qty,
        unitPrice,
        customDetails: item.customDetails.trim(),
        lineTotal: roundCurrency(unitPrice * qty),
      };
    });

    const totalAmount = roundCurrency(items.reduce((sum, i) => sum + i.lineTotal, 0));
    const initialDeposit = roundCurrency(req.initialDeposit || 0);
    if (initialDeposit < 0) {
      throw new Error('Initial deposit cannot be negative.');
    }
    if (initialDeposit > totalAmount + 0.001) {
      throw new Error('Initial deposit cannot exceed the order total.');
    }

    const matchedCustomer =
      customers.find((c) => c.id === req.customerId) ??
      customers.find((c) => c.name.toLowerCase() === customerName.toLowerCase());

    let maxSeq = 1041;
    for (const pre of existingPreorders) {
      const m = pre.orderNumber.match(/\d+/);
      if (m) {
        const n = Number.parseInt(m[0], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
    const orderNumber = `#PRE-${maxSeq + 1}`;
    const nowIso = new Date().toISOString();
    const cashierName = shift?.cashierName ?? 'Elena Rostova';

    const rawDepositCode = req.depositPaymentCode?.trim() ?? '';
    const depositPaymentCode = rawDepositCode ? normalizePaymentCode(rawDepositCode) : '';
    if (depositPaymentCode && !isValidPaymentCode(depositPaymentCode)) {
      throw new Error('Payment code must contain at least 3 digits.');
    }

    const payments: PreorderPayment[] = [];
    if (initialDeposit > 0) {
      payments.push({
        id: `pay-${Date.now()}`,
        amount: initialDeposit,
        tenderMethod: req.depositTenderMethod || 'Cash',
        paymentCode: depositPaymentCode || null,
        paidAt: nowIso,
        cashierName,
        note: 'Initial deposit',
      });
    }

    const balanceDue = Math.max(0, roundCurrency(totalAmount - initialDeposit));
    const preorder: Preorder = {
      id: `pre-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orderNumber,
      orderType: req.orderType || 'Custom Order',
      customerId: matchedCustomer?.id ?? req.customerId,
      customerName: matchedCustomer?.name ?? customerName,
      customerPhone: matchedCustomer?.phone ?? '—',
      status: 'Pending',
      dueDate: req.dueDate.trim() || nowIso.slice(0, 10),
      dimensions: req.dimensions.trim(),
      specifications: req.specifications.trim(),
      notes: req.notes.trim(),
      items,
      totalAmount,
      depositPaid: initialDeposit,
      balanceDue,
      payments,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: cashierName,
    };

    await db.put('preorders', preorder);
    return preorder;
  },

  async updatePreorder(req: UpdatePreorderRequest): Promise<Preorder> {
    const db = await getDb();
    const existing = await db.get('preorders', req.id);
    if (!existing) {
      throw new Error(`Preorder '${req.id}' not found.`);
    }
    if (!req.items.length) {
      throw new Error('Order must contain at least one item.');
    }

    const items: PreorderItem[] = req.items.map((item, idx) => {
      const name = item.name.trim();
      if (!name) {
        throw new Error(`Item #${idx + 1} requires a description.`);
      }
      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        throw new Error(`Quantity for "${name}" must be greater than zero.`);
      }
      if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
        throw new Error(`Unit price for "${name}" cannot be negative.`);
      }
      const qty = Math.round(item.quantity);
      const unitPrice = roundCurrency(item.unitPrice);
      return {
        id: `pi-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        productId: item.productId ?? null,
        sku: item.sku.trim() || `CUST-${String(idx + 1).padStart(2, '0')}`,
        name,
        quantity: qty,
        unitPrice,
        customDetails: item.customDetails.trim(),
        lineTotal: roundCurrency(unitPrice * qty),
      };
    });

    const totalAmount = roundCurrency(items.reduce((sum, i) => sum + i.lineTotal, 0));
    if (totalAmount + 0.001 < existing.depositPaid) {
      throw new Error(
        `Updated total (${totalAmount.toFixed(2)}) cannot be less than deposits already collected (${existing.depositPaid.toFixed(2)}).`,
      );
    }

    const updated: Preorder = {
      ...existing,
      orderType: req.orderType || existing.orderType,
      status: req.status || existing.status,
      dueDate: req.dueDate.trim() || existing.dueDate,
      dimensions: req.dimensions.trim(),
      specifications: req.specifications.trim(),
      notes: req.notes.trim(),
      items,
      totalAmount,
      balanceDue: Math.max(0, roundCurrency(totalAmount - existing.depositPaid)),
      updatedAt: new Date().toISOString(),
    };

    await db.put('preorders', updated);
    return updated;
  },

  async recordPreorderPayment(req: RecordPreorderPaymentRequest): Promise<Preorder> {
    const db = await getDb();
    const [existing, shift] = await Promise.all([
      db.get('preorders', req.preorderId),
      db.get('shift', 'current'),
    ]);
    if (!existing) {
      throw new Error(`Preorder '${req.preorderId}' not found.`);
    }
    if (existing.status === 'Cancelled') {
      throw new Error('Cannot record a payment on a cancelled order.');
    }

    const amount = roundCurrency(req.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }
    if (amount > existing.balanceDue + 0.001) {
      throw new Error('Payment amount cannot exceed the remaining balance due.');
    }

    const rawPaymentCode = req.paymentCode?.trim() ?? '';
    const paymentCode = rawPaymentCode ? normalizePaymentCode(rawPaymentCode) : '';
    if (paymentCode && !isValidPaymentCode(paymentCode)) {
      throw new Error('Payment code must contain at least 3 digits.');
    }

    const nowIso = new Date().toISOString();
    const payment: PreorderPayment = {
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amount,
      tenderMethod: req.tenderMethod || 'Cash',
      paymentCode: paymentCode || null,
      paidAt: nowIso,
      cashierName: shift?.cashierName ?? 'Elena Rostova',
      note: req.note.trim() || 'Installment payment',
    };

    const depositPaid = roundCurrency(existing.depositPaid + amount);
    const balanceDue = Math.max(0, roundCurrency(existing.totalAmount - depositPaid));

    const updated: Preorder = {
      ...existing,
      depositPaid,
      balanceDue,
      payments: [...existing.payments, payment],
      updatedAt: nowIso,
    };

    await db.put('preorders', updated);
    return updated;
  },
};
