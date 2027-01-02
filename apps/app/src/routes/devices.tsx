import { Button } from '@scace/ui/button';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@scace/ui/sheet';
import { Skeleton } from '@scace/ui/skeleton';
import { Switch } from '@scace/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { createFileRoute } from '@tanstack/react-router';
import {
  AlertCircle,
  Ban,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  MonitorSmartphone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import {
  createRegisteredDevice,
  type DeviceListResult,
  type DeviceLocationSummary,
  fetchDeviceActivity,
  forceCheckOutDevice,
  formatDeviceStatusLabel,
  formatDeviceTypeLabel,
  formatRelativeLastSeen,
  getApiErrorMessage,
  getDeviceStatusTone,
  issueDeviceSetupToken,
  listDeviceLocations,
  listRegisteredDevices,
  type RegisteredDeviceRecord,
  type RegisteredDeviceType,
  revokeRegisteredDevice,
  type SetupCredentialPayload,
  updateRegisteredDevice,
} from '@/lib/devices-api';
import { hasErpPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/devices')({
  component: DevicesPage,
});

type TypeFilter = 'ALL' | 'POS_TERMINAL' | 'PRODUCTION_KIOSK' | 'OTHER';

const EXPIRY_OPTIONS = [
  { value: '15', label: '15 minutes' },
  { value: '60', label: '1 hour' },
  { value: '240', label: '4 hours' },
  { value: '1440', label: '24 hours' },
];

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function DevicesPage() {
  const { session, organization } = useAuth();
  const canRead = hasErpPermission(session, { device: ['read'] });
  const canCreate = hasErpPermission(session, { device: ['create'] });
  const canUpdate = hasErpPermission(session, { device: ['update'] });
  const canRevoke = hasErpPermission(session, { device: ['revoke'] });
  const canManageCheckIns = hasErpPermission(session, { device: ['manageCheckIns'] });

  const [devices, setDevices] = React.useState<RegisteredDeviceRecord[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [branches, setBranches] = React.useState<DeviceLocationSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [search, setSearch] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<TypeFilter>('ALL');
  const [statusFilter, setStatusFilter] = React.useState<string>('ALL');
  const [branchFilter, setBranchFilter] = React.useState<string>('ALL');

  // Register device dialog
  const [registerOpen, setRegisterOpen] = React.useState(false);
  const [registerName, setRegisterName] = React.useState('');
  const [registerType, setRegisterType] = React.useState<RegisteredDeviceType>('POS_TERMINAL');
  const [registerLocationId, setRegisterLocationId] = React.useState('');
  const [registerCode, setRegisterCode] = React.useState('');
  const [registerExpiryMins, setRegisterExpiryMins] = React.useState('60');
  const [registerRequireCheckIn, setRegisterRequireCheckIn] = React.useState(true);
  const [registerRestrictBranch, setRegisterRestrictBranch] = React.useState(false);
  const [registering, setRegistering] = React.useState(false);

  // One-time setup token reveal dialog (transient in-memory state only)
  const [setupReveal, setSetupReveal] = React.useState<SetupCredentialPayload | null>(null);
  const [copiedField, setCopiedField] = React.useState<'code' | 'token' | null>(null);

  // Token rotation confirmation dialog
  const [tokenTarget, setTokenTarget] = React.useState<RegisteredDeviceRecord | null>(null);
  const [rotateExpiryMins, setRotateExpiryMins] = React.useState('60');
  const [issuingToken, setIssuingToken] = React.useState(false);

  // Detail drawer
  const [selectedDevice, setSelectedDevice] = React.useState<RegisteredDeviceRecord | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editLocationId, setEditLocationId] = React.useState('');
  const [editRequireCheckIn, setEditRequireCheckIn] = React.useState(true);
  const [editRestrictBranch, setEditRestrictBranch] = React.useState(false);
  const [editIdleTimeout, setEditIdleTimeout] = React.useState('30');
  const [savingDevice, setSavingDevice] = React.useState(false);
  const [activityLoading, setActivityLoading] = React.useState(false);
  const [activityRows, setActivityRows] = React.useState<
    Array<{
      id: string;
      status: string;
      checkInMethod: string;
      checkedInAt: string;
      checkedOutAt: string | null;
      staffName: string;
      employeeCode: string | null;
    }>
  >([]);

  // Revoke confirmation dialog
  const [revokeTarget, setRevokeTarget] = React.useState<RegisteredDeviceRecord | null>(null);
  const [revokeReason, setRevokeReason] = React.useState('');
  const [revoking, setRevoking] = React.useState(false);
  const [checkingOutId, setCheckingOutId] = React.useState<string | null>(null);
  const [togglingStatusId, setTogglingStatusId] = React.useState<string | null>(null);

  const loadDevices = React.useCallback(
    async (cursor?: string) => {
      if (!session || !isSessionAuthenticated(session) || !organization?.id || !canRead) return;
      if (cursor) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);
      try {
        const res: DeviceListResult = await listRegisteredDevices(session, {
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        if (cursor) {
          setDevices((prev) => [...prev, ...res.items]);
        } else {
          setDevices(res.items);
        }
        setNextCursor(res.nextCursor);
      } catch (err) {
        setLoadError(getApiErrorMessage(err, 'Unable to load registered devices.'));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [session, organization?.id, canRead],
  );

  React.useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  React.useEffect(() => {
    if (!session || !isSessionAuthenticated(session) || !organization?.id || !canRead) return;
    let cancelled = false;
    void listDeviceLocations(session)
      .then((res) => {
        if (!cancelled) {
          setBranches(res);
          setRegisterLocationId((prev) => prev || res[0]?.id || '');
        }
      })
      .catch(() => {
        // Branch filter degrades gracefully if branch list fails
      });
    return () => {
      cancelled = true;
    };
  }, [session, organization?.id, canRead]);

  const openDeviceDetail = React.useCallback(
    async (device: RegisteredDeviceRecord) => {
      setSelectedDevice(device);
      setEditName(device.name);
      setEditLocationId(device.locationId ?? '');
      setEditRequireCheckIn(device.requireUserCheckIn);
      setEditRestrictBranch(device.restrictToBranchStaff);
      setEditIdleTimeout(String(device.idleTimeoutMinutes ?? 30));
      setActivityRows([]);
      if (!session || !isSessionAuthenticated(session)) return;
      setActivityLoading(true);
      try {
        const res = await fetchDeviceActivity(session, device.id, 20);
        const rows = (res.checkInSessions ?? []).map((entry) => ({
          id: String(entry.id),
          status: String(entry.status ?? ''),
          checkInMethod: String(entry.checkInMethod ?? 'PIN'),
          checkedInAt: String(entry.checkedInAt ?? ''),
          checkedOutAt: entry.checkedOutAt ? String(entry.checkedOutAt) : null,
          staffName: String(entry.staff?.displayName ?? 'Operator'),
          employeeCode: entry.staff?.employeeCode ? String(entry.staff.employeeCode) : null,
        }));
        setActivityRows(rows);
      } catch {
        setActivityRows([]);
      } finally {
        setActivityLoading(false);
      }
    },
    [session],
  );

  const filteredDevices = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((device) => {
      if (typeFilter === 'POS_TERMINAL' && device.deviceType !== 'POS_TERMINAL') return false;
      if (typeFilter === 'PRODUCTION_KIOSK' && device.deviceType !== 'PRODUCTION_KIOSK') {
        return false;
      }
      if (
        typeFilter === 'OTHER' &&
        (device.deviceType === 'POS_TERMINAL' || device.deviceType === 'PRODUCTION_KIOSK')
      ) {
        return false;
      }
      if (statusFilter !== 'ALL' && device.status !== statusFilter) return false;
      if (branchFilter !== 'ALL' && device.locationId !== branchFilter) return false;
      if (q) {
        const haystack = [
          device.name,
          device.deviceCode ?? '',
          device.location?.name ?? '',
          device.location?.code ?? '',
          device.checkInSessions?.[0]?.staff?.displayName ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [devices, search, typeFilter, statusFilter, branchFilter]);

  const metrics = React.useMemo(() => {
    const nonRevoked = devices.filter((d) => d.status !== 'REVOKED');
    return {
      total: nonRevoked.length,
      active: devices.filter((d) => d.status === 'ACTIVE').length,
      pending: devices.filter((d) => d.status === 'PENDING_INITIALIZATION').length,
      checkedIn: devices.filter((d) => (d.checkInSessions?.length ?? 0) > 0).length,
    };
  }, [devices]);

  const handleCopy = async (value: string, field: 'code' | 'token') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      toast.success(field === 'code' ? 'Setup code copied.' : 'Setup token copied.');
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      toast.error('Clipboard access is unavailable. Select and copy the value manually.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !isSessionAuthenticated(session)) return;
    if (!registerName.trim()) {
      toast.error('Enter a device name.');
      return;
    }
    if (!registerLocationId) {
      toast.error('Select a branch location.');
      return;
    }
    setRegistering(true);
    try {
      const created = await createRegisteredDevice(session, {
        name: registerName.trim(),
        deviceType: registerType,
        locationId: registerLocationId,
        ...(registerCode.trim() ? { deviceCode: registerCode.trim().toUpperCase() } : {}),
        setupExpiresInMinutes: Number(registerExpiryMins) || 60,
        requireUserCheckIn: registerRequireCheckIn,
        restrictToBranchStaff: registerRestrictBranch,
      });
      setRegisterOpen(false);
      setRegisterName('');
      setRegisterCode('');
      setSetupReveal(created);
      toast.success(`${created.deviceName} registered. Share the setup code with the desktop app.`);
      void loadDevices();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to register device.'));
    } finally {
      setRegistering(false);
    }
  };

  const handleIssueSetupToken = async () => {
    if (!tokenTarget || !session || !isSessionAuthenticated(session)) return;
    setIssuingToken(true);
    try {
      const issued = await issueDeviceSetupToken(
        session,
        tokenTarget,
        Number(rotateExpiryMins) || 60,
      );
      setTokenTarget(null);
      setSetupReveal(issued);
      toast.success(`New setup token generated for ${issued.deviceName}.`);
      void loadDevices();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to generate setup token.'));
    } finally {
      setIssuingToken(false);
    }
  };

  const handleSaveDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDevice || !session || !isSessionAuthenticated(session)) return;
    if (!editName.trim()) {
      toast.error('Device name cannot be empty.');
      return;
    }
    setSavingDevice(true);
    try {
      const updated = await updateRegisteredDevice(session, selectedDevice.id, {
        name: editName.trim(),
        ...(editLocationId ? { locationId: editLocationId } : {}),
        requireUserCheckIn: editRequireCheckIn,
        restrictToBranchStaff: editRestrictBranch,
        idleTimeoutMinutes: Math.max(0, Math.min(480, Number(editIdleTimeout) || 0)),
      });
      setSelectedDevice(updated);
      setDevices((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      toast.success('Device settings saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update device settings.'));
    } finally {
      setSavingDevice(false);
    }
  };

  const handleToggleSuspend = async (device: RegisteredDeviceRecord) => {
    if (!session || !isSessionAuthenticated(session)) return;
    const nextStatus = device.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    setTogglingStatusId(device.id);
    try {
      const updated = await updateRegisteredDevice(session, device.id, { status: nextStatus });
      setDevices((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      if (selectedDevice?.id === updated.id) {
        setSelectedDevice(updated);
      }
      toast.success(
        nextStatus === 'SUSPENDED' ? `${device.name} suspended.` : `${device.name} reactivated.`,
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update device status.'));
    } finally {
      setTogglingStatusId(null);
    }
  };

  const handleForceCheckOut = async (device: RegisteredDeviceRecord) => {
    if (!session || !isSessionAuthenticated(session)) return;
    setCheckingOutId(device.id);
    try {
      await forceCheckOutDevice(session, device.id, 'Signed out by administrator');
      toast.success(`Signed out active operator from ${device.name}.`);
      await loadDevices();
      if (selectedDevice?.id === device.id) {
        setSelectedDevice((prev) => (prev ? { ...prev, checkInSessions: [] } : null));
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to sign out active operator.'));
    } finally {
      setCheckingOutId(null);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget || !session || !isSessionAuthenticated(session)) return;
    setRevoking(true);
    try {
      await revokeRegisteredDevice(
        session,
        revokeTarget.id,
        revokeReason.trim() || 'Revoked by administrator',
      );
      toast.success(`${revokeTarget.name} revoked.`);
      if (selectedDevice?.id === revokeTarget.id) {
        setSelectedDevice(null);
      }
      setRevokeTarget(null);
      setRevokeReason('');
      await loadDevices();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to revoke device.'));
    } finally {
      setRevoking(false);
    }
  };

  if (!canRead) {
    return (
      <AccessDeniedState
        title="Device Management Restricted"
        description="You need device read permissions to view connected POS terminals, Production kiosks, and provisioning controls."
        requiredRoleHint="Requires permission: device:read"
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Devices
          </h1>
          <p className="text-xs text-muted-foreground max-w-2xl">
            Manage connected POS terminals and Production kiosks, and generate one-time setup tokens
            for desktop apps so staff can sign in with their PIN.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={() => void loadDevices()} disabled={loading}>
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          {canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setRegisterLocationId((prev) => prev || branches[0]?.id || '');
                setRegisterOpen(true);
              }}
            >
              <Plus className="size-3.5" />
              <span>Register Device</span>
            </Button>
          )}
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Devices', value: metrics.total, helper: 'Excluding revoked' },
          { label: 'Active', value: metrics.active, helper: 'Provisioned & ready' },
          { label: 'Pending Setup', value: metrics.pending, helper: 'Awaiting desktop code' },
          { label: 'Checked In Now', value: metrics.checkedIn, helper: 'Active operator PIN' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[6px] border border-border bg-card px-4 py-3.5 flex flex-col gap-1"
          >
            <span className="text-xs text-muted-foreground">{item.label}</span>
            <span className="font-headline text-2xl font-semibold text-foreground tabular-nums">
              {loading ? '—' : item.value}
            </span>
            <span className="text-[11px] text-muted-foreground">{item.helper}</span>
          </div>
        ))}
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-[4px] border border-border bg-surface-subtle p-0.5">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'POS_TERMINAL', label: 'POS Terminals' },
                { id: 'PRODUCTION_KIOSK', label: 'Production Kiosks' },
                { id: 'OTHER', label: 'Other' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-[3px] whitespace-nowrap transition-colors cursor-pointer',
                  typeFilter === opt.id
                    ? 'bg-card text-foreground border border-border shadow-2xs'
                    : 'text-muted-foreground border border-transparent hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Select value={statusFilter} onValueChange={(v) => v && setStatusFilter(v)}>
            <SelectTrigger className="h-8 w-[148px] text-xs bg-card">
              <SelectValue placeholder="All statuses">
                {
                  (
                    {
                      ALL: 'All statuses',
                      ACTIVE: 'Active',
                      PENDING_INITIALIZATION: 'Pending Setup',
                      SUSPENDED: 'Suspended',
                      REVOKED: 'Revoked',
                    } as Record<string, string>
                  )[statusFilter]
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="PENDING_INITIALIZATION">Pending Setup</SelectItem>
              <SelectItem value="SUSPENDED">Suspended</SelectItem>
              <SelectItem value="REVOKED">Revoked</SelectItem>
            </SelectContent>
          </Select>

          {branches.length > 0 && (
            <Select value={branchFilter} onValueChange={(v) => v && setBranchFilter(v)}>
              <SelectTrigger className="h-8 w-[180px] text-xs bg-card">
                <SelectValue placeholder="All branches">
                  {branchFilter === 'ALL'
                    ? 'All branches'
                    : (branches.find((branch) => branch.id === branchFilter)?.name ??
                      'All branches')}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All branches</SelectItem>
                {branches.map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>
                    {branch.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, branch, or operator..."
            className="pl-8 h-8 text-xs bg-card"
          />
        </div>
      </div>

      {/* Desktop-only provisioning note */}
      <div className="rounded-[6px] border border-border bg-surface-subtle px-4 py-2.5 flex items-center gap-2.5 text-xs text-muted-foreground">
        <MonitorSmartphone className="size-4 text-primary shrink-0" />
        <span>
          Setup codes and tokens are strictly for authorizing{' '}
          <strong className="font-medium text-foreground">desktop POS and Production apps</strong>.
          Web browser sessions use standard account sign-in directly.
        </span>
      </div>

      {/* Main data table */}
      <div className="rounded-[6px] border border-border bg-card overflow-hidden">
        {loadError ? (
          <div className="p-10 flex flex-col items-center text-center gap-3">
            <AlertCircle className="size-6 text-status-error-fg" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">Failed to load devices</p>
              <p className="text-xs text-muted-foreground max-w-md">{loadError}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void loadDevices()}>
              <RefreshCw className="size-3.5" />
              <span>Try Again</span>
            </Button>
          </div>
        ) : loading ? (
          <div className="p-4 space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="grid grid-cols-6 gap-4 items-center py-2">
                <Skeleton className="h-4 w-36 col-span-2" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-16 ml-auto" />
              </div>
            ))}
          </div>
        ) : filteredDevices.length === 0 ? (
          <div className="p-12 flex flex-col items-center text-center gap-3">
            <div className="size-10 rounded-[6px] border border-border bg-surface-subtle flex items-center justify-center text-muted-foreground">
              <Monitor className="size-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                {devices.length === 0 ? 'No devices registered yet' : 'No matching devices'}
              </p>
              <p className="text-xs text-muted-foreground max-w-sm">
                {devices.length === 0
                  ? 'Register your first POS terminal or Production kiosk to generate a one-time setup token for desktop provisioning.'
                  : 'Adjust your search or filters to find registered terminals and kiosks.'}
              </p>
            </div>
            {devices.length === 0 && canCreate && (
              <Button size="sm" onClick={() => setRegisterOpen(true)}>
                <Plus className="size-3.5" />
                <span>Register First Device</span>
              </Button>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Device</TableHead>
                <TableHead className="text-xs">Type</TableHead>
                <TableHead className="text-xs">Branch</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs">Active Operator</TableHead>
                <TableHead className="text-xs">Last Seen</TableHead>
                <TableHead className="text-xs text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDevices.map((device) => {
                const activeSession = device.checkInSessions?.[0];
                const canIssueToken = canCreate && device.status !== 'REVOKED';
                return (
                  <TableRow
                    key={device.id}
                    className="cursor-pointer hover:bg-surface-subtle/70"
                    onClick={() => void openDeviceDetail(device)}
                  >
                    <TableCell className="py-2.5">
                      <div className="font-medium text-xs text-foreground">{device.name}</div>
                      <div className="text-[11px] font-mono text-muted-foreground tabular-nums">
                        {device.deviceCode ?? '—'}
                        {device.appVersion ? ` · v${device.appVersion}` : ''}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDeviceTypeLabel(device.deviceType)}
                    </TableCell>
                    <TableCell className="text-xs text-foreground whitespace-nowrap">
                      {device.location ? (
                        <span>
                          {device.location.name}
                          {device.location.code ? (
                            <span className="text-muted-foreground font-mono text-[11px]">
                              {' '}
                              · {device.location.code}
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <StatusBadge
                        label={formatDeviceStatusLabel(device.status)}
                        tone={getDeviceStatusTone(device.status)}
                        showDot={false}
                      />
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      {activeSession?.staff ? (
                        <div className="inline-flex items-center gap-1.5 text-foreground">
                          <UserCheck className="size-3.5 text-status-success-fg shrink-0" />
                          <span>{activeSession.staff.displayName}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Signed out</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground font-mono tabular-nums whitespace-nowrap">
                      {formatRelativeLastSeen(device.lastSeenAt)}
                    </TableCell>
                    <TableCell
                      className="text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        {canIssueToken && (
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => {
                              setRotateExpiryMins('60');
                              setTokenTarget(device);
                            }}
                          >
                            <KeyRound className="size-3" />
                            <span>Setup Token</span>
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => void openDeviceDetail(device)}
                        >
                          Manage
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        {nextCursor && !loading && (
          <div className="border-t border-border p-3 flex justify-center">
            <Button
              variant="outline"
              size="sm"
              disabled={loadingMore}
              onClick={() => void loadDevices(nextCursor)}
            >
              {loadingMore && <Loader2 className="size-3.5 animate-spin" />}
              <span>Load More Devices</span>
            </Button>
          </div>
        )}
      </div>

      {/* Register Device Dialog */}
      <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Register Device</DialogTitle>
            <DialogDescription>
              Create a new desktop POS terminal or Production kiosk record and generate its one-time
              setup code and token.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="device-name" className="text-xs">
                Device Name
              </Label>
              <Input
                id="device-name"
                value={registerName}
                onChange={(e) => setRegisterName(e.target.value)}
                placeholder="e.g. Front Counter Till #1 or Oven Line Kiosk"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">App Type</Label>
                <Select
                  value={registerType}
                  onValueChange={(v) => v && setRegisterType(v as RegisteredDeviceType)}
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue>{formatDeviceTypeLabel(registerType)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="POS_TERMINAL">POS Terminal</SelectItem>
                    <SelectItem value="PRODUCTION_KIOSK">Production Kiosk</SelectItem>
                    <SelectItem value="ANDROID">Android App</SelectItem>
                    <SelectItem value="SCANNER">Scanner</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="device-code" className="text-xs">
                  Device Code (Optional)
                </Label>
                <Input
                  id="device-code"
                  value={registerCode}
                  onChange={(e) => setRegisterCode(e.target.value)}
                  placeholder="Auto-generated"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Branch Location</Label>
                <Select
                  value={registerLocationId}
                  onValueChange={(v) => v && setRegisterLocationId(v)}
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue placeholder="Select branch">
                      {branches.find((branch) => branch.id === registerLocationId)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>
                        {branch.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Setup Token Expiry</Label>
                <Select
                  value={registerExpiryMins}
                  onValueChange={(v) => v && setRegisterExpiryMins(v)}
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue>
                      {EXPIRY_OPTIONS.find((opt) => opt.value === registerExpiryMins)?.label ??
                        registerExpiryMins}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {EXPIRY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-3 rounded-[6px] border border-border bg-surface-subtle p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-foreground">Require operator PIN</p>
                  <p className="text-[11px] text-muted-foreground">
                    Staff must unlock the provisioned desktop app with their PIN.
                  </p>
                </div>
                <Switch
                  checked={registerRequireCheckIn}
                  onCheckedChange={setRegisterRequireCheckIn}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-foreground">Restrict to branch staff</p>
                  <p className="text-[11px] text-muted-foreground">
                    Only allow staff assigned to the selected branch to sign in here.
                  </p>
                </div>
                <Switch
                  checked={registerRestrictBranch}
                  onCheckedChange={setRegisterRestrictBranch}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRegisterOpen(false)}
                disabled={registering}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={registering || !registerLocationId}>
                {registering && <Loader2 className="size-3.5 animate-spin" />}
                <span>Create &amp; Generate Token</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rotate / Generate Setup Token Confirmation */}
      <Dialog open={Boolean(tokenTarget)} onOpenChange={(o) => !o && setTokenTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Generate Setup Token</DialogTitle>
            <DialogDescription>
              Issue a one-time setup code and token for{' '}
              <strong className="font-medium text-foreground">{tokenTarget?.name}</strong>. Any
              unused setup code issued earlier for this device will be invalidated immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Expires After</Label>
              <Select value={rotateExpiryMins} onValueChange={(v) => v && setRotateExpiryMins(v)}>
                <SelectTrigger className="w-full text-xs">
                  <SelectValue>
                    {EXPIRY_OPTIONS.find((opt) => opt.value === rotateExpiryMins)?.label ??
                      rotateExpiryMins}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {EXPIRY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Use this credential only in the desktop{' '}
              {tokenTarget ? formatDeviceTypeLabel(tokenTarget.deviceType) : ''} app to authorize it
              for operator PIN sign-in.
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setTokenTarget(null)}
              disabled={issuingToken}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={() => void handleIssueSetupToken()} disabled={issuingToken}>
              {issuingToken && <Loader2 className="size-3.5 animate-spin" />}
              <span>Generate Token</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One-Time Setup Code / Token Reveal Dialog */}
      <Dialog open={Boolean(setupReveal)} onOpenChange={(o) => !o && setSetupReveal(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-status-success-fg" />
              <span>One-Time Desktop Setup Credential</span>
            </DialogTitle>
            <DialogDescription>
              Enter either the short setup code or full setup token on{' '}
              <strong className="font-medium text-foreground">{setupReveal?.deviceName}</strong>{' '}
              (desktop app only). This secret will not be shown again.
            </DialogDescription>
          </DialogHeader>

          {setupReveal && (
            <div className="space-y-4">
              <div className="rounded-[6px] border border-border bg-surface-subtle p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Setup Code</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => void handleCopy(setupReveal.setupCode, 'code')}
                  >
                    {copiedField === 'code' ? (
                      <Check className="size-3 text-status-success-fg" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    <span>{copiedField === 'code' ? 'Copied' : 'Copy Code'}</span>
                  </Button>
                </div>
                <div className="font-mono text-2xl font-bold tracking-[0.2em] text-foreground tabular-nums select-all">
                  {setupReveal.setupCode}
                </div>
              </div>

              <div className="rounded-[6px] border border-border bg-surface-subtle p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Setup Token</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => void handleCopy(setupReveal.setupToken, 'token')}
                  >
                    {copiedField === 'token' ? (
                      <Check className="size-3 text-status-success-fg" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    <span>{copiedField === 'token' ? 'Copied' : 'Copy Token'}</span>
                  </Button>
                </div>
                <div className="font-mono text-xs text-foreground break-all select-all">
                  {setupReveal.setupToken}
                </div>
              </div>

              <div className="text-[11px] text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                <span>
                  Device:{' '}
                  <span className="font-mono text-foreground">
                    {setupReveal.deviceCode ?? setupReveal.deviceId}
                  </span>
                </span>
                <span className="tabular-nums">
                  Expires {formatDateTime(setupReveal.setupExpiresAt)}
                </span>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button size="sm" onClick={() => setSetupReveal(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Device Detail & Settings Drawer */}
      <Sheet open={Boolean(selectedDevice)} onOpenChange={(o) => !o && setSelectedDevice(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          {selectedDevice && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2 pr-6">
                  <SheetTitle className="truncate">{selectedDevice.name}</SheetTitle>
                  <StatusBadge
                    label={formatDeviceStatusLabel(selectedDevice.status)}
                    tone={getDeviceStatusTone(selectedDevice.status)}
                    showDot={false}
                  />
                </div>
                <SheetDescription className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span>{formatDeviceTypeLabel(selectedDevice.deviceType)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{selectedDevice.deviceCode ?? '—'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Last seen {formatRelativeLastSeen(selectedDevice.lastSeenAt)}</span>
                </SheetDescription>
              </SheetHeader>

              <div className="px-4 pb-6 space-y-6">
                {/* Quick Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {canCreate && selectedDevice.status !== 'REVOKED' && (
                    <Button
                      size="sm"
                      onClick={() => {
                        setRotateExpiryMins('60');
                        setTokenTarget(selectedDevice);
                      }}
                    >
                      <KeyRound className="size-3.5" />
                      <span>Generate Setup Token</span>
                    </Button>
                  )}
                  {canManageCheckIns && (selectedDevice.checkInSessions?.length ?? 0) > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={checkingOutId === selectedDevice.id}
                      onClick={() => void handleForceCheckOut(selectedDevice)}
                    >
                      {checkingOutId === selectedDevice.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <LogOut className="size-3.5" />
                      )}
                      <span>Force Sign Out</span>
                    </Button>
                  )}
                  {canUpdate &&
                    selectedDevice.status !== 'REVOKED' &&
                    selectedDevice.status !== 'PENDING_INITIALIZATION' && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={togglingStatusId === selectedDevice.id}
                        onClick={() => void handleToggleSuspend(selectedDevice)}
                      >
                        {togglingStatusId === selectedDevice.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : null}
                        <span>
                          {selectedDevice.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                        </span>
                      </Button>
                    )}
                </div>

                {/* Configuration Form */}
                <form onSubmit={handleSaveDevice} className="space-y-4 border-t border-border pt-4">
                  <h3 className="text-xs font-semibold text-foreground">Device Settings</h3>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-device-name" className="text-xs">
                      Display Name
                    </Label>
                    <Input
                      id="edit-device-name"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      disabled={!canUpdate || selectedDevice.status === 'REVOKED'}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Branch Location</Label>
                      <Select
                        value={editLocationId}
                        onValueChange={(v) => v && setEditLocationId(v)}
                        disabled={!canUpdate || selectedDevice.status === 'REVOKED'}
                      >
                        <SelectTrigger className="w-full text-xs">
                          <SelectValue placeholder="Select branch">
                            {branches.find((branch) => branch.id === editLocationId)?.name}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {branches.map((branch) => (
                            <SelectItem key={branch.id} value={branch.id}>
                              {branch.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-idle-timeout" className="text-xs">
                        Idle Sign-Out (Minutes)
                      </Label>
                      <Input
                        id="edit-idle-timeout"
                        type="number"
                        min={0}
                        max={480}
                        value={editIdleTimeout}
                        onChange={(e) => setEditIdleTimeout(e.target.value)}
                        disabled={!canUpdate || selectedDevice.status === 'REVOKED'}
                        className="tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-foreground">Require operator PIN check-in</span>
                      <Switch
                        checked={editRequireCheckIn}
                        onCheckedChange={setEditRequireCheckIn}
                        disabled={!canUpdate || selectedDevice.status === 'REVOKED'}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-foreground">Restrict to branch staff</span>
                      <Switch
                        checked={editRestrictBranch}
                        onCheckedChange={setEditRestrictBranch}
                        disabled={!canUpdate || selectedDevice.status === 'REVOKED'}
                      />
                    </div>
                  </div>
                  {canUpdate && selectedDevice.status !== 'REVOKED' && (
                    <Button type="submit" size="sm" disabled={savingDevice}>
                      {savingDevice && <Loader2 className="size-3.5 animate-spin" />}
                      <span>Save Changes</span>
                    </Button>
                  )}
                </form>

                {/* Recent Check-In Activity */}
                <div className="space-y-3 border-t border-border pt-4">
                  <h3 className="text-xs font-semibold text-foreground">
                    Recent Operator Activity
                  </h3>
                  {activityLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                    </div>
                  ) : activityRows.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No operator check-in sessions recorded for this device yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-border rounded-[6px] border border-border">
                      {activityRows.map((row) => (
                        <div
                          key={row.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-foreground truncate">
                              {row.staffName}
                              {row.employeeCode ? (
                                <span className="font-mono text-[11px] text-muted-foreground">
                                  {' '}
                                  · {row.employeeCode}
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-muted-foreground tabular-nums">
                              {formatDateTime(row.checkedInAt)} · {row.checkInMethod}
                            </div>
                          </div>
                          <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                            {row.status === 'ACTIVE' ? 'Active' : 'Signed out'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Danger Zone */}
                {canRevoke && selectedDevice.status !== 'REVOKED' && (
                  <div className="border-t border-border pt-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">Revoke Device</p>
                      <p className="text-[11px] text-muted-foreground">
                        Permanently disconnects this device and invalidates its credentials.
                      </p>
                    </div>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setRevokeReason('');
                        setRevokeTarget(selectedDevice);
                      }}
                    >
                      <Ban className="size-3.5" />
                      <span>Revoke</span>
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Revoke Confirmation Dialog */}
      <Dialog open={Boolean(revokeTarget)} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Revoke {revokeTarget?.name}?</DialogTitle>
            <DialogDescription>
              This permanently disables the device and signs out any active operator. To use the
              hardware again, register a new device record and issue a fresh setup token.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="revoke-reason" className="text-xs">
              Reason (Optional)
            </Label>
            <Input
              id="revoke-reason"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="e.g. Hardware replaced or lost"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRevokeTarget(null)}
              disabled={revoking}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={revoking}
              onClick={() => void handleRevoke()}
            >
              {revoking && <Loader2 className="size-3.5 animate-spin" />}
              <span>Revoke Device</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
