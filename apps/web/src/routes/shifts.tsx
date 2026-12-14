import { createFileRoute, Link } from '@tanstack/react-router';
import { addDays, differenceInCalendarDays, format } from 'date-fns';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  GanttChartSquare,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { DatePicker, formatIsoDate, parseIsoDate } from '@/components/ui/date-picker';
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
import { formatShiftWindowLabel, groupShiftCoverageByHour, parseShiftTimes } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import { WorkforceSubNav } from '@/routes/staff/index';
import type { DayOfWeek, ShiftAssignment, ShiftWindowConfig } from '@/types/erp';

export const Route = createFileRoute('/shifts')({
  component: StaffShiftsPage,
});

const DEFAULT_WINDOWS: ShiftWindowConfig[] = [
  { id: 'WIN-MORNING', label: 'Morning', startTime: '06:00', endTime: '14:00' },
  { id: 'WIN-AFTERNOON', label: 'Afternoon', startTime: '14:00', endTime: '22:00' },
  { id: 'WIN-NIGHT', label: 'Night', startTime: '22:00', endTime: '06:00' },
];

const DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TODAY_ISO = '2026-12-13';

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

const JS_DAY_TO_DOW: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getDayOfWeekFromIso(iso: string): DayOfWeek {
  const parsed = parseIsoDate(iso);
  if (!parsed) return 'Mon';
  return JS_DAY_TO_DOW[parsed.getDay()] ?? 'Mon';
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const parsed = parseIsoDate(iso) ?? new Date(2026, 11, 7);
  return formatIsoDate(addDays(parsed, deltaDays));
}

function doesShiftMatchDay(shift: ShiftAssignment, day: PeriodDay): boolean {
  if (shift.date) {
    return shift.date === day.iso;
  }
  return shift.dayOfWeek === day.dayOfWeek;
}

const SHIFT_BAR_TONES: Record<ShiftAssignment['status'], string> = {
  Confirmed: 'bg-status-success-bg border-status-success/40 text-status-success-fg',
  Pending: 'bg-status-warning-bg border-status-warning/40 text-status-warning-fg',
  Open: 'bg-status-warning-bg/60 border-dashed border-status-warning/60 text-status-warning-fg',
  Leave: 'bg-status-info-bg border-status-info/40 text-status-info-fg',
};

export function StaffShiftsPage() {
  const { state, dispatch } = useWorkspace();
  const shiftWindows =
    state.shiftWindows && state.shiftWindows.length > 0 ? state.shiftWindows : DEFAULT_WINDOWS;

  const [viewMode, setViewMode] = React.useState<ShiftViewMode>('matrix');
  const [timelineScale, setTimelineScale] = React.useState<TimelineScale>('period');
  const [statusFilter, setStatusFilter] = React.useState<'All' | ShiftAssignment['status']>('All');

  // Custom Time Period selector
  const [periodPreset, setPeriodPreset] = React.useState<PeriodPreset>('this_week');
  const [periodStartIso, setPeriodStartIso] = React.useState('2026-12-07');
  const [periodEndIso, setPeriodEndIso] = React.useState('2026-12-13');
  const [focusedDayIso, setFocusedDayIso] = React.useState('2026-12-13');

  // Shift assignment / edit Sheet state
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editingShift, setEditingShift] = React.useState<ShiftAssignment | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [staffId, setStaffId] = React.useState(state.staff[0]?.id ?? 'STF-001');
  const [branchId, setBranchId] = React.useState('BR-EWR-01');
  const [shiftDate, setShiftDate] = React.useState('');
  const [dayOfWeek, setDayOfWeek] = React.useState<DayOfWeek>('Wed');
  const [useCustomTime, setUseCustomTime] = React.useState(false);
  const [selectedWindowId, setSelectedWindowId] = React.useState(
    shiftWindows[0]?.id ?? 'WIN-MORNING',
  );
  const [customWindowName, setCustomWindowName] = React.useState('Split Shift');
  const [customStartTime, setCustomStartTime] = React.useState('09:00');
  const [customEndTime, setCustomEndTime] = React.useState('17:00');
  const [zone, setZone] = React.useState('Dock A');
  const [shiftStatus, setShiftStatus] = React.useState<ShiftAssignment['status']>('Confirmed');
  const [overtimeHours, setOvertimeHours] = React.useState('0');
  const [notes, setNotes] = React.useState('');

  // Custom Shift Windows manager Sheet state
  const [windowsSheetOpen, setWindowsSheetOpen] = React.useState(false);
  const [draftWindows, setDraftWindows] = React.useState<ShiftWindowConfig[]>(shiftWindows);
  const [newWinLabel, setNewWinLabel] = React.useState('');
  const [newWinStart, setNewWinStart] = React.useState('10:00');
  const [newWinEnd, setNewWinEnd] = React.useState('18:00');

  React.useEffect(() => {
    setDraftWindows(shiftWindows);
  }, [shiftWindows]);

  const applyPeriodPreset = (preset: PeriodPreset) => {
    setPeriodPreset(preset);
    if (preset === 'this_week') {
      setPeriodStartIso('2026-12-07');
      setPeriodEndIso('2026-12-13');
      setFocusedDayIso('2026-12-13');
    } else if (preset === 'next_week') {
      setPeriodStartIso('2026-12-14');
      setPeriodEndIso('2026-12-20');
      setFocusedDayIso('2026-12-14');
    } else if (preset === 'two_weeks') {
      setPeriodStartIso('2026-12-07');
      setPeriodEndIso('2026-12-20');
      setFocusedDayIso('2026-12-13');
    }
  };

  const periodDays: PeriodDay[] = React.useMemo(() => {
    const start = parseIsoDate(periodStartIso) ?? new Date(2026, 11, 7);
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
        isToday: iso === TODAY_ISO,
      };
    });
  }, [periodStartIso, periodEndIso]);

  // Keep focused day valid inside current period
  React.useEffect(() => {
    if (periodDays.length > 0 && !periodDays.some((d) => d.iso === focusedDayIso)) {
      setFocusedDayIso(periodDays[0].iso);
    }
  }, [periodDays, focusedDayIso]);

  const scopedShifts = React.useMemo(
    () =>
      state.shifts.filter((s) => {
        if (state.activeBranchId !== 'ALL' && s.branchId !== state.activeBranchId) {
          return false;
        }
        // If shift has a pinned ISO date, include it only when that date falls inside the active period
        if (s.date) {
          return periodDays.some((d) => d.iso === s.date);
        }
        return periodDays.some((d) => d.dayOfWeek === s.dayOfWeek);
      }),
    [state.shifts, state.activeBranchId, periodDays],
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

  // Merge configured shift windows with any custom shift windows appearing in scopedShifts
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
    setStaffId(opts?.staffId ?? state.staff[0]?.id ?? 'STF-001');
    setBranchId(state.activeBranchId === 'ALL' ? 'BR-EWR-01' : state.activeBranchId);
    setShiftDate(opts?.dateIso ?? '');
    setDayOfWeek(opts?.day ?? (opts?.dateIso ? getDayOfWeekFromIso(opts.dateIso) : 'Wed'));
    if (opts?.customStart && opts?.customEnd) {
      setUseCustomTime(true);
      setCustomWindowName('Custom Shift');
      setCustomStartTime(opts.customStart);
      setCustomEndTime(opts.customEnd);
    } else {
      setUseCustomTime(false);
      setSelectedWindowId(opts?.windowId ?? shiftWindows[0]?.id ?? 'WIN-MORNING');
      setCustomWindowName('Split Shift');
      setCustomStartTime('09:00');
      setCustomEndTime('17:00');
    }
    setZone('Dock A');
    setShiftStatus(opts?.staffId === 'UNASSIGNED' ? 'Open' : 'Confirmed');
    setOvertimeHours('0');
    setNotes('');
    setSheetOpen(true);
  };

  const openEditModal = (shift: ShiftAssignment) => {
    setEditingShift(shift);
    setConfirmDeleteId(null);
    setStaffId(shift.staffId === 'UNASSIGNED' ? (state.staff[0]?.id ?? 'STF-001') : shift.staffId);
    setBranchId(shift.branchId);
    setShiftDate(shift.date ?? '');
    setDayOfWeek(shift.dayOfWeek);

    const matchedWin = shiftWindows.find(
      (w) => formatShiftWindowLabel(w.label, w.startTime, w.endTime) === shift.shiftWindow,
    );
    const parsed = parseShiftTimes(shift.shiftWindow, shift.startTime, shift.endTime);

    if (matchedWin && !shift.startTime && !shift.endTime) {
      setUseCustomTime(false);
      setSelectedWindowId(matchedWin.id);
      setCustomWindowName(matchedWin.label);
      setCustomStartTime(matchedWin.startTime);
      setCustomEndTime(matchedWin.endTime);
    } else if (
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
      setCustomWindowName(shift.shiftWindow.split(' (')[0] || 'Custom');
      setCustomStartTime(parsed.startTime);
      setCustomEndTime(parsed.endTime);
    }

    setZone(shift.zone);
    setShiftStatus(shift.status);
    setOvertimeHours(String(shift.overtimeHours ?? 0));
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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const ot = Number.parseFloat(overtimeHours) || 0;
    const activeWin = shiftWindows.find((w) => w.id === selectedWindowId) ?? shiftWindows[0];

    const resolvedStartTime = useCustomTime ? customStartTime : (activeWin?.startTime ?? '06:00');
    const resolvedEndTime = useCustomTime ? customEndTime : (activeWin?.endTime ?? '14:00');
    const resolvedWindowLabel = useCustomTime
      ? formatShiftWindowLabel(customWindowName, resolvedStartTime, resolvedEndTime)
      : formatShiftWindowLabel(activeWin?.label ?? 'Morning', resolvedStartTime, resolvedEndTime);
    const resolvedDay = shiftDate ? getDayOfWeekFromIso(shiftDate) : dayOfWeek;

    if (editingShift) {
      dispatch({
        type: 'UPDATE_SHIFT',
        shiftId: editingShift.id,
        patch: {
          staffId: shiftStatus === 'Open' ? 'UNASSIGNED' : staffId,
          branchId,
          dayOfWeek: resolvedDay,
          date: shiftDate || undefined,
          shiftWindow: resolvedWindowLabel,
          startTime: resolvedStartTime,
          endTime: resolvedEndTime,
          zone: zone.trim() || 'Main Floor',
          status: shiftStatus,
          overtimeHours: ot > 0 ? ot : undefined,
          notes: notes.trim() || undefined,
        },
      });
      toast.success(`Updated shift ${editingShift.id}`, {
        description: `${resolvedWindowLabel} · ${zone.trim() || 'Main Floor'}`,
      });
    } else {
      dispatch({
        type: 'ASSIGN_SHIFT',
        shift: {
          id: `SHF-${Date.now()}`,
          staffId: shiftStatus === 'Open' ? 'UNASSIGNED' : staffId,
          branchId,
          dayOfWeek: resolvedDay,
          date: shiftDate || undefined,
          shiftWindow: resolvedWindowLabel,
          startTime: resolvedStartTime,
          endTime: resolvedEndTime,
          zone: zone.trim() || 'Main Floor',
          status: shiftStatus,
          overtimeHours: ot > 0 ? ot : undefined,
          notes: notes.trim() || undefined,
        },
      });
      toast.success('Assigned new shift', {
        description: `${resolvedWindowLabel} · ${zone.trim() || 'Main Floor'}`,
      });
    }
    setSheetOpen(false);
    setEditingShift(null);
  };

  const handleAddCustomWindow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWinLabel.trim()) return;
    const next: ShiftWindowConfig[] = [
      ...draftWindows,
      {
        id: `WIN-${Date.now()}`,
        label: newWinLabel.trim(),
        startTime: newWinStart,
        endTime: newWinEnd,
      },
    ];
    setDraftWindows(next);
    setNewWinLabel('');
  };

  const handleSaveWindowsConfig = () => {
    if (draftWindows.length === 0) return;
    dispatch({ type: 'SET_SHIFT_WINDOWS', shiftWindows: draftWindows });
    setWindowsSheetOpen(false);
    toast.success(`Saved ${draftWindows.length} shift windows`);
  };

  // Hourly timeline calculation for focusedDayIso
  const focusedDay = periodDays.find((d) => d.iso === focusedDayIso) ?? periodDays[0];
  const focusedDayShifts = React.useMemo(
    () => (focusedDay ? filteredShifts.filter((s) => doesShiftMatchDay(s, focusedDay)) : []),
    [filteredShifts, focusedDay],
  );
  const hourlyCoverage = React.useMemo(
    () => groupShiftCoverageByHour(focusedDayShifts),
    [focusedDayShifts],
  );

  // Timeline Staff Rows (scoped staff + Unassigned Open Slots row if needed)
  const timelineStaffRows = React.useMemo(() => {
    const branchStaff = state.staff.filter(
      (m) => state.activeBranchId === 'ALL' || m.branchId === state.activeBranchId,
    );
    const hasOpenOrExternal = filteredShifts.some(
      (s) => s.staffId === 'UNASSIGNED' || !branchStaff.some((m) => m.id === s.staffId),
    );
    return { branchStaff, hasOpenOrExternal };
  }, [state.staff, state.activeBranchId, filteredShifts]);

  const duplicateShiftNextDay = (shift: ShiftAssignment) => {
    const nextIdx = (DAYS.indexOf(shift.dayOfWeek) + 1) % 7;
    const nextDay = DAYS[nextIdx];
    const nextDate = shift.date ? shiftIsoDate(shift.date, 1) : undefined;
    dispatch({
      type: 'ASSIGN_SHIFT',
      shift: {
        ...shift,
        id: `SHF-${Date.now()}`,
        dayOfWeek: nextDate ? getDayOfWeekFromIso(nextDate) : nextDay,
        date: nextDate,
        status: shift.status === 'Open' ? 'Open' : 'Pending',
      },
    });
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
            Schedule shifts across custom time periods, tailor hourly windows, and inspect roster
            timelines
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            disabled={openGapCount === 0}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => {
              dispatch({ type: 'AUTO_FILL_SHIFT_GAPS', branchId: state.activeBranchId });
              toast.success(
                `Auto-filled ${openGapCount} open shift gap${openGapCount > 1 ? 's' : ''}`,
              );
            }}
          >
            <Sparkles className="size-3.5" />
            <span>Auto-Fill Gaps ({openGapCount})</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pendingCount === 0}
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => {
              dispatch({ type: 'PUBLISH_ROSTER', branchId: state.activeBranchId });
              toast.success(
                `Published ${pendingCount} pending shift${pendingCount > 1 ? 's' : ''}`,
              );
            }}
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
          <span className="text-[11px] text-muted-foreground">Awaiting roster publish</span>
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

        {viewMode === 'matrix' && (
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
                          (s) => doesShiftMatchDay(s, day) && s.shiftWindow === win.fullLabel,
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
                                const person = state.staff.find((m) => m.id === shift.staffId);
                                const isOpen = shift.status === 'Open';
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
                                        {isOpen ? 'Open Slot' : (person?.name ?? shift.staffId)}
                                      </span>
                                    </div>
                                    <div className="font-mono text-[10px] text-muted-foreground mt-0.5 truncate">
                                      {shift.branchId} · {shift.zone}
                                    </div>
                                    <div className="mt-1.5 flex items-center justify-between gap-1">
                                      <StatusBadge label={shift.status} />
                                      {shift.overtimeHours ? (
                                        <span className="font-mono text-[10px] text-muted-foreground">
                                          +{shift.overtimeHours}h
                                        </span>
                                      ) : null}
                                    </div>
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() =>
                                  openCreateModal({
                                    day: day.dayOfWeek,
                                    dateIso:
                                      periodPreset === 'custom' || periodDays.length > 7
                                        ? day.iso
                                        : undefined,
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
        )}

        {viewMode === 'timeline' && (
          <div className="flex flex-col">
            {/* Timeline View Controls */}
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
                        <SelectValue />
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
                                {member.branchId} · {member.role}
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
                                              onClick={() =>
                                                dispatch({
                                                  type: 'UPDATE_SHIFT',
                                                  shiftId: shift.id,
                                                  patch: { status: 'Confirmed' },
                                                })
                                              }
                                            >
                                              <Check />
                                              <span>Confirm Shift</span>
                                            </ContextMenuItem>
                                          )}
                                          <ContextMenuItem
                                            onClick={() => duplicateShiftNextDay(shift)}
                                          >
                                            <Copy />
                                            <span>Duplicate to Next Day</span>
                                          </ContextMenuItem>
                                        </ContextMenuGroup>
                                        <ContextMenuSeparator />
                                        <ContextMenuItem
                                          variant="destructive"
                                          onClick={() =>
                                            dispatch({ type: 'DELETE_SHIFT', shiftId: shift.id })
                                          }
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
                                        dateIso:
                                          periodPreset === 'custom' || periodDays.length > 7
                                            ? day.iso
                                            : undefined,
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

                  {/* Open Gaps Row */}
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
                          {filteredShifts.filter((s) => s.staffId === 'UNASSIGNED').length}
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
                            (s) => s.staffId === 'UNASSIGNED' && doesShiftMatchDay(s, day),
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
              /* 24-Hour Shift Timeline */
              <div className="overflow-x-auto">
                <div className="min-w-[980px]">
                  {/* Hour Axis Header */}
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

                  {/* Hourly Headcount Coverage Strip */}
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
                              {member.branchId}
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
                                    day: focusedDay?.dayOfWeek ?? 'Wed',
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
        )}

        {viewMode === 'table' && (
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                <TableHead className="text-[11px] uppercase">Staff Member</TableHead>
                <TableHead className="text-[11px] uppercase">Branch</TableHead>
                <TableHead className="text-[11px] uppercase">Day / Date</TableHead>
                <TableHead className="text-[11px] uppercase">Shift Time Period</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Duration</TableHead>
                <TableHead className="text-[11px] uppercase">Zone</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Overtime</TableHead>
                <TableHead className="text-[11px] uppercase">Status</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredShifts.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={9}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    No shifts match the selected period and status filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredShifts.map((shift) => {
                  const person = state.staff.find((s) => s.id === shift.staffId);
                  const times = parseShiftTimes(shift.shiftWindow, shift.startTime, shift.endTime);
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
                      <TableCell className="font-mono text-xs">{shift.branchId}</TableCell>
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
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {shift.overtimeHours ? `+${shift.overtimeHours}h` : '—'}
                      </TableCell>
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

      {/* Assign / Manage Shift Sheet (supports Custom Time Periods & Exact Dates) */}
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
              Assign coverage for recurring weekly templates or custom time periods.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSave} className="flex flex-col gap-3.5 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Status</Label>
              <Select
                value={shiftStatus}
                onValueChange={(v) => v && setShiftStatus(v as ShiftAssignment['status'])}
              >
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Confirmed">Confirmed</SelectItem>
                  <SelectItem value="Pending">Pending Confirmation</SelectItem>
                  <SelectItem value="Open">Open Slot (Unassigned)</SelectItem>
                  <SelectItem value="Leave">Leave</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {shiftStatus !== 'Open' ? (
              <div className="space-y-1.5">
                <Label className="text-xs">Staff Member</Label>
                <Select value={staffId} onValueChange={(v) => v && setStaffId(v)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {state.staff.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label className="text-xs">Branch</Label>
              <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Specific Date (Optional)</Label>
                <div className="flex items-center gap-1">
                  <DatePicker
                    value={shiftDate}
                    onChange={(iso) => {
                      setShiftDate(iso);
                      setDayOfWeek(getDayOfWeekFromIso(iso));
                    }}
                    placeholder="Recurring"
                    ariaLabel="Specific shift date"
                  />
                  {shiftDate && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="h-9 px-2 text-xs"
                      onClick={() => setShiftDate('')}
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Weekday</Label>
                <Select
                  value={dayOfWeek}
                  disabled={Boolean(shiftDate)}
                  onValueChange={(v) => v && setDayOfWeek(v as DayOfWeek)}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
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
                <Label className="text-xs flex items-center gap-1.5">
                  <Clock className="size-3.5 text-muted-foreground" />
                  <span>Shift Time Period</span>
                </Label>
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
                    <SelectValue />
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
                    <Label className="text-[11px] text-muted-foreground">Period Label</Label>
                    <Input
                      value={customWindowName}
                      onChange={(e) => setCustomWindowName(e.target.value)}
                      placeholder="e.g. Split Prep or Peak Floor"
                      className="h-8 rounded-[4px] text-xs bg-background"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">Start Time</Label>
                      <Input
                        type="time"
                        value={customStartTime}
                        onChange={(e) => setCustomStartTime(e.target.value)}
                        className="h-8 rounded-[4px] font-mono text-xs bg-background"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">End Time</Label>
                      <Input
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Assigned Zone / Duty</Label>
                <Input
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Overtime Hours</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.5"
                  value={overtimeHours}
                  onChange={(e) => setOvertimeHours(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Notes (Optional)</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Trunk show relief or dock bay coverage"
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
                      onClick={() => {
                        dispatch({ type: 'DELETE_SHIFT', shiftId: editingShift.id });
                        setSheetOpen(false);
                        setEditingShift(null);
                      }}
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
                <Button type="submit">{editingShift ? 'Save Shift' : 'Confirm Shift'}</Button>
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Configure Custom Shift Time Windows Sheet */}
      <Sheet open={windowsSheetOpen} onOpenChange={setWindowsSheetOpen}>
        <SheetContent className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-primary" />
              <span>Customize Shift Time Periods</span>
            </SheetTitle>
            <SheetDescription>
              Define standard branch shift blocks, peak coverage periods, or split-shift templates.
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
                        <Label className="text-[10px] text-muted-foreground">Start</Label>
                        <Input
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
                        <Label className="text-[10px] text-muted-foreground">End</Label>
                        <Input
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
              <p className="text-xs font-semibold">Add New Custom Shift Period</p>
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
              <Button type="button" onClick={handleSaveWindowsConfig}>
                Save Shift Windows
              </Button>
            </SheetFooter>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
