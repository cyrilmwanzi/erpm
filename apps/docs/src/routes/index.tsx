import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  Bot,
  CreditCard,
  MonitorSmartphone,
  Package,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { CodeBlock } from "../components/CodeBlock.js";
import { DocsShell, type TocItem } from "../components/DocsShell.js";
import { API_CATALOG } from "../lib/catalog.js";
import { buildDocsHead } from "../lib/seo.js";

export const Route = createFileRoute("/")({
  head: () =>
    buildDocsHead({
      title: "Scace Docs — User Guides, MCP, POS & API Reference",
      description:
        "Official Scace documentation for workspace operators, MCP AI integrations at api.scace.io/mcp, POS hardware pairing, and REST API reference.",
      pathname: "/",
      ogType: "website",
      schemaType: "WebSite",
      keywords: [
        "Scace documentation",
        "Scace ERP",
        "MCP AI integration",
        "POS terminal pairing",
        "REST API reference",
        "agentic development",
        "inventory workflows",
      ],
    }),
  component: DocsHomePage,
});

const HOME_TOC: TocItem[] = [
  { id: "overview", label: "Scace Documentation" },
  { id: "doc-tracks", label: "Documentation Tracks" },
  { id: "agentic-discovery", label: "AI Agents & Discovery" },
  { id: "platform-endpoints", label: "Service Endpoints" },
  { id: "operations-guides", label: "Workspace Operations" },
  { id: "quickstart-snippet", label: "SDK & Developer Reference" },
];

const QUICKSTART_SDK_SNIPPET = `import { createScaceClient } from "@scace/sdk";

export const sdk = createScaceClient({
  baseUrl: "https://api.scace.io",
  auth: { type: "pat", token: process.env.SCACE_PAT! },
  organizationId: "org_01J9XYZ",
});

const expirySummary = await sdk.expiry.getSummary({});
const agingReport = await sdk.reports.getInventoryExpiryReport({});`;

function DocsHomePage() {
  return (
    <DocsShell tocItems={HOME_TOC} tocTitle="On this page">
      <div className="mx-auto max-w-[78ch]">
        <section id="overview" className="scroll-mt-24">
          <div className="text-xs font-medium text-[var(--docs-accent)]">
            Scace User &amp; Developer Documentation
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[var(--docs-text)] sm:text-4xl">
            Everything you need to run Scace
          </h1>
          <p className="mt-4 text-[15.5px] leading-7 text-[var(--docs-text-secondary)]">
            Set up your organization workspace, connect AI assistants via the{" "}
            <strong className="font-semibold text-[var(--docs-text)]">
              Model Context Protocol (MCP)
            </strong>
            , pair and configure{" "}
            <strong className="font-semibold text-[var(--docs-text)]">
              Point of Sale (POS)
            </strong>{" "}
            registers and receipt printers, or integrate directly with the{" "}
            <code className="font-mono text-sm text-[var(--docs-text)]">
              https://api.scace.io
            </code>{" "}
            REST API at{" "}
            <Link
              to="/api"
              className="font-medium text-[var(--docs-accent)] underline underline-offset-4"
            >
              docs.scace.io/api
            </Link>
            .
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/docs/$slug"
              params={{ slug: "user-workspace-guide" }}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--docs-accent)] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--docs-accent-hover)] whitespace-nowrap"
            >
              Start User Guide
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "mcp-overview" }}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--docs-border)] bg-[var(--docs-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--docs-text)] transition-colors hover:border-[var(--docs-accent)] whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5 text-[var(--docs-accent)]" />
              Connect MCP
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "pos-setup" }}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--docs-border)] bg-[var(--docs-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--docs-text)] transition-colors hover:border-[var(--docs-accent)] whitespace-nowrap"
            >
              <MonitorSmartphone className="h-3.5 w-3.5 text-[var(--docs-accent)]" />
              Setup POS App
            </Link>
            <Link
              to="/api"
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--docs-border)] bg-[var(--docs-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--docs-text)] transition-colors hover:border-[var(--docs-accent)] whitespace-nowrap"
            >
              <Terminal className="h-3.5 w-3.5 text-[var(--docs-accent)]" />
              API Docs ({API_CATALOG.endpointCount})
            </Link>
          </div>
        </section>

        <section id="doc-tracks" className="mt-12 scroll-mt-24">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--docs-text)]">
            Documentation Tracks
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--docs-text-secondary)]">
            Switch between Overview, API, MCP, and POS tabs in the sidebar at any time.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Link
              to="/docs/$slug"
              params={{ slug: "user-workspace-guide" }}
              className="group rounded-xl border border-[var(--docs-border)] p-5 transition-colors hover:border-[var(--docs-accent)]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--docs-accent)]">
                <BookOpen className="h-4 w-4" />
                User Documentation
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[var(--docs-text)] group-hover:text-[var(--docs-accent)]">
                Workspace, Branches &amp; Operations
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-[var(--docs-text-secondary)]">
                Onboard your company at app.scace.io, manage roles, FEFO stock expiry, branch transfers, shifts, and M-Pesa billing.
              </p>
            </Link>

            <Link
              to="/docs/$slug"
              params={{ slug: "mcp-overview" }}
              className="group rounded-xl border border-[var(--docs-border)] p-5 transition-colors hover:border-[var(--docs-accent)]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--docs-accent)]">
                <Bot className="h-4 w-4" />
                MCP Server
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[var(--docs-text)] group-hover:text-[var(--docs-accent)]">
                AI Assistant Connection &amp; Auth
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-[var(--docs-text-secondary)]">
                Connect Claude Desktop, Cursor, or VS Code to https://api.scace.io/mcp with OAuth 2.1, scoped PATs, draft reviews, and undo.
              </p>
            </Link>

            <Link
              to="/docs/$slug"
              params={{ slug: "pos-setup" }}
              className="group rounded-xl border border-[var(--docs-border)] p-5 transition-colors hover:border-[var(--docs-accent)]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--docs-accent)]">
                <MonitorSmartphone className="h-4 w-4" />
                Point of Sale
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[var(--docs-text)] group-hover:text-[var(--docs-accent)]">
                POS Pairing, Printers &amp; Checkout
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-[var(--docs-text-secondary)]">
                Pair desktop or web registers using 8-character setup codes, configure thermal printers &amp; cash drawers, and take M-Pesa STK Push.
              </p>
            </Link>

            <Link
              to="/api"
              className="group rounded-xl border border-[var(--docs-border)] p-5 transition-colors hover:border-[var(--docs-accent)]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--docs-accent)]">
                <Terminal className="h-4 w-4" />
                API Reference (docs.scace.io/api)
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[var(--docs-text)] group-hover:text-[var(--docs-accent)]">
                {API_CATALOG.endpointCount} REST Endpoints &amp; @scace/sdk
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-[var(--docs-text-secondary)]">
                Explore interactive schemas across {API_CATALOG.controllerCount} controllers and {API_CATALOG.namespaces.length} SDK namespaces with live Try-It requests.
              </p>
            </Link>
          </div>
        </section>

        <section id="agentic-discovery" className="mt-12 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--docs-text)]">
              Built for AI Agents &amp; Agentic Development
            </h2>
            <Link
              to="/docs/$slug"
              params={{ slug: "agentic-development" }}
              className="text-xs font-semibold text-[var(--docs-accent)] hover:underline"
            >
              Read agentic guide →
            </Link>
          </div>
          <p className="mt-2 text-sm leading-6 text-[var(--docs-text-secondary)]">
            Every guide and API page exposes a clean Markdown twin via{" "}
            <code className="font-mono text-xs text-[var(--docs-text)]">.md</code> URLs or{" "}
            <code className="font-mono text-xs text-[var(--docs-text)]">Accept: text/markdown</code>{" "}
            negotiation, with CORS enabled across all machine-readable endpoints.
          </p>
          <div className="mt-5 overflow-x-auto rounded-lg border border-[var(--docs-border)]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--docs-border)] bg-[var(--docs-surface)]">
                  <th className="px-4 py-2.5 font-semibold text-[var(--docs-text)] whitespace-nowrap">
                    Artifact
                  </th>
                  <th className="px-4 py-2.5 font-semibold text-[var(--docs-text)] whitespace-nowrap">
                    Path
                  </th>
                  <th className="px-4 py-2.5 font-semibold text-[var(--docs-text)] whitespace-nowrap">
                    Purpose
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--docs-border-subtle)]">
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    LLMs Index
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    <a href="/llms.txt" className="hover:underline">/llms.txt</a>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    Compact Markdown directory for Cursor, Claude Code, Codex &amp; RAG agents
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    Full Corpus
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    <a href="/llms-full.txt" className="hover:underline">/llms-full.txt</a>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    Single-fetch Markdown bundle containing all guides &amp; API signatures
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    Agent Rules
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    <a href="/AGENTS.md" className="hover:underline">/AGENTS.md</a>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    Drop-in coding instructions for auth, tenancy, @scace/sdk &amp; MCP safety
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    OpenAPI 3.1
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    <a href="/openapi.json" className="hover:underline">/openapi.json</a>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    Auto-generated schema for {API_CATALOG.endpointCount} REST endpoints &amp; tool calling
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    MCP Config
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    <a href="/mcp.json" className="hover:underline">/mcp.json</a>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    Ready-to-import config for Streamable HTTP MCP at api.scace.io/mcp
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    Agent Card
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    <a href="/.well-known/agent.json" className="hover:underline">/.well-known/agent.json</a>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    Universal discovery manifest linking docs, OpenAPI, index &amp; MCP metadata
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section id="platform-endpoints" className="mt-12 scroll-mt-24">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--docs-text)]">
            Production Service Endpoints
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--docs-text-secondary)]">
            Configure POS terminals, MCP clients, mobile apps, and webhook consumers against Scace&apos;s production domains.
          </p>
          <div className="mt-5 overflow-x-auto rounded-lg border border-[var(--docs-border)]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--docs-border)] bg-[var(--docs-surface)]">
                  <th className="px-4 py-2.5 font-semibold text-[var(--docs-text)] whitespace-nowrap">
                    Service
                  </th>
                  <th className="px-4 py-2.5 font-semibold text-[var(--docs-text)] whitespace-nowrap">
                    Production URL
                  </th>
                  <th className="px-4 py-2.5 font-semibold text-[var(--docs-text)] whitespace-nowrap">
                    Purpose
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--docs-border-subtle)]">
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    Scace API
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    https://api.scace.io
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    Core REST API (/api/v1/*), POS pairing, and @scace/sdk base URL
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    MCP Server
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    https://api.scace.io/mcp
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    Streamable HTTP JSON-RPC 2.0 endpoint for AI assistants &amp; agents
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    Auth Portal
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    https://auth.scace.io
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    OAuth 2.1 PKCE consent, Device Code verification, Passkeys &amp; SSO
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-[var(--docs-text)] whitespace-nowrap">
                    ERP Web App
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--docs-accent)] whitespace-nowrap">
                    https://app.scace.io
                  </td>
                  <td className="px-4 py-2.5 text-[var(--docs-text-secondary)]">
                    Admin dashboard for inventory, shifts, POS devices, and MCP policies
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section id="operations-guides" className="mt-12 scroll-mt-24">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--docs-text)]">
            Key Workspace Guides
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Link
              to="/docs/$slug"
              params={{ slug: "inventory-expiry" }}
              className="group rounded-xl border border-[var(--docs-border)] p-5 transition-colors hover:border-[var(--docs-accent)]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--docs-accent)]">
                <Package className="h-4 w-4" />
                Inventory
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[var(--docs-text)] group-hover:text-[var(--docs-accent)]">
                Stock Expiry &amp; FEFO Control
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-[var(--docs-text-secondary)]">
                Automated First-Expired-First-Out reservation, quarantine holds, and inter-branch packing lists.
              </p>
            </Link>

            <Link
              to="/docs/$slug"
              params={{ slug: "enterprise-shift-workitems-approvals" }}
              className="group rounded-xl border border-[var(--docs-border)] p-5 transition-colors hover:border-[var(--docs-accent)]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--docs-accent)]">
                <ShieldCheck className="h-4 w-4" />
                Workforce
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[var(--docs-text)] group-hover:text-[var(--docs-accent)]">
                Shifts, Geofencing &amp; Approvals
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-[var(--docs-text-secondary)]">
                Branch GPS clock-ins, work-item sign-offs, manager exception reviews, and payroll locks.
              </p>
            </Link>

            <Link
              to="/docs/$slug"
              params={{ slug: "billing-governance" }}
              className="group rounded-xl border border-[var(--docs-border)] p-5 transition-colors hover:border-[var(--docs-accent)]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--docs-accent)]">
                <CreditCard className="h-4 w-4" />
                Billing &amp; M-Pesa
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[var(--docs-text)] group-hover:text-[var(--docs-accent)]">
                Free Trials &amp; M-Pesa Settlement
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-[var(--docs-text-secondary)]">
                Auto-provisioned organization trials, grace windows, Daraja setup, and instant STK settlement.
              </p>
            </Link>

            <Link
              to="/docs/$slug"
              params={{ slug: "organizations-rbac" }}
              className="group rounded-xl border border-[var(--docs-border)] p-5 transition-colors hover:border-[var(--docs-accent)]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--docs-accent)]">
                <ShieldCheck className="h-4 w-4" />
                Access Control
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-[var(--docs-text)] group-hover:text-[var(--docs-accent)]">
                Organizations &amp; Team Roles
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-[var(--docs-text-secondary)]">
                Multi-organization memberships, owner/admin/manager permissions, and audit trails.
              </p>
            </Link>
          </div>
        </section>

        <section id="quickstart-snippet" className="mt-12 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--docs-text)]">
              Integrate with @scace/sdk
            </h2>
            <Link
              to="/api"
              className="text-xs font-semibold text-[var(--docs-accent)] hover:underline"
            >
              Open API Reference at docs.scace.io/api →
            </Link>
          </div>
          <p className="mt-3 text-[15px] leading-7 text-[var(--docs-text-secondary)]">
            Developers can initialize one shared{" "}
            <code className="font-mono text-xs text-[var(--docs-text)]">
              @scace/sdk
            </code>{" "}
            client targeting{" "}
            <code className="font-mono text-xs text-[var(--docs-text)]">
              https://api.scace.io
            </code>{" "}
            to automate any ERP, billing, or warehouse workflow.
          </p>
          <div className="mt-5">
            <CodeBlock
              language="typescript"
              label="TYPESCRIPT SDK"
              code={QUICKSTART_SDK_SNIPPET}
            />
          </div>
        </section>
      </div>
    </DocsShell>
  );
}
