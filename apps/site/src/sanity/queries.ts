import type {
  BlogCategory,
  BlogPostItem,
  BlogSectionItem,
  ComparisonRowItem,
  HomePageData,
  IntegrationItem,
  PricingTierItem,
  SanityImageAsset,
  SiteSettingsData,
  SolutionModuleItem,
  SuiteOperationalData,
} from '@/lib/types';
import {getSanityReadClient} from './client';
import {
  SEED_BLOG_POSTS,
  SEED_COMPARISON_ROWS,
  SEED_HOME_PAGE,
  SEED_INTEGRATIONS,
  SEED_PRICING_TIERS,
  SEED_SITE_SETTINGS,
  SEED_SOLUTIONS,
  SEED_SUITE_DATA,
} from './seed';

const SITE_SETTINGS_QUERY = `*[_type == "siteSettings"][0]{
  brandName,
  contactEmail,
  contactPhone,
  regionsLabel,
  copyrightText,
  defaultSeoTitle,
  defaultSeoDescription
}`;

const HOME_PAGE_QUERY = `*[_type == "homePage"][0]{
  heroEyebrow,
  heroHeadlinePrefix,
  heroHeadlineAccent,
  heroHeadlineSuffix,
  heroDescription,
  primaryCtaLabel,
  secondaryCtaLabel,
  partnerCaption,
  partners,
  suiteEyebrow,
  suiteHeadline,
  suiteDescription,
  erpCardTitle,
  erpCardDescription,
  posCardTitle,
  posCardDescription,
  workforceCardTitle,
  workforceCardDescription,
  integrationsEyebrow,
  integrationsHeadline,
  integrationsDescription,
  showcaseImage,
  stats,
  "testimonial": featuredTestimonial->{
    quote,
    authorName,
    authorRole,
    avatar
  }
}`;

const SOLUTIONS_QUERY = `*[_type == "solutionModule"] | order(order asc){
  "id": _id,
  "slug": slug.current,
  code,
  title,
  description,
  tags,
  metricLabel,
  metricBadge,
  metricValue,
  metricSubtext,
  ctaLabel,
  ctaTo,
  darkAccent,
  compactGroup
}`;

const INTEGRATIONS_QUERY = `*[_type == "integrationItem"] | order(order asc){
  "id": _id,
  name,
  category,
  badgeLabel,
  isNativeBadge,
  description,
  syncCadence,
  iconKey
}`;

const PRICING_TIERS_QUERY = `*[_type == "pricingTier"] | order(order asc){
  "id": _id,
  name,
  monthlyPriceKsh,
  description,
  features,
  ctaLabel,
  ctaTo,
  featured,
  badgeText
}`;

const COMPARISON_ROWS_QUERY = `*[_type == "pricingComparisonRow"] | order(order asc){
  "id": _id,
  capability,
  starter,
  growth,
  enterprise
}`;

const BLOG_POSTS_QUERY = `*[_type == "blogPost"] | order(publishedAt desc){
  "id": _id,
  "slug": slug.current,
  title,
  excerpt,
  category,
  publishedAt,
  readTime,
  featured,
  authorName,
  authorRole,
  authorAvatar,
  coverImage,
  keyTakeaways,
  sections,
  seoTitle,
  seoDescription
}`;

const BLOG_POST_BY_SLUG_QUERY = `*[_type == "blogPost" && slug.current == $slug][0]{
  "id": _id,
  "slug": slug.current,
  title,
  excerpt,
  category,
  publishedAt,
  readTime,
  featured,
  authorName,
  authorRole,
  authorAvatar,
  coverImage,
  keyTakeaways,
  sections,
  seoTitle,
  seoDescription
}`;

const BLOG_SLUGS_QUERY = `*[_type == "blogPost" && defined(slug.current)] | order(publishedAt desc){
  "slug": slug.current,
  publishedAt
}`;

interface SanityBlogDoc {
  id?: string;
  slug?: string;
  title?: string;
  excerpt?: string;
  category?: string;
  publishedAt?: string;
  readTime?: string;
  featured?: boolean;
  authorName?: string;
  authorRole?: string;
  authorAvatar?: SanityImageAsset | null;
  coverImage?: SanityImageAsset | null;
  keyTakeaways?: unknown;
  sections?: unknown;
  seoTitle?: string;
  seoDescription?: string;
}

const VALID_BLOG_CATEGORIES: BlogCategory[] = [
  'Inventory & ERP',
  'POS & M-Pesa',
  'Production',
  'Workforce',
];

function asStringArray(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) {
    return fallback;
  }
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function normalizeBlogCategory(value: unknown): BlogCategory {
  if (typeof value === 'string' && VALID_BLOG_CATEGORIES.includes(value as BlogCategory)) {
    return value as BlogCategory;
  }
  return 'Inventory & ERP';
}

function normalizeBlogSections(value: unknown): BlogSectionItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object'),
    )
    .map((entry) => ({
      heading: typeof entry.heading === 'string' ? entry.heading : 'Operational Notes',
      paragraphs: asStringArray(entry.paragraphs),
    }))
    .filter((section) => section.paragraphs.length > 0);
}

function normalizeBlogDoc(doc: SanityBlogDoc): BlogPostItem | null {
  if (!doc.slug || !doc.title) {
    return null;
  }
  const authorName = doc.authorName || 'Scace Editorial';
  const initials = authorName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return {
    id: doc.id || doc.slug,
    slug: doc.slug,
    title: doc.title,
    excerpt: doc.excerpt || '',
    category: normalizeBlogCategory(doc.category),
    publishedAt: doc.publishedAt ? doc.publishedAt.slice(0, 10) : '2026-11-24',
    readTime: doc.readTime || '5 min read',
    featured: Boolean(doc.featured),
    authorName,
    authorRole: doc.authorRole || 'Scace Operations Team',
    authorMedia: {
      sanityImage: doc.authorAvatar ?? null,
      fallbackKey: 'elenaAvatar',
      fallbackInitials: initials || 'SC',
      alt: doc.authorAvatar?.alt || authorName,
    },
    coverMedia: {
      sanityImage: doc.coverImage ?? null,
      fallbackKey: 'scaceShowcase',
      fallbackInitials: 'SC',
      alt: doc.coverImage?.alt || doc.title,
    },
    keyTakeaways: asStringArray(doc.keyTakeaways),
    sections: normalizeBlogSections(doc.sections),
    seoTitle: doc.seoTitle,
    seoDescription: doc.seoDescription,
  };
}

export async function fetchSiteSettings(): Promise<SiteSettingsData> {
  const client = getSanityReadClient();
  if (!client) {
    return SEED_SITE_SETTINGS;
  }
  try {
    const doc = await client.fetch<Partial<SiteSettingsData> | null>(SITE_SETTINGS_QUERY);
    if (!doc?.brandName) {
      return SEED_SITE_SETTINGS;
    }
    return {...SEED_SITE_SETTINGS, ...doc};
  } catch {
    return SEED_SITE_SETTINGS;
  }
}

export async function fetchHomePage(): Promise<HomePageData> {
  const client = getSanityReadClient();
  if (!client) {
    return SEED_HOME_PAGE;
  }
  try {
    const doc = await client.fetch<
      | (Partial<HomePageData> & {
          showcaseImage?: HomePageData['showcaseMedia']['sanityImage'];
          testimonial?: {
            quote?: string;
            authorName?: string;
            authorRole?: string;
            avatar?: HomePageData['testimonialMedia']['sanityImage'];
          };
        })
      | null
    >(HOME_PAGE_QUERY);
    if (!doc) {
      return SEED_HOME_PAGE;
    }
    return {
      ...SEED_HOME_PAGE,
      ...doc,
      partners:
        Array.isArray(doc.partners) && doc.partners.length ? doc.partners : SEED_HOME_PAGE.partners,
      stats: Array.isArray(doc.stats) && doc.stats.length ? doc.stats : SEED_HOME_PAGE.stats,
      avatars: SEED_HOME_PAGE.avatars,
      erpMonthlyRevenue: SEED_HOME_PAGE.erpMonthlyRevenue,
      posChannels: SEED_HOME_PAGE.posChannels,
      floorFeed: SEED_HOME_PAGE.floorFeed,
      testimonialQuote: doc.testimonial?.quote || SEED_HOME_PAGE.testimonialQuote,
      testimonialAuthor: doc.testimonial?.authorName || SEED_HOME_PAGE.testimonialAuthor,
      testimonialRole: doc.testimonial?.authorRole || SEED_HOME_PAGE.testimonialRole,
      testimonialMedia: doc.testimonial?.avatar
        ? {
            ...SEED_HOME_PAGE.testimonialMedia,
            sanityImage: doc.testimonial.avatar,
            alt: doc.testimonial.avatar.alt || SEED_HOME_PAGE.testimonialMedia.alt,
          }
        : SEED_HOME_PAGE.testimonialMedia,
      showcaseMedia: doc.showcaseImage
        ? {
            ...SEED_HOME_PAGE.showcaseMedia,
            sanityImage: doc.showcaseImage,
            alt: doc.showcaseImage.alt || SEED_HOME_PAGE.showcaseMedia.alt,
          }
        : SEED_HOME_PAGE.showcaseMedia,
    };
  } catch {
    return SEED_HOME_PAGE;
  }
}

export async function fetchSolutions(): Promise<SolutionModuleItem[]> {
  const client = getSanityReadClient();
  if (!client) {
    return SEED_SOLUTIONS;
  }
  try {
    const docs = await client.fetch<SolutionModuleItem[]>(SOLUTIONS_QUERY);
    if (!Array.isArray(docs) || docs.length === 0) {
      return SEED_SOLUTIONS;
    }
    return docs.map((mod) => ({
      ...mod,
      tags: asStringArray(mod.tags),
    }));
  } catch {
    return SEED_SOLUTIONS;
  }
}

export async function fetchIntegrations(): Promise<IntegrationItem[]> {
  const client = getSanityReadClient();
  if (!client) {
    return SEED_INTEGRATIONS;
  }
  try {
    const docs = await client.fetch<IntegrationItem[]>(INTEGRATIONS_QUERY);
    return Array.isArray(docs) && docs.length ? docs : SEED_INTEGRATIONS;
  } catch {
    return SEED_INTEGRATIONS;
  }
}

export async function fetchPricingData(): Promise<{
  tiers: PricingTierItem[];
  comparisonRows: ComparisonRowItem[];
}> {
  const client = getSanityReadClient();
  if (!client) {
    return {
      tiers: SEED_PRICING_TIERS,
      comparisonRows: SEED_COMPARISON_ROWS,
    };
  }
  try {
    const [tiers, comparisonRows] = await Promise.all([
      client.fetch<PricingTierItem[]>(PRICING_TIERS_QUERY),
      client.fetch<ComparisonRowItem[]>(COMPARISON_ROWS_QUERY),
    ]);
    return {
      tiers:
        Array.isArray(tiers) && tiers.length
          ? tiers.map((tier) => ({...tier, features: asStringArray(tier.features)}))
          : SEED_PRICING_TIERS,
      comparisonRows:
        Array.isArray(comparisonRows) && comparisonRows.length
          ? comparisonRows
          : SEED_COMPARISON_ROWS,
    };
  } catch {
    return {
      tiers: SEED_PRICING_TIERS,
      comparisonRows: SEED_COMPARISON_ROWS,
    };
  }
}

export async function fetchSuiteOperationalData(): Promise<SuiteOperationalData> {
  return SEED_SUITE_DATA;
}

export async function fetchBlogPosts(): Promise<BlogPostItem[]> {
  const client = getSanityReadClient();
  if (!client) {
    return SEED_BLOG_POSTS;
  }
  try {
    const docs = await client.fetch<SanityBlogDoc[]>(BLOG_POSTS_QUERY);
    if (!Array.isArray(docs) || docs.length === 0) {
      return SEED_BLOG_POSTS;
    }
    const normalized = docs
      .map((doc) => normalizeBlogDoc(doc))
      .filter((item): item is BlogPostItem => item !== null);
    return normalized.length ? normalized : SEED_BLOG_POSTS;
  } catch {
    return SEED_BLOG_POSTS;
  }
}

export async function fetchBlogPostBySlug(slug: string): Promise<BlogPostItem | null> {
  const seedFallback = SEED_BLOG_POSTS.find((post) => post.slug === slug) ?? null;
  const client = getSanityReadClient();
  if (!client) {
    return seedFallback;
  }
  try {
    const doc = await client.fetch<SanityBlogDoc | null>(BLOG_POST_BY_SLUG_QUERY, {slug});
    if (!doc) {
      return seedFallback;
    }
    return normalizeBlogDoc(doc) ?? seedFallback;
  } catch {
    return seedFallback;
  }
}

export async function fetchBlogSlugs(): Promise<Array<{slug: string; publishedAt?: string}>> {
  const seedSlugs = SEED_BLOG_POSTS.map((post) => ({
    slug: post.slug,
    publishedAt: post.publishedAt,
  }));
  const client = getSanityReadClient();
  if (!client) {
    return seedSlugs;
  }
  try {
    const docs = await client.fetch<Array<{slug?: string; publishedAt?: string}>>(BLOG_SLUGS_QUERY);
    if (!Array.isArray(docs) || docs.length === 0) {
      return seedSlugs;
    }
    const normalized = docs
      .filter((item): item is {slug: string; publishedAt?: string} => Boolean(item?.slug))
      .map((item) => ({
        slug: item.slug,
        publishedAt: item.publishedAt ? item.publishedAt.slice(0, 10) : undefined,
      }));
    return normalized.length ? normalized : seedSlugs;
  } catch {
    return seedSlugs;
  }
}
