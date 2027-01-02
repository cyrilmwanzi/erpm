import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BranchStockView } from '@/src/components/pos/BranchStockView';
import { CameraScannerDialog } from '@/src/components/pos/CameraScannerDialog';
import { CashTenderDialog } from '@/src/components/pos/CashTenderDialog';
import { CustomersView } from '@/src/components/pos/CustomersView';
import { DeliveriesView } from '@/src/components/pos/DeliveriesView';
import { DiscountDialog } from '@/src/components/pos/DiscountDialog';
import { HeldOrdersView } from '@/src/components/pos/HeldOrdersView';
import { MobileMoneyDialog } from '@/src/components/pos/MobileMoneyDialog';
import { ProductConfigureSheet } from '@/src/components/pos/ProductConfigureSheet';
import { ReceiptCustomizationView } from '@/src/components/pos/ReceiptCustomizationView';
import { ReceiptsView } from '@/src/components/pos/ReceiptsView';
import { SalesRegisterView } from '@/src/components/pos/SalesRegisterView';
import { SettingsView } from '@/src/components/pos/SettingsView';
import { SidebarRail } from '@/src/components/pos/SidebarRail';
import { SignInView } from '@/src/components/pos/SignInView';
import { SplitPaymentDialog } from '@/src/components/pos/SplitPaymentDialog';
import { StockReceivingView } from '@/src/components/pos/StockReceivingView';
import { ThermalReceiptDialog } from '@/src/components/pos/ThermalReceiptDialog';
import { Button } from '@scace/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { Label } from '@scace/ui/label';
import { Toaster } from '@scace/ui/sonner';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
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
  scaceBridge,
} from '@/src/services/scaceBridge';
import {
  DEFAULT_SCACE_API_URL,
  onScaceSessionExpired,
} from '@/src/services/scaceSdk';
import { SEED_SETTINGS } from '@/src/services/seedData';
import type {
  AddToCartSelection,
  CartItem,
  CartState,
  Customer,
  DeliveryAttachment,
  DeliveryOrder,
  HeldOrder,
  ManualDiscount,
  NewCustomerRequest,
  NewDeliveryAttachmentRequest,
  NewPreorderRequest,
  NewStockRequest,
  PosScreen,
  PosSplitTenderInput,
  Preorder,
  PrintJob,
  Product,
  Receipt,
  ReceiptRefundLineInput,
  RecordPreorderPaymentRequest,
  ScaceAuthUser,
  ScaceBranchInfo,
  ScaceCheckInInput,
  ScaceDeviceContext,
  ScaceMachineAuthStatus,
  ScaceMpesaTransaction,
  ScaceOrganizationSummary,
  ScacePairingInput,
  ScacePendingMpesaCheckout,
  ScaceShiftWorkspace,
  ScaceStockTransfer,
  ScaceUserSignInInput,
  FulfillmentPolicySettings,
  SerialPortInfoDto,
  ShiftSession,
  StockRequest,
  TerminalSettings,
  UpdatePreorderRequest,
  ZReportSummary,
} from '@/src/types/pos';

const EMPTY_SHIFT: ShiftSession = {
  shiftId: 'CLOUD-SHIFT',
  branchName: 'Scace Branch',
  registerName: isTauriRuntime() ? 'Desktop Terminal' : 'Web Register',
  cashierName: 'Operator',
  cashierEmail: '',
  openedAt: '--:--',
  openingFloat: 0,
  status: 'Locked',
};

function createEmptyCart(orderNumber = '#POS-4082', customerName = 'Walk-In Customer'): CartState {
  return {
    orderNumber,
    heldOrderId: null,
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

function createEmptyDeliveryPlaceholder(branchName: string): DeliveryOrder {
  return {
    id: '',
    poNumber: 'No Active Delivery',
    grnNumber: 'GRN-NONE',
    supplierName: branchName,
    deliveredAt: new Date().toISOString().slice(0, 10),
    status: 'Posted to Branch',
    inspectorName: 'Operator',
    batchRef: '',
    qcNotes: '',
    checklistPackaging: false,
    checklistBatch: false,
    checklistQuantities: false,
    checklistNoDamage: false,
    lines: [],
    attachmentsCount: 0,
  };
}

function buildShiftFromContext(ctx: ScaceDeviceContext): ShiftSession {
  const operatorName =
    ctx.operator?.displayName || ctx.operator?.name || ctx.operator?.email || 'Operator';
  return {
    shiftId: ctx.checkInSession?.id || 'CLOUD-SHIFT',
    branchName: ctx.branch?.name || 'Scace Branch',
    registerName: ctx.device?.name || ctx.device?.deviceCode || 'Desktop Terminal',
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

function buildShiftFromWebState(
  user: ScaceAuthUser,
  branch: ScaceBranchInfo,
  registerNumber: string,
): ShiftSession {
  return {
    shiftId: `WEB-${branch.id.slice(0, 8).toUpperCase()}`,
    branchName: branch.name,
    registerName: registerNumber || 'Web Register',
    cashierName: user.name || user.email || 'Web Operator',
    cashierEmail: user.email || '',
    openedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    openingFloat: 0,
    status: 'Open',
  };
}

export default function App() {
  const inTauri = isTauriRuntime();

  const [loading, setLoading] = useState(true);
  const [screen, setScreen] = useState<PosScreen>('sign-in');

  // Shared Cloud Endpoint Config
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(DEFAULT_SCACE_API_URL);
  const [authPortalUrl, setAuthPortalUrl] = useState<string>(() => scaceBridge.getAuthPortalUrl());
  const [cloudOnline, setCloudOnline] = useState(true);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);

  // Web Auth (OAuth PKCE or Email Sign-In) + Organization & Branch Selection State
  const [webUser, setWebUser] = useState<ScaceAuthUser | null>(null);
  const [organizations, setOrganizations] = useState<ScaceOrganizationSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [locations, setLocations] = useState<ScaceBranchInfo[]>([]);
  const [activeLocationId, setActiveLocationId] = useState<string | null>(null);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);

  // Desktop Machine Authorization & Desktop User Organization Login State
  const [isPaired, setIsPaired] = useState(false);
  const [desktopUser, setDesktopUser] = useState<ScaceAuthUser | null>(null);
  const [deviceContext, setDeviceContext] = useState<ScaceDeviceContext | null>(null);
  const [machineAuthStatus, setMachineAuthStatus] = useState<ScaceMachineAuthStatus | null>(null);
  const [shiftWorkspace, setShiftWorkspace] = useState<ScaceShiftWorkspace | null>(null);

  // POS Workspace Domain State
  const [shift, setShift] = useState<ShiftSession>(EMPTY_SHIFT);
  const [settings, setSettings] = useState<TerminalSettings>(SEED_SETTINGS);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stockRequests, setStockRequests] = useState<StockRequest[]>([]);
  const [incomingTransfers, setIncomingTransfers] = useState<ScaceStockTransfer[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryOrder[]>([]);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string>('');
  const [deliveryAttachments, setDeliveryAttachments] = useState<DeliveryAttachment[]>([]);
  const [cart, setCart] = useState<CartState>(() => createEmptyCart());
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [preorders, setPreorders] = useState<Preorder[]>([]);
  const [fulfillmentPolicy, setFulfillmentPolicy] = useState<FulfillmentPolicySettings>({
    preorderProductionRouting: 'AUTO_ON_SUBMIT',
    requireFullPaymentForPickup: true,
  });
  const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
  const [serialPorts, setSerialPorts] = useState<SerialPortInfoDto[]>([]);

  const [selectedTender, setSelectedTender] = useState<'Cash' | 'Mobile'>('Cash');
  const [cashDialogOpen, setCashDialogOpen] = useState(false);
  const [mobileDialogOpen, setMobileDialogOpen] = useState(false);
  const [pendingSplitStk, setPendingSplitStk] = useState<ScacePendingMpesaCheckout | null>(null);
  const [splitDialogOpen, setSplitDialogOpen] = useState(false);
  const [discountDialogState, setDiscountDialogState] = useState<{
    open: boolean;
    mode: 'cart' | 'line';
    lineKey?: string;
  }>({ open: false, mode: 'cart' });
  const [managerApprovedPin, setManagerApprovedPin] = useState<string>('');
  const [cameraDialogOpen, setCameraDialogOpen] = useState(false);
  const [branchConfigureProduct, setBranchConfigureProduct] = useState<Product | null>(null);

  const [previewReceipt, setPreviewReceipt] = useState<Receipt | null>(null);
  const [previewZReport, setPreviewZReport] = useState<ZReportSummary | null>(null);
  const [previewSettingsOverride, setPreviewSettingsOverride] =
    useState<TerminalSettings | null>(null);
  const [previewFallbackReason, setPreviewFallbackReason] = useState<string | null>(null);

  // Marketing & Embed Demo State
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return (
      params.get('demo') === 'true' ||
      params.get('demo') === '1' ||
      params.get('mode') === 'demo' ||
      window.sessionStorage?.getItem('scace_pos_demo_active') === 'true'
    );
  });
  const [demoBannerDismissed, setDemoBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('embedded') === 'true' || params.get('hide_banner') === 'true';
  });
  const [embedModalOpen, setEmbedModalOpen] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const quoteSeqRef = useRef(0);
  const demoMpesaTxRef = useRef<Record<string, ScaceMpesaTransaction>>({});

  const activeOrganization = useMemo(
    () => organizations.find((o) => o.id === selectedOrgId) ?? organizations[0] ?? null,
    [organizations, selectedOrgId],
  );

  const activeBranch = useMemo(
    () => locations.find((l) => l.id === activeLocationId) ?? deviceContext?.branch ?? null,
    [locations, activeLocationId, deviceContext],
  );

  const effectiveDeviceContext = useMemo<ScaceDeviceContext | null>(() => {
    if (deviceContext) return deviceContext;
    const accountUser = !inTauri ? webUser : desktopUser;
    if (accountUser && activeBranch) {
      return {
        device: {
          id: inTauri ? 'desktop-user-register' : 'web-pos-register',
          deviceCode: settings.registerNumber || (inTauri ? 'DESKTOP-POS' : 'WEB-POS'),
          name: settings.registerNumber || (inTauri ? 'Desktop Register' : 'Web Register'),
          deviceType: inTauri ? 'DESKTOP_POS' : 'WEB_POS',
          status: 'ACTIVE',
          locationId: activeBranch.id,
        },
        branch: activeBranch,
        requireUserCheckIn: false,
        isUserCheckedIn: true,
        operator: {
          userId: accountUser.id,
          name: accountUser.name ?? undefined,
          email: accountUser.email ?? undefined,
          displayName: accountUser.name ?? accountUser.email ?? 'Operator',
        },
      };
    }
    return null;
  }, [deviceContext, inTauri, webUser, desktopUser, activeBranch, settings.registerNumber]);

  const refreshPrintJobs = useCallback(async () => {
    const jobs = await posBackend.listPrintJobs();
    setPrintJobs(jobs);
  }, []);

  const hydrateLocalHardwareState = useCallback(async () => {
    const [settingsRes, printJobsRes, portsRes] = await Promise.all([
      posBackend.getSettings(),
      posBackend.listPrintJobs(),
      posBackend.listSerialPorts(),
    ]);
    setSettings(settingsRes);
    setPrintJobs(printJobsRes);
    setSerialPorts(portsRes);
    return settingsRes;
  }, []);

  const hydrateCloudWorkspace = useCallback(
    async (params: {
      locationId: string;
      branchName: string;
      cashierName: string;
      deviceId?: string;
      knownLocations?: ScaceBranchInfo[];
    }) => {
      const { locationId, branchName, cashierName, deviceId, knownLocations } = params;
      setCatalogLoading(true);
      try {
        const [
          baseProducts,
          fetchedLocations,
          cloudCustomers,
          cloudHeldOrders,
          cloudReceipts,
          cloudDeliveries,
          cloudRequests,
          cloudTransfers,
          cloudPreorders,
          workspace,
          loadedPolicy,
        ] = await Promise.all([
          locationId ? scaceBridge.fetchCatalogAndStock(locationId) : Promise.resolve([]),
          knownLocations && knownLocations.length > 0
            ? Promise.resolve(knownLocations)
            : scaceBridge.listLocations().catch(() => [] as ScaceBranchInfo[]),
          scaceBridge.fetchCustomers().catch(() => [] as Customer[]),
          scaceBridge.listHeldOrders(locationId || undefined).catch(() => [] as HeldOrder[]),
          scaceBridge.listReceipts(branchName, cashierName).catch(() => [] as Receipt[]),
          scaceBridge.listDeliveries(locationId || undefined).catch(() => [] as DeliveryOrder[]),
          scaceBridge.listStockRequests(locationId || undefined).catch(() => [] as StockRequest[]),
          scaceBridge
            .listIncomingTransfers(locationId || undefined)
            .catch(() => [] as ScaceStockTransfer[]),
          scaceBridge.listPreorders(locationId || undefined).catch(() => [] as Preorder[]),
          scaceBridge.getShiftWorkspace(deviceId, locationId || undefined).catch(() => null),
          scaceBridge.getFulfillmentPolicySettings().catch(() => null),
        ]);

        if (fetchedLocations.length > 0) {
          setLocations(fetchedLocations);
        }

        const enrichedProducts =
          fetchedLocations.length > 1
            ? await scaceBridge
                .enrichProductsWithMultiBranchStock(baseProducts, fetchedLocations, locationId)
                .catch(() => baseProducts)
            : baseProducts;

        setProducts(enrichedProducts);
        setCustomers(cloudCustomers);
        setHeldOrders(cloudHeldOrders);
        setReceipts(cloudReceipts);
        setDeliveries(cloudDeliveries);
        setSelectedDeliveryId((prev) =>
          prev && cloudDeliveries.some((d) => d.id === prev)
            ? prev
            : (cloudDeliveries[0]?.id ?? ''),
        );
        setStockRequests(cloudRequests);
        setIncomingTransfers(cloudTransfers);
        setPreorders(cloudPreorders);
        setShiftWorkspace(workspace);
        if (loadedPolicy) {
          setFulfillmentPolicy(loadedPolicy);
        }
        setCloudOnline(true);
        setCart((prev) =>
          prev.items.length > 0
            ? prev
            : createEmptyCart(buildDeterministicOrderNumber(), 'Walk-In Customer'),
        );
        return workspace;
      } finally {
        setCatalogLoading(false);
      }
    },
    [],
  );

  const refreshActiveWorkspace = useCallback(async () => {
    if (isDemoMode || !activeLocationId) return;
    await hydrateCloudWorkspace({
      locationId: activeLocationId,
      branchName: activeBranch?.name || shift.branchName,
      cashierName: shift.cashierName,
      deviceId: deviceContext?.device?.id,
      knownLocations: locations,
    });
  }, [
    isDemoMode,
    activeLocationId,
    activeBranch?.name,
    shift.branchName,
    shift.cashierName,
    deviceContext?.device?.id,
    locations,
    hydrateCloudWorkspace,
  ]);

  const startDemoSession = useCallback(
    async (scenario?: 'empty' | 'retail_items') => {
      setIsDemoMode(true);
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem('scace_pos_demo_active', 'true');
      }

      const demoUser: ScaceAuthUser = {
        id: 'demo-cashier-01',
        name: 'Sarah Jenkins',
        email: 'demo@scace.io',
      };
      const demoBranch: ScaceBranchInfo = {
        id: 'demo-branch-nairobi',
        code: 'NAI-HQ',
        name: 'Flagship Store (Nairobi CBD)',
        type: 'Retail',
      };
      const demoShift: ShiftSession = {
        shiftId: 'DEMO-SHIFT-4082',
        branchName: demoBranch.name,
        registerName: settings.registerNumber || 'Register 01 (Touch Terminal)',
        cashierName: demoUser.name || 'Sarah Jenkins',
        cashierEmail: demoUser.email || '',
        openedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        openingFloat: 5000,
        status: 'Open',
      };

      setWebUser(demoUser);
      setOrganizations([
        { id: 'demo-org-scace', name: 'Scace Retail Enterprises', slug: 'scace-retail' },
      ]);
      setSelectedOrgId('demo-org-scace');
      setLocations([
        demoBranch,
        { id: 'demo-branch-mombasa', code: 'MBA-01', name: 'Mombasa Port Branch', type: 'Retail' },
        { id: 'demo-branch-wh', code: 'WH-MAIN', name: 'Central Distribution Hub', type: 'Warehouse' },
      ]);
      setActiveLocationId(demoBranch.id);
      setShift(demoShift);
      setCloudOnline(true);
      demoMpesaTxRef.current = {};

      const [prods, custs, held, rcpts, dels, preordersRes] = await Promise.all([
        posBackend.listProducts(),
        posBackend.listCustomers(),
        posBackend.listHeldOrders(),
        posBackend.listReceipts(),
        posBackend.listDeliveries(),
        posBackend.listPreorders(),
      ]);

      setProducts(prods);
      setCustomers(custs);
      setHeldOrders(held);
      setReceipts(rcpts);
      setDeliveries(dels);
      setPreorders(preordersRes);

      if (scenario === 'retail_items' || (!scenario && prods.length > 0)) {
        const scannerProd = prods.find((p) => p.sku === 'SKU-4012') || prods[0];
        const labelProd = prods.find((p) => p.sku === 'SKU-3104') || prods[1];
        if (scannerProd && labelProd) {
          const sampleItems: CartItem[] = [
            {
              lineKey: buildCartLineKey(scannerProd.id),
              productId: scannerProd.id,
              sku: scannerProd.sku,
              name: scannerProd.name,
              unitPrice: scannerProd.unitPrice,
              baseUnitPrice: scannerProd.unitPrice,
              quantity: 1,
              lineTotal: scannerProd.unitPrice,
            },
            {
              lineKey: buildCartLineKey(labelProd.id, 'v-p04-4x6'),
              productId: labelProd.id,
              sku: 'SKU-3104-46',
              name: labelProd.name,
              variantId: 'v-p04-4x6',
              variantLabel: '4x6 in · Matte Direct (12 Rolls)',
              unitPrice: 67.4,
              baseUnitPrice: 67.4,
              quantity: 2,
              lineTotal: 134.8,
            },
          ];
          const sub = roundCurrency(scannerProd.unitPrice + 134.8);
          const tax = roundCurrency(sub * 0.16);
          setCart({
            orderNumber: buildDeterministicOrderNumber(),
            heldOrderId: null,
            customerName: 'Walk-In Customer',
            customerId: null,
            customerSegment: null,
            promoCodes: [],
            quoteCurrency: 'KES',
            items: sampleItems,
            itemCount: 3,
            subtotal: sub,
            discountRate: 0,
            discountAmount: 0,
            taxRate: 0.16,
            taxAmount: tax,
            totalDue: roundCurrency(sub + tax),
          });
        }
      } else {
        setCart(createEmptyCart(buildDeterministicOrderNumber(), 'Walk-In Customer'));
      }

      setScreen('sales');
      setLoading(false);
      toast.success('Live POS Demo Active');
    },
    [settings.registerNumber],
  );

  const handleResetDemo = useCallback(async () => {
    try {
      demoMpesaTxRef.current = {};
      setManagerApprovedPin('');
      setCart(createEmptyCart(buildDeterministicOrderNumber(), 'Walk-In Customer'));
      const [prods, custs, held, rcpts] = await Promise.all([
        posBackend.listProducts(),
        posBackend.listCustomers(),
        posBackend.listHeldOrders(),
        posBackend.listReceipts(),
      ]);
      setProducts(prods);
      setCustomers(custs);
      setHeldOrders(held);
      setReceipts(rcpts);
      toast.success('Demo cart & state reset');
    } catch {
      toast.error('Failed to reset demo');
    }
  }, []);

  const handleAddSampleCart = useCallback(() => {
    if (products.length === 0) return;
    const scanner = products.find((p) => p.sku === 'SKU-4012') || products[0];
    const tape = products.find((p) => p.sku === 'SKU-8810') || products[1];
    if (!scanner || !tape) return;
    const items: CartItem[] = [
      {
        lineKey: buildCartLineKey(scanner.id),
        productId: scanner.id,
        sku: scanner.sku,
        name: scanner.name,
        unitPrice: scanner.unitPrice,
        baseUnitPrice: scanner.unitPrice,
        quantity: 1,
        lineTotal: scanner.unitPrice,
      },
      {
        lineKey: buildCartLineKey(tape.id),
        productId: tape.id,
        sku: tape.sku,
        name: tape.name,
        unitPrice: tape.unitPrice,
        baseUnitPrice: tape.unitPrice,
        quantity: 2,
        lineTotal: roundCurrency(tape.unitPrice * 2),
      },
    ];
    const sub = roundCurrency(scanner.unitPrice + tape.unitPrice * 2);
    const tax = roundCurrency(sub * 0.16);
    setCart({
      orderNumber: buildDeterministicOrderNumber(),
      heldOrderId: null,
      customerName: 'Walk-In Customer',
      customerId: null,
      customerSegment: null,
      promoCodes: [],
      quoteCurrency: 'KES',
      items,
      itemCount: 3,
      subtotal: sub,
      discountRate: 0,
      discountAmount: 0,
      taxRate: 0.16,
      taxAmount: tax,
      totalDue: roundCurrency(sub + tax),
    });
    setScreen('sales');
    toast.success('Sample retail items added to cart');
  }, [products]);

  const hydrateInitial = useCallback(async () => {
    scaceBridge.initOnMount();
    const [loadedSettings, baseUrl] = await Promise.all([
      hydrateLocalHardwareState(),
      scaceBridge.getApiBaseUrl(),
    ]);
    setApiBaseUrl(baseUrl);
    setAuthPortalUrl(scaceBridge.getAuthPortalUrl());

    // 1. Check if demo query parameter is present or stored in session
    if (!inTauri) {
      const searchParams =
        typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const isDemoRequested = Boolean(
        searchParams?.get('demo') === 'true' ||
          searchParams?.get('demo') === '1' ||
          searchParams?.get('mode') === 'demo' ||
          (typeof window !== 'undefined' &&
            window.sessionStorage?.getItem('scace_pos_demo_active') === 'true'),
      );

      if (isDemoRequested) {
        await startDemoSession(
          searchParams?.get('scenario') === 'empty' ? 'empty' : 'retail_items',
        );
        return;
      }
    }

    // 1. WEB RUNTIME: Auth App OAuth 2.1 PKCE or Email Session + Organization & Branch Selection
    if (!inTauri) {
      if (scaceBridge.hasWebOAuthCallback()) {
        setOauthBusy(true);
        setOauthError(null);
        try {
          const session = await scaceBridge.completeWebOAuthCallback();
          if (typeof window !== 'undefined' && window.history?.replaceState) {
            window.history.replaceState({}, '', window.location.pathname);
          }
          // Fetch profile FIRST so scaceSdk.setOrganizationId(...) is applied before listLocations()
          const profile = await scaceBridge.fetchWebProfile();
          const locs = await scaceBridge.listLocations();
          setCloudOnline(true);
          setWebUser(profile.user);
          setOrganizations(profile.organizations);
          setSelectedOrgId(profile.activeOrganizationId);
          setLocations(locs);

          const matchedBranch = session.locationId
            ? locs.find((l) => l.id === session.locationId)
            : undefined;
          if (matchedBranch) {
            scaceBridge.selectWebBranch(matchedBranch.id);
            setActiveLocationId(matchedBranch.id);
            const webShift = buildShiftFromWebState(
              profile.user,
              matchedBranch,
              loadedSettings.registerNumber,
            );
            setShift(webShift);
            const ws = await hydrateCloudWorkspace({
              locationId: matchedBranch.id,
              branchName: matchedBranch.name,
              cashierName: webShift.cashierName,
              knownLocations: locs,
            });
            setScreen('sales');
            if (ws?.hasAvailableShift && ws.status === 'OFF_SHIFT' && ws.canClockIn) {
              toast.info(
                `Shift available (${ws.shiftName || ws.shiftNumber || 'Scheduled'}). Click Clock In in the register bar.`,
              );
            }
          } else {
            setScreen('sign-in');
          }
        } catch (err) {
          const apiErr = scaceBridge.formatError(err);
          setOauthError(apiErr.message);
          setScreen('sign-in');
        } finally {
          setOauthBusy(false);
        }
        return;
      }

      const storedWebSession = scaceBridge.getStoredWebSession();
      if (!storedWebSession) {
        setWebUser(null);
        setScreen('sign-in');
        return;
      }

      try {
        const profile = await scaceBridge.fetchWebProfile();
        const locs = await scaceBridge.listLocations();
        setCloudOnline(true);
        setWebUser(profile.user);
        setOrganizations(profile.organizations);
        setSelectedOrgId(profile.activeOrganizationId);
        setLocations(locs);

        const matchedBranch = storedWebSession.locationId
          ? locs.find((l) => l.id === storedWebSession.locationId)
          : undefined;
        if (matchedBranch) {
          setActiveLocationId(matchedBranch.id);
          const webShift = buildShiftFromWebState(
            profile.user,
            matchedBranch,
            loadedSettings.registerNumber,
          );
          setShift(webShift);
          const ws = await hydrateCloudWorkspace({
            locationId: matchedBranch.id,
            branchName: matchedBranch.name,
            cashierName: webShift.cashierName,
            knownLocations: locs,
          });
          setScreen('sales');
          if (ws?.hasAvailableShift && ws.status === 'OFF_SHIFT' && ws.canClockIn) {
            toast.info(
              `Shift available (${ws.shiftName || ws.shiftNumber || 'Scheduled'}). Click Clock In in the register bar.`,
            );
          }
        } else {
          setScreen('sign-in');
        }
      } catch (err) {
        const apiErr = scaceBridge.formatError(err);
        if (apiErr.statusCode === 401) {
          scaceBridge.signOutWebSession();
          setWebUser(null);
        } else if (apiErr.statusCode === 0) {
          setCloudOnline(false);
        }
        setScreen('sign-in');
      }
      return;
    }

    // 2. DESKTOP RUNTIME: Rust Machine Auth (Setup Code / Device Code) OR User Organization Login
    const [paired, status] = await Promise.all([
      scaceBridge.isPaired(),
      scaceBridge.getMachineAuthStatus(),
    ]);
    setIsPaired(paired);
    setMachineAuthStatus(status);

    if (paired) {
      setDesktopUser(null);
      try {
        const [ctx, locs] = await Promise.all([
          scaceBridge.getDeviceContext(),
          scaceBridge.listLocations().catch(() => [] as ScaceBranchInfo[]),
        ]);
        setCloudOnline(true);
        setDeviceContext(ctx);
        setLocations(locs);
        const branchId = ctx.branch?.id || ctx.device?.locationId || '';
        setActiveLocationId(branchId || null);
        const desktopShift = buildShiftFromContext(ctx);
        setShift(desktopShift);

        if (ctx.isUserCheckedIn || !ctx.requireUserCheckIn) {
          const ws = await hydrateCloudWorkspace({
            locationId: branchId,
            branchName: desktopShift.branchName,
            cashierName: desktopShift.cashierName,
            deviceId: ctx.device?.id,
            knownLocations: locs,
          });
          setScreen('sales');
          if (ws?.hasAvailableShift && ws.status === 'OFF_SHIFT' && ws.canClockIn) {
            toast.info(
              `Shift available (${ws.shiftName || ws.shiftNumber || 'Scheduled'}). Click Clock In in the register bar.`,
            );
          }
        } else {
          setScreen('sign-in');
        }
      } catch (err) {
        const apiErr = scaceBridge.formatError(err);
        if (apiErr.statusCode === 401) {
          await scaceBridge.unpairDevice();
          setIsPaired(false);
          setDeviceContext(null);
          setMachineAuthStatus(null);
          setScreen('sign-in');
        } else if (apiErr.statusCode === 0) {
          setCloudOnline(false);
          setScreen('sign-in');
        } else {
          setScreen('sign-in');
        }
      }
      return;
    }

    if (status.hasUserSession || status.authKind === 'USER_SESSION') {
      setDeviceContext(null);
      try {
        const profile = await scaceBridge.fetchDesktopUserProfile();
        const locs = await scaceBridge.listLocations().catch(() => [] as ScaceBranchInfo[]);
        setCloudOnline(true);
        setDesktopUser(profile.user);
        setOrganizations(profile.organizations);
        setSelectedOrgId(profile.activeOrganizationId);
        setLocations(locs);

        const matchedBranch = status.boundLocationId
          ? locs.find((l) => l.id === status.boundLocationId)
          : undefined;
        if (matchedBranch) {
          setActiveLocationId(matchedBranch.id);
          const desktopUserShift = buildShiftFromWebState(
            profile.user,
            matchedBranch,
            loadedSettings.registerNumber,
          );
          setShift(desktopUserShift);
          const ws = await hydrateCloudWorkspace({
            locationId: matchedBranch.id,
            branchName: matchedBranch.name,
            cashierName: desktopUserShift.cashierName,
            knownLocations: locs,
          });
          setScreen('sales');
          if (ws?.hasAvailableShift && ws.status === 'OFF_SHIFT' && ws.canClockIn) {
            toast.info(
              `Shift available (${ws.shiftName || ws.shiftNumber || 'Scheduled'}). Click Clock In in the register bar.`,
            );
          }
        } else {
          setScreen('sign-in');
        }
      } catch (err) {
        const apiErr = scaceBridge.formatError(err);
        if (apiErr.statusCode === 401) {
          await scaceBridge.signOutDesktopUser().catch(() => undefined);
          setDesktopUser(null);
          setMachineAuthStatus(null);
          setScreen('sign-in');
        } else if (apiErr.statusCode === 0) {
          setCloudOnline(false);
          setScreen('sign-in');
        } else {
          setScreen('sign-in');
        }
      }
      return;
    }

    setDeviceContext(null);
    setDesktopUser(null);
    setScreen('sign-in');
  }, [hydrateCloudWorkspace, hydrateLocalHardwareState, inTauri]);

  useEffect(() => {
    onScaceSessionExpired((err) => {
      if (err.statusCode === 401 || err.code === 'DEVICE_CHECKIN_REQUIRED') {
        if (inTauri) {
          if (isPaired) {
            setDeviceContext((prev) =>
              prev ? { ...prev, isUserCheckedIn: false, operator: null } : null,
            );
            setScreen('sign-in');
            toast.info('Operator session expired. Enter your cashier PIN or badge to resume.');
          } else {
            void scaceBridge.signOutDesktopUser().catch(() => undefined);
            setDesktopUser(null);
            setActiveLocationId(null);
            setScreen('sign-in');
            toast.info('Your organization session expired. Please sign in again.');
          }
        } else {
          scaceBridge.signOutWebSession();
          setWebUser(null);
          setActiveLocationId(null);
          setScreen('sign-in');
          toast.info('Your Scace Auth session expired. Please sign in again.');
        }
      }
    });
    return () => onScaceSessionExpired(null);
  }, [inTauri, isPaired]);

  useEffect(() => {
    hydrateInitial()
      .catch((err) => {
        capturePosException(err, { area: 'terminal-init' });
        toast.error(err instanceof Error ? err.message : 'Failed to initialize Scace POS');
      })
      .finally(() => setLoading(false));
  }, [hydrateInitial]);

  useEffect(() => {
    const canFetchCloud = inTauri
      ? isPaired || Boolean(desktopUser && activeLocationId)
      : Boolean(webUser && activeLocationId);
    if (!canFetchCloud || !selectedDeliveryId) {
      setDeliveryAttachments([]);
      return;
    }
    scaceBridge
      .listDeliveryAttachments(selectedDeliveryId)
      .then(setDeliveryAttachments)
      .catch(() => undefined);
  }, [inTauri, isPaired, desktopUser, webUser, activeLocationId, selectedDeliveryId]);

  const recalculateCloudCart = useCallback(
    async (
      nextItems: CartItem[],
      customer: { id?: string | null; name: string; segment?: string | null },
      promoCodes: string[],
      overrides?: {
        orderNumber?: string;
        heldOrderId?: string | null;
        cartDiscount?: ManualDiscount | null;
      },
    ) => {
      const itemCount = nextItems.reduce((sum, i) => sum + i.quantity, 0);
      const localSubtotal = roundCurrency(nextItems.reduce((sum, i) => sum + i.lineTotal, 0));

      const nextOrderNumber =
        overrides?.orderNumber ??
        (cart.items.length > 0 && cart.orderNumber.startsWith('POS-')
          ? cart.orderNumber
          : buildDeterministicOrderNumber());
      const nextHeldOrderId =
        overrides?.heldOrderId !== undefined ? overrides.heldOrderId : (cart.heldOrderId ?? null);

      const effectiveCartDiscount =
        overrides?.cartDiscount !== undefined
          ? overrides.cartDiscount
          : (cart.cartDiscount ?? null);
      const calcManualTotals = (
        itemsList: CartItem[],
        cartDisc: ManualDiscount | null,
        quotedSubtotal: number,
        quotedDiscount: number,
        quotedTax: number,
      ) => {
        const lineManualSum = itemsList.reduce((sum, item) => {
          const unit = typeof item.overrideUnitPrice === 'number' ? item.overrideUnitPrice : item.unitPrice;
          const lineBase = roundCurrency(unit * item.quantity);
          if (!item.manualDiscount || item.manualDiscount.value <= 0) return sum;
          const d =
            item.manualDiscount.type === 'PERCENT'
              ? roundCurrency((lineBase * Math.min(100, item.manualDiscount.value)) / 100)
              : roundCurrency(Math.min(lineBase, item.manualDiscount.value));
          return sum + d;
        }, 0);
        const subtotalAfterTierAndLine = Math.max(
          0,
          roundCurrency(quotedSubtotal - quotedDiscount - lineManualSum),
        );
        const cartManual =
          cartDisc && cartDisc.value > 0
            ? cartDisc.type === 'PERCENT'
              ? roundCurrency((subtotalAfterTierAndLine * Math.min(100, cartDisc.value)) / 100)
              : roundCurrency(Math.min(subtotalAfterTierAndLine, cartDisc.value))
            : 0;
        const manualDiscountAmount = roundCurrency(lineManualSum + cartManual);
        const hasManualAdjustment =
          Boolean(cartDisc && cartDisc.value > 0) ||
          itemsList.some(
            (i) =>
              typeof i.overrideUnitPrice === 'number' ||
              Boolean(i.manualDiscount && i.manualDiscount.value > 0),
          );
        const totalDiscount = roundCurrency(quotedDiscount + manualDiscountAmount);
        const totalDue = Math.max(0, roundCurrency(quotedSubtotal - totalDiscount + quotedTax));
        return {
          manualDiscountAmount,
          hasManualAdjustment,
          discountAmount: totalDiscount,
          totalDue,
        };
      };

      const localManual = calcManualTotals(nextItems, effectiveCartDiscount, localSubtotal, 0, 0);
      const baseCart: CartState = {
        orderNumber: nextOrderNumber,
        heldOrderId: nextHeldOrderId,
        customerName: customer.name,
        customerId: customer.id ?? null,
        customerSegment: customer.segment ?? null,
        promoCodes,
        cartDiscount: effectiveCartDiscount,
        manualDiscountAmount: localManual.manualDiscountAmount,
        hasManualAdjustment: localManual.hasManualAdjustment,
        quoteCurrency: 'KES',
        items: nextItems,
        itemCount,
        subtotal: localSubtotal,
        discountRate: 0,
        discountAmount: localManual.discountAmount,
        taxRate: 0,
        taxAmount: 0,
        totalDue: localManual.totalDue,
      };
      setCart(baseCart);

      if (nextItems.length === 0) {
        setManagerApprovedPin('');
        return;
      }

      if (isDemoMode) {
        const promoRate = promoCodes.some((c) => /demo10|scace10|save10/i.test(c)) ? 0.1 : 0;
        const segmentRate = customer.segment?.toLowerCase() === 'corporate' ? 0.05 : 0;
        const autoDiscountRate = Math.min(0.25, promoRate + segmentRate);
        const autoDiscountAmount = roundCurrency(localSubtotal * autoDiscountRate);
        const taxableBase = Math.max(0, roundCurrency(localSubtotal - autoDiscountAmount));
        const taxAmount = roundCurrency(taxableBase * 0.16);
        const manual = calcManualTotals(
          nextItems,
          effectiveCartDiscount,
          localSubtotal,
          autoDiscountAmount,
          taxAmount,
        );
        setCart({
          ...baseCart,
          discountRate: autoDiscountRate,
          discountAmount: manual.discountAmount,
          manualDiscountAmount: manual.manualDiscountAmount,
          hasManualAdjustment: manual.hasManualAdjustment,
          taxRate: 0.16,
          taxAmount,
          totalDue: manual.totalDue,
        });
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
        setCart((prev) => {
          const nextSubtotal = quoted.subtotal || prev.subtotal;
          const manual = calcManualTotals(
            prev.items,
            prev.cartDiscount ?? null,
            nextSubtotal,
            quoted.discountAmount,
            quoted.taxAmount,
          );
          return {
            ...prev,
            subtotal: nextSubtotal,
            discountAmount: manual.discountAmount,
            manualDiscountAmount: manual.manualDiscountAmount,
            hasManualAdjustment: manual.hasManualAdjustment,
            taxAmount: quoted.taxAmount,
            totalDue: manual.totalDue,
            quoteCurrency: quoted.currency,
          };
        });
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
    [cart.cartDiscount, cart.heldOrderId, cart.items.length, cart.orderNumber, isDemoMode],
  );

  const handleAddToCart = useCallback(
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
        await handleAddToCart(matchedProduct.id, {
          variantId: matchedVariantId,
          quantity: 1,
        });
        toast.success(`Scanned ${code} (${source})`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Unknown barcode ${code}`);
      }
    },
    [handleAddToCart, products],
  );

  useBarcodeScanner(screen === 'sales', handleScanBarcode);

  // --- Web Auth Handlers (OAuth PKCE & Email/Password) ---
  const handleStartWebOAuth = async (params: { apiBaseUrl: string; authPortalUrl: string }) => {
    setApiBaseUrl(params.apiBaseUrl);
    setAuthPortalUrl(params.authPortalUrl);
    setOauthError(null);
    const authorizeUrl = await scaceBridge.startWebOAuth({
      apiBaseUrl: params.apiBaseUrl,
      authPortalUrl: params.authPortalUrl,
      organizationId: selectedOrgId ?? undefined,
    });
    window.location.assign(authorizeUrl);
  };

  const handleSignInWebWithEmail = async (input: ScaceUserSignInInput) => {
    const apiUrl = input.apiBaseUrl?.trim() || apiBaseUrl || DEFAULT_SCACE_API_URL;
    setApiBaseUrl(apiUrl);
    setOauthError(null);
    const profile = await scaceBridge.signInWebWithEmail({ ...input, apiBaseUrl: apiUrl });
    const locs = await scaceBridge.listLocations().catch(() => [] as ScaceBranchInfo[]);
    setCloudOnline(true);
    setWebUser(profile.user);
    setOrganizations(profile.organizations);
    setSelectedOrgId(profile.activeOrganizationId);
    setLocations(locs);
    setActiveLocationId(null);
    toast.success(`Signed in as ${profile.user.name || profile.user.email || 'Operator'}`);
  };

  const handleSelectWebOrganization = async (orgId: string) => {
    setSelectedOrgId(orgId);
    setActiveLocationId(null);
    setLocationsLoading(true);
    try {
      const res = await scaceBridge.switchWebOrganization(orgId);
      if (res.requiresOAuthReauth && res.authorizeUrl) {
        window.location.assign(res.authorizeUrl);
        return;
      }
      setLocations(res.locations);
    } catch (err) {
      toast.error(scaceBridge.formatError(err).message);
    } finally {
      setLocationsLoading(false);
    }
  };

  const handleConfirmWebBranch = async (locId: string) => {
    const matched = locations.find((l) => l.id === locId);
    if (!matched || !webUser) {
      throw new Error('Select a valid branch to open the web register.');
    }
    scaceBridge.selectWebBranch(matched.id);
    setActiveLocationId(matched.id);
    const webShift = buildShiftFromWebState(webUser, matched, settings.registerNumber);
    setShift(webShift);
    const ws = await hydrateCloudWorkspace({
      locationId: matched.id,
      branchName: matched.name,
      cashierName: webShift.cashierName,
      knownLocations: locations,
    });
    setScreen('sales');
    toast.success(`Opened register at ${matched.name}`);
    if (ws?.hasAvailableShift && ws.status === 'OFF_SHIFT' && ws.canClockIn) {
      toast.info(
        `Shift available (${ws.shiftName || ws.shiftNumber || 'Scheduled'}). Click Clock In in the register bar.`,
      );
    }
  };

  const handleSignOutWeb = async () => {
    scaceBridge.signOutWebSession();
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem('scace_pos_demo_active');
    }
    setIsDemoMode(false);
    setWebUser(null);
    setOrganizations([]);
    setSelectedOrgId(null);
    setLocations([]);
    setActiveLocationId(null);
    setShiftWorkspace(null);
    setShift(EMPTY_SHIFT);
    setScreen('sign-in');
    toast.info('Signed out of Scace Auth');
  };

  // --- Desktop Machine Auth Handlers ---
  const handlePairTerminal = async (input: ScacePairingInput) => {
    const ctx = await scaceBridge.initializeDevice(input);
    const [status, locs] = await Promise.all([
      scaceBridge.getMachineAuthStatus(),
      scaceBridge.listLocations().catch(() => [] as ScaceBranchInfo[]),
    ]);
    setApiBaseUrl(input.apiBaseUrl?.trim() || DEFAULT_SCACE_API_URL);
    setIsPaired(true);
    setMachineAuthStatus(status);
    setCloudOnline(true);
    setDeviceContext(ctx);
    setLocations(locs);
    const branchId =
      ctx.branch?.id ||
      (ctx.device?.locationId ? String(ctx.device.locationId) : '') ||
      '';
    setActiveLocationId(branchId || null);
    const nextShift = buildShiftFromContext(ctx);
    setShift(nextShift);
    toast.success(`Paired terminal to ${ctx.branch?.name ?? 'Scace Cloud'}`);

    if (!ctx.requireUserCheckIn || ctx.isUserCheckedIn) {
      await hydrateCloudWorkspace({
        locationId: branchId,
        branchName: nextShift.branchName,
        cashierName: nextShift.cashierName,
        deviceId: ctx.device?.id ? String(ctx.device.id) : undefined,
        knownLocations: locs,
      });
      setScreen('sales');
    }
  };

  const handleStartDeviceCode = async (params: {
    apiBaseUrl: string;
    organizationSlug?: string;
    terminalName?: string;
  }) => {
    setApiBaseUrl(params.apiBaseUrl);
    return scaceBridge.startDeviceCodeFlow({
      apiBaseUrl: params.apiBaseUrl,
      organizationSlug: params.organizationSlug,
      terminalName: params.terminalName,
    });
  };

  const handlePollDeviceCode = async (deviceCode: string) => {
    const res = await scaceBridge.pollDeviceCodeToken(deviceCode);
    if (res.status.toUpperCase() === 'APPROVED') {
      const [status, ctx, locs] = await Promise.all([
        scaceBridge.getMachineAuthStatus(),
        res.context ? Promise.resolve(res.context) : scaceBridge.getDeviceContext(),
        scaceBridge.listLocations().catch(() => [] as ScaceBranchInfo[]),
      ]);
      setIsPaired(true);
      setMachineAuthStatus(status);
      setCloudOnline(true);
      setDeviceContext(ctx);
      setLocations(locs);
      const branchId = ctx.branch?.id || ctx.device?.locationId || '';
      setActiveLocationId(branchId || null);
      const nextShift = buildShiftFromContext(ctx);
      setShift(nextShift);
      toast.success(`Terminal authorized for ${ctx.branch?.name ?? 'Scace Cloud'}`);

      if (!ctx.requireUserCheckIn || ctx.isUserCheckedIn) {
        await hydrateCloudWorkspace({
          locationId: branchId,
          branchName: nextShift.branchName,
          cashierName: nextShift.cashierName,
          deviceId: ctx.device?.id,
          knownLocations: locs,
        });
        setScreen('sales');
      }
    }
    return { status: res.status, message: res.message };
  };

  const handleOperatorCheckIn = async (input: ScaceCheckInInput) => {
    const ctx = await scaceBridge.operatorCheckIn(input);
    const locs =
      locations.length > 0
        ? locations
        : await scaceBridge.listLocations().catch(() => [] as ScaceBranchInfo[]);
    setCloudOnline(true);
    setDeviceContext(ctx);
    setLocations(locs);
    const branchId = ctx.branch?.id || ctx.device?.locationId || activeLocationId || '';
    setActiveLocationId(branchId || null);
    const nextShift = buildShiftFromContext(ctx);
    setShift(nextShift);
    await hydrateCloudWorkspace({
      locationId: branchId,
      branchName: nextShift.branchName,
      cashierName: nextShift.cashierName,
      deviceId: ctx.device?.id,
      knownLocations: locs,
    });
    setScreen('sales');
    toast.success(`Checked in as ${ctx.operator?.displayName || ctx.operator?.name || 'Cashier'}`);
  };

  const handleUnpairTerminal = async () => {
    await scaceBridge.unpairDevice();
    setIsPaired(false);
    setDesktopUser(null);
    setDeviceContext(null);
    setMachineAuthStatus(null);
    setShiftWorkspace(null);
    setActiveLocationId(null);
    setShift(EMPTY_SHIFT);
    setScreen('sign-in');
    toast.info('Terminal unpaired from Scace Cloud');
  };

  // --- Desktop User Organization Sign-In Handlers ---
  const handleSignInDesktopUser = async (input: ScaceUserSignInInput) => {
    const apiUrl = input.apiBaseUrl?.trim() || apiBaseUrl || DEFAULT_SCACE_API_URL;
    setApiBaseUrl(apiUrl);
    const profile = await scaceBridge.signInDesktopUser({ ...input, apiBaseUrl: apiUrl });
    const [status, locs] = await Promise.all([
      scaceBridge.getMachineAuthStatus(),
      scaceBridge.listLocations().catch(() => [] as ScaceBranchInfo[]),
    ]);
    setIsPaired(false);
    setDeviceContext(null);
    setMachineAuthStatus(status);
    setCloudOnline(true);
    setDesktopUser(profile.user);
    setOrganizations(profile.organizations);
    setSelectedOrgId(profile.activeOrganizationId);
    setLocations(locs);
    setActiveLocationId(null);
    toast.success(`Signed in as ${profile.user.name || profile.user.email || 'Operator'}`);
  };

  const handleSelectDesktopOrganization = async (orgId: string) => {
    setSelectedOrgId(orgId);
    setActiveLocationId(null);
    setLocationsLoading(true);
    try {
      const [locs, status] = await Promise.all([
        scaceBridge.selectDesktopOrganization(orgId),
        scaceBridge.getMachineAuthStatus(),
      ]);
      setLocations(locs);
      setMachineAuthStatus(status);
    } catch (err) {
      toast.error(scaceBridge.formatError(err).message);
    } finally {
      setLocationsLoading(false);
    }
  };

  const handleConfirmDesktopBranch = async (locId: string) => {
    const matched = locations.find((l) => l.id === locId);
    if (!matched || !desktopUser) {
      throw new Error('Select a valid branch to open the desktop register.');
    }
    await scaceBridge.selectDesktopBranch(matched.id);
    setActiveLocationId(matched.id);
    const desktopUserShift = buildShiftFromWebState(
      desktopUser,
      matched,
      settings.registerNumber,
    );
    setShift(desktopUserShift);
    const ws = await hydrateCloudWorkspace({
      locationId: matched.id,
      branchName: matched.name,
      cashierName: desktopUserShift.cashierName,
      knownLocations: locations,
    });
    setScreen('sales');
    toast.success(`Opened register at ${matched.name}`);
    if (ws?.hasAvailableShift && ws.status === 'OFF_SHIFT' && ws.canClockIn) {
      toast.info(
        `Shift available (${ws.shiftName || ws.shiftNumber || 'Scheduled'}). Click Clock In in the register bar.`,
      );
    }
  };

  const handleSignOutDesktopUser = async () => {
    await scaceBridge.signOutDesktopUser();
    setDesktopUser(null);
    setOrganizations([]);
    setSelectedOrgId(null);
    setLocations([]);
    setActiveLocationId(null);
    setShiftWorkspace(null);
    setMachineAuthStatus(null);
    setShift(EMPTY_SHIFT);
    setScreen('sign-in');
    toast.info('Signed out of Desktop session');
  };

  const handleRefreshLocations = async () => {
    setLocationsLoading(true);
    try {
      const locs = await scaceBridge.listLocations();
      setLocations(locs);
    } catch (err) {
      toast.error(scaceBridge.formatError(err).message);
    } finally {
      setLocationsLoading(false);
    }
  };

  const handleLockTerminal = async () => {
    if (inTauri && isPaired) {
      await scaceBridge.operatorCheckOut('LOCK_TERMINAL').catch(() => undefined);
      setDeviceContext((prev) =>
        prev ? { ...prev, isUserCheckedIn: false, operator: null } : null,
      );
      setScreen('sign-in');
      toast.info('Operator checked out · Terminal locked');
      return;
    }

    setScreen('sign-in');
    toast.info('Select branch workspace');
  };

  const handleSafeAddToCart = async (productId: string, selection?: AddToCartSelection) => {
    try {
      await handleAddToCart(productId, selection);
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
      let nextItems: CartItem[];
      if (quantity <= 0) {
        nextItems = cart.items.filter((i) => (i.lineKey || i.productId) !== lineKeyOrProductId);
      } else {
        const targetLine = cart.items.find((i) => (i.lineKey || i.productId) === lineKeyOrProductId);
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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update quantity');
    }
  };

  const handleSelectCustomer = async (customerName: string) => {
    if (customerName === 'Walk-In Customer') {
      await recalculateCloudCart(
        cart.items,
        {
          id: null,
          name: 'Walk-In Customer',
          segment: null,
        },
        cart.promoCodes ?? [],
      );
      return;
    }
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
  };

  const handleAttachCustomerToCart = async (customerName: string) => {
    await handleSelectCustomer(customerName);
    setScreen('sales');
    toast.success(`Attached ${customerName} to active sale`);
  };

  const handleAddCustomer = async (req: NewCustomerRequest) => {
    if (isDemoMode) {
      const demoCustomer: Customer = {
        id: `demo-cust-${Date.now()}`,
        accountId: req.accountId || `CUST-${Math.floor(200 + Math.random() * 799)}`,
        name: req.name,
        phone: req.phone || '',
        email: req.email || '',
        accountType: req.accountType,
        priceTier: req.priceTier || 'Standard',
        creditLimit: req.creditLimit ?? 0,
        lifetimeSpend: 0,
        balanceDue: 0,
        taxId: req.taxId || '',
      };
      setCustomers((prev) => [demoCustomer, ...prev]);
      toast.success(`Customer ${demoCustomer.name} added (demo sandbox)`);
      return;
    }
    const created = await scaceBridge.createCustomer({
      name: req.name,
      phone: req.phone || undefined,
      email: req.email || undefined,
      type: req.accountType === 'Corporate' ? 'BUSINESS' : 'INDIVIDUAL',
      customerSegment: req.priceTier || 'Standard',
      creditLimit: req.creditLimit,
      taxId: req.taxId || undefined,
      code: req.accountId || undefined,
    });
    const updatedList = await scaceBridge.fetchCustomers();
    setCustomers(updatedList);
    toast.success(`Customer ${created.name} saved to Scace Cloud`);
  };

  const handleQuickCreateCustomer = async (input: { name: string; phone?: string }) => {
    if (isDemoMode) {
      const demoCustomer: Customer = {
        id: `demo-cust-${Date.now()}`,
        accountId: `CUST-${Math.floor(200 + Math.random() * 799)}`,
        name: input.name,
        phone: input.phone || '',
        email: '',
        accountType: 'Retail',
        priceTier: 'Standard',
        creditLimit: 0,
        lifetimeSpend: 0,
        balanceDue: 0,
        taxId: '',
      };
      setCustomers((prev) => [demoCustomer, ...prev]);
      await recalculateCloudCart(
        cart.items,
        { id: demoCustomer.id, name: demoCustomer.name, segment: demoCustomer.priceTier },
        cart.promoCodes ?? [],
      );
      toast.success(`Added and attached ${demoCustomer.name} (demo)`);
      return;
    }
    const created = await scaceBridge.createCustomer({
      name: input.name,
      phone: input.phone,
      type: 'INDIVIDUAL',
      customerSegment: 'Standard',
    });
    setCustomers((prev) => [created, ...prev]);
    await recalculateCloudCart(
      cart.items,
      { id: created.id, name: created.name, segment: created.priceTier },
      cart.promoCodes ?? [],
    );
    toast.success(`Added and attached ${created.name}`);
  };

  const handleCreateCustomerForPreorder = async (input: {
    name: string;
    phone?: string;
    email?: string;
    accountType: 'Retail' | 'Corporate';
  }): Promise<Customer> => {
    if (isDemoMode) {
      const demoCustomer: Customer = {
        id: `demo-cust-${Date.now()}`,
        accountId: `CUST-${Math.floor(200 + Math.random() * 799)}`,
        name: input.name,
        phone: input.phone || '',
        email: input.email || '',
        accountType: input.accountType,
        priceTier: input.accountType === 'Corporate' ? 'Corporate' : 'Standard',
        creditLimit: 0,
        lifetimeSpend: 0,
        balanceDue: 0,
        taxId: '',
      };
      setCustomers((prev) => [demoCustomer, ...prev]);
      toast.success(`Customer ${demoCustomer.name} created (demo)`);
      return demoCustomer;
    }
    const created = await scaceBridge.createCustomer({
      name: input.name,
      phone: input.phone,
      email: input.email,
      type: input.accountType === 'Corporate' ? 'BUSINESS' : 'INDIVIDUAL',
      customerSegment: input.accountType === 'Corporate' ? 'Corporate' : 'Standard',
    });
    setCustomers((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
    toast.success(`Customer ${created.name} created and attached`);
    return created;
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
    if (!activeLocationId) {
      throw new Error('Select an active branch before requesting replenishment stock.');
    }
    const matchedItem =
      (req.itemId && products.find((p) => p.id === req.itemId)) ||
      products.find((p) => p.sku === req.sku) ||
      products[0];
    const fromLocationId =
      req.fromLocationId ||
      locations.find((l) => l.id !== activeLocationId)?.id;
    if (!fromLocationId) {
      throw new Error('Choose a source branch for the transfer request.');
    }
    if (!matchedItem) {
      throw new Error('Select a valid catalog item.');
    }

    const createdRows = await scaceBridge.createStockTransferRequest({
      request: req,
      fromLocationId,
      toLocationId: activeLocationId,
      itemId: matchedItem.id,
    });
    const updatedRequests = await scaceBridge.listStockRequests(activeLocationId);
    setStockRequests(updatedRequests);
    toast.success(
      `Stock request ${createdRows[0]?.requestId || req.requestId} submitted to ${req.sourceWarehouse}`,
    );
  };

  const handleReceiveTransfer = async (transfer: ScaceStockTransfer) => {
    const linesPayload = transfer.lines.map((line) => ({
      itemId: line.itemId,
      receivedGoodQty: Math.max(0, line.dispatchedQty ?? line.quantity),
      damagedQty: 0,
    }));
    await scaceBridge.receiveStockTransfer(transfer.id, {
      lines: linesPayload,
      notes: `Received at ${shift.branchName} by ${shift.cashierName}`,
    });
    const [updatedTransfers, refreshedProducts] = await Promise.all([
      scaceBridge.listIncomingTransfers(activeLocationId || undefined),
      activeLocationId
        ? scaceBridge
            .fetchCatalogAndStock(activeLocationId)
            .then((base) =>
              locations.length > 1
                ? scaceBridge.enrichProductsWithMultiBranchStock(base, locations, activeLocationId)
                : base,
            )
        : Promise.resolve(products),
    ]);
    setIncomingTransfers(updatedTransfers);
    setProducts(refreshedProducts);
    toast.success(`Transfer ${transfer.transferNumber} received into ${shift.branchName}`);
  };

  const handleInspectDelivery = async (deliveryId: string) => {
    setSelectedDeliveryId(deliveryId);
    setScreen('stock-receiving');
    try {
      const [freshDelivery, freshAttachments] = await Promise.all([
        scaceBridge.getDelivery(deliveryId),
        scaceBridge.listDeliveryAttachments(deliveryId),
      ]);
      setDeliveries((prev) => prev.map((d) => (d.id === deliveryId ? freshDelivery : d)));
      setDeliveryAttachments(freshAttachments);
    } catch {
      // Keep list data if detail fetch is transiently unavailable
    }
  };

  const handleAcceptDeliveryQc = async (order: DeliveryOrder) => {
    const updatedOrder = await scaceBridge.submitDeliveryQcAndAccept(order, {
      acceptAfterQc: true,
      locationId: activeLocationId || undefined,
      isDiscrepancy: false,
    });
    const [updatedDeliveries, updatedProducts] = await Promise.all([
      scaceBridge.listDeliveries(activeLocationId || undefined),
      activeLocationId
        ? scaceBridge
            .fetchCatalogAndStock(activeLocationId)
            .then((base) =>
              locations.length > 1
                ? scaceBridge.enrichProductsWithMultiBranchStock(base, locations, activeLocationId)
                : base,
            )
        : Promise.resolve(products),
    ]);
    setDeliveries(updatedDeliveries);
    setProducts(updatedProducts);
    toast.success(`${updatedOrder.poNumber} accepted and posted to ${shift.branchName}`);
  };

  const handleFlagDeliveryDiscrepancy = async (order: DeliveryOrder) => {
    const updatedOrder = await scaceBridge.submitDeliveryQcAndAccept(order, {
      acceptAfterQc: false,
      locationId: activeLocationId || undefined,
      isDiscrepancy: true,
    });
    const updatedDeliveries = await scaceBridge.listDeliveries(activeLocationId || undefined);
    setDeliveries(updatedDeliveries);
    toast.warning(`Discrepancy recorded on ${updatedOrder.poNumber}`);
  };

  const handleAddDeliveryAttachment = async (req: NewDeliveryAttachmentRequest) => {
    const created = await scaceBridge.uploadDeliveryAttachment(req);
    const [updatedAttachments, updatedDeliveries] = await Promise.all([
      scaceBridge.listDeliveryAttachments(req.deliveryId),
      scaceBridge.listDeliveries(activeLocationId || undefined),
    ]);
    setDeliveryAttachments(updatedAttachments);
    setDeliveries(updatedDeliveries);
    toast.success(`Attached ${created.fileName}`);
  };

  const handleDeleteDeliveryAttachment = async (attachmentId: string) => {
    if (!selectedDeliveryId) return;
    await scaceBridge.deleteDeliveryAttachment(selectedDeliveryId, attachmentId);
    const [updatedAttachments, updatedDeliveries] = await Promise.all([
      scaceBridge.listDeliveryAttachments(selectedDeliveryId),
      scaceBridge.listDeliveries(activeLocationId || undefined),
    ]);
    setDeliveryAttachments(updatedAttachments);
    setDeliveries(updatedDeliveries);
    toast.info('Attachment removed');
  };

  const handleMobileAttachmentReceived = useCallback(
    async (attachment: DeliveryAttachment, alreadyPersisted: boolean) => {
      if (!alreadyPersisted) {
        await scaceBridge.uploadDeliveryAttachment({
          deliveryId: attachment.deliveryId,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
          dataUrl: attachment.dataUrl,
          source: 'android-qr',
        });
      }
      const [updatedAttachments, updatedDeliveries] = await Promise.all([
        scaceBridge.listDeliveryAttachments(attachment.deliveryId),
        scaceBridge.listDeliveries(activeLocationId || undefined),
      ]);
      setDeliveryAttachments(updatedAttachments);
      setDeliveries(updatedDeliveries);
      toast.success(`Received ${attachment.fileName} from Android phone`);
    },
    [activeLocationId],
  );

  const handleClearCart = async () => {
    setCart(createEmptyCart(buildDeterministicOrderNumber(), 'Walk-In Customer'));
    toast.info('Cart cleared');
  };

  const handleHoldSale = async () => {
    try {
      if (cart.items.length === 0) return;
      if (isDemoMode) {
        const orderNumber = cart.orderNumber.startsWith('POS-')
          ? cart.orderNumber
          : buildDeterministicOrderNumber();
        const held: HeldOrder = {
          id: `demo-held-${Date.now()}`,
          orderNumber,
          customerName: cart.customerName,
          customerId: cart.customerId ?? null,
          promoCodes: cart.promoCodes ?? [],
          parkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          items: cart.items.map((i) => ({ ...i })),
          totalAmount: cart.totalDue,
        };
        setHeldOrders((prev) => [held, ...prev]);
        setCart(createEmptyCart(buildDeterministicOrderNumber(), 'Walk-In Customer'));
        toast.success(`Sale ${held.orderNumber} parked in Held Orders`);
        return;
      }
      if (!activeLocationId) {
        throw new Error('Select an active branch before parking an order.');
      }
      const parked = await scaceBridge.holdOrder({
        heldOrderId: cart.heldOrderId,
        orderNumber: cart.orderNumber.startsWith('POS-')
          ? cart.orderNumber
          : buildDeterministicOrderNumber(),
        locationId: activeLocationId,
        customerId: cart.customerId ?? null,
        promoCodes: cart.promoCodes ?? [],
        items: cart.items,
      });
      const updatedHeld = await scaceBridge.listHeldOrders(activeLocationId);
      setHeldOrders(updatedHeld);
      setCart(createEmptyCart(buildDeterministicOrderNumber(), 'Walk-In Customer'));
      toast.success(`Sale ${parked.orderNumber} parked in Held Orders`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to hold sale');
    }
  };

  const handleResumeHeldOrder = async (heldId: string) => {
    const target = heldOrders.find((h) => h.id === heldId);
    if (!target) return;
    const resumedItems: CartItem[] = target.items.map((i) => ({
      ...i,
      lineTotal: roundCurrency(i.unitPrice * i.quantity),
    }));
    const cust =
      (target.customerId && customers.find((c) => c.id === target.customerId)) ||
      customers.find((c) => c.name === target.customerName);
    setHeldOrders((prev) => prev.filter((h) => h.id !== heldId));
    await recalculateCloudCart(
      resumedItems,
      {
        id: cust?.id ?? target.customerId ?? null,
        name: target.customerName,
        segment: cust?.priceTier ?? null,
      },
      target.promoCodes ?? [],
      {
        orderNumber: target.orderNumber.replace(/^#/, ''),
        heldOrderId: target.id,
      },
    );
    setScreen('sales');
    toast.success(`Resumed ${target.orderNumber}`);
  };

  const handleDiscardHeldOrder = async (heldId: string) => {
    if (isDemoMode) {
      setHeldOrders((prev) => prev.filter((h) => h.id !== heldId));
      toast.info('Held order discarded');
      return;
    }
    await scaceBridge.discardHeldOrder(heldId);
    const updatedHeld = await scaceBridge.listHeldOrders(activeLocationId || undefined);
    setHeldOrders(updatedHeld);
    toast.info('Held order discarded');
  };

  const dispatchReceiptThermalOutput = useCallback(
    async (receipt: Receipt) => {
      const isCash = receipt.tenderMethod === 'Cash';
      if (!settings.autoPrintReceipt) {
        if (isCash && settings.autoOpenDrawer) {
          const drawerRes = await posBackend.openCashDrawer().catch(() => null);
          if (drawerRes?.ok && (inTauri || drawerRes.message.includes('ESC/POS'))) {
            toast.success(drawerRes.message);
          }
        }
        return;
      }

      const hwRes = await posBackend.printReceiptPayload(
        receipt,
        settings,
        isCash && settings.autoOpenDrawer,
      );
      await refreshPrintJobs();

      if (hwRes.ok && !hwRes.fallbackToBrowser) {
        toast.success(hwRes.message);
        return;
      }

      setPreviewFallbackReason(hwRes.ok ? null : hwRes.message);
      setPreviewZReport(null);
      setPreviewSettingsOverride(null);
      setPreviewReceipt(receipt);
    },
    [inTauri, refreshPrintJobs, settings],
  );

  const finalizeCloudReceipt = useCallback(
    async (receipt: Receipt) => {
      setReceipts((prev) => [receipt, ...prev.filter((r) => r.id !== receipt.id)]);
      setCart(createEmptyCart(buildDeterministicOrderNumber(), 'Walk-In Customer'));
      setManagerApprovedPin('');
      toast.success(`Sale ${receipt.receiptNumber} completed`);

      if (activeLocationId) {
        void refreshActiveWorkspace().catch(() => undefined);
      }
      await dispatchReceiptThermalOutput(receipt);
    },
    [activeLocationId, dispatchReceiptThermalOutput, refreshActiveWorkspace],
  );

  const decrementDemoStock = useCallback((items: CartItem[]) => {
    setProducts((prev) =>
      prev.map((prod) => {
        const matches = items.filter((item) => item.productId === prod.id);
        if (matches.length === 0 || prod.isService) return prod;
        const totalQty = matches.reduce((sum, item) => sum + item.quantity, 0);
        const nextVariants = prod.variants?.map((variant) => {
          const vQty = matches
            .filter((item) => item.variantId === variant.id)
            .reduce((sum, item) => sum + item.quantity, 0);
          return vQty > 0
            ? { ...variant, stockCount: Math.max(0, variant.stockCount - vQty) }
            : variant;
        });
        return {
          ...prod,
          stockCount: Math.max(0, prod.stockCount - totalQty),
          ...(nextVariants ? { variants: nextVariants } : {}),
        };
      }),
    );
  }, []);

  const computeDemoZReport = useCallback((): ZReportSummary => {
    const activeReceipts = receipts.filter((r) => r.status !== 'Refunded');
    const refundedCount = receipts.filter((r) => r.status === 'Refunded').length;
    let cashTotal = 0;
    let mpesaTotal = 0;
    let cardTotal = 0;
    for (const r of activeReceipts) {
      if (r.tenders && r.tenders.length > 0) {
        for (const t of r.tenders) {
          if (t.channel === 'CASH') cashTotal += t.amount;
          else if (t.channel === 'CARD') cardTotal += t.amount;
          else mpesaTotal += t.amount;
        }
      } else if (r.tenderMethod === 'Cash') {
        cashTotal += r.totalAmount;
      } else if (r.tenderMethod === 'Card') {
        cardTotal += r.totalAmount;
      } else {
        mpesaTotal += r.totalAmount;
      }
    }
    const grossSales = roundCurrency(
      activeReceipts.reduce((sum, r) => sum + r.totalAmount, 0),
    );
    return {
      shiftId: shift.shiftId,
      branchName: shift.branchName,
      registerName: shift.registerName,
      cashierName: shift.cashierName,
      openedAt: shift.openedAt,
      generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      totalSalesCount: activeReceipts.length,
      refundedCount,
      grossSales,
      cardTotal: roundCurrency(cardTotal),
      mpesaTotal: roundCurrency(mpesaTotal),
      cashTotal: roundCurrency(cashTotal),
      openingFloat: shift.openingFloat,
      expectedDrawerBalance: roundCurrency(shift.openingFloat + cashTotal),
    };
  }, [receipts, shift]);

  const finalizeSale = async (
    tenderMethod: 'Cash' | 'M-Pesa STK' | 'Airtel Money',
    amountTendered?: number,
    mpesaPhone?: string,
    paymentCode?: string,
  ) => {
    try {
      const orderNumber = cart.orderNumber.startsWith('POS-')
        ? cart.orderNumber
        : buildDeterministicOrderNumber();

      if (isDemoMode) {
        const tendered =
          tenderMethod === 'Cash' ? (amountTendered ?? cart.totalDue) : cart.totalDue;
        const changeDue =
          tenderMethod === 'Cash' ? Math.max(0, roundCurrency(tendered - cart.totalDue)) : 0;
        const now = new Date();
        const receiptNumber = `RCT-${orderNumber.replace(/^POS-/, '')}`;
        const receipt: Receipt = {
          id: `demo-rcpt-${now.getTime()}`,
          receiptNumber,
          createdAt: now.toISOString(),
          timeLabel: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          customerName: cart.customerName,
          itemCount: cart.itemCount,
          items: cart.items.map((item) => ({ ...item })),
          tenderMethod,
          subtotal: cart.subtotal,
          discountAmount: cart.discountAmount,
          taxAmount: cart.taxAmount,
          totalAmount: cart.totalDue,
          amountTendered: roundCurrency(tendered),
          changeDue,
          mpesaPhone: mpesaPhone ?? null,
          paymentCode:
            paymentCode ??
            (tenderMethod === 'Cash'
              ? null
              : `DEMO${Math.floor(100000 + Math.random() * 899999)}`),
          status: 'Paid',
          cashierName: shift.cashierName,
        };
        if (cart.heldOrderId) {
          setHeldOrders((prev) => prev.filter((o) => o.id !== cart.heldOrderId));
        }
        decrementDemoStock(cart.items);
        await finalizeCloudReceipt(receipt);
        return;
      }

      if (!activeLocationId) {
        throw new Error('Terminal is not bound to an active branch.');
      }

      if (tenderMethod === 'Cash') {
        const { receipt } = await scaceBridge.checkoutCash({
          orderNumber,
          heldOrderId: cart.heldOrderId,
          locationId: activeLocationId,
          customerId: cart.customerId ?? null,
          promoCodes: cart.promoCodes ?? [],
          items: cart.items,
          cashTendered: amountTendered ?? cart.totalDue,
          branchName: shift.branchName,
          cashierName: shift.cashierName,
          cartDiscount: cart.cartDiscount ?? null,
          managerPin: managerApprovedPin || null,
        });
        await finalizeCloudReceipt(receipt);
        return;
      }

      const paymentChannel =
        tenderMethod === 'Airtel Money' ? 'AIRTEL_MONEY' : 'MPESA_MANUAL';
      const { receipt } = await scaceBridge.checkoutCash({
        orderNumber,
        heldOrderId: cart.heldOrderId,
        locationId: activeLocationId,
        customerId: cart.customerId ?? null,
        promoCodes: cart.promoCodes ?? [],
        items: cart.items,
        cashTendered: cart.totalDue,
        branchName: shift.branchName,
        cashierName: shift.cashierName,
        paymentChannel,
        manualPayment: true,
        reference: paymentCode ?? null,
        mpesaPhone: mpesaPhone ?? null,
        notes: `${tenderMethod} confirmation ${paymentCode ?? ''}`.trim(),
        cartDiscount: cart.cartDiscount ?? null,
        managerPin: managerApprovedPin || null,
      });
      await finalizeCloudReceipt({
        ...receipt,
        tenderMethod,
        mpesaPhone: mpesaPhone ?? receipt.mpesaPhone ?? null,
        paymentCode: paymentCode ?? receipt.paymentCode ?? null,
      });
    } catch (err) {
      capturePosException(err, { area: 'checkout', screen: 'sales', extra: { tenderMethod } });
      toast.error(err instanceof Error ? err.message : 'Checkout failed');
    }
  };

  const handleCompleteSplitCheckout = async (
    tenders: PosSplitTenderInput[],
    pinOverride?: string,
  ) => {
    const orderNumber = cart.orderNumber.startsWith('POS-')
      ? cart.orderNumber
      : buildDeterministicOrderNumber();

    if (isDemoMode) {
      const now = new Date();
      const totalTendered = roundCurrency(
        tenders.reduce(
          (sum, t) => sum + (t.channel === 'CASH' ? (t.cashTendered ?? t.amount) : t.amount),
          0,
        ),
      );
      const changeDue = Math.max(0, roundCurrency(totalTendered - cart.totalDue));
      const receipt: Receipt = {
        id: `demo-rcpt-${now.getTime()}`,
        receiptNumber: `RCT-${orderNumber.replace(/^POS-/, '')}`,
        createdAt: now.toISOString(),
        timeLabel: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        customerName: cart.customerName,
        itemCount: cart.itemCount,
        items: cart.items.map((item) => ({ ...item })),
        tenderMethod: 'Split',
        tenders: tenders.map((t) => {
          const tendered = t.channel === 'CASH' ? (t.cashTendered ?? t.amount) : t.amount;
          return {
            channel: t.channel,
            label: t.channel.replace('_', ' '),
            amount: roundCurrency(t.amount),
            cashTendered: roundCurrency(tendered),
            changeGiven:
              t.channel === 'CASH' ? Math.max(0, roundCurrency(tendered - t.amount)) : 0,
            reference: t.reference ?? null,
            phoneNumber: t.phoneNumber ?? null,
            status: 'COMPLETED',
          };
        }),
        subtotal: cart.subtotal,
        discountAmount: cart.discountAmount,
        taxAmount: cart.taxAmount,
        totalAmount: cart.totalDue,
        amountTendered: totalTendered,
        changeDue,
        status: 'Paid',
        cashierName: shift.cashierName,
      };
      if (cart.heldOrderId) {
        setHeldOrders((prev) => prev.filter((o) => o.id !== cart.heldOrderId));
      }
      decrementDemoStock(cart.items);
      await finalizeCloudReceipt(receipt);
      return;
    }

    if (!activeLocationId) {
      throw new Error('Terminal is not bound to an active branch.');
    }
    const res = await scaceBridge.checkoutSplit({
      orderNumber,
      heldOrderId: cart.heldOrderId,
      locationId: activeLocationId,
      customerId: cart.customerId ?? null,
      promoCodes: cart.promoCodes ?? [],
      items: cart.items,
      tenders,
      branchName: shift.branchName,
      cashierName: shift.cashierName,
      totalDue: cart.totalDue,
      cartDiscount: cart.cartDiscount ?? null,
      managerPin: pinOverride || managerApprovedPin || null,
    });
    if (res.mode === 'COMPLETED') {
      await finalizeCloudReceipt(res.receipt);
      return;
    }
    setPendingSplitStk(res.pending);
    toast.info('Split payment recorded; waiting for M-Pesa STK confirmation.');
    setMobileDialogOpen(true);
  };

  const handleApplyDiscountAdjustment = (payload: {
    discount: ManualDiscount | null;
    overrideUnitPrice?: number | null;
    managerPin: string;
  }) => {
    setManagerApprovedPin(payload.managerPin);
    if (discountDialogState.mode === 'cart') {
      setCart((prev) => {
        const lineManualSum = prev.items.reduce((sum, item) => {
          const unit = typeof item.overrideUnitPrice === 'number' ? item.overrideUnitPrice : item.unitPrice;
          const lineBase = roundCurrency(unit * item.quantity);
          if (!item.manualDiscount || item.manualDiscount.value <= 0) return sum;
          return (
            sum +
            (item.manualDiscount.type === 'PERCENT'
              ? roundCurrency((lineBase * Math.min(100, item.manualDiscount.value)) / 100)
              : roundCurrency(Math.min(lineBase, item.manualDiscount.value)))
          );
        }, 0);
        const afterLine = Math.max(0, roundCurrency(prev.subtotal - lineManualSum));
        const cartManual =
          payload.discount && payload.discount.value > 0
            ? payload.discount.type === 'PERCENT'
              ? roundCurrency((afterLine * Math.min(100, payload.discount.value)) / 100)
              : roundCurrency(Math.min(afterLine, payload.discount.value))
            : 0;
        const manualDiscountAmount = roundCurrency(lineManualSum + cartManual);
        return {
          ...prev,
          cartDiscount: payload.discount,
          manualDiscountAmount,
          hasManualAdjustment: true,
          discountAmount: manualDiscountAmount,
          totalDue: Math.max(0, roundCurrency(prev.subtotal - manualDiscountAmount + prev.taxAmount)),
        };
      });
      toast.success('Cart discount applied (manager approved)');
      return;
    }

    const targetKey = discountDialogState.lineKey;
    if (!targetKey) return;
    setCart((prev) => {
      const nextItems = prev.items.map((item) => {
        const key = item.lineKey || item.productId;
        if (key !== targetKey) return item;
        const unit =
          typeof payload.overrideUnitPrice === 'number' ? payload.overrideUnitPrice : item.unitPrice;
        return {
          ...item,
          overrideUnitPrice:
            typeof payload.overrideUnitPrice === 'number' ? payload.overrideUnitPrice : null,
          manualDiscount: payload.discount,
          lineTotal: roundCurrency(unit * item.quantity),
        };
      });
      const subtotal = roundCurrency(
        nextItems.reduce((sum, i) => {
          const u = typeof i.overrideUnitPrice === 'number' ? i.overrideUnitPrice : i.unitPrice;
          return sum + roundCurrency(u * i.quantity);
        }, 0),
      );
      const lineManualSum = nextItems.reduce((sum, item) => {
        const u = typeof item.overrideUnitPrice === 'number' ? item.overrideUnitPrice : item.unitPrice;
        const lineBase = roundCurrency(u * item.quantity);
        if (!item.manualDiscount || item.manualDiscount.value <= 0) return sum;
        return (
          sum +
          (item.manualDiscount.type === 'PERCENT'
            ? roundCurrency((lineBase * Math.min(100, item.manualDiscount.value)) / 100)
            : roundCurrency(Math.min(lineBase, item.manualDiscount.value)))
        );
      }, 0);
      const afterLine = Math.max(0, roundCurrency(subtotal - lineManualSum));
      const cartDisc = prev.cartDiscount ?? null;
      const cartManual =
        cartDisc && cartDisc.value > 0
          ? cartDisc.type === 'PERCENT'
            ? roundCurrency((afterLine * Math.min(100, cartDisc.value)) / 100)
            : roundCurrency(Math.min(afterLine, cartDisc.value))
          : 0;
      const manualDiscountAmount = roundCurrency(lineManualSum + cartManual);
      return {
        ...prev,
        items: nextItems,
        subtotal,
        manualDiscountAmount,
        hasManualAdjustment: true,
        discountAmount: manualDiscountAmount,
        totalDue: Math.max(0, roundCurrency(subtotal - manualDiscountAmount + prev.taxAmount)),
      };
    });
    toast.success('Line adjustment applied (manager approved)');
  };

  const handleStartCloudStk = async (phone: string): Promise<ScacePendingMpesaCheckout> => {
    if (isDemoMode) {
      const orderNumber = cart.orderNumber.startsWith('POS-')
        ? cart.orderNumber
        : buildDeterministicOrderNumber();
      const txId = `demo-stk-${Date.now()}`;
      const orderId = `demo-order-${Date.now()}`;
      const tx: ScaceMpesaTransaction = {
        id: txId,
        transactionNumber: `MP-${Math.floor(100000 + Math.random() * 899999)}`,
        status: 'PENDING',
        checkoutRequestId: `ws_CO_DEMO_${Date.now()}`,
        amountCents: Math.round(cart.totalDue * 100),
        phoneNumber: phone,
        expiresAt: new Date(Date.now() + 90_000).toISOString(),
        failureReason: null,
        mpesaReceiptNumber: null,
      };
      demoMpesaTxRef.current[txId] = tx;
      return {
        orderId,
        orderNumber,
        totalDue: cart.totalDue,
        transaction: tx,
        customerMessage:
          'Demo STK prompt triggered. Pick an outcome below to simulate M-Pesa callback.',
        simulated: true,
      };
    }

    if (!activeLocationId) {
      throw new Error('Terminal is not bound to an active branch.');
    }
    return scaceBridge.startMpesaCheckout({
      orderNumber: cart.orderNumber.startsWith('POS-')
        ? cart.orderNumber
        : buildDeterministicOrderNumber(),
      heldOrderId: cart.heldOrderId,
      locationId: activeLocationId,
      customerId: cart.customerId ?? null,
      promoCodes: cart.promoCodes ?? [],
      items: cart.items,
      mpesaPhone: phone,
      totalDue: cart.totalDue,
      cartDiscount: cart.cartDiscount ?? null,
      managerPin: managerApprovedPin || null,
    });
  };

  const handleCloudStkSettled = async (
    pending: ScacePendingMpesaCheckout,
    tx: ScaceMpesaTransaction,
  ) => {
    const settledReceiptId = tx.customerPayment?.receipt?.id;
    let receipt: Receipt;
    if (!isDemoMode && settledReceiptId) {
      receipt = await scaceBridge.getReceipt(settledReceiptId, shift.branchName, shift.cashierName);
    } else {
      receipt = {
        id: pending.orderId,
        cloudOrderId: isDemoMode ? null : pending.orderId,
        receiptNumber: tx.customerPayment?.receipt?.receiptNumber || pending.orderNumber,
        createdAt: new Date().toISOString(),
        timeLabel: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        customerName: cart.customerName,
        itemCount: cart.itemCount,
        items: cart.items.map((item) => ({ ...item })),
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
      if (isDemoMode) {
        if (cart.heldOrderId) {
          setHeldOrders((prev) => prev.filter((o) => o.id !== cart.heldOrderId));
        }
        decrementDemoStock(cart.items);
      }
    }
    await finalizeCloudReceipt(receipt);
  };

  const handleCreatePreorder = async (req: NewPreorderRequest) => {
    if (!activeLocationId) {
      throw new Error('Select an active branch before creating a preorder.');
    }
    try {
      const created = await scaceBridge.createPlannedPreorder(req, activeLocationId, products);
      const updated = await scaceBridge.listPreorders(activeLocationId);
      setPreorders(updated);
      toast.success(`Created ${created.orderNumber} for ${created.customerName}`);
    } catch (err) {
      capturePosException(err, { area: 'preorder-create', screen: 'receipts' });
      throw err;
    }
  };

  const handleUpdatePreorder = async (req: UpdatePreorderRequest) => {
    try {
      const previous = preorders.find((p) => p.id === req.id);
      const updatedOrder = await scaceBridge.updatePreorder(req, previous);
      const updated = await scaceBridge.listPreorders(activeLocationId || undefined);
      setPreorders(updated);
      toast.success(`Updated ${updatedOrder.orderNumber} (${updatedOrder.status})`);
    } catch (err) {
      capturePosException(err, { area: 'preorder-update', screen: 'receipts' });
      throw err;
    }
  };

  const handleRecordPreorderPayment = async (req: RecordPreorderPaymentRequest) => {
    try {
      const preorder = preorders.find((p) => p.id === req.preorderId);
      const updatedOrder = await scaceBridge.recordPreorderPayment({ ...req, preorder });
      const updated = await scaceBridge.listPreorders(activeLocationId || undefined);
      setPreorders(updated);
      toast.success(
        `Recorded ${req.tenderMethod} payment on ${updatedOrder.orderNumber} (Balance: Ksh ${updatedOrder.balanceDue.toFixed(2)})`,
      );
    } catch (err) {
      capturePosException(err, { area: 'preorder-payment', screen: 'receipts' });
      throw err;
    }
  };

  const handleSendPreorderToProduction = async (preorder: Preorder) => {
    try {
      const updatedOrder = await scaceBridge.sendPreorderToProduction(preorder.id);
      const updated = await scaceBridge.listPreorders(activeLocationId || undefined);
      setPreorders(updated);
      toast.success(`Sent ${updatedOrder.orderNumber} to Production`);
    } catch (err) {
      capturePosException(err, { area: 'preorder-send-production', screen: 'receipts' });
      throw err;
    }
  };

  const handleCompletePreorderPickup = async (preorder: Preorder) => {
    if (!preorder.fulfillmentId) {
      throw new Error('Order has no pickup fulfillment record.');
    }
    try {
      const updatedOrder = await scaceBridge.completePreorderPickup(
        preorder.id,
        preorder.fulfillmentId,
      );
      const updated = await scaceBridge.listPreorders(activeLocationId || undefined);
      setPreorders(updated);
      toast.success(`Completed pickup for ${updatedOrder.orderNumber}`);
    } catch (err) {
      capturePosException(err, { area: 'preorder-pickup', screen: 'receipts' });
      throw err;
    }
  };

  const handleSaveFulfillmentPolicy = async (patch: Partial<FulfillmentPolicySettings>) => {
    try {
      const saved = await scaceBridge.updateFulfillmentPolicySettings(patch);
      setFulfillmentPolicy(saved);
      toast.success('Updated preorder & pickup policy');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save preorder policy');
    }
  };

  const handleChargeClick = () => {
    if (cart.items.length === 0) return;
    if (!cart.orderNumber.startsWith('POS-')) {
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
    setPreviewZReport(null);
    setPreviewSettingsOverride(null);
    setPreviewFallbackReason(null);
    setPreviewReceipt(receipt);
  };

  const handleRefundReceipt = async (
    receiptId: string,
    managerPin?: string,
    options?: {
      reason?: string;
      refundMethod?: 'ORIGINAL' | 'CASH' | 'MPESA_MANUAL' | 'AIRTEL_MONEY' | 'CARD';
      lines?: ReceiptRefundLineInput[];
    },
  ) => {
    if (isDemoMode) {
      const target = receipts.find((r) => r.id === receiptId);
      if (!target) {
        throw new Error('Receipt not found in demo session.');
      }
      setReceipts((prev) =>
        prev.map((r) =>
          r.id === receiptId
            ? {
                ...r,
                status: options?.lines?.length ? 'Partially Refunded' : 'Refunded',
                refundStatus: options?.lines?.length ? 'PARTIALLY_REFUNDED' : 'REFUNDED',
              }
            : r,
        ),
      );
      setProducts((prev) =>
        prev.map((prod) => {
          const matchedItems = target.items.filter((i) => i.productId === prod.id);
          if (matchedItems.length === 0 || prod.isService) return prod;
          const restored = matchedItems.reduce((sum, i) => sum + i.quantity, 0);
          return {
            ...prod,
            stockCount: prod.stockCount + restored,
            variants: prod.variants?.map((v) => {
              const vRestored = matchedItems
                .filter((i) => i.variantId === v.id)
                .reduce((sum, i) => sum + i.quantity, 0);
              return vRestored > 0 ? { ...v, stockCount: v.stockCount + vRestored } : v;
            }),
          };
        }),
      );
      toast.success(
        options?.lines?.length
          ? `Demo partial refund processed on ${target.receiptNumber}`
          : `Demo receipt ${target.receiptNumber} refunded & stock restored`,
      );
      return;
    }

    const refunded = await scaceBridge.refundReceipt(
      receiptId,
      {
        managerPin: managerPin?.trim() ?? '',
        ...(options?.reason ? { reason: options.reason } : {}),
        ...(options?.refundMethod ? { refundMethod: options.refundMethod } : {}),
        ...(options?.lines ? { lines: options.lines } : {}),
      },
      shift.branchName,
      shift.cashierName,
    );
    const [updatedReceipts, refreshedProducts] = await Promise.all([
      scaceBridge.listReceipts(shift.branchName, shift.cashierName),
      activeLocationId
        ? scaceBridge
            .fetchCatalogAndStock(activeLocationId)
            .then((base) =>
              locations.length > 1
                ? scaceBridge.enrichProductsWithMultiBranchStock(base, locations, activeLocationId)
                : base,
            )
        : Promise.resolve(products),
    ]);
    setReceipts(updatedReceipts);
    setProducts(refreshedProducts);
    toast.success(
      options?.lines?.length
        ? `Partial refund processed on ${refunded.receiptNumber}`
        : `Receipt ${refunded.receiptNumber} refunded & stock updated`,
    );
  };

  const handlePrintZReport = async () => {
    if (isDemoMode) {
      const report = computeDemoZReport();
      setPreviewReceipt(null);
      setPreviewSettingsOverride(null);
      setPreviewFallbackReason(null);
      setPreviewZReport(report);
      return;
    }
    if (!effectiveDeviceContext) {
      toast.error('Select a branch before generating a Z-Report.');
      return;
    }
    const report = await scaceBridge.getZReportSummary(effectiveDeviceContext, receipts);
    let fallbackReason: string | null = null;
    if (settings.printerType !== 'browser') {
      const hwRes = await posBackend.printZReportPayload(report, settings);
      await refreshPrintJobs();
      if (hwRes.ok && !hwRes.fallbackToBrowser) {
        toast.success(hwRes.message);
      } else if (!hwRes.ok) {
        fallbackReason = hwRes.message;
      }
    }
    setPreviewReceipt(null);
    setPreviewSettingsOverride(null);
    setPreviewFallbackReason(fallbackReason);
    setPreviewZReport(report);
  };

  const handleSaveSettings = async (next: TerminalSettings) => {
    const saved = await posBackend.updateSettings(next);
    setSettings(saved);
    toast.success('Terminal settings saved');
  };

  const handleClockInShift = async (options?: { allowUnscheduledOverride?: boolean }) => {
    if (!activeLocationId) return;
    try {
      const checkInMethodRaw = String(deviceContext?.checkInSession?.checkInMethod ?? '').toUpperCase();
      const verificationMethod = deviceContext?.checkInSession
        ? checkInMethodRaw.includes('BADGE')
          ? 'KIOSK_BADGE'
          : 'KIOSK_PIN'
        : 'SELF';
      const nextWs = await scaceBridge.clockInShift({
        shiftId: shiftWorkspace?.shiftId ?? undefined,
        deviceId: deviceContext?.device?.id,
        deviceCheckInSessionId: deviceContext?.checkInSession?.id,
        locationId: activeLocationId,
        verificationMethod,
        allowUnscheduledOverride: options?.allowUnscheduledOverride,
      });
      setShiftWorkspace(nextWs);
      if (nextWs.activeAttendanceGeofenceStatus === 'OUTSIDE_GEOFENCE') {
        toast.warning(
          nextWs.activeAttendanceApprovalStatus === 'PENDING_APPROVAL'
            ? 'Clocked in outside branch geofence — awaiting manager verification.'
            : 'Clocked in outside branch geofence.',
        );
      } else if (nextWs.activeAttendanceApprovalStatus === 'PENDING_APPROVAL') {
        toast.info('Clocked in — exception queued for manager verification.');
      } else {
        toast.success(
          nextWs.shiftName
            ? `Clocked in to ${nextWs.shiftName}`
            : 'Clocked in for shift',
        );
      }
    } catch (err) {
      toast.error(scaceBridge.formatError(err).message);
    }
  };

  const handleToggleShiftBreak = async (action: 'START' | 'END') => {
    if (!shiftWorkspace?.attendanceId) return;
    try {
      const nextWs = await scaceBridge.toggleShiftBreak(shiftWorkspace.attendanceId, action);
      setShiftWorkspace(nextWs);
      toast.info(action === 'START' ? 'Break started' : 'Break ended');
    } catch (err) {
      toast.error(scaceBridge.formatError(err).message);
    }
  };

  const handleClockOutShift = async (
    handoverNotes: string,
    checklist: Array<{ id?: string; label: string; done?: boolean; completed?: boolean }>,
  ) => {
    if (!shiftWorkspace?.attendanceId) return;
    try {
      const nextWs = await scaceBridge.clockOutShift(
        shiftWorkspace.attendanceId,
        handoverNotes || undefined,
        checklist,
      );
      setShiftWorkspace(nextWs);
      toast.success('Clocked out & shift handover recorded');
    } catch (err) {
      toast.error(scaceBridge.formatError(err).message);
    }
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
    customerName: 'Diagnostic Test Customer',
    itemCount: 3,
    items: [
      {
        productId: 'sample-1',
        sku: 'SKU-TEST-01',
        name: 'Thermal Printer Verification Item',
        unitPrice: 550,
        quantity: 1,
        lineTotal: 550,
      },
      {
        productId: 'sample-2',
        sku: 'SKU-TEST-02',
        name: 'Thermal Label Roll (1000ct)',
        unitPrice: 25,
        quantity: 2,
        lineTotal: 50,
      },
    ],
    tenderMethod: 'M-Pesa STK',
    subtotal: 600,
    discountAmount: 0,
    taxAmount: 0,
    totalAmount: 600,
    amountTendered: 600,
    changeDue: 0,
    mpesaPhone: null,
    status: 'Paid',
    cashierName: shift.cashierName,
  });

  const handlePrintTestReceipt = async (draftSettings: TerminalSettings) => {
    const sampleReceipt = receipts[0] ?? buildDiagnosticSampleReceipt();
    setPreviewFallbackReason(null);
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
      if (isDemoMode) {
        setPreviewReceipt(null);
        setPreviewZReport(computeDemoZReport());
        return;
      }
      if (!effectiveDeviceContext) return;
      const report = await scaceBridge.getZReportSummary(effectiveDeviceContext, receipts);
      setPreviewReceipt(null);
      setPreviewZReport(report);
      return;
    }
    const matched = receipts.find((r) => r.id === job.targetId);
    setPreviewZReport(null);
    setPreviewReceipt(matched ?? buildDiagnosticSampleReceipt());
  };

  const handleTriggerTestScan = async (code: string) => {
    if (inTauri) {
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
          apiBaseUrl={apiBaseUrl}
          authPortalUrl={authPortalUrl}
          webUser={webUser}
          organizations={organizations}
          selectedOrganizationId={selectedOrgId}
          locations={locations}
          selectedLocationId={activeLocationId}
          locationsLoading={locationsLoading}
          oauthBusy={oauthBusy}
          oauthError={oauthError}
          onStartWebOAuth={handleStartWebOAuth}
          onSignInWebWithEmail={handleSignInWebWithEmail}
          onSelectWebOrganization={handleSelectWebOrganization}
          onConfirmWebBranch={handleConfirmWebBranch}
          onSignOutWeb={handleSignOutWeb}
          isPaired={isPaired}
          deviceContext={deviceContext}
          machineAuthStatus={machineAuthStatus}
          desktopUser={desktopUser}
          onSignInDesktopUser={handleSignInDesktopUser}
          onSelectDesktopOrganization={handleSelectDesktopOrganization}
          onConfirmDesktopBranch={handleConfirmDesktopBranch}
          onSignOutDesktopUser={handleSignOutDesktopUser}
          onRefreshLocations={handleRefreshLocations}
          onPairTerminal={handlePairTerminal}
          onStartDeviceCode={handleStartDeviceCode}
          onPollDeviceCode={handlePollDeviceCode}
          onOperatorCheckIn={handleOperatorCheckIn}
          onUnpairTerminal={handleUnpairTerminal}
          onLaunchDemo={() => void startDemoSession('retail_items')}
        />
      ) : (
        <div className="h-screen overflow-hidden flex flex-col bg-background text-foreground">
          {isDemoMode && !demoBannerDismissed && (
            <div className="shrink-0 h-9 px-3 bg-primary text-primary-foreground flex items-center justify-between gap-2 text-[11px] border-b border-primary/20">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="font-semibold tracking-tight truncate">
                  Interactive POS Sandbox
                </span>
                <span className="hidden md:inline opacity-80 truncate">
                  Offline demo with sample inventory, checkout &amp; M-Pesa simulator (use promo
                  code <span className="font-mono font-semibold">DEMO10</span>)
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-6 px-2 text-[10px] gap-1"
                  onClick={handleAddSampleCart}
                >
                  <Play className="w-2.5 h-2.5" />
                  <span className="hidden sm:inline">Sample Cart</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-6 px-2 text-[10px] gap-1"
                  onClick={() => void handleResetDemo()}
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span className="hidden sm:inline">Reset Demo</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-6 px-2 text-[10px] gap-1"
                  onClick={() => setEmbedModalOpen(true)}
                >
                  <Code2 className="w-2.5 h-2.5" />
                  <span className="hidden sm:inline">Embed</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[10px] text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                  onClick={() => void handleSignOutWeb()}
                >
                  Exit
                </Button>
                <button
                  type="button"
                  onClick={() => setDemoBannerDismissed(true)}
                  className="p-1 rounded-sm hover:bg-primary-foreground/15"
                  aria-label="Dismiss demo banner"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
          <div className="flex-1 min-h-0 overflow-hidden flex bg-background text-foreground">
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
              onAddToCart={handleSafeAddToCart}
              onScanBarcode={(code) => handleScanBarcode(code, 'barcode-input')}
              onUpdateQty={handleUpdateQty}
              onSelectCustomer={handleSelectCustomer}
              onCharge={handleChargeClick}
              onHoldSale={handleHoldSale}
              onClearCart={handleClearCart}
              onOpenDrawer={handleOpenDrawer}
              onOpenHeldOrders={() => setScreen('held-orders')}
              onOpenCameraScanner={() => setCameraDialogOpen(true)}
              cloudOnline={cloudOnline}
              quoteLoading={quoteLoading}
              catalogLoading={catalogLoading}
              shiftWorkspace={shiftWorkspace}
              onRefreshCloudCatalog={
                activeLocationId ? refreshActiveWorkspace : undefined
              }
              onRetryCloudHealth={async () => {
                const res = await scaceBridge.checkHealth();
                setCloudOnline(res.ok);
                if (res.ok && activeLocationId) {
                  await refreshActiveWorkspace();
                  toast.success('Reconnected to api.scace.io');
                } else if (!res.ok) {
                  toast.error(res.message || 'Scace API still unreachable');
                }
              }}
              onLoadItemAddons={(itemId) =>
                isDemoMode
                  ? Promise.resolve({ addonGroups: [], addons: [] })
                  : scaceBridge.fetchItemAddonGroups(itemId)
              }
              onApplyPromoCode={handleApplyPromoCode}
              onRemovePromoCode={handleRemovePromoCode}
              onOpenCartDiscount={() => setDiscountDialogState({ open: true, mode: 'cart' })}
              onRemoveCartDiscount={() => {
                void recalculateCloudCart(
                  cart.items,
                  {
                    id: cart.customerId ?? null,
                    name: cart.customerName,
                    segment: cart.customerSegment ?? null,
                  },
                  cart.promoCodes ?? [],
                  { cartDiscount: null },
                );
              }}
              onOpenLineDiscount={(lineKey) =>
                setDiscountDialogState({ open: true, mode: 'line', lineKey })
              }
              onOpenSplitPayment={() => {
                if (cart.items.length === 0) return;
                if (!cart.orderNumber.startsWith('POS-')) {
                  setCart((prev) => ({ ...prev, orderNumber: buildDeterministicOrderNumber() }));
                }
                setSplitDialogOpen(true);
              }}
              onQuickCreateCustomer={handleQuickCreateCustomer}
              onClockInShift={handleClockInShift}
              onToggleShiftBreak={handleToggleShiftBreak}
              onClockOutShift={handleClockOutShift}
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
              onCreateCustomer={handleCreateCustomerForPreorder}
              onUpdatePreorder={handleUpdatePreorder}
              onRecordPreorderPayment={handleRecordPreorderPayment}
              onSendPreorderToProduction={handleSendPreorderToProduction}
              onCompletePreorderPickup={handleCompletePreorderPickup}
              onLoadItemAddons={(itemId) =>
                isDemoMode
                  ? Promise.resolve({ addonGroups: [], addons: [] })
                  : scaceBridge.fetchItemAddonGroups(itemId)
              }
              requireFullPaymentForPickup={fulfillmentPolicy.requireFullPaymentForPickup}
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
              locations={locations}
              activeLocationId={activeLocationId}
              incomingTransfers={incomingTransfers}
              onBackToRegister={() => setScreen('sales')}
              onOpenDeliveries={() => setScreen('deliveries')}
              onAddToSale={handleAddFromBranchStock}
              onSubmitStockRequest={handleSubmitStockRequest}
              onReceiveTransfer={handleReceiveTransfer}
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
                createEmptyDeliveryPlaceholder(shift.branchName)
              }
              attachments={deliveryAttachments}
              onBackToDeliveries={() => setScreen('deliveries')}
              onAcceptAndPost={handleAcceptDeliveryQc}
              onFlagDiscrepancy={handleFlagDeliveryDiscrepancy}
              onAddAttachment={handleAddDeliveryAttachment}
              onDeleteAttachment={handleDeleteDeliveryAttachment}
              onMobileAttachmentReceived={handleMobileAttachmentReceived}
              onLoadAttachmentPreview={(att) =>
                scaceBridge.fetchStorageObjectDataUrl(att.objectId || att.id, att.mimeType)
              }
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
              apiBaseUrl={apiBaseUrl}
              isPaired={isPaired}
              cloudOnline={cloudOnline}
              deviceContext={deviceContext}
              machineAuthStatus={machineAuthStatus}
              webUser={webUser}
              desktopUser={desktopUser}
              organizations={!inTauri || (Boolean(desktopUser) && !isPaired) ? organizations : []}
              activeOrganization={activeOrganization}
              locations={!inTauri || (Boolean(desktopUser) && !isPaired) ? locations : []}
              activeLocationId={activeLocationId}
              onSelectOrganization={
                !inTauri
                  ? handleSelectWebOrganization
                  : desktopUser && !isPaired
                    ? handleSelectDesktopOrganization
                    : undefined
              }
              onSelectBranchLocation={
                !inTauri
                  ? handleConfirmWebBranch
                  : desktopUser && !isPaired
                    ? handleConfirmDesktopBranch
                    : undefined
              }
              onSignOutWeb={!inTauri ? handleSignOutWeb : undefined}
              onSignOutDesktopUser={inTauri && desktopUser ? handleSignOutDesktopUser : undefined}
              onSaveApiBaseUrl={async (url) => {
                const normalized = await scaceBridge.setApiBaseUrl(url);
                setApiBaseUrl(normalized);
              }}
              onTestCloudHealth={async () => {
                const res = await scaceBridge.checkHealth();
                setCloudOnline(res.ok);
                return res;
              }}
              onUnpairTerminal={inTauri && isPaired ? handleUnpairTerminal : undefined}
              onSaveSettings={handleSaveSettings}
              fulfillmentPolicy={fulfillmentPolicy}
              onSaveFulfillmentPolicy={handleSaveFulfillmentPolicy}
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
        onOpenChange={(open) => {
          setMobileDialogOpen(open);
          if (!open) setPendingSplitStk(null);
        }}
        initialPendingCheckout={pendingSplitStk}
        orderNumber={cart.orderNumber}
        tillNumber={settings.mpesaTill}
        totalDue={pendingSplitStk ? pendingSplitStk.totalDue : cart.totalDue}
        defaultPhone={selectedCustomerObj?.phone || undefined}
        onConfirm={(provider, phone, paymentCode) =>
          finalizeSale(provider, undefined, phone, paymentCode)
        }
        onStartCloudStk={handleStartCloudStk}
        onPollCloudTransaction={async (txId) => {
          if (isDemoMode) {
            const tx = demoMpesaTxRef.current[txId];
            if (!tx) throw new Error('Demo STK transaction not found');
            return { ...tx };
          }
          return scaceBridge.getMpesaTransaction(txId);
        }}
        onVerifyCloudStatus={async (txId) => {
          if (isDemoMode) {
            const tx = demoMpesaTxRef.current[txId];
            if (!tx) throw new Error('Demo STK transaction not found');
            return { ...tx };
          }
          return scaceBridge.queryMpesaStatus(txId);
        }}
        onResendCloudStk={async (orderId, phone) => {
          if (isDemoMode) {
            const txId = `demo-stk-${Date.now()}`;
            const tx: ScaceMpesaTransaction = {
              id: txId,
              transactionNumber: `MP-${Math.floor(100000 + Math.random() * 899999)}`,
              status: 'PENDING',
              checkoutRequestId: `ws_CO_DEMO_${Date.now()}`,
              amountCents: Math.round(cart.totalDue * 100),
              phoneNumber: phone,
              expiresAt: new Date(Date.now() + 90_000).toISOString(),
            };
            demoMpesaTxRef.current[txId] = tx;
            toast.info('Demo: re-sent M-Pesa STK prompt');
            return {
              orderId,
              orderNumber: cart.orderNumber,
              totalDue: cart.totalDue,
              transaction: tx,
              customerMessage: 'Demo STK prompt re-sent.',
              simulated: true,
            };
          }
          const res = await scaceBridge.resendOrderMpesaStk(orderId, phone);
          toast.info('Re-sent M-Pesa STK prompt to customer phone');
          return res;
        }}
        onCancelCloudOrder={async (orderId) => {
          if (isDemoMode) {
            toast.info('Demo: cancelled pending M-Pesa checkout');
            return;
          }
          await scaceBridge.cancelOrder(orderId, 'POS_SWITCH_TO_CASH');
          toast.info('Cancelled unpaid M-Pesa reservation');
        }}
        onSimulateCloudCallback={async (txId, outcome) => {
          if (isDemoMode) {
            const existing = demoMpesaTxRef.current[txId];
            if (!existing) return;
            if (outcome === 'SUCCESS') {
              demoMpesaTxRef.current[txId] = {
                ...existing,
                status: 'SUCCEEDED',
                mpesaReceiptNumber: `SM${Math.floor(10000000 + Math.random() * 89999999)}`,
                failureReason: null,
              };
            } else if (outcome === 'CANCELLED') {
              demoMpesaTxRef.current[txId] = {
                ...existing,
                status: 'CANCELLED',
                failureReason: 'Request cancelled by customer on handset.',
              };
            } else if (outcome === 'TIMEOUT') {
              demoMpesaTxRef.current[txId] = {
                ...existing,
                status: 'EXPIRED',
                failureReason: 'STK prompt timed out waiting for PIN.',
              };
            } else {
              demoMpesaTxRef.current[txId] = {
                ...existing,
                status: 'FAILED',
                failureReason: 'Insufficient M-Pesa balance (simulated).',
              };
            }
            return;
          }
          await scaceBridge.simulateMpesaCallback(txId, outcome);
        }}
        onCloudStkSettled={handleCloudStkSettled}
        onSwitchToCash={() => {
          setSelectedTender('Cash');
          setCashDialogOpen(true);
        }}
      />

      <SplitPaymentDialog
        open={splitDialogOpen}
        onOpenChange={setSplitDialogOpen}
        orderNumber={cart.orderNumber}
        totalDue={cart.totalDue}
        defaultPhone={selectedCustomerObj?.phone || ''}
        mpesaEnabled={settings.mpesaEnabled}
        requiresManagerPin={Boolean(cart.hasManualAdjustment)}
        initialManagerPin={managerApprovedPin}
        onConfirm={handleCompleteSplitCheckout}
      />

      <DiscountDialog
        open={discountDialogState.open}
        onOpenChange={(open) => setDiscountDialogState((prev) => ({ ...prev, open }))}
        mode={discountDialogState.mode}
        title={
          discountDialogState.mode === 'cart'
            ? `${cart.orderNumber} · Subtotal ${cart.subtotal.toFixed(2)}`
            : (() => {
                const target = cart.items.find(
                  (i) => (i.lineKey || i.productId) === discountDialogState.lineKey,
                );
                return target ? `${target.name} × ${target.quantity}` : 'Line Item';
              })()
        }
        baseAmount={
          discountDialogState.mode === 'cart'
            ? cart.subtotal
            : (() => {
                const target = cart.items.find(
                  (i) => (i.lineKey || i.productId) === discountDialogState.lineKey,
                );
                return target ? roundCurrency(target.unitPrice * target.quantity) : 0;
              })()
        }
        baseUnitPrice={
          discountDialogState.mode === 'line'
            ? cart.items.find((i) => (i.lineKey || i.productId) === discountDialogState.lineKey)
                ?.unitPrice
            : undefined
        }
        quantity={
          discountDialogState.mode === 'line'
            ? cart.items.find((i) => (i.lineKey || i.productId) === discountDialogState.lineKey)
                ?.quantity
            : 1
        }
        initialDiscount={
          discountDialogState.mode === 'cart'
            ? cart.cartDiscount
            : cart.items.find((i) => (i.lineKey || i.productId) === discountDialogState.lineKey)
                ?.manualDiscount
        }
        initialOverrideUnitPrice={
          discountDialogState.mode === 'line'
            ? cart.items.find((i) => (i.lineKey || i.productId) === discountDialogState.lineKey)
                ?.overrideUnitPrice
            : undefined
        }
        onApply={handleApplyDiscountAdjustment}
        onClear={() => {
          const customerRef = {
            id: cart.customerId ?? null,
            name: cart.customerName,
            segment: cart.customerSegment ?? null,
          };
          if (discountDialogState.mode === 'cart') {
            void recalculateCloudCart(cart.items, customerRef, cart.promoCodes ?? [], {
              cartDiscount: null,
            });
          } else if (discountDialogState.lineKey) {
            const keyToClear = discountDialogState.lineKey;
            const nextItems = cart.items.map((item) =>
              (item.lineKey || item.productId) === keyToClear
                ? {
                    ...item,
                    overrideUnitPrice: null,
                    manualDiscount: null,
                    lineTotal: roundCurrency(item.unitPrice * item.quantity),
                  }
                : item,
            );
            void recalculateCloudCart(nextItems, customerRef, cart.promoCodes ?? []);
          }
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
        onLoadItemAddons={(itemId) =>
          isDemoMode
            ? Promise.resolve({ addonGroups: [], addons: [] })
            : scaceBridge.fetchItemAddonGroups(itemId)
        }
        onConfirm={async (productId, selection) => {
          await handleSafeAddToCart(productId, selection);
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
        onLoadCloudReceiptHtml={isDemoMode ? undefined : scaceBridge.getReceiptHtml}
        onDownloadCloudReceiptPdf={handleDownloadCloudReceiptPdf}
        onNativePrint={(() => {
          const activeSettings = previewSettingsOverride ?? settings;
          const canNative = inTauri
            ? activeSettings.printerType !== 'browser'
            : activeSettings.printerType === 'serial' || activeSettings.printerType === 'tcp';
          if (!canNative || (!previewReceipt && !previewZReport)) return undefined;
          return async () => {
            const res = previewZReport
              ? await posBackend.printZReportPayload(previewZReport, activeSettings)
              : await posBackend.printReceiptPayload(
                  previewReceipt!,
                  activeSettings,
                  previewReceipt!.tenderMethod === 'Cash' && activeSettings.autoOpenDrawer,
                );
            await refreshPrintJobs();
            if (res.ok && !res.fallbackToBrowser) {
              setPreviewFallbackReason(null);
              toast.success(res.message);
            } else {
              setPreviewFallbackReason(res.message);
              toast.error(res.message);
            }
          };
        })()}
      />

      <Dialog open={embedModalOpen} onOpenChange={setEmbedModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm">
              <Code2 className="w-4 h-4 text-primary" />
              Embed Clickable POS Demo
            </DialogTitle>
            <DialogDescription className="text-xs">
              Drop this snippet into your marketing site to let visitors click through the live
              offline POS sandbox without signing in.
            </DialogDescription>
          </DialogHeader>
          {(() => {
            const origin =
              typeof window !== 'undefined' ? window.location.origin : 'https://app.scace.io';
            const demoUrl = `${origin}/pos/?demo=true&embedded=true`;
            const iframeSnippet = `<iframe\n  src="${demoUrl}"\n  title="Scace POS Interactive Demo"\n  style="width:100%;height:760px;border:1px solid #e5e7eb;border-radius:8px;"\n  loading="lazy"\n  allow="clipboard-write"\n></iframe>`;
            return (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium">Direct Demo URL</Label>
                  <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-[11px] font-mono">
                    <span className="truncate flex-1">{demoUrl}</span>
                    <a
                      href={`${origin}/pos/?demo=true`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      Open
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium">HTML iFrame Snippet</Label>
                  <pre className="rounded-md border bg-muted/60 p-3 text-[11px] font-mono overflow-x-auto leading-relaxed">
                    {iframeSnippet}
                  </pre>
                </div>
                <DialogFooter className="gap-2 sm:gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEmbedModalOpen(false)}
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => {
                      void navigator.clipboard?.writeText(iframeSnippet);
                      setCopiedEmbed(true);
                      toast.success('Embed code copied to clipboard');
                      setTimeout(() => setCopiedEmbed(false), 2000);
                    }}
                  >
                    {copiedEmbed ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Snippet
                      </>
                    )}
                  </Button>
                </DialogFooter>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </>
  );
}
