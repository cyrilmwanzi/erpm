import {describe, expect, it} from 'vitest';
import {buildWebpImageUrl, buildWebpSrcSet} from '@/sanity/image';
import {fetchBlogPostBySlug, fetchBlogPosts} from '@/sanity/queries';
import {
  SEED_BLOG_POSTS,
  SEED_COMPARISON_ROWS,
  SEED_HOME_PAGE,
  SEED_INTEGRATIONS,
  SEED_PRICING_TIERS,
  SEED_SOLUTIONS,
} from '@/sanity/seed';
import {
  buildPublicSitemapEntries,
  buildRobotsTxt,
  buildSitemapXml,
  PUBLIC_SITEMAP_ENTRIES,
} from '@/server/sitemap';

describe('Sanity WebP Image Optimization', () => {
  const sampleSanityImage = {
    _type: 'image' as const,
    asset: {
      _ref: 'image-abc123def456-1200x800-jpg',
      _type: 'reference' as const,
    },
  };

  it('generates Sanity CDN URLs forced to WebP format with quality and dimensions', () => {
    const url = buildWebpImageUrl(sampleSanityImage, {width: 800, height: 600, quality: 82});
    expect(url).toBeTruthy();
    expect(url).toContain('fm=webp');
    expect(url).toContain('q=82');
    expect(url).toContain('w=800');
    expect(url).toContain('h=600');
  });

  it('builds responsive WebP srcSet widths', () => {
    const srcSet = buildWebpSrcSet(sampleSanityImage, [400, 800]);
    expect(srcSet).toContain('fm=webp');
    expect(srcSet).toContain('400w');
    expect(srcSet).toContain('800w');
  });

  it('returns null or undefined gracefully when Sanity asset or widths are missing', () => {
    expect(buildWebpImageUrl(null)).toBeNull();
    expect(buildWebpImageUrl({})).toBeNull();
    expect(buildWebpSrcSet(sampleSanityImage, [])).toBe('');
  });
});

describe('Automated Sitemap & Robots.txt Generation', () => {
  it('generates valid XML sitemap containing all Scace public routes and blog posts', () => {
    const entries = buildPublicSitemapEntries(
      SEED_BLOG_POSTS.map((post) => ({slug: post.slug, publishedAt: post.publishedAt})),
    );
    const xml = buildSitemapXml('https://scace.io', entries, '2026-11-30');
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<loc>https://scace.io</loc>');
    expect(xml).toContain('<loc>https://scace.io/solutions</loc>');
    expect(xml).toContain('<loc>https://scace.io/integrations</loc>');
    expect(xml).toContain('<loc>https://scace.io/pricing</loc>');
    expect(xml).toContain('<loc>https://scace.io/blogs</loc>');
    expect(xml).toContain(`<loc>https://scace.io/blogs/${SEED_BLOG_POSTS[0].slug}</loc>`);
    expect(xml).toContain('<loc>https://scace.io/demo</loc>');
    expect(xml).toContain('<lastmod>2026-11-30</lastmod>');
  });

  it('includes /blogs in static PUBLIC_SITEMAP_ENTRIES', () => {
    expect(PUBLIC_SITEMAP_ENTRIES.some((entry) => entry.path === '/blogs')).toBe(true);
  });

  it('generates robots.txt disallowing studio/auth routes and linking sitemap', () => {
    const robots = buildRobotsTxt('https://scace.io');
    expect(robots).toContain('Disallow: /studio');
    expect(robots).toContain('Sitemap: https://scace.io/sitemap.xml');
  });
});

describe('Scace Seed Content & Blogs Completeness', () => {
  it('contains all 5 solution modules, 9 certified integrations, 3 pricing tiers, and comparison rows', () => {
    expect(SEED_SOLUTIONS).toHaveLength(5);
    expect(SEED_INTEGRATIONS).toHaveLength(9);
    expect(SEED_PRICING_TIERS).toHaveLength(3);
    expect(SEED_COMPARISON_ROWS).toHaveLength(4);
    expect(SEED_HOME_PAGE.stats).toHaveLength(3);
  });

  it('serves seeded blog posts and resolves individual blog articles by slug', async () => {
    const posts = await fetchBlogPosts();
    expect(posts).toHaveLength(4);

    const first = await fetchBlogPostBySlug(SEED_BLOG_POSTS[0].slug);
    expect(first?.title).toBe(SEED_BLOG_POSTS[0].title);
    expect(first?.sections.length).toBeGreaterThan(0);

    const missing = await fetchBlogPostBySlug('non-existent-slug-check');
    expect(missing).toBeNull();
  });
});
