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
import { Switch } from '@scace/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowRightLeft,
  Clock,
  ExternalLink,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Truck,
  User,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import {
  archiveBranchLocation,
  assignStaffToBranch,
  type BranchDetailData,
  type BranchStaffMemberRow,
  deleteBranchZone,
  fetchBranchDetailData,
  formatLocationTypeLabel,
  getApiErrorMessage,
  restoreBranchLocation,
  unassignStaffFromBranch,
  updateBranchLocation,
  upsertBranchZone,
} from '@/lib/branches-api';
import { formatCurrency, getStockHealth } from '@/lib/erp-logic';
import { formatTransferPriorityLabel, formatTransferStatusLabel } from '@/lib/inventory-api';
import { cn } from '@/lib/utils';
import type { BranchType, BranchZone, ZoneStatus } from '@/types/erp';

export const Route = createFileRoute('/branches/$branchId')({
  component: BranchDetailPage,
});

function getZoneStatus(zone: BranchZone): ZoneStatus {
  if (zone.status) return zone.status;
  if (zone.utilizationPct >= 90) return 'Near Full';
  return 'Operational';
}

function getZoneBarClass(status: ZoneStatus, pct: number): string {
  if (status === 'Near Full' || pct >= 90) return 'bg-status-warning';
  if (status === 'Receiving') return 'bg-status-info';
  if (status === 'QA Hold') return 'bg-status-error';
  return 'bg-primary';
}

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function BranchDetailPage() {
  const { branchId } = Route.useParams();
  const { session, organization } = useAuth();

  const [detail, setDetail] = React.useState<BranchDetailData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [notFound, setNotFound] = React.useState(false);
  const [mutating, setMutating] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const [zoneQuery, setZoneQuery] = React.useState('');
  const [inventoryQuery, setInventoryQuery] = React.useState('');
  const [inStockOnly, setInStockOnly] = React.useState(false);

  // Zone Create/Edit Sheet
  const [zoneSheetOpen, setZoneSheetOpen] = React.useState(false);
  const [zoneFormError, setZoneFormError] = React.useState<string | null>(null);
  const [editingZoneId, setEditingZoneId] = React.useState<string | null>(null);
  const [zoneCode, setZoneCode] = React.useState('');
  const [zoneName, setZoneName] = React.useState('');
  const [zoneTemp, setZoneTemp] = React.useState('20°C');
  const [zoneRacks, setZoneRacks] = React.useState('24');
  const [zoneBinRange, setZoneBinRange] = React.useState('');
  const [zoneUtilPct, setZoneUtilPct] = React.useState('45');
  const [zoneStatus, setZoneStatus] = React.useState<ZoneStatus>('Operational');

  // Assign Staff Sheet
  const [assignStaffOpen, setAssignStaffOpen] = React.useState(false);
  const [selectedStaffId, setSelectedStaffId] = React.useState('');
  const [assignScope, setAssignScope] = React.useState<'Primary' | 'Secondary'>('Secondary');
  const [assignZones, setAssignZones] = React.useState('All Active Zones');

  // Branch Settings Form
  const [settingsName, setSettingsName] = React.useState('');
  const [settingsCode, setSettingsCode] = React.useState('');
  const [settingsType, setSettingsType] = React.useState<BranchType>('Hub');
  const [settingsAddress, setSettingsAddress] = React.useState('');
  const [settingsCity, setSettingsCity] = React.useState('');
  const [settingsState, setSettingsState] = React.useState('');
  const [settingsPostal, setSettingsPostal] = React.useState('');
  const [settingsCountry, setSettingsCountry] = React.useState('');
  const [settingsPhone, setSettingsPhone] = React.useState('');
  const [settingsEmail, setSettingsEmail] = React.useState('');
  const [settingsHours, setSettingsHours] = React.useState('Mon–Sat, 08:00–20:00');
  const [settingsManagerId, setSettingsManagerId] = React.useState('NONE');
  const [settingsDefaultZone, setSettingsDefaultZone] = React.useState('NONE');
  const [settingsAlertPct, setSettingsAlertPct] = React.useState('90');
  const [settingsCapacityTotal, setSettingsCapacityTotal] = React.useState('8000');
  const [allowTransfers, setAllowTransfers] = React.useState(true);
  const [autoLowStockAlerts, setAutoLowStockAlerts] = React.useState(true);
  const [settingsIsDefault, setSettingsIsDefault] = React.useState(false);

  const showNotice = React.useCallback((msg: string) => {
    setFeedback(msg);
    toast.success(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  const syncSettingsForm = React.useCallback((data: BranchDetailData) => {
    const b = data.branch;
    setSettingsName(b.name);
    setSettingsCode(b.code);
    setSettingsType(b.type);
    setSettingsAddress(b.addressLine1);
    setSettingsCity(b.city);
    setSettingsState(b.state);
    setSettingsPostal(b.postalCode);
    setSettingsCountry(b.country);
    setSettingsPhone(b.phone);
    setSettingsEmail(b.email);
    setSettingsHours(b.operatingHours || 'Mon–Sat, 08:00–20:00');
    setSettingsManagerId(b.managerStaffId || 'NONE');
    setSettingsDefaultZone(b.defaultReceivingZone || b.zones[0]?.code || 'NONE');
    setSettingsAlertPct(String(b.capacityAlertThreshold ?? 90));
    setSettingsCapacityTotal(String(b.capacityTotal));
    setAllowTransfers(b.allowInterBranchTransfers);
    setAutoLowStockAlerts(b.autoLowStockAlerts);
    setSettingsIsDefault(b.isDefault);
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
      const data = await fetchBranchDetailData(session, branchId);
      if (!data) {
        setDetail(null);
        setNotFound(true);
      } else {
        setDetail(data);
        syncSettingsForm(data);
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load branch details from Scace API.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, branchId, syncSettingsForm]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const branch = detail?.branch ?? null;

  const filteredZones = React.useMemo(() => {
    if (!branch) return [];
    const q = zoneQuery.trim().toLowerCase();
    if (!q) return branch.zones;
    return branch.zones.filter((zone) =>
      `${zone.code} ${zone.name} ${zone.binRange ?? ''} ${zone.temperature}`
        .toLowerCase()
        .includes(q),
    );
  }, [branch, zoneQuery]);

  const filteredInventory = React.useMemo(() => {
    if (!detail) return [];
    const q = inventoryQuery.trim().toLowerCase();
    return detail.inventoryRows.filter((row) => {
      if (inStockOnly && row.onHandQty <= 0) return false;
      if (!q) return true;
      return `${row.itemId} ${row.sku} ${row.name} ${row.category}`.toLowerCase().includes(q);
    });
  }, [detail, inventoryQuery, inStockOnly]);

  if (loading && !detail) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" />
        <span>Loading branch operations, storage zones, and live stock...</span>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center flex flex-col items-center gap-3">
        <p className="text-sm font-semibold">Branch "{branchId}" was not found</p>
        <p className="text-xs text-muted-foreground">
          It may have been removed or belongs to a different organization.
        </p>
        <Button variant="outline" size="sm" nativeButton={false} render={<Link to="/branches" />}>
          Back to Branches
        </Button>
      </div>
    );
  }

  if (loadError && !detail) {
    return (
      <div
        role="alert"
        className="bg-card border border-destructive/40 rounded-[6px] p-6 flex flex-col items-center gap-3 text-center"
      >
        <AlertCircle className="size-6 text-destructive" />
        <p className="text-sm font-semibold text-destructive">{loadError}</p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" nativeButton={false} render={<Link to="/branches" />}>
            Back to Branches
          </Button>
          <Button type="button" size="sm" onClick={() => void loadDetail()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (!detail || !branch) {
    return null;
  }

  const isArchived = branch.apiStatus === 'ARCHIVED';
  const allAssignableStaff = [...detail.assignedStaff, ...detail.unassignedStaff];
  const manager = allAssignableStaff.find((s) => s.id === branch.managerStaffId);
  const activeStaffCount = detail.assignedStaff.filter((s) => s.apiStatus === 'ACTIVE').length;
  const activeTransfersCount = detail.transfers.filter(
    (t) => t.status !== 'RECEIVED' && t.status !== 'CANCELLED',
  ).length;
  const addressDisplay = [
    branch.addressLine1,
    branch.city,
    branch.state,
    branch.postalCode,
    branch.country,
  ]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(', ');

  const openCreateZone = () => {
    setEditingZoneId(null);
    setZoneFormError(null);
    setZoneCode(`ZN-0${branch.zones.length + 1}`);
    setZoneName('');
    setZoneTemp('20°C');
    setZoneRacks('24');
    setZoneBinRange('');
    setZoneUtilPct('45');
    setZoneStatus('Operational');
    setZoneSheetOpen(true);
  };

  const openEditZone = (zone: BranchZone) => {
    setEditingZoneId(zone.id);
    setZoneFormError(null);
    setZoneCode(zone.code);
    setZoneName(zone.name);
    setZoneTemp(zone.temperature);
    setZoneRacks(String(zone.racks));
    setZoneBinRange(zone.binRange ?? `${zone.code}-01 → ${zone.code}-${zone.racks}`);
    setZoneUtilPct(String(zone.utilizationPct));
    setZoneStatus(getZoneStatus(zone));
    setZoneSheetOpen(true);
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneCode.trim() || !zoneName.trim()) {
      setZoneFormError('Zone code and zone name are required.');
      return;
    }

    setMutating(true);
    setZoneFormError(null);
    try {
      const util = Math.max(0, Math.min(100, Number.parseInt(zoneUtilPct, 10) || 0));
      const racks = Math.max(1, Number.parseInt(zoneRacks, 10) || 1);
      await upsertBranchZone(session, branch, {
        id: editingZoneId ?? undefined,
        code: zoneCode.trim(),
        name: zoneName.trim(),
        temperature: zoneTemp.trim() || '20°C',
        racks,
        binRange: zoneBinRange.trim() || undefined,
        utilizationPct: util,
        status: zoneStatus,
      });
      setZoneSheetOpen(false);
      showNotice(
        editingZoneId
          ? `Updated storage zone ${zoneCode.trim().toUpperCase()}.`
          : `Added storage zone ${zoneCode.trim().toUpperCase()}.`,
      );
      await loadDetail();
    } catch (err) {
      setZoneFormError(getApiErrorMessage(err, 'Failed to save storage zone.'));
    } finally {
      setMutating(false);
    }
  };

  const handleDeleteZone = async (zone: BranchZone) => {
    setMutating(true);
    try {
      await deleteBranchZone(session, branch, zone.id);
      showNotice(`Removed storage zone ${zone.code}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove storage zone.'));
    } finally {
      setMutating(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsName.trim() || !settingsCode.trim()) {
      toast.error('Branch name and branch code are required.');
      return;
    }

    setMutating(true);
    try {
      await updateBranchLocation(session, branch, {
        code: settingsCode.trim(),
        name: settingsName.trim(),
        type: settingsType,
        addressLine1: settingsAddress,
        city: settingsCity,
        state: settingsState,
        postalCode: settingsPostal,
        country: settingsCountry,
        phone: settingsPhone,
        email: settingsEmail,
        isDefault: branch.apiStatus === 'ACTIVE' ? settingsIsDefault : undefined,
        erpPatch: {
          operatingHours: settingsHours.trim() || 'Mon–Sat, 08:00–20:00',
          managerStaffId: settingsManagerId === 'NONE' ? '' : settingsManagerId,
          defaultReceivingZone: settingsDefaultZone === 'NONE' ? '' : settingsDefaultZone,
          capacityAlertThreshold: Math.max(50, Math.min(100, Number(settingsAlertPct) || 90)),
          capacityTotal: Math.max(100, Number(settingsCapacityTotal) || branch.capacityTotal),
          allowInterBranchTransfers: allowTransfers,
          autoLowStockAlerts: autoLowStockAlerts,
        },
      });
      showNotice(`Saved facility settings for ${settingsCode.trim().toUpperCase()}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update branch settings.'));
    } finally {
      setMutating(false);
    }
  };

  const handleSetAsDefault = async () => {
    setMutating(true);
    try {
      await updateBranchLocation(session, branch, { isDefault: true });
      showNotice(`Set ${branch.code} as default organization location.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to set default location.'));
    } finally {
      setMutating(false);
    }
  };

  const handleToggleBranchStatus = async () => {
    setMutating(true);
    try {
      const nextApiStatus = branch.apiStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await updateBranchLocation(session, branch, {
        status: nextApiStatus,
        ...(nextApiStatus === 'INACTIVE' && branch.isDefault ? { isDefault: false } : {}),
      });
      showNotice(
        `Set ${branch.code} operational status to ${
          nextApiStatus === 'ACTIVE' ? 'Operational' : 'Maintenance'
        }.`,
      );
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not change location operational status.'));
    } finally {
      setMutating(false);
    }
  };

  const handleArchive = async () => {
    setMutating(true);
    try {
      await archiveBranchLocation(session, branch.id);
      showNotice(`Archived ${branch.code}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to archive branch location.'));
    } finally {
      setMutating(false);
    }
  };

  const handleRestore = async () => {
    setMutating(true);
    try {
      await restoreBranchLocation(session, branch.id, 'ACTIVE');
      showNotice(`Restored ${branch.code} to Operational status.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to restore branch location.'));
    } finally {
      setMutating(false);
    }
  };

  const handlePrintLabels = () => {
    const manifest =
      branch.zones.length > 0
        ? branch.zones
            .map(
              (z) =>
                `${branch.code} | ${z.code} | ${z.name} | ${z.racks} racks (${z.utilizationPct}%)`,
            )
            .join('\n')
        : `${branch.code} | ${branch.name} | General Floor`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(manifest);
    }
    showNotice(
      `Prepared ${Math.max(1, branch.zones.length)} zone barcode labels for ${branch.code}.`,
    );
  };

  const handleAssignStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = detail.unassignedStaff.find((s) => s.id === selectedStaffId);
    if (!target) return;

    setMutating(true);
    try {
      await assignStaffToBranch(session, branch.id, target, {
        scope: assignScope,
        zones: assignZones.trim() || 'All Active Zones',
      });
      setAssignStaffOpen(false);
      showNotice(`Assigned ${target.displayName} to ${branch.code}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to assign staff member to branch.'));
    } finally {
      setMutating(false);
    }
  };

  const handleUnassignStaff = async (member: BranchStaffMemberRow) => {
    setMutating(true);
    try {
      await unassignStaffFromBranch(session, branch.id, member);
      showNotice(`Removed ${member.displayName} from ${branch.code}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove staff assignment.'));
    } finally {
      setMutating(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Contextual Detail Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            nativeButton={false}
            render={<Link to="/branches" />}
          >
            <ArrowLeft className="size-3.5" />
            <span>Branches</span>
          </Button>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono text-primary font-semibold">{branch.code}</span>
            <span className="text-muted-foreground">/</span>
            <h1 className="font-headline text-lg font-bold tracking-tight">{branch.name}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadDetail()}
            disabled={loading || mutating}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>

          {branch.apiStatus === 'ACTIVE' && !branch.isDefault ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={mutating}
              onClick={() => void handleSetAsDefault()}
            >
              <Star className="size-3.5" />
              <span>Set as Default</span>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={handlePrintLabels}
          >
            <QrCode className="size-3.5" />
            <span>Print Zone Labels</span>
          </Button>

          {!isArchived ? (
            <Button
              type="button"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={mutating}
              onClick={openCreateZone}
            >
              <Plus className="size-3.5" />
              <span>Add Storage Zone</span>
            </Button>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div className="rounded-[4px] border border-status-success/30 bg-status-success-bg px-3.5 py-2 text-xs font-medium text-status-success-fg">
          {feedback}
        </div>
      ) : null}

      {isArchived ? (
        <div className="rounded-[6px] border border-status-warning/40 bg-status-warning-bg px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-foreground">This branch location is archived.</p>
            <p className="text-muted-foreground">
              Settings and storage zones are read-only until restored to active operations.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs"
            disabled={mutating}
            onClick={() => void handleRestore()}
          >
            <RotateCcw className="size-3.5" />
            <span>Restore Location</span>
          </Button>
        </div>
      ) : null}

      {/* Branch Identity Summary Card */}
      <section className="bg-card border border-border rounded-[6px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-headline text-xl font-bold tracking-tight">{branch.name}</h2>
            <span className="px-2 py-0.5 rounded-[4px] bg-secondary text-secondary-foreground border border-primary/20 text-[11px] font-semibold">
              {formatLocationTypeLabel(branch.type)}
            </span>
            {branch.isDefault ? (
              <span className="px-2 py-0.5 rounded-[4px] bg-primary/10 text-primary border border-primary/25 text-[11px] font-semibold">
                Default Location
              </span>
            ) : null}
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

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-3.5" />
              <span>{addressDisplay || 'Address not configured'}</span>
            </span>

            {branch.phone ? (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5" />
                <span>{branch.phone}</span>
              </span>
            ) : null}

            {branch.email ? (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5" />
                <span>{branch.email}</span>
              </span>
            ) : null}

            <span className="inline-flex items-center gap-1.5">
              <User className="size-3.5" />
              <span>
                Manager:{' '}
                {manager ? (
                  <Link
                    to="/staff/$staffId"
                    params={{ staffId: manager.id }}
                    className="text-foreground font-medium hover:text-primary hover:underline"
                  >
                    {manager.displayName}
                  </Link>
                ) : (
                  'Unassigned'
                )}
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" />
              <span>{branch.operatingHours}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            nativeButton={false}
            render={<Link to="/transfers" />}
          >
            <ArrowRightLeft className="size-3.5" />
            <span>New Transfer</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            nativeButton={false}
            render={<Link to="/purchase-orders/new" />}
          >
            <Truck className="size-3.5" />
            <span>New PO</span>
          </Button>
        </div>
      </section>

      {/* Branch Performance KPIs */}
      <section
        aria-label="Branch performance metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Total SKUs Stored</span>
            <Package className="size-4 text-primary" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">{detail.storedSkuCount}</p>
            <span className="text-xs text-muted-foreground font-mono tabular-nums">
              {detail.totalUnitsStored.toLocaleString()} units (
              {formatCurrency(detail.inventoryValueCents / 100, detail.defaultCurrency)})
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Storage Utilization</span>
            <Layers className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {detail.utilizationPct}%
            </p>
            <span className="text-xs text-muted-foreground tabular-nums">
              {branch.zones.length} zones · {branch.capacityTotal.toLocaleString()} cap
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Inbound &amp; Transfers</span>
            <Truck className="size-4 text-status-info" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {detail.inboundPurchaseOrders.length}
            </p>
            <span className="text-xs text-muted-foreground">
              Open POs · {activeTransfersCount} active transfers
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Assigned Staff</span>
            <Users className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {detail.assignedStaff.length}
            </p>
            <span className="text-xs text-muted-foreground tabular-nums">
              {activeStaffCount} active operators
            </span>
          </div>
        </article>
      </section>

      {/* Branch Management Tabs */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs defaultValue="zones" className="w-full gap-0">
          <TabsList variant="line" className="px-4 bg-card">
            <TabsTrigger value="zones">
              <span>Storage Zones &amp; Bins</span>
              <TabBadge>{branch.zones.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="inventory">
              <span>Branch Inventory</span>
              <TabBadge>{detail.inventoryRows.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="logistics">
              <span>Inbound &amp; Transfers</span>
              <TabBadge>{detail.inboundPurchaseOrders.length + detail.transfers.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="staff">
              <span>Staff &amp; Permissions</span>
              <TabBadge>{detail.assignedStaff.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="settings">Branch Settings</TabsTrigger>
          </TabsList>

          {/* Panel 1: Storage Zones & Bins */}
          <TabsContent value="zones">
            <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Configure aisle racks, pick bins, staging docks, and capacity thresholds for{' '}
                <span className="font-mono text-foreground">{branch.code}</span>
              </p>
              <div className="relative w-full sm:w-64">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  type="search"
                  value={zoneQuery}
                  onChange={(e) => setZoneQuery(e.target.value)}
                  placeholder="Filter zones or bin codes..."
                  className="pl-8 h-8 text-xs rounded-[4px]"
                />
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Zone Code</TableHead>
                  <TableHead className="text-[11px] uppercase">Zone Name &amp; Temp</TableHead>
                  <TableHead className="text-[11px] uppercase">Bin Range</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Racks</TableHead>
                  <TableHead className="text-[11px] uppercase">Capacity</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredZones.map((zone) => {
                  const status = getZoneStatus(zone);
                  return (
                    <TableRow key={zone.id}>
                      <TableCell className="font-mono text-xs text-primary font-semibold">
                        {zone.code}
                      </TableCell>
                      <TableCell>
                        <p className="text-xs font-medium">{zone.name}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          Climate: {zone.temperature}
                        </p>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {zone.binRange ?? `${zone.code}-01 → ${zone.code}-${zone.racks}`}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {zone.racks}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-1.5 rounded-[2px] bg-surface-elevated overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-[2px]',
                                getZoneBarClass(status, zone.utilizationPct),
                              )}
                              style={{ width: `${zone.utilizationPct}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs tabular-nums">
                            {zone.utilizationPct}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            className="rounded-[4px]"
                            disabled={isArchived || mutating}
                            onClick={() => openEditZone(zone)}
                          >
                            Edit Bins
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="rounded-[4px] text-muted-foreground hover:text-destructive"
                            disabled={isArchived || mutating}
                            aria-label={`Remove zone ${zone.code}`}
                            onClick={() => void handleDeleteZone(zone)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filteredZones.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center py-8 text-xs text-muted-foreground"
                    >
                      {branch.zones.length === 0
                        ? 'No storage zones configured yet. Click "Add Storage Zone" to define aisles and bins.'
                        : `No zones match "${zoneQuery}".`}
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Panel 2: Branch Inventory */}
          <TabsContent value="inventory">
            <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs text-muted-foreground">
                  Live stock levels, reservations, and reorder health at {branch.name}
                </p>
                <div className="flex items-center gap-1.5">
                  <Checkbox
                    id="branch-instock-only"
                    checked={inStockOnly}
                    onCheckedChange={(v) => setInStockOnly(Boolean(v))}
                  />
                  <Label
                    htmlFor="branch-instock-only"
                    className="text-xs font-normal text-muted-foreground cursor-pointer"
                  >
                    In-stock only ({detail.storedSkuCount})
                  </Label>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative w-56">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    type="search"
                    value={inventoryQuery}
                    onChange={(e) => setInventoryQuery(e.target.value)}
                    placeholder="Filter SKUs..."
                    className="pl-8 h-8 text-xs rounded-[4px]"
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-[4px] h-8 gap-1.5 text-xs"
                  nativeButton={false}
                  render={<Link to="/inventory" />}
                >
                  <span>Open Full Inventory</span>
                  <ExternalLink className="size-3" />
                </Button>
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">SKU</TableHead>
                  <TableHead className="text-[11px] uppercase">Product</TableHead>
                  <TableHead className="text-[11px] uppercase">Category</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">On Hand</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Reserved</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Available</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Reorder Pt</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Stock Value</TableHead>
                  <TableHead className="text-[11px] uppercase">Health</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInventory.map((item) => (
                  <TableRow key={item.itemId}>
                    <TableCell className="font-mono text-xs">
                      <Link
                        to="/items/$itemId"
                        params={{ itemId: item.itemId }}
                        className="text-primary hover:underline font-semibold"
                      >
                        {item.sku}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs font-medium">{item.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{item.category}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {item.onHandQty.toLocaleString()} {item.unit}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {item.reservedQty.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {item.availableQty.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {item.reorderPoint}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatCurrency(item.stockValueCents / 100, item.currency)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={getStockHealth(item.onHandQty, item.reorderPoint)} />
                    </TableCell>
                  </TableRow>
                ))}
                {filteredInventory.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="text-center py-8 text-xs text-muted-foreground"
                    >
                      No catalog items match your filter at this branch.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Panel 3: Inbound Receptions & Stock Transfers */}
          <TabsContent value="logistics" className="divide-y divide-border">
            <div>
              <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold">Open Inbound Purchase Orders</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Pending and partially received vendor shipments routed to {branch.code}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-[4px] h-8 gap-1.5 text-xs"
                  nativeButton={false}
                  render={<Link to="/reception" />}
                >
                  <span>Goods Reception Queue</span>
                  <ExternalLink className="size-3" />
                </Button>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">PO Number</TableHead>
                    <TableHead className="text-[11px] uppercase">Supplier</TableHead>
                    <TableHead className="text-[11px] uppercase">Expected</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Order Total</TableHead>
                    <TableHead className="text-[11px] uppercase">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.inboundPurchaseOrders.map((po) => (
                    <TableRow key={po.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/purchase-orders/$poId"
                          params={{ poId: po.id }}
                          className="text-primary hover:underline font-semibold"
                        >
                          {po.poNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs">
                        <Link
                          to="/suppliers/$supplierId"
                          params={{ supplierId: po.supplierId }}
                          className="hover:text-primary font-medium"
                        >
                          {po.supplierName}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateShort(po.expectedAt)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {formatCurrency(po.totalCents / 100, po.currency)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={po.statusLabel} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {detail.inboundPurchaseOrders.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="text-center py-6 text-xs text-muted-foreground"
                      >
                        No open inbound purchase orders for {branch.code}.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>

            <div>
              <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold">Inter-Branch Transfers</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Stock manifests dispatched from or arriving at {branch.code}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-[4px] h-8 gap-1.5 text-xs"
                  nativeButton={false}
                  render={<Link to="/transfers" />}
                >
                  <span>Stock Transfers Hub</span>
                  <ExternalLink className="size-3" />
                </Button>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Manifest</TableHead>
                    <TableHead className="text-[11px] uppercase">Direction</TableHead>
                    <TableHead className="text-[11px] uppercase">Route</TableHead>
                    <TableHead className="text-[11px] uppercase">Priority</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Units</TableHead>
                    <TableHead className="text-[11px] uppercase">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.transfers.map((tr) => (
                    <TableRow key={tr.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/manifests/$manifestId"
                          params={{ manifestId: tr.id }}
                          className="text-primary hover:underline font-semibold"
                        >
                          {tr.transferNumber}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          label={tr.direction === 'INBOUND' ? 'Inbound' : 'Outbound'}
                          tone={tr.direction === 'INBOUND' ? 'info' : 'neutral'}
                          showDot={false}
                        />
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        {tr.fromLocationCode} → {tr.toLocationCode}
                      </TableCell>
                      <TableCell className="text-xs">
                        {formatTransferPriorityLabel(tr.priority)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {tr.totalReceivedQty}/{tr.totalRequestedQty}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={formatTransferStatusLabel(tr.status)} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {detail.transfers.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="text-center py-6 text-xs text-muted-foreground"
                      >
                        No transfers recorded for {branch.code} yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* Panel 4: Staff & Permissions */}
          <TabsContent value="staff">
            <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Manage branch supervisors, receiving leads, and primary/secondary facility
                assignments
              </p>
              <Button
                type="button"
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs"
                disabled={detail.unassignedStaff.length === 0 || mutating}
                onClick={() => {
                  setSelectedStaffId(detail.unassignedStaff[0]?.id ?? '');
                  setAssignScope('Secondary');
                  setAssignZones('All Active Zones');
                  setAssignStaffOpen(true);
                }}
              >
                <UserPlus className="size-3.5" />
                <span>Assign Staff</span>
              </Button>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Code</TableHead>
                  <TableHead className="text-[11px] uppercase">Staff Member</TableHead>
                  <TableHead className="text-[11px] uppercase">Role</TableHead>
                  <TableHead className="text-[11px] uppercase">Department</TableHead>
                  <TableHead className="text-[11px] uppercase">Zones</TableHead>
                  <TableHead className="text-[11px] uppercase">Scope</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.assignedStaff.map((member) => {
                  const isPrimary = member.scope === 'Primary';
                  return (
                    <TableRow key={member.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/staff/$staffId"
                          params={{ staffId: member.id }}
                          className="text-primary hover:underline font-semibold"
                        >
                          {member.employeeCode || member.id.slice(0, 8)}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Link
                          to="/staff/$staffId"
                          params={{ staffId: member.id }}
                          className="flex items-center gap-2 hover:text-primary"
                        >
                          <span
                            className="size-6 rounded-full text-white inline-flex items-center justify-center text-[10px] font-semibold shrink-0"
                            style={{ backgroundColor: member.avatarColor }}
                          >
                            {member.initials}
                          </span>
                          <div>
                            <p className="text-xs font-semibold">{member.displayName}</p>
                            <p className="text-[11px] text-muted-foreground">{member.workEmail}</p>
                          </div>
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {member.jobTitle || member.employmentLabel}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {member.departmentName}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {member.zones}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          label={isPrimary ? 'Primary Hub' : 'Secondary'}
                          tone={isPrimary ? 'primary' : 'neutral'}
                          showDot={false}
                        />
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={member.statusLabel} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="rounded-[4px] gap-1 text-xs text-muted-foreground hover:text-destructive"
                          disabled={mutating}
                          onClick={() => void handleUnassignStaff(member)}
                          aria-label={`Remove ${member.displayName} from ${branch.code}`}
                        >
                          <UserMinus className="size-3.5" />
                          <span>Remove</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {detail.assignedStaff.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="text-center py-8 text-xs text-muted-foreground"
                    >
                      No staff members assigned to {branch.code} yet. Click "Assign Staff" to add
                      team coverage.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Panel 5: Branch Settings */}
          <TabsContent value="settings" className="p-5 space-y-6">
            <form
              onSubmit={(e) => void handleSaveSettings(e)}
              className="max-w-4xl flex flex-col gap-5"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="br-name" className="text-xs">
                    Branch Name *
                  </Label>
                  <Input
                    id="br-name"
                    required
                    disabled={isArchived}
                    value={settingsName}
                    onChange={(e) => setSettingsName(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-code" className="text-xs">
                    Branch Code *
                  </Label>
                  <Input
                    id="br-code"
                    required
                    disabled={isArchived}
                    value={settingsCode}
                    onChange={(e) => setSettingsCode(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-type" className="text-xs">
                    Facility Type
                  </Label>
                  <Select
                    value={settingsType}
                    onValueChange={(v) => v && setSettingsType(v as BranchType)}
                    disabled={isArchived}
                  >
                    <SelectTrigger id="br-type" className="h-9 rounded-[4px] text-xs w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Hub">Wholesale Hub</SelectItem>
                      <SelectItem value="Flagship">Flagship</SelectItem>
                      <SelectItem value="Retail">Retail</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-manager" className="text-xs">
                    Branch Manager
                  </Label>
                  <Select
                    value={settingsManagerId}
                    onValueChange={(v) => v && setSettingsManagerId(v)}
                    disabled={isArchived}
                  >
                    <SelectTrigger id="br-manager" className="h-9 rounded-[4px] text-xs w-full">
                      <SelectValue placeholder="Unassigned">
                        {settingsManagerId === 'NONE'
                          ? 'Unassigned'
                          : allAssignableStaff.find((s) => s.id === settingsManagerId)?.displayName}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Unassigned</SelectItem>
                      {allAssignableStaff.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.displayName} {s.jobTitle ? `(${s.jobTitle})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-default-zone" className="text-xs">
                    Default Receiving Zone
                  </Label>
                  <Select
                    value={settingsDefaultZone}
                    onValueChange={(v) => v && setSettingsDefaultZone(v)}
                    disabled={isArchived}
                  >
                    <SelectTrigger
                      id="br-default-zone"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue placeholder="No default zone">
                        {(() => {
                          if (settingsDefaultZone === 'NONE') return 'No default zone';
                          const z = branch.zones.find((zone) => zone.code === settingsDefaultZone);
                          return z ? `${z.code} — ${z.name}` : settingsDefaultZone;
                        })()}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">No default zone</SelectItem>
                      {branch.zones.map((z) => (
                        <SelectItem key={z.id} value={z.code}>
                          {z.code} — {z.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-hours" className="text-xs">
                    Operating Hours
                  </Label>
                  <Input
                    id="br-hours"
                    disabled={isArchived}
                    value={settingsHours}
                    onChange={(e) => setSettingsHours(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-address" className="text-xs">
                    Street Address
                  </Label>
                  <Input
                    id="br-address"
                    disabled={isArchived}
                    value={settingsAddress}
                    onChange={(e) => setSettingsAddress(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="br-city" className="text-xs">
                      City
                    </Label>
                    <Input
                      id="br-city"
                      disabled={isArchived}
                      value={settingsCity}
                      onChange={(e) => setSettingsCity(e.target.value)}
                      className="h-9 rounded-[4px] text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="br-state" className="text-xs">
                      State / Region
                    </Label>
                    <Input
                      id="br-state"
                      disabled={isArchived}
                      value={settingsState}
                      onChange={(e) => setSettingsState(e.target.value)}
                      className="h-9 rounded-[4px] text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="br-postal" className="text-xs">
                      Postal Code
                    </Label>
                    <Input
                      id="br-postal"
                      disabled={isArchived}
                      value={settingsPostal}
                      onChange={(e) => setSettingsPostal(e.target.value)}
                      className="h-9 rounded-[4px] text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="br-country" className="text-xs">
                      Country
                    </Label>
                    <Input
                      id="br-country"
                      disabled={isArchived}
                      value={settingsCountry}
                      onChange={(e) => setSettingsCountry(e.target.value)}
                      className="h-9 rounded-[4px] text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="br-phone" className="text-xs">
                      Phone
                    </Label>
                    <Input
                      id="br-phone"
                      disabled={isArchived}
                      value={settingsPhone}
                      onChange={(e) => setSettingsPhone(e.target.value)}
                      className="h-9 rounded-[4px] text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="br-email" className="text-xs">
                      Email
                    </Label>
                    <Input
                      id="br-email"
                      type="email"
                      disabled={isArchived}
                      value={settingsEmail}
                      onChange={(e) => setSettingsEmail(e.target.value)}
                      className="h-9 rounded-[4px] text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="br-cap" className="text-xs">
                      Total Capacity (Units)
                    </Label>
                    <Input
                      id="br-cap"
                      type="number"
                      min={100}
                      disabled={isArchived}
                      value={settingsCapacityTotal}
                      onChange={(e) => setSettingsCapacityTotal(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="br-alert" className="text-xs">
                      Alert Threshold (%)
                    </Label>
                    <Input
                      id="br-alert"
                      type="number"
                      min={50}
                      max={100}
                      disabled={isArchived}
                      value={settingsAlertPct}
                      onChange={(e) => setSettingsAlertPct(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-4 border-t border-border">
                <div className="flex items-center justify-between gap-4 p-3.5 rounded-[4px] border border-border bg-surface-subtle">
                  <div>
                    <p className="text-xs font-semibold">Allow Inter-Branch Transfers</p>
                    <p className="text-[11px] text-muted-foreground">
                      Enable retail storefronts to request direct stock replenishment from this
                      location
                    </p>
                  </div>
                  <Switch
                    checked={allowTransfers}
                    disabled={isArchived}
                    onCheckedChange={setAllowTransfers}
                    aria-label="Allow inter-branch transfers"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 p-3.5 rounded-[4px] border border-border bg-surface-subtle">
                  <div>
                    <p className="text-xs font-semibold">Auto-Generate Low Stock Alerts</p>
                    <p className="text-[11px] text-muted-foreground">
                      Notify procurement leads when zone inventory drops below safety stock
                    </p>
                  </div>
                  <Switch
                    checked={autoLowStockAlerts}
                    disabled={isArchived}
                    onCheckedChange={setAutoLowStockAlerts}
                    aria-label="Auto-generate low stock alerts"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 p-3.5 rounded-[4px] border border-border bg-surface-subtle">
                  <div>
                    <p className="text-xs font-semibold">Default Organization Location</p>
                    <p className="text-[11px] text-muted-foreground">
                      Pre-select this location automatically for new purchase orders and stock ops
                    </p>
                  </div>
                  <Switch
                    checked={settingsIsDefault}
                    disabled={isArchived || branch.apiStatus !== 'ACTIVE'}
                    onCheckedChange={setSettingsIsDefault}
                    aria-label="Default organization location"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
                <Button
                  type="submit"
                  size="sm"
                  className="rounded-[4px] h-8 gap-1.5 text-xs"
                  disabled={isArchived || mutating}
                >
                  {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                  <span>Save Branch Settings</span>
                </Button>

                <div className="flex flex-wrap items-center gap-2">
                  {!isArchived ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={mutating}
                        onClick={() => void handleToggleBranchStatus()}
                        className="rounded-[4px] h-8 text-xs"
                      >
                        {branch.apiStatus === 'ACTIVE'
                          ? 'Switch to Maintenance Mode'
                          : 'Restore Operational Status'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={mutating}
                        onClick={() => void handleArchive()}
                        className="rounded-[4px] h-8 gap-1.5 text-xs text-destructive hover:text-destructive hover:border-destructive/40"
                      >
                        <Archive className="size-3.5" />
                        <span>Archive Location</span>
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={mutating}
                      onClick={() => void handleRestore()}
                      className="rounded-[4px] h-8 gap-1.5 text-xs"
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Restore Location</span>
                    </Button>
                  )}
                </div>
              </div>
            </form>

            {detail.auditLogs.length > 0 ? (
              <div className="max-w-4xl pt-4 border-t border-border space-y-2">
                <h3 className="text-xs font-semibold">Recent Location Audit Events</h3>
                <div className="rounded-[4px] border border-border divide-y divide-border">
                  {detail.auditLogs.slice(0, 6).map((entry) => (
                    <div
                      key={entry.id}
                      className="px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <span className="font-medium">{entry.summary}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {formatDateShort(entry.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </TabsContent>
        </Tabs>
      </section>

      {/* Create / Edit Storage Zone Sheet */}
      <Sheet open={zoneSheetOpen} onOpenChange={setZoneSheetOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">
              {editingZoneId ? `Edit Zone ${zoneCode}` : 'Add Storage Zone'}
            </SheetTitle>
            <SheetDescription>
              Configure rack capacity, temperature target, and bin range for {branch.code}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={(e) => void handleSaveZone(e)} className="flex flex-col gap-4 px-4 py-2">
            {zoneFormError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {zoneFormError}
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="zone-code" className="text-xs">
                  Zone Code *
                </Label>
                <Input
                  id="zone-code"
                  required
                  value={zoneCode}
                  onChange={(e) => setZoneCode(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="zone-status" className="text-xs">
                  Status
                </Label>
                <Select
                  value={zoneStatus}
                  onValueChange={(v) => v && setZoneStatus(v as ZoneStatus)}
                >
                  <SelectTrigger id="zone-status" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Operational">Operational</SelectItem>
                    <SelectItem value="Near Full">Near Full</SelectItem>
                    <SelectItem value="Receiving">Receiving</SelectItem>
                    <SelectItem value="QA Hold">QA Hold</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="zone-name" className="text-xs">
                Zone Name *
              </Label>
              <Input
                id="zone-name"
                required
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder="e.g. Climate-Controlled Apparel"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="zone-bin-range" className="text-xs">
                Bin Range
              </Label>
              <Input
                id="zone-bin-range"
                value={zoneBinRange}
                onChange={(e) => setZoneBinRange(e.target.value)}
                placeholder="e.g. A01-01 → A01-48"
                className="h-9 rounded-[4px] font-mono text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="zone-racks" className="text-xs">
                  Racks
                </Label>
                <Input
                  id="zone-racks"
                  type="number"
                  min={1}
                  value={zoneRacks}
                  onChange={(e) => setZoneRacks(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="zone-util" className="text-xs">
                  Utilization %
                </Label>
                <Input
                  id="zone-util"
                  type="number"
                  min={0}
                  max={100}
                  value={zoneUtilPct}
                  onChange={(e) => setZoneUtilPct(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="zone-temp" className="text-xs">
                  Temperature
                </Label>
                <Input
                  id="zone-temp"
                  value={zoneTemp}
                  onChange={(e) => setZoneTemp(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setZoneSheetOpen(false)}
                disabled={mutating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating} className="gap-1.5">
                {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Save Zone</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Assign Staff to Branch Sheet */}
      <Sheet open={assignStaffOpen} onOpenChange={setAssignStaffOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Assign Staff to {branch.code}</SheetTitle>
            <SheetDescription>
              Assign primary or secondary operational access for an active team member.
            </SheetDescription>
          </SheetHeader>
          <form
            onSubmit={(e) => void handleAssignStaff(e)}
            className="flex flex-col gap-4 px-4 py-2"
          >
            <div className="space-y-1.5">
              <Label htmlFor="assign-staff-member" className="text-xs">
                Select Team Member
              </Label>
              <Select value={selectedStaffId} onValueChange={(v) => v && setSelectedStaffId(v)}>
                <SelectTrigger
                  id="assign-staff-member"
                  className="h-9 rounded-[4px] text-xs w-full"
                >
                  <SelectValue placeholder="Select team member">
                    {detail.unassignedStaff.find((s) => s.id === selectedStaffId)?.displayName}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {detail.unassignedStaff.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.displayName} ({s.jobTitle || s.departmentName})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="assign-staff-scope" className="text-xs">
                Assignment Scope
              </Label>
              <Select
                value={assignScope}
                onValueChange={(v) => v && setAssignScope(v as 'Primary' | 'Secondary')}
              >
                <SelectTrigger id="assign-staff-scope" className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Secondary">Secondary Branch Access</SelectItem>
                  <SelectItem value="Primary">Primary Home Location</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="assign-staff-zones" className="text-xs">
                Authorized Zones
              </Label>
              <Input
                id="assign-staff-zones"
                value={assignZones}
                onChange={(e) => setAssignZones(e.target.value)}
                placeholder="All Active Zones"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignStaffOpen(false)}
                disabled={mutating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating || !selectedStaffId} className="gap-1.5">
                {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Assign to Branch</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
