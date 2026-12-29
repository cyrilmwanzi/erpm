import { Button } from '@scace/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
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
import { Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { addDays, format } from 'date-fns';
import {
  AlertCircle,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  Loader2,
  MoveRight,
  Pencil,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth-context';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import {
  createCalendarCustomEvent,
  deleteCalendarCustomEvent,
  type ErpCalendarEventView,
  fetchCalendarWorkspaceData,
  getApiErrorMessage,
  mapCalendarCategoryToApi,
  updateCalendarCustomEvent,
} from '@/lib/workforce-ops-api';
import { WorkforceSubNav } from '@/routes/staff/index';
import type { Branch, CalendarCategory } from '@/types/erp';

export const Route = createFileRoute('/calendar')({
  component: OperationsCalendarPage,
});

const CATEGORY_BADGE: Record<CalendarCategory, string> = {
  reception: 'bg-status-info-bg text-status-info-fg border-status-info/25',
  transfer: 'bg-status-warning-bg text-status-warning-fg border-status-warning/25',
  shift: 'bg-secondary text-secondary-foreground border-primary/25',
  audit: 'bg-status-success-bg text-status-success-fg border-status-success/25',
};

const CATEGORY_LINK: Record<CalendarCategory, { route: string; label: string }> = {
  reception: { route: '/reception', label: 'Open Receptions' },
  transfer: { route: '/transfers', label: 'Open Transfers' },
  shift: { route: '/shifts', label: 'Open Shift Schedule' },
  audit: { route: '/inventory', label: 'Open Inventory' },
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function buildMonthGrid(year: number, monthIndex: number) {
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const prevDays = new Date(year, monthIndex, 0).getDate();
  const cells: { day: number; iso: string; inMonth: boolean }[] = [];

  for (let i = startOffset - 1; i >= 0; i--) {
    const d = prevDays - i;
    const prevM = monthIndex === 0 ? 12 : monthIndex;
    const prevY = monthIndex === 0 ? year - 1 : year;
    cells.push({
      day: d,
      iso: `${prevY}-${String(prevM).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      inMonth: false,
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      iso: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      inMonth: true,
    });
  }
  while (cells.length % 7 !== 0) {
    const d = cells.length - (startOffset + daysInMonth) + 1;
    const nextM = monthIndex === 11 ? 1 : monthIndex + 2;
    const nextY = monthIndex === 11 ? year + 1 : year;
    cells.push({
      day: d,
      iso: `${nextY}-${String(nextM).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      inMonth: false,
    });
  }
  return cells;
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const parsed = parseIsoDate(iso) ?? new Date();
  return formatIsoDate(addDays(parsed, deltaDays));
}

function formatReadableDate(iso: string): string {
  const parsed = parseIsoDate(iso);
  return parsed ? format(parsed, 'MMM d, yyyy') : iso;
}

export function OperationsCalendarPage() {
  const { state } = useWorkspace();
  const { session, organization, user } = useAuth();
  const navigate = useNavigate();

  const today = React.useMemo(() => new Date(), []);
  const todayIso = React.useMemo(() => formatIsoDate(today), [today]);

  const [year, setYear] = React.useState(() => today.getFullYear());
  const [month, setMonth] = React.useState(() => today.getMonth());
  const [catFilter, setCatFilter] = React.useState<'all' | CalendarCategory>('all');
  const [events, setEvents] = React.useState<ErpCalendarEventView[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [selectedEventId, setSelectedEventId] = React.useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = React.useState(false);
  const [editingEventId, setEditingEventId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const [title, setTitle] = React.useState('');
  const [category, setCategory] = React.useState<CalendarCategory>('audit');
  const [date, setDate] = React.useState(todayIso);
  const [timeRange, setTimeRange] = React.useState('10:00 – 12:00');
  const [branchId, setBranchId] = React.useState('ALL');
  const [notes, setNotes] = React.useState('');

  const cells = React.useMemo(() => buildMonthGrid(year, month), [year, month]);
  const gridFromIso = cells[0]?.iso ?? todayIso;
  const gridToIso = cells[cells.length - 1]?.iso ?? todayIso;

  const monthLabel = new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCalendarWorkspaceData(
        session,
        {
          from: gridFromIso,
          to: gridToIso,
          locationId: state.activeBranchId,
        },
        organization?.id,
      );
      setEvents(data.events);
      setBranches(data.branches);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load operations calendar events.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, gridFromIso, gridToIso, state.activeBranchId]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const branchCodeById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) map.set(b.id, b.code ?? b.name);
    return map;
  }, [branches]);

  const scopedEvents = events.filter((e) => {
    if (
      state.activeBranchId !== 'ALL' &&
      e.branchId !== 'ALL' &&
      e.branchId !== state.activeBranchId
    ) {
      return false;
    }
    if (catFilter !== 'all' && e.category !== catFilter) return false;
    return true;
  });

  const selectedEvent = selectedEventId
    ? (events.find((e) => e.id === selectedEventId) ?? null)
    : null;

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 3000);
  };

  const openNewEventSheet = (presetDate = todayIso, presetCategory: CalendarCategory = 'audit') => {
    setEditingEventId(null);
    setTitle('');
    setCategory(presetCategory);
    setDate(presetDate);
    setTimeRange('10:00 – 12:00');
    setBranchId(state.activeBranchId === 'ALL' ? 'ALL' : state.activeBranchId);
    setNotes('');
    setScheduleOpen(true);
  };

  const openEditEventSheet = (evt: ErpCalendarEventView) => {
    if (!evt.canEdit) {
      toast.info('Shifts, holidays, and time-off records are managed from Workforce Shifts.');
      return;
    }
    setEditingEventId(evt.id);
    setTitle(evt.title);
    setCategory(evt.category);
    setDate(evt.date);
    setTimeRange(evt.timeRange);
    setBranchId(evt.branchId);
    setNotes(evt.notes);
    setSelectedEventId(null);
    setScheduleOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const linkTarget = CATEGORY_LINK[category];
    setSubmitting(true);
    try {
      if (editingEventId) {
        await updateCalendarCustomEvent(
          session,
          editingEventId,
          {
            title: title.trim(),
            category: mapCalendarCategoryToApi(category),
            date,
            timeRange,
            locationId: branchId === 'ALL' ? null : branchId,
            linkedRoute: linkTarget.route,
            linkedLabel: linkTarget.label,
            notes: notes.trim() || 'Scheduled operational milestone.',
          },
          organization?.id,
        );
        showNotice(`Updated "${title.trim()}" on ${formatReadableDate(date)}.`);
      } else {
        await createCalendarCustomEvent(
          session,
          {
            title: title.trim(),
            category: mapCalendarCategoryToApi(category),
            date,
            timeRange,
            locationId: branchId === 'ALL' ? null : branchId,
            ownerName: user?.name || user?.email || 'Operations Team',
            linkedRoute: linkTarget.route,
            linkedLabel: linkTarget.label,
            notes: notes.trim() || 'Scheduled operational milestone.',
          },
          organization?.id,
        );
        showNotice(`Scheduled "${title.trim()}" on ${formatReadableDate(date)}.`);
      }
      setScheduleOpen(false);
      setEditingEventId(null);
      setTitle('');
      setNotes('');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to save calendar event.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickMove = async (evt: ErpCalendarEventView, deltaDays: number) => {
    if (!evt.canEdit) return;
    const nextDate = shiftIsoDate(evt.date, deltaDays);
    setSubmitting(true);
    try {
      await updateCalendarCustomEvent(session, evt.id, { date: nextDate }, organization?.id);
      showNotice(`Moved "${evt.title}" to ${formatReadableDate(nextDate)}.`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to reschedule event.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickCategoryChange = async (evt: ErpCalendarEventView, cat: CalendarCategory) => {
    if (!evt.canEdit) return;
    setSubmitting(true);
    try {
      await updateCalendarCustomEvent(
        session,
        evt.id,
        {
          category: mapCalendarCategoryToApi(cat),
          linkedRoute: CATEGORY_LINK[cat].route,
          linkedLabel: CATEGORY_LINK[cat].label,
        },
        organization?.id,
      );
      showNotice(`Changed "${evt.title}" category to ${cat}.`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to update event category.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDuplicateEvent = async (evt: ErpCalendarEventView) => {
    setSubmitting(true);
    try {
      await createCalendarCustomEvent(
        session,
        {
          title: `${evt.title} (Copy)`,
          category: mapCalendarCategoryToApi(evt.category),
          date: evt.date,
          timeRange: evt.timeRange,
          locationId: evt.branchId === 'ALL' ? null : evt.branchId,
          ownerName: evt.ownerName,
          linkedRoute: evt.linkedRoute,
          linkedLabel: evt.linkedLabel,
          notes: evt.notes || null,
        },
        organization?.id,
      );
      showNotice(`Duplicated "${evt.title}" on ${formatReadableDate(evt.date)}.`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to duplicate event.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEvent = async (evt: ErpCalendarEventView) => {
    if (!evt.canEdit) return;
    setSubmitting(true);
    try {
      await deleteCalendarCustomEvent(session, evt.id, organization?.id);
      if (selectedEventId === evt.id) {
        setSelectedEventId(null);
      }
      showNotice(`Deleted "${evt.title}".`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to delete calendar event.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyText = (text: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    showNotice(label);
  };

  return (
    <div className="flex flex-col gap-5">
      <WorkforceSubNav active="calendar" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Operations Calendar</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Unified schedule of dock receptions, stock transfers, published shifts, holidays, and
            custom audits
          </p>
        </div>
        <div className="flex items-center gap-2">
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
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => openNewEventSheet()}
          >
            <Plus className="size-3.5" />
            <span>Schedule Event</span>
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

      {feedback ? (
        <div className="rounded-[4px] border border-status-success/30 bg-status-success-bg px-3.5 py-2 text-xs font-medium text-status-success-fg">
          {feedback}
        </div>
      ) : null}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Total Scheduled</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {scopedEvents.length}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Inbound Receptions</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-info-fg mt-1">
            {scopedEvents.filter((e) => e.category === 'reception').length}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Outbound Transfers</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-warning-fg mt-1">
            {scopedEvents.filter((e) => e.category === 'transfer').length}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Scheduled Audits</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-success-fg mt-1">
            {scopedEvents.filter((e) => e.category === 'audit').length}
          </p>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center border border-border rounded-[4px] bg-surface-subtle">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  if (month === 0) {
                    setYear((y) => y - 1);
                    setMonth(11);
                  } else {
                    setMonth((m) => m - 1);
                  }
                }}
                className="p-1.5 text-muted-foreground hover:text-foreground"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="px-3 text-xs font-semibold border-x border-border">
                {monthLabel}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => {
                  if (month === 11) {
                    setYear((y) => y + 1);
                    setMonth(0);
                  } else {
                    setMonth((m) => m + 1);
                  }
                }}
                className="p-1.5 text-muted-foreground hover:text-foreground"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
            <Button
              variant="outline"
              size="xs"
              className="rounded-[4px]"
              onClick={() => {
                setYear(today.getFullYear());
                setMonth(today.getMonth());
              }}
            >
              Today
            </Button>
          </div>

          <Tabs
            value={catFilter}
            onValueChange={(v) => setCatFilter(v as 'all' | CalendarCategory)}
          >
            <TabsList aria-label="Calendar category filter">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'reception', label: 'Receptions' },
                  { id: 'transfer', label: 'Transfers' },
                  { id: 'shift', label: 'Shifts' },
                  { id: 'audit', label: 'Audits' },
                ] as const
              ).map((chip) => (
                <TabsTrigger key={chip.id} value={chip.id}>
                  {chip.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <div className="grid grid-cols-7 bg-surface-subtle border-b border-border">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-1.5 text-center text-[11px] font-semibold text-muted-foreground border-r last:border-r-0 border-border"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-border">
          {cells.map((cell) => {
            const dayEvents = scopedEvents.filter((e) => e.date === cell.iso);
            const isToday = cell.iso === todayIso;
            const readableDay = formatReadableDate(cell.iso);
            return (
              <ContextMenu key={cell.iso}>
                <ContextMenuTrigger
                  render={
                    <div
                      data-date={cell.iso}
                      className={cn(
                        'min-h-[104px] p-1.5 flex flex-col gap-1 transition-colors hover:bg-surface-subtle/60',
                        !cell.inMonth && 'bg-surface-subtle/50 opacity-55',
                      )}
                    />
                  }
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'font-mono text-[11px] tabular-nums w-5 h-5 flex items-center justify-center rounded-[3px]',
                        isToday
                          ? 'bg-primary text-primary-foreground font-bold'
                          : 'text-foreground',
                      )}
                    >
                      {cell.day}
                    </span>
                    {dayEvents.length > 0 ? (
                      <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                        {dayEvents.length}
                      </span>
                    ) : null}
                  </div>
                  {dayEvents.map((evt) => (
                    <ContextMenu key={evt.id}>
                      <ContextMenuTrigger
                        onContextMenu={(e) => e.stopPropagation()}
                        render={
                          <button
                            type="button"
                            onClick={() => setSelectedEventId(evt.id)}
                            className={cn(
                              'w-full text-left px-1.5 py-0.5 rounded-[3px] border text-[11px] font-medium truncate hover:opacity-85',
                              CATEGORY_BADGE[evt.category],
                            )}
                          />
                        }
                      >
                        {evt.title}
                      </ContextMenuTrigger>
                      <ContextMenuContent className="w-56">
                        <ContextMenuGroup>
                          <ContextMenuLabel className="truncate text-foreground">
                            {evt.title}
                          </ContextMenuLabel>
                          <ContextMenuLabel className="pt-0 font-mono text-[10px] font-normal">
                            {readableDay} · {evt.timeRange}
                          </ContextMenuLabel>
                        </ContextMenuGroup>
                        <ContextMenuSeparator />
                        <ContextMenuItem onClick={() => setSelectedEventId(evt.id)}>
                          <Eye />
                          <span>View Event Details</span>
                        </ContextMenuItem>
                        <ContextMenuItem onClick={() => void navigate({ to: evt.linkedRoute })}>
                          <ExternalLink />
                          <span>{evt.linkedLabel}</span>
                        </ContextMenuItem>
                        {evt.canEdit && (
                          <>
                            <ContextMenuItem onClick={() => openEditEventSheet(evt)}>
                              <Pencil />
                              <span>Edit / Reschedule...</span>
                            </ContextMenuItem>
                            <ContextMenuSeparator />
                            <ContextMenuSub>
                              <ContextMenuSubTrigger>
                                <MoveRight />
                                <span>Quick Reschedule</span>
                              </ContextMenuSubTrigger>
                              <ContextMenuSubContent>
                                <ContextMenuItem onClick={() => void handleQuickMove(evt, -1)}>
                                  Move -1 Day
                                </ContextMenuItem>
                                <ContextMenuItem onClick={() => void handleQuickMove(evt, 1)}>
                                  Move +1 Day
                                </ContextMenuItem>
                                <ContextMenuItem onClick={() => void handleQuickMove(evt, 3)}>
                                  Move +3 Days
                                </ContextMenuItem>
                                <ContextMenuItem onClick={() => void handleQuickMove(evt, 7)}>
                                  Move +1 Week
                                </ContextMenuItem>
                              </ContextMenuSubContent>
                            </ContextMenuSub>
                            <ContextMenuSub>
                              <ContextMenuSubTrigger>
                                <Tag />
                                <span>Change Category</span>
                              </ContextMenuSubTrigger>
                              <ContextMenuSubContent>
                                <ContextMenuRadioGroup
                                  value={evt.category}
                                  onValueChange={(nextCat) =>
                                    void handleQuickCategoryChange(evt, nextCat as CalendarCategory)
                                  }
                                >
                                  <ContextMenuRadioItem value="reception">
                                    Reception
                                  </ContextMenuRadioItem>
                                  <ContextMenuRadioItem value="transfer">
                                    Transfer
                                  </ContextMenuRadioItem>
                                  <ContextMenuRadioItem value="shift">Shift</ContextMenuRadioItem>
                                  <ContextMenuRadioItem value="audit">Audit</ContextMenuRadioItem>
                                </ContextMenuRadioGroup>
                              </ContextMenuSubContent>
                            </ContextMenuSub>
                          </>
                        )}
                        <ContextMenuItem onClick={() => void handleDuplicateEvent(evt)}>
                          <Copy />
                          <span>Duplicate Event</span>
                        </ContextMenuItem>
                        <ContextMenuItem
                          onClick={() =>
                            handleCopyText(
                              `${evt.title} · ${evt.date} (${evt.timeRange}) · ${branchCodeById.get(evt.branchId) ?? evt.branchId}`,
                              `Copied "${evt.title}" summary.`,
                            )
                          }
                        >
                          <CalendarDays />
                          <span>Copy Event Summary</span>
                        </ContextMenuItem>
                        {evt.canEdit && (
                          <>
                            <ContextMenuSeparator />
                            <ContextMenuItem
                              variant="destructive"
                              onClick={() => void handleDeleteEvent(evt)}
                            >
                              <Trash2 />
                              <span>Delete Event</span>
                            </ContextMenuItem>
                          </>
                        )}
                      </ContextMenuContent>
                    </ContextMenu>
                  ))}
                </ContextMenuTrigger>
                <ContextMenuContent className="w-56">
                  <ContextMenuGroup>
                    <ContextMenuLabel>{readableDay}</ContextMenuLabel>
                  </ContextMenuGroup>
                  <ContextMenuSeparator />
                  <ContextMenuItem onClick={() => openNewEventSheet(cell.iso, 'audit')}>
                    <CalendarPlus />
                    <span>Schedule Event on {readableDay}</span>
                  </ContextMenuItem>
                  <ContextMenuSub>
                    <ContextMenuSubTrigger>
                      <Plus />
                      <span>Quick Template</span>
                    </ContextMenuSubTrigger>
                    <ContextMenuSubContent>
                      <ContextMenuItem onClick={() => openNewEventSheet(cell.iso, 'reception')}>
                        Inbound Reception
                      </ContextMenuItem>
                      <ContextMenuItem onClick={() => openNewEventSheet(cell.iso, 'transfer')}>
                        Stock Transfer
                      </ContextMenuItem>
                      <ContextMenuItem onClick={() => openNewEventSheet(cell.iso, 'shift')}>
                        Shift Handover
                      </ContextMenuItem>
                      <ContextMenuItem onClick={() => openNewEventSheet(cell.iso, 'audit')}>
                        Cycle Count Audit
                      </ContextMenuItem>
                    </ContextMenuSubContent>
                  </ContextMenuSub>
                  {dayEvents.length > 0 ? (
                    <>
                      <ContextMenuSeparator />
                      <ContextMenuItem onClick={() => setSelectedEventId(dayEvents[0].id)}>
                        <Eye />
                        <span>Inspect First Event ({dayEvents[0].title})</span>
                      </ContextMenuItem>
                    </>
                  ) : null}
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    onClick={() => handleCopyText(cell.iso, `Copied date ${cell.iso}.`)}
                  >
                    <Copy />
                    <span>Copy Date ({cell.iso})</span>
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            );
          })}
        </div>
      </section>

      {/* Event Details Inspector Sheet */}
      <Sheet
        open={Boolean(selectedEvent)}
        onOpenChange={(open) => !open && setSelectedEventId(null)}
      >
        <SheetContent className="sm:max-w-md">
          {selectedEvent ? (
            <>
              <SheetHeader>
                <SheetTitle className="font-headline flex items-center gap-2">
                  <CalendarDays className="size-4 text-primary" />
                  <span>{selectedEvent.title}</span>
                </SheetTitle>
                <SheetDescription>
                  {formatReadableDate(selectedEvent.date)} · {selectedEvent.timeRange}
                </SheetDescription>
              </SheetHeader>
              <div className="px-4 py-2 space-y-3 text-xs">
                <div className="p-3 rounded-[4px] bg-surface-subtle border border-border space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Category</span>
                    <span className="capitalize font-medium">{selectedEvent.category}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Source</span>
                    <span className="font-mono">{selectedEvent.kind}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Branch</span>
                    <span className="font-mono font-semibold">
                      {branchCodeById.get(selectedEvent.branchId) ?? selectedEvent.branchId}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Owner</span>
                    <span className="font-medium">{selectedEvent.ownerName}</span>
                  </div>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  {selectedEvent.notes || 'Scheduled operational feed item.'}
                </p>
                {!selectedEvent.canEdit && (
                  <p className="text-[11px] text-muted-foreground bg-surface-subtle p-2.5 rounded-[4px] border border-border">
                    This item is synced automatically from your Shifts / HR schedule.
                  </p>
                )}
              </div>
              <SheetFooter className="flex-row flex-wrap items-center justify-between gap-2">
                {selectedEvent.canEdit ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditEventSheet(selectedEvent)}
                    >
                      <Pencil className="size-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={submitting}
                      onClick={() => void handleDeleteEvent(selectedEvent)}
                    >
                      <Trash2 className="size-3.5" />
                      <span>Delete</span>
                    </Button>
                  </div>
                ) : (
                  <span />
                )}
                <Button size="sm" render={<Link to={selectedEvent.linkedRoute} />}>
                  {selectedEvent.linkedLabel}
                </Button>
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Schedule / Edit Event Sheet */}
      <Sheet
        open={scheduleOpen}
        onOpenChange={(open) => {
          setScheduleOpen(open);
          if (!open) setEditingEventId(null);
        }}
      >
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">
              {editingEventId ? 'Edit Calendar Event' : 'Schedule Event Sheet'}
            </SheetTitle>
            <SheetDescription>
              {editingEventId
                ? 'Reschedule or update event metadata.'
                : 'Add an operational audit, reception, or shift event.'}
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={(e) => void handleSaveEvent(e)} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="cal-event-title" className="text-xs">
                Event Title *
              </Label>
              <Input
                id="cal-event-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Dock B Inventory Count"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cal-event-category" className="text-xs">
                  Category
                </Label>
                <Select
                  value={category}
                  onValueChange={(v) => v && setCategory(v as CalendarCategory)}
                >
                  <SelectTrigger
                    id="cal-event-category"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="reception">Reception</SelectItem>
                    <SelectItem value="transfer">Transfer</SelectItem>
                    <SelectItem value="shift">Shift</SelectItem>
                    <SelectItem value="audit">Audit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cal-event-branch" className="text-xs">
                  Branch
                </Label>
                <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
                  <SelectTrigger id="cal-event-branch" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>
                      {branchId === 'ALL'
                        ? 'All Branches'
                        : (branches.find((b) => b.id === branchId)?.name ?? 'All Branches')}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Branches</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Date</Label>
                <DatePicker value={date} onChange={setDate} ariaLabel="Event date" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cal-event-timerange" className="text-xs">
                  Time Window
                </Label>
                <Input
                  id="cal-event-timerange"
                  value={timeRange}
                  onChange={(e) => setTimeRange(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cal-event-notes" className="text-xs">
                Notes
              </Label>
              <Textarea
                id="cal-event-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="rounded-[4px] text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setScheduleOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="size-3.5 mr-1 animate-spin" />}
                {editingEventId ? 'Save Event' : 'Schedule Event'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
