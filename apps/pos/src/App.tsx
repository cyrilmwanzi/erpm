import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BranchStockView } from '@/src/components/pos/BranchStockView';
import { CameraScannerDialog } from '@/src/components/pos/CameraScannerDialog';
import { CashTenderDialog } from '@/src/components/pos/CashTenderDialog';
import { CustomersView } from '@/src/components/pos/CustomersView';
import { DeliveriesView } from '@/src/components/pos/DeliveriesView';
import { HeldOrdersView } from '@/src/components/pos/HeldOrdersView';
import { MobileMoneyDialog } from '@/src/components/pos/MobileMoneyDialog';
import { ProductConfigureSheet } from '@/src/components/pos/ProductConfigureSheet';
import { ReceiptCustomizationView } from '@/src/components/pos/ReceiptCustomizationView';
import { ReceiptsView } from '@/src/components/pos/ReceiptsView';
import { SalesRegisterView } from '@/src/components/pos/SalesRegisterView';
import { SettingsView } from '@/src/components/pos/SettingsView';
import { SidebarRail } from '@/src/components/pos/SidebarRail';
import { SignInView } from '@/src/components/pos/SignInView';
import { StockReceivingView } from '@/src/components/pos/StockReceivingView';
import { ThermalReceiptDialog } from '@/src/components/pos/ThermalReceiptDialog';
import { Toaster } from '@/src/components/ui/sonner';
import { useBarcodeScanner } from '@/src/hooks/useBarcodeScanner';
import { capturePosException } from '@/src/lib/sentry';
import {
  buildCartLineKey,
  isConfigurableProduct,
  isTauriRuntime,
  roundCurrency,
} from '@/src/lib/utils';
import { posBackend } from '@/src/services/posBackend';
import {
  buildDeterministicOrderNumber,
  getStoredConnectionMode,
  scaceBridge,
  setStoredConnectionMode,
} from '@/src/services/scaceBridge';
import { DEFAULT_SCACE_API_URL, onScaceSessionExpired } from '@/src/services/scaceSdk';
import { SEED_DELIVERIES, SEED_SETTINGS, SEED_SHIFT } from '@/src/services/seedData';
import { buildReceiptEscposBytes, writeEscposToWebSerial } from '@/src/services/webHardware';
import type {
  AddToCartSelection,
  AuthRequest,
  CartItem,
  CartState,
  Customer,
  DeliveryAttachment,
  DeliveryOrder,
  HeldOrder,
  NewCustomerRequest,
  NewDeliveryAttachmentRequest,
  NewPreorderRequest,
  NewStockRequest,
  PosConnectionMode,
  PosScreen,
  Preorder,
  PrintJob,
  Product,
  Receipt,
  RecordPreorderPaymentRequest,
  ScaceCheckInInput,
  ScaceDeviceContext,
  ScaceMpesaTransaction,
  ScacePairingInput,
  ScacePendingMpesaCheckout,
  ScaceShiftWorkspace,
  SerialPortInfoDto,
  ShiftSession,
  StockRequest,
  TerminalSettings,
  UpdatePreorderRequest,
  ZReportSummary,
} from '@/src/types/pos';

function createEmptyCart(orderNumber = '#POS-4082', customerName = 'Walk-In Customer'): CartState {
  return {
    orderNumber,
    customerName,
    customerId: null,
    customerSegment: null,
    promoCodes: [],
    quoteCurrency: 'KES',
    items: [],
    itemCount: 0,
    subtotal: 0,
    discountRate: 0,
    discountAmount: 0,
    taxRate: 0,
    taxAmount: 0,
    totalDue: 0,
  };
}

function buildShiftFromContext(ctx: ScaceDeviceContext): ShiftSession {
  const operatorName =
    ctx.operator?.displayName || ctx.operator?.name || ctx.operator?.email || 'Operator';
  return {
    shiftId: ctx.checkInSession?.id || 'CLOUD-SHIFT',
    branchName: ctx.branch?.name || 'Scace Branch',
    registerName: ctx.device?.name || ctx.device?.deviceCode || 'POS Terminal',
    cashierName: operatorName,
    cashierEmail: ctx.operator?.email || '',
    openedAt: ctx.checkInSession?.checkedInAt
      ? new Date(ctx.checkInSession.checkedInAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
      : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    openingFloat: 0,
    status: ctx.isUserCheckedIn || !ctx.requireUserCheckIn ? 'Open' : 'Locked',
  };
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [screen, setScreen] = useState<PosScreen>('sign-in');

  // Scace Cloud Integration State
  const [connectionMode, setConnectionMode] = useState<PosConnectionMode>(getStoredConnectionMode());
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(DEFAULT_SCACE_API_URL);
  const [isPaired, setIsPaired] = useState(false);
  const [cloudOnline, setCloudOnline] = useState(true);
  const [deviceContext, setDeviceContext] = useState<ScaceDeviceContext | null>(null);
  const [shiftWorkspace, setShiftWorkspace] = useState<ScaceShiftWorkspace | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);

  const [shift, setShift] = useState<ShiftSession>(SEED_SHIFT);
  const [settings, setSettings] = useState<TerminalSettings>(SEED_SETTINGS);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stockRequests, setStockRequests] = useState<StockRequest[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryOrder[]>(SEED_DELIVERIES);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string>('del-1');
  const [deliveryAttachments, setDeliveryAttachments] = useState<DeliveryAttachment[]>([]);
  const [cart, setCart] = useState<CartState>(() => createEmptyCart());
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [preorders, setPreorders] = useState<Preorder[]>([]);
  const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
  const [serialPorts, setSerialPorts] = useState<SerialPortInfoDto[]>([]);

  const [selectedTender, setSelectedTender] = useState<'Cash' | 'Mobile'>('Cash');
  const [cashDialogOpen, setCashDialogOpen] = useState(false);
  const [mobileDialogOpen, setMobileDialogOpen] = useState(false);
  const [cameraDialogOpen, setCameraDialogOpen] = useState(false);
  const [branchConfigureProduct, setBranchConfigureProduct] = useState<Product | null>(null);

  const [previewReceipt, setPreviewReceipt] = useState<Receipt | null>(null);
  const [previewZReport, setPreviewZReport] = useState<ZReportSummary | null>(null);
  const [previewSettingsOverride, setPreviewSettingsOverride] =
    useState<TerminalSettings | null>(null);
  const [previewFallbackReason, setPreviewFallbackReason] = useState<string | null>(null);

  const quoteSeqRef = useRef(0);

  const refreshPrintJobs = useCallback(async () => {
    const jobs = await posBackend.listPrintJobs();
    setPrintJobs(jobs);
  }, []);

  const hydrateSharedHardwareAndLocalModules = useCallback(async () => {
    const [settingsRes, stockReqRes, deliveriesRes, preordersRes, printJobsRes, portsRes] =
      await Promise.all([
        posBackend.getSettings(),
        posBackend.listStockRequests(),
        posBackend.listDeliveries(),
        posBackend.listPreorders(),
        posBackend.listPrintJobs(),
        posBackend.listSerialPorts(),
      ]);
    setSettings(settingsRes);
    setStockRequests(stockReqRes);
    setDeliveries(deliveriesRes);
    setPreorders(preordersRes);
    setPrintJobs(printJobsRes);
    setSerialPorts(portsRes);
    return settingsRes;
  }, []);

  const hydrateCloudWorkspace = useCallback(async (ctx: ScaceDeviceContext) => {
    const branchId = ctx.branch?.id || ctx.device?.locationId || '';
    const branchName = ctx.branch?.name || 'Scace Branch';
    const cashierName =
      ctx.operator?.displayName || ctx.operator?.name || ctx.operator?.email || 'Cashier';

    setCatalogLoading(true);
    try {
      const [cloudProducts, cloudCustomers, cloudReceipts, workspace] = await Promise.all([
        branchId ? scaceBridge.fetchCatalogAndStock(branchId) : Promise.resolve([]),
        scaceBridge.fetchCustomers().catch(() => [] as Customer[]),
        scaceBridge.listReceipts(branchName, cashierName).catch(() => [] as Receipt[]),
        scaceBridge
          .getShiftWorkspace(ctx.device?.id, branchId || undefined)
          .catch(() => null),
      ]);

      setProducts(cloudProducts);
      setCustomers(cloudCustomers);
      setReceipts(cloudReceipts);
      setShiftWorkspace(workspace);
      setCloudOnline(true);
      setCart((prev) =>
        prev.items.length > 0
          ? prev
          : createEmptyCart(buildDeterministicOrderNumber(), cloudCustomers[0]?.name ?? 'Walk-In Customer'),
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const hydrateDemoAll = useCallback(async () => {
    const [
      shiftRes,
      settingsRes,
      productsRes,
      customersRes,
      stockReqRes,
      deliveriesRes,
      cartRes,
      heldRes,
      receiptsRes,
      preordersRes,
      printJobsRes,
      portsRes,
    ] = await Promise.all([
      posBackend.getShiftSession(),
      posBackend.getSettings(),
      posBackend.listProducts(),
      posBackend.listCustomers(),
      posBackend.listStockRequests(),
      posBackend.listDeliveries(),
      posBackend.getCart(),
      posBackend.listHeldOrders(),
      posBackend.listReceipts(),
      posBackend.listPreorders(),
      posBackend.listPrintJobs(),
      posBackend.listSerialPorts(),
    ]);
    setShift(shiftRes);
    setSettings(settingsRes);
    setProducts(productsRes);
    setCustomers(customersRes);
    setStockRequests(stockReqRes);
    setDeliveries(deliveriesRes);
    setCart(cartRes);
    setHeldOrders(heldRes);
    setReceipts(receiptsRes);
    setPreorders(preordersRes);
    setPrintJobs(printJobsRes);
    setSerialPorts(portsRes);
    setScreen(shiftRes.status === 'Open' ? 'sales' : 'sign-in');
  }, []);

  const hydrateInitial = useCallback(async (mode: PosConnectionMode) => {
    if (mode === 'demo') {
      await hydrateDemoAll();
      return;
    }

    scaceBridge.initOnMount();
    await hydrateSharedHardwareAndLocalModules();
    const [paired, baseUrl] = await Promise.all([
      scaceBridge.isPaired(),
      scaceBridge.getApiBaseUrl(),
    ]);
    setApiBaseUrl(baseUrl);
    setIsPaired(paired);

    if (!paired) {
      setDeviceContext(null);
      setScreen('sign-in');
      return;
    }

    try {
      const ctx = await scaceBridge.getDeviceContext();
      setCloudOnline(true);
      setDeviceContext(ctx);
      setShift(buildShiftFromContext(ctx));

      if (ctx.isUserCheckedIn || !ctx.requireUserCheckIn) {
        await hydrateCloudWorkspace(ctx);
        setScreen('sales');
      } else {
        setScreen('sign-in');
      }
    } catch (err) {
      const apiErr = scaceBridge.formatError(err);
      if (apiErr.statusCode === 401) {
        await scaceBridge.unpairDevice();
        setIsPaired(false);
        setDeviceContext(null);
        setScreen('sign-in');
      } else if (apiErr.statusCode === 0) {
        setCloudOnline(false);
        setScreen('sign-in');
      } else {
        setScreen('sign-in');
      }
    }
  }, [hydrateCloudWorkspace, hydrateDemoAll, hydrateSharedHardwareAndLocalModules]);

  useEffect(() => {
    onScaceSessionExpired((err) => {
      if (connectionMode !== 'cloud') return;
      if (err.statusCode === 401 || err.code === 'DEVICE_CHECKIN_REQUIRED') {
        setDeviceContext((prev) => (prev ? { ...prev, isUserCheckedIn: false, operator: null } : null));
        setScreen('sign-in');
        toast.info('Operator session expired. Enter your cashier PIN to resume.');
      }
    });
    return () => onScaceSessionExpired(null);
  }, [connectionMode]);

  useEffect(() => {
    hydrateInitial(connectionMode)
      .catch((err) => {
        capturePosException(err, { area: 'terminal-init' });
        toast.error(err instanceof Error ? err.message : 'Failed to initialize terminal');
      })
      .finally(() => setLoading(false));
  }, [connectionMode, hydrateInitial]);

  useEffect(() => {
    posBackend
      .listDeliveryAttachments(selectedDeliveryId)
      .then(setDeliveryAttachments)
      .catch(() => undefined);
  }, [selectedDeliveryId]);

  const recalculateCloudCart = useCallback(
    async (
      nextItems: CartItem[],
      customer: { id?: string | null; name: string; segment?: string | null },
      promoCodes: string[],
    ) => {
      const itemCount = nextItems.reduce((sum, i) => sum + i.quantity, 0);
      const localSubtotal = roundCurrency(nextItems.reduce((sum, i) => sum + i.lineTotal, 0));

      const baseCart: CartState = {
        orderNumber:
          cart.items.length > 0 && cart.orderNumber.startsWith('POS-')
            ? cart.orderNumber
            : buildDeterministicOrderNumber(),
        customerName: customer.name,
        customerId: customer.id ?? null,
        customerSegment: customer.segment ?? null,
        promoCodes,
        quoteCurrency: 'KES',
        items: nextItems,
        itemCount,
        subtotal: localSubtotal,
        discountRate: 0,
        discountAmount: 0,
        taxRate: 0,
        taxAmount: 0,
        totalDue: localSubtotal,
      };
      setCart(baseCart);

      if (nextItems.length === 0) {
        return;
      }

      const seq = ++quoteSeqRef.current;
      setQuoteLoading(true);
      try {
        const quoted = await scaceBridge.quoteCart({
          items: nextItems,
          customerSegment: customer.segment ?? null,
          promoCodes,
        });
        if (quoteSeqRef.current !== seq) return;
        setCloudOnline(true);
        setCart((prev) => ({
          ...prev,
          subtotal: quoted.subtotal || prev.subtotal,
          discountAmount: quoted.discountAmount,
          taxAmount: quoted.taxAmount,
          totalDue: quoted.totalDue || prev.totalDue,
          quoteCurrency: quoted.currency,
        }));
      } catch (err) {
        const apiErr = scaceBridge.formatError(err);
        if (apiErr.statusCode === 0) {
          setCloudOnline(false);
        }
      } finally {
        if (quoteSeqRef.current === seq) {
          setQuoteLoading(false);
        }
      }
    },
    [cart.items.length, cart.orderNumber],
  );

  const handleAddToCartCloud = useCallback(
    async (productId: string, selection?: AddToCartSelection) => {
      const product = products.find((p) => p.id === productId);
      if (!product) {
        throw new Error('Product not found in branch catalog.');
      }

      const chosenVariant =
        (selection?.variantId && product.variants?.find((v) => v.id === selection.variantId)) ||
        product.variants?.[0] ||
        null;

      const resolvedItemId = chosenVariant ? chosenVariant.id : product.id;
      const availableStock = product.isService
        ? 999
        : chosenVariant
          ? chosenVariant.stockCount
          : product.stockCount;

      const requestedQty = Math.max(1, selection?.quantity ?? 1);
      const currentAllocatedForItem = cart.items
        .filter((i) => (i.variantId || i.productId) === resolvedItemId)
        .reduce((sum, i) => sum + i.quantity, 0);

      if (!product.isService && currentAllocatedForItem + requestedQty > availableStock) {
        throw new Error(`Only ${availableStock} units available at this branch.`);
      }

      const addonIds = selection?.addonIds ?? [];
      const selectedAddonObjs = (product.addons ?? [])
        .filter((a) => addonIds.includes(a.id))
        .map((a) => ({
          addonId: a.id,
          addonGroupId: a.addonGroupId,
          name: a.name,
          price: a.price,
        }));
      const basePrice = chosenVariant ? chosenVariant.unitPrice : product.unitPrice;
      const addonsTotal = selectedAddonObjs.reduce((s, a) => s + a.price, 0);
      const unitPrice = roundCurrency(basePrice + addonsTotal);
      const lineKey = buildCartLineKey(product.id, chosenVariant?.id, addonIds);

      const existingIdx = cart.items.findIndex((i) => (i.lineKey || i.productId) === lineKey);
      let nextItems: CartItem[];
      if (existingIdx >= 0) {
        nextItems = cart.items.map((item, idx) =>
          idx === existingIdx
            ? {
                ...item,
                quantity: item.quantity + requestedQty,
                lineTotal: roundCurrency((item.quantity + requestedQty) * item.unitPrice),
              }
            : item,
        );
      } else {
        nextItems = [
          ...cart.items,
          {
            lineKey,
            productId: product.id,
            sku: chosenVariant?.sku || product.sku,
            name: product.name,
            variantId: chosenVariant?.id ?? null,
            variantLabel: chosenVariant?.label ?? null,
            baseUnitPrice: basePrice,
            addons: selectedAddonObjs,
            addonSelections: selection?.addonSelections,
            unitPrice,
            quantity: requestedQty,
            lineTotal: roundCurrency(unitPrice * requestedQty),
          },
        ];
      }

      await recalculateCloudCart(
        nextItems,
        {
          id: cart.customerId,
          name: cart.customerName,
          segment: cart.customerSegment,
        },
        cart.promoCodes ?? [],
      );
    },
    [cart, products, recalculateCloudCart],
  );

  const handleScanBarcode = useCallback(
    async (code: string, source = 'scanner') => {
      try {
        if (connectionMode === 'cloud') {
          const lowered = code.trim().toLowerCase();
          let matchedProduct: Product | undefined;
          let matchedVariantId: string | undefined;

          for (const p of products) {
            if (p.barcode.toLowerCase() === lowered || p.sku.toLowerCase() === lowered) {
              matchedProduct = p;
              break;
            }
            const variantHit = p.variants?.find(
              (v) => v.barcode.toLowerCase() === lowered || v.sku.toLowerCase() === lowered,
            );
            if (variantHit) {
              matchedProduct = p;
              matchedVariantId = variantHit.id;
              break;
            }
          }

          if (!matchedProduct) {
            throw new Error(`No active branch item matched barcode ${code}.`);
          }
          await handleAddToCartCloud(matchedProduct.id, {
            variantId: matchedVariantId,
            quantity: 1,
          });
          toast.success(`Scanned ${code} (${source})`);
          return;
        }

        const updatedCart = await posBackend.scanBarcode(code);
        setCart(updatedCart);
        toast.success(`Scanned ${code} (${source})`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Unknown barcode ${code}`);
      }
    },
    [connectionMode, handleAddToCartCloud, products],
  );

  useBarcodeScanner(screen === 'sales', handleScanBarcode);

  // Auth & Pairing handlers
  const handlePairTerminal = async (input: ScacePairingInput) => {
    const ctx = await scaceBridge.initializeDevice(input);
    setApiBaseUrl(input.apiBaseUrl?.trim() || DEFAULT_SCACE_API_URL);
    setIsPaired(true);
    setCloudOnline(true);
    setDeviceContext(ctx);
    setShift(buildShiftFromContext(ctx));
    toast.success(`Paired terminal to ${ctx.branch?.name ?? 'Scace Cloud'}`);

    if (!ctx.requireUserCheckIn) {
      await hydrateCloudWorkspace(ctx);
      setScreen('sales');
    }
  };

  const handleOperatorCheckIn = async (input: ScaceCheckInInput) => {
    const ctx = await scaceBridge.operatorCheckIn(input);
    setCloudOnline(true);
    setDeviceContext(ctx);
    setShift(buildShiftFromContext(ctx));
    await hydrateCloudWorkspace(ctx);
    setScreen('sales');
    toast.success(`Checked in as ${ctx.operator?.displayName || ctx.operator?.name || 'Cashier'}`);
  };

  const handleUnpairTerminal = async () => {
    await scaceBridge.unpairDevice();
    setIsPaired(false);
    setDeviceContext(null);
    setShiftWorkspace(null);
    setScreen('sign-in');
    toast.info('Terminal unpaired from Scace Cloud');
  };

  const handleSwitchConnectionMode = async (nextMode: PosConnectionMode) => {
    setStoredConnectionMode(nextMode);
    setConnectionMode(nextMode);
    setLoading(true);
    try {
      await hydrateInitial(nextMode);
      toast.info(
        nextMode === 'cloud'
          ? 'Switched to Scace Cloud mode (api.scace.io)'
          : 'Switched to Local Demo mode',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (req: AuthRequest) => {
    const res = await posBackend.signInTerminal(req);
    setShift(res.shift);
    const updatedSettings = await posBackend.getSettings();
    setSettings(updatedSettings);
    setScreen('sales');
    toast.success(`Shift opened for ${res.shift.cashierName}`);
  };

  const handleLockTerminal = async () => {
    if (connectionMode === 'cloud') {
      await scaceBridge.operatorCheckOut('LOCK_TERMINAL').catch(() => undefined);
      setDeviceContext((prev) => (prev ? { ...prev, isUserCheckedIn: false, operator: null } : null));
      setScreen('sign-in');
      toast.info('Operator checked out · Terminal locked');
      return;
    }

    const locked = await posBackend.lockTerminal();
    setShift(locked);
    setScreen('sign-in');
    toast.info('Terminal locked');
  };

  const handleAddToCart = async (productId: string, selection?: AddToCartSelection) => {
    try {
      if (connectionMode === 'cloud') {
        await handleAddToCartCloud(productId, selection);
        return;
      }
      const updated = await posBackend.addToCart(productId, selection);
      setCart(updated);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add item');
    }
  };

  const handleAddFromBranchStock = async (productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (product && isConfigurableProduct(product)) {
      setBranchConfigureProduct(product);
      return;
    }
    try {
      await handleAddToCart(productId);
      setScreen('sales');
      toast.success('Added item to active sale');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add item');
    }
  };

  const handleUpdateQty = async (lineKeyOrProductId: string, quantity: number) => {
    try {
      if (connectionMode === 'cloud') {
        let nextItems: CartItem[];
        if (quantity <= 0) {
          nextItems = cart.items.filter((i) => (i.lineKey || i.productId) !== lineKeyOrProductId);
        } else {
          const targetLine = cart.items.find(
            (i) => (i.lineKey || i.productId) === lineKeyOrProductId,
          );
          if (!targetLine) return;
          const product = products.find((p) => p.id === targetLine.productId);
          const resolvedId = targetLine.variantId || targetLine.productId;
          const maxStock = product
            ? product.isService
              ? 999
              : targetLine.variantId
                ? (product.variants?.find((v) => v.id === targetLine.variantId)?.stockCount ??
                    product.stockCount)
                : product.stockCount
            : 999;

          const otherLinesQty = cart.items
            .filter(
              (i) =>
                (i.lineKey || i.productId) !== lineKeyOrProductId &&
                (i.variantId || i.productId) === resolvedId,
            )
            .reduce((sum, i) => sum + i.quantity, 0);

          if (product && !product.isService && otherLinesQty + quantity > maxStock) {
            throw new Error(`Only ${maxStock} units available at this branch.`);
          }

          nextItems = cart.items.map((i) =>
            (i.lineKey || i.productId) === lineKeyOrProductId
              ? { ...i, quantity, lineTotal: roundCurrency(quantity * i.unitPrice) }
              : i,
          );
        }
        await recalculateCloudCart(
          nextItems,
          { id: cart.customerId, name: cart.customerName, segment: cart.customerSegment },
          cart.promoCodes ?? [],
        );
        return;
      }

      const updated = await posBackend.updateCartQty(lineKeyOrProductId, quantity);
      setCart(updated);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update quantity');
    }
  };

  const handleSelectCustomer = async (customerName: string) => {
    if (connectionMode === 'cloud') {
      const cust = customers.find((c) => c.name === customerName);
      await recalculateCloudCart(
        cart.items,
        {
          id: cust?.id ?? null,
          name: customerName,
          segment: cust?.priceTier ?? null,
        },
        cart.promoCodes ?? [],
      );
      return;
    }
    const updated = await posBackend.setCartCustomer(customerName);
    setCart(updated);
  };

  const handleAttachCustomerToCart = async (customerName: string) => {
    await handleSelectCustomer(customerName);
    setScreen('sales');
    toast.success(`Attached ${customerName} to active sale`);
  };

  const handleAddCustomer = async (req: NewCustomerRequest) => {
    if (connectionMode === 'cloud') {
      const created = await scaceBridge.createCustomer({
        name: req.name,
        phone: req.phone || undefined,
        email: req.email || undefined,
        type: req.accountType?.toUpperCase(),
        customerSegment: req.priceTier,
        taxId: req.taxId || undefined,
        code: req.accountId || undefined,
      });
      const updatedList = await scaceBridge.fetchCustomers();
      setCustomers(updatedList);
      toast.success(`Customer ${created.name} saved to Scace Cloud`);
      return;
    }

    const created = await posBackend.addCustomer(req);
    const updatedList = await posBackend.listCustomers();
    setCustomers(updatedList);
    toast.success(`Customer ${created.name} (${created.accountId}) saved`);
  };

  const handleQuickCreateCustomer = async (input: { name: string; phone?: string }) => {
    const created = await scaceBridge.createCustomer({
      name: input.name,
      phone: input.phone,
      type: 'RETAIL',
      customerSegment: 'RETAIL',
    });
    setCustomers((prev) => [created, ...prev]);
    await recalculateCloudCart(
      cart.items,
      { id: created.id, name: created.name, segment: created.priceTier },
      cart.promoCodes ?? [],
    );
    toast.success(`Added and attached ${created.name}`);
  };

  const handleApplyPromoCode = async (promoCode: string) => {
    const existing = cart.promoCodes ?? [];
    if (existing.includes(promoCode)) return;
    await recalculateCloudCart(
      cart.items,
      { id: cart.customerId, name: cart.customerName, segment: cart.customerSegment },
      [...existing, promoCode],
    );
    toast.success(`Applied promo code ${promoCode}`);
  };

  const handleRemovePromoCode = async (promoCode: string) => {
    const nextCodes = (cart.promoCodes ?? []).filter((c) => c !== promoCode);
    await recalculateCloudCart(
      cart.items,
      { id: cart.customerId, name: cart.customerName, segment: cart.customerSegment },
      nextCodes,
    );
  };

  const handleSubmitStockRequest = async (req: NewStockRequest) => {
    const created = await posBackend.submitStockRequest(req);
    const updatedList = await posBackend.listStockRequests();
    setStockRequests(updatedList);
    toast.success(`Stock request ${created.requestId} submitted to ${created.sourceWarehouse}`);
  };

  const handleInspectDelivery = (deliveryId: string) => {
    setSelectedDeliveryId(deliveryId);
    setScreen('stock-receiving');
  };

  const handleAcceptDeliveryQc = async (order: DeliveryOrder) => {
    const updatedOrder = await posBackend.acceptDeliveryQc(order);
    const [updatedDeliveries, updatedProducts] = await Promise.all([
      posBackend.listDeliveries(),
      connectionMode === 'demo' ? posBackend.listProducts() : Promise.resolve(products),
    ]);
    setDeliveries(updatedDeliveries);
    setProducts(updatedProducts);
    toast.success(`${updatedOrder.poNumber} accepted and posted to ${shift.branchName}`);
  };

  const handleFlagDeliveryDiscrepancy = async (order: DeliveryOrder) => {
    const updatedOrder = await posBackend.flagDeliveryDiscrepancy(order);
    const updatedDeliveries = await posBackend.listDeliveries();
    setDeliveries(updatedDeliveries);
    toast.warning(`Discrepancy flagged on ${updatedOrder.poNumber}`);
  };

  const handleAddDeliveryAttachment = async (req: NewDeliveryAttachmentRequest) => {
    const created = await posBackend.addDeliveryAttachment(req);
    const [updatedAttachments, updatedDeliveries] = await Promise.all([
      posBackend.listDeliveryAttachments(req.deliveryId),
      posBackend.listDeliveries(),
    ]);
    setDeliveryAttachments(updatedAttachments);
    setDeliveries(updatedDeliveries);
    toast.success(`Attached ${created.fileName}`);
  };

  const handleDeleteDeliveryAttachment = async (attachmentId: string) => {
    await posBackend.deleteDeliveryAttachment(attachmentId);
    const [updatedAttachments, updatedDeliveries] = await Promise.all([
      posBackend.listDeliveryAttachments(selectedDeliveryId),
      posBackend.listDeliveries(),
    ]);
    setDeliveryAttachments(updatedAttachments);
    setDeliveries(updatedDeliveries);
    toast.info('Attachment removed');
  };

  const handleMobileAttachmentReceived = useCallback(
    async (attachment: DeliveryAttachment, alreadyPersisted: boolean) => {
      if (!alreadyPersisted) {
        await posBackend.addDeliveryAttachment({
          deliveryId: attachment.deliveryId,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
          dataUrl: attachment.dataUrl,
          source: 'android-qr',
        });
      }
      const [updatedAttachments, updatedDeliveries] = await Promise.all([
        posBackend.listDeliveryAttachments(attachment.deliveryId),
        posBackend.listDeliveries(),
      ]);
      setDeliveryAttachments(updatedAttachments);
      setDeliveries(updatedDeliveries);
      toast.success(`Received ${attachment.fileName} from Android phone`);
    },
    [],
  );

  const handleClearCart = async () => {
    if (connectionMode === 'cloud') {
      setCart(createEmptyCart(buildDeterministicOrderNumber(), customers[0]?.name ?? 'Walk-In Customer'));
      toast.info('Cart cleared');
      return;
    }
    const updated = await posBackend.clearCart();
    setCart(updated);
    toast.info('Cart cleared');
  };

  const handleHoldSale = async () => {
    try {
      if (connectionMode === 'cloud') {
        if (cart.items.length === 0) return;
        const parked: HeldOrder = {
          id: `held-${Date.now()}`,
          orderNumber: cart.orderNumber,
          customerName: cart.customerName,
          parkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          items: cart.items.map((i) => ({ ...i })),
          totalAmount: cart.totalDue,
        };
        setHeldOrders((prev) => [parked, ...prev]);
        setCart(createEmptyCart(buildDeterministicOrderNumber(), customers[0]?.name ?? 'Walk-In Customer'));
        toast.success('Sale parked in Held Orders');
        return;
      }

      const updatedCart = await posBackend.holdCurrentSale();
      const updatedHeld = await posBackend.listHeldOrders();
      setCart(updatedCart);
      setHeldOrders(updatedHeld);
      toast.success('Sale parked in Held Orders');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to hold sale');
    }
  };

  const handleResumeHeldOrder = async (heldId: string) => {
    if (connectionMode === 'cloud') {
      const target = heldOrders.find((h) => h.id === heldId);
      if (!target) return;
      const resumedItems: CartItem[] = target.items.map((i) => ({
        ...i,
        lineTotal: roundCurrency(i.unitPrice * i.quantity),
      }));
      const cust = customers.find((c) => c.name === target.customerName);
      setHeldOrders((prev) => prev.filter((h) => h.id !== heldId));
      await recalculateCloudCart(
        resumedItems,
        { id: cust?.id ?? null, name: target.customerName, segment: cust?.priceTier ?? null },
        [],
      );
      setScreen('sales');
      toast.success(`Resumed ${target.orderNumber}`);
      return;
    }

    const updatedCart = await posBackend.resumeHeldOrder(heldId);
    const updatedHeld = await posBackend.listHeldOrders();
    setCart(updatedCart);
    setHeldOrders(updatedHeld);
    setScreen('sales');
    toast.success(`Resumed ${updatedCart.orderNumber}`);
  };

  const handleDiscardHeldOrder = async (heldId: string) => {
    if (connectionMode === 'cloud') {
      setHeldOrders((prev) => prev.filter((h) => h.id !== heldId));
      toast.info('Held order discarded');
      return;
    }
    const updatedHeld = await posBackend.discardHeldOrder(heldId);
    setHeldOrders(updatedHeld);
    toast.info('Held order discarded');
  };

  const dispatchReceiptThermalOutput = useCallback(
    async (receipt: Receipt) => {
      if (!settings.autoPrintReceipt) {
        return;
      }
      if (!isTauriRuntime() && settings.printerType === 'serial') {
        const bytes = buildReceiptEscposBytes(receipt, settings);
        const hwRes = await writeEscposToWebSerial(bytes);
        if (hwRes.ok) {
          toast.success(hwRes.message);
          return;
        }
        setPreviewFallbackReason(hwRes.message);
      } else {
        setPreviewFallbackReason(null);
      }
      setPreviewZReport(null);
      setPreviewSettingsOverride(null);
      setPreviewReceipt(receipt);
    },
    [settings],
  );

  const finalizeCloudReceipt = useCallback(
    async (receipt: Receipt) => {
      setReceipts((prev) => [receipt, ...prev.filter((r) => r.id !== receipt.id)]);
      setCart(
        createEmptyCart(buildDeterministicOrderNumber(), customers[0]?.name ?? 'Walk-In Customer'),
      );
      toast.success(`Sale ${receipt.receiptNumber} completed`);

      if (deviceContext) {
        void hydrateCloudWorkspace(deviceContext).catch(() => undefined);
      }
      await dispatchReceiptThermalOutput(receipt);
    },
    [customers, deviceContext, dispatchReceiptThermalOutput, hydrateCloudWorkspace],
  );

  const finalizeSale = async (
    tenderMethod: 'Cash' | 'M-Pesa STK' | 'Airtel Money',
    amountTendered?: number,
    mpesaPhone?: string,
    paymentCode?: string,
  ) => {
    try {
      if (connectionMode === 'cloud') {
        if (!deviceContext?.branch?.id) {
          throw new Error('Terminal is not bound to an active branch.');
        }

        if (tenderMethod === 'Cash') {
          const { receipt } = await scaceBridge.checkoutCash({
            orderNumber: cart.orderNumber.startsWith('POS-')
              ? cart.orderNumber
              : buildDeterministicOrderNumber(),
            locationId: deviceContext.branch.id,
            customerId: cart.customerId ?? null,
            promoCodes: cart.promoCodes ?? [],
            items: cart.items,
            cashTendered: amountTendered ?? cart.totalDue,
            branchName: shift.branchName,
            cashierName: shift.cashierName,
          });
          await finalizeCloudReceipt(receipt);
          return;
        }

        // Manual payment code recording on cloud terminal (records cash/till reference cleanly)
        const { receipt } = await scaceBridge.checkoutCash({
          orderNumber: cart.orderNumber.startsWith('POS-')
            ? cart.orderNumber
            : buildDeterministicOrderNumber(),
          locationId: deviceContext.branch.id,
          customerId: cart.customerId ?? null,
          promoCodes: cart.promoCodes ?? [],
          items: cart.items,
          cashTendered: cart.totalDue,
          branchName: shift.branchName,
          cashierName: shift.cashierName,
        });
        await finalizeCloudReceipt({
          ...receipt,
          tenderMethod,
          mpesaPhone: mpesaPhone ?? null,
          paymentCode: paymentCode ?? null,
        });
        return;
      }

      const result = await posBackend.processCheckout({
        tenderMethod,
        amountTendered,
        mpesaPhone,
        paymentCode,
      });
      setCart(result.cart);
      const [updatedProducts, updatedReceipts, updatedCustomers, updatedJobs] = await Promise.all([
        posBackend.listProducts(),
        posBackend.listReceipts(),
        posBackend.listCustomers(),
        posBackend.listPrintJobs(),
      ]);
      setProducts(updatedProducts);
      setReceipts(updatedReceipts);
      setCustomers(updatedCustomers);
      setPrintJobs(updatedJobs);
      toast.success(`Sale ${result.receipt.receiptNumber} completed (${tenderMethod})`);

      if (result.fallbackToBrowser || (settings.autoPrintReceipt && !result.printed)) {
        setPreviewZReport(null);
        setPreviewSettingsOverride(null);
        setPreviewFallbackReason(result.failedPrintJobId ? result.hardwareMessage : null);
        setPreviewReceipt(result.receipt);
        if (result.failedPrintJobId) {
          toast.warning(result.hardwareMessage);
        }
      } else if (result.hardwareMessage) {
        toast.info(result.hardwareMessage);
      }
    } catch (err) {
      capturePosException(err, { area: 'checkout', screen: 'sales', extra: { tenderMethod } });
      toast.error(err instanceof Error ? err.message : 'Checkout failed');
    }
  };

  const handleStartCloudStk = async (phone: string): Promise<ScacePendingMpesaCheckout> => {
    if (!deviceContext?.branch?.id) {
      throw new Error('Terminal is not bound to an active branch.');
    }
    return scaceBridge.startMpesaCheckout({
      orderNumber: cart.orderNumber.startsWith('POS-')
        ? cart.orderNumber
        : buildDeterministicOrderNumber(),
      locationId: deviceContext.branch.id,
      customerId: cart.customerId ?? null,
      promoCodes: cart.promoCodes ?? [],
      items: cart.items,
      mpesaPhone: phone,
      totalDue: cart.totalDue,
    });
  };

  const handleCloudStkSettled = async (
    pending: ScacePendingMpesaCheckout,
    tx: ScaceMpesaTransaction,
  ) => {
    const settledReceiptId = tx.customerPayment?.receipt?.id;
    let receipt: Receipt;
    if (settledReceiptId) {
      receipt = await scaceBridge.getReceipt(settledReceiptId, shift.branchName, shift.cashierName);
    } else {
      receipt = {
        id: pending.orderId,
        cloudOrderId: pending.orderId,
        receiptNumber: tx.customerPayment?.receipt?.receiptNumber || pending.orderNumber,
        createdAt: new Date().toISOString(),
        timeLabel: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        customerName: cart.customerName,
        itemCount: cart.itemCount,
        items: cart.items,
        tenderMethod: 'M-Pesa STK',
        subtotal: cart.subtotal,
        discountAmount: cart.discountAmount,
        taxAmount: cart.taxAmount,
        totalAmount: pending.totalDue,
        amountTendered: pending.totalDue,
        changeDue: 0,
        mpesaPhone: tx.phoneNumber,
        paymentCode: tx.mpesaReceiptNumber || tx.transactionNumber || null,
        status: 'Paid',
        cashierName: shift.cashierName,
      };
    }
    await finalizeCloudReceipt(receipt);
  };

  const handleCreatePreorder = async (req: NewPreorderRequest) => {
    try {
      const created = await posBackend.createPreorder(req);
      const updated = await posBackend.listPreorders();
      setPreorders(updated);
      toast.success(`Created ${created.orderNumber} for ${created.customerName}`);
    } catch (err) {
      capturePosException(err, { area: 'preorder-create', screen: 'receipts' });
      throw err;
    }
  };

  const handleUpdatePreorder = async (req: UpdatePreorderRequest) => {
    try {
      const updatedOrder = await posBackend.updatePreorder(req);
      const updated = await posBackend.listPreorders();
      setPreorders(updated);
      toast.success(`Updated ${updatedOrder.orderNumber} (${updatedOrder.status})`);
    } catch (err) {
      capturePosException(err, { area: 'preorder-update', screen: 'receipts' });
      throw err;
    }
  };

  const handleRecordPreorderPayment = async (req: RecordPreorderPaymentRequest) => {
    try {
      const updatedOrder = await posBackend.recordPreorderPayment(req);
      const updated = await posBackend.listPreorders();
      setPreorders(updated);
      toast.success(
        `Recorded ${req.tenderMethod} payment on ${updatedOrder.orderNumber} (Balance: Ksh ${updatedOrder.balanceDue.toFixed(2)})`,
      );
    } catch (err) {
      capturePosException(err, { area: 'preorder-payment', screen: 'receipts' });
      throw err;
    }
  };

  const handleChargeClick = () => {
    if (cart.items.length === 0) return;
    if (connectionMode === 'cloud' && !cart.orderNumber.startsWith('POS-')) {
      setCart((prev) => ({ ...prev, orderNumber: buildDeterministicOrderNumber() }));
    }
    if (selectedTender === 'Cash') {
      setCashDialogOpen(true);
    } else {
      setMobileDialogOpen(true);
    }
  };

  const handleOpenDrawer = async () => {
    const res = await posBackend.openCashDrawer();
    if (res.ok) toast.success(res.message);
    else toast.error(res.message);
  };

  const handleReprintReceipt = async (receipt: Receipt) => {
    if (connectionMode === 'cloud') {
      setPreviewZReport(null);
      setPreviewSettingsOverride(null);
      setPreviewFallbackReason(null);
      setPreviewReceipt(receipt);
      return;
    }

    const res = await posBackend.reprintReceipt(receipt.id);
    await refreshPrintJobs();
    if (res.ok && !res.fallbackToBrowser) {
      toast.success(res.message);
      return;
    }
    setPreviewZReport(null);
    setPreviewSettingsOverride(null);
    setPreviewFallbackReason(res.ok ? null : res.message);
    setPreviewReceipt(receipt);
    if (!res.ok) {
      toast.warning(res.message);
    }
  };

  const handleRefundReceipt = async (receiptId: string, managerPin?: string) => {
    if (connectionMode === 'cloud') {
      throw new Error('Refund cloud orders from Scace Admin or via order cancellation.');
    }
    const refunded = await posBackend.refundReceipt(receiptId, managerPin);
    const [updatedReceipts, updatedProducts] = await Promise.all([
      posBackend.listReceipts(),
      posBackend.listProducts(),
    ]);
    setReceipts(updatedReceipts);
    setProducts(updatedProducts);
    toast.success(`Receipt ${refunded.receiptNumber} refunded & stock restored`);
  };

  const handlePrintZReport = async () => {
    if (connectionMode === 'cloud' && deviceContext) {
      const report = await scaceBridge.getZReportSummary(deviceContext, receipts);
      setPreviewReceipt(null);
      setPreviewSettingsOverride(null);
      setPreviewFallbackReason(null);
      setPreviewZReport(report);
      return;
    }

    const report = await posBackend.getZReport();
    const res = await posBackend.printZReport();
    await refreshPrintJobs();
    if (res.ok && !res.fallbackToBrowser) {
      toast.success(res.message);
      return;
    }
    setPreviewReceipt(null);
    setPreviewSettingsOverride(null);
    setPreviewFallbackReason(res.ok ? null : res.message);
    setPreviewZReport(report);
    if (!res.ok) {
      toast.warning(res.message);
    }
  };

  const handleSaveSettings = async (next: TerminalSettings) => {
    const saved = await posBackend.updateSettings(next);
    setSettings(saved);
    if (connectionMode === 'demo') {
      const [updatedShift, updatedCart] = await Promise.all([
        posBackend.getShiftSession(),
        posBackend.getCart(),
      ]);
      setShift(updatedShift);
      setCart(updatedCart);
    }
    toast.success('Terminal settings saved');
  };

  const handleClockInShift = async () => {
    if (!deviceContext?.device?.id || !deviceContext?.branch?.id) return;
    const nextWs = await scaceBridge.clockInShift({
      deviceId: deviceContext.device.id,
      deviceCheckInSessionId: deviceContext.checkInSession?.id,
      locationId: deviceContext.branch.id,
    });
    setShiftWorkspace(nextWs);
    toast.success('Clocked in for shift');
  };

  const handleToggleShiftBreak = async (action: 'START' | 'END') => {
    if (!shiftWorkspace?.attendanceId) return;
    const nextWs = await scaceBridge.toggleShiftBreak(shiftWorkspace.attendanceId, action);
    setShiftWorkspace(nextWs);
    toast.info(action === 'START' ? 'Break started' : 'Break ended');
  };

  const handleClockOutShift = async (
    handoverNotes: string,
    checklist: Array<{ label: string; completed: boolean }>,
  ) => {
    if (!shiftWorkspace?.attendanceId) return;
    const nextWs = await scaceBridge.clockOutShift(
      shiftWorkspace.attendanceId,
      handoverNotes || undefined,
      checklist,
    );
    setShiftWorkspace(nextWs);
    toast.success('Clocked out & shift handover recorded');
  };

  const handleDownloadCloudReceiptPdf = async (cloudReceiptId: string, receiptNumber: string) => {
    try {
      const bytes = await scaceBridge.getReceiptPdfBytes(cloudReceiptId);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `receipt-${receiptNumber.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to download receipt PDF');
    }
  };

  const buildDiagnosticSampleReceipt = (): Receipt => ({
    id: 'sample-test',
    receiptNumber: '#POS-TEST',
    createdAt: new Date().toISOString(),
    timeLabel: '10:42',
    customerName: 'Meridian Logistics',
    itemCount: 3,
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
      {
        productId: 'p-03',
        sku: 'SKU-2218',
        name: 'Thermal Label Roll (1000ct)',
        unitPrice: 28.4,
        quantity: 2,
        lineTotal: 56.8,
      },
    ],
    tenderMethod: 'M-Pesa STK',
    subtotal: 609.8,
    discountAmount: 30.49,
    taxAmount: 47.79,
    totalAmount: 627.1,
    amountTendered: 627.1,
    changeDue: 0,
    mpesaPhone: null,
    status: 'Paid',
    cashierName: shift.cashierName,
  });

  const handlePrintTestReceipt = async (draftSettings: TerminalSettings) => {
    const sampleReceipt = receipts[0] ?? buildDiagnosticSampleReceipt();

    if (isTauriRuntime() && connectionMode === 'demo') {
      const saved = await posBackend.updateSettings(draftSettings);
      setSettings(saved);
      const res = await posBackend.reprintReceipt(sampleReceipt.id);
      await refreshPrintJobs();
      if (res.ok && !res.fallbackToBrowser) {
        toast.success(res.message);
        return;
      }
      setPreviewFallbackReason(res.ok ? null : res.message);
      if (!res.ok) toast.warning(res.message);
    } else {
      setPreviewFallbackReason(null);
    }

    setPreviewZReport(null);
    setPreviewSettingsOverride(draftSettings);
    setPreviewReceipt(sampleReceipt);
  };

  const handleRunPrinterDiagnostics = async (draftSettings: TerminalSettings) => {
    const res = await posBackend.runPrinterDiagnostics(draftSettings);
    await refreshPrintJobs();
    if (res.ok && !res.fallbackToBrowser) {
      toast.success(res.message);
      return;
    }
    setPreviewZReport(null);
    setPreviewSettingsOverride(draftSettings);
    setPreviewFallbackReason(res.ok ? null : res.message);
    setPreviewReceipt(buildDiagnosticSampleReceipt());
    if (!res.ok) {
      toast.warning(res.message);
    }
  };

  const handleRetryPrintJob = async (jobId: string) => {
    try {
      const res = await posBackend.retryPrintJob(jobId);
      await refreshPrintJobs();
      if (res.ok && !res.fallbackToBrowser) {
        toast.success(res.message);
      } else if (!res.ok) {
        toast.error(res.message);
      } else {
        toast.info(res.message);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to retry print job');
    }
  };

  const handleDismissPrintJob = async (jobId: string) => {
    const updated = await posBackend.dismissPrintJob(jobId);
    setPrintJobs(updated);
  };

  const handleClearCompletedPrintJobs = async () => {
    const updated = await posBackend.clearCompletedPrintJobs();
    setPrintJobs(updated);
    toast.info('Cleared completed print history');
  };

  const handleOpenSlipForJob = async (job: PrintJob) => {
    setPreviewSettingsOverride(null);
    setPreviewFallbackReason(job.lastError || null);
    if (job.jobType === 'z-report') {
      const report =
        connectionMode === 'cloud' && deviceContext
          ? await scaceBridge.getZReportSummary(deviceContext, receipts)
          : await posBackend.getZReport();
      setPreviewReceipt(null);
      setPreviewZReport(report);
      return;
    }
    const matched = receipts.find((r) => r.id === job.targetId);
    setPreviewZReport(null);
    setPreviewReceipt(matched ?? buildDiagnosticSampleReceipt());
  };

  const handleTriggerTestScan = async (code: string) => {
    if (isTauriRuntime()) {
      const res = await posBackend.emitTestBarcode(code);
      toast.info(res.message);
      return;
    }
    setScreen('sales');
    await handleScanBarcode(code, 'web-test');
  };

  const selectedCustomerObj = customers.find((c) => c.name === cart.customerName);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-background text-xs text-muted-foreground">
        Initializing Scace POS...
      </div>
    );
  }

  return (
    <>
      <Toaster />
      {screen === 'sign-in' ? (
        <SignInView
          defaultBranchRegister={`${settings.branchLocation} · ${settings.registerNumber}`}
          defaultEmail={shift.cashierEmail}
          onSignIn={handleSignIn}
          connectionMode={connectionMode}
          isPaired={isPaired}
          apiBaseUrl={apiBaseUrl}
          deviceContext={deviceContext}
          onSwitchConnectionMode={handleSwitchConnectionMode}
          onPairTerminal={handlePairTerminal}
          onOperatorCheckIn={handleOperatorCheckIn}
          onUnpairTerminal={handleUnpairTerminal}
        />
      ) : (
        <div className="h-screen overflow-hidden flex bg-background text-foreground">
          <SidebarRail
            activeScreen={screen}
            onNavigate={setScreen}
            onLockTerminal={handleLockTerminal}
            shift={shift}
            heldCount={heldOrders.length}
            pendingDeliveriesCount={
              deliveries.filter((d) => d.status !== 'Posted to Branch').length
            }
          />

          {screen === 'sales' && (
            <SalesRegisterView
              shift={shift}
              settings={settings}
              products={products}
              customers={customers}
              cart={cart}
              heldCount={heldOrders.length}
              selectedTender={selectedTender}
              onSelectTender={setSelectedTender}
              onAddToCart={handleAddToCart}
              onScanBarcode={(code) => handleScanBarcode(code, 'barcode-input')}
              onUpdateQty={handleUpdateQty}
              onSelectCustomer={handleSelectCustomer}
              onCharge={handleChargeClick}
              onHoldSale={handleHoldSale}
              onClearCart={handleClearCart}
              onOpenDrawer={handleOpenDrawer}
              onOpenHeldOrders={() => setScreen('held-orders')}
              onOpenCameraScanner={() => setCameraDialogOpen(true)}
              connectionMode={connectionMode}
              cloudOnline={cloudOnline}
              quoteLoading={quoteLoading}
              catalogLoading={catalogLoading}
              shiftWorkspace={shiftWorkspace}
              onRefreshCloudCatalog={
                deviceContext ? () => hydrateCloudWorkspace(deviceContext) : undefined
              }
              onRetryCloudHealth={async () => {
                const res = await scaceBridge.checkHealth();
                setCloudOnline(res.ok);
                if (res.ok && deviceContext) {
                  await hydrateCloudWorkspace(deviceContext);
                  toast.success('Reconnected to api.scace.io');
                } else if (!res.ok) {
                  toast.error(res.message || 'Scace API still unreachable');
                }
              }}
              onSwitchToDemoMode={() => handleSwitchConnectionMode('demo')}
              onLoadItemAddons={
                connectionMode === 'cloud'
                  ? (itemId) => scaceBridge.fetchItemAddonGroups(itemId)
                  : undefined
              }
              onApplyPromoCode={connectionMode === 'cloud' ? handleApplyPromoCode : undefined}
              onRemovePromoCode={connectionMode === 'cloud' ? handleRemovePromoCode : undefined}
              onQuickCreateCustomer={
                connectionMode === 'cloud' ? handleQuickCreateCustomer : undefined
              }
              onClockInShift={connectionMode === 'cloud' ? handleClockInShift : undefined}
              onToggleShiftBreak={connectionMode === 'cloud' ? handleToggleShiftBreak : undefined}
              onClockOutShift={connectionMode === 'cloud' ? handleClockOutShift : undefined}
            />
          )}

          {screen === 'held-orders' && (
            <HeldOrdersView
              shift={shift}
              heldOrders={heldOrders}
              onBackToRegister={() => setScreen('sales')}
              onResumeOrder={handleResumeHeldOrder}
              onDiscardOrder={handleDiscardHeldOrder}
            />
          )}

          {screen === 'receipts' && (
            <ReceiptsView
              shift={shift}
              receipts={receipts}
              preorders={preorders}
              customers={customers}
              products={products}
              printJobs={printJobs}
              heldCount={heldOrders.length}
              requireManagerPin={settings.requireManagerPinForRefunds}
              onOpenHeldOrders={() => setScreen('held-orders')}
              onReprintReceipt={handleReprintReceipt}
              onRefundReceipt={handleRefundReceipt}
              onPrintZReport={handlePrintZReport}
              onCreatePreorder={handleCreatePreorder}
              onUpdatePreorder={handleUpdatePreorder}
              onRecordPreorderPayment={handleRecordPreorderPayment}
              onRetryPrintJob={handleRetryPrintJob}
              onOpenSlipForJob={(job) => void handleOpenSlipForJob(job)}
              onDismissPrintJob={handleDismissPrintJob}
            />
          )}

          {screen === 'branch-stock' && (
            <BranchStockView
              shift={shift}
              products={products}
              stockRequests={stockRequests}
              pendingDeliveriesCount={
                deliveries.filter((d) => d.status !== 'Posted to Branch').length
              }
              onBackToRegister={() => setScreen('sales')}
              onOpenDeliveries={() => setScreen('deliveries')}
              onAddToSale={handleAddFromBranchStock}
              onSubmitStockRequest={handleSubmitStockRequest}
            />
          )}

          {screen === 'deliveries' && (
            <DeliveriesView
              shift={shift}
              deliveries={deliveries}
              onBackToRegister={() => setScreen('sales')}
              onInspectDelivery={handleInspectDelivery}
              onQuickAcceptDelivery={handleAcceptDeliveryQc}
            />
          )}

          {screen === 'customers' && (
            <CustomersView
              shift={shift}
              customers={customers}
              onBackToRegister={() => setScreen('sales')}
              onAttachToCart={handleAttachCustomerToCart}
              onAddCustomer={handleAddCustomer}
            />
          )}

          {screen === 'stock-receiving' && (
            <StockReceivingView
              shift={shift}
              deliveryOrder={
                deliveries.find((d) => d.id === selectedDeliveryId) ??
                deliveries[0] ??
                SEED_DELIVERIES[0]
              }
              attachments={deliveryAttachments}
              onBackToDeliveries={() => setScreen('deliveries')}
              onAcceptAndPost={handleAcceptDeliveryQc}
              onFlagDiscrepancy={handleFlagDeliveryDiscrepancy}
              onAddAttachment={handleAddDeliveryAttachment}
              onDeleteAttachment={handleDeleteDeliveryAttachment}
              onMobileAttachmentReceived={handleMobileAttachmentReceived}
            />
          )}

          {screen === 'receipt-customization' && (
            <ReceiptCustomizationView
              shift={shift}
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onPrintTestReceipt={handlePrintTestReceipt}
            />
          )}

          {screen === 'settings' && (
            <SettingsView
              shift={shift}
              settings={settings}
              salesCountToday={receipts.length}
              serialPorts={serialPorts}
              printJobs={printJobs}
              connectionMode={connectionMode}
              apiBaseUrl={apiBaseUrl}
              isPaired={isPaired}
              cloudOnline={cloudOnline}
              deviceContext={deviceContext}
              onSwitchConnectionMode={handleSwitchConnectionMode}
              onSaveApiBaseUrl={async (url) => {
                const normalized = await scaceBridge.setApiBaseUrl(url);
                setApiBaseUrl(normalized);
              }}
              onTestCloudHealth={async () => {
                const res = await scaceBridge.checkHealth();
                setCloudOnline(res.ok);
                return res;
              }}
              onUnpairTerminal={handleUnpairTerminal}
              onSaveSettings={handleSaveSettings}
              onLockTerminal={handleLockTerminal}
              onOpenDrawerTest={handleOpenDrawer}
              onPrintZReport={handlePrintZReport}
              onTriggerTestScan={handleTriggerTestScan}
              onOpenReceiptCustomization={() => setScreen('receipt-customization')}
              onRetryPrintJob={handleRetryPrintJob}
              onDismissPrintJob={handleDismissPrintJob}
              onClearCompletedPrintJobs={handleClearCompletedPrintJobs}
              onRunPrinterDiagnostics={handleRunPrinterDiagnostics}
            />
          )}
        </div>
      )}

      <CashTenderDialog
        open={cashDialogOpen}
        onOpenChange={setCashDialogOpen}
        orderNumber={cart.orderNumber}
        registerName={shift.registerName}
        totalDue={cart.totalDue}
        onConfirm={(amount) => finalizeSale('Cash', amount)}
      />

      <MobileMoneyDialog
        open={mobileDialogOpen}
        onOpenChange={setMobileDialogOpen}
        orderNumber={cart.orderNumber}
        tillNumber={settings.mpesaTill}
        totalDue={cart.totalDue}
        defaultPhone={selectedCustomerObj?.phone || undefined}
        onConfirm={(provider, phone, paymentCode) =>
          finalizeSale(provider, undefined, phone, paymentCode)
        }
        onStartCloudStk={connectionMode === 'cloud' ? handleStartCloudStk : undefined}
        onPollCloudTransaction={
          connectionMode === 'cloud' ? scaceBridge.getMpesaTransaction : undefined
        }
        onVerifyCloudStatus={
          connectionMode === 'cloud' ? scaceBridge.queryMpesaStatus : undefined
        }
        onResendCloudStk={
          connectionMode === 'cloud'
            ? async (orderId, phone) => {
                await scaceBridge.resendOrderMpesaStk(orderId, phone);
                toast.info('Re-sent M-Pesa STK prompt to customer phone');
              }
            : undefined
        }
        onCancelCloudOrder={
          connectionMode === 'cloud'
            ? async (orderId) => {
                await scaceBridge.cancelOrder(orderId, 'POS_SWITCH_TO_CASH');
                toast.info('Cancelled unpaid M-Pesa reservation');
              }
            : undefined
        }
        onSimulateCloudCallback={
          connectionMode === 'cloud'
            ? async (txId, outcome) => {
                await scaceBridge.simulateMpesaCallback(txId, outcome);
              }
            : undefined
        }
        onCloudStkSettled={connectionMode === 'cloud' ? handleCloudStkSettled : undefined}
        onSwitchToCash={() => {
          setSelectedTender('Cash');
          setCashDialogOpen(true);
        }}
      />

      <CameraScannerDialog
        open={cameraDialogOpen}
        onOpenChange={setCameraDialogOpen}
        onBarcodeDetected={(code, src) => void handleScanBarcode(code, src)}
      />

      <ProductConfigureSheet
        open={branchConfigureProduct !== null}
        onOpenChange={(open) => {
          if (!open) setBranchConfigureProduct(null);
        }}
        product={branchConfigureProduct}
        onLoadItemAddons={
          connectionMode === 'cloud'
            ? (itemId) => scaceBridge.fetchItemAddonGroups(itemId)
            : undefined
        }
        onConfirm={async (productId, selection) => {
          await handleAddToCart(productId, selection);
          setScreen('sales');
          toast.success('Configured item added to active sale');
        }}
      />

      <ThermalReceiptDialog
        open={previewReceipt !== null || previewZReport !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewReceipt(null);
            setPreviewZReport(null);
            setPreviewSettingsOverride(null);
            setPreviewFallbackReason(null);
          }
        }}
        receipt={previewReceipt}
        zReport={previewZReport}
        settings={previewSettingsOverride ?? settings}
        fallbackReason={previewFallbackReason}
        onLoadCloudReceiptHtml={
          connectionMode === 'cloud' ? scaceBridge.getReceiptHtml : undefined
        }
        onDownloadCloudReceiptPdf={
          connectionMode === 'cloud' ? handleDownloadCloudReceiptPdf : undefined
        }
        onNativePrint={
          previewReceipt && previewReceipt.id !== 'sample-test' && connectionMode === 'demo'
            ? async () => {
                const res = await posBackend.reprintReceipt(previewReceipt.id);
                await refreshPrintJobs();
                if (res.ok) toast.success(res.message);
                else toast.error(res.message);
              }
            : previewReceipt && connectionMode === 'cloud' && !isTauriRuntime()
              ? async () => {
                  const bytes = buildReceiptEscposBytes(
                    previewReceipt,
                    previewSettingsOverride ?? settings,
                  );
                  const res = await writeEscposToWebSerial(bytes);
                  if (res.ok) toast.success(res.message);
                  else toast.error(res.message);
                }
              : previewZReport && connectionMode === 'demo'
                ? async () => {
                    const res = await posBackend.printZReport();
                    await refreshPrintJobs();
                    if (res.ok) toast.success(res.message);
                    else toast.error(res.message);
                  }
                : undefined
        }
      />
    </>
  );
}
