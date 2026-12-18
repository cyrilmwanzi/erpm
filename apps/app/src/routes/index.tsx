import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  Loader2,
  Package,
  Plus,
  ReceiptText,
  RefreshCw,
  Truck,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { downloadCsv, formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import { getApiErrorMessage, updateWorkItemTaskStatus } from '@/lib/workforce-ops-api';
import {
  computeValuationForBranch,
  type DashboardOverviewData,
  fetchDashboardOverviewData,
} from '@/lib/workspace-api';

export const Route = createFileRoute('/')({
  component: DashboardOverviewPage,
});

const HEATMAP_DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getTimeGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function buildDynamicWeekStrip(anchorDate = new Date()) {
  const days: Array<{ label: string; num: string; iso: string }> = [];
  for (let offset = -2; offset <= 4; offset++) {
    const d = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth(),
      anchorDate.getDate() + offset,
    );
    days.push({
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      num: String(d.getDate()).padStart(2, '0'),
      iso: d.toISOString().slice(0, 10),
    });
  }
  return days;
}

function buildMovementHeatmapMonths(
  movements: DashboardOverviewData['movements'],
  monthsCount: number,
) {
  const now = new Date();
  const countsByDate = new Map<string, number>();
  for (const m of movements) {
    const ymd = m.createdAt.slice(0, 10);
    countsByDate.set(ymd, (countsByDate.get(ymd) ?? 0) + 1);
  }

  const maxCount = Math.max(1, ...countsByDate.values());
  const months: Array<{
    name: string;
    totalMovements: number;
    weeks: number[][];
  }> = [];

  for (let offset = monthsCount - 1; offset >= 0; offset--) {
    const mDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const monthName = mDate.toLocaleDateString('en-US', { month: 'long' });
    const year = mDate.getFullYear();
    const month = mDate.getMonth();
    const weeks: number[][] = [];
    let monthTotal = 0;

    for (let w = 0; w < 4; w++) {
      const weekRow: number[] = [];
      for (let d = 0; d < 7; d++) {
        const dayNum = Math.min(28, w * 7 + d + 1);
        const ymd = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
        const count = countsByDate.get(ymd) ?? 0;
        monthTotal += count;
        weekRow.push(count);
      }
      weeks.push(weekRow);
    }

    months.push({ name: monthName, totalMovements: monthTotal, weeks });
  }

  return { months, maxCount };
}

function DashboardOverviewPage() {
  const { state } = useWorkspace();
  const { session, user, organization } = useAuth();
  const navigate = useNavigate();

  const todayIso = React.useMemo(() => new Date().toISOString().slice(0, 10), []);
  const weekDays = React.useMemo(() => buildDynamicWeekStrip(new Date()), []);
  const [selectedDay, setSelectedDay] = React.useState(todayIso);
  const [heatmapPeriod, setHeatmapPeriod] = React.useState<'3M' | '6M'>('3M');

  const [data, setData] = React.useState<DashboardOverviewData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [completingTaskId, setCompletingTaskId] = React.useState<string | null>(null);

  const loadDashboard = React.useCallback(async () => {
    if (!isSessionAuthenticated(session) || !organization?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchDashboardOverviewData(session, state.activeBranchId, organization.id);
      setData(next);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, state.activeBranchId]);

  React.useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const branches = data?.branches ?? state.branches;
  const items = data?.items ?? [];
  const orders = data?.orders ?? [];
  const tasks = data?.tasks ?? [];
  const events = data?.events ?? [];
  const auditLogs = data?.auditLogs ?? [];
  const movements = data?.movements ?? [];
  const currency = data?.currency ?? state.settings.currency ?? 'USD';

  const valuation = React.useMemo(
    () => computeValuationForBranch(items, branches, state.activeBranchId),
    [items, branches, state.activeBranchId],
  );

  const totalRevenue = React.useMemo(
    () =>
      orders
        .filter((o) => o.apiStatus !== 'CANCELLED')
        .reduce((sum, o) => sum + o.totalCents / 100, 0),
    [orders],
  );

  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
  const taskCompletionRate =
    tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 100;

  const priorityTasks = tasks
    .filter((t) => t.status !== 'Completed')
    .sort((a, b) => (a.status === 'Overdue' ? -1 : b.status === 'Overdue' ? 1 : 0))
    .slice(0, 3);

  const totalSkus = valuation.healthyCount + valuation.lowStockCount + valuation.stockoutCount;
  const healthyPct = totalSkus > 0 ? (valuation.healthyCount / totalSkus) * 100 : 0;
  const lowPct = totalSkus > 0 ? (valuation.lowStockCount / totalSkus) * 100 : 0;
  const outPct = totalSkus > 0 ? (valuation.stockoutCount / totalSkus) * 100 : 0;

  const donutCircumference = 2 * Math.PI * 44;
  const healthyLen = (healthyPct / 100) * donutCircumference;
  const lowLen = (lowPct / 100) * donutCircumference;
  const outLen = (outPct / 100) * donutCircumference;

  const upcomingEvents = events
    .filter((e) => e.date >= weekDays[0].iso)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);

  const heatmap = React.useMemo(
    () => buildMovementHeatmapMonths(movements, heatmapPeriod === '3M' ? 3 : 6),
    [movements, heatmapPeriod],
  );

  const handleMarkTaskDone = async (taskId: string) => {
    setCompletingTaskId(taskId);
    try {
      await updateWorkItemTaskStatus(session, taskId, 'DONE', organization?.id);
      toast.success('Task marked completed');
      await loadDashboard();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setCompletingTaskId(null);
    }
  };

  const handleExportReport = () => {
    downloadCsv(
      'scace-operations-overview.csv',
      ['Branch Code', 'Branch Name', 'Type', 'Inventory Value', 'Share %', 'Status'],
      valuation.branchBreakdown.map((b) => [
        b.branch.code ?? b.branch.id,
        b.branch.name,
        b.branch.type,
        b.value,
        `${b.sharePct}%`,
        b.branch.status,
      ]),
    );
  };

  const greetingName = user?.name || user?.email || 'Operator';
  const todayReadable = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const activeBranchObj = branches.find((b) => b.id === state.activeBranchId);
  const scopeLabel =
    state.activeBranchId === 'ALL'
      ? `Monitoring ${branches.length} active branch${branches.length === 1 ? '' : 'es'}`
      : `Scoped to ${activeBranchObj?.name || state.activeBranchId}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            {getTimeGreeting()}, {greetingName}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {todayReadable} · {scopeLabel}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadDashboard()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={handleExportReport}
          >
            <Download className="size-3.5" />
            <span>Export Report</span>
          </Button>
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void navigate({ to: '/orders/new' })}
          >
            <Plus className="size-3.5" />
            <span>New Order</span>
          </Button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-[6px] border border-status-error/30 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <Button variant="outline" size="xs" onClick={() => void loadDashboard()}>
            Retry
          </Button>
        </div>
      ) : null}

      {loading && !data ? (
        <div className="bg-card border border-border rounded-[6px] p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          <span>Loading live workspace metrics...</span>
        </div>
      ) : null}

      {/* Top 4 Operational KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Package className="size-3.5 text-primary" />
              Inventory Cost Value
            </span>
            <Link to="/valuation" className="text-muted-foreground hover:text-foreground">
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-2xl font-bold tabular-nums text-foreground">
              {formatCurrency(valuation.totalCostValue, currency)}
            </span>
            <span className="px-1.5 py-0.5 rounded-[4px] bg-status-success-bg text-status-success-fg text-[11px] font-semibold tabular-nums">
              {valuation.weightedMarginPct}% margin
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {valuation.totalUnits.toLocaleString()} units across {totalSkus} SKUs
          </p>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <ReceiptText className="size-3.5 text-status-info" />
              Order Pipeline Value
            </span>
            <Link to="/orders" className="text-muted-foreground hover:text-foreground">
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-2xl font-bold tabular-nums text-foreground">
              {formatCurrency(totalRevenue, currency)}
            </span>
            <span className="px-1.5 py-0.5 rounded-[4px] bg-status-info-bg text-status-info-fg text-[11px] font-semibold tabular-nums">
              {orders.length} orders
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {orders.filter((o) => o.status === 'Pending' || o.status === 'Processing').length}{' '}
            awaiting fulfillment
          </p>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <ArrowLeftRight className="size-3.5 text-status-warning" />
              Active Logistics & Receptions
            </span>
            <Link to="/transfers" className="text-muted-foreground hover:text-foreground">
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-2xl font-bold tabular-nums text-foreground">
              {(data?.inTransitTransfersCount ?? 0) + (data?.pendingReceptionsCount ?? 0)}
            </span>
            <span className="px-1.5 py-0.5 rounded-[4px] bg-status-warning-bg text-status-warning-fg text-[11px] font-semibold tabular-nums">
              {data?.transfersCount ?? 0} manifests
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {data?.inTransitTransfersCount ?? 0} in transit · {data?.pendingReceptionsCount ?? 0}{' '}
            open POs
          </p>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-status-success" />
              SLA Task Completion
            </span>
            <Link to="/tasks" className="text-muted-foreground hover:text-foreground">
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-2xl font-bold tabular-nums text-foreground">
              {taskCompletionRate}%
            </span>
            <span className="px-1.5 py-0.5 rounded-[4px] bg-status-error-bg text-status-error-fg text-[11px] font-semibold tabular-nums">
              {tasks.filter((t) => t.status === 'Overdue').length} overdue
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {completedTasks} of {tasks.length} operational work items done
          </p>
        </article>
      </section>

      {/* Mid Analytics Row: Movement Activity + Stock Status Donut */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <article className="lg:col-span-7 bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Branch Stock Movement Cadence
              </h3>
              <p className="text-xs text-muted-foreground">
                Live inventory ledger adjustments, dispatches, and receipts recorded via API
              </p>
            </div>
            <div className="inline-flex rounded-[4px] border border-border bg-surface-subtle p-0.5">
              {(['3M', '6M'] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => setHeatmapPeriod(period)}
                  className={cn(
                    'px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors',
                    heatmapPeriod === period
                      ? 'bg-card text-foreground border border-border'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {period}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-baseline gap-2.5">
            <span className="font-headline text-3xl font-bold tabular-nums text-foreground">
              {movements.length}
            </span>
            <span className="text-xs text-muted-foreground">
              stock ledger movements tracked across {branches.length} locations
            </span>
          </div>

          <div
            className={cn(
              'grid grid-cols-1 gap-5 pt-1',
              heatmapPeriod === '3M' ? 'sm:grid-cols-3' : 'sm:grid-cols-3 lg:grid-cols-6',
            )}
          >
            {heatmap.months.map((month) => (
              <div key={month.name} className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground">{month.name}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {month.totalMovements}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {month.weeks.map((week, wIdx) => (
                    <div key={wIdx} className="grid grid-cols-7 gap-1.5">
                      {week.map((count, dIdx) => {
                        const ratio = count > 0 ? count / heatmap.maxCount : 0;
                        const level =
                          count === 0
                            ? 0
                            : ratio <= 0.25
                              ? 1
                              : ratio <= 0.5
                                ? 2
                                : ratio <= 0.75
                                  ? 3
                                  : 4;
                        return (
                          <div
                            key={dIdx}
                            title={`${month.name} W${wIdx + 1} ${HEATMAP_DAY_LABELS[dIdx]}: ${count} movement${count === 1 ? '' : 's'}`}
                            className={cn(
                              'aspect-square rounded-[3px] border border-transparent transition-transform hover:scale-105',
                              level === 0 && 'bg-surface-elevated',
                              level === 1 && 'bg-primary/25',
                              level === 2 && 'bg-primary/45',
                              level === 3 && 'bg-primary/75',
                              level >= 4 && 'bg-primary',
                            )}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5 text-[10px] text-muted-foreground text-center pt-0.5">
                  {HEATMAP_DAY_LABELS.map((d) => (
                    <span key={d}>{d.slice(0, 2)}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="lg:col-span-5 bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Stock Health & Branch Load</h3>
              <p className="text-xs text-muted-foreground">
                Live threshold split across physical SKUs
              </p>
            </div>
            <Link
              to="/inventory"
              className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
            >
              <span>View all</span>
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative size-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 112 112" className="size-full -rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r="44"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className="text-surface-elevated"
                />
                <circle
                  cx="56"
                  cy="56"
                  r="44"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  strokeDasharray={`${healthyLen} ${donutCircumference}`}
                  className="text-primary"
                />
                <circle
                  cx="56"
                  cy="56"
                  r="44"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  strokeDasharray={`${lowLen} ${donutCircumference}`}
                  strokeDashoffset={-healthyLen}
                  className="text-status-warning"
                />
                <circle
                  cx="56"
                  cy="56"
                  r="44"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  strokeDasharray={`${outLen} ${donutCircumference}`}
                  strokeDashoffset={-(healthyLen + lowLen)}
                  className="text-status-error"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  SKUs
                </span>
                <span className="font-headline text-xl font-bold tabular-nums text-foreground">
                  {totalSkus}
                </span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5">
              {valuation.branchBreakdown.length === 0 ? (
                <p className="text-xs text-muted-foreground">No branches configured yet.</p>
              ) : (
                valuation.branchBreakdown.slice(0, 4).map(({ branch, sharePct, value }) => (
                  <div key={branch.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground truncate flex items-center gap-1.5">
                        <Building2 className="size-3 text-muted-foreground shrink-0" />
                        {branch.code ?? branch.name}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {formatCurrency(value, currency)} ({sharePct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-[2px] bg-surface-elevated overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-[2px]"
                        style={{ width: `${Math.min(100, Math.max(4, sharePct))}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border text-xs">
            <div className="flex items-center justify-between px-2 py-1.5 rounded-[4px] bg-surface-subtle border border-border">
              <span className="text-muted-foreground">Healthy</span>
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {valuation.healthyCount}
              </span>
            </div>
            <div className="flex items-center justify-between px-2 py-1.5 rounded-[4px] bg-surface-subtle border border-border">
              <span className="text-muted-foreground">Low</span>
              <span className="font-mono font-semibold tabular-nums text-status-warning-fg">
                {valuation.lowStockCount}
              </span>
            </div>
            <div className="flex items-center justify-between px-2 py-1.5 rounded-[4px] bg-surface-subtle border border-border">
              <span className="text-muted-foreground">Stockout</span>
              <span className="font-mono font-semibold tabular-nums text-status-error-fg">
                {valuation.stockoutCount}
              </span>
            </div>
          </div>
        </article>
      </section>

      {/* Bottom 3-Column Operational Feed */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Priority Tasks */}
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Your Action Queue</h3>
            <Link to="/tasks" className="text-xs font-medium text-primary hover:underline">
              Open Tasks
            </Link>
          </div>
          <div className="flex flex-col gap-2.5">
            {priorityTasks.length === 0 ? (
              <div className="p-4 rounded-[4px] bg-surface-subtle border border-border text-xs text-muted-foreground">
                All operational work items in this scope are completed.
              </div>
            ) : (
              priorityTasks.map((task) => (
                <div
                  key={task.id}
                  className="p-3 rounded-[4px] bg-surface-subtle border border-border flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{task.title}</p>
                      <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                        {task.itemNumber} · Due {task.dueDate}
                      </p>
                    </div>
                    <StatusBadge label={task.status} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      variant="outline"
                      size="xs"
                      className="rounded-[4px] text-[11px] flex-1"
                      onClick={() => void navigate({ to: '/tasks' })}
                    >
                      Inspect
                    </Button>
                    <Button
                      size="xs"
                      className="rounded-[4px] text-[11px] flex-1"
                      disabled={completingTaskId === task.id}
                      onClick={() => void handleMarkTaskDone(task.id)}
                    >
                      {completingTaskId === task.id ? 'Saving...' : 'Mark Done'}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </article>

        {/* Recent Audit Activity */}
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Recent Activity</h3>
            <Link to="/audit-log" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          <div className="divide-y divide-border">
            {auditLogs.length === 0 ? (
              <div className="p-4 rounded-[4px] bg-surface-subtle border border-border text-xs text-muted-foreground">
                No audit log events recorded yet.
              </div>
            ) : (
              auditLogs.slice(0, 5).map((entry) => (
                <div key={entry.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground truncate">
                      {entry.summary}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-[3px] bg-surface-elevated border border-border font-mono text-[10px] text-muted-foreground shrink-0">
                      {entry.resourceType}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>
                      {entry.actor} · {entry.action}
                    </span>
                    <span className="font-mono tabular-nums">{entry.timestamp}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </article>

        {/* Upcoming Events Timeline */}
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <CalendarDays className="size-4 text-primary" />
              Upcoming Operations
            </h3>
            <Link to="/calendar" className="text-xs font-medium text-primary hover:underline">
              Calendar
            </Link>
          </div>

          <div className="grid grid-cols-7 gap-1 pb-2 border-b border-border">
            {weekDays.map((day) => {
              const isSelected = selectedDay === day.iso;
              const hasEvent = events.some((e) => e.date === day.iso);
              return (
                <button
                  key={day.iso}
                  type="button"
                  onClick={() => setSelectedDay(day.iso)}
                  className={cn(
                    'flex flex-col items-center py-1.5 rounded-[4px] border text-[11px] transition-colors',
                    isSelected
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-surface-subtle border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{day.label}</span>
                  <span className="font-mono font-semibold tabular-nums mt-0.5">{day.num}</span>
                  <span
                    className={cn(
                      'size-1 rounded-full mt-0.5',
                      hasEvent
                        ? isSelected
                          ? 'bg-primary-foreground'
                          : 'bg-primary'
                        : 'bg-transparent',
                    )}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2">
            {upcomingEvents.length === 0 ? (
              <div className="p-3 rounded-[4px] bg-surface-subtle border border-border text-xs text-muted-foreground">
                No scheduled events in this 14-day window.
              </div>
            ) : (
              upcomingEvents.map((evt) => (
                <Link
                  key={evt.id}
                  to={evt.linkedRoute}
                  className={cn(
                    'p-2.5 rounded-[4px] border flex items-start justify-between gap-2 transition-colors',
                    evt.date === selectedDay
                      ? 'bg-secondary/70 border-primary/40'
                      : 'bg-surface-subtle border-border hover:bg-surface-hover',
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{evt.title}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{evt.ownerName}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-[11px] text-foreground tabular-nums">{evt.date}</p>
                    <p className="font-mono text-[10px] text-muted-foreground tabular-nums">
                      {evt.timeRange}
                    </p>
                  </div>
                </Link>
              ))
            )}
          </div>

          <div className="pt-1 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Truck className="size-3.5" />
              {data?.pendingReceptionsCount ?? 0} pending inbound PO
              {(data?.pendingReceptionsCount ?? 0) === 1 ? '' : 's'}
            </span>
            <Link to="/reception" className="text-primary font-medium hover:underline">
              Check-in
            </Link>
          </div>
        </article>
      </section>
    </div>
  );
}
