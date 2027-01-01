import { resolveDocsSiteUrl } from "./runtime-config.js";

export interface BuildRouteSeoOptions {
  title: string;
  description: string;
  pathname: string;
  ogType?: "website" | "article";
  breadcrumbs?: Array<{ name: string; pathname: string }>;
  schemaType?: "WebSite" | "TechArticle" | "HowTo" | "CollectionPage";
  sectionName?: string;
}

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
}: BuildRouteSeoOptions) {
  const base = resolveDocsSiteUrl().replace(/\/+$/, "");
  const canonicalUrl = buildCanonicalUrl(pathname);
  const ogImageUrl = `${base}/og-scace-docs.jpg`;

  const graph: Record<string, unknown>[] = [
    {
      "@type": "WebSite",
      "@id": `${base}/#website`,
      name: "Scace Documentation",
      url: base,
      description:
        "Official Scace user documentation, MCP server connection guides, POS setup manuals, and REST API reference.",
      publisher: {
        "@type": "Organization",
        name: "Scace",
        url: "https://scace.io",
      },
      potentialAction: {
        "@type": "SearchAction",
        target: `${base}/api?q={search_term_string}`,
        "query-input": "required name=search_term_string",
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
      image: ogImageUrl,
      isPartOf: { "@id": `${base}/#website` },
      ...(sectionName ? { articleSection: sectionName } : {}),
      author: {
        "@type": "Organization",
        name: "Scace",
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
      {
        name: "robots",
        content: "index, follow, max-snippet:-1, max-image-preview:large",
      },
      { property: "og:type", content: ogType },
      { property: "og:site_name", content: "Scace Documentation" },
      { property: "og:locale", content: "en_US" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: canonicalUrl },
      { property: "og:image", content: ogImageUrl },
      { property: "og:image:width", content: "1376" },
      { property: "og:image:height", content: "768" },
      { property: "og:image:alt", content: title },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: ogImageUrl },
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
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(jsonLd),
      },
    ],
  };
}
