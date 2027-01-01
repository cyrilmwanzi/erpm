import type { GuidePage } from "../data/guide-types.js";
import type {
  ApiEndpointDoc,
  ApiNamespaceGroup,
  GeneratedApiCatalog,
  SchemaFieldDoc,
} from "../generated/api-types.js";

export interface MarkdownRenderOptions {
  docsUrl?: string;
  apiUrl?: string;
}

const DEFAULT_DOCS_URL = "https://docs.scace.io";
const DEFAULT_API_URL = "https://api.scace.io";

function cleanBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw?.trim() || fallback).replace(/\/+$/, "");
}

function escapeTableCell(value: string): string {
  return String(value ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\|/g, "\\|")
    .trim();
}

function renderMarkdownTable(headers: string[], rows: string[][]): string {
  if (headers.length === 0) return "";
  const head = `| ${headers.map(escapeTableCell).join(" | ")} |`;
  const sep = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows.map(
    (row) => `| ${headers.map((_, idx) => escapeTableCell(row[idx] ?? "")).join(" | ")} |`,
  );
  return [head, sep, ...body].join("\n");
}

function flattenSchemaFields(
  fields: SchemaFieldDoc[],
  prefix = "",
): Array<{ name: string; type: string; required: string; notes: string }> {
  const rows: Array<{ name: string; type: string; required: string; notes: string }> = [];
  for (const field of fields) {
    const fullName = prefix ? `${prefix}.${field.name}` : field.name;
    const notes: string[] = [];
    if (field.nullable) notes.push("nullable");
    if (field.enumValues && field.enumValues.length > 0) {
      notes.push(`enum: ${field.enumValues.join(", ")}`);
    }
    rows.push({
      name: fullName,
      type: field.type,
      required: field.required ? "yes" : "no",
      notes: notes.join("; "),
    });
    if (field.children && field.children.length > 0 && prefix.split(".").length < 3) {
      rows.push(...flattenSchemaFields(field.children, fullName));
    }
  }
  return rows;
}

function renderSchemaFieldsMarkdown(heading: string, fields: SchemaFieldDoc[]): string {
  if (!fields || fields.length === 0) return "";
  const rows = flattenSchemaFields(fields).map((f) => [
    `\`${f.name}\``,
    `\`${f.type}\``,
    f.required,
    f.notes || "-",
  ]);
  return [`#### ${heading}`, "", renderMarkdownTable(["Field", "Type", "Required", "Notes"], rows)].join(
    "\n",
  );
}

function buildCurlExample(endpoint: ApiEndpointDoc, apiUrl: string): string {
  const resolvedPath = endpoint.path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
  const lines = [`curl -X ${endpoint.httpMethod} "${apiUrl}${resolvedPath}" \\`];

  if (endpoint.authMode !== "public") {
    lines.push(`  -H "Authorization: Bearer $SCACE_TOKEN" \\`);
  }
  if (endpoint.authMode === "organization") {
    lines.push(`  -H "X-Organization-Id: $SCACE_ORG_ID" \\`);
  }
  if (endpoint.sampleBody !== undefined && !endpoint.isMultipart) {
    lines.push(`  -H "Content-Type: application/json" \\`);
    lines.push(`  -d '${JSON.stringify(endpoint.sampleBody, null, 2)}'`);
  } else {
    const lastIdx = lines.length - 1;
    const lastLine = lines[lastIdx];
    if (lastLine !== undefined) {
      lines[lastIdx] = lastLine.replace(/ \\$/, "");
    }
  }

  return lines.join("\n");
}

function buildSdkExample(endpoint: ApiEndpointDoc): string {
  const args: string[] = [];
  for (const param of endpoint.pathParams) {
    args.push(`"${param.argName}"`);
  }
  if (endpoint.sampleBody !== undefined && !endpoint.isMultipart) {
    args.push(JSON.stringify(endpoint.sampleBody, null, 2));
  } else if (endpoint.queryType && endpoint.queryType !== "Record<string, never>") {
    args.push(endpoint.queryOptional ? "{}" : "{ /* query params */ }");
  }
  return `const result = await sdk.${endpoint.namespace}.${endpoint.methodName}(${args.join(", ")});`;
}

export function getGuideMarkdownPath(slug: string): string {
  return `/docs/${slug}.md`;
}

export function getApiNamespaceMarkdownPath(slug: string): string {
  return `/api/${slug}.md`;
}

export function getMarkdownPathForRoute(pathname: string): string {
  const clean = pathname === "/" ? "/" : `/${pathname.replace(/^\/+|\/+$/g, "")}`;
  if (clean === "/") return "/index.md";
  if (clean === "/api") return "/api.md";
  if (clean.endsWith(".md")) return clean;
  if (clean.startsWith("/docs/") || clean.startsWith("/api/")) return `${clean}.md`;
  return "/llms.txt";
}

export function guideToMarkdown(
  guide: GuidePage,
  options: MarkdownRenderOptions = {},
): string {
  const docsUrl = cleanBaseUrl(options.docsUrl, DEFAULT_DOCS_URL);
  const parts: string[] = [
    `# ${guide.title}`,
    "",
    `> ${guide.lead}`,
    "",
    `- Category: ${guide.groupTitle}`,
    `- Track: ${guide.tab}`,
    `- HTML URL: ${docsUrl}/docs/${guide.slug}`,
    `- Markdown URL: ${docsUrl}/docs/${guide.slug}.md`,
    `- Full Docs Index: ${docsUrl}/llms.txt`,
  ];

  for (const section of guide.sections) {
    parts.push("", `## ${section.heading}`, "");

    if (section.paragraphs && section.paragraphs.length > 0) {
      for (const p of section.paragraphs) {
        parts.push(p, "");
      }
    }

    if (section.diagram) {
      if (section.diagram.title) {
        parts.push(`**${section.diagram.title}**`, "");
      }
      parts.push("```text", section.diagram.content.trimEnd(), "```", "");
    }

    if (section.definitions && section.definitions.length > 0) {
      for (const def of section.definitions) {
        parts.push(`- **${def.term}**: ${def.description}`);
      }
      parts.push("");
    }

    if (section.bullets && section.bullets.length > 0) {
      for (const bullet of section.bullets) {
        parts.push(`- ${bullet}`);
      }
      parts.push("");
    }

    if (section.table) {
      parts.push(renderMarkdownTable(section.table.headers, section.table.rows), "");
    }

    if (section.callout) {
      const prefix = section.callout.tone === "warning" ? "WARNING" : "NOTE";
      parts.push(`> **${prefix} — ${section.callout.title}**: ${section.callout.body}`, "");
    }

    if (section.codeBlocks && section.codeBlocks.length > 0) {
      for (const block of section.codeBlocks) {
        if (block.label) {
          parts.push(`**${block.label}**`, "");
        }
        parts.push(`\`\`\`${block.language}`, block.code.trimEnd(), "```", "");
      }
    }
  }

  return `${parts.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

export function apiNamespaceToMarkdown(
  group: ApiNamespaceGroup,
  options: MarkdownRenderOptions = {},
): string {
  const docsUrl = cleanBaseUrl(options.docsUrl, DEFAULT_DOCS_URL);
  const apiUrl = cleanBaseUrl(options.apiUrl, DEFAULT_API_URL);

  const parts: string[] = [
    `# ${group.title} API Reference`,
    "",
    `> Scace REST API namespace \`sdk.${group.namespace}\` (${group.category}) — ${group.endpointCount} endpoints.`,
    "",
    `- Base URL: ${apiUrl}`,
    `- SDK Namespace: \`sdk.${group.namespace}\``,
    `- HTML URL: ${docsUrl}/api/${group.slug}`,
    `- Markdown URL: ${docsUrl}/api/${group.slug}.md`,
    `- OpenAPI 3.1 Spec: ${docsUrl}/openapi.json`,
    `- Full Docs Index: ${docsUrl}/llms.txt`,
    "",
    "## Endpoints Summary",
    "",
    renderMarkdownTable(
      ["Method", "Path", "SDK Method", "Auth"],
      group.endpoints.map((ep) => [
        ep.httpMethod,
        `\`${ep.path}\``,
        `\`sdk.${ep.namespace}.${ep.methodName}\``,
        ep.authMode,
      ]),
    ),
  ];

  for (const ep of group.endpoints) {
    const perms = ep.permissions
      ? Object.entries(ep.permissions)
          .map(([resource, actions]) => `${resource}:[${actions.join(",")}]`)
          .join(", ")
      : undefined;

    parts.push("", `## ${ep.httpMethod} ${ep.path}`, "", `### ${ep.title}`, "");
    parts.push(`- SDK Method: \`sdk.${ep.namespace}.${ep.methodName}\``);
    parts.push(`- Auth Mode: \`${ep.authMode}\``);
    if (perms) parts.push(`- Required Permissions: \`${perms}\``);
    if (ep.billingFeature) parts.push(`- Billing Feature: \`${ep.billingFeature}\``);
    if (ep.billingExempt) parts.push(`- Billing Exempt: \`true\` (accessible when locked)`);
    if (ep.isMultipart) parts.push(`- Content Type: \`multipart/form-data\``);
    parts.push(`- Controller: \`${ep.controller}\` (\`${ep.sourceFile}\`)`);
    parts.push("");

    if (ep.pathParams.length > 0) {
      parts.push(
        "#### Path Parameters",
        "",
        renderMarkdownTable(
          ["Parameter", "Type"],
          ep.pathParams.map((p) => [`\`${p.key}\``, `\`${p.type}\``]),
        ),
        "",
      );
    }

    if (ep.queryFields.length > 0) {
      parts.push(renderSchemaFieldsMarkdown("Query Parameters", ep.queryFields), "");
    } else if (ep.queryType) {
      parts.push(`#### Query Parameters`, "", `\`${ep.queryType}\``, "");
    }

    if (ep.bodyFields.length > 0) {
      parts.push(
        renderSchemaFieldsMarkdown(
          ep.bodyOptional ? "Request Body (optional)" : "Request Body",
          ep.bodyFields,
        ),
        "",
      );
    } else if (ep.bodyType) {
      parts.push(`#### Request Body`, "", `\`${ep.bodyType}\``, "");
    }

    if (ep.responseFields.length > 0) {
      parts.push(renderSchemaFieldsMarkdown("Response Fields", ep.responseFields), "");
    } else if (ep.responseType) {
      const compactRes =
        ep.responseType.length > 600
          ? `${ep.responseType.slice(0, 597)}...`
          : ep.responseType;
      parts.push("#### Response Type", "", "```ts", compactRes, "```", "");
    }

    parts.push(
      "#### TypeScript SDK Example",
      "",
      "```ts",
      buildSdkExample(ep),
      "```",
      "",
      "#### cURL Example",
      "",
      "```bash",
      buildCurlExample(ep, apiUrl),
      "```",
    );
  }

  return `${parts.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

export function apiOverviewToMarkdown(
  catalog: GeneratedApiCatalog,
  options: MarkdownRenderOptions = {},
): string {
  const docsUrl = cleanBaseUrl(options.docsUrl, DEFAULT_DOCS_URL);
  const apiUrl = cleanBaseUrl(options.apiUrl, DEFAULT_API_URL);

  const byCategory = new Map<string, ApiNamespaceGroup[]>();
  for (const ns of catalog.namespaces) {
    const list = byCategory.get(ns.category) ?? [];
    list.push(ns);
    byCategory.set(ns.category, list);
  }

  const parts: string[] = [
    "# Scace REST API Reference",
    "",
    `> Auto-generated from ${catalog.controllerCount} NestJS controllers covering ${catalog.endpointCount} endpoints across ${catalog.namespaces.length} @scace/sdk namespaces.`,
    "",
    `- Production API Base URL: ${apiUrl}`,
    `- OpenAPI 3.1 Spec: ${docsUrl}/openapi.json`,
    `- Full JSON Catalog: ${docsUrl}/api-catalog.json`,
    `- MCP Server (Streamable HTTP): ${apiUrl}/mcp`,
    `- Agent Instructions: ${docsUrl}/AGENTS.md`,
    `- LLMs Index: ${docsUrl}/llms.txt`,
    "",
    "## Quick Start (@scace/sdk)",
    "",
    "```ts",
    'import { createScaceClient } from "@scace/sdk";',
    "",
    "export const sdk = createScaceClient({",
    `  baseUrl: "${apiUrl}",`,
    "  auth: { type: \"pat\", token: process.env.SCACE_PAT! },",
    '  organizationId: "org_01J9XYZ",',
    "});",
    "```",
  ];

  for (const [category, namespaces] of byCategory.entries()) {
    parts.push("", `## ${category}`, "");
    const sorted = [...namespaces].sort((a, b) => a.title.localeCompare(b.title));
    for (const ns of sorted) {
      parts.push(
        `- [${ns.title}](${docsUrl}/api/${ns.slug}.md) (\`sdk.${ns.namespace}\`, ${ns.endpointCount} endpoints)`,
      );
    }
  }

  return `${parts.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

export function docsHomeToMarkdown(
  catalog: GeneratedApiCatalog,
  guides: GuidePage[],
  options: MarkdownRenderOptions = {},
): string {
  const docsUrl = cleanBaseUrl(options.docsUrl, DEFAULT_DOCS_URL);
  const apiUrl = cleanBaseUrl(options.apiUrl, DEFAULT_API_URL);

  const parts: string[] = [
    "# Scace Documentation",
    "",
    "> Official Scace documentation for workspace operations, MCP AI agent integrations, POS hardware pairing, and the REST API / @scace/sdk reference.",
    "",
    "## Agent & Machine-Readable Endpoints",
    "",
    renderMarkdownTable(
      ["Resource", "URL", "Format"],
      [
        ["LLMs Index", `${docsUrl}/llms.txt`, "text/plain (Markdown index)"],
        ["Full Documentation Dump", `${docsUrl}/llms-full.txt`, "text/plain (Complete Markdown)"],
        ["OpenAPI 3.1 Spec", `${docsUrl}/openapi.json`, "application/openapi+json"],
        ["API Catalog JSON", `${docsUrl}/api-catalog.json`, "application/json"],
        ["Agent Instructions", `${docsUrl}/AGENTS.md`, "text/markdown"],
        ["MCP Client Config", `${docsUrl}/mcp.json`, "application/json"],
        ["Agent Discovery Card", `${docsUrl}/.well-known/agent.json`, "application/json"],
        ["Agent Search Index", `${docsUrl}/agent-index.json`, "application/json"],
      ],
    ),
    "",
    "## Production Service Endpoints",
    "",
    renderMarkdownTable(
      ["Service", "URL", "Purpose"],
      [
        ["Scace API", apiUrl, "Core REST API (/api/v1/*) & @scace/sdk base URL"],
        ["MCP Server", `${apiUrl}/mcp`, "Streamable HTTP JSON-RPC 2.0 endpoint for AI agents"],
        ["Auth Portal", "https://auth.scace.io", "OAuth 2.1 PKCE consent, Device Code, Passkeys & SSO"],
        ["ERP Web App", "https://app.scace.io", "Admin dashboard for inventory, shifts, POS, and MCP policy"],
      ],
    ),
    "",
    `## Guides (${guides.length})`,
    "",
    ...guides.map(
      (g) => `- [${g.title}](${docsUrl}/docs/${g.slug}.md): ${g.subtitle}`,
    ),
    "",
    `## REST API Reference (${catalog.endpointCount} endpoints / ${catalog.namespaces.length} namespaces)`,
    "",
    `- [API Directory (Markdown)](${docsUrl}/api.md)`,
    `- [OpenAPI 3.1 Specification](${docsUrl}/openapi.json)`,
  ];

  return `${parts.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

export function buildAgentPrompt(params: {
  title: string;
  markdownUrl: string;
  docsUrl?: string;
  apiUrl?: string;
  kind: "guide" | "api-namespace" | "api-index";
}): string {
  const docsUrl = cleanBaseUrl(params.docsUrl, DEFAULT_DOCS_URL);
  const apiUrl = cleanBaseUrl(params.apiUrl, DEFAULT_API_URL);
  const intro =
    params.kind === "guide"
      ? `Read the Scace documentation guide "${params.title}" at ${params.markdownUrl}.`
      : params.kind === "api-namespace"
        ? `Read the Scace API reference for "${params.title}" at ${params.markdownUrl} and inspect the OpenAPI 3.1 schema at ${docsUrl}/openapi.json if needed.`
        : `Read the Scace REST API overview at ${params.markdownUrl} and the OpenAPI 3.1 schema at ${docsUrl}/openapi.json.`;

  return [
    intro,
    `Follow the Scace agentic conventions in ${docsUrl}/AGENTS.md and discover additional pages via ${docsUrl}/llms.txt.`,
    `Use base URL ${apiUrl}, pass Authorization: Bearer <token> and X-Organization-Id, or connect via MCP at ${apiUrl}/mcp.`,
  ].join("\n");
}
