import {createFileRoute, Link} from '@tanstack/react-router';
import {LayoutGrid} from 'lucide-react';
import {OptimizedImage} from '@/components/OptimizedImage';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import {SEED_HOME_PAGE, SEED_SITE_SETTINGS, SEED_SOLUTIONS} from '@/sanity/seed';
import {getSolutionsPageFn} from '@/server/cms.functions';

export const Route = createFileRoute('/solutions')({
  loader: () => getSolutionsPageFn(),
  head: () =>
    buildRouteHead({
      title: 'Solutions — Scace Operations Suite',
      description:
        'Five connected modules—Vektor ERP, Scace POS, Vektor Production, Workforce Android, and Scace Auth—built on one real-time ledger.',
      path: '/solutions',
    }),
  component: SolutionsPage,
});

function SolutionsPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const modules = Array.isArray(loaderData?.modules) ? loaderData.modules : SEED_SOLUTIONS;
  const primaryModules = modules.filter((mod) => !mod.compactGroup);
  const secondaryModules = modules.filter((mod) => mod.compactGroup);

  return (
    <SiteLayout settings={settings}>
      {/* Solutions Hero */}
      <section className="bg-brand-surface-sage hero-grid border-brand-border border-b px-4 py-12 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col items-center gap-4 text-center">
          <span className="bg-brand-surface border-brand-border inline-flex items-center gap-1.5 rounded-full border px-3 py-1">
            <LayoutGrid className="text-brand-forest h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-label text-label-sm text-brand-ink uppercase">PRODUCT SUITE</span>
          </span>
          <h1 className="font-headline text-headline-lg sm:text-display-lg text-brand-ink max-w-[720px] text-balance">
            Five connected apps,{' '}
            <span className="decoration-brand-lime underline decoration-4 underline-offset-4">
              zero
            </span>{' '}
            manual syncing
          </h1>
          <p className="font-body text-body-md text-brand-ink-muted max-w-[580px] text-pretty">
            Every Scace module shares one inventory ledger, Ksh currency engine, and team
            identity—built for retail chains, bakeries, warehouses, and field teams.
          </p>
        </div>
      </section>

      {/* Module Breakdowns */}
      <section className="bg-brand-surface px-4 py-12 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col gap-8">
          {primaryModules.map((mod, index) => {
            const metricFirst = index % 2 === 1;
            const descriptionBlock = (
              <div className="flex flex-col gap-3 lg:col-span-7">
                <span className="text-mono-sm text-brand-forest font-mono">{mod.code}</span>
                <h2 className="font-headline text-headline-md text-brand-ink">{mod.title}</h2>
                <p className="font-body text-body-md text-brand-ink-muted text-pretty">
                  {mod.description}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {(Array.isArray(mod.tags) ? mod.tags : []).map((tag) => (
                    <span
                      key={tag}
                      className="bg-brand-surface border-brand-border font-label text-label-sm text-brand-ink rounded border px-2.5 py-1"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );

            const metricBlock = (
              <div
                className={`flex flex-col gap-3 rounded-md p-6 lg:col-span-5 ${
                  mod.darkAccent
                    ? 'bg-brand-forest-deep text-brand-on-dark'
                    : 'bg-brand-surface border-brand-border border'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-title text-title-md ${
                      mod.darkAccent ? 'text-brand-on-dark' : 'text-brand-ink'
                    }`}
                  >
                    {mod.metricLabel}
                  </span>
                  <span
                    className={
                      mod.darkAccent
                        ? 'bg-brand-lime text-brand-on-lime font-label text-label-sm rounded px-2 py-0.5 whitespace-nowrap'
                        : 'text-mono-sm text-success font-mono whitespace-nowrap'
                    }
                  >
                    {mod.metricBadge}
                  </span>
                </div>
                <p
                  className={`font-headline text-headline-lg tabular-nums ${
                    mod.darkAccent ? 'text-brand-on-dark' : 'text-brand-ink'
                  }`}
                >
                  {mod.metricValue}
                </p>
                <p
                  className={`text-mono-sm font-mono tabular-nums ${
                    mod.darkAccent ? 'text-brand-on-dark-muted' : 'text-brand-ink-muted'
                  }`}
                >
                  {mod.metricSubtext}
                </p>
                <Link
                  to={mod.ctaTo as '/erp'}
                  className={`font-label text-label-md mt-2 rounded-sm px-4 py-2 text-center transition-colors duration-150 ${
                    mod.darkAccent
                      ? 'bg-brand-lime text-brand-on-lime hover:bg-brand-lime-hover'
                      : 'bg-brand-forest text-brand-surface hover:bg-brand-forest-hover'
                  }`}
                >
                  {mod.ctaLabel}
                </Link>
              </div>
            );

            return (
              <div
                key={mod.id}
                id={mod.slug}
                className="bg-brand-surface-sage border-brand-border grid grid-cols-1 items-center gap-8 rounded-lg border p-6 sm:p-8 lg:grid-cols-12"
              >
                {metricFirst ? (
                  <>
                    <div className="order-2 lg:order-1 lg:col-span-5">{metricBlock}</div>
                    <div className="order-1 lg:order-2 lg:col-span-7">{descriptionBlock}</div>
                  </>
                ) : (
                  <>
                    {descriptionBlock}
                    {metricBlock}
                  </>
                )}
              </div>
            );
          })}

          {/* 4. Workforce Android + 5. Scace Auth */}
          {secondaryModules.length > 0 && (
            <div id="workforce" className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {secondaryModules.map((mod, idx) => (
                <div
                  key={mod.id}
                  id={mod.slug}
                  className="bg-brand-surface-sage border-brand-border flex flex-col justify-between gap-5 rounded-lg border p-6 sm:p-8"
                >
                  <div className="flex flex-col gap-2">
                    <span className="text-mono-sm text-brand-forest font-mono">{mod.code}</span>
                    <h3 className="font-headline text-headline-md text-brand-ink">{mod.title}</h3>
                    <p className="font-body text-body-sm text-brand-ink-muted text-pretty">
                      {mod.description}
                    </p>
                  </div>
                  <Link
                    to={mod.ctaTo as '/workforce'}
                    className={`font-label text-label-md rounded-sm px-4 py-2.5 text-center transition-colors duration-150 ${
                      idx === 0
                        ? 'bg-brand-forest text-brand-surface hover:bg-brand-forest-hover'
                        : 'border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-surface-muted border'
                    }`}
                  >
                    {mod.ctaLabel}
                  </Link>
                </div>
              ))}
            </div>
          )}

          {/* Field Operations Showcase Strip */}
          <div className="bg-brand-surface-sage border-brand-border grid grid-cols-1 items-stretch overflow-hidden rounded-lg border lg:grid-cols-12">
            <div className="flex flex-col justify-center gap-3 p-6 sm:p-8 lg:col-span-6">
              <span className="text-mono-sm text-brand-forest font-mono">
                IN THE FIELD · EAST AFRICA
              </span>
              <h2 className="font-headline text-headline-md text-brand-ink">
                Built for real counters, ovens, and regional depots
              </h2>
              <p className="font-body text-body-sm text-brand-ink-muted text-pretty">
                Whether managing morning bakehouse batches or peak-hour M-Pesa queues in Westlands,
                Scace keeps stock counts, fiscal receipts, and shift handoffs aligned across every
                branch.
              </p>
              <div className="pt-2">
                <Link
                  to="/demo"
                  className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-md inline-block rounded-sm px-5 py-2.5"
                >
                  Book a Storefront Walkthrough
                </Link>
              </div>
            </div>
            <div className="min-h-[240px] lg:col-span-6">
              <OptimizedImage
                media={SEED_HOME_PAGE.showcaseMedia}
                width={960}
                height={540}
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="h-full w-full object-cover"
                fallbackClassName="w-full h-full min-h-[240px] text-headline-md"
              />
            </div>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
