import { resolveDocsSiteUrl } from "./runtime-config.js";

export interface BuildRouteSeoOptions {
  title: string;
  description: string;
  pathname: string;
  ogType?: "website" | "article";
  breadcrumbs?: Array<{ name: string; pathname: string }>;
  schemaType?:
    | "WebSite"
    | "TechArticle"
    | "APIReference"
    | "HowTo"
    | "CollectionPage"
    | "SoftwareApplication";
  sectionName?: string;
  keywords?: string[] | string;
  datePublished?: string;
  dateModified?: string;
  authorName?: string;
}

const DEFAULT_GLOBAL_KEYWORDS = [
  "Scace Docs",
  "Scace ERP",
  "REST API Reference",
  "@scace/sdk",
  "MCP Server",
  "Model Context Protocol",
  "Agentic Development",
  "POS Terminal Setup",
  "Inventory Management",
  "Supply Chain Workflows",
  "M-Pesa Daraja Integration",
  "RBAC Governance",
];

export function buildCanonicalUrl(pathname: string): string {
  const base = resolveDocsSiteUrl().replace(/\/+$/, "");
  const cleanPath = pathname === "/" ? "/" : `/${pathname.replace(/^\/+|\/+$/g, "")}`;
  return `${base}${cleanPath === "/" ? "" : cleanPath}`;
}

export function buildDocsHead({
  title,
  description,
  pathname,
  ogType = "website",
  breadcrumbs = [],
  schemaType = "TechArticle",
  sectionName,
  keywords,
  datePublished = "2026-01-01T00:00:00Z",
  dateModified = "2027-01-02T00:00:00Z",
  authorName = "Scace Technologies",
}: BuildRouteSeoOptions) {
  const base = resolveDocsSiteUrl().replace(/\/+$/, "");
  const canonicalUrl = buildCanonicalUrl(pathname);
  const ogImageUrl = `${base}/og-scace-docs.jpg`;

  const parsedKeywords: string[] = Array.isArray(keywords)
    ? keywords
    : typeof keywords === "string"
      ? keywords.split(",").map((k) => k.trim()).filter(Boolean)
      : [];

  const mergedKeywords = Array.from(
    new Set([...parsedKeywords, ...DEFAULT_GLOBAL_KEYWORDS]),
  ).join(", ");

  const graph: Record<string, unknown>[] = [
    {
      "@type": "WebSite",
      "@id": `${base}/#website`,
      name: "Scace Documentation",
      url: base,
      description:
        "Official Scace user documentation, MCP server connection guides, POS setup manuals, and REST API reference.",
      inLanguage: "en-US",
      publisher: {
        "@type": "Organization",
        name: "Scace Technologies",
        url: "https://scace.io",
        logo: {
          "@type": "ImageObject",
          url: `${base}/android-chrome-512x512.png`,
        },
      },
      potentialAction: {
        "@type": "SearchAction",
        target: `${base}/api?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${base}/#software`,
      name: "Scace ERP & Developer Suite",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Cloud, Web, Android, POS",
      url: base,
      description:
        "Enterprise resource planning and agentic developer platform with real-time Model Context Protocol (MCP), typed REST APIs, and POS workflows.",
      softwareVersion: "1.2.22",
      author: {
        "@type": "Organization",
        name: "Scace Technologies",
        url: "https://scace.io",
      },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
    },
  ];

  if (schemaType !== "WebSite") {
    graph.push({
      "@type": schemaType,
      "@id": `${canonicalUrl}#content`,
      headline: title,
      name: title,
      description,
      url: canonicalUrl,
      mainEntityOfPage: canonicalUrl,
      inLanguage: "en-US",
      image: ogImageUrl,
      isPartOf: { "@id": `${base}/#website` },
      ...(sectionName ? { articleSection: sectionName } : {}),
      datePublished,
      dateModified,
      author: {
        "@type": "Organization",
        name: authorName,
        url: "https://scace.io",
      },
      publisher: {
        "@type": "Organization",
        name: "Scace Technologies",
        url: "https://scace.io",
        logo: {
          "@type": "ImageObject",
          url: `${base}/android-chrome-512x512.png`,
        },
      },
    });
  }

  if (breadcrumbs.length > 0) {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: buildCanonicalUrl(crumb.pathname),
      })),
    });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": graph,
  };

  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "keywords", content: mergedKeywords },
      { name: "author", content: authorName },
      {
        name: "robots",
        content: "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1",
      },
      {
        name: "googlebot",
        content: "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1",
      },
      { name: "theme-color", content: "#090d16" },
      { name: "application-name", content: "Scace Docs" },
      { name: "apple-mobile-web-app-title", content: "Scace Docs" },
      { property: "og:type", content: ogType },
      { property: "og:site_name", content: "Scace Documentation" },
      { property: "og:locale", content: "en_US" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: canonicalUrl },
      { property: "og:image", content: ogImageUrl },
      { property: "og:image:secure_url", content: ogImageUrl },
      { property: "og:image:type", content: "image/jpeg" },
      { property: "og:image:width", content: "1376" },
      { property: "og:image:height", content: "768" },
      { property: "og:image:alt", content: title },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@ScacePlatform" },
      { name: "twitter:creator", content: "@ScacePlatform" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: ogImageUrl },
      { name: "twitter:image:alt", content: title },
    ],
    links: [
      { rel: "canonical", href: canonicalUrl },
      {
        rel: "alternate",
        type: "text/markdown",
        title: `${title} (Markdown)`,
        href: `${base}${
          pathname === "/"
            ? "/index.md"
            : pathname === "/api"
              ? "/api.md"
              : pathname.startsWith("/docs/") || pathname.startsWith("/api/")
                ? `/${pathname.replace(/^\/+|\/+$/g, "")}.md`
                : "/llms.txt"
        }`,
      },
      {
        rel: "alternate",
        type: "text/plain",
        title: "LLMs Documentation Index",
        href: `${base}/llms.txt`,
      },
      {
        rel: "service-desc",
        type: "application/openapi+json",
        title: "OpenAPI 3.1 Specification",
        href: `${base}/openapi.json`,
      },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(jsonLd),
      },
    ],
  };
}
