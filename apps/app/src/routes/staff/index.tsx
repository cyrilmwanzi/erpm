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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { hasErpPermission } from '@/lib/permissions';
import {
  type ApiEmploymentType,
  type ApiStaffStatus,
  cancelOrganizationInvitation,
  createDepartmentInline,
  createStaffEntry,
  EMPLOYMENT_TYPE_LABELS,
  fetchStaffDirectoryData,
  getApiErrorMessage,
  ORG_ROLE_LABELS,
  type OrgRole,
  STAFF_STATUS_LABELS,
  type StaffDepartment,
  type StaffLocation,
  type StaffPendingInvitation,
  type StaffRecord,
  type StaffWorkSchedule,
  syncOrganizationMembers,
} from '@/lib/staff-api';
import { useWorkspace } from '@/lib/store';

export const Route = createFileRoute('/staff/')({
  component: StaffDirectoryPage,
});

export function WorkforceSubNav({ active }: { active: 'staff' | 'shifts' | 'tasks' | 'calendar' }) {
  const items = [
    { id: 'staff', to: '/staff', label: 'Staff Directory', icon: BadgeCheck },
    { id: 'shifts', to: '/shifts', label: 'Shift Schedule', icon: Clock },
    { id: 'tasks', to: '/tasks', label: 'Task Management', icon: CheckSquare },
    { id: 'calendar', to: '/calendar', label: 'Operations Calendar', icon: CalendarDays },
  ] as const;

  return (
    <nav
      aria-label="Workforce views"
      className="flex items-center gap-1 overflow-x-auto border-b border-border pb-2.5"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const isCurrent = item.id === active;
        return (
          <Link
            key={item.id}
            to={item.to}
            className={
              isCurrent
                ? 'inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-card border border-border text-primary text-xs font-semibold'
                : 'inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-transparent text-muted-foreground hover:bg-card hover:text-foreground text-xs font-medium transition-colors'
            }
          >
            <Icon className="size-3.5" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function StaffDirectoryPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();

  const canCreateStaff = hasErpPermission(session, { staff: ['create'] });

  const [staff, setStaff] = React.useState<StaffRecord[]>([]);
  const [myStaffId, setMyStaffId] = React.useState<string | null>(null);
  const [departments, setDepartments] = React.useState<StaffDepartment[]>([]);
  const [locations, setLocations] = React.useState<StaffLocation[]>([]);
  const [schedules, setSchedules] = React.useState<StaffWorkSchedule[]>([]);
  const [invitations, setInvitations] = React.useState<StaffPendingInvitation[]>([]);
  const [canManageInvitations, setCanManageInvitations] = React.useState(false);

  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [syncingMembers, setSyncingMembers] = React.useState(false);
  const [revokingInviteId, setRevokingInviteId] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | ApiStaffStatus>('ALL');
  const [departmentFilter, setDepartmentFilter] = React.useState<string>('ALL');
  const [branchFilter, setBranchFilter] = React.useState<string>('ALL');

  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  // Create Staff form fields
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [workEmail, setWorkEmail] = React.useState('');
  const [employeeCode, setEmployeeCode] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [jobTitle, setJobTitle] = React.useState('');
  const [employmentType, setEmploymentType] = React.useState<ApiEmploymentType>('FULL_TIME');
  const [initialStatus, setInitialStatus] = React.useState<'ACTIVE' | 'PREBOARDING'>('ACTIVE');
  const [departmentId, setDepartmentId] = React.useState<string>('NONE');
  const [locationId, setLocationId] = React.useState<string>('NONE');
  const [workScheduleId, setWorkScheduleId] = React.useState<string>('NONE');
  const [managerStaffId, setManagerStaffId] = React.useState<string>('NONE');
  const [startDate, setStartDate] = React.useState('');
  const [sendInvite, setSendInvite] = React.useState(true);
  const [inviteRole, setInviteRole] = React.useState<OrgRole>('member');

  // Inline department quick-create inside the staff sheet
  const [showNewDept, setShowNewDept] = React.useState(false);
  const [newDeptName, setNewDeptName] = React.useState('');
  const [newDeptCode, setNewDeptCode] = React.useState('');
  const [creatingDept, setCreatingDept] = React.useState(false);

  const loadDirectory = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchStaffDirectoryData(session);
      setStaff(data.staff);
      setMyStaffId(data.myStaffId);
      setDepartments(data.departments);
      setLocations(data.locations);
      setSchedules(data.schedules);
      setInvitations(data.invitations);
      setCanManageInvitations(data.canManageInvitations);

      if (data.autoSyncedMe) {
        toast.success('Synced your workspace user profile into the staff directory.');
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load staff directory from Scace API.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id]);

  React.useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  // Pre-populate sensible branch & schedule defaults whenever options load or sheet opens
  React.useEffect(() => {
    if (!sheetOpen) return;
    if (locationId === 'NONE' && locations.length > 0) {
      const activeFromShell =
        state.activeBranchId !== 'ALL'
          ? locations.find((l) => l.id === state.activeBranchId)
          : undefined;
      const preferred = activeFromShell ?? locations.find((l) => l.isDefault) ?? locations[0];
      if (preferred) setLocationId(preferred.id);
    }
    if (workScheduleId === 'NONE' && schedules.length > 0) {
      const preferredSchedule = schedules.find((s) => s.isDefault) ?? schedules[0];
      if (preferredSchedule) setWorkScheduleId(preferredSchedule.id);
    }
    if (departmentId === 'NONE' && departments.length === 1) {
      setDepartmentId(departments[0].id);
    }
  }, [
    sheetOpen,
    locations,
    schedules,
    departments,
    locationId,
    workScheduleId,
    departmentId,
    state.activeBranchId,
  ]);

  // Respect global branch selector if the active branch exists in live organization locations
  React.useEffect(() => {
    if (
      state.activeBranchId !== 'ALL' &&
      locations.some((loc) => loc.id === state.activeBranchId)
    ) {
      setBranchFilter(state.activeBranchId);
    } else if (state.activeBranchId === 'ALL') {
      setBranchFilter('ALL');
    }
  }, [state.activeBranchId, locations]);

  const counts = React.useMemo(() => {
    return {
      active: staff.filter((s) => s.status === 'ACTIVE').length,
      preboarding: staff.filter((s) => s.status === 'PREBOARDING').length,
      onLeave: staff.filter((s) => s.status === 'ON_LEAVE').length,
      offboarded: staff.filter((s) => s.status === 'OFFBOARDED').length,
    };
  }, [staff]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff.filter((member) => {
      if (statusFilter !== 'ALL' && member.status !== statusFilter) return false;
      if (departmentFilter !== 'ALL' && member.departmentId !== departmentFilter) return false;
      if (branchFilter !== 'ALL' && member.locationId !== branchFilter) return false;
      if (!q) return true;
      return [
        member.displayName,
        member.workEmail,
        member.jobTitle ?? '',
        member.employeeCode ?? '',
        member.department?.name ?? '',
        member.location?.name ?? '',
        member.location?.code ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [staff, statusFilter, departmentFilter, branchFilter, query]);

  const resetCreateForm = () => {
    setFirstName('');
    setLastName('');
    setWorkEmail('');
    setEmployeeCode('');
    setPhone('');
    setJobTitle('');
    setEmploymentType('FULL_TIME');
    setInitialStatus('ACTIVE');
    setDepartmentId('NONE');
    setLocationId('NONE');
    setWorkScheduleId('NONE');
    setManagerStaffId('NONE');
    setStartDate('');
    setSendInvite(canManageInvitations);
    setInviteRole('member');
    setCreateError(null);
    setShowNewDept(false);
    setNewDeptName('');
    setNewDeptCode('');
  };

  const handleOpenCreate = () => {
    if (!canCreateStaff) {
      toast.error('Insufficient permissions to add staff.');
      return;
    }
    setCreateError(null);
    setSendInvite(canManageInvitations);
    setSheetOpen(true);
  };

  const handleSyncMembers = async () => {
    if (!session) return;
    setSyncingMembers(true);
    try {
      const res = await syncOrganizationMembers(session);
      if (res.createdCount === 0 && res.linkedCount === 0) {
        toast.info(`All ${res.totalMembers} workspace members already have staff profiles.`);
      } else {
        toast.success(
          `Synced workspace members: ${res.createdCount} created, ${res.linkedCount} linked.`,
        );
      }
      await loadDirectory();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to sync organization members.'));
    } finally {
      setSyncingMembers(false);
    }
  };

  const handleQuickCreateDepartment = async () => {
    if (!session || !newDeptName.trim() || !newDeptCode.trim()) return;
    setCreatingDept(true);
    try {
      const dept = await createDepartmentInline(session, {
        name: newDeptName,
        code: newDeptCode,
      });
      setDepartments((prev) => [...prev, dept]);
      setDepartmentId(dept.id);
      setShowNewDept(false);
      setNewDeptName('');
      setNewDeptCode('');
      toast.success(`Department "${dept.name}" created.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not create department.'));
    } finally {
      setCreatingDept(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !firstName.trim() || !lastName.trim() || !workEmail.trim()) return;

    setSubmitting(true);
    setCreateError(null);
    try {
      const result = await createStaffEntry(session, {
        firstName,
        lastName,
        workEmail,
        employeeCode: employeeCode || undefined,
        phone: phone || undefined,
        jobTitle: jobTitle || undefined,
        employmentType,
        status: initialStatus,
        departmentId: departmentId !== 'NONE' ? departmentId : null,
        locationId: locationId !== 'NONE' ? locationId : null,
        workScheduleId: workScheduleId !== 'NONE' ? workScheduleId : null,
        managerStaffId: managerStaffId !== 'NONE' ? managerStaffId : null,
        startDate: startDate || undefined,
        sendInvite,
        inviteRole,
      });

      if (result.inviteStatus === 'sent') {
        toast.success(
          `Created ${result.staff.displayName} and dispatched workspace invite to ${result.staff.workEmail}.`,
        );
      } else if (result.inviteStatus === 'already_member') {
        toast.success(
          `Created ${result.staff.displayName} and linked to existing organization member.`,
        );
      } else if (result.inviteStatus === 'failed') {
        toast.warning(
          result.inviteWarning ??
            `Created ${result.staff.displayName}, but could not send the workspace email invite.`,
        );
      } else {
        toast.success(`Created staff profile for ${result.staff.displayName}.`);
      }

      setSheetOpen(false);
      resetCreateForm();
      await loadDirectory();
    } catch (err) {
      setCreateError(getApiErrorMessage(err, 'Unable to create staff profile.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeInvitation = async (invitation: StaffPendingInvitation) => {
    if (!session) return;
    setRevokingInviteId(invitation.id);
    try {
      await cancelOrganizationInvitation(session, invitation.id);
      setInvitations((prev) => prev.filter((item) => item.id !== invitation.id));
      toast.success(`Cancelled invitation for ${invitation.email}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to cancel invitation.'));
    } finally {
      setRevokingInviteId(null);
    }
  };

  const hasActiveFilters =
    query.trim().length > 0 ||
    statusFilter !== 'ALL' ||
    departmentFilter !== 'ALL' ||
    branchFilter !== 'ALL';

  const clearFilters = () => {
    setQuery('');
    setStatusFilter('ALL');
    setDepartmentFilter('ALL');
    setBranchFilter('ALL');
  };

  return (
    <div className="flex flex-col gap-5">
      <WorkforceSubNav active="staff" />

      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Staff &amp; Roles</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {organization?.name
              ? `${organization.name} · Branch operators, schedules, role assignments, and workspace access`
              : 'Organization staff profiles, schedules, and workspace role assignments'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canCreateStaff && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs whitespace-nowrap"
                disabled={loading || syncingMembers}
                onClick={() => void handleSyncMembers()}
              >
                {syncingMembers ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Users className="size-3.5" />
                )}
                <span>Sync Members</span>
              </Button>
              <Button
                type="button"
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs whitespace-nowrap"
                onClick={handleOpenCreate}
              >
                <Plus className="size-3.5" />
                <span>Add Staff</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Live Headcount Summary Strip */}
      <section
        aria-label="Organization headcount summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3.5"
      >
        <div className="bg-card border border-border rounded-[6px] p-4 flex items-baseline justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Active Staff
            </p>
            <p className="font-headline text-2xl font-bold tabular-nums mt-1">{counts.active}</p>
          </div>
          <StatusBadge label="Active" tone="success" showDot={false} />
        </div>
        <div className="bg-card border border-border rounded-[6px] p-4 flex items-baseline justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Preboarding
            </p>
            <p className="font-headline text-2xl font-bold tabular-nums mt-1">
              {counts.preboarding}
            </p>
          </div>
          <StatusBadge label="Preboarding" tone="info" showDot={false} />
        </div>
        <div className="bg-card border border-border rounded-[6px] p-4 flex items-baseline justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              On Leave
            </p>
            <p className="font-headline text-2xl font-bold tabular-nums mt-1">{counts.onLeave}</p>
          </div>
          <StatusBadge label="On Leave" tone="warning" showDot={false} />
        </div>
        <div className="bg-card border border-border rounded-[6px] p-4 flex items-baseline justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Offboarded
            </p>
            <p className="font-headline text-2xl font-bold tabular-nums mt-1">
              {counts.offboarded}
            </p>
          </div>
          <StatusBadge label="Offboarded" tone="neutral" showDot={false} />
        </div>
      </section>

      {loadError ? (
        <div
          role="alert"
          className="rounded-[6px] border border-destructive/30 bg-status-error-bg px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs text-status-error-fg font-medium">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="rounded-[4px] gap-1"
            onClick={() => void loadDirectory()}
          >
            <RefreshCw className="size-3" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs defaultValue="directory" className="w-full gap-0">
          <div className="border-b border-border px-4 flex flex-wrap items-center justify-between gap-2 bg-card">
            <TabsList variant="line" className="bg-transparent">
              <TabsTrigger value="directory">
                <span>Staff Directory</span>
                <TabBadge>{staff.length}</TabBadge>
              </TabsTrigger>
              {canManageInvitations || invitations.length > 0 ? (
                <TabsTrigger value="invitations">
                  <span>Pending Invites</span>
                  <TabBadge>{invitations.length}</TabBadge>
                </TabsTrigger>
              ) : null}
            </TabsList>

            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-xs text-muted-foreground gap-1"
              disabled={loading}
              onClick={() => void loadDirectory()}
            >
              <RefreshCw className={loading ? 'size-3 animate-spin' : 'size-3'} />
              <span>Refresh</span>
            </Button>
          </div>

          <TabsContent value="directory" className="m-0">
            {/* Search & Filters */}
            <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-surface-subtle/40">
              <div className="relative w-full sm:w-72">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, email, role, or code..."
                  className="pl-8 h-8 text-xs rounded-[4px] bg-card"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={statusFilter}
                  onValueChange={(v) => v && setStatusFilter(v as 'ALL' | ApiStaffStatus)}
                >
                  <SelectTrigger className="h-8 w-36 rounded-[4px] text-xs bg-card">
                    <SelectValue placeholder="Status">
                      {statusFilter === 'ALL'
                        ? 'All Statuses'
                        : statusFilter === 'ACTIVE'
                          ? 'Active'
                          : statusFilter === 'PREBOARDING'
                            ? 'Preboarding'
                            : statusFilter === 'ON_LEAVE'
                              ? 'On Leave'
                              : 'Offboarded'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="PREBOARDING">Preboarding</SelectItem>
                    <SelectItem value="ON_LEAVE">On Leave</SelectItem>
                    <SelectItem value="OFFBOARDED">Offboarded</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={departmentFilter} onValueChange={(v) => v && setDepartmentFilter(v)}>
                  <SelectTrigger className="h-8 w-44 rounded-[4px] text-xs bg-card">
                    <SelectValue placeholder="Department">
                      {(() => {
                        if (departmentFilter === 'ALL') return 'All Departments';
                        const dept = departments.find((d) => d.id === departmentFilter);
                        return dept ? `${dept.name} (${dept.code})` : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Departments</SelectItem>
                    {departments.map((dept) => (
                      <SelectItem key={dept.id} value={dept.id}>
                        {dept.name} ({dept.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={branchFilter} onValueChange={(v) => v && setBranchFilter(v)}>
                  <SelectTrigger className="h-8 w-44 rounded-[4px] text-xs bg-card">
                    <SelectValue placeholder="Branch">
                      {branchFilter === 'ALL'
                        ? 'All Branches'
                        : (locations.find((loc) => loc.id === branchFilter)?.name ??
                          'All Branches')}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Branches</SelectItem>
                    {locations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.code} — {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {hasActiveFilters ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="h-8 text-xs text-muted-foreground"
                    onClick={clearFilters}
                  >
                    Clear
                  </Button>
                ) : null}
              </div>
            </div>

            {/* Staff Table */}
            {loading && staff.length === 0 ? (
              <div
                role="status"
                className="divide-y divide-border"
                aria-label="Loading staff profiles"
              >
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="px-4 py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <div className="size-7 rounded-full bg-muted animate-pulse" />
                      <div className="space-y-1.5">
                        <div className="h-3 w-36 rounded bg-muted animate-pulse" />
                        <div className="h-2.5 w-44 rounded bg-muted/70 animate-pulse" />
                      </div>
                    </div>
                    <div className="h-3 w-20 rounded bg-muted animate-pulse" />
                    <div className="h-3 w-28 rounded bg-muted animate-pulse" />
                    <div className="h-3 w-24 rounded bg-muted animate-pulse" />
                    <div className="h-5 w-16 rounded bg-muted animate-pulse" />
                  </div>
                ))}
              </div>
            ) : staff.length === 0 ? (
              <div className="p-10 text-center flex flex-col items-center gap-3">
                <div className="size-10 rounded-[6px] border border-border bg-surface-subtle flex items-center justify-center text-muted-foreground">
                  <Users className="size-5" />
                </div>
                <div className="max-w-md space-y-1">
                  <h3 className="text-sm font-semibold">No staff profiles yet</h3>
                  <p className="text-xs text-muted-foreground">
                    Sync existing workspace members into staff profiles or create your first team
                    member with branch and schedule assignments.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-[4px] h-8 text-xs gap-1.5"
                    disabled={syncingMembers}
                    onClick={() => void handleSyncMembers()}
                  >
                    <Users className="size-3.5" />
                    <span>Sync Workspace Members</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-[4px] h-8 text-xs gap-1.5"
                    onClick={handleOpenCreate}
                  >
                    <UserPlus className="size-3.5" />
                    <span>Add First Staff Member</span>
                  </Button>
                </div>
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center flex flex-col items-center gap-2">
                <p className="text-sm font-semibold">No matching staff members</p>
                <p className="text-xs text-muted-foreground">
                  Adjust your search query or active status, department, and branch filters.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="mt-1 rounded-[4px]"
                  onClick={clearFilters}
                >
                  Reset Filters
                </Button>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Member</TableHead>
                    <TableHead className="text-[11px] uppercase">Code</TableHead>
                    <TableHead className="text-[11px] uppercase">Role &amp; Type</TableHead>
                    <TableHead className="text-[11px] uppercase">Department</TableHead>
                    <TableHead className="text-[11px] uppercase">Primary Branch</TableHead>
                    <TableHead className="text-[11px] uppercase">Schedule</TableHead>
                    <TableHead className="text-[11px] uppercase">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((member) => {
                    const codeDisplay = member.employeeCode ?? member.id.slice(0, 8).toUpperCase();
                    const weeklyHours = Math.round((member.weeklyCapacityMinutes / 60) * 10) / 10;

                    return (
                      <TableRow key={member.id} className="h-[44px]">
                        <TableCell>
                          <Link
                            to="/staff/$staffId"
                            params={{ staffId: member.id }}
                            className="flex items-center gap-2.5 hover:text-primary"
                          >
                            <div
                              className="size-7 rounded-full text-white flex items-center justify-center text-[11px] font-semibold shrink-0"
                              style={{ backgroundColor: member.avatarColor }}
                            >
                              {member.initials}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold flex items-center gap-1.5">
                                <span className="truncate">{member.displayName}</span>
                                {member.id === myStaffId ? (
                                  <span className="text-[10px] font-medium text-primary">
                                    (You)
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[11px] text-muted-foreground truncate">
                                {member.workEmail}
                              </div>
                            </div>
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          <Link
                            to="/staff/$staffId"
                            params={{ staffId: member.id }}
                            className="text-primary hover:underline"
                          >
                            {codeDisplay}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-medium">
                            {member.jobTitle || 'Unassigned Role'}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {EMPLOYMENT_TYPE_LABELS[member.employmentType]}
                            {member.memberRole
                              ? ` · Org ${ORG_ROLE_LABELS[member.memberRole as OrgRole] ?? member.memberRole}`
                              : ''}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {member.department
                            ? `${member.department.name} (${member.department.code})`
                            : '—'}
                        </TableCell>
                        <TableCell className="text-xs">
                          {member.location ? (
                            <span className="font-mono">
                              {member.location.code}
                              <span className="font-sans text-muted-foreground ml-1">
                                · {member.location.name}
                              </span>
                            </span>
                          ) : (
                            <span className="text-muted-foreground">Unassigned</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          <div>{member.workSchedule?.name ?? 'Default'}</div>
                          <div className="text-[11px] text-muted-foreground font-mono">
                            {weeklyHours}h/wk · {member.timezone}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={STAFF_STATUS_LABELS[member.status]} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </TabsContent>

          <TabsContent value="invitations" className="m-0">
            {invitations.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No pending workspace email invitations for {organization?.name ?? 'this workspace'}.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Invited Email</TableHead>
                    <TableHead className="text-[11px] uppercase">Workspace Role</TableHead>
                    <TableHead className="text-[11px] uppercase">Invited By</TableHead>
                    <TableHead className="text-[11px] uppercase">Expires</TableHead>
                    <TableHead className="text-[11px] uppercase">Status</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invitations.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="text-xs font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="size-3.5 text-muted-foreground" />
                          <span>{inv.email}</span>
                        </span>
                      </TableCell>
                      <TableCell className="text-xs capitalize">{inv.role ?? 'member'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {inv.invitedBy.name || inv.invitedBy.email}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                        {formatShortDate(inv.expiresAt)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label="Invited" tone="info" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={revokingInviteId === inv.id}
                          onClick={() => void handleRevokeInvitation(inv)}
                          className="text-xs text-muted-foreground hover:text-destructive gap-1"
                        >
                          <XCircle className="size-3.5" />
                          <span>Revoke</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        </Tabs>
      </section>

      {/* Direct Add Staff + Workspace Invite Sheet */}
      <Sheet
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) resetCreateForm();
        }}
      >
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Add Staff Member</SheetTitle>
            <SheetDescription>
              Create a live organization staff profile, assign branch &amp; schedule access, and
              optionally dispatch a workspace email invitation.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleCreateStaff} className="flex flex-col gap-4 px-4 py-2">
            {createError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/30 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {createError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-staff-first" className="text-xs">
                  First Name *
                </Label>
                <Input
                  id="new-staff-first"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Jordan"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-staff-last" className="text-xs">
                  Last Name *
                </Label>
                <Input
                  id="new-staff-last"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Blake"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-staff-email" className="text-xs">
                  Work Email *
                </Label>
                <Input
                  id="new-staff-email"
                  required
                  type="email"
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  placeholder="jordan.blake@company.com"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-staff-code" className="text-xs">
                  Employee Code
                </Label>
                <Input
                  id="new-staff-code"
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  placeholder="EMP-042"
                  className="h-9 rounded-[4px] text-xs font-mono uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-staff-title" className="text-xs">
                  Job Title
                </Label>
                <Input
                  id="new-staff-title"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Warehouse Lead"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-staff-phone" className="text-xs">
                  Phone
                </Label>
                <Input
                  id="new-staff-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 014-8820"
                  className="h-9 rounded-[4px] text-xs font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Employment Type</Label>
                <Select
                  value={employmentType}
                  onValueChange={(v) => v && setEmploymentType(v as ApiEmploymentType)}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>
                      {
                        (
                          {
                            FULL_TIME: 'Full-Time',
                            PART_TIME: 'Part-Time',
                            CONTRACTOR: 'Contractor',
                            INTERN: 'Intern',
                          } as Record<string, string>
                        )[employmentType]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FULL_TIME">Full-Time</SelectItem>
                    <SelectItem value="PART_TIME">Part-Time</SelectItem>
                    <SelectItem value="CONTRACTOR">Contractor</SelectItem>
                    <SelectItem value="INTERN">Intern</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Initial Status</Label>
                <Select
                  value={initialStatus}
                  onValueChange={(v) => v && setInitialStatus(v as 'ACTIVE' | 'PREBOARDING')}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>
                      {
                        (
                          { ACTIVE: 'Active', PREBOARDING: 'Preboarding' } as Record<string, string>
                        )[initialStatus]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="PREBOARDING">Preboarding</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Department</Label>
                <button
                  type="button"
                  onClick={() => setShowNewDept((prev) => !prev)}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  {showNewDept ? 'Cancel new department' : '+ New department'}
                </button>
              </div>
              {showNewDept ? (
                <div className="border border-border rounded-[4px] p-2.5 bg-surface-subtle space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      value={newDeptName}
                      onChange={(e) => setNewDeptName(e.target.value)}
                      placeholder="Operations"
                      className="col-span-2 h-8 text-xs rounded-[4px] bg-card"
                    />
                    <Input
                      value={newDeptCode}
                      onChange={(e) => setNewDeptCode(e.target.value)}
                      placeholder="OPS"
                      className="h-8 text-xs font-mono uppercase rounded-[4px] bg-card"
                    />
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={creatingDept || !newDeptName.trim() || !newDeptCode.trim()}
                    onClick={() => void handleQuickCreateDepartment()}
                    className="rounded-[4px]"
                  >
                    {creatingDept ? 'Creating...' : 'Create & Select Department'}
                  </Button>
                </div>
              ) : (
                <Select value={departmentId} onValueChange={(v) => v && setDepartmentId(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue placeholder="Select department">
                      {(() => {
                        if (departmentId === 'NONE') return 'Unassigned';
                        const dept = departments.find((d) => d.id === departmentId);
                        return dept ? `${dept.name} (${dept.code})` : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Unassigned</SelectItem>
                    {departments.map((dept) => (
                      <SelectItem key={dept.id} value={dept.id}>
                        {dept.name} ({dept.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs flex items-center gap-1">
                  <Building2 className="size-3 text-muted-foreground" />
                  <span>Primary Branch</span>
                </Label>
                <Select value={locationId} onValueChange={(v) => v && setLocationId(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue placeholder="Select branch">
                      {locationId === 'NONE'
                        ? 'No Branch Assigned'
                        : locations.find((loc) => loc.id === locationId)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No Branch Assigned</SelectItem>
                    {locations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.code} — {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Work Schedule</Label>
                <Select value={workScheduleId} onValueChange={(v) => v && setWorkScheduleId(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue placeholder="Default schedule">
                      {(() => {
                        if (workScheduleId === 'NONE') return 'Organization Default';
                        const sched = schedules.find((s) => s.id === workScheduleId);
                        return sched
                          ? `${sched.name} (${Math.round(sched.weeklyCapacityMinutes / 60)}h)`
                          : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Organization Default</SelectItem>
                    {schedules.map((sched) => (
                      <SelectItem key={sched.id} value={sched.id}>
                        {sched.name} ({Math.round(sched.weeklyCapacityMinutes / 60)}h)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Reporting Manager</Label>
                <Select value={managerStaffId} onValueChange={(v) => v && setManagerStaffId(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue placeholder="No manager">
                      {managerStaffId === 'NONE'
                        ? 'None'
                        : staff.find((s) => s.id === managerStaffId)?.displayName}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {staff
                      .filter((s) => s.status !== 'OFFBOARDED')
                      .map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.displayName}
                          {s.jobTitle ? ` (${s.jobTitle})` : ''}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-staff-start" className="text-xs">
                  Start Date
                </Label>
                <Input
                  id="new-staff-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 rounded-[4px] text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="border border-border rounded-[4px] p-3 bg-surface-subtle space-y-3">
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="new-staff-invite"
                  checked={sendInvite}
                  onCheckedChange={(checked) => setSendInvite(Boolean(checked))}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="new-staff-invite" className="text-xs font-medium cursor-pointer">
                    Send workspace email invitation
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Invite this work email to join {organization?.name ?? 'the workspace'} with an
                    ERP role.
                  </p>
                </div>
              </div>

              {sendInvite ? (
                <div className="space-y-1.5 pl-6">
                  <Label className="text-xs">Organization Role</Label>
                  <Select
                    value={inviteRole}
                    onValueChange={(v) => v && setInviteRole(v as OrgRole)}
                  >
                    <SelectTrigger className="h-8 rounded-[4px] text-xs w-full bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="member">Member (Standard Operator)</SelectItem>
                      <SelectItem value="manager">Manager (Approvals &amp; Teams)</SelectItem>
                      <SelectItem value="admin">Admin (Full Operations)</SelectItem>
                      <SelectItem value="viewer">Viewer (Read-Only)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setSheetOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="gap-1.5">
                {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>{submitting ? 'Creating...' : 'Create Staff Profile'}</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
