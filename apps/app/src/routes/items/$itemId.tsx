import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import { Switch } from '@scace/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  BadgeDollarSign,
  Copy,
  Edit3,
  History,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Ruler,
  Sparkles,
  Warehouse,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { ItemUnitsPanel } from '@/components/erp/ItemUnitsPanel';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import {
  addCatalogPricingTier,
  adjustCatalogBranchStock,
  duplicateCatalogEntry,
  fetchCatalogItemDetail,
  getApiErrorMessage,
  isValidCatalogSku,
  updateCatalogEntry,
} from '@/lib/catalog-api';
import { getCategoryOptionNames } from '@/lib/categories-api';
import {
  calculateItemMarginPct,
  formatCurrency,
  getItemStock,
  getStockHealth,
} from '@/lib/erp-logic';
import {
  KRA_ITEM_TYPE_OPTIONS,
  KRA_TAX_CODE_OPTIONS,
  type KraTaxCode,
  syncKraCatalogItem,
} from '@/lib/kra-api';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { Branch, CatalogItem, ItemStatus, Supplier } from '@/types/erp';

export const Route = createFileRoute('/items/$itemId')({
  component: ItemDetailPage,
});

const NO_SUPPLIER_VALUE = '__none__';

function RequiredMark() {
  return (
    <span className="text-destructive font-semibold ml-0.5" aria-hidden="true">
      *
    </span>
  );
}

function AutoTag({ label = 'Auto-generated' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-[4px] border border-primary/25 bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.03em] text-primary">
      <Sparkles className="size-2.5" />
      {label}
    </span>
  );
}

function ItemDetailPage() {
  const { itemId } = Route.useParams();
  const { state } = useWorkspace();
  const { session, organization } = useAuth();
  const navigate = useNavigate();

  const canEdit = hasErpPermission(session, { item: ['update'] });
  const canArchive = hasErpPermission(session, { item: ['archive'] });
  const canCreate = hasErpPermission(session, { item: ['create'] });
  const canSyncKra = hasErpPermission(session, { kra: ['sync'] });

  const [item, setItem] = React.useState<CatalogItem | null>(null);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [relatedItems, setRelatedItems] = React.useState<CatalogItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [notFound, setNotFound] = React.useState(false);

  const [mutating, setMutating] = React.useState(false);
  const [adjustingBranchId, setAdjustingBranchId] = React.useState<string | null>(null);

  const [editOpen, setEditOpen] = React.useState(false);
  const [tierOpen, setTierOpen] = React.useState(false);
  const [packsCount, setPacksCount] = React.useState<number | null>(null);

  const [editName, setEditName] = React.useState('');
  const [editSku, setEditSku] = React.useState('');
  const [editCategory, setEditCategory] = React.useState('');
  const [editBarcode, setEditBarcode] = React.useState('');
  const [editBrand, setEditBrand] = React.useState('');
  const [editUnit, setEditUnit] = React.useState('unit');
  const [editPrice, setEditPrice] = React.useState('0');
  const [editCost, setEditCost] = React.useState('0');
  const [editWholesale, setEditWholesale] = React.useState('');
  const [editSupplierId, setEditSupplierId] = React.useState(NO_SUPPLIER_VALUE);
  const [editReorder, setEditReorder] = React.useState('20');
  const [editTargetStock, setEditTargetStock] = React.useState('');
  const [editLeadTime, setEditLeadTime] = React.useState('7');
  const [editTrackExpiry, setEditTrackExpiry] = React.useState(false);
  const [editShelfLifeDays, setEditShelfLifeDays] = React.useState('');
  const [editExpiryWarningDays, setEditExpiryWarningDays] = React.useState('');
  const [editExpiryCriticalDays, setEditExpiryCriticalDays] = React.useState('');
  const [editLotStrategy, setEditLotStrategy] = React.useState<'FEFO' | 'FIFO'>('FEFO');
  const [editStatus, setEditStatus] = React.useState<ItemStatus>('Active');
  const [editTaxClass, setEditTaxClass] = React.useState('Standard Tax');
  const [editKraTaxCode, setEditKraTaxCode] = React.useState<KraTaxCode>('B');
  const [editKraItemClassCode, setEditKraItemClassCode] = React.useState('99000000');
  const [editKraItemTypeCode, setEditKraItemTypeCode] = React.useState('2');
  const [editKraPackagingUnitCode, setEditKraPackagingUnitCode] = React.useState('NT');
  const [editKraQuantityUnitCode, setEditKraQuantityUnitCode] = React.useState('U');
  const [editKraOriginNationCode, setEditKraOriginNationCode] = React.useState('KE');
  const [editGlRevenue, setEditGlRevenue] = React.useState('4010 · Merchandise Sales');
  const [editGlCogs, setEditGlCogs] = React.useState('5010 · Cost of Goods');
  const [editBundleAssembly, setEditBundleAssembly] = React.useState<'virtual' | 'physical'>(
    'virtual',
  );
  const [editDesc, setEditDesc] = React.useState('');
  const [editAttempted, setEditAttempted] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [syncingKra, setSyncingKra] = React.useState(false);

  const [tierName, setTierName] = React.useState('');
  const [tierMinQty, setTierMinQty] = React.useState('50');
  const [tierPrice, setTierPrice] = React.useState('');
  const [tierAttempted, setTierAttempted] = React.useState(false);
  const [tierError, setTierError] = React.useState<string | null>(null);

  const resetEditForm = React.useCallback((source: CatalogItem) => {
    setEditName(source.name);
    setEditSku(source.sku);
    setEditCategory(source.category);
    setEditBarcode(source.barcode ?? '');
    setEditBrand(source.brand ?? '');
    setEditUnit(source.unit || 'unit');
    setEditPrice(String(source.unitPrice));
    setEditCost(String(source.costBasis));
    setEditWholesale(
      source.wholesalePrice !== undefined && source.wholesalePrice > 0
        ? String(source.wholesalePrice)
        : '',
    );
    setEditSupplierId(source.supplierId || NO_SUPPLIER_VALUE);
    setEditReorder(String(source.reorderPoint));
    setEditTargetStock(
      source.targetStockQty !== null && source.targetStockQty !== undefined
        ? String(source.targetStockQty)
        : '',
    );
    setEditLeadTime(String(source.leadTimeDays ?? 7));
    setEditTrackExpiry(Boolean(source.trackExpiry));
    setEditShelfLifeDays(
      source.shelfLifeDays !== null && source.shelfLifeDays !== undefined
        ? String(source.shelfLifeDays)
        : '',
    );
    setEditExpiryWarningDays(
      source.expiryWarningDays !== null && source.expiryWarningDays !== undefined
        ? String(source.expiryWarningDays)
        : '',
    );
    setEditExpiryCriticalDays(
      source.expiryCriticalDays !== null && source.expiryCriticalDays !== undefined
        ? String(source.expiryCriticalDays)
        : '',
    );
    setEditLotStrategy(source.lotAllocationStrategy === 'FIFO' ? 'FIFO' : 'FEFO');
    setEditStatus(source.status);
    setEditTaxClass(source.taxClass ?? 'Standard Tax');
    setEditKraTaxCode(source.kraTaxCode ?? 'B');
    setEditKraItemClassCode(source.kraItemClassCode ?? '99000000');
    setEditKraItemTypeCode(
      source.kraItemTypeCode ??
        (source.type === 'service' ? '3' : source.type === 'raw_material' ? '1' : '2'),
    );
    setEditKraPackagingUnitCode(source.kraPackagingUnitCode ?? 'NT');
    setEditKraQuantityUnitCode(source.kraQuantityUnitCode ?? 'U');
    setEditKraOriginNationCode(source.kraOriginNationCode ?? 'KE');
    setEditGlRevenue(source.glRevenueAccount ?? '4010 · Merchandise Sales');
    setEditGlCogs(source.glCogsAccount ?? '5010 · Cost of Goods');
    setEditBundleAssembly(source.bundleAssembly ?? 'virtual');
    setEditDesc(source.description);
    setEditAttempted(false);
    setEditError(null);
  }, []);

  const resetTierForm = React.useCallback((source: CatalogItem) => {
    setTierName('');
    setTierMinQty('50');
    setTierPrice(String(Math.round(source.unitPrice * 0.85 * 100) / 100));
    setTierAttempted(false);
    setTierError(null);
  }, []);

  const applyDetail = React.useCallback(
    (detail: {
      item: CatalogItem;
      branches: Branch[];
      suppliers: Supplier[];
      relatedItems: CatalogItem[];
    }) => {
      setItem(detail.item);
      setBranches(detail.branches);
      setSuppliers(detail.suppliers);
      setRelatedItems(detail.relatedItems);
    },
    [],
  );

  const loadDetail = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const detail = await fetchCatalogItemDetail(session, itemId);
      if (!detail) {
        setItem(null);
        setNotFound(true);
      } else {
        applyDetail(detail);
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load catalog item.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, itemId, applyDetail]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  React.useEffect(() => {
    if (!item) return;
    resetEditForm(item);
    setTierPrice(String(Math.round(item.unitPrice * 0.85 * 100) / 100));
  }, [item, resetEditForm]);

  if (loading && !item) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" />
        <span>Loading item {itemId}...</span>
      </div>
    );
  }

  if (loadError && !item) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center space-y-3">
        <AlertCircle className="size-6 text-status-error mx-auto" />
        <p className="text-sm font-semibold">Unable to load item</p>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">{loadError}</p>
        <div className="flex justify-center gap-2 pt-1">
          <Button variant="outline" size="sm" onClick={() => void loadDetail()}>
            Retry
          </Button>
          <Button variant="outline" size="sm" render={<Link to="/items" />}>
            Back to Catalog
          </Button>
        </div>
      </div>
    );
  }

  if (notFound || !item) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Item {itemId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/items" />}>
          Back to Catalog
        </Button>
      </div>
    );
  }

  const currency = item.currency || state.settings.currency;
  const supplier = suppliers.find((s) => s.id === item.supplierId);
  const totalStock = getItemStock(item, 'ALL');
  const margin = calculateItemMarginPct(item.costBasis, item.unitPrice);
  const activeBranchCount = branches.filter((b) => (item.stockByBranch[b.id] ?? 0) > 0).length;
  const wholesalePrice =
    item.wholesalePrice ?? item.pricingTiers[1]?.unitPrice ?? Math.round(item.unitPrice * 0.78);
  const services = relatedItems.filter((i) => i.type === 'service');
  const flags = item.channelFlags ?? {
    posCheckout: item.type !== 'raw_material',
    b2bPortal: true,
    trackSerialLot: false,
    allowBackorder: false,
  };

  const trimmedEditName = editName.trim();
  const normalizedEditSku = editSku.trim().toUpperCase();
  const trimmedEditUnit = editUnit.trim();
  const parsedEditPrice = Number.parseFloat(editPrice);
  const parsedEditCost = Number.parseFloat(editCost);
  const parsedEditWholesale = editWholesale.trim() === '' ? null : Number.parseFloat(editWholesale);
  const parsedEditReorder = Number.parseInt(editReorder, 10);
  const parsedEditLeadTime = Number.parseInt(editLeadTime, 10);

  const editNameError = !trimmedEditName ? 'Item name is required.' : null;
  const editSkuError = !normalizedEditSku
    ? 'SKU is required.'
    : !isValidCatalogSku(normalizedEditSku)
      ? 'Use only letters, numbers, dots, underscores, or hyphens (max 64 chars).'
      : null;
  const editUnitError = !trimmedEditUnit ? 'Unit of measure is required.' : null;
  const editPriceError =
    editPrice.trim() === '' || !Number.isFinite(parsedEditPrice) || parsedEditPrice < 0
      ? 'Enter a valid retail price (0 or greater).'
      : null;
  const editCostError =
    editCost.trim() !== '' && (!Number.isFinite(parsedEditCost) || parsedEditCost < 0)
      ? 'Unit cost must be 0 or greater.'
      : null;
  const editWholesaleError =
    parsedEditWholesale !== null &&
    (!Number.isFinite(parsedEditWholesale) || parsedEditWholesale < 0)
      ? 'Wholesale price must be 0 or greater.'
      : null;

  const editMarginPreview = calculateItemMarginPct(
    Number.isFinite(parsedEditCost) ? Math.max(0, parsedEditCost) : 0,
    Number.isFinite(parsedEditPrice) ? Math.max(0, parsedEditPrice) : 0,
  );
  const editWholesaleMarginPreview =
    parsedEditWholesale !== null && Number.isFinite(parsedEditWholesale) && parsedEditWholesale > 0
      ? calculateItemMarginPct(
          Number.isFinite(parsedEditCost) ? Math.max(0, parsedEditCost) : 0,
          parsedEditWholesale,
        )
      : null;

  const parsedTierQty = Number.parseInt(tierMinQty, 10);
  const parsedTierPrice = Number.parseFloat(tierPrice);
  const tierQtyError =
    !Number.isFinite(parsedTierQty) || parsedTierQty < 1 ? 'Min qty >= 1.' : null;
  const tierPriceError =
    tierPrice.trim() === '' || !Number.isFinite(parsedTierPrice) || parsedTierPrice < 0
      ? 'Enter a valid tier unit price.'
      : null;
  const tierMarginPreview = calculateItemMarginPct(
    item.costBasis,
    Number.isFinite(parsedTierPrice) ? Math.max(0, parsedTierPrice) : 0,
  );

  const handleDuplicate = async () => {
    if (mutating || !canCreate) return;
    setMutating(true);
    try {
      const created = await duplicateCatalogEntry(session, item);
      toast.success(`Duplicated item as ${created.sku} (Draft).`);
      void navigate({ to: '/items/$itemId', params: { itemId: created.id } });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to duplicate catalog item.'));
    } finally {
      setMutating(false);
    }
  };

  const handleToggleArchive = async () => {
    if (mutating || !canArchive) return;
    setMutating(true);
    try {
      const targetStatus: ItemStatus = item.status === 'Archived' ? 'Active' : 'Archived';
      const updated = await updateCatalogEntry(session, item, {
        status: targetStatus,
        reason:
          targetStatus === 'Archived' ? 'Archived from item detail' : 'Restored from item detail',
      });
      setItem(updated);
      toast.success(
        targetStatus === 'Archived' ? `Archived ${item.sku}.` : `Restored ${item.sku}.`,
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update archive status.'));
    } finally {
      setMutating(false);
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mutating || !canEdit) return;
    setEditAttempted(true);
    setEditError(null);

    const validationError =
      editNameError ??
      editSkuError ??
      editUnitError ??
      editPriceError ??
      editCostError ??
      editWholesaleError;
    if (validationError) {
      setEditError(validationError);
      return;
    }

    const hasFieldChanges =
      trimmedEditName !== item.name ||
      normalizedEditSku !== item.sku ||
      (editCategory.trim() || item.category) !== item.category ||
      (editBarcode.trim() || '') !== (item.barcode ?? '') ||
      (editBrand.trim() || '') !== (item.brand ?? '') ||
      trimmedEditUnit !== (item.unit || 'unit') ||
      parsedEditPrice !== item.unitPrice ||
      (Number.isFinite(parsedEditCost) ? Math.max(0, parsedEditCost) : 0) !== item.costBasis ||
      (parsedEditWholesale !== null && parsedEditWholesale > 0 ? parsedEditWholesale : null) !==
        (item.wholesalePrice && item.wholesalePrice > 0 ? item.wholesalePrice : null) ||
      (editSupplierId === NO_SUPPLIER_VALUE ? '' : editSupplierId) !== (item.supplierId ?? '') ||
      (Number.isFinite(parsedEditReorder) ? Math.max(0, parsedEditReorder) : 0) !==
        item.reorderPoint ||
      (editTargetStock.trim() === ''
        ? null
        : Math.max(0, Number.parseInt(editTargetStock, 10) || 0)) !==
        (item.targetStockQty ?? null) ||
      (Number.isFinite(parsedEditLeadTime) ? Math.max(0, parsedEditLeadTime) : 0) !==
        (item.leadTimeDays ?? 7) ||
      editTrackExpiry !== Boolean(item.trackExpiry) ||
      (editShelfLifeDays.trim() === ''
        ? null
        : Math.max(1, Number.parseInt(editShelfLifeDays, 10) || 1)) !==
        (item.shelfLifeDays ?? null) ||
      (editExpiryWarningDays.trim() === ''
        ? null
        : Math.max(1, Number.parseInt(editExpiryWarningDays, 10) || 1)) !==
        (item.expiryWarningDays ?? null) ||
      (editExpiryCriticalDays.trim() === ''
        ? null
        : Math.max(0, Number.parseInt(editExpiryCriticalDays, 10) || 0)) !==
        (item.expiryCriticalDays ?? null) ||
      editLotStrategy !== (item.lotAllocationStrategy === 'FIFO' ? 'FIFO' : 'FEFO') ||
      editTaxClass.trim() !== (item.taxClass ?? 'Standard Tax') ||
      editKraTaxCode !== (item.kraTaxCode ?? 'B') ||
      (editKraItemClassCode.trim() || null) !== (item.kraItemClassCode ?? null) ||
      (editKraItemTypeCode.trim() || null) !== (item.kraItemTypeCode ?? null) ||
      (editKraPackagingUnitCode.trim().toUpperCase() || null) !==
        (item.kraPackagingUnitCode ?? null) ||
      (editKraQuantityUnitCode.trim().toUpperCase() || null) !==
        (item.kraQuantityUnitCode ?? null) ||
      (editKraOriginNationCode.trim().toUpperCase() || null) !==
        (item.kraOriginNationCode ?? null) ||
      editGlRevenue.trim() !== (item.glRevenueAccount ?? '4010 · Merchandise Sales') ||
      editGlCogs.trim() !== (item.glCogsAccount ?? '5010 · Cost of Goods') ||
      (item.type === 'bundle' && editBundleAssembly !== (item.bundleAssembly ?? 'virtual')) ||
      editDesc.trim() !== (item.description ?? '').trim();

    if (item.status === 'Archived' && editStatus === 'Archived' && hasFieldChanges) {
      setEditError('Switch Status to Active or Draft to restore this item before saving edits.');
      return;
    }

    setMutating(true);
    try {
      const updated = await updateCatalogEntry(session, item, {
        name: trimmedEditName,
        sku: normalizedEditSku,
        category: editCategory.trim() || item.category,
        barcode: editBarcode.trim() ? editBarcode.trim() : null,
        brand: editBrand.trim() ? editBrand.trim() : null,
        unit: trimmedEditUnit,
        unitPrice: Math.max(0, parsedEditPrice),
        costBasis: Number.isFinite(parsedEditCost) ? Math.max(0, parsedEditCost) : 0,
        wholesalePrice:
          parsedEditWholesale !== null && parsedEditWholesale > 0 ? parsedEditWholesale : null,
        supplierId: editSupplierId === NO_SUPPLIER_VALUE ? null : editSupplierId,
        reorderPoint: Number.isFinite(parsedEditReorder) ? Math.max(0, parsedEditReorder) : 0,
        targetStockQty:
          editTargetStock.trim() === ''
            ? null
            : Math.max(0, Number.parseInt(editTargetStock, 10) || 0),
        leadTimeDays: Number.isFinite(parsedEditLeadTime) ? Math.max(0, parsedEditLeadTime) : 0,
        trackExpiry: editTrackExpiry,
        shelfLifeDays:
          editTrackExpiry && editShelfLifeDays.trim() !== ''
            ? Math.max(1, Number.parseInt(editShelfLifeDays, 10) || 1)
            : null,
        expiryWarningDays:
          editTrackExpiry && editExpiryWarningDays.trim() !== ''
            ? Math.max(1, Number.parseInt(editExpiryWarningDays, 10) || 1)
            : null,
        expiryCriticalDays:
          editTrackExpiry && editExpiryCriticalDays.trim() !== ''
            ? Math.max(0, Number.parseInt(editExpiryCriticalDays, 10) || 0)
            : null,
        lotAllocationStrategy: editLotStrategy,
        status: editStatus,
        taxClass: editTaxClass.trim() || 'Standard Tax',
        kraTaxCode: editKraTaxCode,
        kraItemClassCode: editKraItemClassCode.trim() || null,
        kraItemTypeCode: editKraItemTypeCode.trim() || null,
        kraPackagingUnitCode: editKraPackagingUnitCode.trim().toUpperCase() || null,
        kraQuantityUnitCode: editKraQuantityUnitCode.trim().toUpperCase() || null,
        kraOriginNationCode: editKraOriginNationCode.trim().toUpperCase() || null,
        glRevenueAccount: editGlRevenue.trim() || '4010 · Merchandise Sales',
        glCogsAccount: editGlCogs.trim() || '5010 · Cost of Goods',
        bundleAssembly: item.type === 'bundle' ? editBundleAssembly : undefined,
        description: editDesc.trim() ? editDesc.trim() : null,
      });
      setItem(updated);
      setEditOpen(false);
      toast.success(`Saved changes to ${updated.sku}.`);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to update catalog item.');
      setEditError(msg);
      toast.error(msg);
    } finally {
      setMutating(false);
    }
  };

  const handleAddTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mutating || !canEdit) return;
    setTierAttempted(true);
    setTierError(null);
    const validationError = tierQtyError ?? tierPriceError;
    if (validationError) {
      setTierError(validationError);
      return;
    }
    setMutating(true);
    try {
      const detail = await addCatalogPricingTier(session, item, {
        tierName: tierName.trim() || `Volume ${parsedTierQty}+`,
        minQty: Math.max(1, parsedTierQty),
        unitPrice: Math.max(0, parsedTierPrice),
      });
      applyDetail(detail);
      setTierOpen(false);
      setTierName('');
      setTierAttempted(false);
      setTierError(null);
      toast.success(`Added pricing tier for ${item.sku}.`);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to add pricing tier.');
      setTierError(msg);
      toast.error(msg);
    } finally {
      setMutating(false);
    }
  };

  const toggleFlag = async (key: keyof typeof flags, value: boolean) => {
    if (mutating) return;
    setMutating(true);
    try {
      const updated = await updateCatalogEntry(session, item, {
        channelFlags: {
          ...flags,
          [key]: value,
        },
        ...(item.type === 'raw_material' && key === 'posCheckout'
          ? {
              fulfillmentRules: {
                requireWorkOrderNotes: item.fulfillmentRules?.requireWorkOrderNotes ?? false,
                allowBundleInclusion: item.fulfillmentRules?.allowBundleInclusion ?? false,
                autoDeductBom: item.fulfillmentRules?.autoDeductBom ?? true,
                lowStockPoAlert: item.fulfillmentRules?.lowStockPoAlert ?? true,
                hideFromPos: !value,
              },
            }
          : {}),
        reason: `Toggled ${key} channel rule`,
      });
      setItem(updated);
      toast.success('Updated channel rules.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update channel rules.'));
    } finally {
      setMutating(false);
    }
  };

  const handleQuickAdjustStock = async (branchId: string, delta: number, reason: string) => {
    if (adjustingBranchId) return;
    setAdjustingBranchId(branchId);
    try {
      await adjustCatalogBranchStock(session, {
        itemId: item.id,
        locationId: branchId,
        quantityDelta: delta,
        reason,
      });
      toast.success(`Adjusted stock (${delta > 0 ? `+${delta}` : delta}) for ${item.sku}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to adjust branch stock.'));
    } finally {
      setAdjustingBranchId(null);
    }
  };

  const handleSyncToKra = async () => {
    if (!session || syncingKra || !canSyncKra) return;
    setSyncingKra(true);
    try {
      await syncKraCatalogItem(session, item.id, organization?.id);
      toast.success(`Synced ${item.sku} to KRA eTIMS.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to sync item to KRA eTIMS.'));
    } finally {
      setSyncingKra(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon-sm" render={<Link to="/items" />}>
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{item.id}</span>
              <span className="font-mono text-xs text-muted-foreground">· {item.sku}</span>
              <StatusBadge label={item.status} />
            </div>
            <h2 className="font-headline text-2xl font-bold tracking-tight mt-0.5">{item.name}</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={loading || mutating}
            onClick={() => void loadDetail()}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          {canCreate ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={mutating}
              onClick={() => void handleDuplicate()}
            >
              <Copy className="size-3.5" />
              <span>Duplicate</span>
            </Button>
          ) : null}
          {canArchive ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={mutating}
              onClick={() => void handleToggleArchive()}
            >
              <Archive className="size-3.5" />
              <span>{item.status === 'Archived' ? 'Restore' : 'Archive'}</span>
            </Button>
          ) : null}
          {canEdit ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={mutating}
              onClick={() => {
                resetEditForm(item);
                setEditOpen(true);
              }}
            >
              <Edit3 className="size-3.5" />
              <span>Edit Item</span>
            </Button>
          ) : null}
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/transfers" />}
          >
            <ArrowLeftRight className="size-3.5" />
            <span>Transfer Stock</span>
          </Button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Base Retail Price</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(item.unitPrice, currency)}
          </p>
          <span className="text-[11px] text-muted-foreground font-mono">
            Wholesale {formatCurrency(wholesalePrice, currency)}
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Landed Unit Cost</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(item.costBasis, currency)}
          </p>
          <span className="text-[11px] text-status-success-fg font-mono">
            {margin}% gross margin
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Total On Hand</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {totalStock.toLocaleString()} {item.unit}
          </p>
          <span className="text-[11px] text-muted-foreground">
            Stocked across {activeBranchCount} branches
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Catalog Revision</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">v{item.version ?? 1}</p>
          <span className="text-[11px] text-muted-foreground capitalize">
            {item.type.replace('_', ' ')}
          </span>
        </article>
      </section>

      <Tabs defaultValue="overview" className="w-full gap-4">
        <div className="bg-card border border-border rounded-[6px] px-4">
          <TabsList variant="line" className="border-b-0">
            <TabsTrigger value="overview">
              <Info />
              <span>Overview</span>
            </TabsTrigger>
            <TabsTrigger value="pricing">
              <BadgeDollarSign />
              <span>Pricing & Tiers</span>
              <TabBadge>{item.pricingTiers.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="units">
              <Ruler />
              <span>Units & Packs</span>
              {packsCount !== null ? <TabBadge>{packsCount}</TabBadge> : null}
            </TabsTrigger>
            <TabsTrigger value="stock">
              <Warehouse />
              <span>Stock & Suppliers</span>
              <TabBadge>{branches.length}</TabBadge>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 flex flex-col gap-5">
              <div className="bg-card border border-border rounded-[6px] p-5 space-y-4">
                <h3 className="text-sm font-semibold">Technical Specifications</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {item.description || 'No catalog specification provided.'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-1">
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Category</span>
                    <span className="font-medium">{item.category}</span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Barcode / UPC</span>
                    <span className="font-mono font-medium">{item.barcode || 'Not assigned'}</span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Safety Buffer</span>
                    <span className="font-mono font-medium">{item.reorderPoint} / branch</span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Brand</span>
                    <span className="font-medium">{item.brand || 'Unassigned'}</span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Unit of Measure</span>
                    <span className="font-mono font-medium">{item.unit}</span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Lead Time</span>
                    <span className="font-mono font-medium">{item.leadTimeDays ?? 7} days</span>
                  </div>
                </div>
              </div>

              {item.bundleComponents && item.bundleComponents.length > 0 ? (
                <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                  <h3 className="text-sm font-semibold">Included Bundle Components</h3>
                  <div className="divide-y divide-border">
                    {item.bundleComponents.map((c) => {
                      const comp = relatedItems.find((x) => x.id === c.itemId);
                      if (!comp) return null;
                      return (
                        <div
                          key={c.itemId}
                          className="py-2 flex items-center justify-between text-xs"
                        >
                          <div>
                            <Link
                              to="/items/$itemId"
                              params={{ itemId: comp.id }}
                              className="font-semibold text-primary hover:underline"
                            >
                              {comp.name}
                            </Link>
                            <span className="font-mono text-[11px] text-muted-foreground ml-2">
                              {comp.sku}
                            </span>
                          </div>
                          <span className="font-mono font-semibold">Qty {c.quantity}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                <h3 className="text-sm font-semibold">Accounting &amp; GL Mapping</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Revenue Account</span>
                    <span className="font-mono font-medium">
                      {item.glRevenueAccount ?? '4010 · Merchandise Sales'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">COGS Account</span>
                    <span className="font-mono font-medium">
                      {item.glCogsAccount ?? '5010 · Cost of Goods'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Tax Class</span>
                    <span className="font-medium">{item.taxClass ?? 'Standard Tax'}</span>
                  </div>
                </div>
              </div>

              <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">KRA eTIMS Compliance</h3>
                    <p className="text-[11px] text-muted-foreground">
                      Tax code, UNSPSC classification, and item master sync state
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="xs"
                      className="rounded-[4px]"
                      render={<Link to="/compliance" />}
                    >
                      Open Ledger
                    </Button>
                    {canSyncKra ? (
                      <Button
                        size="xs"
                        variant="outline"
                        className="rounded-[4px] gap-1"
                        disabled={syncingKra || mutating}
                        onClick={() => void handleSyncToKra()}
                      >
                        {syncingKra ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <RefreshCw className="size-3" />
                        )}
                        <span>Sync to KRA</span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">KRA Tax Code</span>
                    <span className="font-mono font-semibold">{item.kraTaxCode ?? 'B'}</span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Item Class</span>
                    <span className="font-mono font-medium">
                      {item.kraItemClassCode ?? '99000000'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Registered Code</span>
                    <span className="font-mono font-medium">
                      {item.kraRegisteredItemCode || 'Not synced'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                    <span className="text-muted-foreground block text-[11px]">Last KRA Sync</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {item.kraLastSyncedAt
                        ? new Date(item.kraLastSyncedAt).toLocaleDateString()
                        : 'Never'}
                    </span>
                  </div>
                </div>

                {item.kraLastSyncError ? (
                  <p className="text-[11px] text-status-error-fg bg-status-error-bg border border-status-error/30 rounded-[4px] px-3 py-2">
                    Last sync error: {item.kraLastSyncError}
                  </p>
                ) : null}
              </div>

              {item.recentUpdates && item.recentUpdates.length > 0 ? (
                <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <History className="size-4 text-muted-foreground" />
                    <span>Revision History</span>
                  </h3>
                  <div className="divide-y divide-border">
                    {item.recentUpdates.slice(0, 5).map((rev) => (
                      <div
                        key={rev.id}
                        className="py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="text-foreground">{rev.summary}</span>
                        <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                          {new Date(rev.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="lg:col-span-4 flex flex-col gap-5">
              <div className="bg-card border border-border rounded-[6px] p-5 space-y-3 text-xs">
                <h3 className="text-sm font-semibold">Operational Rules</h3>
                <div className="flex items-center justify-between gap-2">
                  <span>
                    {item.type === 'raw_material'
                      ? 'Sellable (Retail POS Checkout)'
                      : 'Retail POS Checkout'}
                  </span>
                  <Switch
                    checked={flags.posCheckout}
                    disabled={mutating || !canEdit}
                    onCheckedChange={(v) => void toggleFlag('posCheckout', v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>B2B Portal Ordering</span>
                  <Switch
                    checked={flags.b2bPortal}
                    disabled={mutating || !canEdit}
                    onCheckedChange={(v) => void toggleFlag('b2bPortal', v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Serial / Dye-Lot Tracking</span>
                  <Switch
                    checked={flags.trackSerialLot}
                    disabled={mutating || !canEdit}
                    onCheckedChange={(v) => void toggleFlag('trackSerialLot', v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Allow Backorder Reservations</span>
                  <Switch
                    checked={flags.allowBackorder}
                    disabled={mutating || !canEdit}
                    onCheckedChange={(v) => void toggleFlag('allowBackorder', v)}
                  />
                </div>
              </div>

              <div className="bg-card border border-border rounded-[6px] p-5 space-y-3">
                <h3 className="text-sm font-semibold">Primary Vendor</h3>
                {supplier ? (
                  <div className="p-3.5 rounded-[4px] bg-surface-subtle border border-border space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <Link
                        to="/suppliers/$supplierId"
                        params={{ supplierId: supplier.id }}
                        className="font-semibold text-primary hover:underline"
                      >
                        {supplier.name}
                      </Link>
                      <StatusBadge label={supplier.status} />
                    </div>
                    <p className="text-muted-foreground">
                      Lead Time: {supplier.leadTimeDays}d · On-time: {supplier.onTimeRate}%
                    </p>
                    <p className="text-muted-foreground">{supplier.email || 'No vendor email'}</p>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No primary supplier assigned to this item.
                  </p>
                )}
              </div>

              <div className="bg-card border border-border rounded-[6px] p-5 space-y-2.5 text-xs">
                <h3 className="text-sm font-semibold">Linked Add-On Services</h3>
                {services.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No active add-on services registered in this organization yet.
                  </p>
                ) : (
                  services.map((srv) => (
                    <Link
                      key={srv.id}
                      to="/services/$serviceId"
                      params={{ serviceId: srv.id }}
                      className="flex items-center justify-between p-2.5 rounded-[4px] bg-surface-subtle border border-border hover:border-border-strong"
                    >
                      <div>
                        <p className="font-semibold text-primary">{srv.name}</p>
                        <p className="font-mono text-[10px] text-muted-foreground">{srv.sku}</p>
                      </div>
                      <span className="font-mono font-semibold">
                        {formatCurrency(srv.unitPrice, currency)}
                      </span>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="pricing">
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Retail Channel</span>
                <p className="font-mono text-lg font-bold tabular-nums mt-1">
                  {formatCurrency(item.unitPrice, currency)}
                </p>
              </div>
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Wholesale B2B</span>
                <p className="font-mono text-lg font-bold tabular-nums mt-1">
                  {formatCurrency(wholesalePrice, currency)}
                </p>
              </div>
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Gross Margin</span>
                <p className="font-mono text-lg font-bold tabular-nums mt-1 text-status-success-fg">
                  {margin}%
                </p>
              </div>
              <div className="bg-card border border-border rounded-[6px] p-4">
                <span className="text-[11px] text-muted-foreground">Assigned Tax Class</span>
                <p className="text-sm font-semibold mt-1">{item.taxClass ?? 'Standard Tax'}</p>
              </div>
            </div>

            <div className="bg-card border border-border rounded-[6px] overflow-hidden">
              <div className="p-3.5 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-semibold">B2B Volume Break Tiers</h3>
                {canEdit ? (
                  <Button
                    size="xs"
                    className="rounded-[4px] gap-1"
                    disabled={mutating}
                    onClick={() => {
                      resetTierForm(item);
                      setTierOpen(true);
                    }}
                  >
                    <Plus className="size-3" /> Add Tier
                  </Button>
                ) : null}
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Tier Name</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">
                      Min Order Qty
                    </TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Unit Price</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Net Margin</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {item.pricingTiers.map((tier) => (
                    <TableRow key={tier.id}>
                      <TableCell className="text-xs font-medium">{tier.tierName}</TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {tier.minQty}+
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(tier.unitPrice, currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums text-status-success-fg">
                        {tier.marginPct}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="units">
          <ItemUnitsPanel
            itemId={item.id}
            session={session}
            canEdit={canEdit}
            currency={currency}
            onPacksCountChange={setPacksCount}
          />
        </TabsContent>

        <TabsContent value="stock">
          <div className="bg-card border border-border rounded-[6px] overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Branch</TableHead>
                  <TableHead className="text-[11px] uppercase">Location Name</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">On Hand</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Reorder Pt</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Cost Valuation</TableHead>
                  <TableHead className="text-[11px] uppercase">Health</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Quick Adjust</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No active branch locations configured for this organization.
                    </TableCell>
                  </TableRow>
                ) : (
                  branches.map((b) => {
                    const qty = item.stockByBranch[b.id] ?? 0;
                    const busy = adjustingBranchId === b.id;
                    return (
                      <TableRow key={b.id}>
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/branches/$branchId"
                            params={{ branchId: b.id }}
                            className="text-primary hover:underline"
                          >
                            {b.code ?? b.id}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs">{b.name}</TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                          {qty}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                          {item.reorderPoint}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {formatCurrency(qty * item.costBasis, currency)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={getStockHealth(qty, item.reorderPoint)} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={busy || mutating || !canEdit}
                              className="h-6 px-2 font-mono text-[11px]"
                              onClick={() =>
                                void handleQuickAdjustStock(b.id, -5, 'Branch quick deduction')
                              }
                            >
                              -5
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={busy || mutating || !canEdit}
                              className="h-6 px-2 font-mono text-[11px]"
                              onClick={() =>
                                void handleQuickAdjustStock(b.id, 25, 'Branch quick restock')
                              }
                            >
                              +25
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit Item Sheet */}
      <Sheet
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (open) {
            resetEditForm(item);
          } else {
            setEditError(null);
            setEditAttempted(false);
          }
        }}
      >
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Edit Catalog Item</SheetTitle>
            <SheetDescription>
              Full catalog control for <span className="font-mono">{item.sku}</span>. Fields marked{' '}
              <span className="text-destructive font-semibold">*</span> are required.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleEditSave} noValidate className="flex flex-col gap-4 px-4 py-2 pb-6">
            {item.status === 'Archived' ? (
              <div className="rounded-[4px] border border-status-warning/50 bg-status-warning-bg px-3 py-2 text-xs text-status-warning-fg flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <p>
                  This item is currently <strong>Archived</strong>. Switch Status below to{' '}
                  <strong>Active</strong> or <strong>Draft</strong> to restore and save edits in one
                  step.
                </p>
              </div>
            ) : null}

            {editError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg flex items-start gap-2"
              >
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="edit-item-name" className="text-xs">
                  Item Name
                  <RequiredMark />
                </Label>
                <span className="font-mono text-[10px] text-muted-foreground">ID: {item.id}</span>
              </div>
              <Input
                id="edit-item-name"
                aria-required="true"
                aria-invalid={editAttempted && Boolean(editNameError)}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className={cn(
                  'h-9 rounded-[4px] text-xs',
                  editAttempted && editNameError && 'border-destructive bg-status-error-bg/30',
                )}
              />
              {editAttempted && editNameError ? (
                <p className="text-[11px] text-status-error-fg">{editNameError}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-sku" className="text-xs">
                  SKU / Internal Code
                  <RequiredMark />
                </Label>
                <Input
                  id="edit-item-sku"
                  aria-required="true"
                  aria-invalid={editAttempted && Boolean(editSkuError)}
                  value={editSku}
                  onChange={(e) => setEditSku(e.target.value.toUpperCase())}
                  className={cn(
                    'h-9 rounded-[4px] font-mono text-xs',
                    editAttempted && editSkuError && 'border-destructive bg-status-error-bg/30',
                  )}
                />
                {editAttempted && editSkuError ? (
                  <p className="text-[11px] text-status-error-fg">{editSkuError}</p>
                ) : (
                  <p className="text-[10px] text-muted-foreground">
                    Letters, numbers, dots, underscores, hyphens
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-status" className="text-xs">
                  Status
                </Label>
                <Select
                  value={editStatus}
                  onValueChange={(v) => v && setEditStatus(v as ItemStatus)}
                >
                  <SelectTrigger
                    id="edit-item-status"
                    className={cn(
                      'h-9 rounded-[4px] text-xs w-full',
                      item.status === 'Archived' &&
                        editStatus === 'Archived' &&
                        'border-status-warning bg-status-warning-bg/30',
                    )}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Draft">Draft</SelectItem>
                    <SelectItem value="Archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="edit-item-category" className="text-xs">
                    Category
                  </Label>
                  <Link
                    to="/categories"
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Manage
                  </Link>
                </div>
                <Input
                  id="edit-item-category"
                  list="edit-item-category-options"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
                <datalist id="edit-item-category-options">
                  {getCategoryOptionNames(organization?.id, [item, ...relatedItems], item.type).map(
                    (cat) => (
                      <option key={cat} value={cat} />
                    ),
                  )}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-unit" className="text-xs">
                  Unit of Measure
                  <RequiredMark />
                </Label>
                <Input
                  id="edit-item-unit"
                  aria-required="true"
                  aria-invalid={editAttempted && Boolean(editUnitError)}
                  value={editUnit}
                  onChange={(e) => setEditUnit(e.target.value)}
                  placeholder="e.g. unit, box, kg"
                  className={cn(
                    'h-9 rounded-[4px] font-mono text-xs',
                    editAttempted && editUnitError && 'border-destructive bg-status-error-bg/30',
                  )}
                />
                {editAttempted && editUnitError ? (
                  <p className="text-[11px] text-status-error-fg">{editUnitError}</p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-barcode" className="text-xs">
                  Barcode / UPC
                </Label>
                <Input
                  id="edit-item-barcode"
                  value={editBarcode}
                  onChange={(e) => setEditBarcode(e.target.value)}
                  placeholder="Leave blank to clear"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-brand" className="text-xs">
                  Brand
                </Label>
                <Input
                  id="edit-item-brand"
                  value={editBrand}
                  onChange={(e) => setEditBrand(e.target.value)}
                  placeholder="Leave blank to clear"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="border-t border-border pt-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-item-price" className="text-xs">
                    Retail Price
                    <RequiredMark />
                  </Label>
                  <Input
                    id="edit-item-price"
                    type="number"
                    min="0"
                    step="0.01"
                    aria-required="true"
                    aria-invalid={editAttempted && Boolean(editPriceError)}
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className={cn(
                      'h-9 rounded-[4px] font-mono text-xs',
                      editAttempted && editPriceError && 'border-destructive bg-status-error-bg/30',
                    )}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-item-cost" className="text-xs">
                    Unit Cost
                  </Label>
                  <Input
                    id="edit-item-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={editCost}
                    onChange={(e) => setEditCost(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-item-wholesale" className="text-xs">
                    Wholesale / B2B
                  </Label>
                  <Input
                    id="edit-item-wholesale"
                    type="number"
                    min="0"
                    step="0.01"
                    value={editWholesale}
                    onChange={(e) => setEditWholesale(e.target.value)}
                    placeholder="Optional"
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
              </div>
              <div className="rounded-[4px] bg-surface-subtle border border-border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <AutoTag label="Computed" />
                  Gross margin preview
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span
                    className={
                      editMarginPreview >= 0
                        ? 'font-semibold text-status-success-fg'
                        : 'font-semibold text-status-error-fg'
                    }
                  >
                    Retail {editMarginPreview}%
                  </span>
                  {editWholesaleMarginPreview !== null ? (
                    <span className="text-muted-foreground">B2B {editWholesaleMarginPreview}%</span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-supplier" className="text-xs">
                  Primary Supplier
                </Label>
                <Select value={editSupplierId} onValueChange={(v) => v && setEditSupplierId(v)}>
                  <SelectTrigger
                    id="edit-item-supplier"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue>
                      {editSupplierId === NO_SUPPLIER_VALUE
                        ? 'No Primary Supplier'
                        : (suppliers.find((s) => s.id === editSupplierId)?.name ??
                          'No Primary Supplier')}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_SUPPLIER_VALUE}>No Primary Supplier</SelectItem>
                    {suppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-item-reorder" className="text-xs">
                    Reorder Pt
                  </Label>
                  <Input
                    id="edit-item-reorder"
                    type="number"
                    min="0"
                    value={editReorder}
                    onChange={(e) => setEditReorder(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-item-target-stock" className="text-xs">
                    Target Qty
                  </Label>
                  <Input
                    id="edit-item-target-stock"
                    type="number"
                    min="0"
                    placeholder="Auto"
                    value={editTargetStock}
                    onChange={(e) => setEditTargetStock(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-item-lead" className="text-xs">
                    Lead (days)
                  </Label>
                  <Input
                    id="edit-item-lead"
                    type="number"
                    min="0"
                    value={editLeadTime}
                    onChange={(e) => setEditLeadTime(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-border pt-3 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div>
                  <p className="font-medium">Track Product Expiry &amp; Near-Expiry Alerts</p>
                  <p className="text-[11px] text-muted-foreground">
                    Enable shelf-life tracking, FEFO allocation, and in-app expiry alerts
                  </p>
                </div>
                <Switch checked={editTrackExpiry} onCheckedChange={setEditTrackExpiry} />
              </div>

              {editTrackExpiry ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-item-shelf-life" className="text-xs">
                      Shelf Life (d)
                    </Label>
                    <Input
                      id="edit-item-shelf-life"
                      type="number"
                      min="1"
                      placeholder="e.g. 90"
                      value={editShelfLifeDays}
                      onChange={(e) => setEditShelfLifeDays(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-item-warn-days" className="text-xs">
                      Warn (d)
                    </Label>
                    <Input
                      id="edit-item-warn-days"
                      type="number"
                      min="1"
                      placeholder="Org def."
                      value={editExpiryWarningDays}
                      onChange={(e) => setEditExpiryWarningDays(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-item-crit-days" className="text-xs">
                      Critical (d)
                    </Label>
                    <Input
                      id="edit-item-crit-days"
                      type="number"
                      min="0"
                      placeholder="Org def."
                      value={editExpiryCriticalDays}
                      onChange={(e) => setEditExpiryCriticalDays(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-item-lot-strategy" className="text-xs">
                      Lot Order
                    </Label>
                    <Select
                      value={editLotStrategy}
                      onValueChange={(v) => v && setEditLotStrategy(v as 'FEFO' | 'FIFO')}
                    >
                      <SelectTrigger
                        id="edit-item-lot-strategy"
                        className="h-9 rounded-[4px] text-xs w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="FEFO">FEFO</SelectItem>
                        <SelectItem value="FIFO">FIFO</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ) : null}
            </div>

            {item.type === 'bundle' ? (
              <div className="space-y-1.5">
                <Label htmlFor="edit-bundle-assembly" className="text-xs">
                  Bundle Assembly Mode
                </Label>
                <Select
                  value={editBundleAssembly}
                  onValueChange={(v) => v && setEditBundleAssembly(v as 'virtual' | 'physical')}
                >
                  <SelectTrigger
                    id="edit-bundle-assembly"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue>
                      {editBundleAssembly === 'physical'
                        ? 'Pre-Assembled Bundle (track bundle stock)'
                        : 'Virtual Kit (deduct components on sale)'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="virtual">Virtual Kit (deduct components on sale)</SelectItem>
                    <SelectItem value="physical">
                      Pre-Assembled Bundle (track bundle stock)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="border-t border-border pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-tax" className="text-xs">
                  Tax Class
                </Label>
                <Input
                  id="edit-item-tax"
                  value={editTaxClass}
                  onChange={(e) => setEditTaxClass(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-gl-rev" className="text-xs">
                  GL Revenue
                </Label>
                <Input
                  id="edit-item-gl-rev"
                  value={editGlRevenue}
                  onChange={(e) => setEditGlRevenue(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-gl-cogs" className="text-xs">
                  GL COGS
                </Label>
                <Input
                  id="edit-item-gl-cogs"
                  value={editGlCogs}
                  onChange={(e) => setEditGlCogs(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="border-t border-border pt-3 space-y-3">
              <p className="text-xs font-semibold">KRA eTIMS Classification</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-kra-tax-code" className="text-xs">
                    KRA Tax Code
                  </Label>
                  <Select
                    value={editKraTaxCode}
                    onValueChange={(v) => v && setEditKraTaxCode(v as KraTaxCode)}
                  >
                    <SelectTrigger
                      id="edit-kra-tax-code"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue>
                        {KRA_TAX_CODE_OPTIONS.find((opt) => opt.value === editKraTaxCode)?.label ??
                          editKraTaxCode}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {KRA_TAX_CODE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-kra-item-type" className="text-xs">
                    KRA Item Type
                  </Label>
                  <Select
                    value={editKraItemTypeCode}
                    onValueChange={(v) => v && setEditKraItemTypeCode(v)}
                  >
                    <SelectTrigger
                      id="edit-kra-item-type"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue>
                        {KRA_ITEM_TYPE_OPTIONS.find((opt) => opt.value === editKraItemTypeCode)
                          ?.label ?? editKraItemTypeCode}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {KRA_ITEM_TYPE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-kra-class-code" className="text-xs">
                    Class Code
                  </Label>
                  <Input
                    id="edit-kra-class-code"
                    value={editKraItemClassCode}
                    onChange={(e) => setEditKraItemClassCode(e.target.value)}
                    placeholder="99000000"
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-kra-pkg-unit" className="text-xs">
                    Pkg Unit
                  </Label>
                  <Input
                    id="edit-kra-pkg-unit"
                    value={editKraPackagingUnitCode}
                    onChange={(e) => setEditKraPackagingUnitCode(e.target.value.toUpperCase())}
                    placeholder="NT"
                    className="h-9 rounded-[4px] font-mono text-xs uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-kra-qty-unit" className="text-xs">
                    Qty Unit
                  </Label>
                  <Input
                    id="edit-kra-qty-unit"
                    value={editKraQuantityUnitCode}
                    onChange={(e) => setEditKraQuantityUnitCode(e.target.value.toUpperCase())}
                    placeholder="U"
                    className="h-9 rounded-[4px] font-mono text-xs uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-kra-origin" className="text-xs">
                    Origin Nation
                  </Label>
                  <Input
                    id="edit-kra-origin"
                    maxLength={4}
                    value={editKraOriginNationCode}
                    onChange={(e) => setEditKraOriginNationCode(e.target.value.toUpperCase())}
                    placeholder="KE"
                    className="h-9 rounded-[4px] font-mono text-xs uppercase"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-item-desc" className="text-xs">
                Description
              </Label>
              <Textarea
                id="edit-item-desc"
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="Technical notes or catalog specification..."
                className="rounded-[4px] text-xs"
              />
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setEditOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating} className="gap-1.5">
                {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Save Changes</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Add Pricing Tier Sheet */}
      <Sheet
        open={tierOpen}
        onOpenChange={(open) => {
          setTierOpen(open);
          if (open) {
            resetTierForm(item);
          } else {
            setTierError(null);
            setTierAttempted(false);
          }
        }}
      >
        <SheetContent className="sm:max-w-sm overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Add Volume Pricing Tier</SheetTitle>
            <SheetDescription>Configure quantity break pricing for {item.sku}.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAddTier} noValidate className="flex flex-col gap-4 px-4 py-2">
            {tierError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {tierError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="tier-label" className="text-xs">
                Tier Label
              </Label>
              <Input
                id="tier-label"
                value={tierName}
                onChange={(e) => setTierName(e.target.value)}
                placeholder="e.g. Regional Distributor 50+"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="tier-min-qty" className="text-xs">
                  Min Quantity
                  <RequiredMark />
                </Label>
                <Input
                  id="tier-min-qty"
                  type="number"
                  min={1}
                  aria-required="true"
                  value={tierMinQty}
                  onChange={(e) => setTierMinQty(e.target.value)}
                  className={cn(
                    'h-9 rounded-[4px] font-mono text-xs',
                    tierAttempted && tierQtyError && 'border-destructive bg-status-error-bg/30',
                  )}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tier-price" className="text-xs">
                  Tier Unit Price
                  <RequiredMark />
                </Label>
                <Input
                  id="tier-price"
                  type="number"
                  min="0"
                  step="0.01"
                  aria-required="true"
                  value={tierPrice}
                  onChange={(e) => setTierPrice(e.target.value)}
                  className={cn(
                    'h-9 rounded-[4px] font-mono text-xs',
                    tierAttempted && tierPriceError && 'border-destructive bg-status-error-bg/30',
                  )}
                />
              </div>
            </div>
            <div className="rounded-[4px] bg-surface-subtle border border-border px-3 py-2 flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <AutoTag label="Computed" />
                Net margin
              </span>
              <span
                className={cn(
                  'font-mono font-semibold tabular-nums',
                  tierMarginPreview >= 0 ? 'text-status-success-fg' : 'text-status-error-fg',
                )}
              >
                {tierMarginPreview}%
              </span>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setTierOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating} className="gap-1.5">
                {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Add Tier</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
