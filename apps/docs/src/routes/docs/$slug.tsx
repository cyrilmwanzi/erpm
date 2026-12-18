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

    const description =
      guide.seoDescription ??
      (guide.lead.length > 156 ? `${guide.lead.slice(0, 153)}...` : guide.lead);

    return buildDocsHead({
      title: guide.seoTitle ?? `${guide.title} — Scace Docs`,
      description,
      pathname: `/docs/${guide.slug}`,
      ogType: "article",
      schemaType: guide.schemaType ?? "TechArticle",
      sectionName: guide.groupTitle,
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
