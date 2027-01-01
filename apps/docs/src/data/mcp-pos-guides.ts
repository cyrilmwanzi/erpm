import type { GuidePage } from "./guide-types.js";

export const USER_MCP_POS_GUIDES: GuidePage[] = [
  {
    slug: "user-workspace-guide",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "User Guides",
    title: "Workspace & Daily Operations",
    seoTitle: "Scace User Guide — Workspaces, Branches, Inventory & Billing",
    seoDescription:
      "Learn how operators, branch managers, and admins set up organizations, manage FEFO stock, run shifts, and settle invoices in Scace.",
    schemaType: "HowTo",
    subtitle: "End-to-end guide to organizations, branches, inventory, procurement, shifts, and M-Pesa billing",
    lead: "Scace brings multi-branch inventory, point-of-sale checkout, procurement, manufacturing, workforce shifts, and M-Pesa collections into one organization workspace at https://app.scace.io.",
    sections: [
      {
        id: "workspace-onboarding",
        heading: "1. Organizations, Branches & Team Roles",
        paragraphs: [
          "Every company operates inside an isolated Organization workspace. Owners and administrators configure company details, currency (default KES), timezone, tax defaults, and branch warehouses or retail locations before inviting team members.",
        ],
        definitions: [
          {
            term: "Organization Roles",
            description:
              "Assign owner, admin, manager, member, or viewer roles per user. Sensitive controls like M-Pesa Daraja keys, SSO setup, and MCP governance remain restricted to owners and admins.",
          },
          {
            term: "Multi-Branch Topology",
            description:
              "Create warehouses and retail branches with GPS coordinates and geofence radii. Inventory lots, POS terminals, and staff shifts scope cleanly to each branch.",
          },
          {
            term: "Approval Inbox",
            description:
              "Branch managers review shift attendance exceptions, work-item sign-offs, stock transfer requests, and shift swaps in one unified Manager Approval queue.",
          },
        ],
      },
      {
        id: "core-daily-workflows",
        heading: "2. Core Daily Operational Workflows",
        table: {
          headers: ["Workflow", "Who Uses It", "What Happens in Scace"],
          rows: [
            [
              "Catalog & FEFO Stock",
              "Inventory & Warehouse",
              "Track perishable batches by expiry date, enforce First-Expired-First-Out picking, and quarantine expired lots automatically.",
            ],
            [
              "Inter-Branch Transfers",
              "Branch & Warehouse",
              "Request stock replenishment, approve & reserve source inventory, print A4 PDF/CSV packing lists, and receive with variance notes.",
            ],
            [
              "Procurement & Bills",
              "Purchasing & Finance",
              "Issue purchase orders to suppliers, log goods receipts into branch lots, and reconcile vendor bills.",
            ],
            [
              "POS & M-Pesa Sales",
              "Cashiers & Supervisors",
              "Pair store registers to https://api.scace.io, accept Cash or M-Pesa STK Push payments, print receipts, and close shift Z-reports.",
            ],
            [
              "Workforce Shifts",
              "Managers & Operators",
              "Publish weekly rosters, verify geofenced clock-ins, complete shift checklists, and lock approved payroll periods.",
            ],
          ],
        },
      },
      {
        id: "billing-and-trials",
        heading: "3. Free Trials, Plans & M-Pesa Billing",
        paragraphs: [
          "New workspaces start automatically on a free trial with full operational access. If a trial or subscription invoice passes its due date, Scace enters a grace window before restricting mutations until an administrator settles the renewal invoice via M-Pesa.",
        ],
        callout: {
          title: "Need API Automation or AI Agents?",
          body: "Connect external AI assistants via the MCP tab (https://api.scace.io/mcp), pair store hardware via the POS tab, or explore all REST endpoints at docs.scace.io/api.",
          tone: "info",
        },
      },
    ],
  },
  {
    slug: "mcp-overview",
    tab: "mcp",
    groupId: "mcp-guides",
    groupTitle: "MCP Server & AI Agents",
    title: "MCP Connection & Tools Catalog",
    seoTitle: "Scace MCP Server Guide — Connect AI Assistants via api.scace.io",
    seoDescription:
      "Connect Claude Desktop, Cursor, VS Code, or custom AI agents to the Scace MCP server at https://api.scace.io/mcp with governed tools.",
    schemaType: "TechArticle",
    subtitle: "Streamable HTTP MCP server at https://api.scace.io/mcp with live ERP tools and governance",
    lead: "Scace hosts a production Model Context Protocol (MCP) server directly inside the platform API at https://api.scace.io/mcp. AI assistants and automation agents can inspect schedules, manage work items, coordinate stock transfers, and stage governed actions with full audit trails and rollback support.",
    sections: [
      {
        id: "mcp-transport-flow",
        heading: "1. Connection Architecture & Transport",
        paragraphs: [
          "The Scace MCP server implements JSON-RPC 2.0 over Streamable HTTP (protocol version 2025-03-26, server name scace-erp-mcp). Every connection authenticates via OAuth 2.1 PKCE or a scoped Personal Access Token (scace_pat_*), enforces organization isolation, and evaluates your organization's MCP Security Policy before running or staging any tool.",
        ],
        diagram: {
          title: "MCP REQUEST & GOVERNANCE FLOW",
          content: `AI Client (Claude / Cursor / VS Code / Custom Agent)
  │
  ├─ 1. Discovery (optional OAuth): GET https://api.scace.io/.well-known/oauth-protected-resource
  ├─ 2. Browser PKCE Consent:       https://auth.scace.io/oauth/consent
  ├─ 3. POST https://api.scace.io/mcp  (Authorization: Bearer <token> + X-Organization-Id)
  │
  ▼
Scace MCP Server (scace-erp-mcp · streamable-http)
  ├─ Policy Gate: Organization McpSecurityPolicy + Per-Client McpClientRule
  ├─ Mode Check:  READ_ONLY | DRAFT_ONLY | APPROVAL_REQUIRED | DIRECT_ALLOWED
  ├─ Action Log:  Captures input, before/after snapshot, and Mcp-Session-Id
  └─ Execution:   Commits live ERP change OR stages Draft for human approval`,
        },
        table: {
          headers: ["Property", "Production Value", "Notes"],
          rows: [
            ["MCP Endpoint", "https://api.scace.io/mcp", "Supports JSON-RPC POST (initialize, tools/list, tools/call, ping) and GET summary"],
            ["Transport", "streamable-http", "Stateful session correlation returned via Mcp-Session-Id response header"],
            ["Protocol Version", "2025-03-26", "Negotiated automatically during initialize handshake"],
            ["Organization Header", "X-Organization-Id", "Required when caller token spans multiple organizations; optional if token is org-pinned"],
            ["REST Governance API", "https://api.scace.io/api/v1/mcp/*", "Configure policies, client rules, inspect drafts, approve, publish, and undo"],
          ],
        },
      },
      {
        id: "mcp-initialize-verify",
        heading: "2. Quick Connection Verification (cURL)",
        paragraphs: [
          "Verify reachability and inspect the exposed tool schemas against https://api.scace.io/mcp using a Personal Access Token or OAuth 2.1 access token with the mcp:read permission.",
        ],
        codeBlocks: [
          {
            language: "bash",
            label: "INITIALIZE & LIST MCP TOOLS",
            code: `curl -X POST https://api.scace.io/mcp \\
  -H "Authorization: Bearer $SCACE_ACCESS_TOKEN" \\
  -H "X-Organization-Id: org_01J9XYZ" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
      "protocolVersion": "2025-03-26",
      "clientInfo": { "name": "scace-cli-check", "version": "1.0.0" }
    }
  }'

curl -X POST https://api.scace.io/mcp \\
  -H "Authorization: Bearer $SCACE_ACCESS_TOKEN" \\
  -H "X-Organization-Id: org_01J9XYZ" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'`,
          },
        ],
      },
      {
        id: "mcp-tools-catalog",
        heading: "3. Built-In MCP Tools Reference",
        paragraphs: [
          "Every tool enforces both the caller's role/token scopes and the active MCP execution policy. Reversible mutation tools capture before/after snapshots so managers can inspect or undo AI actions safely.",
        ],
        table: {
          headers: ["Category", "Available Tools", "Reversible / Governed"],
          rows: [
            [
              "MCP Governance",
              "mcp_list_actions, mcp_get_action, mcp_get_policy, mcp_undo_action",
              "Inspect staged drafts, policy & roll back executed/published actions via mcp:undo",
            ],
            [
              "Organization & Locations",
              "organization_get_details, organization_update_settings, organization_list_members, location_list_locations, location_get_location, location_create_location",
              "Manage org settings, members, and warehouse/retail locations with undo",
            ],
            [
              "Catalog, Items & Services",
              "item_list_items, item_get_item, item_create_item, item_update_item, service_list_services, service_create_service",
              "Create/update catalog items and non-inventory services with rollback snapshots",
            ],
            [
              "Staff, Shifts & Templates",
              "staff_list_staff, staff_get_staff, staff_create_staff, shift_get_policy, shift_get_workspace, shift_list_availability, shift_check_conflicts, shift_list_shifts, shift_get_shift, shift_list_templates, shift_create_template, shift_update_template, shift_attendance_exceptions, shift_list_swaps, shift_create_shift, shift_update_shift, shift_reassign_shift, shift_generate_roster, shift_publish_shifts, shift_cancel_shift, shift_review_swap, shift_review_attendance, shift_acknowledge_handover, timesheet_lock_period",
              "Full staff onboarding, recurring shift templates, rostering, attendance & timesheet locking",
            ],
            [
              "User Tasks & Approvals",
              "work_item_list_tasks, work_item_get_task, work_item_create_task, work_item_update_task, work_item_assign_task, work_item_update_status, work_item_submit_review, work_item_review, staff_workload_overview, staff_assign_balanced_load, manager_list_approvals, manager_batch_decide_approvals",
              "Schedule, assign, track & review user tasks with rollback and workload balancing",
            ],
            [
              "Inventory & Procurement",
              "inventory_list_balances, inventory_list_movements, inventory_adjust_stock, inventory_list_transfer_requests, inventory_create_transfer_request, inventory_submit_transfer_request, inventory_review_transfer_request, inventory_list_transfers, inventory_get_transfer, inventory_get_packing_list, inventory_dispatch_transfer, inventory_receive_transfer, procurement_list_suppliers, procurement_list_purchase_orders, procurement_get_purchase_order, procurement_create_purchase_order, procurement_submit_purchase_order, procurement_cancel_purchase_order, procurement_receive_goods",
              "Stock adjustments, inter-branch FEFO transfers, purchase orders, and goods receiving",
            ],
          ],
        },
      },
    ],
  },
  {
    slug: "mcp-authentication",
    tab: "mcp",
    groupId: "mcp-guides",
    groupTitle: "MCP Server & AI Agents",
    title: "MCP Authentication & Client Setup",
    seoTitle: "MCP Authentication — OAuth 2.1, PATs & Client Configs | Scace Docs",
    seoDescription:
      "Configure OAuth 2.1 PKCE discovery or scoped PAT credentials for Claude Desktop, Cursor, VS Code, and custom MCP clients on api.scace.io.",
    schemaType: "HowTo",
    subtitle: "OAuth 2.1 discovery, scoped PATs, and copy-paste configs for Claude Desktop, Cursor & VS Code",
    lead: "Scace supports both interactive OAuth 2.1 PKCE discovery (for modern MCP hosts that sign users in through https://auth.scace.io) and Personal Access Tokens (for headless scripts, CI copilots, or clients using custom Bearer headers).",
    sections: [
      {
        id: "mcp-oauth-discovery",
        heading: "1. OAuth 2.1 PKCE Discovery Endpoints",
        paragraphs: [
          "MCP-compatible OAuth 2.1 clients automatically discover Scace's authorization server metadata when connecting to https://api.scace.io/mcp. When unauthenticated, https://api.scace.io/mcp responds with HTTP 401 and a WWW-Authenticate header pointing to RFC 9728 protected-resource metadata.",
        ],
        table: {
          headers: ["Discovery Endpoint", "Specification", "Purpose"],
          rows: [
            [
              "GET https://api.scace.io/.well-known/oauth-protected-resource",
              "RFC 9728",
              "Advertises authorization_servers and required scopes for api.scace.io/mcp",
            ],
            [
              "GET https://api.scace.io/.well-known/oauth-authorization-server",
              "RFC 8414",
              "Returns authorization_endpoint (auth.scace.io/oauth/consent), token_endpoint, and PKCE S256 support",
            ],
            [
              "POST https://api.scace.io/api/v1/oauth/register",
              "RFC 7591",
              "Dynamic client registration or manage organization OAuth clients in https://app.scace.io",
            ],
          ],
        },
        definitions: [
          {
            term: "Recommended MCP OAuth Scopes",
            description:
              "Grant only the permissions the assistant needs: mcp:read mcp:stageDraft (safe read + draft staging), adding mcp:execute mcp:publish mcp:undo or domain scopes such as workShift:read, workShift:write, inventory:read, inventory:transfer only when authorized.",
          },
          {
            term: "Personal Access Tokens (scace_pat_*)",
            description:
              "Generate a PAT under Settings -> Developer Tokens in https://app.scace.io, bind it to a single organizationId, and assign minimal MCP & domain scopes. Rotate or revoke tokens immediately if compromised.",
          },
        ],
      },
      {
        id: "mcp-claude-cursor-vscode",
        heading: "2. Client Configurations (Claude, Cursor & VS Code)",
        paragraphs: [
          "Add Scace's Streamable HTTP MCP server URL directly in Cursor, VS Code, or Claude Desktop. Replace org_01J9XYZ with your target Organization ID when using multi-organization credentials.",
        ],
        codeBlocks: [
          {
            language: "json",
            label: "CURSOR (.cursor/mcp.json)",
            code: `{
  "mcpServers": {
    "scace-erp": {
      "url": "https://api.scace.io/mcp",
      "headers": {
        "Authorization": "Bearer \${env:SCACE_PAT}",
        "X-Organization-Id": "org_01J9XYZ"
      }
    }
  }
}`,
          },
          {
            language: "json",
            label: "VS CODE (.vscode/mcp.json)",
            code: `{
  "inputs": [
    {
      "id": "scace-pat",
      "type": "promptString",
      "description": "Scace Personal Access Token (scace_pat_...)",
      "password": true
    }
  ],
  "servers": {
    "scace-erp": {
      "type": "http",
      "url": "https://api.scace.io/mcp",
      "headers": {
        "Authorization": "Bearer \${input:scace-pat}",
        "X-Organization-Id": "org_01J9XYZ"
      }
    }
  }
}`,
          },
          {
            language: "json",
            label: "CLAUDE DESKTOP (claude_desktop_config.json via mcp-remote)",
            code: `{
  "mcpServers": {
    "scace-erp": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://api.scace.io/mcp",
        "--header",
        "Authorization: Bearer \${SCACE_PAT}",
        "--header",
        "X-Organization-Id: org_01J9XYZ"
      ]
    }
  }
}`,
          },
        ],
      },
      {
        id: "mcp-auth-troubleshooting",
        heading: "3. Common Authentication Checks",
        bullets: [
          "If /mcp returns 403 Organization context required, include the X-Organization-Id header or pin the PAT to a single organization.",
          "If /mcp returns 403 Missing mcp:read permission, ensure your member role and token grantedScopes include mcp:read.",
          "If tools/list returns an empty or restricted set, check whether an admin has disabled MCP or configured a per-client allowlist under /api/v1/mcp/client-rules.",
        ],
      },
    ],
  },
  {
    slug: "mcp-governance",
    tab: "mcp",
    groupId: "mcp-guides",
    groupTitle: "MCP Server & AI Agents",
    title: "MCP Governance, Drafts & Undo",
    seoTitle: "MCP Security Policy, Draft Approvals & Rollback | Scace Docs",
    seoDescription:
      "Control how AI assistants execute changes on api.scace.io using READ_ONLY, DRAFT_ONLY, APPROVAL_REQUIRED modes, human reviews, and one-click undo.",
    schemaType: "TechArticle",
    subtitle: "Execution modes, per-client tool allowlists, staged drafts, human approvals, and immutable undo",
    lead: "Scace never forces an all-or-nothing choice between blocking AI assistants or giving them unrestricted write access. Organization admins enforce granular execution policies, stage AI proposals as reviewable drafts, and undo executed changes cleanly.",
    sections: [
      {
        id: "mcp-execution-modes",
        heading: "1. Organization Execution Modes",
        paragraphs: [
          "Configure your organization's default MCP policy via Settings -> Integrations -> MCP Policy in https://app.scace.io or PUT https://api.scace.io/api/v1/mcp/policy (requires mcp:configure).",
        ],
        table: {
          headers: ["Execution Mode", "Read Tools", "Mutation Tools Behavior"],
          rows: [
            ["READ_ONLY", "Allowed", "All mutation tools blocked; agents can only query live operational state."],
            ["DRAFT_ONLY", "Allowed", "All mutations are staged as DRAFT records and never modify ERP data until reviewed and published."],
            ["APPROVAL_REQUIRED", "Allowed", "Mutations enter PENDING_APPROVAL and require an authorized human reviewer before execution."],
            ["DIRECT_ALLOWED", "Allowed", "Permitted mutations execute immediately unless listed in highRiskTools or blocked by client rules."],
          ],
        },
        codeBlocks: [
          {
            language: "typescript",
            label: "CONFIGURE MCP ORGANIZATION POLICY (@scace/sdk)",
            code: `await sdk.mcp.upsertPolicy({
  mcpEnabled: true,
  defaultExecutionMode: "DRAFT_ONLY",
  requireHumanApprovalForPublish: true,
  requireHumanApprovalForUndo: false,
  allowServicePrincipalDirectExecute: false,
  allowDraftStagedActions: true,
  highRiskTools: ["timesheet_lock_period", "inventory_dispatch_transfer"],
  deniedTools: [],
  maxBatchSize: 25,
  draftTtlHours: 72,
  logReadTools: true,
});`,
          },
        ],
      },
      {
        id: "mcp-client-rules",
        heading: "2. Per-Client Rules & Tool Allowlists",
        paragraphs: [
          "Override the organization default for specific OAuth2 clients or Personal Access Tokens via PUT https://api.scace.io/api/v1/mcp/client-rules. For example, allow a rostering copilot direct shift edits while keeping billing or inventory dispatches draft-only.",
        ],
        codeBlocks: [
          {
            language: "json",
            label: "PER-CLIENT RULE PAYLOAD",
            code: `{
  "principalType": "PAT",
  "patId": "pat_01J9ROSTER",
  "isActive": true,
  "executionMode": "APPROVAL_REQUIRED",
  "allowedTools": [
    "shift_list_availability",
    "shift_check_conflicts",
    "shift_generate_roster",
    "shift_create_shift",
    "mcp_list_actions"
  ],
  "requireApprovalForTools": ["shift_publish_shifts"],
  "maxBatchSize": 20,
  "notes": "Scheduling assistant scoped strictly to shift planning"
}`,
          },
        ],
      },
      {
        id: "mcp-draft-lifecycle-undo",
        heading: "3. Draft Review, Publishing & Undo Lifecycle",
        diagram: {
          title: "MCP ACTION & ROLLBACK STATE MACHINE",
          content: `tools/call (mutation)
  ├── DIRECT_ALLOWED ──► EXECUTED ────────────────────────┐
  │                                                       ├──► mcp_undo_action ──► UNDONE
  └── DRAFT_ONLY / APPROVAL_REQUIRED                      │
        └── DRAFT ──► PENDING_APPROVAL ──► APPROVED ──► PUBLISHED`,
        },
        paragraphs: [
          "When an AI client proposes changes under DRAFT_ONLY or APPROVAL_REQUIRED, Scace validates inputs, previews the operational impact, and stores a draft record expiring after draftTtlHours. Managers inspect staged payloads via mcp_list_actions or GET /api/v1/mcp/actions, approve and publish them, or undo previously committed actions using captured before/after snapshots.",
        ],
        table: {
          headers: ["Permission Scope", "Allowed Operation"],
          rows: [
            ["mcp:read", "Connect to /mcp, list tools, read policy & client rules, view staged/executed action logs"],
            ["mcp:stageDraft", "Stage proposed tool mutations as reviewable DRAFT actions"],
            ["mcp:execute", "Run tool calls directly when permitted by organization policy and client rules"],
            ["mcp:publish", "Review and publish approved DRAFT / PENDING_APPROVAL actions to live ERP records"],
            ["mcp:undo", "Roll back reversible EXECUTED or PUBLISHED actions cleanly"],
            ["mcp:configure", "Modify organization MCP policy and per-client OAuth/PAT tool rules"],
          ],
        },
      },
    ],
  },
  {
    slug: "agentic-development",
    tab: "mcp",
    groupId: "mcp-guides",
    groupTitle: "MCP Server & AI Agents",
    title: "Agentic Development & AI Discovery",
    seoTitle: "Scace Agentic Development — llms.txt, OpenAPI 3.1, Markdown & MCP",
    seoDescription:
      "Configure Claude Code, Cursor, Codex, Windsurf, Copilot, Gemini CLI, and custom AI agents to consume Scace docs via llms.txt, Markdown routes, AGENTS.md, OpenAPI 3.1, and MCP.",
    schemaType: "HowTo",
    subtitle: "Machine-readable endpoints, Markdown content negotiation, AGENTS.md, OpenAPI 3.1, and universal agent discovery",
    lead: "Every page on Scace Docs is built for both human engineers and autonomous coding agents. Fetch clean Markdown directly via .md URLs or Accept: text/markdown negotiation, bootstrap context with /llms.txt and /AGENTS.md, generate typed clients from /openapi.json, or execute governed ERP actions through https://api.scace.io/mcp.",
    sections: [
      {
        id: "agent-discovery-endpoints",
        heading: "1. Machine-Readable Discovery Endpoints",
        paragraphs: [
          "All discovery artifacts are served with permissive CORS headers (Access-Control-Allow-Origin: *) and regenerated automatically from live NestJS controllers and guide sources.",
        ],
        table: {
          headers: ["Endpoint", "Format", "Best For"],
          rows: [
            ["/llms.txt", "text/plain (Markdown index)", "Compact index of every guide and API namespace following the llmstxt.org standard"],
            ["/llms-full.txt", "text/plain (Markdown dump)", "Single-fetch full corpus of all guides and REST API reference signatures for long-context agents"],
            ["/AGENTS.md", "text/markdown", "Drop-in coding agent rules covering auth, X-Organization-Id, @scace/sdk, MCP governance, and errors"],
            ["/openapi.json", "application/openapi+json", "OpenAPI 3.1.0 spec auto-generated from live controllers for codegen, tool calling, and validation"],
            ["/api-catalog.json", "application/json", "Rich AST-extracted endpoint catalog including @scace/sdk method names, permissions, and sample bodies"],
            ["/agent-index.json", "application/json", "Lightweight search index with titles, summaries, .md URLs, and approximate token counts for RAG agents"],
            ["/mcp.json", "application/json", "Ready-to-import Streamable HTTP MCP server descriptor for https://api.scace.io/mcp"],
            ["/.well-known/agent.json", "application/json", "Universal agent discovery card advertising docs, OpenAPI, llms.txt, and MCP endpoints"],
          ],
        },
      },
      {
        id: "markdown-content-negotiation",
        heading: "2. Markdown Routes & Content Negotiation",
        paragraphs: [
          "Avoid scraping HTML chrome. Any documentation guide or API namespace can be retrieved as clean Markdown in three interchangeable ways:",
        ],
        bullets: [
          "Append .md to any route: /index.md, /api.md, /docs/<slug>.md, or /api/<namespace>.md.",
          "Send Accept: text/markdown on standard URLs (e.g., GET /docs/mcp-overview or GET /api/orders); responses include Vary: Accept and Content-Type: text/markdown.",
          "Pass ?format=md on any HTML doc route when your HTTP tool cannot set custom Accept headers.",
          "Inspect RFC 8288 Link response headers on HTML pages to discover alternate Markdown, /llms.txt, and /openapi.json automatically.",
        ],
        codeBlocks: [
          {
            language: "bash",
            label: "FETCH CLEAN MARKDOWN WITH CURL",
            code: `# Option 1: Direct .md URL
curl https://docs.scace.io/docs/agentic-development.md

# Option 2: HTTP content negotiation
curl -H "Accept: text/markdown" https://docs.scace.io/api/orders

# Option 3: Query parameter fallback
curl "https://docs.scace.io/docs/authentication?format=md"`,
          },
        ],
      },
      {
        id: "coding-agent-configs",
        heading: "3. Using Scace Docs in Coding Agents",
        definitions: [
          {
            term: "Claude Code, Codex & Gemini CLI",
            description:
              "Copy https://docs.scace.io/AGENTS.md into your repository instructions or reference https://docs.scace.io/llms.txt in your task prompt so the agent uses verified @scace/sdk methods, X-Organization-Id headers, and integer minor units.",
          },
          {
            term: "Cursor & Windsurf",
            description:
              "Add https://docs.scace.io/llms.txt as a Docs source in IDE settings and import https://docs.scace.io/mcp.json into your MCP configuration to let the agent query docs and interact with live org tools.",
          },
          {
            term: "Custom Tool-Calling & RAG Agents",
            description:
              "Ingest /agent-index.json to pick only relevant .md URLs by category and token estimate, or load /openapi.json directly into your function-calling schema registry.",
          },
        ],
        codeBlocks: [
          {
            language: "json",
            label: "READY-TO-USE MCP.JSON (https://docs.scace.io/mcp.json)",
            code: `{
  "mcpServers": {
    "scace-erp": {
      "type": "http",
      "url": "https://api.scace.io/mcp",
      "headers": {
        "Authorization": "Bearer \${SCACE_ACCESS_TOKEN}",
        "X-Organization-Id": "\${SCACE_ORGANIZATION_ID}"
      }
    }
  }
}`,
          },
          {
            language: "bash",
            label: "DOWNLOAD AGENTS.MD & OPENAPI.JSON LOCALLY",
            code: `curl -fsSL https://docs.scace.io/AGENTS.md -o AGENTS.scace.md
curl -fsSL https://docs.scace.io/openapi.json -o scace.openapi.json`,
          },
        ],
      },
      {
        id: "agent-safety-conventions",
        heading: "4. Agent Safety & Development Rules",
        bullets: [
          "Never hardcode PATs or OAuth secrets; read tokens from environment variables (SCACE_PAT, SCACE_ACCESS_TOKEN).",
          "Always include X-Organization-Id when operating with multi-org tokens to guarantee strict tenant isolation.",
          "Prefer minor-unit integers for currency fields (e.g., 25000 = 250.00 KES) and ISO-8601 UTC timestamps ending in Z.",
          "On MCP mutations, default to draft/approval workflows unless the organization policy explicitly permits direct execution, and retain actionId values for mcp_undo_action rollbacks.",
          "Check HTTP 402 (billing locked) and HTTP 403 (role/scope intersection) gracefully using the standard error envelope fields code and requestId.",
        ],
      },
    ],
  },
  {
    slug: "pos-overview",
    tab: "pos",
    groupId: "pos-guides",
    groupTitle: "Point of Sale (POS)",
    title: "POS Architecture & Editions",
    seoTitle: "Scace POS Guide — Desktop & Web Point of Sale | Scace Docs",
    seoDescription:
      "Understand Scace Desktop (Windows/macOS/Linux) and Web POS editions, branch pinning, and two-layer device + cashier authentication.",
    schemaType: "TechArticle",
    subtitle: "Desktop and browser POS apps connected to https://api.scace.io with branch pinning and PIN security",
    lead: "The Scace Point of Sale (POS) runs both as a native desktop register application (with direct USB/Serial hardware access and OS keychain credential storage) and as an instant web POS in Chrome or Edge. Both editions share live branch inventory, FEFO lot allocation, and instant M-Pesa STK Push settlement.",
    sections: [
      {
        id: "pos-editions",
        heading: "1. Desktop POS vs. Web Browser POS",
        table: {
          headers: ["Capability", "Scace Desktop POS", "Scace Web POS"],
          rows: [
            [
              "Cloud Endpoint",
              "https://api.scace.io (configured per register)",
              "https://api.scace.io via @scace/sdk",
            ],
            [
              "Authentication Model",
              "Hardware Device Pairing (scace_dev_*) + Cashier PIN (scace_dchk_*) or OAuth2 Device Flow",
              "Scace Web OAuth2 PKCE Sign-In + Organization & Branch Selector",
            ],
            [
              "Credential Storage",
              "Encrypted OS Keychain (macOS Keychain, Windows Credential Manager, Linux Secret Service)",
              "In-memory / browser session storage",
            ],
            [
              "Thermal Receipt Printers",
              "Native USB, OS Serial COM/tty ports, and LAN ESC/POS printers",
              "Web Serial API ESC/POS (Chrome / Edge desktop) + browser print fallback",
            ],
            [
              "Cash Drawer & Scanners",
              "Automatic RJ12 cash drawer kick + USB HID / Serial barcode scanners",
              "RJ12 kick over Web Serial + USB HID keyboard-wedge & camera barcode scan",
            ],
          ],
        },
      },
      {
        id: "pos-security-architecture",
        heading: "2. Two-Layer Terminal & Cashier Authentication",
        paragraphs: [
          "Shared store counters cannot rely on a single browser login left unlocked all day. Scace Desktop POS separates machine identity from cashier identity so the counter hardware stays paired to its branch while cashiers lock and switch registers in seconds using a personal PIN or badge.",
        ],
        diagram: {
          title: "DUAL-LAYER POS SECURITY MODEL",
          content: `┌─────────────────────────────────────────────────────────────────────┐
│ Layer 1 — Register Hardware Credential (Authorization: Bearer ...)  │
│   Issued once via 8-char Pairing Code -> scace_dev_* token           │
│   Pinned to: Organization + Single Branch Location + allowedScopes   │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ combines on every checkout / scan
┌──────────────────────────────────▼──────────────────────────────────┐
│ Layer 2 — Cashier Shift Session (X-Device-Checkin-Token: ...)       │
│   Opened via 4-12 digit Staff PIN or Badge -> scace_dchk_* token     │
│   TTL: 15-1440 min · Idle Auto-Lock: 0-480 min                       │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ server intersects scopes
                                   ▼
   Effective Permissions = Staff Role Permissions  ∩  Device allowedScopes`,
        },
        callout: {
          title: "Strict Branch Isolation & Least Privilege",
          body: "Because effective permissions are the intersection of the cashier's role and the terminal's allowedScopes, even an admin signing into a front-counter POS terminal cannot accidentally edit company billing or API keys from the till.",
          tone: "info",
        },
      },
    ],
  },
  {
    slug: "pos-setup",
    tab: "pos",
    groupId: "pos-guides",
    groupTitle: "Point of Sale (POS)",
    title: "Connect & Configure the POS App",
    seoTitle: "How to Connect & Pair the Scace POS App to api.scace.io",
    seoDescription:
      "Step-by-step instructions to register a POS terminal, generate an 8-character pairing code, configure api.scace.io, and set PIN lock rules.",
    schemaType: "HowTo",
    subtitle: "Step-by-step terminal registration, pairing code enrollment, API URL configuration, and scope policies",
    lead: "Follow this setup checklist to connect a new store register or replace an existing terminal against https://api.scace.io and https://auth.scace.io.",
    sections: [
      {
        id: "step-register-device",
        heading: "1. Register the Terminal in Scace ERP",
        paragraphs: [
          "An administrator or branch manager must first create the terminal record in Scace ERP (https://app.scace.io under Branches & Devices) or via POST https://api.scace.io/api/v1/devices. Each terminal is assigned a branch locationId, a deviceCode (such as POS-MAIN-01), idle lock duration, and allowedScopes.",
        ],
        codeBlocks: [
          {
            language: "json",
            label: "RECOMMENDED POS_TERMINAL REGISTRATION PAYLOAD",
            code: `{
  "locationId": "loc_nairobi_cbd",
  "deviceType": "POS_TERMINAL",
  "deviceCode": "POS-CBD-01",
  "name": "Front Counter Register 1",
  "idleTimeoutMinutes": 15,
  "allowedScopes": [
    "item:read",
    "inventory:read",
    "customer:read",
    "customer:create",
    "order:read",
    "order:create",
    "order:update",
    "payment:create",
    "mpesa:initiate",
    "mpesa:read",
    "device:checkin",
    "workShift:read",
    "workShift:clockIn"
  ]
}`,
          },
        ],
        bullets: [
          "Creating or rotating pairing credentials generates an 8-character alphanumeric Setup Code (e.g. K7M9-P2XQ) plus a Scace setup token (scace_dsetup_*) valid for 15 minutes.",
          "Staff cashiers who will check into the register must have a 4–12 digit PIN or badgeCode configured on their staff profile in your organization.",
        ],
      },
      {
        id: "step-pair-desktop-pos",
        heading: "2. Configure API Host & Pair the POS App",
        paragraphs: [
          "Launch the Scace POS application on the counter computer (or open the Web POS URL in Chrome/Edge) and verify the cloud connection points to https://api.scace.io.",
        ],
        table: {
          headers: ["Setting Field", "Value to Enter", "Where to Verify"],
          rows: [
            ["Scace API Host", "https://api.scace.io", "Settings -> Scace Cloud Connection -> Test Health"],
            ["Auth Portal URL", "https://auth.scace.io", "Used for OAuth2 PKCE / Device Code sign-in"],
            ["Pairing Code", "8-character setupCode (e.g. K7M9P2XQ)", "Shown once on device creation or Rotate Setup Code"],
            ["Register Number", "e.g. REG-01", "Appears on printed customer receipts and Z-reports"],
            ["Price List & Tax Rate", "e.g. Standard Retail · 16%", "Settings -> Register & Branch"],
          ],
        },
        bullets: [
          "In Desktop POS, click Pair Terminal, enter the 8-character Pairing Code (or paste the scace_dsetup_* token), and confirm. The terminal exchanges the code once at POST https://api.scace.io/api/v1/devices/pair and stores the long-lived scace_dev_* credential inside the OS keychain.",
          "Need user-level sign-in without a pre-issued pairing code? Desktop POS also supports Sign in with Browser (OAuth 2.0 Device Authorization Grant using client scace_pos via https://auth.scace.io/oauth/device) so an admin can authorize the terminal directly.",
          "In Web POS, click Sign in with Scace, authenticate on https://auth.scace.io, and choose the active Organization Workspace and Branch Location inside Settings -> Register & Branch.",
        ],
      },
      {
        id: "step-pin-lockout-security",
        heading: "3. Configure Idle Auto-Lock & Lockout Protection",
        paragraphs: [
          "Protect registers on busy retail floors using automatic screen locking and brute-force PIN throttling enforced by Scace API.",
        ],
        table: {
          headers: ["Security Control", "Behavior & Allowed Range"],
          rows: [
            ["Cashier Check-In TTL", "15 to 1,440 minutes (default 480 minutes / 8-hour shift)."],
            ["Idle Auto-Lock", "0 (disabled) to 480 minutes. Locks the screen and closes the cashier check-in session without unpairing the terminal."],
            ["Failed PIN Protection", "5 wrong PIN entries lock that staff member on the device for 15 minutes; 12 cumulative failures throttle the terminal for 5 minutes."],
            ["Lost or Retired Hardware", "Click Revoke / Unpair Terminal in Settings or revoke the device in https://app.scace.io to invalidate scace_dev_* immediately."],
          ],
        },
      },
    ],
  },
  {
    slug: "pos-hardware",
    tab: "pos",
    groupId: "pos-guides",
    groupTitle: "Point of Sale (POS)",
    title: "Printers, Cash Drawer & Scanners",
    seoTitle: "POS Hardware Setup — Thermal Printers, Cash Drawers & Scanners | Scace",
    seoDescription:
      "Connect USB, Serial, Network, or Web Serial ESC/POS thermal receipt printers, RJ12 cash drawers, and barcode scanners to Scace POS.",
    schemaType: "HowTo",
    subtitle: "Configure ESC/POS thermal printers, Web Serial, RJ12 cash drawers, receipt templates, and scanners",
    lead: "Scace POS prints crisp 58mm or 80mm thermal receipts, pops RJ12 cash drawers automatically on cash tender, queues offline print jobs for retry, and accepts instant USB HID or camera barcode scans.",
    sections: [
      {
        id: "printer-configuration",
        heading: "1. Connecting Thermal Receipt Printers",
        paragraphs: [
          "Open Settings -> Peripherals & Receipts inside the POS app to select your printer transport and verify output using Run Printer Diagnostics or Print Test Receipt.",
        ],
        table: {
          headers: ["Edition / Connection", "Supported Hardware", "Setup Steps"],
          rows: [
            [
              "Desktop — USB / Serial ESC/POS",
              "Epson TM-T88 / TM-T20, Star TSP143, Xprinter, Generic 80mm/58mm",
              "Plug in printer via USB or RS-232, select detected COM/tty serial port, set Baud Rate (9600 or 115200), and Save Settings.",
            ],
            [
              "Desktop — Network (LAN)",
              "Ethernet ESC/POS thermal printers (default TCP port 9100)",
              "Assign a static local IP to the printer on the store LAN, choose Network printer mode, and run Diagnostics.",
            ],
            [
              "Web POS — Web Serial API",
              "Chrome / Edge desktop browsers over USB-Serial or FTDI/CP210x",
              "Click Connect Web Serial Printer in Settings -> Peripherals & Receipts and grant browser port access once; use Reconnect on reload.",
            ],
          ],
        },
      },
      {
        id: "cash-drawer-and-receipts",
        heading: "2. Cash Drawer Kick & Receipt Customization",
        definitions: [
          {
            term: "Auto-Open Cash Drawer (RJ12)",
            description:
              "Connect the cash drawer RJ12 cable into the DK port on the back of your ESC/POS receipt printer. Enable Auto-Open Cash Drawer in Settings so completed cash sales automatically pulse pin 2/5 to pop the till.",
          },
          {
            term: "Receipt Template Editor",
            description:
              "Customize store name, branch address, tax PIN/VAT header, M-Pesa PayBill/Till instructions, paper width (58mm or 80mm), and footer messages via Customize Receipt in Settings.",
          },
          {
            term: "Print Queue & Retry Recovery",
            description:
              "If a printer runs out of paper or loses USB power mid-checkout, Scace POS records the failed PrintJob in the local Print Queue so cashiers can load paper and click Retry without losing the receipt.",
          },
        ],
      },
      {
        id: "barcode-scanners",
        heading: "3. Barcode Scanners (USB HID & Camera)",
        bullets: [
          "Standard USB/Bluetooth handheld scanners (Honeywell Xenon, Zebra DS2208, Sunmi) in HID Keyboard Wedge mode work zero-config whenever the register is unlocked—configure the scanner suffix as Enter/CR so scanned SKUs or barcodes add directly to the cart.",
          "On tablets or laptops without a physical scanner, click the camera scan icon in the POS search bar to decode EAN-13, UPC, and Code-128 barcodes.",
          "Verify scanner input at any time inside Settings using Trigger Test Scan.",
        ],
      },
    ],
  },
  {
    slug: "pos-operations",
    tab: "pos",
    groupId: "pos-guides",
    groupTitle: "Point of Sale (POS)",
    title: "Daily Cashier Operations & Z-Reports",
    seoTitle: "POS Cashier Guide — Checkout, M-Pesa STK Push & Z-Reports | Scace",
    seoDescription:
      "Operate daily sales on Scace POS: cashier PIN check-in, Cash & M-Pesa STK Push payments, held orders, preorders, stock requests, and Z-reports.",
    schemaType: "HowTo",
    subtitle: "Cashier PIN login, Cash and M-Pesa STK Push checkout, held orders, stock requests, and Z-reports",
    lead: "Once your register is paired to https://api.scace.io and peripherals are tested, cashiers run shifts with minimal clicks—scanning products, accepting Cash or M-Pesa STK Push, holding carts, and reconciling cash drawers with Z-reports.",
    sections: [
      {
        id: "cashier-shift-start",
        heading: "1. Opening a Shift & Switching Cashiers",
        bullets: [
          "Tap the register lock screen and enter your 4–12 digit staff PIN (or scan your badge). Scace verifies the PIN against POST /api/v1/devices/checkin and loads your effective branch permissions.",
          "Record opening float / drawer status when starting a shift so end-of-day variance matches counted cash.",
          "Step away safely by clicking Lock Terminal in the header—the machine stays paired while your cashier session closes.",
        ],
      },
      {
        id: "checkout-cash-mpesa",
        heading: "2. Selling Catalog Items, Cash & M-Pesa STK Push",
        definitions: [
          {
            term: "Catalog, Variants & Modifiers",
            description:
              "Search or scan items to add them to the order rail, pick product variants or modifier add-ons, apply authorized line discounts, and verify live branch stock levels.",
          },
          {
            term: "Cash Tender & Change Calculation",
            description:
              "Enter tendered banknotes or quick denominations, confirm calculated change, print the thermal receipt, and pop the cash drawer automatically.",
          },
          {
            term: "M-Pesa STK Push Checkout",
            description:
              "Ensure M-Pesa STK Push is enabled in Settings -> Payment & Mobile Money (with your organization's Daraja Till/PayBill configured in Scace). Enter the customer's 07.../254... phone number—Scace triggers STK Push and settles the order automatically upon Daraja callback confirmation.",
          },
        ],
      },
      {
        id: "held-orders-stock-zreport",
        heading: "3. Held Orders, Stock Requests & End-of-Shift Z-Reports",
        table: {
          headers: ["POS View / Tool", "Everyday Use Case"],
          rows: [
            ["Held Orders", "Park an in-progress customer basket while they grab another item and resume it later without re-scanning."],
            ["Pre-Orders", "Capture custom or make-to-order requests directly at the counter; Scace notifies production planners automatically."],
            ["Stock Requests", "Raise branch replenishment requests to central warehouses right from the POS when shelf inventory runs low."],
            ["Print Z-Report", "Generate and print the end-of-shift sales & payment channel breakdown (Cash vs. M-Pesa) and lock the register."],
          ],
        },
      },
    ],
  },
];
