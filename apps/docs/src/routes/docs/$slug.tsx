import { createFileRoute, notFound } from "@tanstack/react-router";
import { DocsShell, type TocItem } from "../../components/DocsShell.js";
import { GuideArticle } from "../../components/GuideArticle.js";
import { findGuideBySlug, getTabDefaultPathname } from "../../data/guides.js";
import { buildDocsHead } from "../../lib/seo.js";

const TAB_CRUMB_LABEL = {
  overview: "User Docs",
  api: "API Docs",
  mcp: "MCP",
  pos: "POS",
} as const;

export const Route = createFileRoute("/docs/$slug")({
  head: ({ params }) => {
    const guide = findGuideBySlug(params.slug);
    if (!guide) {
      return buildDocsHead({
        title: "Guide Not Found — Scace Docs",
        description:
          "Browse Scace user documentation, MCP server guides, POS setup manuals, and API reference.",
        pathname: `/docs/${params.slug}`,
      });
    }

    const title =
      guide.seoTitle ??
      (guide.title.includes("Scace") ? guide.title : `${guide.title} | Scace Docs`);

    const rawLead = guide.lead.trim();
    const description =
      guide.seoDescription ??
      (rawLead.length >= 120 && rawLead.length <= 160
        ? rawLead
        : rawLead.length > 160
          ? `${rawLead.slice(0, 155).trimEnd()}...`
          : `${rawLead} Official Scace guide for workspace operations and workflows.`.slice(0, 158));

    return buildDocsHead({
      title,
      description,
      pathname: `/docs/${guide.slug}`,
      ogType: "article",
      schemaType: guide.schemaType ?? "TechArticle",
      sectionName: guide.groupTitle,
      keywords: [
        guide.title,
        guide.groupTitle,
        guide.subtitle,
        TAB_CRUMB_LABEL[guide.tab],
        "Scace Docs",
        "user guide",
        "enterprise operations",
      ],
      breadcrumbs: [
        { name: "Docs", pathname: "/" },
        {
          name: TAB_CRUMB_LABEL[guide.tab],
          pathname: getTabDefaultPathname(guide.tab),
        },
        { name: guide.title, pathname: `/docs/${guide.slug}` },
      ],
    });
  },
  component: GuidePageRoute,
});

function GuidePageRoute() {
  const { slug } = Route.useParams();
  const guide = findGuideBySlug(slug);

  if (!guide) {
    throw notFound();
  }

  const tocItems: TocItem[] = guide.sections.map((section) => ({
    id: section.id,
    label: section.heading,
  }));

  return (
    <DocsShell tocItems={tocItems} tocTitle="On this page">
      <GuideArticle guide={guide} />
    </DocsShell>
  );
}
