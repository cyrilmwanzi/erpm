import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@scace/ui/context-menu';
import { DatePicker, formatIsoDate, parseIsoDate } from '@scace/ui/date-picker';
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
import { createFileRoute, Link } from '@tanstack/react-router';
import { addDays, differenceInCalendarDays, format, startOfWeek } from 'date-fns';
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  GanttChartSquare,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { formatShiftWindowLabel, groupShiftCoverageByHour, parseShiftTimes } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import {
  type ApiShiftTemplate,
  cancelWorkShiftRecord,
  createShiftTemplateRecord,
  createWorkShiftRecord,
  type ErpShiftView,
  fetchShiftsWorkspaceData,
  getApiErrorMessage,
  publishWorkShiftsRange,
  reassignWorkShiftRecord,
  updateShiftTemplateRecord,
  updateWorkShiftRecord,
} from '@/lib/workforce-ops-api';
import { WorkforceSubNav } from '@/routes/staff/index';
import type {
  Branch,
  DayOfWeek,
  ShiftAssignment,
  ShiftWindowConfig,
  StaffMember,
} from '@/types/erp';

export const Route = createFileRoute('/shifts')({
  component: StaffShiftsPage,
});

const DEFAULT_WINDOWS: ShiftWindowConfig[] = [
  { id: 'WIN-MORNING', label: 'Morning', startTime: '06:00', endTime: '14:00' },
  { id: 'WIN-AFTERNOON', label: 'Afternoon', startTime: '14:00', endTime: '22:00' },
  { id: 'WIN-NIGHT', label: 'Night', startTime: '22:00', endTime: '06:00' },
];

const DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const JS_DAY_TO_DOW: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type PeriodPreset = 'this_week' | 'next_week' | 'two_weeks' | 'custom';
type ShiftViewMode = 'matrix' | 'timeline' | 'table';
type TimelineScale = 'period' | 'hourly';

interface PeriodDay {
  iso: string;
  dayOfWeek: DayOfWeek;
  shortDate: string;
  dayNum: string;
  isToday: boolean;
}

function getDayOfWeekFromIso(iso: string): DayOfWeek {
  const parsed = parseIsoDate(iso);
  if (!parsed) return 'Mon';
  return JS_DAY_TO_DOW[parsed.getDay()] ?? 'Mon';
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const parsed = parseIsoDate(iso) ?? new Date();
  return formatIsoDate(addDays(parsed, deltaDays));
}

function doesShiftMatchDay(shift: ShiftAssignment, day: PeriodDay): boolean {
  if (shift.date) {
    return shift.date === day.iso;
  }
  return shift.dayOfWeek === day.dayOfWeek;
}

function buildShiftTimestamps(dateIso: string, startTime: string, endTime: string) {
  const start = new Date(`${dateIso}T${startTime}:00`);
  const parsed = parseShiftTimes('Shift', startTime, endTime);
  const endBase = parsed.isOvernight ? shiftIsoDate(dateIso, 1) : dateIso;
  const end = new Date(`${endBase}T${endTime}:00`);
  return {
    startAt: start.toISOString(),
    endAt: end.toISOString(),
  };
}

const SHIFT_BAR_TONES: Record<ShiftAssignment['status'], string> = {
  Confirmed: 'bg-status-success-bg border-status-success/40 text-status-success-fg',
  Pending: 'bg-status-warning-bg border-status-warning/40 text-status-warning-fg',
  Open: 'bg-status-warning-bg/60 border-dashed border-status-warning/60 text-status-warning-fg',
  Leave: 'bg-status-info-bg border-status-info/40 text-status-info-fg',
};

export function StaffShiftsPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();

  const todayIso = React.useMemo(() => formatIsoDate(new Date()), []);
  const currentWeekStart = React.useMemo(
    () => formatIsoDate(startOfWeek(new Date(), { weekStartsOn: 1 })),
    [],
  );

  const [shifts, setShifts] = React.useState<ErpShiftView[]>([]);
  const [apiWindows, setApiWindows] = React.useState<ShiftWindowConfig[]>([]);
  const [apiTemplates, setApiTemplates] = React.useState<ApiShiftTemplate[]>([]);
  const [staff, setStaff] = React.useState<StaffMember[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [viewMode, setViewMode] = React.useState<ShiftViewMode>('matrix');
  const [timelineScale, setTimelineScale] = React.useState<TimelineScale>('period');
  const [statusFilter, setStatusFilter] = React.useState<'All' | ShiftAssignment['status']>('All');

  // Custom Time Period selector
  const [periodPreset, setPeriodPreset] = React.useState<PeriodPreset>('this_week');
  const [periodStartIso, setPeriodStartIso] = React.useState(currentWeekStart);
  const [periodEndIso, setPeriodEndIso] = React.useState(() => shiftIsoDate(currentWeekStart, 6));
  const [focusedDayIso, setFocusedDayIso] = React.useState(todayIso);

  const shiftWindows = apiWindows.length > 0 ? apiWindows : DEFAULT_WINDOWS;

  // Shift assignment / edit Sheet state
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editingShift, setEditingShift] = React.useState<ErpShiftView | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [staffId, setStaffId] = React.useState('');
  const [branchId, setBranchId] = React.useState('');
  const [shiftDate, setShiftDate] = React.useState(todayIso);
  const [dayOfWeek, setDayOfWeek] = React.useState<DayOfWeek>(() => getDayOfWeekFromIso(todayIso));
  const [useCustomTime, setUseCustomTime] = React.useState(false);
  const [selectedWindowId, setSelectedWindowId] = React.useState(DEFAULT_WINDOWS[0].id);
  const [customWindowName, setCustomWindowName] = React.useState('Split Shift');
  const [customStartTime, setCustomStartTime] = React.useState('09:00');
  const [customEndTime, setCustomEndTime] = React.useState('17:00');
  const [zone, setZone] = React.useState('Operations Floor');
  const [shiftStatus, setShiftStatus] = React.useState<ShiftAssignment['status']>('Confirmed');
  const [notes, setNotes] = React.useState('');

  // Custom Shift Windows manager Sheet state
  const [windowsSheetOpen, setWindowsSheetOpen] = React.useState(false);
  const [draftWindows, setDraftWindows] = React.useState<ShiftWindowConfig[]>(shiftWindows);
  const [newWinLabel, setNewWinLabel] = React.useState('');
  const [newWinStart, setNewWinStart] = React.useState('10:00');
  const [newWinEnd, setNewWinEnd] = React.useState('18:00');

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchShiftsWorkspaceData(
        session,
        {
          from: periodStartIso,
          to: periodEndIso,
          locationId: state.activeBranchId,
        },
        organization?.id,
      );
      setShifts(data.shifts);
      setApiWindows(data.shiftWindows);
      setApiTemplates(data.templates);
      setStaff(data.staff);
      setBranches(data.branches);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load workforce shifts.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, periodStartIso, periodEndIso, state.activeBranchId]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  React.useEffect(() => {
    setDraftWindows(shiftWindows);
  }, [shiftWindows]);

  const applyPeriodPreset = (preset: PeriodPreset) => {
    setPeriodPreset(preset);
    if (preset === 'this_week') {
      setPeriodStartIso(currentWeekStart);
      setPeriodEndIso(shiftIsoDate(currentWeekStart, 6));
      setFocusedDayIso(todayIso);
    } else if (preset === 'next_week') {
      const nextStart = shiftIsoDate(currentWeekStart, 7);
      setPeriodStartIso(nextStart);
      setPeriodEndIso(shiftIsoDate(nextStart, 6));
      setFocusedDayIso(nextStart);
    } else if (preset === 'two_weeks') {
      setPeriodStartIso(currentWeekStart);
      setPeriodEndIso(shiftIsoDate(currentWeekStart, 13));
      setFocusedDayIso(todayIso);
    }
  };

  const periodDays: PeriodDay[] = React.useMemo(() => {
    const start = parseIsoDate(periodStartIso) ?? new Date();
    const rawEnd = parseIsoDate(periodEndIso) ?? addDays(start, 6);
    const end = new Date(Math.max(start.getTime(), rawEnd.getTime()));
    const count = Math.min(31, Math.max(1, differenceInCalendarDays(end, start) + 1));
    return Array.from({ length: count }, (_, i) => {
      const dateObj = addDays(start, i);
      const iso = formatIsoDate(dateObj);
      return {
        iso,
        dayOfWeek: JS_DAY_TO_DOW[dateObj.getDay()] ?? 'Mon',
        shortDate: format(dateObj, 'MMM d'),
        dayNum: format(dateObj, 'd'),
        isToday: iso === todayIso,
      };
    });
  }, [periodStartIso, periodEndIso, todayIso]);

  React.useEffect(() => {
    if (periodDays.length > 0 && !periodDays.some((d) => d.iso === focusedDayIso)) {
      setFocusedDayIso(periodDays[0].iso);
    }
  }, [periodDays, focusedDayIso]);

  const branchCodeById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) map.set(b.id, b.code ?? b.name);
    return map;
  }, [branches]);

  const scopedShifts = React.useMemo(
    () =>
      shifts.filter((s) => {
        if (state.activeBranchId !== 'ALL' && s.branchId !== state.activeBranchId) {
          return false;
        }
        if (s.date) {
          return periodDays.some((d) => d.iso === s.date);
        }
        return periodDays.some((d) => d.dayOfWeek === s.dayOfWeek);
      }),
    [shifts, state.activeBranchId, periodDays],
  );

  const filteredShifts = React.useMemo(
    () => scopedShifts.filter((s) => (statusFilter === 'All' ? true : s.status === statusFilter)),
    [scopedShifts, statusFilter],
  );

  const scheduledCount = scopedShifts.filter((s) => s.status !== 'Open').length;
  const openGapCount = scopedShifts.filter((s) => s.status === 'Open').length;
  const pendingCount = scopedShifts.filter((s) => s.status === 'Pending').length;
  const totalScheduledHours = React.useMemo(() => {
    const base = scopedShifts
      .filter((s) => s.status !== 'Open' && s.status !== 'Leave')
      .reduce((sum, s) => {
        const parsed = parseShiftTimes(s.shiftWindow, s.startTime, s.endTime);
        return sum + parsed.durationHours + (s.overtimeHours ?? 0);
      }, 0);
    return Number(base.toFixed(1));
  }, [scopedShifts]);
  const totalOvertime = scopedShifts.reduce((sum, s) => sum + (s.overtimeHours ?? 0), 0);

  const matrixRows = React.useMemo(() => {
    const rows = shiftWindows.map((win) => ({
      id: win.id,
      name: win.label,
      timeRange: `${win.startTime}–${win.endTime}`,
      fullLabel: formatShiftWindowLabel(win.label, win.startTime, win.endTime),
      startTime: win.startTime,
      endTime: win.endTime,
      isCustomAdhoc: false,
    }));
    const knownLabels = new Set(rows.map((r) => r.fullLabel));
    for (const shift of filteredShifts) {
      if (!knownLabels.has(shift.shiftWindow)) {
        knownLabels.add(shift.shiftWindow);
        const parsed = parseShiftTimes(shift.shiftWindow, shift.startTime, shift.endTime);
        rows.push({
          id: `ADHOC-${shift.shiftWindow}`,
          name: shift.shiftWindow.split(' (')[0] || 'Custom',
          timeRange: `${parsed.startTime}–${parsed.endTime}`,
          fullLabel: shift.shiftWindow,
          startTime: parsed.startTime,
          endTime: parsed.endTime,
          isCustomAdhoc: true,
        });
      }
    }
    return rows;
  }, [shiftWindows, filteredShifts]);

  const defaultBranchId =
    state.activeBranchId !== 'ALL' ? state.activeBranchId : (branches[0]?.id ?? '');

  const openCreateModal = (opts?: {
    day?: DayOfWeek;
    dateIso?: string;
    windowId?: string;
    staffId?: string;
    customStart?: string;
    customEnd?: string;
  }) => {
    setEditingShift(null);
    setConfirmDeleteId(null);
    setStaffId(
      opts?.staffId && opts.staffId !== 'UNASSIGNED' ? opts.staffId : (staff[0]?.id ?? ''),
    );
    setBranchId(defaultBranchId);
    const chosenDate = opts?.dateIso || focusedDayIso || periodStartIso || todayIso;
    setShiftDate(chosenDate);
    setDayOfWeek(opts?.day ?? getDayOfWeekFromIso(chosenDate));
    if (opts?.customStart && opts?.customEnd) {
      setUseCustomTime(true);
      setCustomWindowName('Custom Shift');
      setCustomStartTime(opts.customStart);
      setCustomEndTime(opts.customEnd);
    } else {
      setUseCustomTime(false);
      setSelectedWindowId(opts?.windowId ?? shiftWindows[0]?.id ?? '');
      setCustomWindowName('Split Shift');
      setCustomStartTime('09:00');
      setCustomEndTime('17:00');
    }
    setZone('Operations Floor');
    setShiftStatus(opts?.staffId === 'UNASSIGNED' ? 'Open' : 'Confirmed');
    setNotes('');
    setSheetOpen(true);
  };

  const openEditModal = (shift: ErpShiftView) => {
    setEditingShift(shift);
    setConfirmDeleteId(null);
    setStaffId(shift.staffId || (staff[0]?.id ?? ''));
    setBranchId(shift.branchId !== 'ALL' ? shift.branchId : defaultBranchId);
    setShiftDate(shift.date ?? periodStartIso);
    setDayOfWeek(shift.dayOfWeek);

    const matchedWin = shiftWindows.find(
      (w) =>
        w.id === shift.shiftTemplateId ||
        formatShiftWindowLabel(w.label, w.startTime, w.endTime) === shift.shiftWindow,
    );
    const parsed = parseShiftTimes(shift.shiftWindow, shift.startTime, shift.endTime);

    if (
      matchedWin &&
      shift.startTime === matchedWin.startTime &&
      shift.endTime === matchedWin.endTime
    ) {
      setUseCustomTime(false);
      setSelectedWindowId(matchedWin.id);
      setCustomWindowName(matchedWin.label);
      setCustomStartTime(matchedWin.startTime);
      setCustomEndTime(matchedWin.endTime);
    } else {
      setUseCustomTime(true);
      setCustomWindowName(shift.title || shift.shiftWindow.split(' (')[0] || 'Custom');
      setCustomStartTime(parsed.startTime);
      setCustomEndTime(parsed.endTime);
    }

    setZone(shift.zone);
    setShiftStatus(shift.status);
    setNotes(shift.notes ?? '');
    setSheetOpen(true);
  };

  const previewDuration = React.useMemo(() => {
    if (useCustomTime) {
      return parseShiftTimes('Custom', customStartTime, customEndTime);
    }
    const win = shiftWindows.find((w) => w.id === selectedWindowId) ?? shiftWindows[0];
    return parseShiftTimes(
      win ? formatShiftWindowLabel(win.label, win.startTime, win.endTime) : 'Morning (06:00–14:00)',
      win?.startTime,
      win?.endTime,
    );
  }, [useCustomTime, customStartTime, customEndTime, selectedWindowId, shiftWindows]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeWin = shiftWindows.find((w) => w.id === selectedWindowId) ?? shiftWindows[0];
    const resolvedStartTime = useCustomTime ? customStartTime : (activeWin?.startTime ?? '06:00');
    const resolvedEndTime = useCustomTime ? customEndTime : (activeWin?.endTime ?? '14:00');
    const resolvedTitle = useCustomTime
      ? customWindowName.trim() || 'Custom Shift'
      : activeWin?.label || 'Shift';
    const resolvedDate = shiftDate || focusedDayIso || periodStartIso || todayIso;
    const { startAt, endAt } = buildShiftTimestamps(
      resolvedDate,
      resolvedStartTime,
      resolvedEndTime,
    );
    const assignedStaffId = shiftStatus === 'Open' ? null : staffId || null;
    const matchingTemplate = !useCustomTime
      ? apiTemplates.find((tpl) => tpl.id === activeWin?.id)
      : undefined;

    setSubmitting(true);
    try {
      if (editingShift) {
        await updateWorkShiftRecord(
          session,
          editingShift.id,
          {
            staffId: assignedStaffId,
            locationId: branchId || null,
            title: resolvedTitle,
            startAt,
            endAt,
            notes: [zone.trim(), notes.trim()].filter(Boolean).join(' · ') || null,
            allowTimeOffOverride: true,
          },
          organization?.id,
        );
        if (shiftStatus === 'Confirmed' && editingShift.apiStatus === 'DRAFT') {
          await publishWorkShiftsRange(session, { shiftIds: [editingShift.id] }, organization?.id);
        }
        toast.success(`Updated shift ${editingShift.shiftNumber}`, {
          description: `${resolvedTitle} (${resolvedStartTime}–${resolvedEndTime})`,
        });
      } else {
        await createWorkShiftRecord(
          session,
          {
            shiftTemplateId: matchingTemplate?.id ?? null,
            staffId: assignedStaffId,
            locationId: branchId || null,
            title: resolvedTitle,
            shiftDate: resolvedDate,
            startAt,
            endAt,
            notes: [zone.trim(), notes.trim()].filter(Boolean).join(' · ') || null,
            publish: shiftStatus === 'Confirmed',
            allowHolidayOverride: true,
            allowTimeOffOverride: true,
          },
          organization?.id,
        );
        toast.success('Assigned new shift', {
          description: `${resolvedTitle} (${resolvedStartTime}–${resolvedEndTime})`,
        });
      }
      setSheetOpen(false);
      setEditingShift(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to save shift assignment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmShift = async (shift: ErpShiftView) => {
    setSubmitting(true);
    try {
      if (shift.apiStatus === 'OPEN' && !shift.staffId && staff[0]) {
        await reassignWorkShiftRecord(session, shift.id, staff[0].id, organization?.id);
      }
      await publishWorkShiftsRange(session, { shiftIds: [shift.id] }, organization?.id);
      toast.success(`Confirmed ${shift.shiftNumber}`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to confirm shift.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteShift = async (shiftId: string) => {
    setSubmitting(true);
    try {
      await cancelWorkShiftRecord(session, shiftId, 'Removed from roster', organization?.id);
      toast.success('Removed shift from roster');
      setSheetOpen(false);
      setEditingShift(null);
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to remove shift.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAutoFillGaps = async () => {
    const openShifts = scopedShifts.filter((s) => s.status === 'Open');
    if (openShifts.length === 0 || staff.length === 0) return;

    setSubmitting(true);
    let filled = 0;
    try {
      for (let i = 0; i < openShifts.length; i++) {
        const openShift = openShifts[i];
        const branchStaff = staff.filter(
          (m) => openShift.branchId === 'ALL' || m.branchId === openShift.branchId,
        );
        const pool = branchStaff.length > 0 ? branchStaff : staff;
        const chosen = pool[i % pool.length];
        if (!chosen) continue;
        await reassignWorkShiftRecord(session, openShift.id, chosen.id, organization?.id);
        filled += 1;
      }
      toast.success(`Auto-filled ${filled} open shift gap${filled === 1 ? '' : 's'}`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to auto-fill open shift gaps.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishRoster = async () => {
    setSubmitting(true);
    try {
      await publishWorkShiftsRange(
        session,
        {
          from: `${periodStartIso}T00:00:00.000Z`,
          to: `${periodEndIso}T23:59:59.999Z`,
          locationId: state.activeBranchId !== 'ALL' ? state.activeBranchId : undefined,
        },
        organization?.id,
      );
      toast.success(`Published pending shifts for ${periodStartIso} – ${periodEndIso}`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to publish roster.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCustomWindow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWinLabel.trim()) return;
    setDraftWindows((prev) => [
      ...prev,
      {
        id: `NEW-${Date.now()}`,
        label: newWinLabel.trim(),
        startTime: newWinStart,
        endTime: newWinEnd,
      },
    ]);
    setNewWinLabel('');
  };

  const handleSaveWindowsConfig = async () => {
    if (draftWindows.length === 0) return;
    setSubmitting(true);
    try {
      const existingById = new Map(apiTemplates.map((t) => [t.id, t]));
      for (const win of draftWindows) {
        const parsed = parseShiftTimes(win.label, win.startTime, win.endTime);
        if (existingById.has(win.id)) {
          await updateShiftTemplateRecord(
            session,
            win.id,
            {
              name: win.label.trim(),
              startTime: win.startTime,
              endTime: win.endTime,
              crossesMidnight: parsed.isOvernight,
            },
            organization?.id,
          );
        } else {
          await createShiftTemplateRecord(
            session,
            {
              name: win.label.trim(),
              startTime: win.startTime,
              endTime: win.endTime,
              crossesMidnight: parsed.isOvernight,
              locationId: state.activeBranchId !== 'ALL' ? state.activeBranchId : null,
              isActive: true,
            },
            organization?.id,
          );
        }
      }

      const keptIds = new Set(draftWindows.map((w) => w.id));
      for (const tpl of apiTemplates) {
        if (!keptIds.has(tpl.id)) {
          await updateShiftTemplateRecord(session, tpl.id, { isActive: false }, organization?.id);
        }
      }

      setWindowsSheetOpen(false);
      toast.success(`Saved ${draftWindows.length} shift window templates`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to save shift templates.'));
    } finally {
      setSubmitting(false);
    }
  };

  const focusedDay = periodDays.find((d) => d.iso === focusedDayIso) ?? periodDays[0];
  const focusedDayShifts = React.useMemo(
    () => (focusedDay ? filteredShifts.filter((s) => doesShiftMatchDay(s, focusedDay)) : []),
    [filteredShifts, focusedDay],
  );
  const hourlyCoverage = React.useMemo(
    () => groupShiftCoverageByHour(focusedDayShifts),
    [focusedDayShifts],
  );

  const timelineStaffRows = React.useMemo(() => {
    const branchStaff = staff.filter(
      (m) => state.activeBranchId === 'ALL' || m.branchId === state.activeBranchId,
    );
    const hasOpenOrExternal = filteredShifts.some(
      (s) => !s.staffId || !branchStaff.some((m) => m.id === s.staffId),
    );
    return { branchStaff, hasOpenOrExternal };
  }, [staff, state.activeBranchId, filteredShifts]);

  const duplicateShiftNextDay = async (shift: ErpShiftView) => {
    const nextDate = shiftIsoDate(shift.date || periodStartIso, 1);
    const { startAt, endAt } = buildShiftTimestamps(
      nextDate,
      shift.startTime ?? '08:00',
      shift.endTime ?? '16:00',
    );
    setSubmitting(true);
    try {
      await createWorkShiftRecord(
        session,
        {
          shiftTemplateId: shift.shiftTemplateId,
          staffId: shift.staffId || null,
          locationId: shift.branchId !== 'ALL' ? shift.branchId : null,
          title: shift.title || shift.shiftWindow.split(' (')[0] || 'Shift',
          shiftDate: nextDate,
          startAt,
          endAt,
          notes: shift.notes ?? null,
          publish: false,
          allowHolidayOverride: true,
          allowTimeOffOverride: true,
        },
        organization?.id,
      );
      toast.success(`Duplicated shift to ${nextDate}`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to duplicate shift.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <WorkforceSubNav active="shifts" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">
            Staff Shifts & Coverage
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Schedule shifts across custom time periods, tailor hourly templates, and publish branch
            rosters
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => setWindowsSheetOpen(true)}
          >
            <SlidersHorizontal className="size-3.5" />
            <span>Shift Windows ({shiftWindows.length})</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={openGapCount === 0 || submitting || staff.length === 0}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void handleAutoFillGaps()}
          >
            <Sparkles className="size-3.5" />
            <span>Auto-Fill Gaps ({openGapCount})</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pendingCount === 0 || submitting}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void handlePublishRoster()}
          >
            <Check className="size-3.5" />
            <span>Publish Roster ({pendingCount})</span>
          </Button>
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => openCreateModal()}
          >
            <Plus className="size-3.5" />
            <span>Assign Shift</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </span>
          <Button size="xs" variant="outline" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      )}

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Scheduled Shifts</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{scheduledCount}</span>
          <span className="text-[11px] text-muted-foreground">
            Across {periodDays.length}-day active period
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Open Shift Gaps</span>
          <span
            className={cn(
              'font-headline text-2xl font-bold tabular-nums',
              openGapCount > 0 ? 'text-status-warning-fg' : 'text-status-success-fg',
            )}
          >
            {openGapCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Unassigned dock or floor slots</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Pending Confirmations</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{pendingCount}</span>
          <span className="text-[11px] text-muted-foreground">Draft shifts awaiting publish</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Total Planned Hours</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {totalScheduledHours}h
          </span>
          <span className="text-[11px] text-muted-foreground">
            Includes {totalOvertime}h overtime
          </span>
        </article>
      </section>

      {/* Custom Time Period Toolbar */}
      <section className="bg-card border border-border rounded-[6px] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
            Schedule Period
          </span>
          <Select
            value={periodPreset}
            onValueChange={(v) => v && applyPeriodPreset(v as PeriodPreset)}
          >
            <SelectTrigger className="h-8 w-40 rounded-[4px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="this_week">This Week (7d)</SelectItem>
              <SelectItem value="next_week">Next Week (7d)</SelectItem>
              <SelectItem value="two_weeks">Bi-Weekly (14d)</SelectItem>
              <SelectItem value="custom">Custom Time Period</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="xs"
              aria-label="Previous shift period"
              className="h-8 w-8 p-0 rounded-[4px]"
              onClick={() => {
                const span = periodDays.length;
                setPeriodPreset('custom');
                setPeriodStartIso((s) => shiftIsoDate(s, -span));
                setPeriodEndIso((e) => shiftIsoDate(e, -span));
              }}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              aria-label="Next shift period"
              className="h-8 w-8 p-0 rounded-[4px]"
              onClick={() => {
                const span = periodDays.length;
                setPeriodPreset('custom');
                setPeriodStartIso((s) => shiftIsoDate(s, span));
                setPeriodEndIso((e) => shiftIsoDate(e, span));
              }}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <DatePicker
              value={periodStartIso}
              onChange={(nextStart) => {
                setPeriodPreset('custom');
                setPeriodStartIso(nextStart);
                if (nextStart > periodEndIso) {
                  setPeriodEndIso(nextStart);
                }
              }}
              ariaLabel="Schedule period start date"
              className="h-8 w-32 text-xs"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <DatePicker
              value={periodEndIso}
              onChange={(nextEnd) => {
                setPeriodPreset('custom');
                setPeriodEndIso(
                  nextEnd.localeCompare(periodStartIso) < 0 ? periodStartIso : nextEnd,
                );
              }}
              ariaLabel="Schedule period end date"
              className="h-8 w-32 text-xs"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono tabular-nums">
          <span>
            {periodDays[0]?.shortDate} – {periodDays[periodDays.length - 1]?.shortDate}
          </span>
          <span aria-hidden="true">·</span>
          <span>{periodDays.length} days</span>
        </div>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="border-b border-border flex flex-wrap items-center justify-between gap-3 pr-4">
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'All' | ShiftAssignment['status'])}
            className="gap-0"
          >
            <TabsList variant="line" className="px-4 bg-card border-b-0">
              {(['All', 'Confirmed', 'Pending', 'Open', 'Leave'] as const).map((tab) => {
                const count =
                  tab === 'All'
                    ? scopedShifts.length
                    : scopedShifts.filter((s) => s.status === tab).length;
                return (
                  <TabsTrigger key={tab} value={tab}>
                    <span>{tab}</span>
                    <TabBadge>{count}</TabBadge>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>

          <div className="inline-flex rounded-[4px] border border-border bg-surface-subtle p-0.5 my-1.5">
            {(
              [
                { id: 'matrix', label: 'Coverage Matrix', icon: LayoutGrid },
                { id: 'timeline', label: 'Timeline View', icon: GanttChartSquare },
                { id: 'table', label: 'Roster List', icon: List },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setViewMode(item.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-[3px] text-[11px] font-medium border flex items-center gap-1 transition-colors whitespace-nowrap shrink-0',
                    viewMode === item.id
                      ? 'bg-card text-foreground border-border font-semibold'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {loading && shifts.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>Loading shift roster...</span>
          </div>
        ) : viewMode === 'matrix' ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[820px]">
              <thead>
                <tr className="bg-surface-subtle border-b border-border">
                  <th className="text-left px-3 py-2.5 text-[11px] font-semibold uppercase text-muted-foreground w-48 sticky left-0 bg-surface-subtle z-10">
                    Shift Window
                  </th>
                  {periodDays.map((day) => (
                    <th
                      key={day.iso}
                      className={cn(
                        'text-left px-3 py-2.5 text-[11px] font-semibold border-l border-border min-w-[120px]',
                        day.isToday ? 'text-primary bg-primary/5' : 'text-muted-foreground',
                      )}
                    >
                      <div className="uppercase">{day.dayOfWeek}</div>
                      <div className="font-mono text-[10px] font-normal mt-0.5">
                        {day.shortDate}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {matrixRows.map((win) => {
                  const parsedWin = parseShiftTimes(win.fullLabel, win.startTime, win.endTime);
                  return (
                    <tr key={win.id} className="align-top">
                      <td className="px-3 py-3 bg-surface-subtle/40 font-mono text-[11px] font-semibold text-foreground sticky left-0 bg-card z-10 border-r border-border">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate">{win.name}</span>
                          <span className="text-[10px] text-muted-foreground font-normal">
                            {parsedWin.durationHours}h
                          </span>
                        </div>
                        <div className="text-[10px] text-muted-foreground font-normal mt-0.5">
                          {win.timeRange}
                        </div>
                      </td>
                      {periodDays.map((day) => {
                        const cellShifts = filteredShifts.filter(
                          (s) =>
                            doesShiftMatchDay(s, day) &&
                            (s.shiftWindow === win.fullLabel ||
                              (s.shiftTemplateId && s.shiftTemplateId === win.id)),
                        );
                        return (
                          <td
                            key={day.iso}
                            className={cn(
                              'p-2 border-l border-border min-w-[120px] align-top',
                              day.isToday ? 'bg-primary/[0.02]' : 'bg-card',
                            )}
                          >
                            <div className="flex flex-col gap-1.5">
                              {cellShifts.map((shift) => {
                                const person = staff.find((m) => m.id === shift.staffId);
                                const isOpen = shift.status === 'Open';
                                const bCode = branchCodeById.get(shift.branchId) ?? shift.branchId;
                                return (
                                  <button
                                    key={shift.id}
                                    type="button"
                                    onClick={() => openEditModal(shift)}
                                    className={cn(
                                      'text-left p-2 rounded-[4px] border transition-colors',
                                      isOpen
                                        ? 'border-dashed border-status-warning/60 bg-status-warning-bg/40 hover:bg-status-warning-bg'
                                        : 'border-border bg-surface-subtle hover:border-primary/50',
                                    )}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-semibold text-[11px] truncate">
                                        {isOpen ? 'Open Slot' : (person?.name ?? shift.staffName)}
                                      </span>
                                    </div>
                                    <div className="font-mono text-[10px] text-muted-foreground mt-0.5 truncate">
                                      {bCode} · {shift.zone}
                                    </div>
                                    <div className="mt-1.5 flex items-center justify-between gap-1">
                                      <StatusBadge label={shift.status} />
                                    </div>
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() =>
                                  openCreateModal({
                                    day: day.dayOfWeek,
                                    dateIso: day.iso,
                                    windowId: win.isCustomAdhoc ? undefined : win.id,
                                    customStart: win.isCustomAdhoc ? win.startTime : undefined,
                                    customEnd: win.isCustomAdhoc ? win.endTime : undefined,
                                  })
                                }
                                className="w-full py-1 rounded-[4px] border border-dashed border-border/70 text-[10px] text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors flex items-center justify-center gap-1"
                              >
                                <Plus className="size-3" />
                                <span>Add</span>
                              </button>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : viewMode === 'timeline' ? (
          <div className="flex flex-col">
            <div className="border-b border-border px-4 py-2.5 bg-surface-subtle/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-[4px] border border-border bg-card p-0.5">
                  <button
                    type="button"
                    onClick={() => setTimelineScale('period')}
                    className={cn(
                      'px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors',
                      timelineScale === 'period'
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Multi-Day Roster Timeline
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineScale('hourly')}
                    className={cn(
                      'px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors',
                      timelineScale === 'hourly'
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    24-Hour Shift Timeline
                  </button>
                </div>

                {timelineScale === 'hourly' && (
                  <div className="flex items-center gap-1.5 pl-2">
                    <span className="text-[11px] text-muted-foreground">Day:</span>
                    <Select value={focusedDayIso} onValueChange={(v) => v && setFocusedDayIso(v)}>
                      <SelectTrigger className="h-7 w-40 rounded-[4px] text-xs font-mono">
                        <SelectValue>
                          {(() => {
                            const day = periodDays.find((d) => d.iso === focusedDayIso);
                            return day ? `${day.dayOfWeek} · ${day.shortDate}` : focusedDayIso;
                          })()}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {periodDays.map((d) => (
                          <SelectItem key={d.iso} value={d.iso}>
                            {d.dayOfWeek} · {d.shortDate}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <span className="text-[11px] text-muted-foreground">
                Click any slot to assign or right-click a shift bar for quick actions
              </span>
            </div>

            {timelineScale === 'period' ? (
              <div className="overflow-x-auto">
                <div className="min-w-[880px]">
                  <div className="flex border-b border-border bg-surface-subtle">
                    <div className="w-56 shrink-0 px-3 py-2 text-[11px] font-semibold uppercase text-muted-foreground border-r border-border">
                      Staff Member & Load
                    </div>
                    <div
                      className="flex-1 grid"
                      style={{
                        gridTemplateColumns: `repeat(${periodDays.length}, minmax(92px, 1fr))`,
                      }}
                    >
                      {periodDays.map((day) => (
                        <div
                          key={day.iso}
                          className={cn(
                            'px-2 py-2 border-r border-border/60 last:border-r-0 text-center',
                            day.isToday
                              ? 'bg-primary/10 text-primary font-semibold'
                              : 'text-muted-foreground',
                          )}
                        >
                          <div className="text-[10px] uppercase">{day.dayOfWeek}</div>
                          <div className="font-mono text-[11px] tabular-nums">{day.shortDate}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {timelineStaffRows.branchStaff.map((member) => {
                    const memberShifts = filteredShifts.filter((s) => s.staffId === member.id);
                    const memberHours = memberShifts
                      .filter((s) => s.status !== 'Leave')
                      .reduce((sum, s) => {
                        const parsed = parseShiftTimes(s.shiftWindow, s.startTime, s.endTime);
                        return sum + parsed.durationHours + (s.overtimeHours ?? 0);
                      }, 0);

                    return (
                      <div
                        key={member.id}
                        className="flex border-b border-border/70 hover:bg-surface-hover/30"
                      >
                        <div className="w-56 shrink-0 px-3 py-2.5 border-r border-border flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="size-6 rounded-full text-white text-[10px] font-semibold flex items-center justify-center shrink-0"
                              style={{ backgroundColor: member.avatarColor }}
                            >
                              {member.initials}
                            </div>
                            <div className="min-w-0">
                              <Link
                                to="/staff/$staffId"
                                params={{ staffId: member.id }}
                                className="text-xs font-semibold hover:text-primary hover:underline truncate block"
                              >
                                {member.name}
                              </Link>
                              <p className="text-[10px] text-muted-foreground truncate">
                                {branchCodeById.get(member.branchId) ?? member.branchId} ·{' '}
                                {member.role}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums shrink-0">
                            {memberHours.toFixed(0)}h
                          </span>
                        </div>

                        <div
                          className="flex-1 grid"
                          style={{
                            gridTemplateColumns: `repeat(${periodDays.length}, minmax(92px, 1fr))`,
                          }}
                        >
                          {periodDays.map((day) => {
                            const dayShifts = memberShifts.filter((s) => doesShiftMatchDay(s, day));
                            return (
                              <div
                                key={day.iso}
                                className={cn(
                                  'p-1.5 border-r border-border/50 last:border-r-0 flex flex-col gap-1 min-h-[60px]',
                                  day.isToday && 'bg-primary/[0.03]',
                                )}
                              >
                                {dayShifts.map((shift) => {
                                  const times = parseShiftTimes(
                                    shift.shiftWindow,
                                    shift.startTime,
                                    shift.endTime,
                                  );
                                  return (
                                    <ContextMenu key={shift.id}>
                                      <ContextMenuTrigger
                                        render={
                                          <button
                                            type="button"
                                            onClick={() => openEditModal(shift)}
                                            className={cn(
                                              'w-full text-left px-2 py-1.5 rounded-[4px] border text-[10px] transition-colors hover:brightness-110',
                                              SHIFT_BAR_TONES[shift.status],
                                            )}
                                          />
                                        }
                                      >
                                        <div className="font-mono font-semibold tabular-nums truncate">
                                          {times.startTime}–{times.endTime}
                                        </div>
                                        <div className="truncate opacity-85">{shift.zone}</div>
                                      </ContextMenuTrigger>
                                      <ContextMenuContent>
                                        <ContextMenuGroup>
                                          <ContextMenuLabel>
                                            {member.name} · {day.shortDate}
                                          </ContextMenuLabel>
                                          <ContextMenuItem onClick={() => openEditModal(shift)}>
                                            <Pencil />
                                            <span>Edit Custom Hours</span>
                                          </ContextMenuItem>
                                          {shift.status !== 'Confirmed' && (
                                            <ContextMenuItem
                                              onClick={() => void handleConfirmShift(shift)}
                                            >
                                              <Check />
                                              <span>Confirm Shift</span>
                                            </ContextMenuItem>
                                          )}
                                          <ContextMenuItem
                                            onClick={() => void duplicateShiftNextDay(shift)}
                                          >
                                            <Copy />
                                            <span>Duplicate to Next Day</span>
                                          </ContextMenuItem>
                                        </ContextMenuGroup>
                                        <ContextMenuSeparator />
                                        <ContextMenuItem
                                          variant="destructive"
                                          onClick={() => void handleDeleteShift(shift.id)}
                                        >
                                          <Trash2 />
                                          <span>Remove Shift</span>
                                        </ContextMenuItem>
                                      </ContextMenuContent>
                                    </ContextMenu>
                                  );
                                })}
                                {dayShifts.length === 0 && (
                                  <button
                                    type="button"
                                    aria-label={`Schedule ${member.name} on ${day.shortDate}`}
                                    onClick={() =>
                                      openCreateModal({
                                        staffId: member.id,
                                        day: day.dayOfWeek,
                                        dateIso: day.iso,
                                      })
                                    }
                                    className="flex-1 rounded-[4px] border border-dashed border-transparent hover:border-border text-transparent hover:text-muted-foreground flex items-center justify-center transition-colors"
                                  >
                                    <Plus className="size-3" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {timelineStaffRows.hasOpenOrExternal && (
                    <div className="flex bg-surface-subtle/30 border-b border-border">
                      <div className="w-56 shrink-0 px-3 py-2.5 border-r border-border flex items-center justify-between">
                        <div>
                          <p className="text-xs font-semibold text-status-warning-fg">Open Slots</p>
                          <p className="text-[10px] text-muted-foreground">
                            Needs coverage assignment
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-status-warning-fg tabular-nums">
                          {filteredShifts.filter((s) => !s.staffId).length}
                        </span>
                      </div>
                      <div
                        className="flex-1 grid"
                        style={{
                          gridTemplateColumns: `repeat(${periodDays.length}, minmax(92px, 1fr))`,
                        }}
                      >
                        {periodDays.map((day) => {
                          const openOnDay = filteredShifts.filter(
                            (s) => !s.staffId && doesShiftMatchDay(s, day),
                          );
                          return (
                            <div
                              key={day.iso}
                              className="p-1.5 border-r border-border/50 last:border-r-0 flex flex-col gap-1 min-h-[54px]"
                            >
                              {openOnDay.map((shift) => {
                                const times = parseShiftTimes(
                                  shift.shiftWindow,
                                  shift.startTime,
                                  shift.endTime,
                                );
                                return (
                                  <button
                                    key={shift.id}
                                    type="button"
                                    onClick={() => openEditModal(shift)}
                                    className={cn(
                                      'w-full text-left px-2 py-1.5 rounded-[4px] border text-[10px]',
                                      SHIFT_BAR_TONES.Open,
                                    )}
                                  >
                                    <div className="font-mono font-semibold tabular-nums">
                                      {times.startTime}–{times.endTime}
                                    </div>
                                    <div className="truncate">{shift.zone}</div>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div className="min-w-[980px]">
                  <div className="flex border-b border-border bg-surface-subtle">
                    <div className="w-56 shrink-0 px-3 py-2 text-[11px] font-semibold uppercase text-muted-foreground border-r border-border">
                      Staff · {focusedDay?.dayOfWeek} {focusedDay?.shortDate}
                    </div>
                    <div
                      className="flex-1 grid"
                      style={{ gridTemplateColumns: 'repeat(24, minmax(36px, 1fr))' }}
                    >
                      {Array.from({ length: 24 }, (_, hour) => (
                        <div
                          key={hour}
                          className="py-2 text-center font-mono text-[10px] text-muted-foreground border-r border-border/50 last:border-r-0 tabular-nums"
                        >
                          {String(hour).padStart(2, '0')}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex border-b border-border bg-surface-subtle/50">
                    <div className="w-56 shrink-0 px-3 py-1.5 text-[10px] font-semibold uppercase text-muted-foreground border-r border-border">
                      Active Headcount / Hr
                    </div>
                    <div
                      className="flex-1 grid"
                      style={{ gridTemplateColumns: 'repeat(24, minmax(36px, 1fr))' }}
                    >
                      {hourlyCoverage.map((count, hour) => (
                        <div
                          key={hour}
                          className={cn(
                            'py-1.5 text-center font-mono text-[10px] tabular-nums border-r border-border/40 last:border-r-0',
                            count > 0
                              ? 'bg-primary/10 text-primary font-semibold'
                              : 'text-muted-foreground/50',
                          )}
                        >
                          {count}
                        </div>
                      ))}
                    </div>
                  </div>

                  {timelineStaffRows.branchStaff.map((member) => {
                    const memberDayShifts = focusedDayShifts.filter((s) => s.staffId === member.id);
                    return (
                      <div
                        key={member.id}
                        className="flex border-b border-border/70 hover:bg-surface-hover/30"
                      >
                        <div className="w-56 shrink-0 px-3 py-2.5 border-r border-border flex items-center gap-2">
                          <div
                            className="size-6 rounded-full text-white text-[10px] font-semibold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: member.avatarColor }}
                          >
                            {member.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{member.name}</p>
                            <p className="text-[10px] text-muted-foreground truncate">
                              {branchCodeById.get(member.branchId) ?? member.branchId}
                            </p>
                          </div>
                        </div>

                        <div className="flex-1 relative py-2">
                          <div
                            className="absolute inset-0 grid"
                            style={{ gridTemplateColumns: 'repeat(24, minmax(36px, 1fr))' }}
                          >
                            {Array.from({ length: 24 }, (_, hour) => (
                              <button
                                key={hour}
                                type="button"
                                aria-label={`Add shift for ${member.name} at ${String(hour).padStart(2, '0')}:00`}
                                onClick={() =>
                                  openCreateModal({
                                    staffId: member.id,
                                    day: focusedDay?.dayOfWeek ?? 'Mon',
                                    dateIso: focusedDay?.iso ?? todayIso,
                                    customStart: `${String(hour).padStart(2, '0')}:00`,
                                    customEnd: `${String((hour + 8) % 24).padStart(2, '0')}:00`,
                                  })
                                }
                                className="border-r border-border/35 last:border-r-0 hover:bg-primary/5 transition-colors"
                              />
                            ))}
                          </div>

                          <div className="relative h-8 pointer-events-none">
                            {memberDayShifts.map((shift) => {
                              const times = parseShiftTimes(
                                shift.shiftWindow,
                                shift.startTime,
                                shift.endTime,
                              );
                              const clampedEnd = Math.min(24 * 60, times.endMinutes);
                              const leftPct = (times.startMinutes / (24 * 60)) * 100;
                              const widthPct = Math.max(
                                4,
                                ((clampedEnd - times.startMinutes) / (24 * 60)) * 100,
                              );
                              return (
                                <button
                                  key={shift.id}
                                  type="button"
                                  onClick={() => openEditModal(shift)}
                                  style={{
                                    left: `${leftPct}%`,
                                    width: `${widthPct}%`,
                                  }}
                                  className={cn(
                                    'pointer-events-auto absolute inset-y-0.5 rounded-[4px] border px-2 flex items-center justify-between gap-1 text-[10px] overflow-hidden shadow-xs hover:brightness-110 transition-all',
                                    SHIFT_BAR_TONES[shift.status],
                                  )}
                                >
                                  <span className="font-mono font-semibold tabular-nums truncate">
                                    {times.startTime}–{times.endTime}
                                    {times.isOvernight ? ' (+1d)' : ''} · {shift.zone}
                                  </span>
                                  <span className="font-mono tabular-nums shrink-0">
                                    {times.durationHours}h
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                <TableHead className="text-[11px] uppercase">Staff Member</TableHead>
                <TableHead className="text-[11px] uppercase">Branch</TableHead>
                <TableHead className="text-[11px] uppercase">Day / Date</TableHead>
                <TableHead className="text-[11px] uppercase">Shift Time Period</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Duration</TableHead>
                <TableHead className="text-[11px] uppercase">Zone</TableHead>
                <TableHead className="text-[11px] uppercase">Status</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredShifts.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    No shifts match the selected period and status filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredShifts.map((shift) => {
                  const person = staff.find((s) => s.id === shift.staffId);
                  const times = parseShiftTimes(shift.shiftWindow, shift.startTime, shift.endTime);
                  const bCode = branchCodeById.get(shift.branchId) ?? shift.branchId;
                  return (
                    <TableRow key={shift.id}>
                      <TableCell className="text-xs font-semibold">
                        {person ? (
                          <Link
                            to="/staff/$staffId"
                            params={{ staffId: person.id }}
                            className="hover:text-primary hover:underline"
                          >
                            {person.name}
                          </Link>
                        ) : (
                          <span className="text-status-warning-fg font-mono">UNASSIGNED SLOT</span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{bCode}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {shift.date ? `${shift.dayOfWeek} · ${shift.date}` : shift.dayOfWeek}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {shift.shiftWindow}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {times.durationHours}h
                      </TableCell>
                      <TableCell className="text-xs">{shift.zone}</TableCell>
                      <TableCell>
                        <StatusBadge label={shift.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="xs"
                          className="rounded-[4px] text-[11px]"
                          onClick={() => openEditModal(shift)}
                        >
                          {shift.status === 'Open' ? 'Assign Staff' : 'Manage'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Assign / Manage Shift Sheet */}
      <Sheet
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) {
            setEditingShift(null);
            setConfirmDeleteId(null);
          }
        }}
      >
        <SheetContent className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline flex items-center gap-2">
              <CalendarDays className="size-4 text-primary" />
              <span>{editingShift ? 'Manage Shift Assignment' : 'Assign Shift'}</span>
            </SheetTitle>
            <SheetDescription>
              Assign branch coverage using configured shift templates or custom hours.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-3.5 px-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="shift-status-select" className="text-xs">
                Status
              </Label>
              <Select
                value={shiftStatus}
                onValueChange={(v) => v && setShiftStatus(v as ShiftAssignment['status'])}
              >
                <SelectTrigger
                  id="shift-status-select"
                  className="h-9 rounded-[4px] text-xs w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Confirmed">Confirmed (Published)</SelectItem>
                  <SelectItem value="Pending">Pending Draft</SelectItem>
                  <SelectItem value="Open">Open Slot (Unassigned)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {shiftStatus !== 'Open' && (
              <div className="space-y-1.5">
                <Label htmlFor="shift-staff-select" className="text-xs">
                  Staff Member
                </Label>
                <Select value={staffId} onValueChange={(v) => v && setStaffId(v)}>
                  <SelectTrigger
                    id="shift-staff-select"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue placeholder="Select staff member">
                      {staff.find((m) => m.id === staffId)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {staff.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="shift-branch-select" className="text-xs">
                Branch
              </Label>
              <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
                <SelectTrigger
                  id="shift-branch-select"
                  className="h-9 rounded-[4px] text-xs w-full"
                >
                  <SelectValue placeholder="Select branch">
                    {branches.find((b) => b.id === branchId)?.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="shift-date-picker" className="text-xs">
                  Shift Date
                </Label>
                <DatePicker
                  value={shiftDate}
                  onChange={(iso) => {
                    setShiftDate(iso);
                    setDayOfWeek(getDayOfWeekFromIso(iso));
                  }}
                  placeholder="Select date"
                  ariaLabel="Shift date"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shift-dow-select" className="text-xs">
                  Weekday
                </Label>
                <Select
                  value={dayOfWeek}
                  disabled
                  onValueChange={(v) => v && setDayOfWeek(v as DayOfWeek)}
                >
                  <SelectTrigger id="shift-dow-select" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2 p-3 rounded-[4px] border border-border bg-surface-subtle/50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium flex items-center gap-1.5">
                  <Clock className="size-3.5 text-muted-foreground" />
                  <span>Shift Time Period</span>
                </span>
                <span className="font-mono text-[11px] text-primary font-semibold tabular-nums">
                  {previewDuration.durationHours}h
                  {previewDuration.isOvernight ? ' · Overnight' : ''}
                </span>
              </div>

              <label
                htmlFor="shift-custom-time"
                className="flex items-center gap-2 text-xs cursor-pointer pt-0.5"
              >
                <Checkbox
                  id="shift-custom-time"
                  checked={useCustomTime}
                  onCheckedChange={(checked) => setUseCustomTime(Boolean(checked))}
                />
                <span className="text-muted-foreground">Use custom start & end hours</span>
              </label>

              {!useCustomTime ? (
                <Select value={selectedWindowId} onValueChange={(v) => v && setSelectedWindowId(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full bg-background">
                    <SelectValue placeholder="Select shift window">
                      {(() => {
                        const win = shiftWindows.find((w) => w.id === selectedWindowId);
                        return win
                          ? formatShiftWindowLabel(win.label, win.startTime, win.endTime)
                          : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {shiftWindows.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {formatShiftWindowLabel(w.label, w.startTime, w.endTime)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="space-y-2 pt-1">
                  <div className="space-y-1">
                    <Label
                      htmlFor="custom-shift-label"
                      className="text-[11px] text-muted-foreground"
                    >
                      Period Label
                    </Label>
                    <Input
                      id="custom-shift-label"
                      value={customWindowName}
                      onChange={(e) => setCustomWindowName(e.target.value)}
                      placeholder="e.g. Split Prep or Peak Floor"
                      className="h-8 rounded-[4px] text-xs bg-background"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label
                        htmlFor="custom-shift-start"
                        className="text-[11px] text-muted-foreground"
                      >
                        Start Time
                      </Label>
                      <Input
                        id="custom-shift-start"
                        type="time"
                        value={customStartTime}
                        onChange={(e) => setCustomStartTime(e.target.value)}
                        className="h-8 rounded-[4px] font-mono text-xs bg-background"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label
                        htmlFor="custom-shift-end"
                        className="text-[11px] text-muted-foreground"
                      >
                        End Time
                      </Label>
                      <Input
                        id="custom-shift-end"
                        type="time"
                        value={customEndTime}
                        onChange={(e) => setCustomEndTime(e.target.value)}
                        className="h-8 rounded-[4px] font-mono text-xs bg-background"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="shift-zone-input" className="text-xs">
                Assigned Zone / Duty
              </Label>
              <Input
                id="shift-zone-input"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="shift-notes-input" className="text-xs">
                Notes (Optional)
              </Label>
              <Input
                id="shift-notes-input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Dock bay coverage or supervisor handover"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <SheetFooter className="px-0 pt-2 flex-row items-center justify-between gap-2">
              {editingShift ? (
                confirmDeleteId === editingShift.id ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Keep
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="xs"
                      disabled={submitting}
                      onClick={() => void handleDeleteShift(editingShift.id)}
                    >
                      Confirm Remove
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                    onClick={() => setConfirmDeleteId(editingShift.id)}
                  >
                    <Trash2 className="size-3.5" />
                    <span>Remove</span>
                  </Button>
                )
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="size-3.5 mr-1 animate-spin" />}
                  {editingShift ? 'Save Shift' : 'Confirm Shift'}
                </Button>
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Configure Custom Shift Templates Sheet */}
      <Sheet open={windowsSheetOpen} onOpenChange={setWindowsSheetOpen}>
        <SheetContent className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-primary" />
              <span>Customize Shift Templates</span>
            </SheetTitle>
            <SheetDescription>
              Manage organization shift templates synced to your workforce scheduling backend.
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-2.5">
              {draftWindows.map((win, idx) => {
                const parsed = parseShiftTimes(win.label, win.startTime, win.endTime);
                return (
                  <div
                    key={win.id}
                    className="p-3 rounded-[4px] border border-border bg-surface-subtle space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Input
                        value={win.label}
                        onChange={(e) =>
                          setDraftWindows((prev) =>
                            prev.map((w, i) => (i === idx ? { ...w, label: e.target.value } : w)),
                          )
                        }
                        className="h-8 rounded-[4px] text-xs font-semibold bg-background flex-1"
                      />
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums shrink-0">
                        {parsed.durationHours}h
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={draftWindows.length <= 1}
                        aria-label={`Remove ${win.label}`}
                        className="size-7 p-0 text-muted-foreground hover:text-destructive"
                        onClick={() => setDraftWindows((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label
                          htmlFor={`tpl-start-${win.id}`}
                          className="text-[10px] text-muted-foreground"
                        >
                          Start
                        </Label>
                        <Input
                          id={`tpl-start-${win.id}`}
                          type="time"
                          value={win.startTime}
                          onChange={(e) =>
                            setDraftWindows((prev) =>
                              prev.map((w, i) =>
                                i === idx ? { ...w, startTime: e.target.value } : w,
                              ),
                            )
                          }
                          className="h-8 rounded-[4px] font-mono text-xs bg-background"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor={`tpl-end-${win.id}`}
                          className="text-[10px] text-muted-foreground"
                        >
                          End
                        </Label>
                        <Input
                          id={`tpl-end-${win.id}`}
                          type="time"
                          value={win.endTime}
                          onChange={(e) =>
                            setDraftWindows((prev) =>
                              prev.map((w, i) =>
                                i === idx ? { ...w, endTime: e.target.value } : w,
                              ),
                            )
                          }
                          className="h-8 rounded-[4px] font-mono text-xs bg-background"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddCustomWindow}
              className="p-3 rounded-[4px] border border-dashed border-border space-y-2.5"
            >
              <p className="text-xs font-semibold">Add New Shift Template</p>
              <Input
                value={newWinLabel}
                onChange={(e) => setNewWinLabel(e.target.value)}
                placeholder="e.g. Midday Peak or Receiving Prep"
                className="h-8 rounded-[4px] text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="time"
                  value={newWinStart}
                  onChange={(e) => setNewWinStart(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
                <Input
                  type="time"
                  value={newWinEnd}
                  onChange={(e) => setNewWinEnd(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs"
                />
              </div>
              <Button
                type="submit"
                variant="outline"
                size="xs"
                className="w-full h-8 gap-1 text-xs"
              >
                <Plus className="size-3.5" />
                <span>Add Window Template</span>
              </Button>
            </form>

            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setWindowsSheetOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={submitting}
                onClick={() => void handleSaveWindowsConfig()}
              >
                {submitting && <Loader2 className="size-3.5 mr-1 animate-spin" />}
                Save Shift Templates
              </Button>
            </SheetFooter>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
