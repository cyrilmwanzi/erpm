import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { resolve } from "node:path";

/**
 * Load a pure-data / pure-function TypeScript file inside Node 22 without extra dependencies.
 * We convert its stripped ESM source into a data: URL module.
 */
async function importTsModule(filePath, replacements = []) {
  const raw = readFileSync(filePath, "utf8");
  let js = stripTypeScriptTypes(raw, { mode: "transform" });
  for (const [pattern, replacement] of replacements) {
    js = js.replace(pattern, replacement);
  }
  const encoded = Buffer.from(js, "utf8").toString("base64");
  return import(`data:text/javascript;base64,${encoded}`);
}

async function loadGuidesAndMarkdown(docsRoot) {
  const mcpPosPath = resolve(docsRoot, "src/data/mcp-pos-guides.ts");
  const guidesPath = resolve(docsRoot, "src/data/guides.ts");
  const markdownPath = resolve(docsRoot, "src/lib/markdown.ts");

  const mcpPosRaw = readFileSync(mcpPosPath, "utf8");
  const mcpPosJs = stripTypeScriptTypes(mcpPosRaw, { mode: "transform" });
  const mcpPosUrl = `data:text/javascript;base64,${Buffer.from(mcpPosJs, "utf8").toString("base64")}`;

  const guidesMod = await importTsModule(guidesPath, [
    [/export\s+\*\s+from\s+["']\.\/guide-types\.js["'];?\s*/g, ""],
    [/["']\.\/mcp-pos-guides\.js["']/g, JSON.stringify(mcpPosUrl)],
  ]);

  const markdownMod = await importTsModule(markdownPath, []);

  return {
    GUIDE_PAGES: guidesMod.GUIDE_PAGES,
    GUIDE_GROUPS: guidesMod.GUIDE_GROUPS,
    markdown: markdownMod,
  };
}

function estimateTokens(text) {
  return Math.max(1, Math.ceil((text || "").length / 4));
}

function fieldTypeToOpenApiSchema(typeStr, depth = 0) {
  if (!typeStr || depth > 4) return { type: "object" };
  const cleaned = String(typeStr).trim();
  if (cleaned === "string") return { type: "string" };
  if (cleaned === "number") return { type: "number" };
  if (cleaned === "boolean") return { type: "boolean" };
  if (cleaned === "BinaryFile") return { type: "string", format: "binary" };
  if (cleaned === "JsonValue" || cleaned === "unknown") return {};
  if (cleaned.startsWith("Record<")) {
    return { type: "object", additionalProperties: true };
  }
  if (cleaned.endsWith("[]")) {
    let elem = cleaned.slice(0, -2).trim();
    if (elem.startsWith("(") && elem.endsWith(")")) elem = elem.slice(1, -1).trim();
    return { type: "array", items: fieldTypeToOpenApiSchema(elem, depth + 1) };
  }
  if (/^"[^"]*"$/.test(cleaned)) {
    return { type: "string", enum: [cleaned.slice(1, -1)] };
  }
  if (cleaned.includes("|")) {
    const parts = cleaned.split("|").map((p) => p.trim()).filter(Boolean);
    const nonNull = parts.filter((p) => p !== "null" && p !== "undefined");
    if (nonNull.length > 0 && nonNull.every((p) => /^"[^"]*"$/.test(p))) {
      return { type: "string", enum: nonNull.map((p) => p.slice(1, -1)) };
    }
    if (nonNull.includes("string") && nonNull.includes("number")) {
      return { oneOf: [{ type: "string" }, { type: "number" }] };
    }
    if (nonNull.length === 1) return fieldTypeToOpenApiSchema(nonNull[0], depth + 1);
  }
  return { type: "string", description: cleaned.slice(0, 140) };
}

function schemaFieldsToOpenApiObject(fields, depth = 0) {
  if (!Array.isArray(fields) || fields.length === 0 || depth > 3) {
    return { type: "object", additionalProperties: true };
  }
  const properties = {};
  const required = [];
  for (const field of fields) {
    let propSchema;
    if (Array.isArray(field.children) && field.children.length > 0) {
      const childObj = schemaFieldsToOpenApiObject(field.children, depth + 1);
      propSchema = String(field.type || "").endsWith("[]")
        ? { type: "array", items: childObj }
        : childObj;
    } else if (Array.isArray(field.enumValues) && field.enumValues.length > 0) {
      propSchema = { type: "string", enum: field.enumValues };
    } else {
      propSchema = fieldTypeToOpenApiSchema(field.type, depth + 1);
    }
    if (field.nullable && propSchema.type) {
      propSchema = { ...propSchema, type: [propSchema.type, "null"] };
    }
    properties[field.name] = propSchema;
    if (field.required) required.push(field.name);
  }
  return {
    type: "object",
    properties,
    ...(required.length > 0 ? { required } : {}),
  };
}

function buildOpenApiSpec(catalog, docsUrl, apiUrl) {
  const paths = {};
  const tagSet = new Set();

  for (const ns of catalog.namespaces) {
    tagSet.add(ns.title);
    for (const ep of ns.endpoints) {
      const oaPath = ep.path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
      const method = ep.httpMethod.toLowerCase();
      if (!paths[oaPath]) paths[oaPath] = {};

      const parameters = [];
      for (const p of ep.pathParams) {
        parameters.push({
          name: p.key,
          in: "path",
          required: true,
          schema: { type: p.type === "number" ? "number" : "string" },
        });
      }
      if (ep.authMode === "organization") {
        parameters.push({
          name: "X-Organization-Id",
          in: "header",
          required: false,
          description:
            "Active organization ID. Required when authenticating with multi-organization tokens.",
          schema: { type: "string" },
        });
      }
      for (const qf of ep.queryFields || []) {
        parameters.push({
          name: qf.name,
          in: "query",
          required: Boolean(qf.required),
          schema: fieldTypeToOpenApiSchema(qf.type, 1),
        });
      }

      const descriptionLines = [
        `SDK method: \`sdk.${ep.namespace}.${ep.methodName}\``,
        `Auth mode: \`${ep.authMode}\``,
        `Controller: \`${ep.controller}\` (\`${ep.sourceFile}\`)`,
      ];
      if (ep.permissions) {
        descriptionLines.push(`Permissions: \`${JSON.stringify(ep.permissions)}\``);
      }
      if (ep.billingFeature) {
        descriptionLines.push(`Billing feature: \`${ep.billingFeature}\``);
      }
      if (ep.billingExempt) {
        descriptionLines.push("Accessible while billing is locked.");
      }

      const security =
        ep.authMode === "public"
          ? []
          : ep.authMode === "optional"
            ? [{}, { BearerAuth: [] }, { ApiKeyAuth: [] }]
            : [{ BearerAuth: [] }, { ApiKeyAuth: [] }];

      const operation = {
        operationId: ep.id.replace(/[^A-Za-z0-9_]/g, "_"),
        tags: [ns.title],
        summary: ep.title,
        description: descriptionLines.join("\n"),
        security,
        ...(parameters.length > 0 ? { parameters } : {}),
        responses: {
          "200": {
            description: "Successful response",
            content:
              ep.responseKind === "binary"
                ? { "application/octet-stream": { schema: { type: "string", format: "binary" } } }
                : ep.responseKind === "text"
                  ? { "text/plain": { schema: { type: "string" } } }
                  : {
                      "application/json": {
                        schema:
                          ep.responseFields && ep.responseFields.length > 0
                            ? schemaFieldsToOpenApiObject(ep.responseFields, 0)
                            : { type: "object", additionalProperties: true },
                      },
                    },
          },
          "400": { description: "Validation error (Zod issues[])" },
          "401": { description: "Missing, invalid, or expired token" },
          "402": { description: "Organization billing locked" },
          "403": { description: "Insufficient organization role or token scope" },
          "404": { description: "Resource not found in active organization" },
        },
        "x-scace-sdk": `sdk.${ep.namespace}.${ep.methodName}`,
        "x-scace-docs-md": `${docsUrl}/api/${ns.slug}.md`,
      };

      if (ep.bodyType || ep.isMultipart) {
        const schema = schemaFieldsToOpenApiObject(ep.bodyFields, 0);
        const mediaType = ep.isMultipart ? "multipart/form-data" : "application/json";
        operation.requestBody = {
          required: !ep.bodyOptional,
          content: {
            [mediaType]: {
              schema,
              ...(ep.sampleBody !== undefined && !ep.isMultipart
                ? { example: ep.sampleBody }
                : {}),
            },
          },
        };
      }

      paths[oaPath][method] = operation;
    }
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Scace ERP API",
      version: "1.2.21",
      summary: "Multi-organization ERP REST API & MCP backend",
      description: `Auto-generated from ${catalog.controllerCount} NestJS controllers (${catalog.endpointCount} endpoints across ${catalog.namespaces.length} @scace/sdk namespaces). See ${docsUrl}/llms.txt and ${docsUrl}/AGENTS.md for agentic development guidance.`,
      contact: {
        name: "Scace Documentation",
        url: docsUrl,
      },
    },
    servers: [
      { url: apiUrl, description: "Production Scace API" },
    ],
    tags: Array.from(tagSet)
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ name })),
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT | scace_pat_*",
          description:
            "Better Auth session token, Personal Access Token (scace_pat_*), or OAuth 2.1 access token.",
        },
        ApiKeyAuth: {
          type: "apiKey",
          in: "header",
          name: "X-API-Key",
          description: "Scoped PAT or agent API key header.",
        },
        OAuth2: {
          type: "oauth2",
          description: `Discover metadata at ${apiUrl}/.well-known/oauth-authorization-server`,
          flows: {
            authorizationCode: {
              authorizationUrl: "https://auth.scace.io/oauth/consent",
              tokenUrl: `${apiUrl}/api/v1/oauth/token`,
              scopes: {
                "mcp:read": "Read MCP tools, policy, and action logs",
                "mcp:stageDraft": "Stage draft mutations for manager review",
                "mcp:execute": "Execute permitted MCP mutations directly",
                "mcp:publish": "Approve and publish staged MCP actions",
                "mcp:undo": "Rollback reversible MCP actions",
                "item:read": "Read catalog items and services",
                "item:write": "Create and update catalog items and services",
                "inventory:read": "Read stock balances, lots, and transfers",
                "inventory:write": "Adjust stock and manage transfers",
                "workShift:read": "Read staff shifts, templates, and availability",
                "workShift:write": "Create and manage staff shifts and templates",
                "workItem:read": "Read user tasks and work items",
                "workItem:write": "Create, update, assign, and transition tasks",
              },
            },
          },
        },
      },
    },
    paths,
  };
}

function buildAgentsMd(catalog, docsUrl, apiUrl) {
  return `# AGENTS.md — Scace Platform Guide for AI Coding Agents

> Authoritative instructions for AI coding agents (Claude Code, Cursor, Codex, Windsurf, GitHub Copilot, Gemini CLI, and custom agents) integrating with or building on Scace.

## 1. Documentation & Discovery Endpoints

Fetch clean Markdown instead of HTML whenever possible:

- Compact docs index (llmstxt.org): \`${docsUrl}/llms.txt\`
- Complete single-fetch corpus: \`${docsUrl}/llms-full.txt\`
- OpenAPI 3.1.0 specification: \`${docsUrl}/openapi.json\`
- AST-extracted endpoint catalog (JSON): \`${docsUrl}/api-catalog.json\`
- Lightweight RAG search index (JSON): \`${docsUrl}/agent-index.json\`
- Ready-to-import MCP config: \`${docsUrl}/mcp.json\`
- Universal agent discovery card: \`${docsUrl}/.well-known/agent.json\`
- Markdown for any page: append \`.md\` (e.g. \`${docsUrl}/docs/mcp-overview.md\`, \`${docsUrl}/api/orders.md\`), send \`Accept: text/markdown\`, or add \`?format=md\`.

## 2. Production Service URLs

| Service | URL | Notes |
| --- | --- | --- |
| REST API | \`${apiUrl}\` | Base URL for \`/api/v1/*\` and \`@scace/sdk\` (${catalog.endpointCount} endpoints) |
| MCP Server | \`${apiUrl}/mcp\` | Streamable HTTP JSON-RPC 2.0 (protocol \`2025-03-26\`) |
| Auth Portal | \`https://auth.scace.io\` | OAuth 2.1 PKCE consent, Device Code, Passkeys & SSO |
| ERP Web App | \`https://app.scace.io\` | Organization dashboard, PATs, POS pairing, MCP policy |
| Documentation | \`${docsUrl}\` | Human + agent documentation |

## 3. Authentication & Multi-Tenant Isolation

- **Always** read credentials from environment variables (\`SCACE_PAT\`, \`SCACE_ACCESS_TOKEN\`, \`SCACE_ORGANIZATION_ID\`). Never hardcode secrets.
- Send \`Authorization: Bearer <token>\` on authenticated requests (supports Better Auth sessions, \`scace_pat_*\` PATs, and OAuth 2.1 access tokens).
- Send \`X-Organization-Id: <orgId>\` whenever a token can access multiple organizations.
- Effective permissions are the intersection of the user's organization role (\`owner\`, \`admin\`, \`manager\`, \`member\`, \`viewer\`) and the token's granted scopes.

## 4. Preferred TypeScript Client (\`@scace/sdk\`)

\`\`\`ts
import { createScaceClient } from "@scace/sdk";

export const sdk = createScaceClient({
  baseUrl: "${apiUrl}",
  auth: { type: "pat", token: process.env.SCACE_PAT! },
  organizationId: process.env.SCACE_ORGANIZATION_ID!,
});
\`\`\`

Before inventing endpoint paths or payload fields, verify them in \`${docsUrl}/openapi.json\` or \`${docsUrl}/api/<namespace>.md\`.

## 5. Data & Error Conventions

- **Money**: Exact minor-unit integers (e.g., \`25000\` = \`250.00 KES\`). Never send floats for cents/minor units.
- **Timestamps**: ISO-8601 UTC strings ending in \`Z\`.
- **Pagination**: Cursor-based (\`limit\`, \`cursor\`, stop when \`nextCursor === null\`).
- **Errors**: Uniform envelope \`{ statusCode, error, code, message, requestId, timestamp, path }\`.
  - \`400 BAD_REQUEST\`: inspect Zod \`issues[]\`.
  - \`401 UNAUTHORIZED\`: missing/expired/revoked token.
  - \`402 PAYMENT_REQUIRED\`: organization billing locked; recovery routes remain accessible.
  - \`403 FORBIDDEN\`: unverified email, missing \`X-Organization-Id\`, or insufficient role/scope.
  - \`404 NOT_FOUND\`: resource does not exist inside active organization scope.
  - \`409 CONFLICT\`: duplicate key or invalid state transition.

## 6. MCP Tool Usage & Safety

- Connect over Streamable HTTP to \`${apiUrl}/mcp\`.
- Call \`initialize\`, then \`tools/list\` to discover the caller's live role- and policy-filtered tools.
- Respect organization execution policies (\`READ_ONLY\`, \`DRAFT_ONLY\`, \`APPROVAL_REQUIRED\`, \`DIRECT_ALLOWED\`).
- Retain returned \`action.id\` values on mutations so changes can be audited via \`mcp_get_action\` or reverted via \`mcp_undo_action\`.
- For full MCP governance rules, read \`${docsUrl}/docs/mcp-governance.md\`.
`;
}

function buildLlmsTxt(catalog, guides, docsUrl, apiUrl) {
  const overviewGuides = guides.filter((g) => g.tab === "overview");
  const mcpGuides = guides.filter((g) => g.tab === "mcp");
  const posGuides = guides.filter((g) => g.tab === "pos");
  const apiGuides = guides.filter((g) => g.tab === "api");

  const byCategory = new Map();
  for (const ns of catalog.namespaces) {
    const list = byCategory.get(ns.category) ?? [];
    list.push(ns);
    byCategory.set(ns.category, list);
  }

  const lines = [
    "# Scace Documentation",
    "",
    "> Scace is a multi-organization ERP platform covering inventory & FEFO expiry, POS registers, M-Pesa Daraja payments, procurement, manufacturing, workforce shifts & user tasks, and governed MCP AI agent tools.",
    "",
    "All pages have clean Markdown twins at `<url>.md` or via `Accept: text/markdown`.",
    "",
    "## Agent & Machine-Readable Resources",
    "",
    `- [AGENTS.md](${docsUrl}/AGENTS.md): Rules, auth, tenancy, SDK patterns, and MCP safety for coding agents`,
    `- [Full Documentation Dump](${docsUrl}/llms-full.txt): All guides and API overview in one Markdown file`,
    `- [OpenAPI 3.1 Specification](${docsUrl}/openapi.json): Complete schema for ${catalog.endpointCount} REST endpoints on ${apiUrl}`,
    `- [API Catalog JSON](${docsUrl}/api-catalog.json): AST-extracted catalog with @scace/sdk names, permissions, and sample bodies`,
    `- [Agent Search Index](${docsUrl}/agent-index.json): Lightweight JSON index with .md URLs and token estimates`,
    `- [MCP Client Config](${docsUrl}/mcp.json): Ready-to-import Streamable HTTP config for ${apiUrl}/mcp`,
    `- [Agent Discovery Card](${docsUrl}/.well-known/agent.json): Universal agent manifest`,
    `- [REST API Directory (Markdown)](${docsUrl}/api.md): Overview of all ${catalog.namespaces.length} @scace/sdk namespaces`,
    "",
    "## MCP Server & Agentic Development",
    "",
    ...mcpGuides.map(
      (g) => `- [${g.title}](${docsUrl}/docs/${g.slug}.md): ${g.subtitle}`,
    ),
    "",
    "## Platform & User Guides",
    "",
    ...overviewGuides.map(
      (g) => `- [${g.title}](${docsUrl}/docs/${g.slug}.md): ${g.subtitle}`,
    ),
    "",
    "## Point of Sale (POS)",
    "",
    ...posGuides.map(
      (g) => `- [${g.title}](${docsUrl}/docs/${g.slug}.md): ${g.subtitle}`,
    ),
    "",
    "## API Fundamentals, Auth, Payments & SDK",
    "",
    ...apiGuides.map(
      (g) => `- [${g.title}](${docsUrl}/docs/${g.slug}.md): ${g.subtitle}`,
    ),
    "",
    `## REST API Namespaces (${catalog.endpointCount} endpoints across ${catalog.namespaces.length} namespaces)`,
    "",
  ];

  for (const [category, namespaces] of byCategory.entries()) {
    lines.push(`### ${category}`, "");
    const sorted = [...namespaces].sort((a, b) => a.title.localeCompare(b.title));
    for (const ns of sorted) {
      lines.push(
        `- [${ns.title}](${docsUrl}/api/${ns.slug}.md): \`sdk.${ns.namespace}\` (${ns.endpointCount} ${ns.endpointCount === 1 ? "endpoint" : "endpoints"})`,
      );
    }
    lines.push("");
  }

  return `${lines.join("\n").trim()}\n`;
}

function buildCompactApiReferenceForLlmsFull(catalog, docsUrl, apiUrl) {
  const lines = [
    "# Complete REST API Endpoint Reference",
    "",
    `Base URL: ${apiUrl}`,
    `OpenAPI 3.1 Spec: ${docsUrl}/openapi.json`,
    `Full per-namespace schemas: ${docsUrl}/api/<slug>.md`,
    "",
  ];
  for (const ns of catalog.namespaces) {
    lines.push(
      `## ${ns.title} (\`sdk.${ns.namespace}\`) — ${ns.endpointCount} endpoints`,
      `Full Markdown: ${docsUrl}/api/${ns.slug}.md`,
      "",
    );
    for (const ep of ns.endpoints) {
      const perms = ep.permissions
        ? ` perms=${JSON.stringify(ep.permissions)}`
        : "";
      lines.push(
        `- \`${ep.httpMethod} ${ep.path}\` — \`sdk.${ep.namespace}.${ep.methodName}\` (${ep.authMode})${perms}`,
      );
    }
    lines.push("");
  }
  return lines.join("\n").trim();
}

export async function generateAgentArtifacts({ docsRoot, publicDir, catalog, docsUrl }) {
  const apiUrl = (
    process.env.SCACE_PUBLIC_API_URL?.trim() ||
    process.env.PUBLIC_API_URL?.trim() ||
    "https://api.scace.io"
  ).replace(/\/+$/, "");

  const { GUIDE_PAGES, markdown } = await loadGuidesAndMarkdown(docsRoot);

  const docsMdDir = resolve(publicDir, "docs");
  const apiMdDir = resolve(publicDir, "api");
  const wellKnownDir = resolve(publicDir, ".well-known");

  rmSync(docsMdDir, { recursive: true, force: true });
  rmSync(apiMdDir, { recursive: true, force: true });
  mkdirSync(docsMdDir, { recursive: true });
  mkdirSync(apiMdDir, { recursive: true });
  mkdirSync(wellKnownDir, { recursive: true });

  const opts = { docsUrl, apiUrl };
  const agentIndexEntries = [];

  // Home & API index markdown
  const homeMd = markdown.docsHomeToMarkdown(catalog, GUIDE_PAGES, opts);
  writeFileSync(resolve(publicDir, "index.md"), homeMd);
  agentIndexEntries.push({
    id: "page:home",
    kind: "overview",
    title: "Scace Documentation Home",
    category: "Overview",
    summary: "Entry point for Scace user guides, MCP server, POS setup, and REST API.",
    url: `${docsUrl}/`,
    markdownUrl: `${docsUrl}/index.md`,
    approxTokens: estimateTokens(homeMd),
  });

  const apiIndexMd = markdown.apiOverviewToMarkdown(catalog, opts);
  writeFileSync(resolve(publicDir, "api.md"), apiIndexMd);
  agentIndexEntries.push({
    id: "page:api-index",
    kind: "api-index",
    title: "Scace REST API Reference Directory",
    category: "API Reference",
    summary: `${catalog.endpointCount} endpoints across ${catalog.namespaces.length} @scace/sdk namespaces.`,
    url: `${docsUrl}/api`,
    markdownUrl: `${docsUrl}/api.md`,
    approxTokens: estimateTokens(apiIndexMd),
  });

  // Per-guide Markdown files
  const guideMarkdownBlocks = [];
  for (const guide of GUIDE_PAGES) {
    const md = markdown.guideToMarkdown(guide, opts);
    writeFileSync(resolve(docsMdDir, `${guide.slug}.md`), md);
    guideMarkdownBlocks.push(md);
    agentIndexEntries.push({
      id: `guide:${guide.slug}`,
      kind: "guide",
      tab: guide.tab,
      title: guide.title,
      category: guide.groupTitle,
      summary: guide.subtitle || guide.lead,
      url: `${docsUrl}/docs/${guide.slug}`,
      markdownUrl: `${docsUrl}/docs/${guide.slug}.md`,
      approxTokens: estimateTokens(md),
    });
  }

  // Per-namespace API Markdown files
  for (const ns of catalog.namespaces) {
    const md = markdown.apiNamespaceToMarkdown(ns, opts);
    writeFileSync(resolve(apiMdDir, `${ns.slug}.md`), md);
    agentIndexEntries.push({
      id: `api:${ns.slug}`,
      kind: "api-namespace",
      namespace: ns.namespace,
      title: `${ns.title} API Reference`,
      category: ns.category,
      summary: `${ns.endpointCount} endpoints via sdk.${ns.namespace}`,
      endpointCount: ns.endpointCount,
      url: `${docsUrl}/api/${ns.slug}`,
      markdownUrl: `${docsUrl}/api/${ns.slug}.md`,
      approxTokens: estimateTokens(md),
    });
  }

  // AGENTS.md
  const agentsMd = buildAgentsMd(catalog, docsUrl, apiUrl);
  writeFileSync(resolve(publicDir, "AGENTS.md"), agentsMd);

  // llms.txt & llms-full.txt
  const llmsTxt = buildLlmsTxt(catalog, GUIDE_PAGES, docsUrl, apiUrl);
  writeFileSync(resolve(publicDir, "llms.txt"), llmsTxt);

  const llmsFullTxt = [
    llmsTxt,
    "---",
    agentsMd,
    "---",
    ...guideMarkdownBlocks,
    "---",
    buildCompactApiReferenceForLlmsFull(catalog, docsUrl, apiUrl),
  ].join("\n\n");
  writeFileSync(resolve(publicDir, "llms-full.txt"), `${llmsFullTxt}\n`);

  // OpenAPI 3.1.0 spec
  const openApiSpec = buildOpenApiSpec(catalog, docsUrl, apiUrl);
  writeFileSync(resolve(publicDir, "openapi.json"), JSON.stringify(openApiSpec, null, 2));

  // Public API catalog copy
  writeFileSync(resolve(publicDir, "api-catalog.json"), JSON.stringify(catalog, null, 2));

  // Lightweight agent index JSON
  writeFileSync(
    resolve(publicDir, "agent-index.json"),
    JSON.stringify(
      {
        name: "Scace Documentation Agent Index",
        generatedAt: catalog.generatedAt,
        docsUrl,
        apiUrl,
        mcpUrl: `${apiUrl}/mcp`,
        llmsTxtUrl: `${docsUrl}/llms.txt`,
        llmsFullTxtUrl: `${docsUrl}/llms-full.txt`,
        openApiUrl: `${docsUrl}/openapi.json`,
        agentsMdUrl: `${docsUrl}/AGENTS.md`,
        endpointCount: catalog.endpointCount,
        namespaceCount: catalog.namespaces.length,
        guideCount: GUIDE_PAGES.length,
        entries: agentIndexEntries,
      },
      null,
      2,
    ),
  );

  // Ready-to-import mcp.json
  const mcpConfig = {
    mcpServers: {
      "scace-erp": {
        type: "http",
        url: `${apiUrl}/mcp`,
        headers: {
          Authorization: "Bearer ${SCACE_ACCESS_TOKEN}",
          "X-Organization-Id": "${SCACE_ORGANIZATION_ID}",
        },
      },
    },
  };
  writeFileSync(resolve(publicDir, "mcp.json"), JSON.stringify(mcpConfig, null, 2));
  writeFileSync(resolve(wellKnownDir, "mcp.json"), JSON.stringify(mcpConfig, null, 2));

  // Universal agent discovery card (/.well-known/agent.json and /agent.json)
  const agentCard = {
    schemaVersion: "1.0",
    name: "Scace Documentation & ERP Developer Portal",
    description:
      "Official machine-readable documentation, OpenAPI 3.1 schema, Markdown pages, AGENTS.md rules, and Streamable HTTP MCP server info for Scace ERP.",
    url: docsUrl,
    provider: {
      organization: "Scace",
      url: "https://scace.io",
    },
    documentation: {
      llmsTxt: `${docsUrl}/llms.txt`,
      llmsFullTxt: `${docsUrl}/llms-full.txt`,
      agentsMd: `${docsUrl}/AGENTS.md`,
      agentIndex: `${docsUrl}/agent-index.json`,
      markdownSupport: {
        extension: ".md",
        acceptHeader: "text/markdown",
        queryParam: "format=md",
      },
    },
    apis: {
      rest: {
        baseUrl: apiUrl,
        openApi: `${docsUrl}/openapi.json`,
        catalog: `${docsUrl}/api-catalog.json`,
        endpointCount: catalog.endpointCount,
        namespaceCount: catalog.namespaces.length,
      },
      mcp: {
        endpoint: `${apiUrl}/mcp`,
        transport: "streamable-http",
        protocolVersion: "2025-03-26",
        configUrl: `${docsUrl}/mcp.json`,
        oauthProtectedResource: `${apiUrl}/.well-known/oauth-protected-resource`,
        oauthAuthorizationServer: `${apiUrl}/.well-known/oauth-authorization-server`,
      },
    },
    authentication: {
      schemes: ["oauth2", "bearer", "apiKey"],
      tenantHeader: "X-Organization-Id",
    },
    skills: [
      {
        id: "docs-lookup",
        name: "Lookup Documentation & API Schemas",
        description:
          "Read concise Markdown guides and exact REST endpoint contracts via /llms.txt, /docs/*.md, /api/*.md, and /openapi.json.",
      },
      {
        id: "mcp-erp-automation",
        name: "Execute Governed ERP Workflows via MCP",
        description:
          "Connect via Streamable HTTP to the Scace MCP server to manage organizations, locations, catalog items, services, staff, shifts, shift templates, user tasks, inventory, and procurement with drafts and undo.",
      },
    ],
  };
  writeFileSync(resolve(wellKnownDir, "agent.json"), JSON.stringify(agentCard, null, 2));
  writeFileSync(resolve(publicDir, "agent.json"), JSON.stringify(agentCard, null, 2));

  return {
    guideCount: GUIDE_PAGES.length,
    markdownFileCount: 2 + GUIDE_PAGES.length + catalog.namespaces.length,
    llmsFullTokens: estimateTokens(llmsFullTxt),
    agentArtifactUrls: [
      `${docsUrl}/llms.txt`,
      `${docsUrl}/llms-full.txt`,
      `${docsUrl}/AGENTS.md`,
      `${docsUrl}/openapi.json`,
      `${docsUrl}/api-catalog.json`,
      `${docsUrl}/agent-index.json`,
      `${docsUrl}/mcp.json`,
      `${docsUrl}/.well-known/agent.json`,
      `${docsUrl}/index.md`,
      `${docsUrl}/api.md`,
    ],
  };
}
