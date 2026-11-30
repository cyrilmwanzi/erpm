import {ClientOnly, createFileRoute, Link} from '@tanstack/react-router';
import {Database, ExternalLink, Layers, ShieldCheck} from 'lucide-react';
import {lazy, Suspense} from 'react';
import {buildRouteHead} from '@/lib/seo';
import {isSanityConfigured, sanityEnv} from '@/sanity/env';
import {
  SEED_BLOG_POSTS,
  SEED_HOME_PAGE,
  SEED_INTEGRATIONS,
  SEED_PRICING_TIERS,
  SEED_SOLUTIONS,
} from '@/sanity/seed';

const StudioCanvas = lazy(async () => {
  const [{Studio}, {default: config}] = await Promise.all([
    import('sanity'),
    import('../../sanity.config'),
  ]);
  return {
    default: function EmbeddedSanityStudio() {
      return (
        <div className="h-screen w-full">
          <Studio config={config} />
        </div>
      );
    },
  };
});

export const Route = createFileRoute('/studio/$')({
  head: () =>
    buildRouteHead({
      title: 'Sanity Studio — Scace Content Management',
      description: 'Manage Scace pages, solutions, integrations, pricing, and WebP assets.',
      path: '/studio',
      noIndex: true,
    }),
  component: StudioRoutePage,
});

function StudioRoutePage() {
  const configured = isSanityConfigured();

  if (!configured) {
    return (
      <div className="bg-brand-surface-sage hero-grid flex min-h-screen flex-col">
        <header className="bg-brand-surface border-brand-border flex h-16 items-center justify-between border-b px-4 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="bg-brand-forest text-brand-lime flex h-8 w-8 items-center justify-center rounded-sm">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-headline text-headline-sm text-brand-ink">
              Scace Sanity Studio
            </span>
          </Link>
          <Link
            to="/"
            className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-md rounded-sm px-4 py-2"
          >
            View Live Site
          </Link>
        </header>

        <main className="mx-auto flex w-full max-w-[960px] flex-col gap-8 px-4 py-10 sm:px-8">
          <div className="bg-brand-surface border-brand-border flex flex-col gap-4 rounded-lg border p-6 sm:p-8">
            <div className="text-mono-sm text-brand-forest flex items-center gap-2 font-mono">
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>SANITY STUDIO · LOCAL SEED FALLBACK ACTIVE</span>
            </div>
            <h1 className="font-headline text-headline-md text-brand-ink">
              Connect your Sanity Project ID to enable live Studio editing at /studio
            </h1>
            <p className="font-body text-body-md text-brand-ink-muted">
              All Scace Sanity schemas (Site Settings, Home Page, Solution Modules, Integrations,
              Pricing Tiers, Comparison Rows, Testimonials, and Demo Leads) and WebP image builders
              are compiled and ready. Set the environment variables below to connect your Sanity
              Content Lake:
            </p>
            <div className="bg-brand-forest-deep text-brand-on-dark text-mono-sm overflow-x-auto rounded-md p-4 font-mono">
              <div>VITE_SANITY_PROJECT_ID=&quot;your_project_id&quot;</div>
              <div>VITE_SANITY_DATASET=&quot;{sanityEnv.dataset}&quot;</div>
              <div>VITE_SANITY_API_VERSION=&quot;{sanityEnv.apiVersion}&quot;</div>
              <div>SANITY_API_TOKEN=&quot;your_server_write_token&quot;</div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="https://www.sanity.io/manage"
                target="_blank"
                rel="noreferrer"
                className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-md inline-flex items-center gap-1.5 rounded-sm px-4 py-2"
              >
                <span>Open Sanity Manage</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <Link
                to="/demo"
                className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-surface-sage font-label text-label-md rounded-sm border px-4 py-2"
              >
                Test Demo Lead Flow
              </Link>
            </div>
          </div>

          {/* Registered Schema Inventory */}
          <div className="bg-brand-surface border-brand-border flex flex-col gap-4 rounded-lg border p-6 sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-sm text-brand-ink">
                Active Sanity Document Schemas &amp; Seeded Counts
              </h2>
              <span className="text-mono-sm text-success inline-flex items-center gap-1.5 font-mono">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                WebP Image CDN Ready
              </span>
            </div>
            <div className="font-body text-body-sm grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="bg-brand-surface-sage border-brand-border rounded-sm border p-4">
                <p className="font-title text-title-md text-brand-ink">homePage (Singleton)</p>
                <p className="text-brand-ink-muted mt-1">
                  {SEED_HOME_PAGE.partners.length} partners · {SEED_HOME_PAGE.stats.length} KPIs ·
                  WebP media
                </p>
              </div>
              <div className="bg-brand-surface-sage border-brand-border rounded-sm border p-4">
                <p className="font-title text-title-md text-brand-ink">solutionModule</p>
                <p className="text-brand-ink-muted mt-1">
                  {SEED_SOLUTIONS.length} seeded modules (ERP, POS, Production, Workforce, Auth)
                </p>
              </div>
              <div className="bg-brand-surface-sage border-brand-border rounded-sm border p-4">
                <p className="font-title text-title-md text-brand-ink">integrationItem</p>
                <p className="text-brand-ink-muted mt-1">
                  {SEED_INTEGRATIONS.length} certified connectors (M-Pesa, eTIMS, QuickBooks…)
                </p>
              </div>
              <div className="bg-brand-surface-sage border-brand-border rounded-sm border p-4">
                <p className="font-title text-title-md text-brand-ink">pricingTier</p>
                <p className="text-brand-ink-muted mt-1">
                  {SEED_PRICING_TIERS.length} Ksh plans (Starter, Growth, Enterprise)
                </p>
              </div>
              <div className="bg-brand-surface-sage border-brand-border rounded-sm border p-4">
                <p className="font-title text-title-md text-brand-ink">testimonial</p>
                <p className="text-brand-ink-muted mt-1">Featured quote + WebP hotspot portrait</p>
              </div>
              <div className="bg-brand-surface-sage border-brand-border rounded-sm border p-4">
                <p className="font-title text-title-md text-brand-ink">demoLead</p>
                <p className="text-brand-ink-muted mt-1">
                  Server-side lead persistence via SANITY_API_TOKEN
                </p>
              </div>
              <div className="bg-brand-surface-sage border-brand-border rounded-sm border p-4">
                <p className="font-title text-title-md text-brand-ink">blogPost</p>
                <p className="text-brand-ink-muted mt-1">
                  {SEED_BLOG_POSTS.length} seeded articles + WebP cover &amp; author portraits
                </p>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <ClientOnly
      fallback={
        <div className="bg-brand-surface-sage font-label text-label-lg text-brand-ink flex min-h-screen items-center justify-center">
          Loading Scace Sanity Studio...
        </div>
      }
    >
      <Suspense
        fallback={
          <div className="bg-brand-surface-sage font-label text-label-lg text-brand-ink flex min-h-screen items-center justify-center">
            Initializing Sanity Studio v3...
          </div>
        }
      >
        <StudioCanvas />
      </Suspense>
    </ClientOnly>
  );
}
