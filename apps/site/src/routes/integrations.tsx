import {createFileRoute} from '@tanstack/react-router';
import {Network, Search} from 'lucide-react';
import {useMemo, useState} from 'react';
import {IntegrationIcon} from '@/components/ScaceIcon';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import {SEED_INTEGRATIONS, SEED_SITE_SETTINGS} from '@/sanity/seed';
import {getIntegrationsPageFn} from '@/server/cms.functions';

export const Route = createFileRoute('/integrations')({
  loader: () => getIntegrationsPageFn(),
  head: () =>
    buildRouteHead({
      title: 'Integrations — Scace Operations Suite',
      description:
        'Connect M-Pesa Daraja, KRA eTIMS, WhatsApp Business, QuickBooks, Xero, Shopify, Airtel Money, Slack, and REST Webhooks.',
      path: '/integrations',
    }),
  component: IntegrationsPage,
});

const CATEGORIES = [
  'All',
  'Native',
  'Payments',
  'Accounting',
  'Commerce',
  'Messaging',
  'Developer',
] as const;

function IntegrationsPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const integrations = Array.isArray(loaderData?.integrations)
    ? loaderData.integrations
    : SEED_INTEGRATIONS;
  const [activeCategory, setActiveCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return integrations.filter((item) => {
      const matchesCat = activeCategory === 'All' || item.category === activeCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [activeCategory, integrations, searchTerm]);

  return (
    <SiteLayout settings={settings}>
      {/* Dark Forest Hero */}
      <section className="bg-brand-forest-deep text-brand-on-dark px-4 py-12 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col items-center gap-4 text-center">
          <span className="bg-brand-forest-surface border-brand-border-dark inline-flex items-center gap-1.5 rounded-full border px-3 py-1">
            <Network className="text-brand-lime h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-label text-label-sm text-brand-on-dark uppercase">
              INTEGRATIONS
            </span>
          </span>
          <h1 className="font-headline text-headline-lg sm:text-display-lg text-brand-on-dark max-w-[660px] text-balance">
            Connect Scace to the tools your team{' '}
            <span className="decoration-brand-lime underline decoration-4 underline-offset-4">
              already
            </span>{' '}
            relies on
          </h1>
          <p className="font-body text-body-md text-brand-on-dark-muted max-w-[560px] text-pretty">
            Native connectors for East African payments, tax compliance, accounting ledgers,
            e-commerce storefronts, and team messaging.
          </p>
        </div>
      </section>

      {/* Integration Directory */}
      <section className="bg-brand-surface px-4 py-12 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col gap-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <h2 className="font-headline text-headline-md text-brand-ink">
                Certified Connectors ({filtered.length})
              </h2>
              <span className="text-mono-sm text-brand-ink-muted font-mono">
                99.95% Webhook Delivery
              </span>
            </div>

            <div className="relative w-full md:w-72">
              <Search
                className="text-brand-ink-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search connectors..."
                aria-label="Search integrations"
                className="border-brand-border bg-brand-surface font-body text-body-sm text-brand-ink focus:border-brand-forest w-full rounded-sm border py-2 pr-3.5 pl-9 focus:ring-0"
              />
            </div>
          </div>

          {/* Interactive Category Filter */}
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((category) => {
              const isSelected = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setActiveCategory(category)}
                  className={`font-label text-label-md rounded-sm px-3.5 py-1.5 whitespace-nowrap transition-colors duration-150 ${
                    isSelected
                      ? 'bg-brand-forest text-brand-surface'
                      : 'bg-brand-surface-sage border-brand-border text-brand-ink-muted hover:text-brand-ink border'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="bg-brand-surface-sage border-brand-border flex flex-col items-center gap-3 rounded-lg border p-10 text-center">
              <p className="font-title text-title-md text-brand-ink">
                No connectors matched &ldquo;{searchTerm}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('All');
                  setSearchTerm('');
                }}
                className="bg-brand-forest text-brand-surface font-label text-label-md rounded-sm px-4 py-2"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className="bg-brand-surface-sage border-brand-border flex flex-col justify-between gap-4 rounded-lg border p-6"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="bg-brand-surface border-brand-border flex h-10 w-10 items-center justify-center rounded-sm border">
                        <IntegrationIcon
                          iconKey={item.iconKey}
                          className={`h-5 w-5 ${
                            item.iconKey === 'payments' || item.iconKey === 'chat'
                              ? 'text-success'
                              : 'text-brand-forest'
                          }`}
                        />
                      </div>
                      <span
                        className={
                          item.isNativeBadge
                            ? 'bg-success-container text-on-success-container font-label text-label-sm rounded px-2 py-0.5'
                            : 'bg-brand-surface border-brand-border font-label text-label-sm text-brand-ink rounded border px-2 py-0.5'
                        }
                      >
                        {item.badgeLabel}
                      </span>
                    </div>
                    <h3 className="font-title text-title-md text-brand-ink">{item.name}</h3>
                    <p className="font-body text-body-sm text-brand-ink-muted text-pretty">
                      {item.description}
                    </p>
                  </div>
                  <span className="text-mono-sm text-brand-ink-muted font-mono">
                    {item.syncCadence}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </SiteLayout>
  );
}
