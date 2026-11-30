import {createFileRoute, Link} from '@tanstack/react-router';
import {ArrowRight, LayoutGrid, Network, Quote, Send, Zap} from 'lucide-react';
import {useState} from 'react';
import {OptimizedImage} from '@/components/OptimizedImage';
import {IntegrationIcon} from '@/components/ScaceIcon';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead, SCACE_ORGANIZATION_JSONLD} from '@/lib/seo';
import {HOME_INTEGRATION_TILES, SEED_HOME_PAGE, SEED_SITE_SETTINGS} from '@/sanity/seed';
import {getHomePageFn} from '@/server/cms.functions';

export const Route = createFileRoute('/')({
  loader: () => getHomePageFn(),
  head: ({loaderData}) =>
    buildRouteHead({
      title:
        loaderData?.settings.defaultSeoTitle ?? 'Scace — One Platform to Run Your Business & Team',
      description:
        loaderData?.settings.defaultSeoDescription ??
        'Unify multi-branch inventory, M-Pesa POS, recipe-driven manufacturing, and Android shift rosters in one real-time platform.',
      path: '/',
      jsonLd: SCACE_ORGANIZATION_JSONLD,
    }),
  component: HomePage,
});

function HomePage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const home = loaderData?.home ?? SEED_HOME_PAGE;

  const defaultSelectedMonth =
    home.erpMonthlyRevenue.find((item) => item.highlighted)?.month ??
    home.erpMonthlyRevenue[4]?.month ??
    'Jul';
  const [selectedMonth, setSelectedMonth] = useState(defaultSelectedMonth);
  const [channelState, setChannelState] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(home.posChannels.map((ch) => [ch.id, ch.enabled])),
  );

  const activePoint =
    home.erpMonthlyRevenue.find((item) => item.month === selectedMonth) ??
    home.erpMonthlyRevenue[0];
  const maxAmount = Math.max(...home.erpMonthlyRevenue.map((item) => item.amountKsh), 1);

  return (
    <SiteLayout settings={settings} fullFooter>
      {/* Hero Section */}
      <section className="bg-brand-surface-sage hero-grid border-brand-border border-b px-4 pt-12 pb-10 sm:px-8 sm:pt-16 sm:pb-12 lg:px-12">
        <div className="relative mx-auto flex max-w-[1060px] flex-col items-center text-center">
          {/* Floating Team Avatars (Desktop) */}
          {home.avatars.map((avatar) => (
            <div
              key={avatar.id}
              className={`absolute hidden items-center gap-1.5 lg:flex ${avatar.positionClass}`}
            >
              {avatar.arrowDirection === 'right' && (
                <Send className="text-brand-forest h-3.5 w-3.5 -rotate-90" aria-hidden="true" />
              )}
              {avatar.isMonogramOnly ? (
                <div className="bg-brand-forest text-brand-lime border-brand-surface font-headline text-label-lg flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-sm">
                  {avatar.initials}
                </div>
              ) : (
                <OptimizedImage
                  media={avatar.media}
                  width={96}
                  height={96}
                  priority
                  className="border-brand-surface h-12 w-12 rounded-full border-2 object-cover shadow-sm"
                  fallbackClassName="w-12 h-12 rounded-full border-2 border-brand-surface shadow-sm text-label-md"
                />
              )}
              {avatar.arrowDirection === 'left' && (
                <Send className="text-brand-forest h-3.5 w-3.5 -rotate-12" aria-hidden="true" />
              )}
            </div>
          ))}

          <span className="bg-brand-surface border-brand-border mb-5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1">
            <Zap className="text-brand-forest h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-label text-label-sm text-brand-ink uppercase">
              {home.heroEyebrow}
            </span>
          </span>

          <h1 className="font-headline text-headline-lg sm:text-display-lg text-brand-ink max-w-[740px] text-balance">
            {home.heroHeadlinePrefix}{' '}
            <span className="decoration-brand-lime underline decoration-4 underline-offset-4">
              {home.heroHeadlineAccent}
            </span>{' '}
            {home.heroHeadlineSuffix}
          </h1>

          <p className="font-body text-body-md text-brand-ink-muted mt-5 max-w-[600px] text-pretty">
            {home.heroDescription}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={home.primaryCtaTo as '/signup'}
              className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-lg rounded-sm px-6 py-3 whitespace-nowrap transition-colors duration-150"
            >
              {home.primaryCtaLabel}
            </Link>
            <Link
              to={home.secondaryCtaTo as '/demo'}
              className="bg-brand-surface border-brand-border text-brand-ink hover:bg-brand-surface-muted font-label text-label-lg rounded-sm border px-6 py-3 whitespace-nowrap transition-colors duration-150"
            >
              {home.secondaryCtaLabel}
            </Link>
          </div>

          {/* Partner Strip */}
          <div className="border-brand-border/70 mt-10 flex w-full flex-col items-start justify-between gap-6 border-t pt-10 sm:mt-12 sm:pt-14 md:flex-row md:items-center">
            <span className="font-body text-body-sm text-brand-ink-muted text-left whitespace-pre-line">
              {home.partnerCaption}
            </span>
            <div className="text-brand-ink-muted flex flex-wrap items-center gap-x-8 gap-y-3">
              {home.partners.map((partner) => (
                <span key={partner} className="font-headline text-title-md tracking-tight">
                  {partner}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features Bento Section */}
      <section className="bg-brand-surface px-4 py-12 sm:px-8 sm:py-16 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col gap-10">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="bg-brand-surface-sage border-brand-border inline-flex items-center gap-1.5 rounded-full border px-3 py-1">
              <LayoutGrid className="text-brand-forest h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-label text-label-sm text-brand-ink uppercase">
                {home.suiteEyebrow}
              </span>
            </span>
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-brand-ink max-w-[580px] text-balance">
              {home.suiteHeadline}
            </h2>
            <p className="font-body text-body-md text-brand-ink-muted max-w-[580px] text-pretty">
              {home.suiteDescription}
            </p>
          </div>

          {/* Top Full-Width Bento Card: Dynamic ERP Dashboard */}
          <div className="bg-brand-surface-sage border-brand-border grid grid-cols-1 items-center gap-8 rounded-lg border p-6 sm:p-8 lg:grid-cols-12">
            <div className="flex flex-col items-start gap-4 lg:col-span-5">
              <h3 className="font-headline text-headline-md text-brand-ink">{home.erpCardTitle}</h3>
              <p className="font-body text-body-md text-brand-ink-muted text-pretty">
                {home.erpCardDescription}
              </p>
              <Link
                to="/erp"
                className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-md mt-2 rounded-sm px-5 py-2.5 whitespace-nowrap transition-colors duration-150"
              >
                Explore Vektor ERP
              </Link>
            </div>

            <div className="bg-brand-surface border-brand-border flex flex-col gap-4 rounded-md border p-5 sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="font-title text-title-md text-brand-ink">
                    {home.erpBranchLabel}
                  </span>
                  <span className="bg-success-container text-on-success-container text-label-sm rounded px-2 py-0.5 font-mono tabular-nums">
                    {home.erpGrowthBadge}
                  </span>
                </div>
                <div className="flex -space-x-2">
                  {home.avatars.slice(0, 3).map((person) => (
                    <OptimizedImage
                      key={person.id}
                      media={person.media}
                      width={56}
                      height={56}
                      className="border-brand-surface h-7 w-7 rounded-full border object-cover"
                      fallbackClassName="w-7 h-7 rounded-full border border-brand-surface text-[10px]"
                    />
                  ))}
                </div>
              </div>

              {/* Interactive Bar Chart Preview */}
              <div className="border-brand-border/60 flex flex-col gap-2 border-t pt-3">
                <div className="flex h-40 items-end justify-between gap-2 sm:gap-3">
                  {home.erpMonthlyRevenue.map((point) => {
                    const heightPct = Math.max(24, Math.round((point.amountKsh / maxAmount) * 100));
                    const isActive = point.month === selectedMonth;
                    return (
                      <button
                        key={point.month}
                        type="button"
                        onClick={() => setSelectedMonth(point.month)}
                        aria-label={`Inspect ${point.month}: ${point.label}`}
                        aria-pressed={isActive}
                        style={{height: `${heightPct}%`}}
                        className={`flex-1 rounded-t-sm transition-colors duration-150 ${
                          isActive
                            ? 'bg-brand-forest'
                            : 'bg-brand-surface-muted hover:bg-brand-border'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="text-label-sm text-brand-ink-muted flex items-center justify-between gap-1 px-0.5 font-mono tabular-nums">
                  {home.erpMonthlyRevenue.map((point) => {
                    const isActive = point.month === selectedMonth;
                    return (
                      <span
                        key={point.month}
                        className={
                          isActive ? 'text-brand-forest font-semibold whitespace-nowrap' : ''
                        }
                      >
                        {isActive ? `${point.month} (${point.label})` : point.month}
                      </span>
                    );
                  })}
                </div>
                {activePoint && (
                  <div className="text-mono-sm text-brand-ink-muted border-brand-border/50 flex items-center justify-between border-t pt-2 font-mono tabular-nums">
                    <span>Selected: {activePoint.month} Ledger</span>
                    <span className="text-brand-forest font-semibold">
                      {activePoint.label} · {activePoint.branchesActive} Branches
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom 2-Column Bento Cards */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left Card: Scace POS & Smart Notifications */}
            <div className="bg-brand-surface-sage border-brand-border flex flex-col justify-between gap-6 rounded-lg border p-6 sm:p-8">
              <div className="flex flex-col gap-2 text-center">
                <h3 className="font-headline text-headline-md text-brand-ink">
                  {home.posCardTitle}
                </h3>
                <p className="font-body text-body-sm text-brand-ink-muted text-pretty">
                  {home.posCardDescription}
                </p>
              </div>
              <div className="bg-brand-surface border-brand-border flex flex-col gap-3 rounded-md border p-5">
                <div className="border-brand-border flex items-center justify-between border-b pb-2">
                  <span className="font-title text-title-md text-brand-ink">
                    POS &amp; Alert Channels
                  </span>
                  <Link
                    to="/pos"
                    className="font-label text-label-sm bg-brand-surface-sage border-brand-border text-brand-ink hover:bg-brand-surface-muted rounded border px-2.5 py-1 whitespace-nowrap"
                  >
                    Open POS
                  </Link>
                </div>
                {home.posChannels.map((channel) => {
                  const isOn = Boolean(channelState[channel.id]);
                  return (
                    <div key={channel.id} className="flex items-center justify-between gap-3 py-1">
                      <span className="font-body text-body-sm text-brand-ink">{channel.label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isOn}
                        aria-label={`Toggle ${channel.label}`}
                        onClick={() =>
                          setChannelState((prev) => ({
                            ...prev,
                            [channel.id]: !prev[channel.id],
                          }))
                        }
                        className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 ${
                          isOn
                            ? 'bg-brand-forest justify-end'
                            : 'bg-brand-surface-muted justify-start'
                        }`}
                      >
                        <span className="bg-brand-surface h-4 w-4 rounded-full shadow-xs" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Card: Workforce Android & Production */}
            <div className="bg-brand-surface-sage border-brand-border flex flex-col justify-between gap-6 rounded-lg border p-6 sm:p-8">
              <div className="flex flex-col gap-2 text-center">
                <h3 className="font-headline text-headline-md text-brand-ink">
                  {home.workforceCardTitle}
                </h3>
                <p className="font-body text-body-sm text-brand-ink-muted text-pretty">
                  {home.workforceCardDescription}
                </p>
              </div>
              <div className="bg-brand-surface border-brand-border flex flex-col gap-3 rounded-md border p-5">
                <div className="border-brand-border flex items-center justify-between border-b pb-2">
                  <span className="font-title text-title-md text-brand-ink">
                    Floor &amp; Shift Activity
                  </span>
                  <Link
                    to="/production"
                    className="font-label text-label-sm bg-brand-surface-sage border-brand-border text-brand-ink hover:bg-brand-surface-muted rounded border px-2.5 py-1 whitespace-nowrap"
                  >
                    View Floor
                  </Link>
                </div>
                {home.floorFeed.map((item) => (
                  <div
                    key={item.id}
                    className="bg-brand-surface-sage border-brand-border flex items-start gap-3 rounded border p-3"
                  >
                    <OptimizedImage
                      media={item.media}
                      width={56}
                      height={56}
                      className="h-7 w-7 shrink-0 rounded-full object-cover"
                      fallbackClassName="w-7 h-7 rounded-full shrink-0 text-[10px]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-label text-label-md text-brand-ink truncate">
                          {item.authorName}
                        </p>
                        <span className="text-mono-sm text-brand-ink-muted shrink-0 font-mono tabular-nums">
                          {item.timestamp}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-brand-ink-muted">{item.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Forest Green Integrations Section */}
      <section className="px-4 py-6 sm:px-8 lg:px-12">
        <div className="bg-brand-forest-deep text-brand-on-dark mx-auto flex max-w-[1060px] flex-col items-center gap-8 rounded-xl px-6 py-12 text-center sm:px-10 sm:py-14">
          <span className="bg-brand-forest-surface border-brand-border-dark inline-flex items-center gap-1.5 rounded-full border px-3 py-1">
            <Network className="text-brand-lime h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-label text-label-sm text-brand-on-dark uppercase">
              {home.integrationsEyebrow}
            </span>
          </span>

          <div className="flex max-w-[520px] flex-col gap-3">
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-brand-on-dark">
              {home.integrationsHeadline}
            </h2>
            <p className="font-body text-body-md text-brand-on-dark-muted text-pretty">
              {home.integrationsDescription}
            </p>
            <Link
              to="/integrations"
              className="text-brand-lime font-label text-label-md mt-2 inline-flex items-center justify-center gap-1.5 hover:underline"
            >
              <span>All Integrations</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {/* 2-Row White Integration Tiles */}
          <div className="grid w-full max-w-[820px] grid-cols-2 gap-3 pt-2 sm:grid-cols-3 sm:gap-4 md:grid-cols-6">
            {HOME_INTEGRATION_TILES.map((tile) => (
              <div
                key={tile.name}
                className="bg-brand-surface text-brand-ink flex flex-col items-center justify-center gap-1.5 rounded-md p-4"
              >
                <IntegrationIcon
                  iconKey={tile.iconKey}
                  className={`h-6 w-6 ${tile.greenIcon ? 'text-success' : 'text-brand-forest'}`}
                />
                <span className="font-label text-label-sm whitespace-nowrap">{tile.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonial + Stats Strip */}
      <section className="bg-brand-surface px-4 py-12 sm:px-8 sm:py-16 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col items-center gap-12 text-center">
          <div className="flex max-w-[740px] flex-col items-center gap-5">
            <Quote className="text-brand-forest h-8 w-8" aria-hidden="true" />
            <blockquote className="font-headline text-headline-sm sm:text-headline-md text-brand-ink text-balance">
              {home.testimonialQuote}
            </blockquote>
            <div className="flex flex-col items-center gap-1.5">
              <OptimizedImage
                media={home.testimonialMedia}
                width={80}
                height={80}
                className="border-brand-border h-10 w-10 rounded-full border object-cover"
                fallbackClassName="w-10 h-10 rounded-full border border-brand-border text-label-sm"
              />
              <p className="font-title text-title-md text-brand-ink">{home.testimonialAuthor}</p>
              <p className="font-body text-body-sm text-brand-ink-muted">{home.testimonialRole}</p>
            </div>
          </div>

          <div className="bg-brand-surface-sage border-brand-border grid w-full grid-cols-1 gap-8 rounded-lg border px-6 py-8 sm:grid-cols-3 sm:px-10">
            {home.stats.map((stat) => (
              <div key={stat.label} className="flex flex-col items-center gap-1">
                <span className="font-headline text-headline-lg sm:text-display-lg text-brand-ink tabular-nums">
                  {stat.value}
                </span>
                <span className="font-body text-body-sm text-brand-ink-muted">{stat.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pre-Footer Dark CTA Banner */}
      <section className="bg-brand-forest-deep text-brand-on-dark border-brand-border-dark border-b px-4 py-12 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <h2 className="font-headline text-headline-md sm:text-headline-lg text-brand-on-dark max-w-[460px] text-balance">
            {home.preFooterHeadlinePrefix}{' '}
            <span className="decoration-brand-lime underline decoration-4 underline-offset-4">
              {home.preFooterHeadlineAccent}
            </span>{' '}
            {home.preFooterHeadlineSuffix}
          </h2>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Link
              to="/demo"
              className="bg-brand-surface text-brand-ink hover:bg-brand-surface-sage font-label text-label-lg rounded-sm px-5 py-3 whitespace-nowrap"
            >
              Get a Demo
            </Link>
            <Link
              to="/signup"
              className="bg-brand-lime text-brand-on-lime hover:bg-brand-lime-hover font-label text-label-lg rounded-sm px-5 py-3 whitespace-nowrap"
            >
              Start for Free
            </Link>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
