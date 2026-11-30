import {createFileRoute, Link} from '@tanstack/react-router';
import {Banknote, CheckCircle2} from 'lucide-react';
import {useState} from 'react';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import {SEED_COMPARISON_ROWS, SEED_PRICING_TIERS, SEED_SITE_SETTINGS} from '@/sanity/seed';
import {getPricingPageFn} from '@/server/cms.functions';

export const Route = createFileRoute('/pricing')({
  loader: () => getPricingPageFn(),
  head: () =>
    buildRouteHead({
      title: 'Pricing — Scace Operations Suite',
      description:
        'Transparent Ksh plans for Starter, Growth, and Enterprise teams—including a 14-day full-suite trial with M-Pesa STK Push.',
      path: '/pricing',
    }),
  component: PricingPage,
});

function formatKsh(amount: number): string {
  return `Ksh ${amount.toLocaleString('en-KE')}`;
}

function PricingPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const tiers = Array.isArray(loaderData?.tiers) ? loaderData.tiers : SEED_PRICING_TIERS;
  const comparisonRows = Array.isArray(loaderData?.comparisonRows)
    ? loaderData.comparisonRows
    : SEED_COMPARISON_ROWS;
  const [annualBilling, setAnnualBilling] = useState(false);

  return (
    <SiteLayout settings={settings}>
      {/* Pricing Hero */}
      <section className="bg-brand-surface-sage hero-grid border-brand-border border-b px-4 py-12 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col items-center gap-4 text-center">
          <span className="bg-brand-surface border-brand-border inline-flex items-center gap-1.5 rounded-full border px-3 py-1">
            <Banknote className="text-brand-forest h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-label text-label-sm text-brand-ink uppercase">
              PRICING IN KSH
            </span>
          </span>
          <h1 className="font-headline text-headline-lg sm:text-display-lg text-brand-ink max-w-[660px] text-balance">
            Transparent plans that{' '}
            <span className="decoration-brand-lime underline decoration-4 underline-offset-4">
              scale
            </span>{' '}
            with your branches
          </h1>
          <p className="font-body text-body-md text-brand-ink-muted max-w-[540px] text-pretty">
            Every plan includes a 14-day full-suite trial with M-Pesa STK Push, Workforce Android,
            and Scace Auth MFA included.
          </p>

          {/* Billing Cadence Segmented Control */}
          <div className="bg-brand-surface border-brand-border mt-2 inline-flex items-center rounded-sm border p-1">
            <button
              type="button"
              onClick={() => setAnnualBilling(false)}
              className={`font-label text-label-md rounded-xs px-4 py-1.5 whitespace-nowrap transition-colors duration-150 ${
                !annualBilling
                  ? 'bg-brand-forest text-brand-surface'
                  : 'text-brand-ink-muted hover:text-brand-ink'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setAnnualBilling(true)}
              className={`font-label text-label-md rounded-xs px-4 py-1.5 whitespace-nowrap transition-colors duration-150 ${
                annualBilling
                  ? 'bg-brand-forest text-brand-surface'
                  : 'text-brand-ink-muted hover:text-brand-ink'
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>
        </div>
      </section>

      {/* 3-Tier Pricing Cards */}
      <section className="bg-brand-surface px-4 py-12 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col gap-12">
          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-3">
            {tiers.map((tier) => {
              const effectivePrice = annualBilling
                ? Math.round(tier.monthlyPriceKsh * 0.8)
                : tier.monthlyPriceKsh;

              return (
                <div
                  key={tier.id}
                  className={
                    tier.featured
                      ? 'bg-brand-forest-deep text-brand-on-dark border-brand-forest flex h-full flex-col justify-between gap-6 rounded-lg border p-8'
                      : 'bg-brand-surface-sage border-brand-border flex h-full flex-col justify-between gap-6 rounded-lg border p-8'
                  }
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2
                        className={`font-headline text-headline-sm ${
                          tier.featured ? 'text-brand-on-dark' : 'text-brand-ink'
                        }`}
                      >
                        {tier.name}
                      </h2>
                      {tier.badgeText && (
                        <span className="bg-brand-lime text-brand-on-lime font-label text-label-sm rounded-full px-2.5 py-0.5 whitespace-nowrap">
                          {tier.badgeText}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`font-headline text-headline-lg tabular-nums ${
                          tier.featured ? 'text-brand-on-dark' : 'text-brand-ink'
                        }`}
                      >
                        {formatKsh(effectivePrice)}
                      </span>
                      <span
                        className={`font-body text-body-sm ${
                          tier.featured ? 'text-brand-on-dark-muted' : 'text-brand-ink-muted'
                        }`}
                      >
                        / month
                      </span>
                    </div>

                    <p
                      className={`font-body text-body-sm text-pretty ${
                        tier.featured ? 'text-brand-on-dark-muted' : 'text-brand-ink-muted'
                      }`}
                    >
                      {tier.description}
                    </p>

                    <ul
                      className={`flex flex-col gap-2.5 border-t pt-3 ${
                        tier.featured ? 'border-brand-border-dark' : 'border-brand-border'
                      }`}
                    >
                      {(Array.isArray(tier.features) ? tier.features : []).map((feature) => (
                        <li
                          key={feature}
                          className={`font-body text-body-sm flex items-center gap-2 ${
                            tier.featured ? 'text-brand-on-dark' : 'text-brand-ink'
                          }`}
                        >
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${
                              tier.featured ? 'text-brand-lime' : 'text-success'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    to={tier.ctaTo as '/signup'}
                    className={
                      tier.featured
                        ? 'bg-brand-lime text-brand-on-lime hover:bg-brand-lime-hover font-label text-label-md w-full rounded-sm py-2.5 text-center transition-colors duration-150'
                        : 'border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-surface-muted font-label text-label-md w-full rounded-sm border py-2.5 text-center transition-colors duration-150'
                    }
                  >
                    {tier.ctaLabel}
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Suite Capability Matrix */}
          <div className="bg-brand-surface-sage border-brand-border overflow-hidden rounded-lg border">
            <div className="border-brand-border bg-brand-surface flex flex-wrap items-center justify-between gap-2 border-b px-6 py-5 sm:px-8">
              <h3 className="font-headline text-headline-sm text-brand-ink">
                Suite Capability Comparison
              </h3>
              <span className="text-mono-sm text-brand-ink-muted font-mono">
                Annual billing saves 20%
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-brand-border bg-brand-surface-sage border-b">
                    <th className="font-label text-label-sm text-brand-ink-muted px-6 py-3.5 uppercase sm:px-8">
                      Module &amp; Capability
                    </th>
                    <th className="font-label text-label-sm text-brand-ink-muted px-6 py-3.5 uppercase">
                      Starter
                    </th>
                    <th className="font-label text-label-sm text-brand-forest px-6 py-3.5 uppercase">
                      Growth
                    </th>
                    <th className="font-label text-label-sm text-brand-ink-muted px-6 py-3.5 uppercase">
                      Enterprise
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-brand-border bg-brand-surface font-body text-body-sm text-brand-ink divide-y">
                  {comparisonRows.map((row) => (
                    <tr key={row.id}>
                      <td className="px-6 py-3.5 font-medium sm:px-8">{row.capability}</td>
                      <td className="text-brand-ink-muted px-6 py-3.5 tabular-nums">
                        {row.starter}
                      </td>
                      <td className="text-brand-forest px-6 py-3.5 font-semibold tabular-nums">
                        {row.growth}
                      </td>
                      <td className="px-6 py-3.5 tabular-nums">{row.enterprise}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
