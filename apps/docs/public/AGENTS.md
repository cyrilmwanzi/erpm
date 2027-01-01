# AGENTS.md — Scace Platform Guide for AI Coding Agents

> Authoritative instructions for AI coding agents (Claude Code, Cursor, Codex, Windsurf, GitHub Copilot, Gemini CLI, and custom agents) integrating with or building on Scace.

## 1. Documentation & Discovery Endpoints

Fetch clean Markdown instead of HTML whenever possible:

- Compact docs index (llmstxt.org): `https://docs.scace.io/llms.txt`
- Complete single-fetch corpus: `https://docs.scace.io/llms-full.txt`
- OpenAPI 3.1.0 specification: `https://docs.scace.io/openapi.json`
- AST-extracted endpoint catalog (JSON): `https://docs.scace.io/api-catalog.json`
- Lightweight RAG search index (JSON): `https://docs.scace.io/agent-index.json`
- Ready-to-import MCP config: `https://docs.scace.io/mcp.json`
- Universal agent discovery card: `https://docs.scace.io/.well-known/agent.json`
- Markdown for any page: append `.md` (e.g. `https://docs.scace.io/docs/mcp-overview.md`, `https://docs.scace.io/api/orders.md`), send `Accept: text/markdown`, or add `?format=md`.

## 2. Production Service URLs

| Service | URL | Notes |
| --- | --- | --- |
| REST API | `https://api.scace.io` | Base URL for `/api/v1/*` and `@scace/sdk` (816 endpoints) |
| MCP Server | `https://api.scace.io/mcp` | Streamable HTTP JSON-RPC 2.0 (protocol `2025-03-26`) |
| Auth Portal | `https://auth.scace.io` | OAuth 2.1 PKCE consent, Device Code, Passkeys & SSO |
| ERP Web App | `https://app.scace.io` | Organization dashboard, PATs, POS pairing, MCP policy |
| Documentation | `https://docs.scace.io` | Human + agent documentation |

## 3. Authentication & Multi-Tenant Isolation

- **Always** read credentials from environment variables (`SCACE_PAT`, `SCACE_ACCESS_TOKEN`, `SCACE_ORGANIZATION_ID`). Never hardcode secrets.
- Send `Authorization: Bearer <token>` on authenticated requests (supports Better Auth sessions, `scace_pat_*` PATs, and OAuth 2.1 access tokens).
- Send `X-Organization-Id: <orgId>` whenever a token can access multiple organizations.
- Effective permissions are the intersection of the user's organization role (`owner`, `admin`, `manager`, `member`, `viewer`) and the token's granted scopes.

## 4. Preferred TypeScript Client (`@scace/sdk`)

```ts
import { createScaceClient } from "@scace/sdk";

export const sdk = createScaceClient({
  baseUrl: "https://api.scace.io",
  auth: { type: "pat", token: process.env.SCACE_PAT! },
  organizationId: process.env.SCACE_ORGANIZATION_ID!,
});
```

Before inventing endpoint paths or payload fields, verify them in `https://docs.scace.io/openapi.json` or `https://docs.scace.io/api/<namespace>.md`.

## 5. Data & Error Conventions

- **Money**: Exact minor-unit integers (e.g., `25000` = `250.00 KES`). Never send floats for cents/minor units.
- **Timestamps**: ISO-8601 UTC strings ending in `Z`.
- **Pagination**: Cursor-based (`limit`, `cursor`, stop when `nextCursor === null`).
- **Errors**: Uniform envelope `{ statusCode, error, code, message, requestId, timestamp, path }`.
  - `400 BAD_REQUEST`: inspect Zod `issues[]`.
  - `401 UNAUTHORIZED`: missing/expired/revoked token.
  - `402 PAYMENT_REQUIRED`: organization billing locked; recovery routes remain accessible.
  - `403 FORBIDDEN`: unverified email, missing `X-Organization-Id`, or insufficient role/scope.
  - `404 NOT_FOUND`: resource does not exist inside active organization scope.
  - `409 CONFLICT`: duplicate key or invalid state transition.

## 6. MCP Tool Usage & Safety

- Connect over Streamable HTTP to `https://api.scace.io/mcp`.
- Call `initialize`, then `tools/list` to discover the caller's live role- and policy-filtered tools.
- Respect organization execution policies (`READ_ONLY`, `DRAFT_ONLY`, `APPROVAL_REQUIRED`, `DIRECT_ALLOWED`).
- Retain returned `action.id` values on mutations so changes can be audited via `mcp_get_action` or reverted via `mcp_undo_action`.
- For full MCP governance rules, read `https://docs.scace.io/docs/mcp-governance.md`.
