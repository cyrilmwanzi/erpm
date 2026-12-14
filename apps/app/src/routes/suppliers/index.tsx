import { createFileRoute, Link } from '@tanstack/react-router';
import { Download, Plus, Search } from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { downloadCsv, formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import type { SupplierStatus } from '@/types/erp';

export const Route = createFileRoute('/suppliers/')({
  component: SuppliersPage,
});

function SuppliersPage() {
  const { state, dispatch } = useWorkspace();
  const [query, setQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'All' | SupplierStatus>('All');
  const [categoryFilter, setCategoryFilter] = React.useState('All');
  const [sheetOpen, setSheetOpen] = React.useState(false);

  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState('Apparel & Knitwear');
  const [contactName, setContactName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('+1 (212) 555-0190');
  const [city, setCity] = React.useState('New York, NY');
  const [leadTimeDays, setLeadTimeDays] = React.useState('10');
  const [paymentTerms, setPaymentTerms] = React.useState('Net 30');
  const [incoterms, setIncoterms] = React.useState('DDP — Newark Hub');

  const categories = React.useMemo(
    () => ['All', ...Array.from(new Set(state.suppliers.map((s) => s.category)))],
    [state.suppliers],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.suppliers.filter((s) => {
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && s.category !== categoryFilter) return false;
      if (!q) return true;
      return `${s.id} ${s.code ?? ''} ${s.name} ${s.category} ${s.city} ${s.contactName}`
        .toLowerCase()
        .includes(q);
    });
  }, [state.suppliers, statusFilter, categoryFilter, query]);

  const activeVendors = state.suppliers.filter((s) => s.status === 'Active').length;
  const avgLeadTime =
    state.suppliers.length > 0
      ? Math.round(
          state.suppliers.reduce((sum, s) => sum + s.leadTimeDays, 0) / state.suppliers.length,
        )
      : 0;
  const avgOnTime =
    state.suppliers.length > 0
      ? (
          state.suppliers.reduce((sum, s) => sum + s.onTimeRate, 0) / state.suppliers.length
        ).toFixed(1)
      : '0.0';
  const ytdSpend = state.suppliers.reduce((sum, s) => sum + (s.ytdSpend ?? 0), 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = `SUP-0${Math.floor(55 + Math.random() * 40)}`;
    dispatch({
      type: 'CREATE_SUPPLIER',
      supplier: {
        id,
        code: code.trim().toUpperCase() || `${name.trim().slice(0, 3).toUpperCase()}-VN`,
        name: name.trim(),
        category,
        contactName: contactName.trim() || 'Operations Desk',
        email: email.trim() || 'supply@vendor.co',
        phone: phone.trim() || '+1 (212) 555-0190',
        leadTimeDays: Number.parseInt(leadTimeDays, 10) || 10,
        rating: 4.8,
        onTimeRate: 96.0,
        status: 'Active',
        city,
        paymentTerms,
        incoterms,
        contractRenewal: '2027-12-31',
        ytdSpend: 0,
      },
    });
    setSheetOpen(false);
    setCode('');
    setName('');
    setContactName('');
    setEmail('');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Suppliers & Vendors</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manufacturing partners, lead-time SLAs, payment terms, and YTD spend ledger
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() =>
              downloadCsv(
                'scace-suppliers.csv',
                [
                  'ID',
                  'Code',
                  'Name',
                  'Category',
                  'City',
                  'Terms',
                  'Lead Time (d)',
                  'On-Time %',
                  'YTD Spend',
                  'Status',
                ],
                filtered.map((s) => [
                  s.id,
                  s.code ?? '',
                  s.name,
                  s.category,
                  s.city,
                  s.paymentTerms ?? 'Net 30',
                  s.leadTimeDays,
                  s.onTimeRate,
                  s.ytdSpend ?? 0,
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
            onClick={() => setSheetOpen(true)}
          >
            <Plus className="size-3.5" />
            <span>Add Supplier</span>
          </Button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Active Vendors</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{activeVendors}</span>
          <span className="text-[11px] text-muted-foreground">
            {state.suppliers.length} total onboarded partners
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Avg. Lead Time</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{avgLeadTime} days</span>
          <span className="text-[11px] text-muted-foreground">Factory-to-dock turnaround</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Avg. On-Time SLA</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {avgOnTime}%
          </span>
          <span className="text-[11px] text-muted-foreground">Across all purchase receipts</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">YTD Procurement Spend</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {formatCurrency(ytdSpend, state.settings.currency)}
          </span>
          <span className="text-[11px] text-muted-foreground">Cumulative vendor invoicing</span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as 'All' | SupplierStatus)}
          className="w-full gap-0"
        >
          <TabsList variant="line" className="px-4 bg-card">
            {(['All', 'Active', 'Pending Review', 'Blocked'] as const).map((tab) => {
              const count =
                tab === 'All'
                  ? state.suppliers.length
                  : state.suppliers.filter((s) => s.status === tab).length;
              return (
                <TabsTrigger key={tab} value={tab}>
                  <span>{tab}</span>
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
                placeholder="Search supplier ID, code, name, city..."
                className="pl-8 h-8 text-xs rounded-[4px] bg-card"
              />
            </div>

            <Select value={categoryFilter} onValueChange={(v) => v && setCategoryFilter(v)}>
              <SelectTrigger className="h-8 w-48 rounded-[4px] text-xs bg-card">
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
            {filtered.length} vendors
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Vendor ID</TableHead>
              <TableHead className="text-[11px] uppercase">Supplier Name</TableHead>
              <TableHead className="text-[11px] uppercase">Category</TableHead>
              <TableHead className="text-[11px] uppercase">Primary Contact</TableHead>
              <TableHead className="text-[11px] uppercase">Terms</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Lead Time</TableHead>
              <TableHead className="text-[11px] uppercase text-right">On-Time SLA</TableHead>
              <TableHead className="text-[11px] uppercase text-right">YTD Spend</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-xs text-muted-foreground">
                  No suppliers match the selected filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((sup) => (
                <TableRow key={sup.id}>
                  <TableCell className="font-mono text-xs">
                    <Link
                      to="/suppliers/$supplierId"
                      params={{ supplierId: sup.id }}
                      className="text-primary font-semibold hover:underline block"
                    >
                      {sup.id}
                    </Link>
                    {sup.code ? (
                      <span className="text-[10px] text-muted-foreground">{sup.code}</span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Link
                      to="/suppliers/$supplierId"
                      params={{ supplierId: sup.id }}
                      className="text-xs font-semibold hover:text-primary"
                    >
                      {sup.name}
                    </Link>
                    <div className="text-[11px] text-muted-foreground">{sup.city}</div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{sup.category}</TableCell>
                  <TableCell className="text-xs">
                    <div>{sup.contactName}</div>
                    <div className="text-[11px] text-muted-foreground">{sup.email}</div>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {sup.paymentTerms ?? 'Net 30'}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {sup.leadTimeDays}d
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums text-status-success-fg">
                    {sup.onTimeRate}%
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                    {formatCurrency(sup.ytdSpend ?? 0, state.settings.currency)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge label={sup.status} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Onboard Supplier</SheetTitle>
            <SheetDescription>
              Register a new wholesale or raw-material vendor with SLA and payment terms.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCreate} className="flex flex-col gap-3.5 px-4 py-2">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Vendor Code</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="KYT-DY"
                  className="h-9 rounded-[4px] font-mono text-xs uppercase"
                />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label className="text-xs">Supplier Name *</Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kyoto Dye Works"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Category</Label>
              <Input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Contact Person</Label>
                <Input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Lead Time (Days)</Label>
                <Input
                  type="number"
                  value={leadTimeDays}
                  onChange={(e) => setLeadTimeDays(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Procurement Email</Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Phone</Label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Payment Terms</Label>
                <Input
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Incoterms</Label>
                <Input
                  value={incoterms}
                  onChange={(e) => setIncoterms(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Headquarters City</Label>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Supplier</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
