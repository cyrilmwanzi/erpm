export type SidebarTabId = "overview" | "api" | "mcp" | "pos";

export interface GuideCodeSnippet {
  language: "json" | "typescript" | "bash" | "text" | "kotlin" | "xml";
  label?: string;
  code: string;
}

export interface GuideTable {
  headers: string[];
  rows: string[][];
}

export interface GuideDefinitionItem {
  term: string;
  description: string;
}

export interface GuideDiagram {
  title?: string;
  content: string;
}

export interface GuideSection {
  id: string;
  heading: string;
  paragraphs?: string[];
  definitions?: GuideDefinitionItem[];
  bullets?: string[];
  diagram?: GuideDiagram;
  codeBlocks?: GuideCodeSnippet[];
  table?: GuideTable;
  callout?: {
    title: string;
    body: string;
    tone?: "info" | "warning";
  };
}

export interface GuidePage {
  slug: string;
  tab: SidebarTabId;
  groupId: string;
  groupTitle: string;
  title: string;
  subtitle: string;
  seoTitle?: string;
  seoDescription?: string;
  schemaType?: "TechArticle" | "HowTo";
  lead: string;
  sections: GuideSection[];
}

export interface GuideGroup {
  id: string;
  tab: SidebarTabId;
  title: string;
  defaultOpen?: boolean;
  items: { slug: string; title: string }[];
}
