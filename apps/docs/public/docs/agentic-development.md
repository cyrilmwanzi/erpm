# Agentic Development & AI Discovery

> Every page on Scace Docs is built for both human engineers and autonomous coding agents. Fetch clean Markdown directly via .md URLs or Accept: text/markdown negotiation, bootstrap context with /llms.txt and /AGENTS.md, generate typed clients from /openapi.json, or execute governed ERP actions through https://api.scace.io/mcp.

- Category: MCP Server & AI Agents
- Track: mcp
- HTML URL: https://docs.scace.io/docs/agentic-development
- Markdown URL: https://docs.scace.io/docs/agentic-development.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Machine-Readable Discovery Endpoints

All discovery artifacts are served with permissive CORS headers (Access-Control-Allow-Origin: *) and regenerated automatically from live NestJS controllers and guide sources.

| Endpoint | Format | Best For |
| --- | --- | --- |
| /llms.txt | text/plain (Markdown index) | Compact index of every guide and API namespace following the llmstxt.org standard |
| /llms-full.txt | text/plain (Markdown dump) | Single-fetch full corpus of all guides and REST API reference signatures for long-context agents |
| /AGENTS.md | text/markdown | Drop-in coding agent rules covering auth, X-Organization-Id, @scace/sdk, MCP governance, and errors |
| /openapi.json | application/openapi+json | OpenAPI 3.1.0 spec auto-generated from live controllers for codegen, tool calling, and validation |
| /api-catalog.json | application/json | Rich AST-extracted endpoint catalog including @scace/sdk method names, permissions, and sample bodies |
| /agent-index.json | application/json | Lightweight search index with titles, summaries, .md URLs, and approximate token counts for RAG agents |
| /mcp.json | application/json | Ready-to-import Streamable HTTP MCP server descriptor for https://api.scace.io/mcp |
| /.well-known/agent.json | application/json | Universal agent discovery card advertising docs, OpenAPI, llms.txt, and MCP endpoints |

## 2. Markdown Routes & Content Negotiation

Avoid scraping HTML chrome. Any documentation guide or API namespace can be retrieved as clean Markdown in three interchangeable ways:

- Append .md to any route: /index.md, /api.md, /docs/<slug>.md, or /api/<namespace>.md.
- Send Accept: text/markdown on standard URLs (e.g., GET /docs/mcp-overview or GET /api/orders); responses include Vary: Accept and Content-Type: text/markdown.
- Pass ?format=md on any HTML doc route when your HTTP tool cannot set custom Accept headers.
- Inspect RFC 8288 Link response headers on HTML pages to discover alternate Markdown, /llms.txt, and /openapi.json automatically.

**FETCH CLEAN MARKDOWN WITH CURL**

```bash
# Option 1: Direct .md URL
curl https://docs.scace.io/docs/agentic-development.md

# Option 2: HTTP content negotiation
curl -H "Accept: text/markdown" https://docs.scace.io/api/orders

# Option 3: Query parameter fallback
curl "https://docs.scace.io/docs/authentication?format=md"
```

## 3. Using Scace Docs in Coding Agents

- **Claude Code, Codex & Gemini CLI**: Copy https://docs.scace.io/AGENTS.md into your repository instructions or reference https://docs.scace.io/llms.txt in your task prompt so the agent uses verified @scace/sdk methods, X-Organization-Id headers, and integer minor units.
- **Cursor & Windsurf**: Add https://docs.scace.io/llms.txt as a Docs source in IDE settings and import https://docs.scace.io/mcp.json into your MCP configuration to let the agent query docs and interact with live org tools.
- **Custom Tool-Calling & RAG Agents**: Ingest /agent-index.json to pick only relevant .md URLs by category and token estimate, or load /openapi.json directly into your function-calling schema registry.

**READY-TO-USE MCP.JSON (https://docs.scace.io/mcp.json)**

```json
{
  "mcpServers": {
    "scace-erp": {
      "type": "http",
      "url": "https://api.scace.io/mcp",
      "headers": {
        "Authorization": "Bearer ${SCACE_ACCESS_TOKEN}",
        "X-Organization-Id": "${SCACE_ORGANIZATION_ID}"
      }
    }
  }
}
```

**DOWNLOAD AGENTS.MD & OPENAPI.JSON LOCALLY**

```bash
curl -fsSL https://docs.scace.io/AGENTS.md -o AGENTS.scace.md
curl -fsSL https://docs.scace.io/openapi.json -o scace.openapi.json
```

## 4. Agent Safety & Development Rules

- Never hardcode PATs or OAuth secrets; read tokens from environment variables (SCACE_PAT, SCACE_ACCESS_TOKEN).
- Always include X-Organization-Id when operating with multi-org tokens to guarantee strict tenant isolation.
- Prefer minor-unit integers for currency fields (e.g., 25000 = 250.00 KES) and ISO-8601 UTC timestamps ending in Z.
- On MCP mutations, default to draft/approval workflows unless the organization policy explicitly permits direct execution, and retain actionId values for mcp_undo_action rollbacks.
- Check HTTP 402 (billing locked) and HTTP 403 (role/scope intersection) gracefully using the standard error envelope fields code and requestId.
