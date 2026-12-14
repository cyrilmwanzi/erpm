import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  History,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Store,
  Trash2,
  Warehouse,
} from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWorkspace } from '@/lib/store';
import type { StaffBranchAssignment, StaffPermission } from '@/types/erp';

export const Route = createFileRoute('/staff/$staffId')({
  component: StaffDetailPage,
});

const DEFAULT_MODULES = [
  'Inventory & Valuation',
  'Purchase Orders',
  'Stock Transfers',
  'Staff & Roles',
  'Stock Valuation & Financial Costing',
];

const ROLE_PRESETS: Record<string, StaffPermission[]> = {
  'Operations Lead': DEFAULT_MODULES.map((module) => ({
    module,
    view: true,
    edit: true,
    approve: true,
    exportDelete: true,
  })),
  'Branch Manager': DEFAULT_MODULES.map((module, idx) => ({
    module,
    view: true,
    edit: idx !== 3,
    approve: idx < 3,
    exportDelete: idx === 0,
  })),
  'Warehouse Manager': DEFAULT_MODULES.map((module, idx) => ({
    module,
    view: true,
    edit: idx < 3,
    approve: idx === 1 || idx === 2,
    exportDelete: false,
  })),
  'Receiving Lead': DEFAULT_MODULES.map((module, idx) => ({
    module,
    view: idx < 3,
    edit: idx === 1 || idx === 2,
    approve: idx === 1,
    exportDelete: false,
  })),
  'Inventory Specialist': DEFAULT_MODULES.map((module, idx) => ({
    module,
    view: idx < 3,
    edit: idx === 0 || idx === 2,
    approve: false,
    exportDelete: false,
  })),
  'Procurement Analyst': DEFAULT_MODULES.map((module, idx) => ({
    module,
    view: idx === 0 || idx === 1 || idx === 4,
    edit: idx === 1,
    approve: false,
    exportDelete: idx === 4,
  })),
};

function StaffDetailPage() {
  const { staffId } = Route.useParams();
  const { state, dispatch } = useWorkspace();
  const member = state.staff.find((s) => s.id === staffId);

  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [role, setRole] = React.useState('');
  const [department, setDepartment] = React.useState('');
  const [reportingManager, setReportingManager] = React.useState('Alex Morgan (Operations Lead)');
  const [defaultShift, setDefaultShift] = React.useState('Day Shift (06:00–14:30 EST)');
  const [rolePreset, setRolePreset] = React.useState('Branch Manager');

  const [assignSheetOpen, setAssignSheetOpen] = React.useState(false);
  const [newAssignBranchId, setNewAssignBranchId] = React.useState(
    state.branches[0]?.id ?? 'BR-EWR-01',
  );
  const [newAssignZones, setNewAssignZones] = React.useState('All Active Zones');
  const [newAssignScope, setNewAssignScope] = React.useState<'Primary' | 'Secondary'>('Secondary');

  const [feedback, setFeedback] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!member) return;
    setFullName(member.name);
    setEmail(member.email);
    setPhone(member.phone);
    setRole(member.role);
    setDepartment(member.department);
    setReportingManager(member.reportingManager ?? 'Alex Morgan (Operations Lead)');
    setDefaultShift(member.defaultShift ?? 'Day Shift (06:00–14:30 EST)');
    setRolePreset(member.rolePreset ?? member.role);
  }, [member]);

  if (!member) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Staff member {staffId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/staff" />}>
          Back to Staff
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

  const primaryBranch = state.branches.find((b) => b.id === member.branchId);
  const assignedBranches: StaffBranchAssignment[] = member.assignedBranches ?? [
    {
      branchId: member.branchId,
      zones: 'All Zones (A–F)',
      scope: 'Primary',
    },
  ];

  const twoFactorEnabled = member.twoFactorEnabled ?? true;
  const activeSessions = member.activeSessions ?? 2;

  const totalPermCells = member.permissions.length * 4;
  const enabledPermCells = member.permissions.reduce(
    (sum, p) =>
      sum + (p.view ? 1 : 0) + (p.edit ? 1 : 0) + (p.approve ? 1 : 0) + (p.exportDelete ? 1 : 0),
    0,
  );

  const combinedActivity = [
    ...member.recentActivity.map((act) => ({
      id: act.id,
      timestamp: act.timestamp,
      action: act.action,
      targetId: act.targetId ?? member.id,
      branchId: act.branchId ?? member.branchId,
      deviceIp: `Web · ${act.ip}`,
    })),
    ...state.auditLog
      .filter((entry) => entry.entityId === member.id || entry.actor === member.name)
      .slice(0, 6)
      .map((entry) => ({
        id: entry.id,
        timestamp: entry.timestamp,
        action: entry.summary,
        targetId: entry.entityId,
        branchId: entry.branchId,
        deviceIp: 'Scace Console · 10.42.18.9',
      })),
  ];

  const handleSaveProfile = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!fullName.trim() || !email.trim()) return;
    const initials = fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
    dispatch({
      type: 'UPDATE_STAFF',
      staffId: member.id,
      patch: {
        name: fullName.trim(),
        initials: initials || member.initials,
        email: email.trim(),
        phone: phone.trim(),
        role: role.trim() || member.role,
        department: department.trim() || member.department,
        reportingManager,
        defaultShift,
      },
    });
    showNotice(`Saved profile changes for ${fullName.trim()}.`);
  };

  const handleToggleSuspend = () => {
    const nextStatus = member.status === 'Suspended' ? 'Active' : 'Suspended';
    dispatch({
      type: 'TOGGLE_STAFF_STATUS',
      staffId: member.id,
      nextStatus,
    });
    showNotice(
      nextStatus === 'Suspended'
        ? `Access suspended for ${member.name}.`
        : `Workspace access restored for ${member.name}.`,
    );
  };

  const togglePerm = (idx: number, field: 'view' | 'edit' | 'approve' | 'exportDelete') => {
    const next = member.permissions.map((perm, i) =>
      i === idx ? { ...perm, [field]: !perm[field] } : perm,
    );
    dispatch({ type: 'UPDATE_STAFF_PERMISSIONS', staffId: member.id, permissions: next });
  };

  const handleApplyPreset = (presetName: string) => {
    setRolePreset(presetName);
    const preset = ROLE_PRESETS[presetName];
    if (!preset) return;
    dispatch({
      type: 'UPDATE_STAFF',
      staffId: member.id,
      patch: { rolePreset: presetName, permissions: preset },
    });
    showNotice(`Applied "${presetName}" permission preset.`);
  };

  const handleAssignBranch = (e: React.FormEvent) => {
    e.preventDefault();
    const filtered = assignedBranches.filter((a) => a.branchId !== newAssignBranchId);
    const nextAssignments: StaffBranchAssignment[] = [
      ...filtered.map((a) =>
        newAssignScope === 'Primary' && a.scope === 'Primary'
          ? { ...a, scope: 'Secondary' as const }
          : a,
      ),
      {
        branchId: newAssignBranchId,
        zones: newAssignZones.trim() || 'All Active Zones',
        scope: newAssignScope,
      },
    ];
    dispatch({
      type: 'UPDATE_STAFF',
      staffId: member.id,
      patch: {
        branchId: newAssignScope === 'Primary' ? newAssignBranchId : member.branchId,
        assignedBranches: nextAssignments,
      },
    });
    setAssignSheetOpen(false);
    showNotice(`Assigned ${newAssignBranchId} (${newAssignScope}) access.`);
  };

  const handleRemoveBranch = (targetBranchId: string) => {
    if (assignedBranches.length <= 1) return;
    const next = assignedBranches.filter((a) => a.branchId !== targetBranchId);
    const primary = next.find((a) => a.scope === 'Primary') ?? next[0];
    dispatch({
      type: 'UPDATE_STAFF',
      staffId: member.id,
      patch: {
        branchId: primary.branchId,
        assignedBranches: next.map((a, idx) =>
          idx === 0 && !next.some((item) => item.scope === 'Primary')
            ? { ...a, scope: 'Primary' }
            : a,
        ),
      },
    });
    showNotice(`Removed ${targetBranchId} branch access.`);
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
            render={<Link to="/staff" />}
          >
            <ArrowLeft className="size-3.5" />
            <span>Staff &amp; Roles</span>
          </Button>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono text-primary font-semibold">{member.id}</span>
            <span className="text-muted-foreground">/</span>
            <h1 className="font-headline text-lg font-bold tracking-tight">{member.name}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleToggleSuspend}
            className="rounded-[4px] h-8 gap-1.5 text-xs hover:text-destructive hover:border-destructive/40"
          >
            {member.status === 'Suspended' ? (
              <>
                <CheckCircle2 className="size-3.5" />
                <span>Restore Access</span>
              </>
            ) : (
              <>
                <Ban className="size-3.5" />
                <span>Suspend Access</span>
              </>
            )}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => handleSaveProfile()}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
          >
            <Save className="size-3.5" />
            <span>Save Changes</span>
          </Button>
        </div>
      </div>

      {feedback ? (
        <div className="rounded-[4px] border border-status-success/30 bg-status-success-bg px-3.5 py-2 text-xs font-medium text-status-success-fg">
          {feedback}
        </div>
      ) : null}

      {/* Staff Identity Summary Card */}
      <section className="bg-card border border-border rounded-[6px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            className="size-12 rounded-full text-white flex items-center justify-center font-headline text-base font-bold shrink-0"
            style={{ backgroundColor: member.avatarColor }}
          >
            {member.initials}
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-headline text-xl font-bold tracking-tight">{member.name}</h2>
              <span className="px-2 py-0.5 rounded-[4px] bg-secondary text-secondary-foreground border border-primary/20 text-[11px] font-semibold">
                {member.role}
              </span>
              <StatusBadge label={member.status} />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5" />
                <span>{member.email}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Phone className="size-3.5" />
                <span>{member.phone}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Warehouse className="size-3.5" />
                <span>
                  Primary Hub: <span className="font-mono text-foreground">{member.branchId}</span>
                  {primaryBranch ? ` (${primaryBranch.city})` : ''}
                </span>
              </span>
            </div>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="rounded-[4px] h-8 gap-1.5 text-xs"
          render={<Link to="/branches/$branchId" params={{ branchId: member.branchId }} />}
        >
          <MapPin className="size-3.5" />
          <span>View Primary Branch</span>
        </Button>
      </section>

      {/* Staff KPIs */}
      <section
        aria-label="Staff access and activity metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Assigned Branches</span>
            <Store className="size-4 text-primary" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {assignedBranches.length}
            </p>
            <span className="text-xs text-muted-foreground truncate">
              {assignedBranches.map((b) => b.branchId).join(', ')}
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Active Permissions</span>
            <ShieldCheck className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {enabledPermCells} / {totalPermCells}
            </p>
            <span className="text-xs text-muted-foreground truncate">{rolePreset}</span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Actions (30d)</span>
            <History className="size-4 text-status-info" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {combinedActivity.length}
            </p>
            <span className="text-xs text-muted-foreground truncate">
              {combinedActivity[0]?.timestamp ?? 'No recent logs'}
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">2FA Security</span>
            <ShieldCheck
              className={
                twoFactorEnabled ? 'size-4 text-status-success' : 'size-4 text-status-warning'
              }
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="font-headline text-2xl font-bold">
              {twoFactorEnabled ? 'Enabled' : 'Pending'}
            </p>
            <StatusBadge
              label={twoFactorEnabled ? 'TOTP App' : 'Setup Needed'}
              tone={twoFactorEnabled ? 'success' : 'warning'}
            />
          </div>
        </article>
      </section>

      {/* Staff Management Tabs */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs defaultValue="profile" className="w-full gap-0">
          <TabsList variant="line" className="px-4 bg-card">
            <TabsTrigger value="profile">Profile &amp; Branch Assignments</TabsTrigger>
            <TabsTrigger value="permissions">
              <span>Roles &amp; Permissions</span>
              <TabBadge>{member.permissions.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="activity">
              <span>Activity &amp; Security</span>
              <TabBadge>{combinedActivity.length}</TabBadge>
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Profile & Branch Assignments */}
          <TabsContent value="profile" className="p-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <form
                onSubmit={handleSaveProfile}
                className="bg-surface-subtle border border-border rounded-[6px] p-4 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Employee Details</h3>
                  <Button type="submit" size="xs" variant="outline" className="rounded-[4px]">
                    Update Profile
                  </Button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-name" className="text-xs text-muted-foreground">
                      Full Name
                    </Label>
                    <Input
                      id="stf-name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="h-9 rounded-[4px] text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-id" className="text-xs text-muted-foreground">
                      Employee ID
                    </Label>
                    <Input
                      id="stf-id"
                      value={member.id}
                      readOnly
                      className="h-9 rounded-[4px] font-mono text-xs bg-muted text-muted-foreground"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-email" className="text-xs text-muted-foreground">
                      Work Email
                    </Label>
                    <Input
                      id="stf-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-9 rounded-[4px] text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-phone" className="text-xs text-muted-foreground">
                      Phone
                    </Label>
                    <Input
                      id="stf-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs tabular-nums bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-role" className="text-xs text-muted-foreground">
                      Role Title
                    </Label>
                    <Input
                      id="stf-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="h-9 rounded-[4px] text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-dept" className="text-xs text-muted-foreground">
                      Department
                    </Label>
                    <Input
                      id="stf-dept"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="h-9 rounded-[4px] text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Reporting Manager</Label>
                    <Select
                      value={reportingManager}
                      onValueChange={(v) => v && setReportingManager(v)}
                    >
                      <SelectTrigger className="h-9 rounded-[4px] text-xs w-full bg-card">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Alex Morgan (Operations Lead)">
                          Alex Morgan (Operations Lead)
                        </SelectItem>
                        <SelectItem value="Priya Nair (Fulfillment Lead)">
                          Priya Nair (Fulfillment Lead)
                        </SelectItem>
                        <SelectItem value="Claire Dubois (Branch Manager)">
                          Claire Dubois (Branch Manager)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Default Shift</Label>
                    <Select value={defaultShift} onValueChange={(v) => v && setDefaultShift(v)}>
                      <SelectTrigger className="h-9 rounded-[4px] text-xs w-full bg-card">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Day Shift (06:00–14:30 EST)">
                          Day Shift (06:00–14:30 EST)
                        </SelectItem>
                        <SelectItem value="Swing Shift (14:00–22:30 EST)">
                          Swing Shift (14:00–22:30 EST)
                        </SelectItem>
                        <SelectItem value="Night Shift (22:00–06:00 EST)">
                          Night Shift (22:00–06:00 EST)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </form>

              <div className="bg-surface-subtle border border-border rounded-[6px] p-4 flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Branch &amp; Zone Access</h3>
                    <p className="text-[11px] text-muted-foreground">
                      Multi-branch facility authorization and aisle scope
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="rounded-[4px] gap-1"
                    onClick={() => setAssignSheetOpen(true)}
                  >
                    <Plus className="size-3" />
                    <span>Assign Branch</span>
                  </Button>
                </div>

                <div className="bg-card border border-border rounded-[4px] overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-surface-subtle">
                        <TableHead className="text-[11px] uppercase">Branch</TableHead>
                        <TableHead className="text-[11px] uppercase">Zones</TableHead>
                        <TableHead className="text-[11px] uppercase">Scope</TableHead>
                        <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {assignedBranches.map((assignment) => {
                        const branchMeta = state.branches.find((b) => b.id === assignment.branchId);
                        return (
                          <TableRow key={assignment.branchId}>
                            <TableCell>
                              <Link
                                to="/branches/$branchId"
                                params={{ branchId: assignment.branchId }}
                                className="font-mono text-xs text-primary hover:underline font-semibold"
                              >
                                {assignment.branchId}
                              </Link>
                              <p className="text-[11px] text-muted-foreground">
                                {branchMeta?.name ?? 'Assigned Location'}
                              </p>
                            </TableCell>
                            <TableCell className="text-xs">{assignment.zones}</TableCell>
                            <TableCell>
                              <StatusBadge
                                label={assignment.scope}
                                tone={assignment.scope === 'Primary' ? 'primary' : 'neutral'}
                                showDot={false}
                              />
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                disabled={assignedBranches.length <= 1}
                                onClick={() => handleRemoveBranch(assignment.branchId)}
                                className="text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="size-3.5" />
                                <span>Remove</span>
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* Tab 2: Roles & Permissions */}
          <TabsContent value="permissions" className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Module Permission Matrix</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Role preset: <span className="font-medium text-foreground">{rolePreset}</span> —
                  customize module-level capabilities below
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Role Preset</span>
                <Select value={rolePreset} onValueChange={(v) => v && handleApplyPreset(v)}>
                  <SelectTrigger className="h-8 w-52 rounded-[4px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.keys(ROLE_PRESETS).map((presetKey) => (
                      <SelectItem key={presetKey} value={presetKey}>
                        {presetKey}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="border border-border rounded-[4px] overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">ERP Module</TableHead>
                    <TableHead className="text-[11px] uppercase text-center">View</TableHead>
                    <TableHead className="text-[11px] uppercase text-center">
                      Create / Edit
                    </TableHead>
                    <TableHead className="text-[11px] uppercase text-center">Approve</TableHead>
                    <TableHead className="text-[11px] uppercase text-center">
                      Export / Delete
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {member.permissions.map((perm, idx) => (
                    <TableRow key={perm.module}>
                      <TableCell className="text-xs font-medium">{perm.module}</TableCell>
                      <TableCell className="text-center">
                        <div className="flex justify-center">
                          <Checkbox
                            aria-label={`View ${perm.module}`}
                            checked={perm.view}
                            onCheckedChange={() => togglePerm(idx, 'view')}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex justify-center">
                          <Checkbox
                            aria-label={`Edit ${perm.module}`}
                            checked={perm.edit}
                            onCheckedChange={() => togglePerm(idx, 'edit')}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex justify-center">
                          <Checkbox
                            aria-label={`Approve ${perm.module}`}
                            checked={perm.approve}
                            onCheckedChange={() => togglePerm(idx, 'approve')}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex justify-center">
                          <Checkbox
                            aria-label={`Export or delete ${perm.module}`}
                            checked={Boolean(perm.exportDelete)}
                            onCheckedChange={() => togglePerm(idx, 'exportDelete')}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* Tab 3: Activity & Security */}
          <TabsContent value="activity" className="p-5 space-y-4">
            <div className="bg-surface-subtle border border-border rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <KeyRound
                  className={
                    twoFactorEnabled
                      ? 'size-5 text-status-success shrink-0'
                      : 'size-5 text-status-warning shrink-0'
                  }
                />
                <div>
                  <h3 className="text-sm font-semibold">
                    Two-Factor Authentication &amp; Sessions
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {twoFactorEnabled
                      ? 'Authenticator app enrolled'
                      : '2FA enrollment reset — awaiting authenticator setup'}{' '}
                    · Password updated 38 days ago ·{' '}
                    <span className="font-mono tabular-nums">
                      {activeSessions} active {activeSessions === 1 ? 'session' : 'sessions'}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-[4px] h-8 text-xs"
                  onClick={() => {
                    dispatch({
                      type: 'SECURITY_ACTION_STAFF',
                      staffId: member.id,
                      securityAction: 'RESET_2FA',
                    });
                    showNotice(`Reset two-factor enrollment for ${member.name}.`);
                  }}
                >
                  Reset 2FA
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-[4px] h-8 text-xs text-destructive hover:text-destructive hover:border-destructive/40"
                  onClick={() => {
                    dispatch({
                      type: 'SECURITY_ACTION_STAFF',
                      staffId: member.id,
                      securityAction: 'SIGN_OUT_SESSIONS',
                    });
                    showNotice(`Terminated all active sessions for ${member.name}.`);
                  }}
                >
                  Sign Out All Devices
                </Button>
              </div>
            </div>

            <div className="border border-border rounded-[4px] overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Timestamp</TableHead>
                    <TableHead className="text-[11px] uppercase">Action</TableHead>
                    <TableHead className="text-[11px] uppercase">Target ID</TableHead>
                    <TableHead className="text-[11px] uppercase">Branch</TableHead>
                    <TableHead className="text-[11px] uppercase">Device / IP</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {combinedActivity.map((act) => (
                    <TableRow key={act.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {act.timestamp}
                      </TableCell>
                      <TableCell className="text-xs font-medium">{act.action}</TableCell>
                      <TableCell className="font-mono text-xs text-primary">
                        {act.targetId}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{act.branchId}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {act.deviceIp}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </section>

      <Sheet open={assignSheetOpen} onOpenChange={setAssignSheetOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Assign Branch Access</SheetTitle>
            <SheetDescription>
              Authorize {member.name} to operate across an additional branch facility.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAssignBranch} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Facility</Label>
              <Select value={newAssignBranchId} onValueChange={(v) => v && setNewAssignBranchId(v)}>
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
              <Label className="text-xs">Authorized Zones</Label>
              <Input
                value={newAssignZones}
                onChange={(e) => setNewAssignZones(e.target.value)}
                placeholder="e.g. Receiving & Floor"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Assignment Scope</Label>
              <Select
                value={newAssignScope}
                onValueChange={(v) => v && setNewAssignScope(v as 'Primary' | 'Secondary')}
              >
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Primary">Primary</SelectItem>
                  <SelectItem value="Secondary">Secondary</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setAssignSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Assignment</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
