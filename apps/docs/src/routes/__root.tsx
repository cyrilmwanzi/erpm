import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import { DocsShell } from "../components/DocsShell.js";
import { DocsAppProvider } from "../components/ThemeContext.js";
import { getDocsRuntimeConfig } from "../lib/runtime-config.js";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
  loader: () => getDocsRuntimeConfig(),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Scace Docs — User Guides, MCP, POS & API Reference" },
      {
        name: "description",
        content:
          "Official Scace documentation for workspace operators, MCP AI integrations, POS terminal pairing, M-Pesa billing, and the REST API at api.scace.io.",
      },
      {
        name: "keywords",
        content:
          "Scace Docs, Scace ERP, REST API reference, @scace/sdk, MCP Server, Model Context Protocol, POS hardware setup, inventory management, agentic development",
      },
      { name: "author", content: "Scace Technologies" },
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
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Scace Documentation" },
      { property: "og:locale", content: "en_US" },
      {
        property: "og:title",
        content: "Scace Docs — User Guides, MCP, POS & API Reference",
      },
      {
        property: "og:description",
        content:
          "Official Scace documentation for workspace operators, MCP AI integrations, POS terminal pairing, M-Pesa billing, and the REST API at api.scace.io.",
      },
      { property: "og:url", content: "https://docs.scace.io" },
      { property: "og:image", content: "https://docs.scace.io/og-scace-docs.jpg" },
      { property: "og:image:secure_url", content: "https://docs.scace.io/og-scace-docs.jpg" },
      { property: "og:image:type", content: "image/jpeg" },
      { property: "og:image:width", content: "1376" },
      { property: "og:image:height", content: "768" },
      { property: "og:image:alt", content: "Scace Documentation" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@ScacePlatform" },
      { name: "twitter:creator", content: "@ScacePlatform" },
      {
        name: "twitter:title",
        content: "Scace Docs — User Guides, MCP, POS & API Reference",
      },
      {
        name: "twitter:description",
        content:
          "Official Scace documentation for workspace operators, MCP AI integrations, POS terminal pairing, and the REST API.",
      },
      { name: "twitter:image", content: "https://docs.scace.io/og-scace-docs.jpg" },
      { name: "twitter:image:alt", content: "Scace Documentation" },
    ],
    links: [
      { rel: "canonical", href: "https://docs.scace.io" },
      { rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16x16.png" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
      { rel: "alternate", type: "text/plain", title: "LLMs.txt", href: "/llms.txt" },
      { rel: "alternate", type: "text/plain", title: "LLMs Full Corpus", href: "/llms-full.txt" },
      { rel: "service-desc", type: "application/openapi+json", title: "OpenAPI 3.1 Specification", href: "/openapi.json" },
      { rel: "describedby", type: "text/markdown", title: "Coding Agent Instructions (AGENTS.md)", href: "/AGENTS.md" },
      { rel: "alternate", type: "application/json", title: "MCP Server Config", href: "/mcp.json" },
      { rel: "alternate", type: "application/json", title: "Agent Discovery Card", href: "/.well-known/agent.json" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap",
      },
    ],
  }),
  component: RootDocument,
  notFoundComponent: DocsNotFound,
});

function RootDocument() {
  const runtimeConfig = Route.useLoaderData();
  const serializedConfig = JSON.stringify(runtimeConfig).replace(
    /</g,
    "\\u003c",
  );
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__SCACE_DOCS_RUNTIME_CONFIG__=${serializedConfig};`,
          }}
        />
      </head>
      <body>
        <DocsAppProvider>
          <Outlet />
        </DocsAppProvider>
        <Scripts />
      </body>
    </html>
  );
}

function DocsNotFound() {
  return (
    <DocsShell>
      <div className="mx-auto max-w-[68ch] py-12">
        <p className="text-xs font-medium text-[var(--docs-accent)]">404</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[var(--docs-text)]">
          Documentation page not found
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--docs-text-secondary)]">
          The guide or API namespace you requested does not exist. Use the sidebar or press Ctrl K to search all documentation and endpoints.
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            to="/"
            className="rounded-lg bg-[var(--docs-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--docs-accent-hover)]"
          >
            Back to Overview
          </Link>
          <Link
            to="/api"
            className="rounded-lg border border-[var(--docs-border)] px-4 py-2 text-xs font-semibold text-[var(--docs-text)] hover:bg-[var(--docs-surface)]"
          >
            Browse API Reference
          </Link>
        </div>
      </div>
    </DocsShell>
  );
}
