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
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Store,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import {
  type ApiEmploymentType,
  type ApiLeaveType,
  type ApiStaffStatus,
  assignStaffWorkSchedule,
  createDepartmentInline,
  createStaffTimeOffRequest,
  fetchStaffDetailData,
  getApiErrorMessage,
  ORG_ROLE_LABELS,
  type OrgRole,
  offboardStaffEntry,
  reviewStaffTimeOffRequest,
  STAFF_STATUS_LABELS,
  type StaffAuditEntry,
  type StaffDepartment,
  type StaffLocation,
  type StaffOrgMember,
  type StaffPendingInvitation,
  type StaffRecord,
  type StaffTimeOffRecord,
  type StaffWorkSchedule,
  sendOrganizationInvitation,
  updateMemberOrganizationRole,
  updateStaffEntry,
} from '@/lib/staff-api';
import type { StaffBranchAssignment } from '@/types/erp';

export const Route = createFileRoute('/staff/$staffId')({
  component: StaffDetailPage,
});

const WEEKDAYS_ORDER = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
] as const;

const PERMISSION_MODULES: { key: string; label: string }[] = [
  { key: 'staff', label: 'Staff & Profiles' },
  { key: 'department', label: 'Departments' },
  { key: 'team', label: 'Teams & Allocations' },
  { key: 'timeOff', label: 'Time Off & Leave' },
  { key: 'location', label: 'Branches & Locations' },
  { key: 'inventory', label: 'Inventory & Stock' },
  { key: 'item', label: 'Items & Services' },
  { key: 'order', label: 'Orders & Fulfillment' },
  { key: 'purchaseOrder', label: 'Purchasing' },
  { key: 'auditLog', label: 'Audit Logs' },
];

const LEAVE_TYPE_LABELS: Record<ApiLeaveType, string> = {
  VACATION: 'Vacation',
  SICK: 'Sick Leave',
  PERSONAL: 'Personal',
  PARENTAL: 'Parental',
  UNPAID: 'Unpaid',
  OTHER: 'Other',
};

const TIME_OFF_STATUS_LABELS: Record<StaffTimeOffRecord['status'], string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
};

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function formatDateDisplay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTimestampDisplay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StaffDetailPage() {
  const { staffId } = Route.useParams();
  const { session, organization } = useAuth();

  const [staff, setStaff] = React.useState<StaffRecord | null>(null);
  const [allStaff, setAllStaff] = React.useState<StaffRecord[]>([]);
  const [departments, setDepartments] = React.useState<StaffDepartment[]>([]);
  const [locations, setLocations] = React.useState<StaffLocation[]>([]);
  const [schedules, setSchedules] = React.useState<StaffWorkSchedule[]>([]);
  const [members, setMembers] = React.useState<StaffOrgMember[]>([]);
  const [invitations, setInvitations] = React.useState<StaffPendingInvitation[]>([]);
  const [timeOffRequests, setTimeOffRequests] = React.useState<StaffTimeOffRecord[]>([]);
  const [auditLogs, setAuditLogs] = React.useState<StaffAuditEntry[]>([]);
  const [availableRoles, setAvailableRoles] = React.useState<OrgRole[]>([
    'owner',
    'admin',
    'manager',
    'member',
    'viewer',
  ]);
  const [canReadAudit, setCanReadAudit] = React.useState(true);
  const [canManageInvitations, setCanManageInvitations] = React.useState(false);

  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Editable Profile State
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [displayName, setDisplayName] = React.useState('');
  const [employeeCode, setEmployeeCode] = React.useState('');
  const [workEmail, setWorkEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [jobTitle, setJobTitle] = React.useState('');
  const [employmentType, setEmploymentType] = React.useState<ApiEmploymentType>('FULL_TIME');
  const [status, setStatus] = React.useState<ApiStaffStatus>('ACTIVE');
  const [departmentId, setDepartmentId] = React.useState<string>('NONE');
  const [managerStaffId, setManagerStaffId] = React.useState<string>('NONE');
  const [locationId, setLocationId] = React.useState<string>('NONE');
  const [startDate, setStartDate] = React.useState('');
  const [timezone, setTimezone] = React.useState('UTC');
  const [skillsInput, setSkillsInput] = React.useState('');
  const [bio, setBio] = React.useState('');

  // Inline department quick-create
  const [showNewDept, setShowNewDept] = React.useState(false);
  const [newDeptName, setNewDeptName] = React.useState('');
  const [newDeptCode, setNewDeptCode] = React.useState('');
  const [creatingDept, setCreatingDept] = React.useState(false);

  // Schedule & Role state
  const [selectedScheduleId, setSelectedScheduleId] = React.useState<string>('');
  const [selectedOrgRole, setSelectedOrgRole] = React.useState<OrgRole>('member');
  const [inviteRole, setInviteRole] = React.useState<OrgRole>('member');

  // Action busy flags
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [assigningSchedule, setAssigningSchedule] = React.useState(false);
  const [updatingRole, setUpdatingRole] = React.useState(false);
  const [sendingInvite, setSendingInvite] = React.useState(false);
  const [savingBranch, setSavingBranch] = React.useState(false);
  const [reviewingTimeOffId, setReviewingTimeOffId] = React.useState<string | null>(null);

  // Sheets / Modals
  const [assignBranchOpen, setAssignBranchOpen] = React.useState(false);
  const [newBranchId, setNewBranchId] = React.useState('');
  const [newBranchZones, setNewBranchZones] = React.useState('All Active Zones');
  const [newBranchScope, setNewBranchScope] = React.useState<'Primary' | 'Secondary'>('Secondary');

  const [offboardOpen, setOffboardOpen] = React.useState(false);
  const [offboardEndDate, setOffboardEndDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [offboardReason, setOffboardReason] = React.useState('');
  const [offboarding, setOffboarding] = React.useState(false);

  const [timeOffSheetOpen, setTimeOffSheetOpen] = React.useState(false);
  const [leaveType, setLeaveType] = React.useState<ApiLeaveType>('VACATION');
  const [leaveStart, setLeaveStart] = React.useState('');
  const [leaveEnd, setLeaveEnd] = React.useState('');
  const [leaveReason, setLeaveReason] = React.useState('');
  const [submittingTimeOff, setSubmittingTimeOff] = React.useState(false);

  const loadDetail = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchStaffDetailData(session, staffId);
      setStaff(data.staff);
      setAllStaff(data.allStaff);
      setDepartments(data.departments);
      setLocations(data.locations);
      setSchedules(data.schedules);
      setMembers(data.members);
      setInvitations(data.invitations);
      setTimeOffRequests(data.timeOffRequests);
      setAuditLogs(data.auditLogs);
      setAvailableRoles(data.availableRoles);
      setCanReadAudit(data.canReadAudit);
      setCanManageInvitations(data.canManageInvitations);

      // Hydrate form inputs
      setFirstName(data.staff.firstName);
      setLastName(data.staff.lastName === '-' ? '' : data.staff.lastName);
      setDisplayName(data.staff.displayName);
      setEmployeeCode(data.staff.employeeCode ?? '');
      setWorkEmail(data.staff.workEmail);
      setPhone(data.staff.phone ?? '');
      setJobTitle(data.staff.jobTitle ?? '');
      setEmploymentType(data.staff.employmentType);
      setStatus(data.staff.status);
      setDepartmentId(data.staff.departmentId ?? 'NONE');
      setManagerStaffId(data.staff.managerStaffId ?? 'NONE');
      setLocationId(data.staff.locationId ?? 'NONE');
      setStartDate(toDateInputValue(data.staff.startDate));
      setTimezone(data.staff.timezone || 'UTC');
      setSkillsInput(data.staff.skills.join(', '));
      setBio(data.staff.bio ?? '');
      setSelectedScheduleId(
        data.staff.workScheduleId ?? data.schedules.find((s) => s.isDefault)?.id ?? '',
      );
      if (data.staff.memberRole) {
        setSelectedOrgRole(data.staff.memberRole as OrgRole);
      }
      if (data.locations.length > 0) {
        const firstLocationId = data.locations[0].id;
        setNewBranchId((cur) => cur || firstLocationId);
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, `Failed to load staff member ${staffId}.`));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, staffId]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const linkedMember = React.useMemo(
    () => (staff?.memberId ? (members.find((m) => m.id === staff.memberId) ?? null) : null),
    [members, staff?.memberId],
  );

  const pendingInviteForStaff = React.useMemo(() => {
    if (!staff) return null;
    const email = staff.workEmail.trim().toLowerCase();
    return invitations.find((inv) => inv.email.trim().toLowerCase() === email) ?? null;
  }, [invitations, staff]);

  const activeScheduleObj = React.useMemo(() => {
    if (!staff) return null;
    return (
      schedules.find((s) => s.id === (staff.workScheduleId ?? selectedScheduleId)) ??
      (staff.workSchedule
        ? {
            id: staff.workSchedule.id,
            name: staff.workSchedule.name,
            timezone: staff.workSchedule.timezone,
            weeklyCapacityMinutes: staff.workSchedule.weeklyCapacityMinutes,
            isDefault: false,
            isActive: true,
            workingDays: staff.workSchedule.workingDays ?? {},
            staffCount: 0,
          }
        : null)
    );
  }, [schedules, staff, selectedScheduleId]);

  const handleSaveProfile = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!session || !staff) return;
    if (!firstName.trim() || !workEmail.trim()) {
      toast.error('First name and work email are required.');
      return;
    }

    setSavingProfile(true);
    try {
      const skills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await updateStaffEntry(
        session,
        staff.id,
        {
          firstName,
          lastName: lastName.trim() || '-',
          displayName: displayName.trim() || `${firstName.trim()} ${lastName.trim()}`.trim(),
          employeeCode: employeeCode.trim() ? employeeCode.trim().toUpperCase() : null,
          workEmail,
          phone: phone.trim() ? phone.trim() : null,
          jobTitle: jobTitle.trim() ? jobTitle.trim() : null,
          departmentId: departmentId !== 'NONE' ? departmentId : null,
          managerStaffId: managerStaffId !== 'NONE' ? managerStaffId : null,
          locationId: locationId !== 'NONE' ? locationId : null,
          employmentType,
          status,
          startDate: startDate || null,
          timezone: timezone.trim() || 'UTC',
          skills,
          bio: bio.trim() ? bio.trim() : null,
        },
        staff.metadata,
      );
      toast.success(`Saved profile updates for ${displayName.trim() || firstName.trim()}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save profile updates.'));
    } finally {
      setSavingProfile(false);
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
      toast.success(`Created department "${dept.name}". Save changes to persist assignment.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not create department.'));
    } finally {
      setCreatingDept(false);
    }
  };

  const handleAssignBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !staff || !newBranchId) return;

    setSavingBranch(true);
    try {
      const existing = staff.branchAssignments.filter((a) => a.branchId !== newBranchId);
      const nextAssignments: StaffBranchAssignment[] = [
        ...existing.map((a) =>
          newBranchScope === 'Primary' && a.scope === 'Primary'
            ? { ...a, scope: 'Secondary' as const }
            : a,
        ),
        {
          branchId: newBranchId,
          zones: newBranchZones.trim() || 'All Active Zones',
          scope: newBranchScope,
        },
      ];

      const primaryBranch =
        newBranchScope === 'Primary'
          ? newBranchId
          : (nextAssignments.find((a) => a.scope === 'Primary')?.branchId ?? staff.locationId);

      await updateStaffEntry(
        session,
        staff.id,
        {
          locationId: primaryBranch ?? null,
          branchAssignments: nextAssignments,
        },
        staff.metadata,
      );

      setAssignBranchOpen(false);
      toast.success('Updated branch access authorization.');
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update branch assignment.'));
    } finally {
      setSavingBranch(false);
    }
  };

  const handlePromoteBranchPrimary = async (branchId: string) => {
    if (!session || !staff) return;
    setSavingBranch(true);
    try {
      const nextAssignments: StaffBranchAssignment[] = staff.branchAssignments.map((a) => ({
        ...a,
        scope: a.branchId === branchId ? 'Primary' : 'Secondary',
      }));
      await updateStaffEntry(
        session,
        staff.id,
        { locationId: branchId, branchAssignments: nextAssignments },
        staff.metadata,
      );
      toast.success('Updated primary branch.');
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to change primary branch.'));
    } finally {
      setSavingBranch(false);
    }
  };

  const handleRemoveBranch = async (targetBranchId: string) => {
    if (!session || !staff) return;
    setSavingBranch(true);
    try {
      const remaining = staff.branchAssignments.filter((a) => a.branchId !== targetBranchId);
      const nextPrimary =
        remaining.find((a) => a.scope === 'Primary')?.branchId ?? remaining[0]?.branchId ?? null;
      const normalized = remaining.map((a) => ({
        ...a,
        scope: a.branchId === nextPrimary ? ('Primary' as const) : ('Secondary' as const),
      }));

      await updateStaffEntry(
        session,
        staff.id,
        {
          locationId: nextPrimary,
          branchAssignments: normalized,
        },
        staff.metadata,
      );
      toast.success('Removed branch authorization.');
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove branch assignment.'));
    } finally {
      setSavingBranch(false);
    }
  };

  const handleAssignSchedule = async () => {
    if (!session || !staff || !selectedScheduleId) return;
    setAssigningSchedule(true);
    try {
      await assignStaffWorkSchedule(session, staff.id, selectedScheduleId);
      toast.success('Assigned work schedule and updated weekly capacity.');
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to assign work schedule.'));
    } finally {
      setAssigningSchedule(false);
    }
  };

  const handleUpdateOrgRole = async () => {
    if (!session || !staff?.memberId) return;
    setUpdatingRole(true);
    try {
      await updateMemberOrganizationRole(session, staff.memberId, selectedOrgRole);
      toast.success(`Updated organization role to ${ORG_ROLE_LABELS[selectedOrgRole]}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update organization role.'));
    } finally {
      setUpdatingRole(false);
    }
  };

  const handleSendInvite = async (resend = false) => {
    if (!session || !staff) return;
    setSendingInvite(true);
    try {
      await sendOrganizationInvitation(session, {
        email: staff.workEmail,
        role: inviteRole,
        resend,
      });
      toast.success(
        resend
          ? `Resent workspace invitation to ${staff.workEmail}.`
          : `Sent workspace invitation to ${staff.workEmail}.`,
      );
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to send workspace invitation.'));
    } finally {
      setSendingInvite(false);
    }
  };

  const handleOffboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !staff) return;
    setOffboarding(true);
    try {
      await offboardStaffEntry(session, staff.id, {
        endDate: offboardEndDate || undefined,
        reason: offboardReason || undefined,
      });
      setOffboardOpen(false);
      setOffboardReason('');
      toast.success(`${staff.displayName} has been offboarded.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to offboard staff profile.'));
    } finally {
      setOffboarding(false);
    }
  };

  const handleReactivate = async () => {
    if (!session || !staff) return;
    setSavingProfile(true);
    try {
      await updateStaffEntry(
        session,
        staff.id,
        { status: 'ACTIVE', endDate: null },
        staff.metadata,
      );
      toast.success(`Restored active status for ${staff.displayName}.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to restore active status.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitTimeOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !staff || !leaveStart || !leaveEnd) return;
    setSubmittingTimeOff(true);
    try {
      await createStaffTimeOffRequest(session, {
        staffId: staff.id,
        leaveType,
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason || undefined,
      });
      setTimeOffSheetOpen(false);
      setLeaveStart('');
      setLeaveEnd('');
      setLeaveReason('');
      toast.success('Submitted time-off request.');
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to submit time-off request.'));
    } finally {
      setSubmittingTimeOff(false);
    }
  };

  const handleReviewTimeOff = async (requestId: string, decision: 'APPROVED' | 'REJECTED') => {
    if (!session) return;
    setReviewingTimeOffId(requestId);
    try {
      await reviewStaffTimeOffRequest(session, requestId, decision);
      toast.success(
        decision === 'APPROVED' ? 'Approved leave request.' : 'Rejected leave request.',
      );
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to review time-off request.'));
    } finally {
      setReviewingTimeOffId(null);
    }
  };

  if (loading && !staff) {
    return (
      <div role="status" className="flex flex-col gap-5" aria-label="Loading staff detail">
        <div className="flex items-center justify-between">
          <div className="h-8 w-56 rounded bg-muted animate-pulse" />
          <div className="h-8 w-44 rounded bg-muted animate-pulse" />
        </div>
        <div className="bg-card border border-border rounded-[6px] p-5 flex items-center gap-4">
          <div className="size-12 rounded-full bg-muted animate-pulse" />
          <div className="space-y-2">
            <div className="h-5 w-48 rounded bg-muted animate-pulse" />
            <div className="h-3.5 w-72 rounded bg-muted/70 animate-pulse" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-card border border-border rounded-[6px] p-4 h-20 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (loadError || !staff) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center flex flex-col items-center gap-3">
        <AlertCircle className="size-6 text-destructive" />
        <div className="space-y-1">
          <p className="text-sm font-semibold">Unable to load staff profile</p>
          <p className="text-xs text-muted-foreground max-w-md">
            {loadError ?? `Staff profile ${staffId} was not found in this organization.`}
          </p>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Button variant="outline" size="sm" render={<Link to="/staff" />}>
            Back to Staff
          </Button>
          <Button type="button" size="sm" onClick={() => void loadDetail()} className="gap-1.5">
            <RefreshCw className="size-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      </div>
    );
  }

  const codeDisplay = staff.employeeCode ?? staff.id.slice(0, 8).toUpperCase();
  const weeklyHours = Math.round((staff.weeklyCapacityMinutes / 60) * 10) / 10;
  const locationMap = new Map(locations.map((loc) => [loc.id, loc]));

  return (
    <div className="flex flex-col gap-5">
      {/* Contextual Detail Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs shrink-0"
            render={<Link to="/staff" />}
          >
            <ArrowLeft className="size-3.5" />
            <span>Staff &amp; Roles</span>
          </Button>
          <div className="flex items-center gap-2 text-xs min-w-0">
            <span className="font-mono text-primary font-semibold tabular-nums">{codeDisplay}</span>
            <span className="text-muted-foreground">/</span>
            <h1 className="font-headline text-lg font-bold tracking-tight truncate">
              {staff.displayName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {staff.status === 'OFFBOARDED' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingProfile}
              onClick={() => void handleReactivate()}
              className="rounded-[4px] h-8 gap-1.5 text-xs whitespace-nowrap"
            >
              <CheckCircle2 className="size-3.5" />
              <span>Restore Active</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOffboardOpen(true)}
              className="rounded-[4px] h-8 gap-1.5 text-xs text-destructive hover:text-destructive hover:border-destructive/40 whitespace-nowrap"
            >
              <Ban className="size-3.5" />
              <span>Offboard Staff</span>
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={savingProfile}
            onClick={() => void handleSaveProfile()}
            className="rounded-[4px] h-8 gap-1.5 text-xs whitespace-nowrap"
          >
            {savingProfile ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
          </Button>
        </div>
      </div>

      {/* Staff Identity Summary Card */}
      <section className="bg-card border border-border rounded-[6px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className="size-12 rounded-full text-white flex items-center justify-center font-headline text-base font-bold shrink-0"
            style={{ backgroundColor: staff.avatarColor }}
          >
            {staff.initials}
          </div>
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-headline text-xl font-bold tracking-tight">
                {staff.displayName}
              </h2>
              {staff.jobTitle ? (
                <span className="text-xs font-medium text-muted-foreground">
                  · {staff.jobTitle}
                </span>
              ) : null}
              <StatusBadge label={STAFF_STATUS_LABELS[staff.status]} />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5" />
                <span>{staff.workEmail}</span>
              </span>
              {staff.phone ? (
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Phone className="size-3.5" />
                  <span>{staff.phone}</span>
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="size-3.5" />
                <span>
                  Primary Branch:{' '}
                  {staff.location ? (
                    <span className="font-mono text-foreground">
                      {staff.location.code} ({staff.location.name})
                    </span>
                  ) : (
                    <span>Unassigned</span>
                  )}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="size-3.5" />
                <span>
                  {staff.memberId
                    ? `Portal Role: ${ORG_ROLE_LABELS[(staff.memberRole as OrgRole) ?? 'member'] ?? staff.memberRole}`
                    : pendingInviteForStaff
                      ? 'Workspace Invite Pending'
                      : 'Profile Only (No Portal Account)'}
                </span>
              </span>
            </div>
          </div>
        </div>

        {staff.locationId ? (
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs shrink-0"
            render={<Link to="/branches/$branchId" params={{ branchId: staff.locationId }} />}
          >
            <MapPin className="size-3.5" />
            <span>View Primary Branch</span>
          </Button>
        ) : null}
      </section>

      {/* Staff KPIs */}
      <section
        aria-label="Staff capacity, branches, teams, and audit summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Weekly Capacity</span>
            <Clock className="size-4 text-primary" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">{weeklyHours}h</p>
            <span className="text-xs text-muted-foreground truncate">
              {staff.workSchedule?.name ?? 'Default Schedule'}
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Assigned Branches</span>
            <Store className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {staff.branchAssignments.length}
            </p>
            <span className="text-xs text-muted-foreground truncate font-mono">
              {staff.branchAssignments.length > 0
                ? staff.branchAssignments
                    .map((a) => locationMap.get(a.branchId)?.code ?? a.branchId.slice(0, 6))
                    .join(', ')
                : 'Unassigned'}
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Teams &amp; Reports</span>
            <Users className="size-4 text-status-info" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">
              {staff.teamMemberships.length}
            </p>
            <span className="text-xs text-muted-foreground truncate tabular-nums">
              {staff.directReports.length} direct{' '}
              {staff.directReports.length === 1 ? 'report' : 'reports'}
            </span>
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Audit Events</span>
            <History className="size-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-headline text-2xl font-bold tabular-nums">{auditLogs.length}</p>
            <span className="text-xs text-muted-foreground truncate tabular-nums">
              {auditLogs[0] ? formatTimestampDisplay(auditLogs[0].createdAt) : 'No recorded logs'}
            </span>
          </div>
        </article>
      </section>

      {/* Staff Management Tabs */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs defaultValue="profile" className="w-full gap-0">
          <TabsList variant="line" className="px-4 bg-card overflow-x-auto">
            <TabsTrigger value="profile">Profile &amp; Branches</TabsTrigger>
            <TabsTrigger value="schedule">
              <span>Schedule &amp; Leave</span>
              <TabBadge>{timeOffRequests.length}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="access">
              <span>Roles &amp; Access</span>
            </TabsTrigger>
            <TabsTrigger value="activity">
              <span>Audit Log</span>
              <TabBadge>{auditLogs.length}</TabBadge>
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Profile & Branch Allocation */}
          <TabsContent value="profile" className="p-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Employee Details Form */}
              <form
                onSubmit={handleSaveProfile}
                className="bg-surface-subtle border border-border rounded-[6px] p-4 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Employee Details</h3>
                  <Button
                    type="submit"
                    size="xs"
                    variant="outline"
                    disabled={savingProfile}
                    className="rounded-[4px]"
                  >
                    {savingProfile ? 'Saving...' : 'Update Profile'}
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-first" className="text-xs text-muted-foreground">
                      First Name *
                    </Label>
                    <Input
                      id="stf-first"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="h-9 rounded-[4px] text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-last" className="text-xs text-muted-foreground">
                      Last Name
                    </Label>
                    <Input
                      id="stf-last"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="h-9 rounded-[4px] text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-display" className="text-xs text-muted-foreground">
                      Display Name
                    </Label>
                    <Input
                      id="stf-display"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="h-9 rounded-[4px] text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-code" className="text-xs text-muted-foreground">
                      Employee Code
                    </Label>
                    <Input
                      id="stf-code"
                      value={employeeCode}
                      onChange={(e) => setEmployeeCode(e.target.value)}
                      placeholder="EMP-001"
                      className="h-9 rounded-[4px] font-mono uppercase text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-email" className="text-xs text-muted-foreground">
                      Work Email *
                    </Label>
                    <Input
                      id="stf-email"
                      type="email"
                      required
                      value={workEmail}
                      onChange={(e) => setWorkEmail(e.target.value)}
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
                    <Label htmlFor="stf-title" className="text-xs text-muted-foreground">
                      Job Title
                    </Label>
                    <Input
                      id="stf-title"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      className="h-9 rounded-[4px] text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Employment Type</Label>
                    <Select
                      value={employmentType}
                      onValueChange={(v) => v && setEmploymentType(v as ApiEmploymentType)}
                    >
                      <SelectTrigger className="h-9 rounded-[4px] text-xs w-full bg-card">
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
                    <Label className="text-xs text-muted-foreground">Lifecycle Status</Label>
                    <Select
                      value={status}
                      onValueChange={(v) => v && setStatus(v as ApiStaffStatus)}
                    >
                      <SelectTrigger className="h-9 rounded-[4px] text-xs w-full bg-card">
                        <SelectValue>
                          {
                            (
                              {
                                ACTIVE: 'Active',
                                PREBOARDING: 'Preboarding',
                                ON_LEAVE: 'On Leave',
                                OFFBOARDED: 'Offboarded',
                              } as Record<string, string>
                            )[status]
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ACTIVE">Active</SelectItem>
                        <SelectItem value="PREBOARDING">Preboarding</SelectItem>
                        <SelectItem value="ON_LEAVE">On Leave</SelectItem>
                        <SelectItem value="OFFBOARDED">Offboarded</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="stf-start" className="text-xs text-muted-foreground">
                      Start Date
                    </Label>
                    <Input
                      id="stf-start"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="h-9 rounded-[4px] text-xs tabular-nums bg-card"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-muted-foreground">Department</Label>
                      <button
                        type="button"
                        onClick={() => setShowNewDept((prev) => !prev)}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        {showNewDept ? 'Cancel' : '+ New department'}
                      </button>
                    </div>
                    {showNewDept ? (
                      <div className="border border-border rounded-[4px] p-2.5 bg-card space-y-2">
                        <div className="grid grid-cols-3 gap-2">
                          <Input
                            value={newDeptName}
                            onChange={(e) => setNewDeptName(e.target.value)}
                            placeholder="Fulfillment"
                            className="col-span-2 h-8 text-xs rounded-[4px]"
                          />
                          <Input
                            value={newDeptCode}
                            onChange={(e) => setNewDeptCode(e.target.value)}
                            placeholder="FUL"
                            className="h-8 text-xs font-mono uppercase rounded-[4px]"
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
                          {creatingDept ? 'Creating...' : 'Create & Select'}
                        </Button>
                      </div>
                    ) : (
                      <Select value={departmentId} onValueChange={(v) => v && setDepartmentId(v)}>
                        <SelectTrigger className="h-9 rounded-[4px] text-xs w-full bg-card">
                          <SelectValue placeholder="Unassigned">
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

                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Reporting Manager</Label>
                    <Select value={managerStaffId} onValueChange={(v) => v && setManagerStaffId(v)}>
                      <SelectTrigger className="h-9 rounded-[4px] text-xs w-full bg-card">
                        <SelectValue placeholder="No Manager">
                          {managerStaffId === 'NONE'
                            ? 'No Manager'
                            : allStaff.find((s) => s.id === managerStaffId)?.displayName}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">No Manager</SelectItem>
                        {allStaff
                          .filter((s) => s.id !== staff.id && s.status !== 'OFFBOARDED')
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
                    <Label htmlFor="stf-tz" className="text-xs text-muted-foreground">
                      IANA Timezone
                    </Label>
                    <Input
                      id="stf-tz"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      placeholder="America/New_York"
                      className="h-9 rounded-[4px] text-xs font-mono bg-card"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="stf-skills" className="text-xs text-muted-foreground">
                      Skills (comma-separated)
                    </Label>
                    <Input
                      id="stf-skills"
                      value={skillsInput}
                      onChange={(e) => setSkillsInput(e.target.value)}
                      placeholder="Forklift, Cycle Counting, POS Lead"
                      className="h-9 rounded-[4px] text-xs bg-card"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="stf-bio" className="text-xs text-muted-foreground">
                      Notes / Bio
                    </Label>
                    <Textarea
                      id="stf-bio"
                      rows={2}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Operational scope, certifications, or onboarding notes"
                      className="rounded-[4px] text-xs bg-card"
                    />
                  </div>
                </div>
              </form>

              {/* Right Column: Branch Access + Team Memberships */}
              <div className="flex flex-col gap-5">
                <div className="bg-surface-subtle border border-border rounded-[6px] p-4 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold">Branch &amp; Zone Allocation</h3>
                      <p className="text-[11px] text-muted-foreground">
                        Canonical primary branch location and secondary facility authorizations
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={savingBranch || locations.length === 0}
                      className="rounded-[4px] gap-1 shrink-0"
                      onClick={() => {
                        if (locations.length > 0 && !newBranchId) {
                          setNewBranchId(locations[0].id);
                        }
                        setAssignBranchOpen(true);
                      }}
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
                        {staff.branchAssignments.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={4}
                              className="text-center text-xs text-muted-foreground py-6"
                            >
                              No branches assigned yet.
                            </TableCell>
                          </TableRow>
                        ) : (
                          staff.branchAssignments.map((assignment) => {
                            const loc = locationMap.get(assignment.branchId);
                            return (
                              <TableRow key={assignment.branchId}>
                                <TableCell>
                                  <Link
                                    to="/branches/$branchId"
                                    params={{ branchId: assignment.branchId }}
                                    className="font-mono text-xs text-primary hover:underline font-semibold"
                                  >
                                    {loc?.code ?? assignment.branchId.slice(0, 8)}
                                  </Link>
                                  <p className="text-[11px] text-muted-foreground">
                                    {loc?.name ?? 'Assigned Location'}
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
                                <TableCell className="text-right space-x-1">
                                  {assignment.scope !== 'Primary' ? (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="xs"
                                      disabled={savingBranch}
                                      onClick={() =>
                                        void handlePromoteBranchPrimary(assignment.branchId)
                                      }
                                      className="text-xs text-muted-foreground hover:text-primary"
                                    >
                                      Set Primary
                                    </Button>
                                  ) : null}
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    disabled={savingBranch}
                                    onClick={() => void handleRemoveBranch(assignment.branchId)}
                                    className="text-muted-foreground hover:text-destructive"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Team Memberships & Direct Reports */}
                <div className="bg-surface-subtle border border-border rounded-[6px] p-4 flex flex-col gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">Teams &amp; Direct Reports</h3>
                    <p className="text-[11px] text-muted-foreground">
                      Active team capacity allocations and reporting hierarchy
                    </p>
                  </div>

                  {staff.teamMemberships.length === 0 && staff.directReports.length === 0 ? (
                    <div className="bg-card border border-border rounded-[4px] p-4 text-xs text-muted-foreground">
                      No active team memberships or direct reports linked to this profile.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {staff.teamMemberships.length > 0 ? (
                        <div className="bg-card border border-border rounded-[4px] overflow-hidden">
                          <Table>
                            <TableHeader>
                              <TableRow className="bg-surface-subtle">
                                <TableHead className="text-[11px] uppercase">Team</TableHead>
                                <TableHead className="text-[11px] uppercase">Role</TableHead>
                                <TableHead className="text-[11px] uppercase text-right">
                                  Allocation
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {staff.teamMemberships.map((tm) => (
                                <TableRow key={tm.id}>
                                  <TableCell className="text-xs font-medium">
                                    {tm.teamName}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground">
                                    {tm.roleInTeam}
                                  </TableCell>
                                  <TableCell className="text-xs font-mono tabular-nums text-right">
                                    {tm.allocationPct}%
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      ) : null}

                      {staff.directReports.length > 0 ? (
                        <div className="bg-card border border-border rounded-[4px] p-3 space-y-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Direct Reports ({staff.directReports.length})
                          </p>
                          <div className="divide-y divide-border">
                            {staff.directReports.map((rep) => (
                              <Link
                                key={rep.id}
                                to="/staff/$staffId"
                                params={{ staffId: rep.id }}
                                className="py-1.5 flex items-center justify-between text-xs hover:text-primary"
                              >
                                <span className="font-medium">{rep.displayName}</span>
                                <span className="text-muted-foreground">
                                  {rep.jobTitle ?? STAFF_STATUS_LABELS[rep.status]}
                                </span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </TabsContent>

          {/* Tab 2: Work Schedule & Leave */}
          <TabsContent value="schedule" className="p-5 space-y-5">
            <div className="bg-surface-subtle border border-border rounded-[6px] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Work Schedule Assignment</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Assigning a schedule updates the employee&apos;s weekly capacity and working
                    hours
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={selectedScheduleId}
                    onValueChange={(v) => v && setSelectedScheduleId(v)}
                  >
                    <SelectTrigger className="h-8 w-64 rounded-[4px] text-xs bg-card">
                      <SelectValue placeholder="Select work schedule">
                        {(() => {
                          const sched = schedules.find((s) => s.id === selectedScheduleId);
                          return sched
                            ? `${sched.name} (${Math.round(sched.weeklyCapacityMinutes / 60)}h/wk · ${sched.timezone})`
                            : undefined;
                        })()}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {schedules.map((sched) => (
                        <SelectItem key={sched.id} value={sched.id}>
                          {sched.name} ({Math.round(sched.weeklyCapacityMinutes / 60)}h/wk ·{' '}
                          {sched.timezone})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={assigningSchedule || !selectedScheduleId}
                    onClick={() => void handleAssignSchedule()}
                    className="h-8 rounded-[4px] text-xs gap-1.5"
                  >
                    {assigningSchedule ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <CalendarClock className="size-3.5" />
                    )}
                    <span>Assign Schedule</span>
                  </Button>
                </div>
              </div>

              {activeScheduleObj ? (
                <div className="bg-card border border-border rounded-[4px] overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-surface-subtle">
                        <TableHead className="text-[11px] uppercase">Day</TableHead>
                        <TableHead className="text-[11px] uppercase">Status</TableHead>
                        <TableHead className="text-[11px] uppercase">Shift Hours</TableHead>
                        <TableHead className="text-[11px] uppercase text-right">Break</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {WEEKDAYS_ORDER.map(({ key, label }) => {
                        const dayCfg = activeScheduleObj.workingDays[key];
                        const enabled = dayCfg?.enabled ?? false;
                        return (
                          <TableRow key={key}>
                            <TableCell className="text-xs font-medium">{label}</TableCell>
                            <TableCell>
                              <StatusBadge
                                label={enabled ? 'Working Day' : 'Off'}
                                tone={enabled ? 'success' : 'neutral'}
                                showDot={false}
                              />
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums">
                              {enabled ? `${dayCfg.start} – ${dayCfg.end}` : '—'}
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums text-right text-muted-foreground">
                              {enabled ? `${dayCfg.breakMinutes}m` : '—'}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="bg-card border border-border rounded-[4px] p-4 text-xs text-muted-foreground">
                  No work schedule details available for this organization yet.
                </div>
              )}
            </div>

            {/* Time-Off Requests */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Time-Off &amp; Leave History</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Live leave requests recorded against this staff profile
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-[4px] gap-1"
                  onClick={() => setTimeOffSheetOpen(true)}
                >
                  <Plus className="size-3" />
                  <span>Log Time Off</span>
                </Button>
              </div>

              <div className="border border-border rounded-[4px] overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-surface-subtle">
                      <TableHead className="text-[11px] uppercase">Leave Type</TableHead>
                      <TableHead className="text-[11px] uppercase">Date Range</TableHead>
                      <TableHead className="text-[11px] uppercase">Duration</TableHead>
                      <TableHead className="text-[11px] uppercase">Reason</TableHead>
                      <TableHead className="text-[11px] uppercase">Status</TableHead>
                      <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {timeOffRequests.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center text-xs text-muted-foreground py-6"
                        >
                          No time-off requests recorded for {staff.displayName}.
                        </TableCell>
                      </TableRow>
                    ) : (
                      timeOffRequests.map((req) => (
                        <TableRow key={req.id}>
                          <TableCell className="text-xs font-medium">
                            {LEAVE_TYPE_LABELS[req.leaveType]}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {formatDateDisplay(req.startDate)} – {formatDateDisplay(req.endDate)}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {Math.round((req.totalMinutes / 60) * 10) / 10}h
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                            {req.reason ?? '—'}
                          </TableCell>
                          <TableCell>
                            <StatusBadge label={TIME_OFF_STATUS_LABELS[req.status]} />
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            {req.status === 'PENDING' ? (
                              <>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  disabled={reviewingTimeOffId === req.id}
                                  onClick={() => void handleReviewTimeOff(req.id, 'APPROVED')}
                                  className="text-status-success hover:text-status-success"
                                  aria-label="Approve leave request"
                                >
                                  <Check className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  disabled={reviewingTimeOffId === req.id}
                                  onClick={() => void handleReviewTimeOff(req.id, 'REJECTED')}
                                  className="text-destructive hover:text-destructive"
                                  aria-label="Reject leave request"
                                >
                                  <X className="size-3.5" />
                                </Button>
                              </>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">
                                {req.reviewedByName ? `By ${req.reviewedByName}` : '—'}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>

          {/* Tab 3: Roles & Workspace Access */}
          <TabsContent value="access" className="p-5 space-y-5">
            {staff.memberId ? (
              <div className="bg-surface-subtle border border-border rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="size-5 text-status-success shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold">Workspace Member Role</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Linked account:{' '}
                      <span className="font-medium text-foreground">
                        {linkedMember?.user.email ?? staff.workEmail}
                      </span>{' '}
                      · Role controls backend API authorization across all modules
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Select
                    value={selectedOrgRole}
                    onValueChange={(v) => v && setSelectedOrgRole(v as OrgRole)}
                  >
                    <SelectTrigger className="h-8 w-40 rounded-[4px] text-xs bg-card">
                      <SelectValue>
                        {ORG_ROLE_LABELS[selectedOrgRole] ?? selectedOrgRole}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {availableRoles.map((roleKey) => (
                        <SelectItem key={roleKey} value={roleKey}>
                          {ORG_ROLE_LABELS[roleKey] ?? roleKey}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={updatingRole || selectedOrgRole === staff.memberRole}
                    onClick={() => void handleUpdateOrgRole()}
                    className="h-8 rounded-[4px] text-xs gap-1.5"
                  >
                    {updatingRole ? <Loader2 className="size-3.5 animate-spin" /> : null}
                    <span>Update Role</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="bg-surface-subtle border border-border rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">
                    {pendingInviteForStaff
                      ? 'Workspace Invitation Pending Acceptance'
                      : 'No Linked Workspace Account'}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {pendingInviteForStaff
                      ? `An invitation for ${staff.workEmail} (${pendingInviteForStaff.role ?? 'member'}) expires on ${formatDateDisplay(pendingInviteForStaff.expiresAt)}.`
                      : `Dispatch an organization email invitation so ${staff.displayName} can sign in to Scace ERP with ${staff.workEmail}.`}
                  </p>
                </div>

                {canManageInvitations ? (
                  <div className="flex items-center gap-2">
                    <Select
                      value={inviteRole}
                      onValueChange={(v) => v && setInviteRole(v as OrgRole)}
                    >
                      <SelectTrigger className="h-8 w-36 rounded-[4px] text-xs bg-card">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="member">Member</SelectItem>
                        <SelectItem value="manager">Manager</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="viewer">Viewer</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="sm"
                      disabled={sendingInvite}
                      onClick={() => void handleSendInvite(Boolean(pendingInviteForStaff))}
                      className="h-8 rounded-[4px] text-xs gap-1.5"
                    >
                      {sendingInvite ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Mail className="size-3.5" />
                      )}
                      <span>{pendingInviteForStaff ? 'Resend Invite' : 'Send Invite'}</span>
                    </Button>
                  </div>
                ) : null}
              </div>
            )}

            {/* Effective Backend Permissions Matrix */}
            <div className="space-y-2">
              <div>
                <h3 className="text-sm font-semibold">Effective Module Capabilities</h3>
                <p className="text-xs text-muted-foreground">
                  {linkedMember
                    ? `Derived directly from the member's "${ORG_ROLE_LABELS[(linkedMember.role as OrgRole) ?? 'member'] ?? linkedMember.role}" organization role.`
                    : 'Capabilities become active once the staff member accepts a workspace invitation and links their account.'}
                </p>
              </div>

              <div className="border border-border rounded-[4px] overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-surface-subtle">
                      <TableHead className="text-[11px] uppercase">Resource Scope</TableHead>
                      <TableHead className="text-[11px] uppercase">Granted Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {PERMISSION_MODULES.map((mod) => {
                      const actions = linkedMember?.permissions?.[mod.key] ?? [];
                      return (
                        <TableRow key={mod.key}>
                          <TableCell className="text-xs font-medium">{mod.label}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {actions.length > 0 ? actions.join(', ') : 'None'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>

          {/* Tab 4: Audit Log */}
          <TabsContent value="activity" className="p-5 space-y-3">
            {!canReadAudit ? (
              <div className="bg-surface-subtle border border-border rounded-[6px] p-4 text-xs text-muted-foreground">
                Your current organization role does not include audit log read permissions.
              </div>
            ) : (
              <div className="border border-border rounded-[4px] overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-surface-subtle">
                      <TableHead className="text-[11px] uppercase">Timestamp</TableHead>
                      <TableHead className="text-[11px] uppercase">Event Action</TableHead>
                      <TableHead className="text-[11px] uppercase">Actor</TableHead>
                      <TableHead className="text-[11px] uppercase">Resource</TableHead>
                      <TableHead className="text-[11px] uppercase">IP Address</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="text-center text-xs text-muted-foreground py-6"
                        >
                          No audit log entries recorded for {staff.displayName} yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      auditLogs.map((entry) => (
                        <TableRow key={entry.id}>
                          <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                            {formatTimestampDisplay(entry.createdAt)}
                          </TableCell>
                          <TableCell className="font-mono text-xs font-medium">
                            {entry.action}
                          </TableCell>
                          <TableCell className="text-xs">
                            {entry.actorName ?? entry.actorUserId ?? 'System'}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {entry.resourceType}
                            {entry.resourceId ? ` · ${entry.resourceId.slice(0, 8)}` : ''}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                            {entry.ipAddress ?? '—'}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </section>

      {/* Assign Branch Sheet */}
      <Sheet open={assignBranchOpen} onOpenChange={setAssignBranchOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Assign Branch Access</SheetTitle>
            <SheetDescription>
              Authorize {staff.displayName} to operate at an organization location.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAssignBranch} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Facility / Branch</Label>
              <Select value={newBranchId} onValueChange={(v) => v && setNewBranchId(v)}>
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue placeholder="Select location">
                    {locations.find((loc) => loc.id === newBranchId)?.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id}>
                      {loc.code} — {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Authorized Zones</Label>
              <Input
                value={newBranchZones}
                onChange={(e) => setNewBranchZones(e.target.value)}
                placeholder="e.g. Receiving & Floor"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Assignment Scope</Label>
              <Select
                value={newBranchScope}
                onValueChange={(v) => v && setNewBranchScope(v as 'Primary' | 'Secondary')}
              >
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Primary">Primary (Canonical Home Branch)</SelectItem>
                  <SelectItem value="Secondary">Secondary (Multi-Branch Access)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={savingBranch}
                onClick={() => setAssignBranchOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingBranch || !newBranchId}>
                {savingBranch ? 'Saving...' : 'Save Assignment'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Offboard Staff Sheet */}
      <Sheet open={offboardOpen} onOpenChange={setOffboardOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Offboard {staff.displayName}</SheetTitle>
            <SheetDescription>
              Transitions status to Offboarded, records the separation date in the audit log, and
              deactivates all active team memberships.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleOffboard} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="offboard-date" className="text-xs">
                Effective End Date
              </Label>
              <Input
                id="offboard-date"
                type="date"
                value={offboardEndDate}
                onChange={(e) => setOffboardEndDate(e.target.value)}
                className="h-9 rounded-[4px] text-xs tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="offboard-reason" className="text-xs">
                Offboarding Reason (optional)
              </Label>
              <Textarea
                id="offboard-reason"
                rows={3}
                value={offboardReason}
                onChange={(e) => setOffboardReason(e.target.value)}
                placeholder="End of contract, role transition, or resignation"
                className="rounded-[4px] text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={offboarding}
                onClick={() => setOffboardOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={offboarding}
                className="gap-1.5"
              >
                {offboarding ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>{offboarding ? 'Offboarding...' : 'Confirm Offboarding'}</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Log Time-Off Sheet */}
      <Sheet open={timeOffSheetOpen} onOpenChange={setTimeOffSheetOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Log Time-Off Request</SheetTitle>
            <SheetDescription>Record a leave request for {staff.displayName}.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSubmitTimeOff} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Leave Type</Label>
              <Select value={leaveType} onValueChange={(v) => v && setLeaveType(v as ApiLeaveType)}>
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue>
                    {
                      (
                        {
                          VACATION: 'Vacation',
                          SICK: 'Sick Leave',
                          PERSONAL: 'Personal',
                          PARENTAL: 'Parental',
                          UNPAID: 'Unpaid',
                          OTHER: 'Other',
                        } as Record<string, string>
                      )[leaveType]
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="VACATION">Vacation</SelectItem>
                  <SelectItem value="SICK">Sick Leave</SelectItem>
                  <SelectItem value="PERSONAL">Personal</SelectItem>
                  <SelectItem value="PARENTAL">Parental</SelectItem>
                  <SelectItem value="UNPAID">Unpaid</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="leave-start" className="text-xs">
                  Start Date *
                </Label>
                <Input
                  id="leave-start"
                  type="date"
                  required
                  value={leaveStart}
                  onChange={(e) => setLeaveStart(e.target.value)}
                  className="h-9 rounded-[4px] text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="leave-end" className="text-xs">
                  End Date *
                </Label>
                <Input
                  id="leave-end"
                  type="date"
                  required
                  value={leaveEnd}
                  onChange={(e) => setLeaveEnd(e.target.value)}
                  className="h-9 rounded-[4px] text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="leave-reason" className="text-xs">
                Reason / Notes
              </Label>
              <Textarea
                id="leave-reason"
                rows={2}
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Optional leave notes"
                className="rounded-[4px] text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={submittingTimeOff}
                onClick={() => setTimeOffSheetOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submittingTimeOff}>
                {submittingTimeOff ? 'Submitting...' : 'Submit Request'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
