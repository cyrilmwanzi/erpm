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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  Archive,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { downloadCsv, formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import {
  type ApiSupplierStatus,
  archiveSupplierRecord,
  createSupplierRecord,
  fetchSuppliersDirectoryData,
  getApiErrorMessage,
  restoreSupplierRecord,
  type SupplierListSummaryRow,
} from '@/lib/suppliers-api';
import type { Branch } from '@/types/erp';

export const Route = createFileRoute('/suppliers/')({
  component: SuppliersPage,
});

export function SuppliersPage() {
  const { session, organization } = useAuth();
  const { state } = useWorkspace();
  const fallbackCurrency = state.settings.currency || 'USD';

  const [suppliers, setSuppliers] = React.useState<SupplierListSummaryRow[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [defaultCurrency, setDefaultCurrency] = React.useState<string>(fallbackCurrency);
  const [totalOpenPoCount, setTotalOpenPoCount] = React.useState(0);
  const [totalOpenApBalance, setTotalOpenApBalance] = React.useState(0);
  const [totalYtdSpend, setTotalYtdSpend] = React.useState(0);

  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [mutatingId, setMutatingId] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | ApiSupplierStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = React.useState('All');

  // Onboard Supplier Sheet state
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [status, setStatus] = React.useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [category, setCategory] = React.useState('General Supplier');
  const [contactName, setContactName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [website, setWebsite] = React.useState('');
  const [taxId, setTaxId] = React.useState('');
  const [paymentTermsDays, setPaymentTermsDays] = React.useState('30');
  const [currency, setCurrency] = React.useState<string>(fallbackCurrency);
  const [leadTimeDays, setLeadTimeDays] = React.useState('7');
  const [addressLine1, setAddressLine1] = React.useState('');
  const [city, setCity] = React.useState('');
  const [stateCode, setStateCode] = React.useState('');
  const [postalCode, setPostalCode] = React.useState('');
  const [country, setCountry] = React.useState('');
  const [incoterms, setIncoterms] = React.useState('');
  const [primaryBranchId, setPrimaryBranchId] = React.useState('NONE');
  const [notes, setNotes] = React.useState('');

  const loadSuppliers = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSuppliersDirectoryData(session);
      setSuppliers(data.suppliers);
      setBranches(data.branches);
      setDefaultCurrency(data.defaultCurrency || fallbackCurrency);
      setCurrency((cur) => cur || data.defaultCurrency || fallbackCurrency);
      setTotalOpenPoCount(data.totalOpenPoCount);
      setTotalOpenApBalance(data.totalOpenApBalance);
      setTotalYtdSpend(data.totalYtdSpend);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load suppliers from Scace API.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, fallbackCurrency]);

  React.useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  const categories = React.useMemo(
    () => ['All', ...Array.from(new Set(suppliers.map((s) => s.category).filter(Boolean)))],
    [suppliers],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (statusFilter !== 'ALL' && s.apiStatus !== statusFilter) return false;
      if (categoryFilter !== 'All' && s.category !== categoryFilter) return false;
      if (!q) return true;
      return `${s.id} ${s.code} ${s.name} ${s.category} ${s.city} ${s.country} ${s.contactName} ${s.email}`
        .toLowerCase()
        .includes(q);
    });
  }, [suppliers, statusFilter, categoryFilter, query]);

  const activeVendors = suppliers.filter((s) => s.apiStatus === 'ACTIVE').length;
  const avgLeadTime =
    suppliers.length > 0
      ? Math.round(suppliers.reduce((sum, s) => sum + s.leadTimeDays, 0) / suppliers.length)
      : 0;

  const resetCreateForm = () => {
    setCode('');
    setName('');
    setStatus('ACTIVE');
    setCategory('General Supplier');
    setContactName('');
    setEmail('');
    setPhone('');
    setWebsite('');
    setTaxId('');
    setPaymentTermsDays('30');
    setCurrency(defaultCurrency || fallbackCurrency);
    setLeadTimeDays('7');
    setAddressLine1('');
    setCity('');
    setStateCode('');
    setPostalCode('');
    setCountry('');
    setIncoterms('');
    setPrimaryBranchId('NONE');
    setNotes('');
    setCreateError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setCreateError('Supplier name is required.');
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const created = await createSupplierRecord(session, {
        code: code.trim() || undefined,
        name: name.trim(),
        status,
        category: category.trim() || undefined,
        contactName: contactName.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        website: website.trim() || undefined,
        taxId: taxId.trim() || undefined,
        paymentTermsDays: Number.parseInt(paymentTermsDays, 10),
        currency: currency.trim().toUpperCase() || undefined,
        leadTimeDays: Number.parseInt(leadTimeDays, 10),
        addressLine1: addressLine1.trim() || undefined,
        city: city.trim() || undefined,
        state: stateCode.trim() || undefined,
        postalCode: postalCode.trim() || undefined,
        country: country.trim() || undefined,
        incoterms: incoterms.trim() || undefined,
        primaryBranchId: primaryBranchId !== 'NONE' ? primaryBranchId : undefined,
        notes: notes.trim() || undefined,
      });

      toast.success(`Supplier ${created.name} (${created.code}) created.`);
      setSheetOpen(false);
      resetCreateForm();
      await loadSuppliers();
    } catch (err) {
      const message = getApiErrorMessage(err, 'Failed to create supplier.');
      setCreateError(message);
      toast.error(message);
    } finally {
      setCreating(false);
    }
  };

  const handleArchive = async (sup: SupplierListSummaryRow) => {
    setMutatingId(sup.id);
    try {
      await archiveSupplierRecord(session, sup.id, 'Archived from suppliers directory');
      toast.success(`${sup.name} (${sup.code}) archived.`);
      await loadSuppliers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to archive ${sup.name}.`));
    } finally {
      setMutatingId(null);
    }
  };

  const handleRestore = async (sup: SupplierListSummaryRow) => {
    setMutatingId(sup.id);
    try {
      await restoreSupplierRecord(session, sup.id, 'ACTIVE', 'Restored from suppliers directory');
      toast.success(`${sup.name} (${sup.code}) restored to Active.`);
      await loadSuppliers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to restore ${sup.name}.`));
    } finally {
      setMutatingId(null);
    }
  };

  if (loading && suppliers.length === 0) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-12 flex flex-col items-center justify-center gap-3">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground">Loading suppliers from Scace API...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Suppliers & Vendors</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manufacturing partners, payment terms, lead times, purchase orders, and AP spend
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={loading}
            onClick={() => void loadSuppliers()}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={filtered.length === 0}
            onClick={() =>
              downloadCsv(
                'scace-suppliers.csv',
                [
                  'ID',
                  'Code',
                  'Name',
                  'Category',
                  'Contact',
                  'Email',
                  'Phone',
                  'City',
                  'Country',
                  'Terms',
                  'Currency',
                  'Lead Time (d)',
                  'PO Count',
                  'Open POs',
                  'YTD Spend',
                  'Status',
                ],
                filtered.map((s) => [
                  s.id,
                  s.code,
                  s.name,
                  s.category,
                  s.contactName,
                  s.email,
                  s.phone,
                  s.city,
                  s.country,
                  s.paymentTerms,
                  s.currency,
                  s.leadTimeDays,
                  s.poCount,
                  s.openPoCount,
                  s.ytdSpend,
                  s.status,
                ]),
              )
            }
          >
            <Download className="size-3.5" />
            <span>Export CSV</span>
          </Button>
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={!organization?.id}
            onClick={() => {
              resetCreateForm();
              setSheetOpen(true);
            }}
          >
            <Plus className="size-3.5" />
            <span>Add Supplier</span>
          </Button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[6px] border border-status-error/40 bg-status-error-bg/50 text-status-error-fg text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button
            variant="outline"
            size="xs"
            className="rounded-[4px] bg-card"
            onClick={() => void loadSuppliers()}
          >
            Retry
          </Button>
        </div>
      )}

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Active Vendors</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{activeVendors}</span>
          <span className="text-[11px] text-muted-foreground">
            {suppliers.length} total registered partners
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Avg. Lead Time</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{avgLeadTime} days</span>
          <span className="text-[11px] text-muted-foreground">Configured vendor lead time</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Open Purchase Orders</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-info-fg">
            {totalOpenPoCount}
          </span>
          <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
            Open AP {formatCurrency(totalOpenApBalance, defaultCurrency)}
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Procurement Spend</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {formatCurrency(totalYtdSpend, defaultCurrency)}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Billed & committed purchase volume
          </span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as 'ALL' | ApiSupplierStatus)}
          className="w-full gap-0"
        >
          <TabsList variant="line" className="px-4 bg-card">
            {(
              [
                { value: 'ALL', label: 'All' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
                { value: 'ARCHIVED', label: 'Archived' },
              ] as const
            ).map((tab) => {
              const count =
                tab.value === 'ALL'
                  ? suppliers.length
                  : suppliers.filter((s) => s.apiStatus === tab.value).length;
              return (
                <TabsTrigger key={tab.value} value={tab.value}>
                  <span>{tab.label}</span>
                  <TabBadge>{count}</TabBadge>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <div className="p-3.5 border-b border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search vendor code, name, email, city..."
                className="pl-8 h-8 text-xs rounded-[4px] bg-card"
              />
            </div>

            <Select value={categoryFilter} onValueChange={(v) => v && setCategoryFilter(v)}>
              <SelectTrigger
                aria-label="Filter by category"
                className="h-8 w-48 rounded-[4px] text-xs bg-card"
              >
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c === 'All' ? 'All Categories' : c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {filtered.length} vendor{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Vendor Code</TableHead>
              <TableHead className="text-[11px] uppercase">Supplier Name</TableHead>
              <TableHead className="text-[11px] uppercase">Category</TableHead>
              <TableHead className="text-[11px] uppercase">Primary Contact</TableHead>
              <TableHead className="text-[11px] uppercase">Terms</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Lead Time</TableHead>
              <TableHead className="text-[11px] uppercase text-right">POs</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Spend</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="py-10 text-center text-xs text-muted-foreground">
                  {suppliers.length === 0
                    ? 'No suppliers registered yet. Click "Add Supplier" to onboard your first vendor.'
                    : 'No suppliers match the selected filter.'}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((sup) => {
                const locationText = [sup.city, sup.country].filter(Boolean).join(', ') || '—';
                const isMutating = mutatingId === sup.id;
                return (
                  <TableRow key={sup.id}>
                    <TableCell className="font-mono text-xs">
                      <Link
                        to="/suppliers/$supplierId"
                        params={{ supplierId: sup.id }}
                        className="text-primary font-semibold hover:underline block"
                      >
                        {sup.code}
                      </Link>
                      <span className="text-[10px] text-muted-foreground">
                        {sup.id.slice(0, 8)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Link
                        to="/suppliers/$supplierId"
                        params={{ supplierId: sup.id }}
                        className="text-xs font-semibold hover:text-primary"
                      >
                        {sup.name}
                      </Link>
                      <div className="text-[11px] text-muted-foreground">{locationText}</div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{sup.category}</TableCell>
                    <TableCell className="text-xs">
                      <div>{sup.contactName}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {sup.email || sup.phone || 'No email on file'}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {sup.paymentTerms} · {sup.currency}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {sup.leadTimeDays}d
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      <span>{sup.poCount}</span>
                      {sup.openPoCount > 0 ? (
                        <span className="block text-[10px] text-status-info-fg">
                          {sup.openPoCount} open
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatCurrency(sup.ytdSpend, sup.currency)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={sup.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="xs"
                          nativeButton={false}
                          className="rounded-[4px] text-[11px]"
                          render={
                            <Link to="/suppliers/$supplierId" params={{ supplierId: sup.id }} />
                          }
                        >
                          Manage
                        </Button>
                        {sup.apiStatus === 'ARCHIVED' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={isMutating}
                            aria-label={`Restore ${sup.name}`}
                            className="rounded-[4px] text-[11px] gap-1"
                            onClick={() => void handleRestore(sup)}
                          >
                            <RotateCcw className="size-3" />
                            <span>Restore</span>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={isMutating}
                            aria-label={`Archive ${sup.name}`}
                            className="size-7 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => void handleArchive(sup)}
                          >
                            <Archive className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </section>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Onboard Supplier</SheetTitle>
            <SheetDescription>
              Register a new vendor with Scace procurement, SLA lead times, and payment terms.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCreate} className="flex flex-col gap-3.5 px-4 py-2">
            {createError && (
              <div
                role="alert"
                className="px-3 py-2 rounded-[4px] border border-status-error/40 bg-status-error-bg/50 text-status-error-fg text-xs"
              >
                {createError}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-code" className="text-xs">
                  Vendor Code
                </Label>
                <Input
                  id="sup-create-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="KYT-DY"
                  className="h-9 rounded-[4px] font-mono text-xs uppercase"
                />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label htmlFor="sup-create-name" className="text-xs">
                  Supplier Name *
                </Label>
                <Input
                  id="sup-create-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kyoto Dye Works"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-category" className="text-xs">
                  Category
                </Label>
                <Input
                  id="sup-create-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Apparel & Knitwear"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Initial Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => v && setStatus(v as 'ACTIVE' | 'INACTIVE')}
                >
                  <SelectTrigger
                    aria-label="Initial supplier status"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue>
                      {
                        ({ ACTIVE: 'Active', INACTIVE: 'Inactive' } as Record<string, string>)[
                          status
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
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-contact" className="text-xs">
                  Primary Contact Name
                </Label>
                <Input
                  id="sup-create-contact"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Operations Desk"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-tax" className="text-xs">
                  Tax ID / EIN / VAT
                </Label>
                <Input
                  id="sup-create-tax"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder="US-94-1234567"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-email" className="text-xs">
                  Procurement Email
                </Label>
                <Input
                  id="sup-create-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="orders@vendor.co"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-phone" className="text-xs">
                  Phone
                </Label>
                <Input
                  id="sup-create-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (212) 555-0190"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-terms" className="text-xs">
                  Terms (Days)
                </Label>
                <Input
                  id="sup-create-terms"
                  type="number"
                  min={0}
                  max={365}
                  value={paymentTermsDays}
                  onChange={(e) => setPaymentTermsDays(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-lead" className="text-xs">
                  Lead Time (Days)
                </Label>
                <Input
                  id="sup-create-lead"
                  type="number"
                  min={0}
                  max={365}
                  value={leadTimeDays}
                  onChange={(e) => setLeadTimeDays(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-currency" className="text-xs">
                  Currency
                </Label>
                <Input
                  id="sup-create-currency"
                  maxLength={3}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  placeholder={defaultCurrency || 'KES'}
                  className="h-9 rounded-[4px] font-mono text-xs uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-incoterms" className="text-xs">
                  Incoterms
                </Label>
                <Input
                  id="sup-create-incoterms"
                  value={incoterms}
                  onChange={(e) => setIncoterms(e.target.value)}
                  placeholder="DDP — Newark Hub"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Primary Receiving Hub</Label>
                <Select value={primaryBranchId} onValueChange={(v) => v && setPrimaryBranchId(v)}>
                  <SelectTrigger
                    aria-label="Primary receiving hub"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue placeholder="Optional">
                      {primaryBranchId === 'NONE'
                        ? 'None selected'
                        : branches.find((b) => b.id === primaryBranchId)?.name}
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

            <div className="space-y-1.5">
              <Label htmlFor="sup-create-website" className="text-xs">
                Vendor Portal Website
              </Label>
              <Input
                id="sup-create-website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://vendor.co"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-create-address" className="text-xs">
                Street Address
              </Label>
              <Input
                id="sup-create-address"
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                placeholder="100 Industrial Way"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div className="space-y-1.5 col-span-2">
                <Label htmlFor="sup-create-city" className="text-xs">
                  City
                </Label>
                <Input
                  id="sup-create-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-state" className="text-xs">
                  State
                </Label>
                <Input
                  id="sup-create-state"
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-create-country" className="text-xs">
                  Country
                </Label>
                <Input
                  id="sup-create-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="US"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-create-notes" className="text-xs">
                Notes
              </Label>
              <Textarea
                id="sup-create-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contract notes, dispatch instructions..."
                className="rounded-[4px] text-xs"
              />
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={creating}
                onClick={() => setSheetOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? 'Creating...' : 'Add Supplier'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
