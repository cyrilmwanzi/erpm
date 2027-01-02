import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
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
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  Archive,
  Building2,
  Download,
  Layers,
  Loader2,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import {
  type ApiLocationStatus,
  archiveBranchLocation,
  type BranchListSummaryRow,
  createBranchLocation,
  fetchBranchesDirectoryData,
  formatLocationTypeLabel,
  getApiErrorMessage,
  restoreBranchLocation,
} from '@/lib/branches-api';
import { downloadCsv, formatCurrency } from '@/lib/erp-logic';
import { cn } from '@/lib/utils';
import type { BranchType } from '@/types/erp';

export const Route = createFileRoute('/branches/')({
  component: BranchesPage,
});

function formatBranchAddress(branch: BranchListSummaryRow): string {
  const parts = [branch.addressLine1, branch.city, branch.state, branch.country]
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'No street address configured';
}

export function BranchesPage() {
  const { session, organization } = useAuth();

  const [branches, setBranches] = React.useState<BranchListSummaryRow[]>([]);
  const [defaultCurrency, setDefaultCurrency] = React.useState('USD');
  const [totalUnitsAcrossNetwork, setTotalUnitsAcrossNetwork] = React.useState(0);
  const [totalSkuPositions, setTotalSkuPositions] = React.useState(0);
  const [activeCount, setActiveCount] = React.useState(0);
  const [inactiveCount, setInactiveCount] = React.useState(0);
  const [archivedCount, setArchivedCount] = React.useState(0);

  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [mutatingId, setMutatingId] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | ApiLocationStatus>('ALL');
  const [typeFilter, setTypeFilter] = React.useState<'All' | BranchType>('All');

  // Create Branch Sheet state
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<BranchType>('Retail');
  const [status, setStatus] = React.useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [isDefault, setIsDefault] = React.useState(false);
  const [city, setCity] = React.useState('');
  const [stateCode, setStateCode] = React.useState('');
  const [postalCode, setPostalCode] = React.useState('');
  const [country, setCountry] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [operatingHours, setOperatingHours] = React.useState('Mon–Sat, 08:00–20:00');
  const [capacityTotal, setCapacityTotal] = React.useState('1800');
  const [capacityEdited, setCapacityEdited] = React.useState(false);

  const loadBranches = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchBranchesDirectoryData(session);
      setBranches(data.branches);
      setDefaultCurrency(data.defaultCurrency || 'USD');
      setTotalUnitsAcrossNetwork(data.totalUnitsAcrossNetwork);
      setTotalSkuPositions(data.totalSkuPositions);
      setActiveCount(data.activeCount);
      setInactiveCount(data.inactiveCount);
      setArchivedCount(data.archivedCount);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load locations from Scace API.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id]);

  React.useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return branches.filter((branch) => {
      if (statusFilter !== 'ALL' && branch.apiStatus !== statusFilter) return false;
      if (typeFilter !== 'All' && branch.type !== typeFilter) return false;
      if (!q) return true;
      return `${branch.id} ${branch.code} ${branch.name} ${branch.type} ${branch.city} ${branch.state} ${branch.country} ${branch.addressLine1}`
        .toLowerCase()
        .includes(q);
    });
  }, [branches, statusFilter, typeFilter, query]);

  const totalZonesCount = React.useMemo(
    () => branches.reduce((sum, b) => sum + b.zones.length, 0),
    [branches],
  );
  const totalValuationCents = React.useMemo(
    () => branches.reduce((sum, b) => sum + b.inventoryValueCents, 0),
    [branches],
  );

  const resetCreateForm = () => {
    setCode('');
    setName('');
    setType('Retail');
    setStatus('ACTIVE');
    setIsDefault(false);
    setCity('');
    setStateCode('');
    setPostalCode('');
    setCountry('');
    setAddress('');
    setPhone('');
    setEmail('');
    setOperatingHours('Mon–Sat, 08:00–20:00');
    setCapacityTotal('1800');
    setCapacityEdited(false);
    setCreateError(null);
  };

  const handleTypeChange = (nextType: BranchType) => {
    setType(nextType);
    if (!capacityEdited) {
      setCapacityTotal(nextType === 'Hub' ? '8000' : '1800');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      setCreateError('Branch code and location name are required.');
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const created = await createBranchLocation(session, {
        code: code.trim(),
        name: name.trim(),
        type,
        status,
        isDefault: status === 'ACTIVE' && isDefault,
        addressLine1: address.trim() || undefined,
        city: city.trim() || undefined,
        state: stateCode.trim() || undefined,
        postalCode: postalCode.trim() || undefined,
        country: country.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        operatingHours: operatingHours.trim() || undefined,
        capacityTotal: Number(capacityTotal) > 0 ? Math.round(Number(capacityTotal)) : undefined,
      });

      toast.success(`Created location ${created.code} · ${created.name}.`);
      setSheetOpen(false);
      resetCreateForm();
      await loadBranches();
    } catch (err) {
      setCreateError(getApiErrorMessage(err, 'Failed to create branch location.'));
    } finally {
      setCreating(false);
    }
  };

  const handleArchive = async (branch: BranchListSummaryRow) => {
    setMutatingId(branch.id);
    try {
      await archiveBranchLocation(session, branch.id);
      toast.success(`Archived ${branch.code} (${branch.name}).`);
      await loadBranches();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not archive location.'));
    } finally {
      setMutatingId(null);
    }
  };

  const handleRestore = async (branch: BranchListSummaryRow) => {
    setMutatingId(branch.id);
    try {
      await restoreBranchLocation(session, branch.id, 'ACTIVE');
      toast.success(`Restored ${branch.code} to operational status.`);
      await loadBranches();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not restore location.'));
    } finally {
      setMutatingId(null);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      'branches-locations.csv',
      [
        'Code',
        'Name',
        'Type',
        'Status',
        'Default',
        'Address',
        'City',
        'State',
        'Country',
        'SKUs Stored',
        'Units On Hand',
        'Capacity Total',
        'Utilization %',
        'Zones',
      ],
      filtered.map((b) => [
        b.code,
        b.name,
        b.type,
        b.status,
        b.isDefault ? 'Yes' : 'No',
        b.addressLine1,
        b.city,
        b.state,
        b.country,
        b.storedSkuCount,
        b.totalUnits,
        b.capacityTotal,
        b.utilizationPct,
        b.zones.length,
      ]),
    );
    toast.success(`Exported ${filtered.length} locations to CSV.`);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">
            Branches &amp; Locations
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Distribution hubs, flagship retail stores, live capacity, and warehouse racking zones
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
          >
            <Download className="size-3.5" />
            <span>Export CSV</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadBranches()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => {
              resetCreateForm();
              setSheetOpen(true);
            }}
          >
            <Plus className="size-3.5" />
            <span>Add Branch</span>
          </Button>
        </div>
      </div>

      {/* KPI Summary */}
      <section
        aria-label="Network locations summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Active Locations</span>
            <Building2 className="size-4 text-primary" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">{activeCount}</p>
            <span className="text-xs text-muted-foreground tabular-nums">
              {inactiveCount} maint · {archivedCount} archived
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Network Stock On Hand</span>
            <Package className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {totalUnitsAcrossNetwork.toLocaleString()}
            </p>
            <span className="text-xs text-muted-foreground tabular-nums">
              {totalSkuPositions} SKU positions
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Configured Zones</span>
            <Layers className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">{totalZonesCount}</p>
            <span className="text-xs text-muted-foreground">Racks &amp; receiving docks</span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Network Stock Valuation</span>
            <Star className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {formatCurrency(totalValuationCents / 100, defaultCurrency)}
            </p>
            <span className="text-xs text-muted-foreground">Cost basis</span>
          </div>
        </article>
      </section>

      {/* Filter Bar */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="px-4 pt-2 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'ALL' | ApiLocationStatus)}
          >
            <TabsList variant="line">
              <TabsTrigger value="ALL">
                <span>All Locations</span>
                <TabBadge>{branches.length}</TabBadge>
              </TabsTrigger>
              <TabsTrigger value="ACTIVE">
                <span>Operational</span>
                <TabBadge>{activeCount}</TabBadge>
              </TabsTrigger>
              <TabsTrigger value="INACTIVE">
                <span>Maintenance</span>
                <TabBadge>{inactiveCount}</TabBadge>
              </TabsTrigger>
              <TabsTrigger value="ARCHIVED">
                <span>Archived</span>
                <TabBadge>{archivedCount}</TabBadge>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2 pb-2">
            <div className="relative w-60">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search code, name, city..."
                aria-label="Search locations"
                className="pl-8 h-8 text-xs rounded-[4px]"
              />
            </div>
            <Select
              value={typeFilter}
              onValueChange={(v) => v && setTypeFilter(v as 'All' | BranchType)}
            >
              <SelectTrigger
                className="h-8 w-36 rounded-[4px] text-xs"
                aria-label="Facility type filter"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Types</SelectItem>
                <SelectItem value="Hub">Wholesale Hub</SelectItem>
                <SelectItem value="Flagship">Flagship</SelectItem>
                <SelectItem value="Retail">Retail Store</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {loadError ? (
        <div
          role="alert"
          className="rounded-[6px] border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button type="button" variant="outline" size="xs" onClick={() => void loadBranches()}>
            Retry
          </Button>
        </div>
      ) : null}

      {loading && branches.length === 0 ? (
        <div className="bg-card border border-border rounded-[6px] p-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-primary" />
          <span>Loading locations and stock utilization...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-[6px] p-10 text-center flex flex-col items-center gap-3">
          <Building2 className="size-8 text-muted-foreground/60" />
          <div>
            <p className="text-sm font-semibold">No locations match the current filters</p>
            <p className="text-xs text-muted-foreground mt-1">
              {branches.length === 0
                ? 'Create your first warehouse hub or retail storefront to manage zones and inventory.'
                : 'Try adjusting your search query, status tab, or facility type filter.'}
            </p>
          </div>
          {branches.length === 0 ? (
            <Button
              type="button"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() => {
                resetCreateForm();
                setSheetOpen(true);
              }}
            >
              <Plus className="size-3.5" />
              <span>Create First Branch</span>
            </Button>
          ) : null}
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((branch) => {
            const pct = branch.utilizationPct;
            const isArchived = branch.apiStatus === 'ARCHIVED';
            const isBusy = mutatingId === branch.id;

            return (
              <article
                key={branch.id}
                className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-3 hover:border-border-strong transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to="/branches/$branchId"
                          params={{ branchId: branch.id }}
                          className="font-mono text-xs text-primary font-semibold hover:underline"
                        >
                          {branch.code}
                        </Link>
                        <span className="px-1.5 py-0.5 rounded-[3px] bg-surface-elevated border border-border text-[10px] font-medium">
                          {formatLocationTypeLabel(branch.type)}
                        </span>
                        {branch.isDefault ? (
                          <span className="px-1.5 py-0.5 rounded-[3px] bg-primary/10 border border-primary/25 text-primary text-[10px] font-semibold">
                            Default
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-sm font-semibold mt-1 flex items-center gap-1.5">
                        <Building2 className="size-3.5 text-muted-foreground shrink-0" />
                        <Link
                          to="/branches/$branchId"
                          params={{ branchId: branch.id }}
                          className="truncate hover:text-primary transition-colors"
                        >
                          {branch.name}
                        </Link>
                      </h3>
                    </div>
                    <StatusBadge
                      label={branch.status}
                      tone={
                        branch.apiStatus === 'ACTIVE'
                          ? 'success'
                          : branch.apiStatus === 'INACTIVE'
                            ? 'warning'
                            : 'neutral'
                      }
                    />
                  </div>

                  <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="size-3.5 shrink-0" />
                    <span className="truncate">{formatBranchAddress(branch)}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div className="rounded-[4px] bg-surface-subtle border border-border px-2 py-1.5">
                      <p className="text-muted-foreground">SKUs</p>
                      <p className="font-mono font-semibold tabular-nums mt-0.5">
                        {branch.storedSkuCount}
                      </p>
                    </div>
                    <div className="rounded-[4px] bg-surface-subtle border border-border px-2 py-1.5">
                      <p className="text-muted-foreground">Zones</p>
                      <p className="font-mono font-semibold tabular-nums mt-0.5">
                        {branch.zones.length}
                      </p>
                    </div>
                    <div className="rounded-[4px] bg-surface-subtle border border-border px-2 py-1.5">
                      <p className="text-muted-foreground">Stock Value</p>
                      <p className="font-mono font-semibold tabular-nums mt-0.5 truncate">
                        {formatCurrency(branch.inventoryValueCents / 100, defaultCurrency)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-border">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-muted-foreground">Capacity Utilization</span>
                      <span className="font-mono tabular-nums font-medium">
                        {branch.totalUnits.toLocaleString()} /{' '}
                        {branch.capacityTotal.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-[2px] bg-surface-elevated overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-[2px]',
                          pct >= branch.capacityAlertThreshold ? 'bg-status-warning' : 'bg-primary',
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <Button
                      variant="outline"
                      size="xs"
                      className="rounded-[4px] text-xs flex-1"
                      nativeButton={false}
                      render={<Link to="/branches/$branchId" params={{ branchId: branch.id }} />}
                    >
                      Manage Branch
                    </Button>
                    {isArchived ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="rounded-[4px] gap-1 text-xs"
                        disabled={isBusy}
                        onClick={() => void handleRestore(branch)}
                      >
                        <RotateCcw className="size-3" />
                        <span>Restore</span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="rounded-[4px] gap-1 text-xs text-muted-foreground hover:text-destructive"
                        disabled={isBusy}
                        onClick={() => void handleArchive(branch)}
                        aria-label={`Archive ${branch.code}`}
                      >
                        <Archive className="size-3" />
                        <span>Archive</span>
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Create Branch Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Create Branch Location</SheetTitle>
            <SheetDescription>
              Register a new distribution hub, flagship store, or retail branch in your
              organization.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-4 px-4 py-2">
            {createError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {createError}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="create-br-code" className="text-xs">
                  Branch Code *
                </Label>
                <Input
                  id="create-br-code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="BR-BOS-08"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-br-type" className="text-xs">
                  Facility Type
                </Label>
                <Select value={type} onValueChange={(v) => v && handleTypeChange(v as BranchType)}>
                  <SelectTrigger id="create-br-type" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Hub">Wholesale Hub</SelectItem>
                    <SelectItem value="Flagship">Flagship</SelectItem>
                    <SelectItem value="Retail">Retail</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-br-name" className="text-xs">
                Location Name *
              </Label>
              <Input
                id="create-br-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Back Bay Retail Studio"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="create-br-status" className="text-xs">
                  Operational Status
                </Label>
                <Select
                  value={status}
                  onValueChange={(v) => v && setStatus(v as 'ACTIVE' | 'INACTIVE')}
                >
                  <SelectTrigger id="create-br-status" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>
                      {
                        (
                          {
                            ACTIVE: 'Operational (Active)',
                            INACTIVE: 'Maintenance (Inactive)',
                          } as Record<string, string>
                        )[status]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Operational (Active)</SelectItem>
                    <SelectItem value="INACTIVE">Maintenance (Inactive)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-br-capacity" className="text-xs">
                  Unit Capacity Target
                </Label>
                <Input
                  id="create-br-capacity"
                  type="number"
                  min={100}
                  value={capacityTotal}
                  onChange={(e) => {
                    setCapacityEdited(true);
                    setCapacityTotal(e.target.value);
                  }}
                  className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-br-address" className="text-xs">
                Street Address
              </Label>
              <Input
                id="create-br-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="120 Newbury St"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="create-br-city" className="text-xs">
                  City
                </Label>
                <Input
                  id="create-br-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Boston"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-br-state" className="text-xs">
                  State / Region
                </Label>
                <Input
                  id="create-br-state"
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  placeholder="MA"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-br-postal" className="text-xs">
                  Postal Code
                </Label>
                <Input
                  id="create-br-postal"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="02116"
                  className="h-9 rounded-[4px] text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-br-country" className="text-xs">
                  Country
                </Label>
                <Input
                  id="create-br-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="US"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="create-br-phone" className="text-xs">
                  Phone
                </Label>
                <Input
                  id="create-br-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (617) 555-0140"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-br-email" className="text-xs">
                  Contact Email
                </Label>
                <Input
                  id="create-br-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="boston@company.com"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-br-hours" className="text-xs">
                Operating Hours
              </Label>
              <Input
                id="create-br-hours"
                value={operatingHours}
                onChange={(e) => setOperatingHours(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <div className="flex items-center gap-2 rounded-[4px] border border-border bg-surface-subtle px-3 py-2.5">
              <Checkbox
                id="create-br-default"
                checked={isDefault && status === 'ACTIVE'}
                disabled={status !== 'ACTIVE'}
                onCheckedChange={(checked) => setIsDefault(Boolean(checked))}
              />
              <Label htmlFor="create-br-default" className="text-xs font-normal cursor-pointer">
                Set as organization default location
              </Label>
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetOpen(false)}
                disabled={creating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating} className="gap-1.5">
                {creating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Create Branch</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
