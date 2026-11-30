export interface SitemapEntry {
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: number;
  lastmod?: string;
}

export const PUBLIC_SITEMAP_ENTRIES: SitemapEntry[] = [
  {path: '/', changefreq: 'weekly', priority: 1.0},
  {path: '/solutions', changefreq: 'weekly', priority: 0.9},
  {path: '/integrations', changefreq: 'weekly', priority: 0.85},
  {path: '/pricing', changefreq: 'weekly', priority: 0.9},
  {path: '/blogs', changefreq: 'weekly', priority: 0.85},
  {path: '/demo', changefreq: 'monthly', priority: 0.85},
  {path: '/erp', changefreq: 'weekly', priority: 0.7},
  {path: '/pos', changefreq: 'weekly', priority: 0.7},
  {path: '/production', changefreq: 'weekly', priority: 0.7},
  {path: '/workforce', changefreq: 'weekly', priority: 0.7},
];

export function buildPublicSitemapEntries(
  blogPosts: Array<{slug: string; publishedAt?: string}> = [],
): SitemapEntry[] {
  const safePosts = Array.isArray(blogPosts) ? blogPosts : [];
  const blogEntries: SitemapEntry[] = safePosts.map((post) => ({
    path: `/blogs/${post.slug}`,
    changefreq: 'monthly',
    priority: 0.75,
    lastmod: post.publishedAt,
  }));
  return [...PUBLIC_SITEMAP_ENTRIES, ...blogEntries];
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function buildSitemapXml(
  baseUrl: string,
  entries: SitemapEntry[] = PUBLIC_SITEMAP_ENTRIES,
  fallbackLastmod = new Date().toISOString().split('T')[0],
): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const urlNodes = entries
    .map((entry) => {
      const normalizedPath = entry.path === '/' ? '' : entry.path;
      const loc = escapeXml(`${normalizedBase}${normalizedPath}`);
      const lastmod = escapeXml(entry.lastmod ?? fallbackLastmod);
      return [
        '  <url>',
        `    <loc>${loc}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${entry.changefreq}</changefreq>`,
        `    <priority>${entry.priority.toFixed(1)}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urlNodes,
    '</urlset>',
  ].join('\n');
}

export function buildRobotsTxt(baseUrl: string): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /studio',
    'Disallow: /login',
    'Disallow: /signup',
    '',
    `Sitemap: ${normalizedBase}/sitemap.xml`,
    '',
  ].join('\n');
}
