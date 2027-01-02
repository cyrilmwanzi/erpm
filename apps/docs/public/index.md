# Scace Documentation

> Official Scace documentation for workspace operations, MCP AI agent integrations, POS hardware pairing, and the REST API / @scace/sdk reference.

## Agent & Machine-Readable Endpoints

| Resource | URL | Format |
| --- | --- | --- |
| LLMs Index | https://docs.scace.io/llms.txt | text/plain (Markdown index) |
| Full Documentation Dump | https://docs.scace.io/llms-full.txt | text/plain (Complete Markdown) |
| OpenAPI 3.1 Spec | https://docs.scace.io/openapi.json | application/openapi+json |
| API Catalog JSON | https://docs.scace.io/api-catalog.json | application/json |
| Agent Instructions | https://docs.scace.io/AGENTS.md | text/markdown |
| MCP Client Config | https://docs.scace.io/mcp.json | application/json |
| Agent Discovery Card | https://docs.scace.io/.well-known/agent.json | application/json |
| Agent Search Index | https://docs.scace.io/agent-index.json | application/json |

## Production Service Endpoints

| Service | URL | Purpose |
| --- | --- | --- |
| Scace API | https://api.scace.io | Core REST API (/api/v1/*) & @scace/sdk base URL |
| MCP Server | https://api.scace.io/mcp | Streamable HTTP JSON-RPC 2.0 endpoint for AI agents |
| Auth Portal | https://auth.scace.io | OAuth 2.1 PKCE consent, Device Code, Passkeys & SSO |
| ERP Web App | https://app.scace.io | Admin dashboard for inventory, shifts, POS, and MCP policy |

## Guides (37)

- [Workspace & Daily Operations](https://docs.scace.io/docs/user-workspace-guide.md): End-to-end guide to organizations, branches, inventory, procurement, shifts, and M-Pesa billing
- [MCP Connection & Tools Catalog](https://docs.scace.io/docs/mcp-overview.md): Streamable HTTP MCP server at https://api.scace.io/mcp with live ERP tools and governance
- [MCP Authentication & Client Setup](https://docs.scace.io/docs/mcp-authentication.md): OAuth 2.1 discovery, scoped PATs, and copy-paste configs for Claude Desktop, Cursor & VS Code
- [MCP Governance, Drafts & Undo](https://docs.scace.io/docs/mcp-governance.md): Execution modes, per-client tool allowlists, staged drafts, human approvals, and immutable undo
- [Agentic Development & AI Discovery](https://docs.scace.io/docs/agentic-development.md): Machine-readable endpoints, Markdown content negotiation, AGENTS.md, OpenAPI 3.1, and universal agent discovery
- [POS Architecture & Editions](https://docs.scace.io/docs/pos-overview.md): Desktop and browser POS apps connected to https://api.scace.io with branch pinning and PIN security
- [Connect & Configure the POS App](https://docs.scace.io/docs/pos-setup.md): Step-by-step terminal registration, pairing code enrollment, API URL configuration, and scope policies
- [Printers, Cash Drawer & Scanners](https://docs.scace.io/docs/pos-hardware.md): Configure ESC/POS thermal printers, Web Serial, RJ12 cash drawers, receipt templates, and scanners
- [Daily Cashier Operations & Z-Reports](https://docs.scace.io/docs/pos-operations.md): Cashier PIN login, Cash and M-Pesa STK Push checkout, held orders, stock requests, and Z-reports
- [System Overview](https://docs.scace.io/docs/overview.md): Multi-organization ERP backend, TypeScript SDK, and automated workflows
- [Quickstart](https://docs.scace.io/docs/quickstart.md): Configure your environment and execute your first authenticated API call
- [Monorepo Architecture](https://docs.scace.io/docs/architecture.md): Workspace packages, runtime boundaries, and Prisma isolation model
- [Test Mode](https://docs.scace.io/docs/test-mode.md): Local simulators, sandbox credentials, and safe non-production verification
- [Request Mode](https://docs.scace.io/docs/request-mode.md): Organization context headers, correlation IDs, and billing response metadata
- [Authentication](https://docs.scace.io/docs/authentication.md): Four unified authentication channels with RBAC and scope intersection
- [Object Structure](https://docs.scace.io/docs/object-structure.md): Consistent identifier formats, minor-unit monetary values, and timestamps
- [Pagination](https://docs.scace.io/docs/pagination.md): Cursor-based and offset-free traversal across high-volume endpoints
- [Webhooks](https://docs.scace.io/docs/webhooks.md): Real-time event delivery via the Communication Outbox and inbound M-Pesa callbacks
- [Organizations & RBAC](https://docs.scace.io/docs/organizations-rbac.md): Multi-organization workspaces, role hierarchy, invitations, and audit trails
- [Stock Expiry & FEFO](https://docs.scace.io/docs/inventory-expiry.md): Automated First-Expired-First-Out allocation, scheduled scans, and quarantine
- [Reporting & Outbox](https://docs.scace.io/docs/reporting-communications.md): Four operational report domains, CSV/JSON/PDF exports, and alert routing
- [Billing & Free Trials](https://docs.scace.io/docs/billing-governance.md): Auto-provisioned trials, grace windows, quotas, and system admin overrides
- [Temporal Workflows](https://docs.scace.io/docs/temporal-workflows.md): Global Temporal orchestration for organization schedules, lifecycles, and SLAs
- [M-Pesa Daraja Setup](https://docs.scace.io/docs/mpesa-daraja.md): Per-organization encrypted Daraja credentials, passkeys, and callback security
- [STK Push & C2B Flows](https://docs.scace.io/docs/c2b-stk-flows.md): Settling POS checkouts, B2B sales invoices, and order fulfillment deposits
- [Error Envelope & Codes](https://docs.scace.io/docs/error-codes.md): Uniform JSON error structure and HTTP status semantics
- [Isolation & Encryption](https://docs.scace.io/docs/security.md): Defense-in-depth protections across database, storage, and external webhooks
- [OAuth2, Devices & SSO](https://docs.scace.io/docs/oauth-sso.md): Machine-to-machine tokens, POS/Android device pairing, and Enterprise OIDC
- [Android App Authentication](https://docs.scace.io/docs/android-authentication.md): Passkeys (Credential Manager), Email & Password, 6-digit Email OTP, and OAuth2 PKCE for android.scace.io
- [Using @scace/sdk](https://docs.scace.io/docs/sdk-guide.md): Zero-dependency ESM & CommonJS client generated from live API controllers
- [Release History](https://docs.scace.io/docs/changelog.md): Platform milestones and API evolution
- [Troubleshooting & Limits](https://docs.scace.io/docs/support.md): Diagnostics, correlation IDs, and operational guidelines
- [Enterprise Shift Check-In, Work Items & Manager Approvals](https://docs.scace.io/docs/enterprise-shift-workitems-approvals.md): Policy-driven check-ins, geofencing, shift handovers, work-item review sign-off, and payroll period locks
- [Pre-Order Production, Restock Gate & Shift Scheduling](https://docs.scace.io/docs/preorder-production.md): Automated manager alerts, raw-material restock pauses, balanced staff shift assignment, and ready completion
- [Product Workflow & QC Customization](https://docs.scace.io/docs/product-workflow-customization.md): Rule-matched product workflow profiles, configurable QC checklists, and planned batch overrides.
- [Inter-Location Transfers & Packing Lists](https://docs.scace.io/docs/inventory-transfers.md): Approval-gated transfer requests, stock reservations, partial dispatch/receive with variance tracking, PDF/CSV packing lists, and MCP tools
- [CustomerMates CRM](https://docs.scace.io/docs/customermates-crm.md): Single-instance auto-provisioning, BYO overrides, Docker setup, and webhooks

## REST API Reference (840 endpoints / 76 namespaces)

- [API Directory (Markdown)](https://docs.scace.io/api.md)
- [OpenAPI 3.1 Specification](https://docs.scace.io/openapi.json)
