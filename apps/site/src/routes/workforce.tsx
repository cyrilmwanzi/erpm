import {createFileRoute, Link} from '@tanstack/react-router';
import {CheckCircle2, Clock, Smartphone, UserCheck} from 'lucide-react';
import {useState} from 'react';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import type {WorkforceShiftItem} from '@/lib/types';
import {SEED_SITE_SETTINGS, SEED_SUITE_DATA} from '@/sanity/seed';
import {getSuiteDataFn} from '@/server/cms.functions';

export const Route = createFileRoute('/workforce')({
  loader: () => getSuiteDataFn(),
  head: () =>
    buildRouteHead({
      title: 'Workforce Android — Shifts, Tasks & Branch Attendance',
      description:
        'Coordinate shift rosters, biometric clock-ins, task checklists, and supervisor swap approvals with Scace Workforce Android.',
      path: '/workforce',
    }),
  component: WorkforcePage,
});

function WorkforcePage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const initialShifts = Array.isArray(loaderData?.suite?.shifts)
    ? loaderData.suite.shifts
    : SEED_SUITE_DATA.shifts;
  const [shifts, setShifts] = useState<WorkforceShiftItem[]>(initialShifts);

  const toggleClockIn = (id: string) => {
    setShifts((prev) => prev.map((sh) => (sh.id === id ? {...sh, clockedIn: !sh.clockedIn} : sh)));
  };

  const approveSwap = (id: string) => {
    setShifts((prev) => prev.map((sh) => (sh.id === id ? {...sh, swapRequested: false} : sh)));
  };

  return (
    <SiteLayout settings={settings} mainClassName="flex-1 bg-brand-surface-sage">
      <div className="mx-auto flex max-w-[1160px] flex-col gap-8 px-4 py-8 sm:px-8 sm:py-10 lg:px-12">
        <div className="border-brand-border flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-1">
            <div className="text-mono-sm text-brand-ink-muted flex items-center gap-2 font-mono">
              <Link to="/solutions" className="hover:text-brand-forest">
                Solutions
              </Link>
              <span>/</span>
              <span className="text-brand-forest">Workforce Android</span>
            </div>
            <h1 className="font-headline text-headline-md sm:text-headline-lg text-brand-ink">
              Shift Rosters, Biometric Clock-Ins &amp; Floor Tasks
            </h1>
          </div>

          <span className="bg-brand-forest text-brand-lime font-label text-label-sm inline-flex items-center gap-1.5 self-start rounded-sm px-3 py-1.5 sm:self-auto">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Android Companion Live Sync</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {shifts.map((shift) => (
            <div
              key={shift.id}
              className="bg-brand-surface border-brand-border flex flex-col justify-between gap-4 rounded-lg border p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-headline text-headline-sm text-brand-ink">
                    {shift.staffName}
                  </h2>
                  <p className="font-body text-body-sm text-brand-ink-muted">
                    {shift.role} · {shift.branch}
                  </p>
                </div>
                <span
                  className={`font-label text-label-sm rounded px-2.5 py-0.5 whitespace-nowrap ${
                    shift.clockedIn
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-brand-surface-sage text-brand-ink-muted border-brand-border border'
                  }`}
                >
                  {shift.clockedIn ? 'Clocked In' : 'Scheduled'}
                </span>
              </div>

              <div className="bg-brand-surface-sage border-brand-border text-mono-sm grid grid-cols-2 gap-3 rounded-sm border p-3 font-mono tabular-nums">
                <div className="text-brand-ink flex items-center gap-1.5">
                  <Clock className="text-brand-forest h-3.5 w-3.5" aria-hidden="true" />
                  <span>{shift.shiftWindow}</span>
                </div>
                <div className="text-brand-ink text-right">
                  Tasks: {shift.tasksCompleted}/{shift.totalTasks}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => toggleClockIn(shift.id)}
                  className="border-brand-border bg-brand-surface hover:bg-brand-surface-sage font-label text-label-sm text-brand-ink inline-flex items-center gap-1.5 rounded-sm border px-3.5 py-2"
                >
                  <UserCheck className="text-brand-forest h-3.5 w-3.5" aria-hidden="true" />
                  <span>{shift.clockedIn ? 'Clock Out Shift' : 'Biometric Clock In'}</span>
                </button>

                {shift.swapRequested && (
                  <button
                    type="button"
                    onClick={() => approveSwap(shift.id)}
                    className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-sm inline-flex items-center gap-1.5 rounded-sm px-3.5 py-2"
                  >
                    <CheckCircle2 className="text-brand-lime h-3.5 w-3.5" aria-hidden="true" />
                    <span>Approve Shift Swap</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </SiteLayout>
  );
}
