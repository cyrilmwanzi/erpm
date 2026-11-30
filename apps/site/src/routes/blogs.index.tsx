import {createFileRoute, Link} from '@tanstack/react-router';
import {ArrowRight, BookOpen, Search} from 'lucide-react';
import {useMemo, useState} from 'react';
import {OptimizedImage} from '@/components/OptimizedImage';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import {SEED_BLOG_POSTS, SEED_SITE_SETTINGS} from '@/sanity/seed';
import {getBlogsPageFn} from '@/server/cms.functions';

export const Route = createFileRoute('/blogs/')({
  loader: () => getBlogsPageFn(),
  head: () =>
    buildRouteHead({
      title: 'Blogs & Operations Playbooks — Scace',
      description:
        'Field playbooks on M-Pesa Daraja reconciliation, KRA eTIMS compliance, multi-branch ERP transfers, bakery BOMs, and Android workforce operations.',
      path: '/blogs',
    }),
  component: BlogsIndexPage,
});

const BLOG_CATEGORIES = [
  'All',
  'Inventory & ERP',
  'POS & M-Pesa',
  'Production',
  'Workforce',
] as const;

function formatPublishedDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function BlogsIndexPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const posts = Array.isArray(loaderData?.posts) ? loaderData.posts : SEED_BLOG_POSTS;

  const [selectedCategory, setSelectedCategory] = useState<(typeof BLOG_CATEGORIES)[number]>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      const matchesCat = selectedCategory === 'All' || post.category === selectedCategory;
      const matchesQuery =
        !q ||
        post.title.toLowerCase().includes(q) ||
        post.excerpt.toLowerCase().includes(q) ||
        post.authorName.toLowerCase().includes(q) ||
        post.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [posts, searchQuery, selectedCategory]);

  const leadPost = useMemo(() => {
    if (selectedCategory !== 'All' || searchQuery.trim().length > 0) {
      return null;
    }
    return posts.find((item) => item.featured) ?? posts[0] ?? null;
  }, [posts, searchQuery, selectedCategory]);

  const gridPosts = useMemo(() => {
    if (!leadPost) {
      return filteredPosts;
    }
    return filteredPosts.filter((item) => item.slug !== leadPost.slug);
  }, [filteredPosts, leadPost]);

  return (
    <SiteLayout settings={settings} fullFooter>
      {/* Editorial Hero */}
      <section className="bg-brand-surface-sage hero-grid border-brand-border border-b px-4 py-12 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col items-center gap-4 text-center">
          <div className="text-mono-sm text-brand-forest inline-flex items-center gap-2 font-mono uppercase">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>SCACE JOURNAL · OPERATIONS &amp; ENGINEERING</span>
          </div>
          <h1 className="font-headline text-headline-lg sm:text-display-lg text-brand-ink max-w-[720px] text-balance">
            Field playbooks for{' '}
            <span className="decoration-brand-lime underline decoration-4 underline-offset-4">
              modern
            </span>{' '}
            multi-branch teams
          </h1>
          <p className="font-body text-body-md text-brand-ink-muted max-w-[580px] text-pretty">
            Practical guides from East African retail operators and Scace engineers on M-Pesa
            reconciliation, eTIMS tax signing, recipe BOMs, and Android floor workflows.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <section className="bg-brand-surface px-4 py-12 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[1060px] flex-col gap-10">
          {/* Interactive Controls */}
          <div className="border-brand-border flex flex-col justify-between gap-4 border-b pb-6 md:flex-row md:items-center">
            <div className="flex flex-wrap items-center gap-2">
              {BLOG_CATEGORIES.map((category) => {
                const isSelected = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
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

            <div className="relative w-full md:w-72">
              <Search
                className="text-brand-ink-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search playbooks..."
                aria-label="Search blog articles"
                className="border-brand-border bg-brand-surface font-body text-body-sm text-brand-ink focus:border-brand-forest w-full rounded-sm border py-2 pr-3.5 pl-9 focus:ring-0"
              />
            </div>
          </div>

          {/* Featured Lead Article */}
          {leadPost && (
            <article className="bg-brand-surface-sage border-brand-border grid grid-cols-1 items-stretch overflow-hidden rounded-lg border lg:grid-cols-12">
              <div className="min-h-[240px] lg:col-span-6">
                <OptimizedImage
                  media={leadPost.coverMedia}
                  width={960}
                  height={560}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  priority
                  className="h-full w-full object-cover"
                  fallbackClassName="h-full min-h-[240px] w-full text-headline-md"
                />
              </div>
              <div className="flex flex-col justify-between gap-5 p-6 sm:p-8 lg:col-span-6">
                <div className="flex flex-col gap-3">
                  <div className="text-mono-sm text-brand-forest flex flex-wrap items-center gap-2 font-mono uppercase tabular-nums">
                    <span>FEATURED</span>
                    <span aria-hidden="true">·</span>
                    <span>{leadPost.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-brand-ink-muted">
                      {formatPublishedDate(leadPost.publishedAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-brand-ink-muted">{leadPost.readTime}</span>
                  </div>
                  <h2 className="font-headline text-headline-md sm:text-headline-lg text-brand-ink text-balance">
                    <Link
                      to="/blogs/$slug"
                      params={{slug: leadPost.slug}}
                      className="hover:text-brand-forest transition-colors"
                    >
                      {leadPost.title}
                    </Link>
                  </h2>
                  <p className="font-body text-body-md text-brand-ink-muted text-pretty">
                    {leadPost.excerpt}
                  </p>
                </div>

                <div className="border-brand-border flex flex-wrap items-center justify-between gap-4 border-t pt-4">
                  <div className="flex items-center gap-3">
                    <OptimizedImage
                      media={leadPost.authorMedia}
                      width={72}
                      height={72}
                      className="border-brand-border h-9 w-9 rounded-full border object-cover"
                      fallbackClassName="h-9 w-9 rounded-full border border-brand-border text-label-sm"
                    />
                    <div>
                      <p className="font-title text-title-md text-brand-ink">
                        {leadPost.authorName}
                      </p>
                      <p className="font-body text-body-sm text-brand-ink-muted">
                        {leadPost.authorRole}
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/blogs/$slug"
                    params={{slug: leadPost.slug}}
                    className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-md inline-flex items-center gap-1.5 rounded-sm px-4 py-2 whitespace-nowrap transition-colors"
                  >
                    <span>Read Article</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          )}

          {/* Article Grid or Empty State */}
          {filteredPosts.length === 0 ? (
            <div className="bg-brand-surface-sage border-brand-border flex flex-col items-center gap-3 rounded-lg border p-10 text-center">
              <p className="font-title text-title-md text-brand-ink">
                No articles matched your current filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSearchQuery('');
                }}
                className="bg-brand-forest text-brand-surface font-label text-label-md rounded-sm px-4 py-2"
              >
                Reset Blog Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {gridPosts.map((post) => (
                <article
                  key={post.id}
                  className="bg-brand-surface-sage border-brand-border flex flex-col justify-between overflow-hidden rounded-lg border"
                >
                  <div>
                    <Link to="/blogs/$slug" params={{slug: post.slug}} className="block">
                      <OptimizedImage
                        media={post.coverMedia}
                        width={640}
                        height={360}
                        sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="border-brand-border h-44 w-full border-b object-cover"
                        fallbackClassName="h-44 w-full border-b border-brand-border text-headline-sm"
                      />
                    </Link>
                    <div className="flex flex-col gap-2.5 p-6">
                      <div className="text-mono-sm text-brand-forest flex flex-wrap items-center gap-1.5 font-mono uppercase tabular-nums">
                        <span>{post.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-brand-ink-muted">{post.readTime}</span>
                      </div>
                      <h3 className="font-headline text-headline-sm text-brand-ink text-balance">
                        <Link
                          to="/blogs/$slug"
                          params={{slug: post.slug}}
                          className="hover:text-brand-forest transition-colors"
                        >
                          {post.title}
                        </Link>
                      </h3>
                      <p className="font-body text-body-sm text-brand-ink-muted text-pretty">
                        {post.excerpt}
                      </p>
                    </div>
                  </div>

                  <div className="border-brand-border flex items-center justify-between gap-3 border-t px-6 py-4">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <OptimizedImage
                        media={post.authorMedia}
                        width={56}
                        height={56}
                        className="border-brand-border h-7 w-7 shrink-0 rounded-full border object-cover"
                        fallbackClassName="h-7 w-7 shrink-0 rounded-full border border-brand-border text-[10px]"
                      />
                      <div className="min-w-0">
                        <p className="font-label text-label-md text-brand-ink truncate">
                          {post.authorName}
                        </p>
                        <p className="text-mono-sm text-brand-ink-muted font-mono tabular-nums">
                          {formatPublishedDate(post.publishedAt)}
                        </p>
                      </div>
                    </div>
                    <Link
                      to="/blogs/$slug"
                      params={{slug: post.slug}}
                      className="font-label text-label-md text-brand-forest inline-flex shrink-0 items-center gap-1 whitespace-nowrap hover:underline"
                    >
                      <span>Read</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Editorial Bottom CTA */}
          <div className="bg-brand-forest-deep text-brand-on-dark flex flex-col items-start justify-between gap-6 rounded-xl p-6 sm:p-8 md:flex-row md:items-center">
            <div className="flex flex-col gap-1.5">
              <span className="text-mono-sm text-brand-lime font-mono uppercase">
                SANITY CMS + LIVE WALKTHROUGH
              </span>
              <h2 className="font-headline text-headline-md text-brand-on-dark text-balance">
                Want to see these workflows running across your branches?
              </h2>
              <p className="font-body text-body-sm text-brand-on-dark-muted max-w-[540px]">
                Book a 25-minute technical walkthrough or publish new articles directly from Scace
                Sanity Studio.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Link
                to="/demo"
                className="bg-brand-lime text-brand-on-lime hover:bg-brand-lime-hover font-label text-label-md rounded-sm px-5 py-2.5 whitespace-nowrap transition-colors"
              >
                Schedule Live Demo
              </Link>
              <Link
                to="/solutions"
                className="border-brand-border-dark bg-brand-forest-surface text-brand-on-dark hover:bg-brand-forest font-label text-label-md rounded-sm border px-5 py-2.5 whitespace-nowrap transition-colors"
              >
                Explore Suite
              </Link>
            </div>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
