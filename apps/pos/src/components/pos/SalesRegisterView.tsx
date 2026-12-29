import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Camera,
  CheckCircle2,
  Clock,
  Coffee,
  LogOut,
  Minus,
  PauseCircle,
  Percent,
  Plus,
  RefreshCw,
  ScanBarcode,
  ShoppingBag,
  Smartphone,
  Split,
  Tag,
  User,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@scace/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import {
  cn,
  formatKsh,
  getProductEffectiveStock,
  getProductPriceSummary,
  isConfigurableProduct,
} from '@/src/lib/utils';
import type {
  AddToCartSelection,
  CartState,
  Customer,
  PosConnectionMode,
  Product,
  ProductAddon,
  ScaceAddonGroup,
  ScaceShiftWorkspace,
  ShiftSession,
  TerminalSettings,
} from '@/src/types/pos';
import { ProductConfigureSheet } from './ProductConfigureSheet';

interface SalesRegisterViewProps {
  shift: ShiftSession;
  settings: TerminalSettings;
  products: Product[];
  customers: Customer[];
  cart: CartState;
  heldCount: number;
  selectedTender: 'Cash' | 'Mobile';
  onSelectTender: (tender: 'Cash' | 'Mobile') => void;
  onAddToCart: (productId: string, selection?: AddToCartSelection) => Promise<void>;
  onScanBarcode: (code: string) => Promise<void>;
  onUpdateQty: (lineKeyOrProductId: string, quantity: number) => Promise<void>;
  onSelectCustomer: (customerName: string) => Promise<void>;
  onCharge: () => void;
  onHoldSale: () => Promise<void>;
  onClearCart: () => Promise<void>;
  onOpenDrawer: () => Promise<void>;
  onOpenHeldOrders: () => void;
  onOpenCameraScanner: () => void;
  connectionMode?: PosConnectionMode;
  cloudOnline?: boolean;
  quoteLoading?: boolean;
  catalogLoading?: boolean;
  shiftWorkspace?: ScaceShiftWorkspace | null;
  onRefreshCloudCatalog?: () => Promise<void>;
  onRetryCloudHealth?: () => Promise<void>;
  onLoadItemAddons?: (
    itemId: string,
  ) => Promise<{ addonGroups: ScaceAddonGroup[]; addons: ProductAddon[] }>;
  onApplyPromoCode?: (promoCode: string) => Promise<void>;
  onRemovePromoCode?: (promoCode: string) => Promise<void>;
  onOpenCartDiscount?: () => void;
  onRemoveCartDiscount?: () => void;
  onOpenLineDiscount?: (lineKeyOrProductId: string) => void;
  onOpenSplitPayment?: () => void;
  onQuickCreateCustomer?: (input: { name: string; phone?: string }) => Promise<void>;
  onClockInShift?: (options?: { allowUnscheduledOverride?: boolean }) => Promise<void>;
  onToggleShiftBreak?: (action: 'START' | 'END') => Promise<void>;
  onClockOutShift?: (
    handoverNotes: string,
    checklist: Array<{ id?: string; label: string; done?: boolean; completed?: boolean }>,
  ) => Promise<void>;
}

const DEFAULT_CATEGORIES = [
  'All Items',
  'Hardware',
  'RFID & Sensors',
  'Consumables',
  'Services',
];

const DEFAULT_HANDOVER_ITEMS = [
  'Counted cash drawer and verified float balance',
  'Cleared pending held orders or noted active preorders',
  'Verified receipt printer paper and scanner readiness',
];

export function SalesRegisterView({
  shift,
  settings,
  products,
  customers,
  cart,
  heldCount,
  selectedTender,
  onSelectTender,
  onAddToCart,
  onScanBarcode,
  onUpdateQty,
  onSelectCustomer,
  onCharge,
  onHoldSale,
  onClearCart,
  onOpenDrawer,
  onOpenHeldOrders,
  onOpenCameraScanner,
  connectionMode = 'demo',
  cloudOnline = true,
  quoteLoading = false,
  catalogLoading = false,
  shiftWorkspace = null,
  onRefreshCloudCatalog,
  onRetryCloudHealth,
  onLoadItemAddons,
  onApplyPromoCode,
  onRemovePromoCode,
  onOpenCartDiscount,
  onRemoveCartDiscount,
  onOpenLineDiscount,
  onOpenSplitPayment,
  onQuickCreateCustomer,
  onClockInShift,
  onToggleShiftBreak,
  onClockOutShift,
}: SalesRegisterViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All Items');
  const [configureTarget, setConfigureTarget] = useState<Product | null>(null);

  // Cloud promo & quick customer modals
  const [promoInput, setPromoInput] = useState('');
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');
  const [savingCust, setSavingCust] = useState(false);

  // Cashier Shift Attendance Handover dialog
  const [clockOutOpen, setClockOutOpen] = useState(false);
  const [handoverNotes, setHandoverNotes] = useState('');
  const [checklistState, setChecklistState] = useState<boolean[]>(
    DEFAULT_HANDOVER_ITEMS.map(() => true),
  );
  const [shiftBusy, setShiftBusy] = useState(false);

  const isCloudMode = connectionMode === 'cloud' || true;

  const categories = useMemo(() => {
    const dynamic = Array.from(
      new Set(products.map((p) => p.category).filter((c) => Boolean(c && c !== 'All Items'))),
    );
    return dynamic.length > 0 ? ['All Items', ...dynamic] : DEFAULT_CATEGORIES;
  }, [products]);

  const customerNames = useMemo(() => {
    const names = customers.map((c) => c.name);
    if (!names.includes('Walk-In Customer')) {
      names.unshift('Walk-In Customer');
    }
    if (cart.customerName && !names.includes(cart.customerName)) {
      names.push(cart.customerName);
    }
    return names;
  }, [customers, cart.customerName]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart.items) {
      map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
    }
    return map;
  }, [cart.items]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catMatch = activeCategory === 'All Items' || p.category === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      const baseMatch =
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q);
      if (baseMatch) return true;
      return Boolean(
        p.variants?.some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            v.barcode.toLowerCase().includes(q) ||
            v.label.toLowerCase().includes(q),
        ),
      );
    });
  }, [products, activeCategory, searchQuery]);

  const handleBarcodeSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const lowered = trimmed.toLowerCase();
    const exactMatch = products.find(
      (p) =>
        p.barcode.toLowerCase() === lowered ||
        p.sku.toLowerCase() === lowered ||
        p.variants?.some(
          (v) => v.barcode.toLowerCase() === lowered || v.sku.toLowerCase() === lowered,
        ),
    );
    if (exactMatch) {
      await onScanBarcode(trimmed);
      setSearchQuery('');
    }
  };

  const handleApplyPromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onApplyPromoCode || !promoInput.trim()) return;
    setApplyingPromo(true);
    try {
      await onApplyPromoCode(promoInput.trim().toUpperCase());
      setPromoInput('');
    } finally {
      setApplyingPromo(false);
    }
  };

  const handleQuickCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQuickCreateCustomer || !quickCustName.trim()) return;
    setSavingCust(true);
    try {
      await onQuickCreateCustomer({
        name: quickCustName.trim(),
        phone: quickCustPhone.trim() || undefined,
      });
      setQuickCustName('');
      setQuickCustPhone('');
      setQuickCustOpen(false);
    } finally {
      setSavingCust(false);
    }
  };

  const handleClockOutConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onClockOutShift) return;
    setShiftBusy(true);
    try {
      await onClockOutShift(
        handoverNotes.trim(),
        DEFAULT_HANDOVER_ITEMS.map((label, idx) => ({
          id: `chk-${idx + 1}`,
          label,
          done: checklistState[idx] ?? false,
          completed: checklistState[idx] ?? false,
        })),
      );
      setClockOutOpen(false);
      setHandoverNotes('');
    } finally {
      setShiftBusy(false);
    }
  };

  const shiftStatus = shiftWorkspace?.status ?? 'OFF_SHIFT';
  const isClockedIn = shiftStatus === 'CLOCKED_IN';
  const isOnBreak = shiftStatus === 'ON_BREAK';
  const hasAvailableShift = Boolean(shiftWorkspace?.hasAvailableShift);
  const shiftWindowLabel = (() => {
    if (!shiftWorkspace?.scheduledStart) return null;
    try {
      const start = new Date(shiftWorkspace.scheduledStart).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const end = shiftWorkspace.scheduledEnd
        ? new Date(shiftWorkspace.scheduledEnd).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : null;
      return end ? `${start}–${end}` : start;
    } catch {
      return null;
    }
  })();
  const clockInBlockedReason =
    !isClockedIn && !isOnBreak && shiftWorkspace?.canClockIn === false
      ? shiftWorkspace.readinessReasons?.[0] ??
        (shiftWorkspace.hasStaffProfile === false
          ? 'No staff profile linked to account'
          : null)
      : null;
  const canUnscheduledOverride = Boolean(
    !isClockedIn &&
      !isOnBreak &&
      !hasAvailableShift &&
      shiftWorkspace?.requireScheduledShiftForClockIn &&
      shiftWorkspace?.hasStaffProfile !== false,
  );
  const geofenceMetaLabel = (() => {
    if (!shiftWorkspace) return null;
    if (shiftWorkspace.activeAttendanceGeofenceStatus === 'OUTSIDE_GEOFENCE') {
      return typeof shiftWorkspace.activeAttendanceDistanceMeters === 'number'
        ? `Outside geofence (${Math.round(shiftWorkspace.activeAttendanceDistanceMeters)}m)`
        : 'Outside geofence';
    }
    if (shiftWorkspace.activeAttendanceGeofenceStatus === 'INSIDE') {
      return 'In geofence';
    }
    if (shiftWorkspace.geofenceConfigured && shiftWorkspace.geofenceEnforcementMode && shiftWorkspace.geofenceEnforcementMode !== 'OFF') {
      return `Geofence ${shiftWorkspace.effectiveGeofenceRadiusMeters ?? 150}m (${shiftWorkspace.geofenceEnforcementMode})`;
    }
    return null;
  })();
  const isClockInDisabled =
    shiftBusy ||
    (hasAvailableShift
      ? shiftWorkspace?.canClockIn === false
      : shiftWorkspace?.hasStaffProfile === false ||
        shiftWorkspace?.requireScheduledShiftForClockIn === true);

  return (
    <div className="flex-1 flex min-w-0 h-screen overflow-hidden">
      {/* Center Catalog Column: stationary header + filter bar, ONLY items list scrolls */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-sm font-semibold text-foreground whitespace-nowrap">Scace POS</h1>
            <span className="font-mono-tabular text-xs px-2 py-0.5 rounded bg-surface-container text-muted-foreground whitespace-nowrap hidden sm:inline-block">
              {shift.branchName} · {shift.registerName.replace('Register ', 'Reg ')}
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                cloudOnline
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-destructive/15 text-destructive',
              )}
            >
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  cloudOnline ? 'bg-success' : 'bg-destructive',
                )}
                aria-hidden="true"
              />
              <span>{cloudOnline ? 'Cloud Connected' : 'Cloud Offline'}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <form onSubmit={handleBarcodeSearchSubmit} className="relative w-56 lg:w-64">
              <ScanBarcode
                className="w-4 h-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Scan barcode or search SKU..."
                className="h-8 pl-8 pr-8 text-xs bg-surface-low focus:bg-card"
              />
              <button
                type="button"
                onClick={onOpenCameraScanner}
                title="Open Camera / Test Barcode Scanner"
                aria-label="Open Camera Barcode Scanner"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </form>

            {isCloudMode && onRefreshCloudCatalog && (
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => void onRefreshCloudCatalog()}
                title="Sync Catalog & Branch Stock"
                aria-label="Sync Catalog & Branch Stock"
                disabled={catalogLoading}
              >
                <RefreshCw
                  className={cn('w-3.5 h-3.5', catalogLoading && 'animate-spin')}
                  aria-hidden="true"
                />
              </Button>
            )}

            <Button type="button" variant="outline" size="sm" onClick={onOpenDrawer}>
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Drawer</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={onOpenHeldOrders}
              aria-label="Held Orders"
              title={`Held Orders (${heldCount})`}
              className="relative"
            >
              <PauseCircle className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
              {heldCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-primary absolute top-1 right-1" />
              )}
            </Button>
          </div>
        </header>

        {!cloudOnline && (
          <div
            role="status"
            className="bg-destructive/10 border-b border-destructive/20 px-6 py-2 flex items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2 text-destructive font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Unable to reach api.scace.io. Draft cart preserved — check network connectivity and retry.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onRetryCloudHealth && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void onRetryCloudHealth()}
                  className="h-7 px-2.5 text-[11px]"
                >
                  Retry Health
                </Button>
              )}
            </div>
          </div>
        )}

        {isCloudMode && onClockInShift && (
          <div className="bg-surface-low border-b border-border px-6 py-2 flex items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
              <span className="font-medium text-foreground">
                {shiftWorkspace?.staffName || shift.cashierName}
              </span>
              <span className="text-muted-foreground">·</span>
              <span
                className={cn(
                  'font-medium',
                  isClockedIn
                    ? 'text-success'
                    : isOnBreak
                      ? 'text-warning'
                      : hasAvailableShift
                        ? 'text-info'
                        : 'text-muted-foreground',
                )}
              >
                {isClockedIn
                  ? 'Shift Clocked In'
                  : isOnBreak
                    ? 'On Break'
                    : hasAvailableShift
                      ? 'Shift Available'
                      : 'Off Shift'}
              </span>
              {(shiftWorkspace?.shiftName || shiftWorkspace?.shiftNumber) && (
                <span className="text-muted-foreground truncate">
                  · {shiftWorkspace.shiftName || shiftWorkspace.shiftNumber}
                  {shiftWindowLabel ? ` (${shiftWindowLabel})` : ''}
                </span>
              )}
              {shiftWorkspace?.workCenterName && (
                <span className="text-muted-foreground hidden lg:inline">
                  · {shiftWorkspace.workCenterName}
                </span>
              )}
              {geofenceMetaLabel && (
                <span
                  className={cn(
                    'hidden lg:inline',
                    shiftWorkspace?.activeAttendanceGeofenceStatus === 'OUTSIDE_GEOFENCE'
                      ? 'text-warning font-medium'
                      : 'text-muted-foreground',
                  )}
                >
                  · {geofenceMetaLabel}
                </span>
              )}
              {shiftWorkspace?.activeAttendanceApprovalStatus === 'PENDING_APPROVAL' && (
                <span className="text-warning font-medium">· Pending Manager Approval</span>
              )}
              {clockInBlockedReason && (
                <span className="text-warning hidden md:inline">
                  · {clockInBlockedReason}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isClockedIn && !isOnBreak && (
                <>
                  <Button
                    type="button"
                    variant={hasAvailableShift ? 'default' : 'outline'}
                    size="sm"
                    disabled={isClockInDisabled}
                    title={clockInBlockedReason || undefined}
                    onClick={async () => {
                      setShiftBusy(true);
                      try {
                        await onClockInShift();
                      } finally {
                        setShiftBusy(false);
                      }
                    }}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    <span>
                      {shiftBusy
                        ? 'Clocking In...'
                        : hasAvailableShift
                          ? 'Clock In to Shift'
                          : 'Clock In'}
                    </span>
                  </Button>
                  {canUnscheduledOverride && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={shiftBusy}
                      onClick={async () => {
                        setShiftBusy(true);
                        try {
                          await onClockInShift({ allowUnscheduledOverride: true });
                        } finally {
                          setShiftBusy(false);
                        }
                      }}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      <span>Override Shift</span>
                    </Button>
                  )}
                </>
              )}
              {(isClockedIn || isOnBreak) && onToggleShiftBreak && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={shiftBusy}
                  onClick={async () => {
                    setShiftBusy(true);
                    try {
                      await onToggleShiftBreak(isOnBreak ? 'END' : 'START');
                    } finally {
                      setShiftBusy(false);
                    }
                  }}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <Coffee className="w-3 h-3" aria-hidden="true" />
                  <span>{isOnBreak ? 'End Break' : 'Start Break'}</span>
                </Button>
              )}
              {(isClockedIn || isOnBreak) && onClockOutShift && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={shiftBusy}
                  onClick={() => setClockOutOpen(true)}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  <span>Clock Out</span>
                </Button>
              )}
            </div>
          </div>
        )}

        <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="shrink-0 px-6 pt-5 pb-4 flex items-center justify-between gap-3 flex-wrap">
            <Tabs value={activeCategory} onValueChange={setActiveCategory}>
              <TabsList>
                {categories.map((cat) => (
                  <TabsTrigger key={cat} value={cat}>
                    {cat === 'All Items' ? `All Items (${products.length})` : cat}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <span className="text-[11px] font-medium text-muted-foreground whitespace-nowrap">
              Branch Stock · {cart.quoteCurrency || 'KES'}
            </span>
          </div>

          {/* Dedicated Scroll Container for Catalog Items List Only */}
          <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6">
            {catalogLoading && products.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 rounded-md border border-border bg-card p-3.5 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="min-h-[320px] rounded-md border border-dashed border-border bg-card flex flex-col items-center justify-center p-8 text-center">
                <ScanBarcode className="w-8 h-8 text-muted-foreground mb-2" />
                <p className="text-sm font-medium text-foreground">No matching products found</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Clear your SKU filter or try another category.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('All Items');
                  }}
                >
                  Reset Filter
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch">
                {filteredProducts.map((product) => {
                  const inCartQty = cartQtyMap.get(product.id) ?? 0;
                  const effectiveStock = getProductEffectiveStock(product);
                  const isLowStock = !product.isService && effectiveStock <= 10 && effectiveStock > 0;
                  const isOutOfStock = !product.isService && effectiveStock <= 0;
                  const configurable = isConfigurableProduct(product);
                  const priceSummary = getProductPriceSummary(product);
                  const configParts = [
                    product.variants?.length ? `${product.variants.length} variants` : null,
                    product.addons?.length
                      ? `${product.addons.length} addons`
                      : product.hasAddons
                        ? 'Add-ons'
                        : null,
                  ].filter(Boolean);

                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => {
                        if (configurable) {
                          setConfigureTarget(product);
                        } else {
                          void onAddToCart(product.id);
                        }
                      }}
                      className={cn(
                        'h-full text-left bg-card rounded-md p-3.5 flex flex-col justify-between gap-3 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:cursor-not-allowed',
                        inCartQty > 0
                          ? 'border border-primary hover:bg-surface-low'
                          : 'border border-border hover:border-primary hover:bg-surface-low/60',
                      )}
                    >
                      <div className="flex items-center justify-between w-full gap-2">
                        <span className="font-mono-tabular text-xs text-muted-foreground">
                          {product.sku}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {inCartQty > 0 && (
                            <span className="font-mono-tabular text-[11px] font-semibold text-primary">
                              {inCartQty} in cart
                            </span>
                          )}
                          {product.isService ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-info-container text-on-info-container text-[11px] font-medium">
                              Service
                            </span>
                          ) : isOutOfStock ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-destructive/15 text-destructive text-[11px] font-medium">
                              Out of stock
                            </span>
                          ) : (
                            <span
                              className={cn(
                                'inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium',
                                isLowStock
                                  ? 'bg-warning-container text-on-warning-container'
                                  : 'bg-success-container text-on-success-container',
                              )}
                            >
                              {effectiveStock} left
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <p className="text-[13px] font-medium text-foreground leading-snug">
                          {product.name}
                        </p>
                        <div className="flex items-baseline justify-between gap-2 mt-1">
                          <p className="font-display text-[15px] font-semibold text-foreground tabular-nums">
                            {priceSummary.hasRange
                              ? `From ${formatKsh(priceSummary.minPrice)}`
                              : formatKsh(priceSummary.minPrice)}
                          </p>
                          {configParts.length > 0 && (
                            <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                              {configParts.join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Stationary Full-Height Right Sidebar: Active Sale Cart & Checkout */}
      <aside className="w-[360px] shrink-0 bg-card border-l border-border h-screen overflow-hidden flex flex-col justify-between">
        <div className="flex flex-col flex-1 min-h-0">
          <div className="h-14 px-4 border-b border-border flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground leading-tight">Current Sale</h2>
              <p className="font-mono-tabular text-xs text-muted-foreground truncate">
                {cart.orderNumber} · {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Select
                value={cart.customerName}
                onValueChange={(v) => {
                  if (v !== null) void onSelectCustomer(v);
                }}
              >
                <SelectTrigger className="h-8 w-[144px] text-[11px] bg-surface-low px-2.5">
                  <span className="flex items-center gap-1.5 truncate">
                    <User className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                    <SelectValue />
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {customerNames.map((cust) => (
                    <SelectItem key={cust} value={cust}>
                      {cust}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {onQuickCreateCustomer && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setQuickCustOpen(true)}
                  title="Quick Add Customer"
                  aria-label="Quick Add Customer"
                  className="h-8 w-8"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border">
            {cart.items.length === 0 ? (
              <div className="h-full min-h-[240px] flex flex-col items-center justify-center p-6 text-center">
                <ShoppingBag className="w-7 h-7 text-muted-foreground mb-2" />
                <p className="text-[13px] font-medium text-foreground">Cart is empty</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Tap an item or scan a barcode to start a sale.
                </p>
              </div>
            ) : (
              cart.items.map((item) => {
                const rowKey = item.lineKey || item.productId;
                return (
                  <div
                    key={rowKey}
                    className="px-4 py-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{item.name}</p>
                      {item.variantLabel && (
                        <p className="text-[11px] text-muted-foreground truncate">
                          {item.variantLabel}
                        </p>
                      )}
                      {item.addons && item.addons.length > 0 && (
                        <div className="mt-0.5 space-y-0.5">
                          {item.addons.map((addon) => (
                            <p
                              key={addon.addonId}
                              className="text-[10px] text-muted-foreground truncate tabular-nums"
                            >
                              + {addon.name} (+{formatKsh(addon.price)})
                            </p>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <p className="font-mono-tabular text-xs text-muted-foreground">
                          {formatKsh(item.overrideUnitPrice ?? item.unitPrice)} × {item.quantity}
                        </p>
                        {typeof item.overrideUnitPrice === 'number' && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container text-[10px] font-medium">
                            Override
                          </span>
                        )}
                        {item.manualDiscount && item.manualDiscount.value > 0 && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-success-container text-on-success-container text-[10px] font-medium">
                            -{item.manualDiscount.type === 'PERCENT'
                              ? `${item.manualDiscount.value}%`
                              : formatKsh(item.manualDiscount.value)}
                          </span>
                        )}
                        {onOpenLineDiscount && (
                          <button
                            type="button"
                            onClick={() => onOpenLineDiscount(rowKey)}
                            aria-label={`Discount or override ${item.name}`}
                            className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground hover:text-primary cursor-pointer"
                          >
                            <Percent className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>{item.manualDiscount || typeof item.overrideUnitPrice === 'number' ? 'Edit' : 'Disc'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center border border-border rounded bg-surface-low">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${item.name}`}
                          onClick={() => onUpdateQty(rowKey, item.quantity - 1)}
                          className="w-6 h-6 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono-tabular text-xs px-1.5 text-foreground">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${item.name}`}
                          onClick={() => onUpdateQty(rowKey, item.quantity + 1)}
                          className="w-6 h-6 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="font-mono-tabular text-xs text-foreground w-[88px] text-right whitespace-nowrap">
                        {formatKsh(item.lineTotal)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="shrink-0">
          {isCloudMode && onApplyPromoCode && (
            <div className="px-4 py-2.5 border-t border-border bg-card flex flex-col gap-2">
              <form onSubmit={handleApplyPromoSubmit} className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Tag
                    className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <Input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Promo code (e.g. WELCOME10)"
                    className="h-7 pl-8 text-[11px] font-mono-tabular uppercase"
                  />
                </div>
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={!promoInput.trim() || applyingPromo || cart.items.length === 0}
                  className="h-7 px-2.5 text-[11px]"
                >
                  Apply
                </Button>
              </form>
              {cart.promoCodes && cart.promoCodes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {cart.promoCodes.map((code) => (
                    <span
                      key={code}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-container text-[11px] font-mono-tabular text-foreground"
                    >
                      <span>{code}</span>
                      {onRemovePromoCode && (
                        <button
                          type="button"
                          onClick={() => void onRemovePromoCode(code)}
                          aria-label={`Remove promo code ${code}`}
                          className="text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="px-4 py-3 bg-surface-low border-t border-border flex flex-col gap-1.5">
            {onOpenCartDiscount && (
              <div className="flex items-center justify-between gap-2 pb-1.5 mb-0.5 border-b border-dashed border-border">
                {cart.cartDiscount && cart.cartDiscount.value > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-success-container text-on-success-container text-[11px] font-medium">
                    <Percent className="w-3 h-3" aria-hidden="true" />
                    <span>
                      Cart:{' '}
                      {cart.cartDiscount.type === 'PERCENT'
                        ? `${cart.cartDiscount.value}%`
                        : formatKsh(cart.cartDiscount.value)}
                    </span>
                    {onRemoveCartDiscount && (
                      <button
                        type="button"
                        onClick={onRemoveCartDiscount}
                        aria-label="Remove cart discount"
                        className="ml-0.5 hover:text-destructive cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ) : (
                  <span className="text-[11px] text-muted-foreground">Manual discount</span>
                )}
                <button
                  type="button"
                  disabled={cart.items.length === 0}
                  onClick={onOpenCartDiscount}
                  className="text-[11px] font-medium text-primary hover:underline cursor-pointer disabled:opacity-40 disabled:no-underline"
                >
                  {cart.cartDiscount ? 'Edit Discount' : '+ Add Discount'}
                </button>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Subtotal</span>
              <span className="font-mono-tabular text-xs text-foreground">
                {formatKsh(cart.subtotal)}
              </span>
            </div>
            {cart.discountAmount > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  Discount{cart.discountRate > 0 ? ` (${Math.round(cart.discountRate * 100)}%)` : ''}
                </span>
                <span className="font-mono-tabular text-xs text-success">
                  -{formatKsh(cart.discountAmount)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                Sales Tax ({(cart.taxRate * 100).toFixed(2)}%)
              </span>
              <span className="font-mono-tabular text-xs text-foreground">
                {formatKsh(cart.taxAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 mt-1 border-t border-border">
              <span className="text-sm font-semibold text-foreground">
                {quoteLoading ? 'Updating Total...' : 'Total Due'}
              </span>
              <span className="font-display text-lg font-semibold text-foreground tabular-nums">
                {formatKsh(cart.totalDue)}
              </span>
            </div>
          </div>

          <div className="p-4 border-t border-border flex flex-col gap-3">
            <div className={cn('grid gap-2', onOpenSplitPayment ? 'grid-cols-3' : 'grid-cols-2')}>
              <button
                type="button"
                onClick={() => onSelectTender('Cash')}
                className={cn(
                  'py-1.5 rounded flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer transition-colors',
                  selectedTender === 'Cash'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cash</span>
              </button>
              <button
                type="button"
                disabled={!settings.mpesaEnabled}
                onClick={() => onSelectTender('Mobile')}
                className={cn(
                  'py-1.5 rounded flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-40',
                  selectedTender === 'Mobile'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mobile</span>
              </button>
              {onOpenSplitPayment && (
                <button
                  type="button"
                  disabled={cart.items.length === 0 || (isCloudMode && !cloudOnline)}
                  onClick={onOpenSplitPayment}
                  className="py-1.5 rounded flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer transition-colors border border-border bg-card text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-40"
                >
                  <Split className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Split</span>
                </button>
              )}
            </div>

            <Button
              type="button"
              size="lg"
              disabled={cart.items.length === 0 || (isCloudMode && !cloudOnline)}
              onClick={onCharge}
              className="w-full"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span className="tabular-nums">Charge {formatKsh(cart.totalDue)}</span>
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cart.items.length === 0}
                onClick={onHoldSale}
              >
                Hold Sale
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cart.items.length === 0}
                onClick={onClearCart}
                className="hover:text-destructive"
              >
                Clear Cart
              </Button>
            </div>
          </div>
        </div>
      </aside>

      <ProductConfigureSheet
        open={configureTarget !== null}
        onOpenChange={(open) => {
          if (!open) setConfigureTarget(null);
        }}
        product={configureTarget}
        onLoadItemAddons={onLoadItemAddons}
        onConfirm={onAddToCart}
      />

      <Dialog open={quickCustOpen} onOpenChange={setQuickCustOpen}>
        <DialogContent className="sm:max-w-md p-4 gap-3">
          <DialogHeader className="gap-1">
            <DialogTitle>Quick Add Customer</DialogTitle>
            <DialogDescription>Register customer and attach to active sale</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickCustomerSubmit} className="flex flex-col gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="quick-cust-name">Full Name / Business</Label>
              <Input
                id="quick-cust-name"
                value={quickCustName}
                onChange={(e) => setQuickCustName(e.target.value)}
                placeholder="e.g. Amina Wanjiku"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quick-cust-phone">Phone (M-Pesa STK)</Label>
              <Input
                id="quick-cust-phone"
                type="tel"
                value={quickCustPhone}
                onChange={(e) => setQuickCustPhone(e.target.value)}
                placeholder="+254 712 345 678"
                className="font-mono-tabular text-xs"
              />
            </div>
            <DialogFooter className="p-3">
              <Button type="button" variant="outline" onClick={() => setQuickCustOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingCust || !quickCustName.trim()}>
                {savingCust ? 'Saving...' : 'Save & Attach'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={clockOutOpen} onOpenChange={setClockOutOpen}>
        <DialogContent className="sm:max-w-md p-4 gap-3">
          <DialogHeader className="gap-1">
            <DialogTitle>Clock Out &amp; Shift Handover</DialogTitle>
            <DialogDescription>
              {shift.cashierName} · {shift.branchName}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleClockOutConfirm} className="flex flex-col gap-3">
            <div className="space-y-2">
              <Label className="text-xs">Handover Checklist</Label>
              <div className="space-y-2 rounded border border-border bg-surface-low p-3">
                {DEFAULT_HANDOVER_ITEMS.map((item, idx) => (
                  <label key={item} className="flex items-center gap-2 text-xs cursor-pointer">
                    <Checkbox
                      checked={checklistState[idx]}
                      onCheckedChange={(checked) =>
                        setChecklistState((prev) =>
                          prev.map((v, i) => (i === idx ? Boolean(checked) : v)),
                        )
                      }
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="handover-notes">Handover Notes (Optional)</Label>
              <Input
                id="handover-notes"
                value={handoverNotes}
                onChange={(e) => setHandoverNotes(e.target.value)}
                placeholder="Till balanced, no pending M-Pesa holds"
              />
            </div>
            <DialogFooter className="p-3">
              <Button type="button" variant="outline" onClick={() => setClockOutOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={shiftBusy}>
                {shiftBusy ? 'Clocking Out...' : 'Confirm Clock Out'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
