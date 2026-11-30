import {createFileRoute, Link} from '@tanstack/react-router';
import {ArrowLeft, ArrowRight, CheckCircle2} from 'lucide-react';
import {OptimizedImage} from '@/components/OptimizedImage';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import {SEED_BLOG_POSTS, SEED_SITE_SETTINGS} from '@/sanity/seed';
import {getBlogPostPageFn} from '@/server/cms.functions';

export const Route = createFileRoute('/blogs/$slug')({
  loader: ({params}) => getBlogPostPageFn({data: {slug: params.slug}}),
  head: ({loaderData, params}) => {
    const post = loaderData?.post;
    const title = post?.seoTitle || (post ? `${post.title} — Scace Blog` : 'Article — Scace Blog');
    const description =
      post?.seoDescription ||
      post?.excerpt ||
      'Operational engineering and retail workflows from Scace Operations Cloud.';
    return buildRouteHead({
      title,
      description,
      path: `/blogs/${params.slug}`,
      ogType: 'article',
      jsonLd: post
        ? {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: post.title,
            description,
            datePublished: post.publishedAt,
            author: {
              '@type': 'Person',
              name: post.authorName,
            },
            publisher: {
              '@type': 'Organization',
              name: 'Scace Operations Cloud',
            },
          }
        : undefined,
    });
  },
  component: BlogPostDetailPage,
});

function formatArticleDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return parsed.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function BlogPostDetailPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const post = loaderData?.post ?? null;
  const relatedPosts = Array.isArray(loaderData?.relatedPosts)
    ? loaderData.relatedPosts
    : SEED_BLOG_POSTS.slice(0, 2);

  if (!post) {
    return (
      <SiteLayout settings={settings}>
        <section className="bg-brand-surface-sage hero-grid flex flex-1 items-center justify-center px-4 py-16 sm:px-8">
          <div className="bg-brand-surface border-brand-border flex w-full max-w-lg flex-col items-center gap-4 rounded-lg border p-8 text-center">
            <span className="text-mono-sm text-brand-forest font-mono uppercase">
              ARTICLE NOT FOUND
            </span>
            <h1 className="font-headline text-headline-md text-brand-ink">
              We couldn&apos;t find that Scace article
            </h1>
            <p className="font-body text-body-sm text-brand-ink-muted">
              It may have moved or been archived in Sanity Studio. Browse all published operations
              playbooks instead.
            </p>
            <Link
              to="/blogs"
              className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-md inline-flex items-center gap-1.5 rounded-sm px-5 py-2.5"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Blogs</span>
            </Link>
          </div>
        </section>
      </SiteLayout>
    );
  }

  const takeaways = Array.isArray(post.keyTakeaways) ? post.keyTakeaways : [];
  const sections = Array.isArray(post.sections) ? post.sections : [];

  return (
    <SiteLayout settings={settings} fullFooter>
      {/* Article Header */}
      <section className="bg-brand-surface-sage hero-grid border-brand-border border-b px-4 py-10 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[820px] flex-col gap-5">
          <Link
            to="/blogs"
            className="font-label text-label-md text-brand-forest inline-flex items-center gap-1.5 self-start hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>All Operations Playbooks</span>
          </Link>

          <div className="text-mono-sm text-brand-forest flex flex-wrap items-center gap-2 font-mono uppercase tabular-nums">
            <span>{post.category}</span>
            <span aria-hidden="true">·</span>
            <span className="text-brand-ink-muted">{formatArticleDate(post.publishedAt)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-brand-ink-muted">{post.readTime}</span>
          </div>

          <h1 className="font-headline text-headline-lg sm:text-display-lg text-brand-ink text-balance">
            {post.title}
          </h1>

          <p className="font-body text-body-md text-brand-ink-muted text-pretty">{post.excerpt}</p>

          <div className="flex items-center gap-3 pt-1">
            <OptimizedImage
              media={post.authorMedia}
              width={80}
              height={80}
              className="border-brand-border h-10 w-10 rounded-full border object-cover"
              fallbackClassName="h-10 w-10 rounded-full border border-brand-border text-label-sm"
            />
            <div>
              <p className="font-title text-title-md text-brand-ink">{post.authorName}</p>
              <p className="font-body text-body-sm text-brand-ink-muted">{post.authorRole}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Article Body */}
      <article className="bg-brand-surface px-4 py-10 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto flex max-w-[820px] flex-col gap-8">
          <div className="border-brand-border overflow-hidden rounded-lg border">
            <OptimizedImage
              media={post.coverMedia}
              width={1200}
              height={640}
              sizes="(max-width: 860px) 100vw, 820px"
              priority
              className="h-64 w-full object-cover sm:h-88"
              fallbackClassName="h-64 w-full sm:h-88 text-headline-md"
            />
          </div>

          {takeaways.length > 0 && (
            <div className="bg-brand-surface-sage border-brand-border flex flex-col gap-3 rounded-lg border p-6">
              <span className="text-mono-sm text-brand-forest font-mono uppercase">
                KEY OPERATIONAL TAKEAWAYS
              </span>
              <ul className="flex flex-col gap-2.5">
                {takeaways.map((point) => (
                  <li
                    key={point}
                    className="font-body text-body-md text-brand-ink flex items-start gap-2.5"
                  >
                    <CheckCircle2
                      className="text-success mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col gap-8">
            {sections.map((section) => (
              <section key={section.heading} className="flex flex-col gap-3">
                <h2 className="font-headline text-headline-md text-brand-ink">{section.heading}</h2>
                {(Array.isArray(section.paragraphs) ? section.paragraphs : []).map(
                  (paragraph, index) => (
                    <p
                      key={`${section.heading}-${index}`}
                      className="font-body text-body-md text-brand-ink-muted leading-relaxed text-pretty"
                    >
                      {paragraph}
                    </p>
                  ),
                )}
              </section>
            ))}
          </div>

          {/* Related Articles */}
          {relatedPosts.length > 0 && (
            <div className="border-brand-border flex flex-col gap-5 border-t pt-8">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-headline text-headline-sm text-brand-ink">Continue Reading</h2>
                <Link
                  to="/blogs"
                  className="font-label text-label-md text-brand-forest hover:underline"
                >
                  View all articles →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {relatedPosts.map((rel) => (
                  <Link
                    key={rel.id}
                    to="/blogs/$slug"
                    params={{slug: rel.slug}}
                    className="bg-brand-surface-sage border-brand-border hover:border-brand-forest flex flex-col justify-between gap-3 rounded-lg border p-5 transition-colors"
                  >
                    <div className="flex flex-col gap-2">
                      <span className="text-mono-sm text-brand-forest font-mono uppercase">
                        {rel.category} · {rel.readTime}
                      </span>
                      <h3 className="font-headline text-headline-sm text-brand-ink">{rel.title}</h3>
                    </div>
                    <span className="font-label text-label-md text-brand-forest inline-flex items-center gap-1">
                      <span>Read playbook</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </article>
    </SiteLayout>
  );
}
