import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  Package,
  Plus,
  ReceiptText,
  Truck,
} from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import {
  calculateOrderTotals,
  calculateValuationSummary,
  downloadCsv,
  formatCurrency,
} from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/')({
  component: DashboardOverviewPage,
});

const HEATMAP_MONTHS = [
  {
    name: 'October',
    weeks: [
      [1, 2, 0, 3, 2, 1, 0],
      [2, 3, 3, 1, 4, 2, 1],
      [1, 4, 2, 3, 3, 2, 1],
      [2, 3, 4, 4, 3, 2, 0],
    ],
  },
  {
    name: 'November',
    weeks: [
      [2, 1, 3, 4, 3, 2, 1],
      [3, 4, 2, 3, 4, 3, 1],
      [2, 3, 4, 4, 3, 2, 2],
      [3, 4, 4, 3, 4, 3, 1],
    ],
  },
  {
    name: 'December',
    weeks: [
      [3, 4, 3, 4, 4, 2, 1],
      [4, 3, 4, 4, 3, 3, 2],
      [3, 4, 4, 2, 3, 2, 1],
      [2, 3, 4, 3, 2, 1, 0],
    ],
  },
];

const HEATMAP_DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function DashboardOverviewPage() {
  const { state, dispatch } = useWorkspace();
  const navigate = useNavigate();
  const [selectedDay, setSelectedDay] = React.useState('2026-12-12');
  const [heatmapPeriod, setHeatmapPeriod] = React.useState<'Q4' | 'YTD'>('Q4');

  const valuation = React.useMemo(
    () => calculateValuationSummary(state, state.activeBranchId),
    [state],
  );

  const scopedOrders = React.useMemo(
    () =>
      state.activeBranchId === 'ALL'
        ? state.orders
        : state.orders.filter((o) => o.branchId === state.activeBranchId),
    [state.orders, state.activeBranchId],
  );

  const totalRevenue = React.useMemo(
    () =>
      scopedOrders.reduce(
        (sum, order) =>
          sum +
          calculateOrderTotals(
            order.items,
            order.shippingFee,
            order.taxRate,
            order.discountAmount ?? 0,
          ).total,
        0,
      ),
    [scopedOrders],
  );

  const scopedTransfers = React.useMemo(
    () =>
      state.activeBranchId === 'ALL'
        ? state.transfers
        : state.transfers.filter(
            (t) => t.fromBranchId === state.activeBranchId || t.toBranchId === state.activeBranchId,
          ),
    [state.transfers, state.activeBranchId],
  );

  const scopedTasks = React.useMemo(
    () =>
      state.activeBranchId === 'ALL'
        ? state.tasks
        : state.tasks.filter((t) => t.branchId === state.activeBranchId),
    [state.tasks, state.activeBranchId],
  );

  const completedTasks = scopedTasks.filter((t) => t.status === 'Completed').length;
  const taskCompletionRate =
    scopedTasks.length > 0 ? Math.round((completedTasks / scopedTasks.length) * 100) : 100;

  const priorityTasks = scopedTasks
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

  const weekDays = [
    { label: 'Thu', num: '10', iso: '2026-12-10' },
    { label: 'Fri', num: '11', iso: '2026-12-11' },
    { label: 'Sat', num: '12', iso: '2026-12-12' },
    { label: 'Sun', num: '13', iso: '2026-12-13' },
    { label: 'Mon', num: '14', iso: '2026-12-14' },
    { label: 'Tue', num: '15', iso: '2026-12-15' },
    { label: 'Wed', num: '16', iso: '2026-12-16' },
  ];

  const upcomingEvents = state.events
    .filter(
      (e) =>
        (state.activeBranchId === 'ALL' ||
          e.branchId === 'ALL' ||
          e.branchId === state.activeBranchId) &&
        e.date >= '2026-12-10',
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);

  const handleExportReport = () => {
    downloadCsv(
      'scace-operations-overview.csv',
      ['Branch ID', 'Branch Name', 'Type', 'Inventory Value', 'Share %', 'Status'],
      valuation.branchBreakdown.map((b) => [
        b.branch.id,
        b.branch.name,
        b.branch.type,
        b.value,
        `${b.sharePct}%`,
        b.branch.status,
      ]),
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Good morning, Alex Morgan
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Saturday, December 12, 2026 ·{' '}
            {state.activeBranchId === 'ALL'
              ? `Monitoring ${state.branches.length} active branches`
              : `Scoped to ${state.activeBranchId}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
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
              {formatCurrency(valuation.totalCostValue, state.settings.currency)}
            </span>
            <span className="px-1.5 py-0.5 rounded-[4px] bg-status-success-bg text-status-success-fg text-[11px] font-semibold tabular-nums">
              +4.2% MoM
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {valuation.totalUnits.toLocaleString()} units · {valuation.weightedMarginPct}% avg
            margin
          </p>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <ReceiptText className="size-3.5 text-status-info" />
              Active Order Pipeline
            </span>
            <Link to="/orders" className="text-muted-foreground hover:text-foreground">
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-2xl font-bold tabular-nums text-foreground">
              {formatCurrency(totalRevenue, state.settings.currency)}
            </span>
            <span className="px-1.5 py-0.5 rounded-[4px] bg-status-info-bg text-status-info-fg text-[11px] font-semibold tabular-nums">
              {scopedOrders.length} orders
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {scopedOrders.filter((o) => o.status === 'Pending' || o.status === 'Processing').length}{' '}
            awaiting dispatch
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
              {scopedTransfers.filter((t) => t.status !== 'Completed').length +
                state.purchaseOrders.filter((p) => p.status !== 'Received').length}
            </span>
            <span className="px-1.5 py-0.5 rounded-[4px] bg-status-warning-bg text-status-warning-fg text-[11px] font-semibold tabular-nums">
              {scopedTransfers.filter((t) => t.status === 'Discrepancy').length} discrepancy
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {scopedTransfers.filter((t) => t.status === 'In Transit').length} in transit ·{' '}
            {state.purchaseOrders.filter((p) => p.status !== 'Received').length} inbound POs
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
              {scopedTasks.filter((t) => t.status === 'Overdue').length} overdue
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {completedTasks} of {scopedTasks.length} operational tasks closed
          </p>
        </article>
      </section>

      {/* Mid Analytics Row: Throughput Heatmap + Stock Status Donut */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <article className="lg:col-span-7 bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Branch Dispatch & Reception Cadence
              </h3>
              <p className="text-xs text-muted-foreground">
                Combined outbound orders, inter-branch manifests, and dock receptions
              </p>
            </div>
            <div className="inline-flex rounded-[4px] border border-border bg-surface-subtle p-0.5">
              {(['Q4', 'YTD'] as const).map((period) => (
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
              {heatmapPeriod === 'Q4' ? '+18.4%' : '+31.2%'}
            </span>
            <span className="text-xs text-muted-foreground">
              fulfillment throughput vs. prior {heatmapPeriod === 'Q4' ? 'quarter' : 'year'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-1">
            {HEATMAP_MONTHS.map((month) => (
              <div key={month.name} className="flex flex-col gap-2">
                <span className="text-xs font-medium text-foreground">{month.name}</span>
                <div className="flex flex-col gap-1.5">
                  {month.weeks.map((week, wIdx) => (
                    <div key={wIdx} className="grid grid-cols-7 gap-1.5">
                      {week.map((intensity, dIdx) => (
                        <div
                          key={dIdx}
                          title={`${month.name} W${wIdx + 1} ${HEATMAP_DAY_LABELS[dIdx]}: ${intensity * 12} movements`}
                          className={cn(
                            'aspect-square rounded-[3px] border border-transparent transition-transform hover:scale-105',
                            intensity === 0 && 'bg-surface-elevated',
                            intensity === 1 && 'bg-primary/25',
                            intensity === 2 && 'bg-primary/45',
                            intensity === 3 && 'bg-primary/75',
                            intensity >= 4 && 'bg-primary',
                          )}
                        />
                      ))}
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
              {valuation.branchBreakdown.slice(0, 4).map(({ branch, sharePct, value }) => (
                <div key={branch.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground truncate flex items-center gap-1.5">
                      <Building2 className="size-3 text-muted-foreground shrink-0" />
                      {branch.id}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {formatCurrency(value, state.settings.currency)} ({sharePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-[2px] bg-surface-elevated overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-[2px]"
                      style={{ width: `${Math.min(100, Math.max(4, sharePct))}%` }}
                    />
                  </div>
                </div>
              ))}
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
                All operational tasks in this branch scope are completed.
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
                        {task.id} · {task.branchId} · Due {task.dueDate}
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
                      onClick={() =>
                        dispatch({
                          type: 'UPDATE_TASK',
                          taskId: task.id,
                          patch: { status: 'Completed', progress: 100 },
                        })
                      }
                    >
                      Mark Done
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
            {state.auditLog.slice(0, 5).map((entry) => (
              <div key={entry.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground truncate">
                    {entry.summary}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-[3px] bg-surface-elevated border border-border font-mono text-[10px] text-muted-foreground shrink-0">
                    {entry.entityId}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    {entry.actor} · {entry.branchId}
                  </span>
                  <span className="font-mono tabular-nums">{entry.timestamp}</span>
                </div>
              </div>
            ))}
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
              const hasEvent = state.events.some((e) => e.date === day.iso);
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
            {upcomingEvents.map((evt) => (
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
                  <p className="text-[11px] text-muted-foreground truncate">
                    {evt.ownerName} · {evt.branchId}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-[11px] text-foreground tabular-nums">{evt.date}</p>
                  <p className="font-mono text-[10px] text-muted-foreground tabular-nums">
                    {evt.timeRange}
                  </p>
                </div>
              </Link>
            ))}
          </div>

          <div className="pt-1 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Truck className="size-3.5" />
              Next inbound: PO-8841 (Dock A)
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
