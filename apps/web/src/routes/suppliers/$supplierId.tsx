import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileCheck2,
  Globe,
  Mail,
  MessageSquarePlus,
  PackagePlus,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserPlus,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  calculateItemMarginPct,
  downloadCsv,
  formatCurrency,
  getItemStock,
  getStockHealth,
} from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type {
  CatalogItem,
  POLineItem,
  POStatus,
  SupplierContact,
  SupplierDocument,
  SupplierDocumentStatus,
  SupplierNote,
  SupplierStatus,
} from '@/types/erp';

export const Route = createFileRoute('/suppliers/$supplierId')({
  component: SupplierDetailPage,
});

interface QuickPoLineDraft {
  itemId: string;
  sku: string;
  name: string;
  quantity: number;
  unitCost: number;
}

function addDaysIso(baseIso: string, days: number): string {
  const parts = baseIso.split('-').map(Number);
  const dt = new Date(parts[0] || 2026, (parts[1] || 12) - 1, parts[2] || 13);
  dt.setDate(dt.getDate() + Math.max(1, days));
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function SupplierDetailPage() {
  const { supplierId } = Route.useParams();
  const { state, dispatch } = useWorkspace();
  const supplier = state.suppliers.find((s) => s.id === supplierId);

  const [notice, setNotice] = React.useState<string | null>(null);

  // Edit Profile Sheet state
  const [editOpen, setEditOpen] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editCode, setEditCode] = React.useState('');
  const [editCategory, setEditCategory] = React.useState('');
  const [editStatus, setEditStatus] = React.useState<SupplierStatus>('Active');
  const [editPrimaryBranch, setEditPrimaryBranch] = React.useState('BR-EWR-01');
  const [editCity, setEditCity] = React.useState('');
  const [editAddress, setEditAddress] = React.useState('');
  const [editWebsite, setEditWebsite] = React.useState('');
  const [editTaxId, setEditTaxId] = React.useState('');
  const [editContactName, setEditContactName] = React.useState('');
  const [editEmail, setEditEmail] = React.useState('');
  const [editPhone, setEditPhone] = React.useState('');
  const [editLeadTime, setEditLeadTime] = React.useState('10');
  const [editMinOrder, setEditMinOrder] = React.useState('1500');
  const [editPaymentTerms, setEditPaymentTerms] = React.useState('Net 30');
  const [editDiscountTerms, setEditDiscountTerms] = React.useState('');
  const [editIncoterms, setEditIncoterms] = React.useState('DDP — Newark Hub');
  const [editContractRenewal, setEditContractRenewal] = React.useState('2027-06-30');
  const [editOnTimeRate, setEditOnTimeRate] = React.useState('95');
  const [editFillRate, setEditFillRate] = React.useState('97');
  const [editDefectRate, setEditDefectRate] = React.useState('0.8');
  const [editRating, setEditRating] = React.useState('4.8');

  // Purchase Order tab filters
  const [poQuery, setPoQuery] = React.useState('');
  const [poStatusFilter, setPoStatusFilter] = React.useState<'All' | POStatus>('All');

  // SKU tab filters & cost editor
  const [skuQuery, setSkuQuery] = React.useState('');
  const [skuLowOnly, setSkuLowOnly] = React.useState(false);
  const [editingSku, setEditingSku] = React.useState<CatalogItem | null>(null);
  const [skuCostInput, setSkuCostInput] = React.useState('');
  const [skuReorderInput, setSkuReorderInput] = React.useState('');
  const [skuLeadInput, setSkuLeadInput] = React.useState('');

  // Quick Restock PO Sheet
  const [restockOpen, setRestockOpen] = React.useState(false);
  const [restockBranchId, setRestockBranchId] = React.useState('BR-EWR-01');
  const [restockDockBay, setRestockDockBay] = React.useState('Dock A · Bay 1');
  const [restockExpectedDate, setRestockExpectedDate] = React.useState('2026-12-22');
  const [restockPoStatus, setRestockPoStatus] = React.useState<'Draft' | 'Ordered'>('Ordered');
  const [restockNotes, setRestockNotes] = React.useState('');
  const [restockLines, setRestockLines] = React.useState<QuickPoLineDraft[]>([]);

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
  const [docExpiry, setDocExpiry] = React.useState('2027-12-31');
  const [docStatus, setDocStatus] = React.useState<SupplierDocumentStatus>('Verified');

  // Notes form
  const [noteCategory, setNoteCategory] = React.useState<SupplierNote['category']>('QBR Review');
  const [noteText, setNoteText] = React.useState('');

  React.useEffect(() => {
    if (!supplier) return;
    setEditName(supplier.name);
    setEditCode(supplier.code ?? '');
    setEditCategory(supplier.category);
    setEditStatus(supplier.status);
    setEditPrimaryBranch(supplier.primaryBranchId ?? state.branches[0]?.id ?? 'BR-EWR-01');
    setEditCity(supplier.city);
    setEditAddress(supplier.address ?? '');
    setEditWebsite(supplier.website ?? '');
    setEditTaxId(supplier.taxId ?? '');
    setEditContactName(supplier.contactName);
    setEditEmail(supplier.email);
    setEditPhone(supplier.phone);
    setEditLeadTime(String(supplier.leadTimeDays));
    setEditMinOrder(String(supplier.minOrderValue ?? 1500));
    setEditPaymentTerms(supplier.paymentTerms ?? 'Net 30');
    setEditDiscountTerms(supplier.discountTerms ?? 'Net 30');
    setEditIncoterms(supplier.incoterms ?? 'DDP — Newark Hub');
    setEditContractRenewal(supplier.contractRenewal ?? '2027-06-30');
    setEditOnTimeRate(String(supplier.onTimeRate));
    setEditFillRate(String(supplier.fillRatePct ?? 97));
    setEditDefectRate(String(supplier.defectRatePct ?? 0.8));
    setEditRating(String(supplier.rating));
    setRestockBranchId(supplier.primaryBranchId ?? state.branches[0]?.id ?? 'BR-EWR-01');
  }, [supplier, state.branches]);

  const showNotice = React.useCallback((msg: string) => {
    setNotice(msg);
    toast.success(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  if (!supplier) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Supplier {supplierId} not found</p>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          className="mt-3"
          render={<Link to="/suppliers" />}
        >
          Back to Suppliers
        </Button>
      </div>
    );
  }

  const suppliedItems = state.items.filter((i) => i.supplierId === supplier.id);
  const supplierPOs = state.purchaseOrders.filter((p) => p.supplierId === supplier.id);

  const lowStockItems = suppliedItems.filter((item) => {
    if (item.type === 'service') return false;
    const totalStock = getItemStock(item, 'ALL');
    const health = getStockHealth(
      totalStock,
      item.reorderPoint * Math.max(1, state.branches.length),
    );
    const anyBranchLow = state.branches.some(
      (b) => getStockHealth(item.stockByBranch[b.id] ?? 0, item.reorderPoint) !== 'In Stock',
    );
    return health !== 'In Stock' || anyBranchLow;
  });

  const openPOs = supplierPOs.filter((p) => p.status !== 'Received');
  const openPoExposure = openPOs.reduce(
    (sum, po) =>
      sum +
      po.items.reduce((s, l) => s + l.orderedQty * l.unitCost, 0) +
      (po.freightCost ?? 0) +
      (po.importDuties ?? 0),
    0,
  );

  const primaryBranch = state.branches.find((b) => b.id === supplier.primaryBranchId);

  const contacts: SupplierContact[] =
    supplier.contacts && supplier.contacts.length > 0
      ? supplier.contacts
      : [
          {
            id: `CNT-${supplier.id}-1`,
            name: supplier.contactName,
            role: 'Primary Account Contact',
            department: 'Account Rep',
            email: supplier.email,
            phone: supplier.phone,
            isPrimary: true,
          },
        ];

  const documents: SupplierDocument[] = supplier.documents ?? [];
  const notes: SupplierNote[] = supplier.notes ?? [];

  const supplierPoIds = new Set(supplierPOs.map((p) => p.id));
  const relatedAudit = state.auditLog.filter(
    (entry) =>
      entry.entityId === supplier.id ||
      supplierPoIds.has(entry.entityId) ||
      entry.summary.includes(supplier.id),
  );

  // Spend breakdown by receiving branch
  const spendByBranch = state.branches
    .map((branch) => {
      const branchPos = supplierPOs.filter((p) => p.branchId === branch.id);
      const total = branchPos.reduce(
        (sum, po) =>
          sum +
          po.items.reduce((s, l) => s + l.orderedQty * l.unitCost, 0) +
          (po.freightCost ?? 0) +
          (po.importDuties ?? 0),
        0,
      );
      return { branchId: branch.id, branchName: branch.name, poCount: branchPos.length, total };
    })
    .filter((b) => b.poCount > 0);
  const maxBranchSpend = Math.max(1, ...spendByBranch.map((b) => b.total));

  const filteredPOs = supplierPOs.filter((po) => {
    if (poStatusFilter !== 'All' && po.status !== poStatusFilter) return false;
    const q = poQuery.trim().toLowerCase();
    if (!q) return true;
    return `${po.id} ${po.branchId} ${po.dockBay} ${po.notes}`.toLowerCase().includes(q);
  });

  const filteredSkus = suppliedItems.filter((item) => {
    if (skuLowOnly && !lowStockItems.some((l) => l.id === item.id)) return false;
    const q = skuQuery.trim().toLowerCase();
    if (!q) return true;
    return `${item.id} ${item.sku} ${item.name} ${item.category}`.toLowerCase().includes(q);
  });

  const fillRatePct = supplier.fillRatePct ?? 96.5;
  const defectRatePct = supplier.defectRatePct ?? 0.8;
  const qaPassPct = Math.max(0, Number((100 - defectRatePct).toFixed(1)));

  const handleStatusChange = (nextStatus: SupplierStatus) => {
    if (nextStatus === supplier.status) return;
    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: { status: nextStatus },
      auditSummary: `Changed supplier ${supplier.id} status from ${supplier.status} to ${nextStatus}.`,
    });
    showNotice(`Vendor status set to ${nextStatus}.`);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const clampedOnTime = Math.max(0, Math.min(100, Number.parseFloat(editOnTimeRate) || 95));
    const clampedFill = Math.max(0, Math.min(100, Number.parseFloat(editFillRate) || 97));
    const clampedDefect = Math.max(0, Math.min(100, Number.parseFloat(editDefectRate) || 0.8));
    const clampedRating = Math.max(1, Math.min(5, Number.parseFloat(editRating) || 4.8));

    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: {
        name: editName.trim() || supplier.name,
        code: editCode.trim().toUpperCase() || supplier.code,
        category: editCategory.trim() || supplier.category,
        status: editStatus,
        primaryBranchId: editPrimaryBranch,
        city: editCity.trim() || supplier.city,
        address: editAddress.trim() || undefined,
        website: editWebsite.trim() || undefined,
        taxId: editTaxId.trim() || undefined,
        contactName: editContactName.trim() || supplier.contactName,
        email: editEmail.trim() || supplier.email,
        phone: editPhone.trim() || supplier.phone,
        leadTimeDays: Math.max(1, Number.parseInt(editLeadTime, 10) || supplier.leadTimeDays),
        minOrderValue: Math.max(0, Number.parseFloat(editMinOrder) || 0),
        paymentTerms: editPaymentTerms.trim() || 'Net 30',
        discountTerms: editDiscountTerms.trim() || undefined,
        incoterms: editIncoterms.trim() || 'DDP',
        contractRenewal: editContractRenewal.trim() || '2027-06-30',
        onTimeRate: clampedOnTime,
        fillRatePct: clampedFill,
        defectRatePct: clampedDefect,
        rating: clampedRating,
      },
      auditSummary: `Updated profile, commercial terms, and SLA benchmarks for ${supplier.name}.`,
    });
    setEditOpen(false);
    showNotice('Saved supplier profile & commercial terms.');
  };

  const openRestockSheet = (seedItems: CatalogItem[]) => {
    const baseItems = seedItems.length > 0 ? seedItems : suppliedItems.slice(0, 2);
    setRestockLines(
      baseItems.map((item) => {
        const branchStock = item.stockByBranch[restockBranchId] ?? 0;
        const suggestedQty = Math.max(25, item.reorderPoint * 2 - branchStock);
        return {
          itemId: item.id,
          sku: item.sku,
          name: item.name,
          quantity: suggestedQty,
          unitCost: item.costBasis,
        };
      }),
    );
    setRestockExpectedDate(addDaysIso('2026-12-13', supplier.leadTimeDays));
    setRestockNotes(`Restock order generated from ${supplier.name} (${supplier.id}) vendor hub.`);
    setRestockOpen(true);
  };

  const handleCreateRestockPo = (e: React.FormEvent) => {
    e.preventDefault();
    const validLines: POLineItem[] = restockLines
      .filter((l) => l.quantity > 0)
      .map((l) => ({
        itemId: l.itemId,
        sku: l.sku,
        name: l.name,
        orderedQty: Math.max(1, Math.round(l.quantity)),
        receivedQty: 0,
        unitCost: Math.max(0, l.unitCost),
      }));
    if (validLines.length === 0) return;

    const poPrefix = state.settings.prefixes?.po ?? 'PO-';
    const poId = `${poPrefix}${Math.floor(8850 + Math.random() * 900)}`;
    dispatch({
      type: 'CREATE_PO',
      po: {
        id: poId,
        supplierId: supplier.id,
        branchId: restockBranchId,
        status: restockPoStatus,
        expectedDate: restockExpectedDate,
        createdAt: '2026-12-13',
        dockBay: restockDockBay.trim() || 'Dock A · Bay 1',
        paymentTerms: supplier.paymentTerms ?? 'Net 30',
        incoterms: supplier.incoterms ?? 'DDP',
        freightCost: 140,
        importDuties: 0,
        notes: restockNotes.trim() || `Vendor restock PO for ${supplier.name}`,
        items: validLines,
      },
    });
    setRestockOpen(false);
    showNotice(`Created ${restockPoStatus} purchase order ${poId}.`);
  };

  const openSkuCostEditor = (item: CatalogItem) => {
    setEditingSku(item);
    setSkuCostInput(String(item.costBasis));
    setSkuReorderInput(String(item.reorderPoint));
    setSkuLeadInput(String(item.leadTimeDays ?? supplier.leadTimeDays));
  };

  const handleSaveSkuCost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSku) return;
    const costBasis = Math.max(0.01, Number.parseFloat(skuCostInput) || editingSku.costBasis);
    const reorderPoint = Math.max(0, Number.parseInt(skuReorderInput, 10) || 0);
    const leadTimeDays = Math.max(1, Number.parseInt(skuLeadInput, 10) || supplier.leadTimeDays);
    dispatch({
      type: 'UPDATE_ITEM',
      itemId: editingSku.id,
      patch: { costBasis, reorderPoint, leadTimeDays },
    });
    showNotice(`Updated cost basis and reorder point for ${editingSku.sku}.`);
    setEditingSku(null);
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cntName.trim() || !cntEmail.trim()) return;
    const nextContact: SupplierContact = {
      id: `CNT-${Date.now()}`,
      name: cntName.trim(),
      role: cntRole.trim() || cntDept,
      department: cntDept,
      email: cntEmail.trim(),
      phone: cntPhone.trim() || '+1 (800) 555-0100',
      isPrimary: contacts.length === 0,
    };
    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: { contacts: [...contacts, nextContact] },
      auditSummary: `Added vendor contact ${nextContact.name} (${nextContact.department}) to ${supplier.id}.`,
    });
    setContactOpen(false);
    setCntName('');
    setCntRole('');
    setCntEmail('');
    setCntPhone('');
    showNotice(`Added contact ${nextContact.name}.`);
  };

  const handleSetPrimaryContact = (contact: SupplierContact) => {
    const updatedContacts = contacts.map((c) => ({
      ...c,
      isPrimary: c.id === contact.id,
    }));
    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: {
        contacts: updatedContacts,
        contactName: contact.name,
        email: contact.email,
        phone: contact.phone,
      },
      auditSummary: `Set ${contact.name} as primary account representative for ${supplier.id}.`,
    });
    showNotice(`${contact.name} set as primary contact.`);
  };

  const handleDeleteContact = (contactId: string) => {
    if (contacts.length <= 1) return;
    const remaining = contacts.filter((c) => c.id !== contactId);
    const primaryStillExists = remaining.some((c) => c.isPrimary);
    const normalized = primaryStillExists
      ? remaining
      : remaining.map((c, idx) => (idx === 0 ? { ...c, isPrimary: true } : c));
    const primary = normalized.find((c) => c.isPrimary) ?? normalized[0];
    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: {
        contacts: normalized,
        contactName: primary.name,
        email: primary.email,
        phone: primary.phone,
      },
      auditSummary: `Removed vendor contact from ${supplier.id}.`,
    });
    showNotice('Contact removed.');
  };

  const handleAddDocument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    const nextDoc: SupplierDocument = {
      id: `DOC-${Date.now()}`,
      title: docTitle.trim(),
      category: docCategory,
      referenceCode:
        docCode.trim().toUpperCase() || `REF-${Math.floor(1000 + Math.random() * 8999)}`,
      expiresAt: docExpiry,
      status: docStatus,
    };
    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: { documents: [nextDoc, ...documents] },
      auditSummary: `Uploaded compliance record "${nextDoc.title}" (${nextDoc.referenceCode}) for ${supplier.id}.`,
    });
    setDocOpen(false);
    setDocTitle('');
    setDocCode('');
    showNotice(`Added compliance document ${nextDoc.referenceCode}.`);
  };

  const handleDocStatusChange = (docId: string, nextStatus: SupplierDocumentStatus) => {
    const updated = documents.map((d) => (d.id === docId ? { ...d, status: nextStatus } : d));
    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: { documents: updated },
      auditSummary: `Updated compliance document status to ${nextStatus} for ${supplier.id}.`,
    });
  };

  const handleDeleteDocument = (docId: string) => {
    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: { documents: documents.filter((d) => d.id !== docId) },
      auditSummary: `Removed compliance document from ${supplier.id}.`,
    });
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    const nextNote: SupplierNote = {
      id: `NTE-${Date.now()}`,
      author: 'Alex Morgan',
      category: noteCategory,
      timestamp: 'Dec 13, 2026',
      text: noteText.trim(),
    };
    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: { notes: [nextNote, ...notes] },
      auditSummary: `Logged ${noteCategory} vendor note for ${supplier.id}.`,
    });
    setNoteText('');
    showNotice('Vendor note logged.');
  };

  const handleDeleteNote = (noteId: string) => {
    dispatch({
      type: 'UPDATE_SUPPLIER',
      supplierId: supplier.id,
      patch: { notes: notes.filter((n) => n.id !== noteId) },
      auditSummary: `Deleted vendor note from ${supplier.id}.`,
    });
  };

  const handleExportSupplierCsv = () => {
    downloadCsv(
      `scace-supplier-${supplier.id.toLowerCase()}.csv`,
      ['Type', 'Reference', 'Branch / SKU', 'Detail', 'Amount / Stock', 'Status / Date'],
      [
        [
          'Vendor',
          supplier.id,
          supplier.primaryBranchId ?? 'ALL',
          `${supplier.name} (${supplier.paymentTerms ?? 'Net 30'})`,
          supplier.ytdSpend ?? 0,
          supplier.status,
        ],
        ...supplierPOs.map((po) => [
          'Purchase Order',
          po.id,
          po.branchId,
          po.dockBay,
          po.items.reduce((s, l) => s + l.orderedQty * l.unitCost, 0) +
            (po.freightCost ?? 0) +
            (po.importDuties ?? 0),
          `${po.status} (${po.expectedDate})`,
        ]),
        ...suppliedItems.map((item) => [
          'Catalog SKU',
          item.id,
          item.sku,
          item.name,
          getItemStock(item, 'ALL'),
          `Cost $${item.costBasis} · Retail $${item.unitPrice}`,
        ]),
      ],
    );
    toast.success(`Exported ${supplier.name} ledger to CSV`);
  };

  const restockTotal = restockLines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0) + 140;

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
                {supplier.id}
                {supplier.code ? ` · ${supplier.code}` : ''}
              </span>
              <StatusBadge label={supplier.status} />
              {primaryBranch && (
                <Link
                  to="/branches/$branchId"
                  params={{ branchId: primaryBranch.id }}
                  className="text-[11px] font-mono text-primary hover:underline flex items-center gap-1"
                >
                  <Building2 className="size-3" />
                  <span>Hub: {primaryBranch.id}</span>
                </Link>
              )}
            </div>
            <h2 className="font-headline text-2xl font-bold tracking-tight mt-0.5">
              {supplier.name}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>{supplier.category}</span>
              <span aria-hidden="true">·</span>
              <span>{supplier.city}</span>
              {supplier.taxId ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{supplier.taxId}</span>
                </>
              ) : null}
              <span aria-hidden="true">·</span>
              <span className="font-mono">Renewal {supplier.contractRenewal ?? '2027-06-30'}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={supplier.status}
            onValueChange={(v) => v && handleStatusChange(v as SupplierStatus)}
          >
            <SelectTrigger
              aria-label="Vendor status"
              className="h-8 w-36 rounded-[4px] text-xs bg-card"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Active">Active</SelectItem>
              <SelectItem value="Pending Review">Pending Review</SelectItem>
              <SelectItem value="Blocked">Blocked</SelectItem>
            </SelectContent>
          </Select>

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
            onClick={() => setEditOpen(true)}
          >
            <Edit3 className="size-3.5" />
            <span>Edit Profile</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={suppliedItems.length === 0 || supplier.status === 'Blocked'}
            onClick={() =>
              openRestockSheet(lowStockItems.length > 0 ? lowStockItems : suppliedItems)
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
          <span className="text-xs text-muted-foreground">Avg Lead Time & MOQ</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {supplier.leadTimeDays} days
          </p>
          <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
            {supplier.paymentTerms ?? 'Net 30'} · MOQ{' '}
            {formatCurrency(supplier.minOrderValue ?? 1500, state.settings.currency)}
          </span>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">On-Time SLA & Fill Rate</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-success-fg mt-1">
            {supplier.onTimeRate}%
          </p>
          <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
            Fill {fillRatePct}% · Defect {defectRatePct}% · Rating {supplier.rating}/5.0
          </span>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">YTD Spend & Open Exposure</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(supplier.ytdSpend ?? 0, state.settings.currency)}
          </p>
          <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
            {openPOs.length} open POs · {formatCurrency(openPoExposure, state.settings.currency)}
          </span>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Supplied Catalog SKUs</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {suppliedItems.length}
          </p>
          <span className="text-[11px] text-muted-foreground truncate block">
            {lowStockItems.length > 0
              ? `${lowStockItems.length} below branch reorder point`
              : `${supplier.contactName} · ${supplier.city}`}
          </span>
        </article>
      </section>

      {/* Low Stock Restock Alert Strip */}
      {lowStockItems.length > 0 && supplier.status !== 'Blocked' && (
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
              <span>Purchase Orders</span>
              <TabBadge>{supplierPOs.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="skus">
              <span>Supplied SKUs</span>
              <TabBadge>{suppliedItems.length}</TabBadge>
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
              <TabBadge>{notes.length + relatedAudit.length}</TabBadge>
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
                        Measured across receiving manifests and QA putaway checks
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
                        <span className="font-mono font-semibold tabular-nums">{fillRatePct}%</span>
                      </div>
                      <Progress value={fillRatePct} className="h-1.5" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          QA Inspection Pass Rate ({defectRatePct}% defect)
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
                      {supplierPOs.length} total POs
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
                              {row.branchId} — {row.branchName}
                            </Link>
                            <span className="font-mono tabular-nums text-foreground">
                              {formatCurrency(row.total, state.settings.currency)} ({row.poCount} PO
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
                      className="rounded-[4px] gap-1"
                      onClick={() => setEditOpen(true)}
                    >
                      <Edit3 className="size-3" />
                      <span>Edit</span>
                    </Button>
                  </div>

                  <dl className="divide-y divide-border text-xs">
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Payment & Discount</dt>
                      <dd className="font-mono font-semibold">
                        {supplier.paymentTerms ?? 'Net 30'}
                        {supplier.discountTerms && supplier.discountTerms !== supplier.paymentTerms
                          ? ` (${supplier.discountTerms})`
                          : ''}
                      </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Incoterms</dt>
                      <dd className="font-semibold text-right">
                        {supplier.incoterms ?? 'DDP — Newark Hub'}
                      </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Minimum Order Value</dt>
                      <dd className="font-mono font-semibold tabular-nums">
                        {formatCurrency(supplier.minOrderValue ?? 1500, state.settings.currency)}
                      </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Tax Registration</dt>
                      <dd className="font-mono">{supplier.taxId ?? 'On File'}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Contract Renewal</dt>
                      <dd className="font-mono font-semibold">
                        {supplier.contractRenewal ?? '2027-06-30'}
                      </dd>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-2">
                      <dt className="text-muted-foreground shrink-0">Facility Address</dt>
                      <dd className="text-right text-foreground">
                        {supplier.address ?? supplier.city}
                      </dd>
                    </div>
                    {supplier.website && (
                      <div className="py-2 flex items-center justify-between gap-2">
                        <dt className="text-muted-foreground">Vendor Portal</dt>
                        <dd className="font-mono text-primary flex items-center gap-1 truncate">
                          <Globe className="size-3 shrink-0" />
                          <span className="truncate">
                            {supplier.website.replace(/^https?:\/\//, '')}
                          </span>
                        </dd>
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
                      <span>{supplier.email}</span>
                    </span>
                    <span className="flex items-center gap-1.5 font-mono">
                      <Phone className="size-3.5" />
                      <span>{supplier.phone}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* 2. Purchase Orders */}
          <TabsContent value="orders">
            <div className="p-3.5 border-b border-border bg-surface-subtle/50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={poQuery}
                    onChange={(e) => setPoQuery(e.target.value)}
                    placeholder="Search PO ID, branch, dock..."
                    className="pl-8 h-8 text-xs rounded-[4px] bg-card"
                  />
                </div>
                <Select
                  value={poStatusFilter}
                  onValueChange={(v) => v && setPoStatusFilter(v as 'All' | POStatus)}
                >
                  <SelectTrigger
                    aria-label="Filter PO status"
                    className="h-8 w-36 rounded-[4px] text-xs bg-card"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Statuses</SelectItem>
                    <SelectItem value="Draft">Draft</SelectItem>
                    <SelectItem value="Ordered">Ordered</SelectItem>
                    <SelectItem value="Partial">Partial</SelectItem>
                    <SelectItem value="Received">Received</SelectItem>
                    <SelectItem value="QA Hold">QA Hold</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                size="xs"
                className="h-8 rounded-[4px] text-xs gap-1.5"
                disabled={suppliedItems.length === 0 || supplier.status === 'Blocked'}
                onClick={() =>
                  openRestockSheet(lowStockItems.length > 0 ? lowStockItems : suppliedItems)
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
                  <TableHead className="text-[11px] uppercase">Branch</TableHead>
                  <TableHead className="text-[11px] uppercase">Dock Bay</TableHead>
                  <TableHead className="text-[11px] uppercase">Expected</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Received / Ord</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Landed Value</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPOs.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No purchase orders match the selected filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredPOs.map((po) => {
                    const merchVal = po.items.reduce((s, l) => s + l.orderedQty * l.unitCost, 0);
                    const totalLanded = merchVal + (po.freightCost ?? 0) + (po.importDuties ?? 0);
                    const orderedQty = po.items.reduce((s, l) => s + l.orderedQty, 0);
                    const receivedQty = po.items.reduce((s, l) => s + l.receivedQty, 0);
                    return (
                      <TableRow key={po.id}>
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/purchase-orders/$poId"
                            params={{ poId: po.id }}
                            className="text-primary font-semibold hover:underline"
                          >
                            {po.id}
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/branches/$branchId"
                            params={{ branchId: po.branchId }}
                            className="hover:text-primary hover:underline"
                          >
                            {po.branchId}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {po.dockBay}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {po.expectedDate}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {receivedQty} / {orderedQty}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                          {formatCurrency(totalLanded, state.settings.currency)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={po.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          {po.status === 'Draft' ? (
                            <Button
                              variant="outline"
                              size="xs"
                              className="rounded-[4px] text-[11px]"
                              onClick={() => {
                                dispatch({
                                  type: 'UPDATE_PO',
                                  poId: po.id,
                                  patch: { status: 'Ordered' },
                                });
                                showNotice(`Confirmed ${po.id} as Ordered.`);
                              }}
                            >
                              Issue PO
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="xs"
                              nativeButton={false}
                              className="rounded-[4px] text-[11px]"
                              render={<Link to="/purchase-orders/$poId" params={{ poId: po.id }} />}
                            >
                              {po.status === 'Received' ? 'View GRN' : 'Receive'}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TabsContent>

          {/* 3. Supplied SKUs */}
          <TabsContent value="skus">
            <div className="p-3.5 border-b border-border bg-surface-subtle/50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={skuQuery}
                    onChange={(e) => setSkuQuery(e.target.value)}
                    placeholder="Search SKU code, item name..."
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
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {filteredSkus.length} SKUs
              </span>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Item / SKU</TableHead>
                  <TableHead className="text-[11px] uppercase">Name</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Stock</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Reorder Pt</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Cost Basis</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Retail</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Margin</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSkus.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No supplied SKUs match the active filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredSkus.map((item) => {
                    const totalStock = getItemStock(item, 'ALL');
                    const margin = calculateItemMarginPct(item.costBasis, item.unitPrice);
                    const isLow = lowStockItems.some((l) => l.id === item.id);
                    return (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/items/$itemId"
                            params={{ itemId: item.id }}
                            className="text-primary font-semibold hover:underline block"
                          >
                            {item.id}
                          </Link>
                          <span className="text-[10px] text-muted-foreground">{item.sku}</span>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-medium block">{item.name}</span>
                          <span className="text-[11px] text-muted-foreground">{item.category}</span>
                        </TableCell>
                        <TableCell
                          className={cn(
                            'text-right font-mono text-xs font-semibold tabular-nums',
                            isLow ? 'text-status-warning-fg' : 'text-foreground',
                          )}
                        >
                          {totalStock} {item.unit}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                          {item.reorderPoint}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {formatCurrency(item.costBasis, state.settings.currency)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {formatCurrency(item.unitPrice, state.settings.currency)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-status-success-fg">
                          {margin}%
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={item.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              className="rounded-[4px] text-[11px]"
                              onClick={() => openSkuCostEditor(item)}
                            >
                              Edit Cost
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              disabled={supplier.status === 'Blocked'}
                              className="rounded-[4px] text-[11px]"
                              onClick={() => openRestockSheet([item])}
                            >
                              Restock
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
                        <span className="truncate">{contact.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono">
                        <Phone className="size-3 shrink-0" />
                        <span>{contact.phone}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                    {!contact.isPrimary ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="rounded-[4px] text-[11px]"
                        onClick={() => handleSetPrimaryContact(contact)}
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
                        aria-label={`Remove contact ${contact.name}`}
                        className="size-7 p-0 text-muted-foreground hover:text-destructive"
                        onClick={() => handleDeleteContact(contact.id)}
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
                        {doc.expiresAt}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={doc.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Select
                            value={doc.status}
                            onValueChange={(v) =>
                              v && handleDocStatusChange(doc.id, v as SupplierDocumentStatus)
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
                            aria-label={`Delete ${doc.title}`}
                            className="size-7 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => handleDeleteDocument(doc.id)}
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
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Record SLA review notes, freight negotiations, or quality observations..."
                    className="rounded-[4px] text-xs bg-card"
                  />
                  <div className="flex justify-end">
                    <Button type="submit" size="xs" className="h-7 rounded-[4px] gap-1 text-xs">
                      <MessageSquarePlus className="size-3" />
                      <span>Save Vendor Note</span>
                    </Button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {notes.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-border rounded-[6px]">
                      No vendor notes recorded yet.
                    </p>
                  ) : (
                    notes.map((n) => (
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
                            aria-label="Delete note"
                            className="size-6 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => handleDeleteNote(n.id)}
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

              {/* Filtered Workspace Audit Trail */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Supplier Audit Activity</h3>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {relatedAudit.length} events
                  </span>
                </div>
                <div className="border border-border rounded-[6px] divide-y divide-border overflow-hidden">
                  {relatedAudit.length === 0 ? (
                    <p className="text-xs text-muted-foreground p-6 text-center">
                      No audit events recorded for {supplier.id} yet.
                    </p>
                  ) : (
                    relatedAudit.slice(0, 12).map((entry) => (
                      <div key={entry.id} className="p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-foreground">
                            {entry.action} · {entry.entityId}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                            {entry.timestamp}
                          </span>
                        </div>
                        <p className="text-muted-foreground">{entry.summary}</p>
                        <p className="text-[10px] text-muted-foreground font-mono">
                          {entry.actor} ({entry.actorRole}) · Branch {entry.branchId}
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
              Update commercial terms, receiving hub, and SLA benchmarks for {supplier.name}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-3.5 px-4 py-2">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-code" className="text-xs">
                  Vendor Code
                </Label>
                <Input
                  id="sup-edit-code"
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
                  onValueChange={(v) => v && setEditStatus(v as SupplierStatus)}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Pending Review">Pending Review</SelectItem>
                    <SelectItem value="Blocked">Blocked</SelectItem>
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
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {state.branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.id} — {b.name}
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-city" className="text-xs">
                  Origin City
                </Label>
                <Input
                  id="sup-edit-city"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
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
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-edit-addr" className="text-xs">
                Facility Address
              </Label>
              <Input
                id="sup-edit-addr"
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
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

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-lead" className="text-xs">
                  Lead Time (d)
                </Label>
                <Input
                  id="sup-edit-lead"
                  type="number"
                  min={1}
                  value={editLeadTime}
                  onChange={(e) => setEditLeadTime(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-edit-moq" className="text-xs">
                  MOQ Spend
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
                  Payment Terms
                </Label>
                <Input
                  id="sup-edit-terms"
                  value={editPaymentTerms}
                  onChange={(e) => setEditPaymentTerms(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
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

            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Changes</Button>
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
              Issue or draft a replenishment PO directly to {supplier.name} ({supplier.id}).
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCreateRestockPo} className="flex flex-col gap-3.5 px-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Receiving Branch</Label>
                <Select value={restockBranchId} onValueChange={(v) => v && setRestockBranchId(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {state.branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.id} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="restock-dock" className="text-xs">
                  Dock Bay
                </Label>
                <Input
                  id="restock-dock"
                  value={restockDockBay}
                  onChange={(e) => setRestockDockBay(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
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
                  value={restockPoStatus}
                  onValueChange={(v) => v && setRestockPoStatus(v as 'Draft' | 'Ordered')}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Ordered">Issue Immediately (Ordered)</SelectItem>
                    <SelectItem value="Draft">Save as Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Restock Line Items</Label>
              <div className="border border-border rounded-[4px] divide-y divide-border">
                {restockLines.map((line, idx) => (
                  <div key={line.itemId} className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate">{line.name}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {line.sku} · {formatCurrency(line.unitCost, state.settings.currency)}/unit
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
                ))}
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
              <span className="text-muted-foreground">
                Estimated Landed PO Value (incl. $140 freight)
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(restockTotal, state.settings.currency)}
              </span>
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setRestockOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                {restockPoStatus === 'Draft' ? 'Save Draft PO' : 'Issue Purchase Order'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Edit SKU Cost & Reorder Point Sheet */}
      <Sheet open={Boolean(editingSku)} onOpenChange={(open) => !open && setEditingSku(null)}>
        <SheetContent className="sm:max-w-sm">
          <SheetHeader>
            <SheetTitle className="font-headline">Update Vendor SKU Terms</SheetTitle>
            <SheetDescription>
              {editingSku ? `${editingSku.sku} — ${editingSku.name}` : ''}
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSaveSkuCost} className="flex flex-col gap-3.5 px-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="sku-cost-input" className="text-xs">
                Unit Cost Basis ({state.settings.currency})
              </Label>
              <Input
                id="sku-cost-input"
                type="number"
                step="0.01"
                min={0.01}
                value={skuCostInput}
                onChange={(e) => setSkuCostInput(e.target.value)}
                className="h-9 rounded-[4px] font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sku-reorder-input" className="text-xs">
                Branch Reorder Point
              </Label>
              <Input
                id="sku-reorder-input"
                type="number"
                min={0}
                value={skuReorderInput}
                onChange={(e) => setSkuReorderInput(e.target.value)}
                className="h-9 rounded-[4px] font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sku-lead-input" className="text-xs">
                SKU Lead Time (Days)
              </Label>
              <Input
                id="sku-lead-input"
                type="number"
                min={1}
                value={skuLeadInput}
                onChange={(e) => setSkuLeadInput(e.target.value)}
                className="h-9 rounded-[4px] font-mono text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingSku(null)}>
                Cancel
              </Button>
              <Button type="submit">Update SKU</Button>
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
              <Button type="button" variant="outline" onClick={() => setContactOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Contact</Button>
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
              <Button type="button" variant="outline" onClick={() => setDocOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Document</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
