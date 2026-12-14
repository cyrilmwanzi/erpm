import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  ArrowRightLeft,
  Clock,
  ExternalLink,
  Layers,
  MapPin,
  Package,
  Plus,
  QrCode,
  Search,
  Truck,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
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
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getStockHealth } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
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

function BranchDetailPage() {
  const { branchId } = Route.useParams();
  const { state, dispatch } = useWorkspace();
  const branch = state.branches.find((b) => b.id === branchId);

  const [zoneQuery, setZoneQuery] = React.useState('');
  const [inventoryQuery, setInventoryQuery] = React.useState('');
  const [feedback, setFeedback] = React.useState<string | null>(null);

  // Zone Create/Edit Sheet
  const [zoneSheetOpen, setZoneSheetOpen] = React.useState(false);
  const [editingZoneId, setEditingZoneId] = React.useState<string | null>(null);
  const [zoneCode, setZoneCode] = React.useState('');
  const [zoneName, setZoneName] = React.useState('');
  const [zoneTemp, setZoneTemp] = React.useState('20°C');
  const [zoneRacks, setZoneRacks] = React.useState('24');
  const [zoneBinRange, setZoneBinRange] = React.useState('');
  const [zoneUtilPct, setZoneUtilPct] = React.useState('75');
  const [zoneStatus, setZoneStatus] = React.useState<ZoneStatus>('Operational');

  // Assign Staff Sheet
  const [assignStaffOpen, setAssignStaffOpen] = React.useState(false);
  const [selectedStaffId, setSelectedStaffId] = React.useState(state.staff[0]?.id ?? '');

  // Branch Settings Form
  const [settingsName, setSettingsName] = React.useState('');
  const [settingsType, setSettingsType] = React.useState<BranchType>('Hub');
  const [settingsCity, setSettingsCity] = React.useState('');
  const [settingsAddress, setSettingsAddress] = React.useState('');
  const [settingsHours, setSettingsHours] = React.useState('Mon–Sat, 06:00–20:00 EST');
  const [settingsDefaultZone, setSettingsDefaultZone] = React.useState('');
  const [settingsAlertPct, setSettingsAlertPct] = React.useState('90');
  const [settingsCapacityTotal, setSettingsCapacityTotal] = React.useState('10000');
  const [allowTransfers, setAllowTransfers] = React.useState(true);
  const [autoLowStockAlerts, setAutoLowStockAlerts] = React.useState(true);

  React.useEffect(() => {
    if (!branch) return;
    setSettingsName(branch.name);
    setSettingsType(branch.type);
    setSettingsCity(branch.city);
    setSettingsAddress(branch.address);
    setSettingsHours(branch.operatingHours ?? 'Mon–Sat, 06:00–20:00 EST');
    setSettingsDefaultZone(branch.defaultReceivingZone ?? branch.zones[0]?.code ?? '');
    setSettingsAlertPct(String(branch.capacityAlertThreshold ?? 90));
    setSettingsCapacityTotal(String(branch.capacityTotal));
    setAllowTransfers(branch.allowInterBranchTransfers ?? true);
    setAutoLowStockAlerts(branch.autoLowStockAlerts ?? true);
  }, [branch]);

  if (!branch) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Branch {branchId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/branches" />}>
          Back to Branches
        </Button>
      </div>
    );
  }

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const manager = state.staff.find((s) => s.id === branch.managerId);
  const branchStaff = state.staff.filter(
    (s) => s.branchId === branch.id || s.assignedBranches?.some((a) => a.branchId === branch.id),
  );
  const unassignedStaff = state.staff.filter(
    (s) => s.branchId !== branch.id && !s.assignedBranches?.some((a) => a.branchId === branch.id),
  );
  const physicalItems = state.items.filter((i) => i.type !== 'service');
  const branchItems = physicalItems.filter((item) =>
    `${item.id} ${item.sku} ${item.name} ${item.category}`
      .toLowerCase()
      .includes(inventoryQuery.trim().toLowerCase()),
  );
  const storedSkuCount = physicalItems.filter((i) => (i.stockByBranch[branch.id] ?? 0) > 0).length;
  const totalUnitsStored = physicalItems.reduce(
    (sum, item) => sum + (item.stockByBranch[branch.id] ?? 0),
    0,
  );
  const utilizationPct =
    branch.capacityTotal > 0 ? Math.round((branch.capacityUsed / branch.capacityTotal) * 100) : 0;
  const inboundReceptions = state.purchaseOrders.filter(
    (po) => po.branchId === branch.id && po.status !== 'Received',
  );

  const filteredZones = branch.zones.filter((zone) =>
    `${zone.code} ${zone.name} ${zone.binRange ?? ''} ${zone.temperature}`
      .toLowerCase()
      .includes(zoneQuery.trim().toLowerCase()),
  );

  const openCreateZone = () => {
    setEditingZoneId(null);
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
    setZoneCode(zone.code);
    setZoneName(zone.name);
    setZoneTemp(zone.temperature);
    setZoneRacks(String(zone.racks));
    setZoneBinRange(zone.binRange ?? `${zone.code}-01 → ${zone.code}-${zone.racks}`);
    setZoneUtilPct(String(zone.utilizationPct));
    setZoneStatus(getZoneStatus(zone));
    setZoneSheetOpen(true);
  };

  const handleSaveZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneCode.trim() || !zoneName.trim()) return;
    const util = Math.max(0, Math.min(100, Number.parseInt(zoneUtilPct, 10) || 0));
    const racks = Math.max(1, Number.parseInt(zoneRacks, 10) || 1);
    dispatch({
      type: 'UPSERT_BRANCH_ZONE',
      branchId: branch.id,
      zone: {
        id: editingZoneId ?? `ZN-${Date.now()}`,
        code: zoneCode.trim().toUpperCase(),
        name: zoneName.trim(),
        temperature: zoneTemp.trim() || '20°C',
        racks,
        binRange: zoneBinRange.trim() || `${zoneCode.trim().toUpperCase()}-01 → ${racks}`,
        utilizationPct: util,
        status: zoneStatus,
      },
    });
    setZoneSheetOpen(false);
    showNotice(
      editingZoneId
        ? `Updated zone ${zoneCode.trim().toUpperCase()}.`
        : `Added new storage zone ${zoneCode.trim().toUpperCase()}.`,
    );
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({
      type: 'UPDATE_BRANCH',
      branchId: branch.id,
      patch: {
        name: settingsName.trim() || branch.name,
        type: settingsType,
        city: settingsCity.trim() || branch.city,
        address: settingsAddress.trim() || branch.address,
        operatingHours: settingsHours.trim() || 'Mon–Sat, 06:00–20:00 EST',
        defaultReceivingZone: settingsDefaultZone,
        capacityAlertThreshold: Math.max(50, Math.min(100, Number(settingsAlertPct) || 90)),
        capacityTotal: Math.max(100, Number(settingsCapacityTotal) || branch.capacityTotal),
        allowInterBranchTransfers: allowTransfers,
        autoLowStockAlerts: autoLowStockAlerts,
      },
    });
    showNotice(`Saved facility settings for ${branch.id}.`);
  };

  const handleToggleBranchStatus = () => {
    const nextStatus = branch.status === 'Operational' ? 'Maintenance' : 'Operational';
    dispatch({
      type: 'UPDATE_BRANCH',
      branchId: branch.id,
      patch: { status: nextStatus },
    });
    showNotice(`Set ${branch.id} operational status to ${nextStatus}.`);
  };

  const handlePrintLabels = () => {
    const manifest = branch.zones
      .map((z) => `${branch.id} | ${z.code} | ${z.name} | ${z.racks} racks (${z.utilizationPct}%)`)
      .join('\n');
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(manifest);
    }
    showNotice(`Prepared ${branch.zones.length} zone barcode labels for ${branch.id}.`);
  };

  const handleAssignStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const target = state.staff.find((s) => s.id === selectedStaffId);
    if (!target) return;
    const existing = target.assignedBranches ?? [
      { branchId: target.branchId, zones: 'Primary Floor', scope: 'Primary' as const },
    ];
    dispatch({
      type: 'UPDATE_STAFF',
      staffId: target.id,
      patch: {
        assignedBranches: [
          ...existing,
          { branchId: branch.id, zones: 'Receiving & Stock', scope: 'Secondary' },
        ],
      },
    });
    setAssignStaffOpen(false);
    showNotice(`Assigned ${target.name} to ${branch.id}.`);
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
            render={<Link to="/branches" />}
          >
            <ArrowLeft className="size-3.5" />
            <span>Branches</span>
          </Button>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono text-primary font-semibold">{branch.id}</span>
            <span className="text-muted-foreground">/</span>
            <h1 className="font-headline text-lg font-bold tracking-tight">{branch.name}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 text-xs"
            onClick={() => {
              dispatch({ type: 'SET_BRANCH', branchId: branch.id });
              showNotice(`Workspace scoped to ${branch.id}.`);
            }}
          >
            Scope Workspace to {branch.id}
          </Button>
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
          <Button
            type="button"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={openCreateZone}
          >
            <Plus className="size-3.5" />
            <span>Add Storage Zone</span>
          </Button>
        </div>
      </div>

      {feedback ? (
        <div className="rounded-[4px] border border-status-success/30 bg-status-success-bg px-3.5 py-2 text-xs font-medium text-status-success-fg">
          {feedback}
        </div>
      ) : null}

      {/* Branch Identity Summary Card */}
      <section className="bg-card border border-border rounded-[6px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-headline text-xl font-bold tracking-tight">{branch.name}</h2>
            <span className="px-2 py-0.5 rounded-[4px] bg-secondary text-secondary-foreground border border-primary/20 text-[11px] font-semibold">
              {branch.type === 'Hub' ? 'Wholesale Hub' : branch.type}
            </span>
            <StatusBadge label={branch.status} />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-3.5" />
              <span>
                {branch.address}, {branch.city}, {branch.state}
              </span>
            </span>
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
                    {manager.name}
                  </Link>
                ) : (
                  branch.managerId
                )}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" />
              <span>{branch.operatingHours ?? 'Mon–Sat, 06:00–20:00 EST'}</span>
            </span>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="rounded-[4px] h-8 gap-1.5 text-xs"
          render={<Link to="/transfers" />}
        >
          <ArrowRightLeft className="size-3.5" />
          <span>New Transfer from Hub</span>
        </Button>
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
            <p className="font-headline text-2xl font-bold tabular-nums">{storedSkuCount}</p>
            <span className="text-xs text-muted-foreground font-mono tabular-nums">
              {totalUnitsStored.toLocaleString()} units
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Storage Utilization</span>
            <Layers className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">{utilizationPct}%</p>
            <span className="text-xs text-muted-foreground tabular-nums">
              {branch.zones.length} active zones
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Inbound Receptions</span>
            <Truck className="size-4 text-status-info" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {inboundReceptions.length}
            </p>
            <span className="text-xs text-muted-foreground">Open PO shipments</span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Assigned Staff</span>
            <Users className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">{branchStaff.length}</p>
            <span className="text-xs text-muted-foreground tabular-nums">
              {branchStaff.filter((s) => s.status === 'Active').length} active operators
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
              <TabBadge>{physicalItems.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="staff">
              <span>Staff &amp; Permissions</span>
              <TabBadge>{branchStaff.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="settings">Branch Settings</TabsTrigger>
          </TabsList>

          {/* Panel 1: Storage Zones & Bins */}
          <TabsContent value="zones">
            <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Configure aisle racks, pick bins, staging docks, and capacity thresholds for{' '}
                <span className="font-mono text-foreground">{branch.id}</span>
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
                  <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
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
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          className="rounded-[4px]"
                          onClick={() => openEditZone(zone)}
                        >
                          Edit Bins
                        </Button>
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
                      No zones match "{zoneQuery}".
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Panel 2: Branch Inventory */}
          <TabsContent value="inventory">
            <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Live SKU stock levels and reorder thresholds assigned to {branch.name}
              </p>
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
                  <TableHead className="text-[11px] uppercase text-right">Reorder Pt</TableHead>
                  <TableHead className="text-[11px] uppercase">Health</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branchItems.map((item) => {
                  const qty = item.stockByBranch[branch.id] ?? 0;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/items/$itemId"
                          params={{ itemId: item.id }}
                          className="text-primary hover:underline font-semibold"
                        >
                          {item.id}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs font-medium">{item.name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {item.category}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {qty} {item.unit}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                        {item.reorderPoint}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={getStockHealth(qty, item.reorderPoint)} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Panel 3: Staff & Permissions */}
          <TabsContent value="staff">
            <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Manage branch supervisors, receiving leads, and zone-level access permissions
              </p>
              <Button
                type="button"
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs"
                disabled={unassignedStaff.length === 0}
                onClick={() => {
                  setSelectedStaffId(unassignedStaff[0]?.id ?? '');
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
                  <TableHead className="text-[11px] uppercase">ID</TableHead>
                  <TableHead className="text-[11px] uppercase">Staff Member</TableHead>
                  <TableHead className="text-[11px] uppercase">Role</TableHead>
                  <TableHead className="text-[11px] uppercase">Department</TableHead>
                  <TableHead className="text-[11px] uppercase">Scope</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branchStaff.map((member) => {
                  const isPrimary = member.branchId === branch.id;
                  return (
                    <TableRow key={member.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/staff/$staffId"
                          params={{ staffId: member.id }}
                          className="text-primary hover:underline font-semibold"
                        >
                          {member.id}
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
                          <span className="text-xs font-semibold">{member.name}</span>
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{member.role}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {member.department}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          label={isPrimary ? 'Primary Hub' : 'Secondary'}
                          tone={isPrimary ? 'primary' : 'neutral'}
                          showDot={false}
                        />
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={member.status} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Panel 4: Branch Settings */}
          <TabsContent value="settings" className="p-5">
            <form onSubmit={handleSaveSettings} className="max-w-4xl flex flex-col gap-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="br-name" className="text-xs">
                    Branch Name
                  </Label>
                  <Input
                    id="br-name"
                    value={settingsName}
                    onChange={(e) => setSettingsName(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-code" className="text-xs">
                    Branch Code
                  </Label>
                  <Input
                    id="br-code"
                    value={branch.id}
                    readOnly
                    className="h-9 rounded-[4px] font-mono text-xs bg-muted text-muted-foreground"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Facility Type</Label>
                  <Select
                    value={settingsType}
                    onValueChange={(v) => v && setSettingsType(v as BranchType)}
                  >
                    <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Hub">Hub</SelectItem>
                      <SelectItem value="Flagship">Flagship</SelectItem>
                      <SelectItem value="Retail">Retail</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Default Receiving Zone</Label>
                  <Select
                    value={settingsDefaultZone}
                    onValueChange={(v) => v && setSettingsDefaultZone(v)}
                  >
                    <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {branch.zones.map((z) => (
                        <SelectItem key={z.id} value={z.code}>
                          {z.code} — {z.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-city" className="text-xs">
                    City
                  </Label>
                  <Input
                    id="br-city"
                    value={settingsCity}
                    onChange={(e) => setSettingsCity(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-address" className="text-xs">
                    Street Address
                  </Label>
                  <Input
                    id="br-address"
                    value={settingsAddress}
                    onChange={(e) => setSettingsAddress(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="br-hours" className="text-xs">
                    Operating Hours
                  </Label>
                  <Input
                    id="br-hours"
                    value={settingsHours}
                    onChange={(e) => setSettingsHours(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="br-cap" className="text-xs">
                      Total Capacity
                    </Label>
                    <Input
                      id="br-cap"
                      type="number"
                      min={100}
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
                      Enable retail storefronts to request direct stock replenishment from this hub
                    </p>
                  </div>
                  <Switch
                    checked={allowTransfers}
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
                    onCheckedChange={setAutoLowStockAlerts}
                    aria-label="Auto-generate low stock alerts"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
                <Button type="submit" size="sm" className="rounded-[4px] h-8 text-xs">
                  Save Branch Settings
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleToggleBranchStatus}
                  className="rounded-[4px] h-8 text-xs text-destructive hover:text-destructive hover:border-destructive/40"
                >
                  {branch.status === 'Operational'
                    ? 'Switch to Maintenance Mode'
                    : 'Restore Operational Status'}
                </Button>
              </div>
            </form>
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
              Configure rack capacity, temperature target, and bin range for {branch.id}.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSaveZone} className="flex flex-col gap-4 px-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Zone Code *</Label>
                <Input
                  required
                  value={zoneCode}
                  onChange={(e) => setZoneCode(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={zoneStatus}
                  onValueChange={(v) => v && setZoneStatus(v as ZoneStatus)}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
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
              <Label className="text-xs">Zone Name *</Label>
              <Input
                required
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder="e.g. Climate-Controlled Apparel"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Bin Range</Label>
              <Input
                value={zoneBinRange}
                onChange={(e) => setZoneBinRange(e.target.value)}
                placeholder="e.g. A01-01 → A01-48"
                className="h-9 rounded-[4px] font-mono text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Racks</Label>
                <Input
                  type="number"
                  min={1}
                  value={zoneRacks}
                  onChange={(e) => setZoneRacks(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Utilization %</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={zoneUtilPct}
                  onChange={(e) => setZoneUtilPct(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Temperature</Label>
                <Input
                  value={zoneTemp}
                  onChange={(e) => setZoneTemp(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setZoneSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Zone</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Assign Staff to Branch Sheet */}
      <Sheet open={assignStaffOpen} onOpenChange={setAssignStaffOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Assign Staff to {branch.id}</SheetTitle>
            <SheetDescription>
              Grant secondary operational access for an existing team member.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAssignStaff} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Select Team Member</Label>
              <Select value={selectedStaffId} onValueChange={(v) => v && setSelectedStaffId(v)}>
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {unassignedStaff.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setAssignStaffOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Assign to Branch</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
