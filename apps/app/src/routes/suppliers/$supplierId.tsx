import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import { DatePicker } from '@scace/ui/date-picker';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Progress } from '@scace/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileCheck2,
  Globe,
  Loader2,
  Mail,
  MessageSquarePlus,
  PackagePlus,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserPlus,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import {
  calculateItemMarginPct,
  downloadCsv,
  formatCurrency,
  getStockHealth,
} from '@/lib/erp-logic';
import {
  type ApiPurchaseOrderStatus,
  archiveSupplierRecord,
  cancelSupplierPurchaseOrder,
  createSupplierPurchaseOrder,
  type ErpSupplierRecord,
  fetchSupplierDetailData,
  getApiErrorMessage,
  removeSupplierItemMapping,
  restoreSupplierRecord,
  type SupplierAuditEntry,
  type SupplierDetailData,
  type SupplierMappedItemRecord,
  type SupplierPurchaseOrderSummary,
  type SupplierVendorBillSummary,
  submitSupplierPurchaseOrder,
  updateSupplierRecord,
  upsertSupplierItemMapping,
} from '@/lib/suppliers-api';
import { cn } from '@/lib/utils';
import type {
  Branch,
  CatalogItem,
  SupplierContact,
  SupplierDocument,
  SupplierDocumentStatus,
  SupplierNote,
} from '@/types/erp';

export const Route = createFileRoute('/suppliers/$supplierId')({
  component: SupplierDetailPage,
});

interface QuickPoLineDraft {
  itemId: string;
  packId: string | null;
  sku: string;
  supplierSku: string | null;
  name: string;
  quantity: number;
  unitCost: number;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysFromTodayIso(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + Math.max(1, days));
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateLabel(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTimestampLabel(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SupplierDetailPage() {
  const { supplierId } = Route.useParams();
  const { session, organization, user } = useAuth();

  const [detail, setDetail] = React.useState<SupplierDetailData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [notFound, setNotFound] = React.useState(false);

  const [notice, setNotice] = React.useState<string | null>(null);
  const [mutating, setMutating] = React.useState(false);
  const [poActionId, setPoActionId] = React.useState<string | null>(null);

  // Edit Profile Sheet state
  const [editOpen, setEditOpen] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editCode, setEditCode] = React.useState('');
  const [editCategory, setEditCategory] = React.useState('');
  const [editStatus, setEditStatus] = React.useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [editPrimaryBranch, setEditPrimaryBranch] = React.useState('NONE');
  const [editCity, setEditCity] = React.useState('');
  const [editStateCode, setEditStateCode] = React.useState('');
  const [editPostalCode, setEditPostalCode] = React.useState('');
  const [editCountry, setEditCountry] = React.useState('');
  const [editAddress, setEditAddress] = React.useState('');
  const [editWebsite, setEditWebsite] = React.useState('');
  const [editTaxId, setEditTaxId] = React.useState('');
  const [editContactName, setEditContactName] = React.useState('');
  const [editEmail, setEditEmail] = React.useState('');
  const [editPhone, setEditPhone] = React.useState('');
  const [editCurrency, setEditCurrency] = React.useState('USD');
  const [editLeadTime, setEditLeadTime] = React.useState('7');
  const [editPaymentTermsDays, setEditPaymentTermsDays] = React.useState('30');
  const [editMinOrder, setEditMinOrder] = React.useState('0');
  const [editDiscountTerms, setEditDiscountTerms] = React.useState('');
  const [editIncoterms, setEditIncoterms] = React.useState('');
  const [editContractRenewal, setEditContractRenewal] = React.useState('');
  const [editOnTimeRate, setEditOnTimeRate] = React.useState('100');
  const [editFillRate, setEditFillRate] = React.useState('100');
  const [editDefectRate, setEditDefectRate] = React.useState('0');
  const [editRating, setEditRating] = React.useState('5.0');
  const [editGeneralNotes, setEditGeneralNotes] = React.useState('');

  // Purchase Order tab filters
  const [poQuery, setPoQuery] = React.useState('');
  const [poStatusFilter, setPoStatusFilter] = React.useState<'ALL' | ApiPurchaseOrderStatus>('ALL');

  // SKU tab filters & link/edit modal
  const [skuQuery, setSkuQuery] = React.useState('');
  const [skuLowOnly, setSkuLowOnly] = React.useState(false);
  const [skuSheetOpen, setSkuSheetOpen] = React.useState(false);
  const [skuSheetMode, setSkuSheetMode] = React.useState<'create' | 'edit'>('create');
  const [skuFormError, setSkuFormError] = React.useState<string | null>(null);
  const [skuItemId, setSkuItemId] = React.useState('');
  const [skuSupplierCodeInput, setSkuSupplierCodeInput] = React.useState('');
  const [skuCostInput, setSkuCostInput] = React.useState('0');
  const [skuMoqInput, setSkuMoqInput] = React.useState('1');
  const [skuLeadInput, setSkuLeadInput] = React.useState('7');
  const [skuPreferredInput, setSkuPreferredInput] = React.useState(true);
  const [skuNotesInput, setSkuNotesInput] = React.useState('');

  // Quick Restock PO Sheet
  const [restockOpen, setRestockOpen] = React.useState(false);
  const [restockError, setRestockError] = React.useState<string | null>(null);
  const [restockBranchId, setRestockBranchId] = React.useState('');
  const [restockExpectedDate, setRestockExpectedDate] = React.useState(addDaysFromTodayIso(7));
  const [restockPoMode, setRestockPoMode] = React.useState<'SUBMITTED' | 'DRAFT'>('SUBMITTED');
  const [restockNotes, setRestockNotes] = React.useState('');
  const [restockLines, setRestockLines] = React.useState<QuickPoLineDraft[]>([]);
  const [addRestockItemId, setAddRestockItemId] = React.useState('');

  // Contacts tab modal
  const [contactOpen, setContactOpen] = React.useState(false);
  const [cntName, setCntName] = React.useState('');
  const [cntRole, setCntRole] = React.useState('');
  const [cntDept, setCntDept] = React.useState<SupplierContact['department']>('Account Rep');
  const [cntEmail, setCntEmail] = React.useState('');
  const [cntPhone, setCntPhone] = React.useState('');

  // Documents tab modal
  const [docOpen, setDocOpen] = React.useState(false);
  const [docTitle, setDocTitle] = React.useState('');
  const [docCategory, setDocCategory] =
    React.useState<SupplierDocument['category']>('Quality & Compliance');
  const [docCode, setDocCode] = React.useState('');
  const [docExpiry, setDocExpiry] = React.useState(addDaysFromTodayIso(365));
  const [docStatus, setDocStatus] = React.useState<SupplierDocumentStatus>('Verified');

  // Notes form
  const [noteCategory, setNoteCategory] = React.useState<SupplierNote['category']>('QBR Review');
  const [noteText, setNoteText] = React.useState('');

  const showNotice = React.useCallback((msg: string) => {
    setNotice(msg);
    toast.success(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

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
      const data = await fetchSupplierDetailData(session, supplierId);
      if (!data) {
        setDetail(null);
        setNotFound(true);
      } else {
        setDetail(data);
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load supplier profile from Scace API.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, supplierId]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const supplier: ErpSupplierRecord | null = detail?.supplier ?? null;
  const branches: Branch[] = detail?.branches ?? [];
  const supplierItems: SupplierMappedItemRecord[] = detail?.supplierItems ?? [];
  const catalogItems: CatalogItem[] = detail?.catalogItems ?? [];
  const unlinkedSuppliedCatalogItems: CatalogItem[] = detail?.unlinkedSuppliedCatalogItems ?? [];
  const supplierPOs: SupplierPurchaseOrderSummary[] = detail?.purchaseOrders ?? [];
  const vendorBills: SupplierVendorBillSummary[] = detail?.vendorBills ?? [];
  const auditLogs: SupplierAuditEntry[] = detail?.auditLogs ?? [];
  const displayCurrency = supplier?.currency || detail?.defaultCurrency || 'USD';

  React.useEffect(() => {
    if (!supplier) return;
    setEditName(supplier.name);
    setEditCode(supplier.code);
    setEditCategory(supplier.category);
    setEditStatus(supplier.apiStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE');
    setEditPrimaryBranch(
      supplier.primaryBranchId && branches.some((b) => b.id === supplier.primaryBranchId)
        ? supplier.primaryBranchId
        : 'NONE',
    );
    setEditCity(supplier.city);
    setEditStateCode(supplier.state);
    setEditPostalCode(supplier.postalCode);
    setEditCountry(supplier.country);
    setEditAddress(supplier.addressLine1);
    setEditWebsite(supplier.website);
    setEditTaxId(supplier.taxId);
    setEditContactName(supplier.contactName);
    setEditEmail(supplier.email);
    setEditPhone(supplier.phone);
    setEditCurrency(supplier.currency);
    setEditLeadTime(String(supplier.leadTimeDays));
    setEditPaymentTermsDays(String(supplier.paymentTermsDays));
    setEditMinOrder(String(supplier.minOrderValue));
    setEditDiscountTerms(supplier.discountTerms);
    setEditIncoterms(supplier.incoterms);
    setEditContractRenewal(supplier.contractRenewal);
    setEditOnTimeRate(String(supplier.onTimeRate));
    setEditFillRate(String(supplier.fillRatePct));
    setEditDefectRate(String(supplier.defectRatePct));
    setEditRating(String(supplier.rating));
    setEditGeneralNotes(supplier.notes);
    setRestockBranchId(
      supplier.primaryBranchId && branches.some((b) => b.id === supplier.primaryBranchId)
        ? supplier.primaryBranchId
        : (branches[0]?.id ?? ''),
    );
  }, [supplier, branches]);

  if (loading && !supplier) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-12 flex flex-col items-center justify-center gap-3">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground">Loading supplier profile from Scace API...</p>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center space-y-3">
        <p className="text-sm font-semibold">Supplier {supplierId} was not found</p>
        <p className="text-xs text-muted-foreground">
          It may belong to a different organization or may have been removed.
        </p>
        <Button variant="outline" size="sm" nativeButton={false} render={<Link to="/suppliers" />}>
          Back to Suppliers
        </Button>
      </div>
    );
  }

  if (!supplier) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-status-error-fg">Unable to load supplier</p>
        <p className="text-xs text-muted-foreground">{loadError ?? 'Unknown API error.'}</p>
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadDetail()}>
            Retry
          </Button>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link to="/suppliers" />}
          >
            Back to Suppliers
          </Button>
        </div>
      </div>
    );
  }

  const isArchived = supplier.apiStatus === 'ARCHIVED';
  const canCreateOrder = supplier.apiStatus === 'ACTIVE' && branches.length > 0;

  const lowStockItems = supplierItems.filter((item) => {
    if (item.type === 'SERVICE' || item.reorderPoint <= 0) return false;
    const totalHealth = getStockHealth(
      item.totalStock,
      item.reorderPoint * Math.max(1, branches.length),
    );
    const anyBranchLow = branches.some(
      (b) => getStockHealth(item.stockByBranch[b.id] ?? 0, item.reorderPoint) !== 'In Stock',
    );
    return totalHealth !== 'In Stock' || anyBranchLow;
  });

  const openPOs = supplierPOs.filter(
    (p) =>
      p.apiStatus === 'DRAFT' ||
      p.apiStatus === 'SUBMITTED' ||
      p.apiStatus === 'PARTIALLY_RECEIVED',
  );
  const openPoExposure = openPOs.reduce((sum, po) => sum + po.total, 0);

  const nonVoidBills = vendorBills.filter((b) => b.apiStatus !== 'VOID');
  const billedSpend = nonVoidBills.reduce((sum, b) => sum + b.total, 0);
  const openApBalance = nonVoidBills.reduce((sum, b) => sum + b.balanceDue, 0);
  const orderedSpend = supplierPOs
    .filter((p) => p.apiStatus !== 'CANCELLED')
    .reduce((sum, po) => sum + po.total, 0);
  const ytdSpend = billedSpend > 0 ? billedSpend : orderedSpend;

  const primaryBranch = branches.find((b) => b.id === supplier.primaryBranchId);

  const contacts: SupplierContact[] =
    supplier.contacts.length > 0
      ? supplier.contacts
      : [
          {
            id: `CNT-PRIMARY-${supplier.id}`,
            name: supplier.contactName || supplier.name,
            role: 'Primary Account Contact',
            department: 'Account Rep',
            email: supplier.email,
            phone: supplier.phone,
            isPrimary: true,
          },
        ];

  const documents: SupplierDocument[] = supplier.documents;
  const vendorNotes: SupplierNote[] = supplier.vendorNotes;

  const spendByBranch = branches
    .map((branch) => {
      const branchPos = supplierPOs.filter(
        (p) => p.locationId === branch.id && p.apiStatus !== 'CANCELLED',
      );
      const total = branchPos.reduce((sum, po) => sum + po.total, 0);
      return {
        branchId: branch.id,
        branchCode: branch.code || branch.id,
        branchName: branch.name,
        poCount: branchPos.length,
        total,
      };
    })
    .filter((b) => b.poCount > 0);
  const maxBranchSpend = Math.max(1, ...spendByBranch.map((b) => b.total));

  const filteredPOs = supplierPOs.filter((po) => {
    if (poStatusFilter !== 'ALL' && po.apiStatus !== poStatusFilter) return false;
    const q = poQuery.trim().toLowerCase();
    if (!q) return true;
    return `${po.poNumber} ${po.id} ${po.locationCode} ${po.locationName} ${po.notes}`
      .toLowerCase()
      .includes(q);
  });

  const filteredSkus = supplierItems.filter((item) => {
    if (skuLowOnly && !lowStockItems.some((l) => l.itemId === item.itemId)) return false;
    const q = skuQuery.trim().toLowerCase();
    if (!q) return true;
    return `${item.itemId} ${item.sku} ${item.supplierSku} ${item.name} ${item.category}`
      .toLowerCase()
      .includes(q);
  });

  const mappedItemIds = new Set(supplierItems.map((si) => si.itemId));
  const linkableCatalogItems = catalogItems.filter((item) => !mappedItemIds.has(item.id));

  const qaPassPct = Math.max(0, Number((100 - supplier.defectRatePct).toFixed(1)));
  const currentActorName = user?.name?.trim() || user?.email || 'Procurement Team';

  const handleStatusChange = async (nextStatus: 'ACTIVE' | 'INACTIVE') => {
    if (nextStatus === supplier.apiStatus || isArchived) return;
    setMutating(true);
    try {
      await updateSupplierRecord(session, supplier.id, supplier, { status: nextStatus });
      showNotice(`Vendor status set to ${nextStatus === 'ACTIVE' ? 'Active' : 'Inactive'}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update supplier status.'));
    } finally {
      setMutating(false);
    }
  };

  const handleArchiveSupplier = async () => {
    setMutating(true);
    try {
      await archiveSupplierRecord(session, supplier.id, 'Archived from supplier detail view');
      showNotice(`Archived ${supplier.name}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to archive supplier.'));
    } finally {
      setMutating(false);
    }
  };

  const handleRestoreSupplier = async () => {
    setMutating(true);
    try {
      await restoreSupplierRecord(
        session,
        supplier.id,
        'ACTIVE',
        'Restored from supplier detail view',
      );
      showNotice(`Restored ${supplier.name} to Active.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to restore supplier.'));
    } finally {
      setMutating(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setMutating(true);
    try {
      const clampedOnTime = Math.max(0, Math.min(100, Number.parseFloat(editOnTimeRate) || 0));
      const clampedFill = Math.max(0, Math.min(100, Number.parseFloat(editFillRate) || 0));
      const clampedDefect = Math.max(0, Math.min(100, Number.parseFloat(editDefectRate) || 0));
      const clampedRating = Math.max(1, Math.min(5, Number.parseFloat(editRating) || 5));

      await updateSupplierRecord(session, supplier.id, supplier, {
        code: editCode.trim() || supplier.code,
        name: editName.trim() || supplier.name,
        status: editStatus,
        email: editEmail,
        phone: editPhone,
        website: editWebsite,
        taxId: editTaxId,
        paymentTermsDays: Number.parseInt(editPaymentTermsDays, 10) || 0,
        currency: editCurrency.trim().toUpperCase() || supplier.currency,
        leadTimeDays: Number.parseInt(editLeadTime, 10) || 0,
        addressLine1: editAddress,
        city: editCity,
        state: editStateCode,
        postalCode: editPostalCode,
        country: editCountry,
        notes: editGeneralNotes,
        erpPatch: {
          category: editCategory.trim() || 'General Supplier',
          contactName: editContactName.trim() || editName.trim() || supplier.name,
          primaryBranchId: editPrimaryBranch !== 'NONE' ? editPrimaryBranch : '',
          minOrderValue: Math.max(0, Number.parseFloat(editMinOrder) || 0),
          discountTerms: editDiscountTerms.trim(),
          incoterms: editIncoterms.trim(),
          contractRenewal: editContractRenewal.trim(),
          onTimeRate: clampedOnTime,
          fillRatePct: clampedFill,
          defectRatePct: clampedDefect,
          rating: clampedRating,
        },
      });

      setEditOpen(false);
      showNotice('Saved supplier profile & commercial terms.');
      await loadDetail();
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to save supplier profile.');
      setEditError(msg);
      toast.error(msg);
    } finally {
      setMutating(false);
    }
  };

  const openRestockSheet = (seedItems: SupplierMappedItemRecord[]) => {
    const fallbackCatalog = catalogItems.filter((c) => c.type !== 'service').slice(0, 2);
    const lines: QuickPoLineDraft[] =
      seedItems.length > 0
        ? seedItems.map((item) => {
            const branchStock = restockBranchId ? (item.stockByBranch[restockBranchId] ?? 0) : 0;
            const suggestedQty = Math.max(
              item.minOrderQty,
              item.reorderPoint > 0 ? Math.max(1, item.reorderPoint * 2 - branchStock) : 10,
            );
            return {
              itemId: item.itemId,
              packId: item.packId,
              sku: item.sku,
              supplierSku: item.supplierSku || null,
              name: item.name,
              quantity: suggestedQty,
              unitCost: item.unitCost,
            };
          })
        : fallbackCatalog.map((item) => ({
            itemId: item.id,
            packId: null,
            sku: item.sku,
            supplierSku: null,
            name: item.name,
            quantity: Math.max(10, item.reorderPoint),
            unitCost: item.costBasis,
          }));

    setRestockLines(lines);
    setRestockExpectedDate(addDaysFromTodayIso(supplier.leadTimeDays || 7));
    setRestockNotes(`Replenishment PO for ${supplier.name} (${supplier.code}).`);
    setRestockError(null);
    setAddRestockItemId('');
    setRestockOpen(true);
  };

  const handleAddRestockLine = (itemId: string | null) => {
    if (!itemId || restockLines.some((l) => l.itemId === itemId)) return;
    const mapped = supplierItems.find((s) => s.itemId === itemId);
    if (mapped) {
      setRestockLines((prev) => [
        ...prev,
        {
          itemId: mapped.itemId,
          packId: mapped.packId,
          sku: mapped.sku,
          supplierSku: mapped.supplierSku || null,
          name: mapped.name,
          quantity: Math.max(1, mapped.minOrderQty),
          unitCost: mapped.unitCost,
        },
      ]);
      setAddRestockItemId('');
      return;
    }
    const cat = catalogItems.find((c) => c.id === itemId);
    if (cat) {
      setRestockLines((prev) => [
        ...prev,
        {
          itemId: cat.id,
          packId: null,
          sku: cat.sku,
          supplierSku: null,
          name: cat.name,
          quantity: Math.max(1, cat.reorderPoint || 10),
          unitCost: cat.costBasis,
        },
      ]);
      setAddRestockItemId('');
    }
  };

  const handleCreateRestockPo = async (e: React.FormEvent) => {
    e.preventDefault();
    setRestockError(null);
    if (!restockBranchId) {
      setRestockError('Select a receiving location first.');
      return;
    }
    const validLines = restockLines.filter((l) => l.quantity > 0);
    if (validLines.length === 0) {
      setRestockError('Add at least one SKU line with quantity >= 1.');
      return;
    }

    setMutating(true);
    try {
      const created = await createSupplierPurchaseOrder(session, {
        supplierId: supplier.id,
        locationId: restockBranchId,
        currency: supplier.currency,
        expectedDate: restockExpectedDate || null,
        notes: restockNotes.trim() || null,
        submitImmediately: restockPoMode === 'SUBMITTED',
        lines: validLines.map((l) => ({
          itemId: l.itemId,
          packId: l.packId,
          orderedQty: Math.max(1, Math.round(l.quantity)),
          unitCost: Math.max(0, l.unitCost),
          supplierSku: l.supplierSku,
        })),
      });
      setRestockOpen(false);
      showNotice(
        `Created ${created.status === 'SUBMITTED' ? 'submitted' : 'draft'} PO ${created.poNumber}.`,
      );
      await loadDetail();
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to create purchase order.');
      setRestockError(msg);
      toast.error(msg);
    } finally {
      setMutating(false);
    }
  };

  const handleSubmitDraftPo = async (po: SupplierPurchaseOrderSummary) => {
    setPoActionId(po.id);
    try {
      const updated = await submitSupplierPurchaseOrder(session, po.id);
      showNotice(`Submitted PO ${updated.poNumber}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to submit ${po.poNumber}.`));
    } finally {
      setPoActionId(null);
    }
  };

  const handleCancelPo = async (po: SupplierPurchaseOrderSummary) => {
    setPoActionId(po.id);
    try {
      const cancelled = await cancelSupplierPurchaseOrder(
        session,
        po.id,
        'Cancelled from supplier workspace',
      );
      showNotice(`Cancelled PO ${cancelled.poNumber}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to cancel ${po.poNumber}.`));
    } finally {
      setPoActionId(null);
    }
  };

  const openCreateSkuMappingSheet = () => {
    const firstCandidate = unlinkedSuppliedCatalogItems[0] ?? linkableCatalogItems[0];
    setSkuSheetMode('create');
    setSkuFormError(null);
    setSkuItemId(firstCandidate?.id ?? '');
    setSkuSupplierCodeInput('');
    setSkuCostInput(firstCandidate ? String(firstCandidate.costBasis) : '0');
    setSkuMoqInput('1');
    setSkuLeadInput(String(supplier.leadTimeDays || 7));
    setSkuPreferredInput(true);
    setSkuNotesInput('');
    setSkuSheetOpen(true);
  };

  const openEditSkuMappingSheet = (mapping: SupplierMappedItemRecord) => {
    setSkuSheetMode('edit');
    setSkuFormError(null);
    setSkuItemId(mapping.itemId);
    setSkuSupplierCodeInput(mapping.supplierSku);
    setSkuCostInput(String(mapping.unitCost));
    setSkuMoqInput(String(mapping.minOrderQty));
    setSkuLeadInput(String(mapping.leadTimeDays));
    setSkuPreferredInput(mapping.isPreferred);
    setSkuNotesInput(mapping.notes);
    setSkuSheetOpen(true);
  };

  const handleSaveSkuMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skuItemId) {
      setSkuFormError('Select a catalog item to bind.');
      return;
    }
    setSkuFormError(null);
    setMutating(true);
    try {
      await upsertSupplierItemMapping(session, supplier.id, {
        itemId: skuItemId,
        supplierSku: skuSupplierCodeInput,
        unitCost: Math.max(0, Number.parseFloat(skuCostInput) || 0),
        currency: supplier.currency,
        minOrderQty: Math.max(1, Number.parseInt(skuMoqInput, 10) || 1),
        leadTimeDays: Math.max(0, Number.parseInt(skuLeadInput, 10) || 0),
        isPreferred: skuPreferredInput,
        notes: skuNotesInput,
      });
      setSkuSheetOpen(false);
      showNotice(
        skuSheetMode === 'create'
          ? 'Linked catalog SKU to supplier price matrix.'
          : 'Updated supplier SKU pricing and lead-time terms.',
      );
      await loadDetail();
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to save supplier SKU mapping.');
      setSkuFormError(msg);
      toast.error(msg);
    } finally {
      setMutating(false);
    }
  };

  const handleRemoveSkuMapping = async (mapping: SupplierMappedItemRecord) => {
    setMutating(true);
    try {
      await removeSupplierItemMapping(session, supplier.id, mapping.itemId);
      showNotice(`Removed ${mapping.sku} from ${supplier.code} matrix.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to remove ${mapping.sku}.`));
    } finally {
      setMutating(false);
    }
  };

  const handleSyncCatalogSupplierLinks = async () => {
    if (unlinkedSuppliedCatalogItems.length === 0) return;
    setMutating(true);
    try {
      for (const item of unlinkedSuppliedCatalogItems) {
        await upsertSupplierItemMapping(session, supplier.id, {
          itemId: item.id,
          unitCost: item.costBasis,
          currency: supplier.currency,
          minOrderQty: 1,
          leadTimeDays: item.leadTimeDays ?? supplier.leadTimeDays,
          isPreferred: true,
        });
      }
      showNotice(
        `Linked ${unlinkedSuppliedCatalogItems.length} catalog item(s) to ${supplier.code}.`,
      );
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to sync catalog items.'));
    } finally {
      setMutating(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cntName.trim() || !cntEmail.trim()) return;
    const nextContact: SupplierContact = {
      id: `CNT-${Date.now()}`,
      name: cntName.trim(),
      role: cntRole.trim() || cntDept,
      department: cntDept,
      email: cntEmail.trim(),
      phone: cntPhone.trim(),
      isPrimary: contacts.length === 0,
    };
    const nextContacts =
      supplier.contacts.length === 0 ? [contacts[0], nextContact] : [...contacts, nextContact];

    setMutating(true);
    try {
      await updateSupplierRecord(session, supplier.id, supplier, {
        erpPatch: { contacts: nextContacts },
      });
      setContactOpen(false);
      setCntName('');
      setCntRole('');
      setCntEmail('');
      setCntPhone('');
      showNotice(`Added contact ${nextContact.name}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save contact.'));
    } finally {
      setMutating(false);
    }
  };

  const handleSetPrimaryContact = async (contact: SupplierContact) => {
    const updatedContacts = contacts.map((c) => ({
      ...c,
      isPrimary: c.id === contact.id,
    }));
    setMutating(true);
    try {
      await updateSupplierRecord(session, supplier.id, supplier, {
        email: contact.email || undefined,
        phone: contact.phone || undefined,
        erpPatch: {
          contacts: updatedContacts,
          contactName: contact.name,
        },
      });
      showNotice(`${contact.name} set as primary contact.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to set primary contact.'));
    } finally {
      setMutating(false);
    }
  };

  const handleDeleteContact = async (contactId: string) => {
    if (contacts.length <= 1) return;
    const remaining = contacts.filter((c) => c.id !== contactId);
    const primaryStillExists = remaining.some((c) => c.isPrimary);
    const normalized = primaryStillExists
      ? remaining
      : remaining.map((c, idx) => (idx === 0 ? { ...c, isPrimary: true } : c));
    const primary = normalized.find((c) => c.isPrimary) ?? normalized[0];

    setMutating(true);
    try {
      await updateSupplierRecord(session, supplier.id, supplier, {
        email: primary.email || null,
        phone: primary.phone || null,
        erpPatch: {
          contacts: normalized,
          contactName: primary.name,
        },
      });
      showNotice('Contact removed.');
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove contact.'));
    } finally {
      setMutating(false);
    }
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    const nextDoc: SupplierDocument = {
      id: `DOC-${Date.now()}`,
      title: docTitle.trim(),
      category: docCategory,
      referenceCode:
        docCode.trim().toUpperCase() || `REF-${Date.now().toString(36).slice(-4).toUpperCase()}`,
      expiresAt: docExpiry,
      status: docStatus,
    };
    setMutating(true);
    try {
      await updateSupplierRecord(session, supplier.id, supplier, {
        erpPatch: { documents: [nextDoc, ...documents] },
      });
      setDocOpen(false);
      setDocTitle('');
      setDocCode('');
      showNotice(`Added compliance document ${nextDoc.referenceCode}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save compliance document.'));
    } finally {
      setMutating(false);
    }
  };

  const handleDocStatusChange = async (docId: string, nextStatus: SupplierDocumentStatus) => {
    const updated = documents.map((d) => (d.id === docId ? { ...d, status: nextStatus } : d));
    setMutating(true);
    try {
      await updateSupplierRecord(session, supplier.id, supplier, {
        erpPatch: { documents: updated },
      });
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update document status.'));
    } finally {
      setMutating(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    setMutating(true);
    try {
      await updateSupplierRecord(session, supplier.id, supplier, {
        erpPatch: { documents: documents.filter((d) => d.id !== docId) },
      });
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete document.'));
    } finally {
      setMutating(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    const nextNote: SupplierNote = {
      id: `NTE-${Date.now()}`,
      author: currentActorName,
      category: noteCategory,
      timestamp: formatDateLabel(getTodayIso()),
      text: noteText.trim(),
    };
    setMutating(true);
    try {
      await updateSupplierRecord(session, supplier.id, supplier, {
        erpPatch: { vendorNotes: [nextNote, ...vendorNotes] },
      });
      setNoteText('');
      showNotice('Vendor note logged.');
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save vendor note.'));
    } finally {
      setMutating(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    setMutating(true);
    try {
      await updateSupplierRecord(session, supplier.id, supplier, {
        erpPatch: { vendorNotes: vendorNotes.filter((n) => n.id !== noteId) },
      });
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete note.'));
    } finally {
      setMutating(false);
    }
  };

  const handleExportSupplierCsv = () => {
    downloadCsv(
      `scace-supplier-${supplier.code.toLowerCase()}.csv`,
      ['Type', 'Reference', 'Location / SKU', 'Detail', 'Amount / Stock', 'Status / Date'],
      [
        [
          'Vendor',
          supplier.code,
          primaryBranch?.code || supplier.primaryBranchId || 'ALL',
          `${supplier.name} (${supplier.paymentTerms})`,
          ytdSpend,
          supplier.status,
        ],
        ...supplierPOs.map((po) => [
          'Purchase Order',
          po.poNumber,
          po.locationCode,
          po.locationName,
          po.total,
          `${po.statusLabel} (${formatDateLabel(po.expectedAt)})`,
        ]),
        ...vendorBills.map((bill) => [
          'Vendor Bill',
          bill.billNumber,
          bill.purchaseOrderId ?? '—',
          `Balance Due ${formatCurrency(bill.balanceDue, bill.currency)}`,
          bill.total,
          `${bill.statusLabel} (${formatDateLabel(bill.issuedAt)})`,
        ]),
        ...supplierItems.map((item) => [
          'Supplied SKU',
          item.sku,
          item.supplierSku || item.sku,
          item.name,
          item.totalStock,
          `Cost ${formatCurrency(item.unitCost, item.currency)} · MOQ ${item.minOrderQty}`,
        ]),
      ],
    );
    toast.success(`Exported ${supplier.name} ledger to CSV`);
  };

  const restockTotal = restockLines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0);
  const fullAddress =
    [supplier.addressLine1, supplier.city, supplier.state, supplier.postalCode, supplier.country]
      .filter(Boolean)
      .join(', ') || 'No facility address recorded';

  const availableRestockCandidates = [
    ...supplierItems.map((s) => ({
      itemId: s.itemId,
      sku: s.sku,
      name: s.name,
      unitCost: s.unitCost,
    })),
    ...catalogItems
      .filter((c) => !supplierItems.some((s) => s.itemId === c.id) && c.type !== 'service')
      .map((c) => ({
        itemId: c.id,
        sku: c.sku,
        name: c.name,
        unitCost: c.costBasis,
      })),
  ].filter((c) => !restockLines.some((l) => l.itemId === c.itemId));

  return (
    <div className="flex flex-col gap-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Button
            variant="outline"
            size="icon-sm"
            nativeButton={false}
            aria-label="Back to suppliers"
            render={<Link to="/suppliers" />}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">
                {supplier.code} · {supplier.id.slice(0, 8)}
              </span>
              <StatusBadge label={supplier.status} />
              {primaryBranch && (
                <Link
                  to="/branches/$branchId"
                  params={{ branchId: primaryBranch.id }}
                  className="text-[11px] font-mono text-primary hover:underline flex items-center gap-1"
                >
                  <Building2 className="size-3" />
                  <span>Hub: {primaryBranch.code || primaryBranch.name}</span>
                </Link>
              )}
            </div>
            <h2 className="font-headline text-2xl font-bold tracking-tight mt-0.5">
              {supplier.name}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>{supplier.category}</span>
              {(supplier.city || supplier.country) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{[supplier.city, supplier.country].filter(Boolean).join(', ')}</span>
                </>
              )}
              {supplier.taxId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{supplier.taxId}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono">{supplier.currency}</span>
              {supplier.contractRenewal && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">Renewal {supplier.contractRenewal}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={loading}
            onClick={() => void loadDetail()}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>

          {!isArchived ? (
            <>
              <Select
                value={supplier.apiStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE'}
                disabled={mutating}
                onValueChange={(v) => v && void handleStatusChange(v as 'ACTIVE' | 'INACTIVE')}
              >
                <SelectTrigger
                  aria-label="Vendor status"
                  className="h-8 w-32 rounded-[4px] text-xs bg-card"
                >
                  <SelectValue>
                    {
                      ({ ACTIVE: 'Active', INACTIVE: 'Inactive' } as Record<string, string>)[
                        supplier.apiStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE'
                      ]
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="INACTIVE">Inactive</SelectItem>
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs text-muted-foreground hover:text-destructive"
                disabled={mutating}
                onClick={() => void handleArchiveSupplier()}
              >
                <Archive className="size-3.5" />
                <span>Archive</span>
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={mutating}
              onClick={() => void handleRestoreSupplier()}
            >
              <RotateCcw className="size-3.5" />
              <span>Restore Supplier</span>
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={handleExportSupplierCsv}
          >
            <Download className="size-3.5" />
            <span>Export CSV</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={isArchived}
            onClick={() => {
              setEditError(null);
              setEditOpen(true);
            }}
          >
            <Edit3 className="size-3.5" />
            <span>Edit Profile</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={!canCreateOrder || (supplierItems.length === 0 && catalogItems.length === 0)}
            onClick={() =>
              openRestockSheet(lowStockItems.length > 0 ? lowStockItems : supplierItems)
            }
          >
            <PackagePlus className="size-3.5" />
            <span>Quick Restock</span>
          </Button>

          <Button
            size="sm"
            nativeButton={false}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/purchase-orders/new" search={{ supplierId: supplier.id }} />}
          >
            <Plus className="size-3.5" />
            <span>Create PO</span>
          </Button>
        </div>
      </div>

      {isArchived && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[6px] border border-status-warning/50 bg-status-warning-bg/50 text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-foreground">
            <AlertTriangle className="size-4 text-status-warning-fg shrink-0" />
            <span>
              This supplier was archived
              {supplier.archivedAt ? ` on ${formatDateLabel(supplier.archivedAt)}` : ''}. Restore
              the supplier to edit profile details, link SKUs, or issue purchase orders.
            </span>
          </div>
          <Button
            size="xs"
            className="rounded-[4px]"
            disabled={mutating}
            onClick={() => void handleRestoreSupplier()}
          >
            Restore to Active
          </Button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="px-3.5 py-2 rounded-[6px] border border-status-success/40 bg-status-success-bg/60 text-status-success-fg text-xs font-medium flex items-center justify-between"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-3.5 shrink-0" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Avg Lead Time & Terms</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {supplier.leadTimeDays} days
          </p>
          <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
            {supplier.paymentTerms}
            {supplier.minOrderValue > 0
              ? ` · MOQ ${formatCurrency(supplier.minOrderValue, displayCurrency)}`
              : ''}
          </span>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">On-Time SLA & Fill Rate</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-success-fg mt-1">
            {supplier.onTimeRate}%
          </p>
          <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
            Fill {supplier.fillRatePct}% · Defect {supplier.defectRatePct}% · Rating{' '}
            {supplier.rating.toFixed(1)}/5.0
          </span>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Spend & Open Exposure</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(ytdSpend, displayCurrency)}
          </p>
          <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
            {openPOs.length} open PO{openPOs.length === 1 ? '' : 's'} (
            {formatCurrency(openPoExposure, displayCurrency)}) · AP{' '}
            {formatCurrency(openApBalance, displayCurrency)}
          </span>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Mapped Supplier SKUs</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {supplierItems.length}
          </p>
          <span className="text-[11px] text-muted-foreground truncate block">
            {lowStockItems.length > 0
              ? `${lowStockItems.length} below reorder point`
              : `${supplier.contactName} · ${supplier.city || supplier.currency}`}
          </span>
        </article>
      </section>

      {/* Low Stock Restock Alert Strip */}
      {lowStockItems.length > 0 && canCreateOrder && (
        <section className="bg-status-warning-bg/40 border border-status-warning/50 rounded-[6px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <AlertTriangle className="size-4 text-status-warning-fg shrink-0" />
            <div>
              <span className="font-semibold text-foreground">
                {lowStockItems.length} supplied SKU{lowStockItems.length > 1 ? 's' : ''} below
                reorder threshold
              </span>
              <span className="text-muted-foreground ml-2">
                {lowStockItems.map((i) => i.sku).join(', ')}
              </span>
            </div>
          </div>
          <Button
            size="xs"
            className="rounded-[4px] h-7 text-xs gap-1.5"
            onClick={() => openRestockSheet(lowStockItems)}
          >
            <PackagePlus className="size-3.5" />
            <span>Draft Restock PO ({lowStockItems.length})</span>
          </Button>
        </section>
      )}

      {/* Main Operational Tabs */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs defaultValue="overview" className="w-full gap-0">
          <TabsList variant="line" className="px-4 bg-card overflow-x-auto">
            <TabsTrigger value="overview">Overview & SLA</TabsTrigger>
            <TabsTrigger value="orders">
              <span>POs & Bills</span>
              <TabBadge>{supplierPOs.length + vendorBills.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="skus">
              <span>Supplied SKUs</span>
              <TabBadge>{supplierItems.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="contacts">
              <span>Contacts</span>
              <TabBadge>{contacts.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="compliance">
              <span>Compliance & Docs</span>
              <TabBadge>{documents.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="notes">
              <span>Notes & Audit</span>
              <TabBadge>{vendorNotes.length + auditLogs.length}</TabBadge>
            </TabsTrigger>
          </TabsList>

          {/* 1. Overview & SLA */}
          <TabsContent value="overview" className="p-5 space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* SLA & Quality Scorecard */}
              <div className="lg:col-span-7 space-y-4">
                <div className="p-4 rounded-[6px] border border-border bg-surface-subtle/50 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold">Vendor SLA & Quality Scorecard</h3>
                      <p className="text-[11px] text-muted-foreground">
                        Configured procurement benchmarks and QA quality thresholds
                      </p>
                    </div>
                    <div className="flex items-center gap-1 font-mono text-xs font-semibold tabular-nums">
                      <Star className="size-3.5 text-status-warning-fg fill-current" />
                      <span>{supplier.rating.toFixed(1)} / 5.0</span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">On-Time Delivery Rate</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {supplier.onTimeRate}%
                        </span>
                      </div>
                      <Progress value={supplier.onTimeRate} className="h-1.5" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Order Fill Rate</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {supplier.fillRatePct}%
                        </span>
                      </div>
                      <Progress value={supplier.fillRatePct} className="h-1.5" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          QA Inspection Pass Rate ({supplier.defectRatePct}% defect)
                        </span>
                        <span className="font-mono font-semibold tabular-nums">{qaPassPct}%</span>
                      </div>
                      <Progress value={qaPassPct} className="h-1.5" />
                    </div>
                  </div>
                </div>

                {/* Branch Allocation & Spend */}
                <div className="p-4 rounded-[6px] border border-border bg-surface-subtle/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Purchase Allocation by Branch</h3>
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {supplierPOs.length} total PO{supplierPOs.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  {spendByBranch.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3">
                      No purchase orders issued across branches yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {spendByBranch.map((row) => (
                        <div key={row.branchId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <Link
                              to="/branches/$branchId"
                              params={{ branchId: row.branchId }}
                              className="font-mono font-semibold text-primary hover:underline"
                            >
                              {row.branchCode} — {row.branchName}
                            </Link>
                            <span className="font-mono tabular-nums text-foreground">
                              {formatCurrency(row.total, displayCurrency)} ({row.poCount} PO
                              {row.poCount > 1 ? 's' : ''})
                            </span>
                          </div>
                          <Progress
                            value={Math.round((row.total / maxBranchSpend) * 100)}
                            className="h-1.5"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Commercial & Facility Profile */}
              <div className="lg:col-span-5 space-y-4">
                <div className="p-4 rounded-[6px] border border-border bg-surface-subtle/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Commercial & Facility Profile</h3>
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={isArchived}
                      className="rounded-[4px] gap-1"
                      onClick={() => {
                        setEditError(null);
                        setEditOpen(true);
                      }}
                    >
                      <Edit3 className="size-3" />
                      <span>Edit</span>
                    </Button>
                  </div>

                  <dl className="divide-y divide-border text-xs">
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Payment & Discount</dt>
                      <dd className="font-mono font-semibold">
                        {supplier.paymentTerms}
                        {supplier.discountTerms && supplier.discountTerms !== supplier.paymentTerms
                          ? ` (${supplier.discountTerms})`
                          : ''}
                      </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Currency</dt>
                      <dd className="font-mono font-semibold">{supplier.currency}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Incoterms</dt>
                      <dd className="font-semibold text-right">{supplier.incoterms || '—'}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Minimum Order Value</dt>
                      <dd className="font-mono font-semibold tabular-nums">
                        {supplier.minOrderValue > 0
                          ? formatCurrency(supplier.minOrderValue, displayCurrency)
                          : 'No minimum'}
                      </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Tax Registration</dt>
                      <dd className="font-mono">{supplier.taxId || '—'}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Contract Renewal</dt>
                      <dd className="font-mono font-semibold">{supplier.contractRenewal || '—'}</dd>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-2">
                      <dt className="text-muted-foreground shrink-0">Facility Address</dt>
                      <dd className="text-right text-foreground">{fullAddress}</dd>
                    </div>
                    {supplier.website && (
                      <div className="py-2 flex items-center justify-between gap-2">
                        <dt className="text-muted-foreground">Vendor Portal</dt>
                        <dd className="font-mono text-primary flex items-center gap-1 truncate">
                          <Globe className="size-3 shrink-0" />
                          <a
                            href={supplier.website}
                            target="_blank"
                            rel="noreferrer"
                            className="truncate hover:underline"
                          >
                            {supplier.website.replace(/^https?:\/\//, '')}
                          </a>
                        </dd>
                      </div>
                    )}
                    {supplier.notes && (
                      <div className="py-2 space-y-1">
                        <dt className="text-muted-foreground">Profile Notes</dt>
                        <dd className="text-foreground leading-relaxed">{supplier.notes}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                {/* Primary Rep Quick Card */}
                <div className="p-4 rounded-[6px] border border-border bg-surface-subtle/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Primary Account Representative
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {contacts.length} contact{contacts.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="text-sm font-semibold">{supplier.contactName}</p>
                  <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Mail className="size-3.5" />
                      <span>{supplier.email || 'No email configured'}</span>
                    </span>
                    <span className="flex items-center gap-1.5 font-mono">
                      <Phone className="size-3.5" />
                      <span>{supplier.phone || 'No phone configured'}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* 2. Purchase Orders & Vendor Bills */}
          <TabsContent value="orders" className="divide-y divide-border">
            <div>
              <div className="p-3.5 border-b border-border bg-surface-subtle/50 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-64">
                    <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <Input
                      value={poQuery}
                      onChange={(e) => setPoQuery(e.target.value)}
                      placeholder="Search PO number, branch, notes..."
                      className="pl-8 h-8 text-xs rounded-[4px] bg-card"
                    />
                  </div>
                  <Select
                    value={poStatusFilter}
                    onValueChange={(v) =>
                      v && setPoStatusFilter(v as 'ALL' | ApiPurchaseOrderStatus)
                    }
                  >
                    <SelectTrigger
                      aria-label="Filter PO status"
                      className="h-8 w-44 rounded-[4px] text-xs bg-card"
                    >
                      <SelectValue>
                        {
                          (
                            {
                              ALL: 'All PO Statuses',
                              DRAFT: 'Draft',
                              SUBMITTED: 'Submitted',
                              PARTIALLY_RECEIVED: 'Partially Received',
                              RECEIVED: 'Received',
                              CANCELLED: 'Cancelled',
                            } as Record<string, string>
                          )[poStatusFilter]
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All PO Statuses</SelectItem>
                      <SelectItem value="DRAFT">Draft</SelectItem>
                      <SelectItem value="SUBMITTED">Submitted</SelectItem>
                      <SelectItem value="PARTIALLY_RECEIVED">Partially Received</SelectItem>
                      <SelectItem value="RECEIVED">Received</SelectItem>
                      <SelectItem value="CANCELLED">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  size="xs"
                  className="h-8 rounded-[4px] text-xs gap-1.5"
                  disabled={
                    !canCreateOrder || (supplierItems.length === 0 && catalogItems.length === 0)
                  }
                  onClick={() =>
                    openRestockSheet(lowStockItems.length > 0 ? lowStockItems : supplierItems)
                  }
                >
                  <PackagePlus className="size-3.5" />
                  <span>New Restock PO</span>
                </Button>
              </div>

              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">PO Number</TableHead>
                    <TableHead className="text-[11px] uppercase">Destination Branch</TableHead>
                    <TableHead className="text-[11px] uppercase">Created</TableHead>
                    <TableHead className="text-[11px] uppercase">Expected</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">PO Total</TableHead>
                    <TableHead className="text-[11px] uppercase">Status</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPOs.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-8 text-center text-xs text-muted-foreground"
                      >
                        No purchase orders found for this supplier.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPOs.map((po) => {
                      const busy = poActionId === po.id;
                      return (
                        <TableRow key={po.id}>
                          <TableCell className="font-mono text-xs">
                            <Link
                              to="/purchase-orders/$poId"
                              params={{ poId: po.id }}
                              className="text-primary font-semibold hover:underline"
                            >
                              {po.poNumber}
                            </Link>
                          </TableCell>
                          <TableCell className="text-xs">
                            <Link
                              to="/branches/$branchId"
                              params={{ branchId: po.locationId }}
                              className="hover:text-primary hover:underline font-medium"
                            >
                              {po.locationCode} — {po.locationName}
                            </Link>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                            {formatDateLabel(po.createdAt)}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {formatDateLabel(po.expectedAt)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                            {formatCurrency(po.total, po.currency)}
                          </TableCell>
                          <TableCell>
                            <StatusBadge label={po.statusLabel} />
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {po.apiStatus === 'DRAFT' && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  disabled={busy}
                                  className="rounded-[4px] text-[11px]"
                                  onClick={() => void handleSubmitDraftPo(po)}
                                >
                                  Submit PO
                                </Button>
                              )}
                              {(po.apiStatus === 'DRAFT' || po.apiStatus === 'SUBMITTED') && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  disabled={busy}
                                  className="rounded-[4px] text-[11px] text-muted-foreground hover:text-destructive"
                                  onClick={() => void handleCancelPo(po)}
                                >
                                  Cancel
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="xs"
                                nativeButton={false}
                                className="rounded-[4px] text-[11px]"
                                render={
                                  <Link to="/purchase-orders/$poId" params={{ poId: po.id }} />
                                }
                              >
                                {po.apiStatus === 'SUBMITTED' ||
                                po.apiStatus === 'PARTIALLY_RECEIVED'
                                  ? 'Receive'
                                  : 'View'}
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

            {/* Vendor Bills AP Ledger */}
            <div>
              <div className="px-4 py-3 bg-surface-subtle/30 flex items-center justify-between border-b border-border">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Vendor Bills & AP Ledger
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {vendorBills.length} bill{vendorBills.length === 1 ? '' : 's'} · Open AP{' '}
                  {formatCurrency(openApBalance, displayCurrency)}
                </span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Bill #</TableHead>
                    <TableHead className="text-[11px] uppercase">Issued</TableHead>
                    <TableHead className="text-[11px] uppercase">Due Date</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Total</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Paid</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Balance Due</TableHead>
                    <TableHead className="text-[11px] uppercase">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendorBills.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-6 text-center text-xs text-muted-foreground"
                      >
                        No vendor bills recorded for this supplier yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    vendorBills.map((bill) => (
                      <TableRow key={bill.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {bill.billNumber}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                          {formatDateLabel(bill.issuedAt)}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {formatDateLabel(bill.dueAt)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {formatCurrency(bill.total, bill.currency)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                          {formatCurrency(bill.paidAmount, bill.currency)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                          {formatCurrency(bill.balanceDue, bill.currency)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={bill.statusLabel} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* 3. Supplied SKUs (SupplierItem Price Matrix) */}
          <TabsContent value="skus">
            <div className="p-3.5 border-b border-border bg-surface-subtle/50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={skuQuery}
                    onChange={(e) => setSkuQuery(e.target.value)}
                    placeholder="Search SKU, vendor code, name..."
                    className="pl-8 h-8 text-xs rounded-[4px] bg-card"
                  />
                </div>
                <Button
                  type="button"
                  variant={skuLowOnly ? 'default' : 'outline'}
                  size="xs"
                  aria-pressed={skuLowOnly}
                  className="h-8 rounded-[4px] text-xs"
                  onClick={() => setSkuLowOnly((v) => !v)}
                >
                  Low Stock Only ({lowStockItems.length})
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {filteredSkus.length} SKU{filteredSkus.length === 1 ? '' : 's'}
                </span>
                <Button
                  type="button"
                  size="xs"
                  disabled={isArchived || linkableCatalogItems.length === 0 || mutating}
                  className="h-8 rounded-[4px] text-xs gap-1.5"
                  onClick={openCreateSkuMappingSheet}
                >
                  <Plus className="size-3.5" />
                  <span>Link Catalog SKU</span>
                </Button>
              </div>
            </div>

            {unlinkedSuppliedCatalogItems.length > 0 && !isArchived && (
              <div className="px-4 py-2.5 bg-surface-subtle/80 border-b border-border flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">
                  {unlinkedSuppliedCatalogItems.length} catalog item
                  {unlinkedSuppliedCatalogItems.length === 1 ? '' : 's'} assigned to this vendor in
                  the catalog are not yet in the Supplier Price Matrix (
                  {unlinkedSuppliedCatalogItems.map((i) => i.sku).join(', ')}).
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={mutating}
                  className="rounded-[4px] bg-card"
                  onClick={() => void handleSyncCatalogSupplierLinks()}
                >
                  Sync to Matrix ({unlinkedSuppliedCatalogItems.length})
                </Button>
              </div>
            )}

            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Item SKU</TableHead>
                  <TableHead className="text-[11px] uppercase">Catalog Item</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Stock</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">MOQ / Lead</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Supplier Cost</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">
                    Retail / Margin
                  </TableHead>
                  <TableHead className="text-[11px] uppercase">Preferred</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSkus.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      {supplierItems.length === 0
                        ? 'No catalog SKUs mapped to this supplier yet. Click "Link Catalog SKU" to configure vendor pricing.'
                        : 'No supplied SKUs match the active filter.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredSkus.map((item) => {
                    const margin =
                      item.retailPrice > 0
                        ? calculateItemMarginPct(item.unitCost, item.retailPrice)
                        : null;
                    const isLow = lowStockItems.some((l) => l.itemId === item.itemId);
                    return (
                      <TableRow key={item.mappingId}>
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/items/$itemId"
                            params={{ itemId: item.itemId }}
                            className="text-primary font-semibold hover:underline block"
                          >
                            {item.sku}
                          </Link>
                          {item.supplierSku && (
                            <span className="text-[10px] text-muted-foreground">
                              Vendor: {item.supplierSku}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-medium block">{item.name}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {item.category}
                            {item.packCode ? ` · Pack ${item.packCode}` : ''}
                          </span>
                        </TableCell>
                        <TableCell
                          className={cn(
                            'text-right font-mono text-xs font-semibold tabular-nums',
                            isLow ? 'text-status-warning-fg' : 'text-foreground',
                          )}
                        >
                          {item.totalStock} {item.unitOfMeasure}
                          {item.reorderPoint > 0 && (
                            <span className="block text-[10px] font-normal text-muted-foreground">
                              Min {item.reorderPoint}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                          {item.minOrderQty} min · {item.leadTimeDays}d
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                          {formatCurrency(item.unitCost, item.currency)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {item.retailPrice > 0
                            ? formatCurrency(item.retailPrice, item.currency)
                            : '—'}
                          {margin !== null && (
                            <span className="block text-[10px] text-status-success-fg">
                              {margin}% margin
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {item.isPreferred ? (
                            <StatusBadge label="Primary" />
                          ) : (
                            <span className="text-[11px] text-muted-foreground">Secondary</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              disabled={isArchived || mutating}
                              className="rounded-[4px] text-[11px]"
                              onClick={() => openEditSkuMappingSheet(item)}
                            >
                              Edit Cost
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              disabled={!canCreateOrder || mutating}
                              className="rounded-[4px] text-[11px]"
                              onClick={() => openRestockSheet([item])}
                            >
                              Restock
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              disabled={isArchived || mutating}
                              aria-label={`Unlink ${item.sku}`}
                              className="size-7 p-0 text-muted-foreground hover:text-destructive"
                              onClick={() => void handleRemoveSkuMapping(item)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TabsContent>

          {/* 4. Multi-Contact Directory */}
          <TabsContent value="contacts" className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Vendor Contact Directory</h3>
                <p className="text-xs text-muted-foreground">
                  Account representatives, dock dispatch coordinators, AP billing, and QA leads
                </p>
              </div>
              <Button
                size="xs"
                disabled={isArchived || mutating}
                className="h-8 rounded-[4px] text-xs gap-1.5"
                onClick={() => setContactOpen(true)}
              >
                <UserPlus className="size-3.5" />
                <span>Add Contact</span>
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {contacts.map((contact) => (
                <article
                  key={contact.id}
                  className={cn(
                    'p-4 rounded-[6px] border flex flex-col justify-between gap-3',
                    contact.isPrimary
                      ? 'border-primary/40 bg-primary/[0.03]'
                      : 'border-border bg-surface-subtle/50',
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {contact.department}
                      </span>
                      {contact.isPrimary && <StatusBadge label="Primary" />}
                    </div>
                    <p className="text-sm font-semibold text-foreground">{contact.name}</p>
                    <p className="text-xs text-muted-foreground">{contact.role}</p>
                    <div className="pt-2 space-y-1 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="size-3 shrink-0" />
                        <span className="truncate">{contact.email || '—'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono">
                        <Phone className="size-3 shrink-0" />
                        <span>{contact.phone || '—'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                    {!contact.isPrimary ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={isArchived || mutating}
                        className="rounded-[4px] text-[11px]"
                        onClick={() => void handleSetPrimaryContact(contact)}
                      >
                        Set Primary
                      </Button>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">Default PO contact</span>
                    )}
                    {contacts.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={isArchived || mutating}
                        aria-label={`Remove contact ${contact.name}`}
                        className="size-7 p-0 text-muted-foreground hover:text-destructive"
                        onClick={() => void handleDeleteContact(contact.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </TabsContent>

          {/* 5. Compliance & Documents */}
          <TabsContent value="compliance">
            <div className="p-3.5 border-b border-border bg-surface-subtle/50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="size-4 text-primary shrink-0" />
                <span>
                  Track master agreements, tax forms, insurance certificates, and mill audits
                </span>
              </div>
              <Button
                size="xs"
                disabled={isArchived || mutating}
                className="h-8 rounded-[4px] text-xs gap-1.5"
                onClick={() => setDocOpen(true)}
              >
                <FileCheck2 className="size-3.5" />
                <span>Add Document</span>
              </Button>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Reference</TableHead>
                  <TableHead className="text-[11px] uppercase">Document Title</TableHead>
                  <TableHead className="text-[11px] uppercase">Category</TableHead>
                  <TableHead className="text-[11px] uppercase">Expiration</TableHead>
                  <TableHead className="text-[11px] uppercase">Verification</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Update</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No compliance certificates or contracts registered yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  documents.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {doc.referenceCode}
                      </TableCell>
                      <TableCell className="text-xs font-medium">{doc.title}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {doc.category}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {doc.expiresAt || '—'}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={doc.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Select
                            value={doc.status}
                            disabled={isArchived || mutating}
                            onValueChange={(v) =>
                              v && void handleDocStatusChange(doc.id, v as SupplierDocumentStatus)
                            }
                          >
                            <SelectTrigger
                              aria-label={`Status for ${doc.referenceCode}`}
                              className="h-7 w-32 rounded-[4px] text-[11px]"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Verified">Verified</SelectItem>
                              <SelectItem value="Expiring Soon">Expiring Soon</SelectItem>
                              <SelectItem value="Pending">Pending</SelectItem>
                              <SelectItem value="Expired">Expired</SelectItem>
                            </SelectContent>
                          </Select>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={isArchived || mutating}
                            aria-label={`Delete ${doc.title}`}
                            className="size-7 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => void handleDeleteDocument(doc.id)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TabsContent>

          {/* 6. Notes & Audit Trail */}
          <TabsContent value="notes" className="p-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Vendor Notes Log */}
              <div className="lg:col-span-6 space-y-4">
                <form
                  onSubmit={handleAddNote}
                  className="p-4 rounded-[6px] border border-border bg-surface-subtle/50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Log Vendor / QBR Note</h3>
                    <Select
                      value={noteCategory}
                      disabled={isArchived}
                      onValueChange={(v) => v && setNoteCategory(v as SupplierNote['category'])}
                    >
                      <SelectTrigger
                        aria-label="Note category"
                        className="h-7 w-36 rounded-[4px] text-xs bg-card"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="QBR Review">QBR Review</SelectItem>
                        <SelectItem value="Pricing">Pricing</SelectItem>
                        <SelectItem value="Quality / QA">Quality / QA</SelectItem>
                        <SelectItem value="Logistics">Logistics</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Textarea
                    rows={2}
                    disabled={isArchived}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Record SLA review notes, freight negotiations, or quality observations..."
                    className="rounded-[4px] text-xs bg-card"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      size="xs"
                      disabled={isArchived || mutating || !noteText.trim()}
                      className="h-7 rounded-[4px] gap-1 text-xs"
                    >
                      <MessageSquarePlus className="size-3" />
                      <span>Save Vendor Note</span>
                    </Button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {vendorNotes.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-border rounded-[6px]">
                      No vendor notes recorded yet.
                    </p>
                  ) : (
                    vendorNotes.map((n) => (
                      <article
                        key={n.id}
                        className="p-3.5 rounded-[6px] border border-border bg-surface-subtle/40 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="font-mono">
                            {n.category} · {n.author} · {n.timestamp}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={isArchived || mutating}
                            aria-label="Delete note"
                            className="size-6 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => void handleDeleteNote(n.id)}
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                        <p className="text-xs text-foreground leading-relaxed">{n.text}</p>
                      </article>
                    ))
                  )}
                </div>
              </div>

              {/* Live Organization Audit Trail */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Supplier Audit Activity</h3>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {auditLogs.length} event{auditLogs.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="border border-border rounded-[6px] divide-y divide-border overflow-hidden">
                  {auditLogs.length === 0 ? (
                    <p className="text-xs text-muted-foreground p-6 text-center">
                      No audit events recorded for {supplier.code} yet.
                    </p>
                  ) : (
                    auditLogs.slice(0, 15).map((entry) => (
                      <div key={entry.id} className="p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-foreground">
                            {entry.action}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                            {formatTimestampLabel(entry.createdAt)}
                          </span>
                        </div>
                        <p className="text-muted-foreground">{entry.summary}</p>
                        <p className="text-[10px] text-muted-foreground font-mono">
                          {entry.resourceType}
                          {entry.actorUserId ? ` · Actor ${entry.actorUserId.slice(0, 8)}` : ''}
                          {entry.ipAddress ? ` · IP ${entry.ipAddress}` : ''}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </section>

      {/* Edit Supplier Profile Sheet */}
      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Edit Supplier Profile & SLA</SheetTitle>
            <SheetDescription>
              Update commercial terms, address, receiving hub, and SLA benchmarks for{' '}
              {supplier.name}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-3.5 px-4 py-2">
            {editError && (
              <div
                role="alert"
                className="px-3 py-2 rounded-[4px] border border-status-error/40 bg-status-error-bg/50 text-status-error-fg text-xs"
              >
                {editError}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-code" className="text-xs">
                  Vendor Code
                </Label>
                <Input
                  id="sup-edit-code"
                  required
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs uppercase"
                />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label htmlFor="sup-edit-name" className="text-xs">
                  Supplier Name
                </Label>
                <Input
                  id="sup-edit-name"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Vendor Status</Label>
                <Select
                  value={editStatus}
                  onValueChange={(v) => v && setEditStatus(v as 'ACTIVE' | 'INACTIVE')}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>
                      {
                        ({ ACTIVE: 'Active', INACTIVE: 'Inactive' } as Record<string, string>)[
                          editStatus
                        ]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Primary Receiving Hub</Label>
                <Select
                  value={editPrimaryBranch}
                  onValueChange={(v) => v && setEditPrimaryBranch(v)}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue placeholder="Optional">
                      {editPrimaryBranch === 'NONE'
                        ? 'None selected'
                        : branches.find((b) => b.id === editPrimaryBranch)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None selected</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code || b.id} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-category" className="text-xs">
                  Category
                </Label>
                <Input
                  id="sup-edit-category"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-tax" className="text-xs">
                  Tax ID / EIN / VAT
                </Label>
                <Input
                  id="sup-edit-tax"
                  value={editTaxId}
                  onChange={(e) => setEditTaxId(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-rep" className="text-xs">
                  Primary Contact
                </Label>
                <Input
                  id="sup-edit-rep"
                  value={editContactName}
                  onChange={(e) => setEditContactName(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-email" className="text-xs">
                  Email
                </Label>
                <Input
                  id="sup-edit-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-phone" className="text-xs">
                  Phone
                </Label>
                <Input
                  id="sup-edit-phone"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-web" className="text-xs">
                  Website
                </Label>
                <Input
                  id="sup-edit-web"
                  value={editWebsite}
                  onChange={(e) => setEditWebsite(e.target.value)}
                  placeholder="https://vendor.co"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-currency" className="text-xs">
                  Currency
                </Label>
                <Input
                  id="sup-edit-currency"
                  maxLength={3}
                  value={editCurrency}
                  onChange={(e) => setEditCurrency(e.target.value.toUpperCase())}
                  placeholder={displayCurrency}
                  className="h-9 rounded-[4px] font-mono text-xs uppercase"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-edit-addr" className="text-xs">
                Facility Street Address
              </Label>
              <Input
                id="sup-edit-addr"
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-city" className="text-xs">
                  City
                </Label>
                <Input
                  id="sup-edit-city"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-state" className="text-xs">
                  State
                </Label>
                <Input
                  id="sup-edit-state"
                  value={editStateCode}
                  onChange={(e) => setEditStateCode(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-zip" className="text-xs">
                  Postal
                </Label>
                <Input
                  id="sup-edit-zip"
                  value={editPostalCode}
                  onChange={(e) => setEditPostalCode(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-country" className="text-xs">
                  Country
                </Label>
                <Input
                  id="sup-edit-country"
                  value={editCountry}
                  onChange={(e) => setEditCountry(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-lead" className="text-xs">
                  Lead Time (d)
                </Label>
                <Input
                  id="sup-edit-lead"
                  type="number"
                  min={0}
                  max={365}
                  value={editLeadTime}
                  onChange={(e) => setEditLeadTime(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-moq" className="text-xs">
                  Min Order ({editCurrency})
                </Label>
                <Input
                  id="sup-edit-moq"
                  type="number"
                  min={0}
                  value={editMinOrder}
                  onChange={(e) => setEditMinOrder(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Contract Renewal</Label>
                <DatePicker
                  value={editContractRenewal}
                  onChange={setEditContractRenewal}
                  ariaLabel="Contract renewal date"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-terms" className="text-xs">
                  Terms (Days)
                </Label>
                <Input
                  id="sup-edit-terms"
                  type="number"
                  min={0}
                  max={365}
                  value={editPaymentTermsDays}
                  onChange={(e) => setEditPaymentTermsDays(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-disc" className="text-xs">
                  Early Discount
                </Label>
                <Input
                  id="sup-edit-disc"
                  value={editDiscountTerms}
                  onChange={(e) => setEditDiscountTerms(e.target.value)}
                  placeholder="2/10 Net 30"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-inco" className="text-xs">
                  Incoterms
                </Label>
                <Input
                  id="sup-edit-inco"
                  value={editIncoterms}
                  onChange={(e) => setEditIncoterms(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-1 border-t border-border">
              <div className="space-y-1">
                <Label htmlFor="sup-edit-ontime" className="text-[11px]">
                  On-Time %
                </Label>
                <Input
                  id="sup-edit-ontime"
                  type="number"
                  step="0.1"
                  value={editOnTimeRate}
                  onChange={(e) => setEditOnTimeRate(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sup-edit-fill" className="text-[11px]">
                  Fill %
                </Label>
                <Input
                  id="sup-edit-fill"
                  type="number"
                  step="0.1"
                  value={editFillRate}
                  onChange={(e) => setEditFillRate(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sup-edit-defect" className="text-[11px]">
                  Defect %
                </Label>
                <Input
                  id="sup-edit-defect"
                  type="number"
                  step="0.1"
                  value={editDefectRate}
                  onChange={(e) => setEditDefectRate(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sup-edit-rating" className="text-[11px]">
                  Rating (1–5)
                </Label>
                <Input
                  id="sup-edit-rating"
                  type="number"
                  step="0.1"
                  min={1}
                  max={5}
                  value={editRating}
                  onChange={(e) => setEditRating(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-edit-notes" className="text-xs">
                General Profile Notes
              </Label>
              <Textarea
                id="sup-edit-notes"
                rows={2}
                value={editGeneralNotes}
                onChange={(e) => setEditGeneralNotes(e.target.value)}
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
              <Button type="submit" disabled={mutating}>
                {mutating ? 'Saving...' : 'Save Changes'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Quick Restock PO Sheet */}
      <Sheet open={restockOpen} onOpenChange={setRestockOpen}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Draft Restock Purchase Order</SheetTitle>
            <SheetDescription>
              Submit or save a replenishment PO directly to {supplier.name} ({supplier.code}).
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCreateRestockPo} className="flex flex-col gap-3.5 px-4 py-2">
            {restockError && (
              <div
                role="alert"
                className="px-3 py-2 rounded-[4px] border border-status-error/40 bg-status-error-bg/50 text-status-error-fg text-xs"
              >
                {restockError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs">Receiving Location *</Label>
              <Select value={restockBranchId} onValueChange={(v) => v && setRestockBranchId(v)}>
                <SelectTrigger
                  aria-label="Receiving location"
                  className="h-9 rounded-[4px] text-xs w-full"
                >
                  <SelectValue placeholder="Select location">
                    {branches.find((b) => b.id === restockBranchId)?.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.code || b.id} — {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Expected Arrival</Label>
                <DatePicker
                  value={restockExpectedDate}
                  onChange={setRestockExpectedDate}
                  ariaLabel="Restock expected date"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Initial PO Status</Label>
                <Select
                  value={restockPoMode}
                  onValueChange={(v) => v && setRestockPoMode(v as 'SUBMITTED' | 'DRAFT')}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>
                      {restockPoMode === 'DRAFT'
                        ? 'Save as Draft'
                        : 'Submit Immediately (Submitted)'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SUBMITTED">Submit Immediately (Submitted)</SelectItem>
                    <SelectItem value="DRAFT">Save as Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Restock Line Items</Label>
                {availableRestockCandidates.length > 0 && (
                  <Select value={addRestockItemId} onValueChange={handleAddRestockLine}>
                    <SelectTrigger className="h-7 w-48 rounded-[4px] text-[11px]">
                      <SelectValue placeholder="+ Add SKU line">
                        {(() => {
                          const cand = availableRestockCandidates.find(
                            (c) => c.itemId === addRestockItemId,
                          );
                          return cand ? `${cand.sku} — ${cand.name}` : undefined;
                        })()}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {availableRestockCandidates.map((cand) => (
                        <SelectItem key={cand.itemId} value={cand.itemId}>
                          {cand.sku} — {cand.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="border border-border rounded-[4px] divide-y divide-border">
                {restockLines.length === 0 ? (
                  <p className="p-3 text-xs text-muted-foreground text-center">
                    No lines added yet. Select a catalog SKU above.
                  </p>
                ) : (
                  restockLines.map((line, idx) => (
                    <div
                      key={line.itemId}
                      className="p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{line.name}</p>
                        <p className="font-mono text-[10px] text-muted-foreground">
                          {line.sku} · {formatCurrency(line.unitCost, displayCurrency)}/unit
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Input
                          type="number"
                          min={1}
                          aria-label={`Quantity for ${line.sku}`}
                          value={line.quantity}
                          onChange={(e) => {
                            const qty = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                            setRestockLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, quantity: qty } : l)),
                            );
                          }}
                          className="h-8 w-20 rounded-[4px] font-mono text-xs text-right"
                        />
                        {restockLines.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            aria-label={`Remove ${line.sku}`}
                            className="size-7 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              setRestockLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="restock-notes" className="text-xs">
                Receiving Instructions
              </Label>
              <Textarea
                id="restock-notes"
                rows={2}
                value={restockNotes}
                onChange={(e) => setRestockNotes(e.target.value)}
                className="rounded-[4px] text-xs"
              />
            </div>

            <div className="px-3 py-2 rounded-[4px] bg-surface-subtle border border-border flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Estimated Merchandise Subtotal</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(restockTotal, displayCurrency)}
              </span>
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setRestockOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating || restockLines.length === 0}>
                {mutating
                  ? 'Creating PO...'
                  : restockPoMode === 'DRAFT'
                    ? 'Save Draft PO'
                    : 'Issue Purchase Order'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Link / Edit Supplier SKU Mapping Sheet */}
      <Sheet open={skuSheetOpen} onOpenChange={setSkuSheetOpen}>
        <SheetContent className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">
              {skuSheetMode === 'create'
                ? 'Link Catalog SKU to Supplier'
                : 'Update Vendor SKU Terms'}
            </SheetTitle>
            <SheetDescription>
              Configure supplier-specific unit cost, MOQ, vendor SKU code, and lead time for{' '}
              {supplier.code}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSaveSkuMapping} className="flex flex-col gap-3.5 px-4 py-2">
            {skuFormError && (
              <div
                role="alert"
                className="px-3 py-2 rounded-[4px] border border-status-error/40 bg-status-error-bg/50 text-status-error-fg text-xs"
              >
                {skuFormError}
              </div>
            )}

            {skuSheetMode === 'create' ? (
              <div className="space-y-1.5">
                <Label className="text-xs">Catalog Item *</Label>
                <Select
                  value={skuItemId}
                  onValueChange={(nextId) => {
                    if (!nextId) return;
                    setSkuItemId(nextId);
                    const picked = catalogItems.find((c) => c.id === nextId);
                    if (picked) {
                      setSkuCostInput(String(picked.costBasis));
                      if (picked.leadTimeDays !== undefined) {
                        setSkuLeadInput(String(picked.leadTimeDays));
                      }
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label="Catalog item"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue placeholder="Choose item">
                      {(() => {
                        const c = linkableCatalogItems.find((item) => item.id === skuItemId);
                        return c ? `${c.sku} — ${c.name}` : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {linkableCatalogItems.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.sku} — {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="px-3 py-2 rounded-[4px] bg-surface-subtle border border-border text-xs">
                <span className="font-mono font-semibold">
                  {supplierItems.find((s) => s.itemId === skuItemId)?.sku}
                </span>
                <span className="text-muted-foreground ml-2">
                  {supplierItems.find((s) => s.itemId === skuItemId)?.name}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="sku-vendor-code" className="text-xs">
                Supplier Part / SKU Code
              </Label>
              <Input
                id="sku-vendor-code"
                value={skuSupplierCodeInput}
                onChange={(e) => setSkuSupplierCodeInput(e.target.value)}
                placeholder="e.g. VND-8821"
                className="h-9 rounded-[4px] font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sku-cost-input" className="text-xs">
                  Unit Cost ({displayCurrency})
                </Label>
                <Input
                  id="sku-cost-input"
                  type="number"
                  step="0.01"
                  min={0}
                  value={skuCostInput}
                  onChange={(e) => setSkuCostInput(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sku-moq-input" className="text-xs">
                  Min Order Qty
                </Label>
                <Input
                  id="sku-moq-input"
                  type="number"
                  min={1}
                  value={skuMoqInput}
                  onChange={(e) => setSkuMoqInput(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sku-lead-input" className="text-xs">
                  Lead Time (d)
                </Label>
                <Input
                  id="sku-lead-input"
                  type="number"
                  min={0}
                  max={365}
                  value={skuLeadInput}
                  onChange={(e) => setSkuLeadInput(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="sku-preferred-chk"
                checked={skuPreferredInput}
                onCheckedChange={(checked) => setSkuPreferredInput(Boolean(checked))}
              />
              <Label htmlFor="sku-preferred-chk" className="text-xs font-normal cursor-pointer">
                Set {supplier.name} as preferred vendor for this SKU
              </Label>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sku-mapping-notes" className="text-xs">
                Sourcing Notes
              </Label>
              <Textarea
                id="sku-mapping-notes"
                rows={2}
                value={skuNotesInput}
                onChange={(e) => setSkuNotesInput(e.target.value)}
                placeholder="Tier pricing breaks, packaging specs..."
                className="rounded-[4px] text-xs"
              />
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setSkuSheetOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating}>
                {mutating ? 'Saving...' : skuSheetMode === 'create' ? 'Link SKU' : 'Update SKU'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Add Vendor Contact Sheet */}
      <Sheet open={contactOpen} onOpenChange={setContactOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Add Vendor Contact</SheetTitle>
            <SheetDescription>
              Register a logistics, billing, QA, or account contact for {supplier.name}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAddContact} className="flex flex-col gap-3.5 px-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="cnt-name" className="text-xs">
                Full Name *
              </Label>
              <Input
                id="cnt-name"
                required
                value={cntName}
                onChange={(e) => setCntName(e.target.value)}
                placeholder="e.g. Claire Moreau"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Department</Label>
                <Select
                  value={cntDept}
                  onValueChange={(v) => v && setCntDept(v as SupplierContact['department'])}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Account Rep">Account Rep</SelectItem>
                    <SelectItem value="Logistics & Dispatch">Logistics & Dispatch</SelectItem>
                    <SelectItem value="Billing & AP">Billing & AP</SelectItem>
                    <SelectItem value="Quality Assurance">Quality Assurance</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cnt-role" className="text-xs">
                  Title / Role
                </Label>
                <Input
                  id="cnt-role"
                  value={cntRole}
                  onChange={(e) => setCntRole(e.target.value)}
                  placeholder="Freight Desk Lead"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cnt-email" className="text-xs">
                Email *
              </Label>
              <Input
                id="cnt-email"
                type="email"
                required
                value={cntEmail}
                onChange={(e) => setCntEmail(e.target.value)}
                placeholder="dispatch@vendor.co"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cnt-phone" className="text-xs">
                Phone
              </Label>
              <Input
                id="cnt-phone"
                value={cntPhone}
                onChange={(e) => setCntPhone(e.target.value)}
                placeholder="+1 (212) 555-0194"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setContactOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating}>
                {mutating ? 'Saving...' : 'Add Contact'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Add Compliance Document Sheet */}
      <Sheet open={docOpen} onOpenChange={setDocOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Add Compliance Record</SheetTitle>
            <SheetDescription>
              Log a contract, tax form, certificate of insurance, or quality audit for{' '}
              {supplier.name}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAddDocument} className="flex flex-col gap-3.5 px-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="doc-title" className="text-xs">
                Document Title *
              </Label>
              <Input
                id="doc-title"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g. 2027 General Liability COI"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Category</Label>
                <Select
                  value={docCategory}
                  onValueChange={(v) => v && setDocCategory(v as SupplierDocument['category'])}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Contract / MSA">Contract / MSA</SelectItem>
                    <SelectItem value="Tax / W-9">Tax / W-9</SelectItem>
                    <SelectItem value="Insurance (COI)">Insurance (COI)</SelectItem>
                    <SelectItem value="Quality & Compliance">Quality & Compliance</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-code" className="text-xs">
                  Reference Code
                </Label>
                <Input
                  id="doc-code"
                  value={docCode}
                  onChange={(e) => setDocCode(e.target.value)}
                  placeholder="COI-2027-01"
                  className="h-9 rounded-[4px] font-mono text-xs uppercase"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Expiration Date</Label>
                <DatePicker
                  value={docExpiry}
                  onChange={setDocExpiry}
                  ariaLabel="Document expiration date"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={docStatus}
                  onValueChange={(v) => v && setDocStatus(v as SupplierDocumentStatus)}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Verified">Verified</SelectItem>
                    <SelectItem value="Expiring Soon">Expiring Soon</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Expired">Expired</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setDocOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating}>
                {mutating ? 'Saving...' : 'Save Document'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
