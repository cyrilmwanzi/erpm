export interface RouteSeoInput {
  title: string;
  description: string;
  path: string;
  ogType?: 'website' | 'article';
  imageUrl?: string;
  noIndex?: boolean;
  jsonLd?: Record<string, unknown>;
}

const DEFAULT_SITE_URL = 'https://scace.io';

export function getCanonicalBaseUrl(): string {
  if (typeof process !== 'undefined' && process.env?.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return DEFAULT_SITE_URL;
}

export function buildRouteHead(input: RouteSeoInput) {
  const baseUrl = getCanonicalBaseUrl();
  const normalizedPath = input.path.startsWith('/') ? input.path : `/${input.path}`;
  const canonicalUrl = `${baseUrl}${normalizedPath === '/' ? '' : normalizedPath}`;

  const meta: Array<Record<string, string>> = [
    {title: input.title},
    {name: 'description', content: input.description},
    {property: 'og:type', content: input.ogType ?? 'website'},
    {property: 'og:site_name', content: 'Scace'},
    {property: 'og:title', content: input.title},
    {property: 'og:description', content: input.description},
    {property: 'og:url', content: canonicalUrl},
    {name: 'twitter:card', content: 'summary_large_image'},
    {name: 'twitter:title', content: input.title},
    {name: 'twitter:description', content: input.description},
  ];

  if (input.imageUrl) {
    meta.push({property: 'og:image', content: input.imageUrl});
    meta.push({name: 'twitter:image', content: input.imageUrl});
  }

  if (input.noIndex) {
    meta.push({name: 'robots', content: 'noindex, nofollow'});
  }

  const links = [{rel: 'canonical', href: canonicalUrl}];

  const scripts = input.jsonLd
    ? [
        {
          type: 'application/ld+json',
          children: JSON.stringify(input.jsonLd),
        },
      ]
    : [];

  return {meta, links, scripts};
}

export const SCACE_ORGANIZATION_JSONLD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Scace Operations Cloud',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web, Android',
  description:
    'One unified platform for multi-branch ERP inventory, M-Pesa-native POS registers, recipe-driven manufacturing, and workforce shift management.',
  offers: {
    '@type': 'AggregateOffer',
    priceCurrency: 'KES',
    lowPrice: '6500',
    highPrice: '45000',
  },
  provider: {
    '@type': 'Organization',
    name: 'Scace Operations Cloud',
    email: 'hello@scace.io',
    telephone: '+254 712 409 419',
    areaServed: ['KE', 'UG', 'RW'],
  },
};
