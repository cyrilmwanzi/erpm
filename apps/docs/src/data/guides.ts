export * from "./guide-types.js";
import type { GuideGroup, GuidePage, SidebarTabId } from "./guide-types.js";
import { USER_MCP_POS_GUIDES } from "./mcp-pos-guides.js";

export const GUIDE_GROUPS: GuideGroup[] = [
  {
    id: "user-guides",
    tab: "overview",
    title: "User Guides",
    defaultOpen: true,
    items: [
      { slug: "user-workspace-guide", title: "Workspace & Daily Operations" },
      { slug: "organizations-rbac", title: "Organizations & RBAC" },
      { slug: "enterprise-shift-workitems-approvals", title: "Enterprise Shifts & Approvals" },
      { slug: "preorder-production", title: "Pre-Order Production & Shifts" },
      { slug: "product-workflow-customization", title: "Product Workflow & QC" },
      { slug: "inventory-expiry", title: "Stock Expiry & FEFO" },
      { slug: "inventory-transfers", title: "Inter-Location Transfers" },
      { slug: "customermates-crm", title: "CustomerMates CRM" },
      { slug: "reporting-communications", title: "Reporting & Outbox" },
      { slug: "billing-governance", title: "Billing & Free Trials" },
    ],
  },
  {
    id: "getting-started",
    tab: "overview",
    title: "Platform Overview",
    defaultOpen: true,
    items: [
      { slug: "overview", title: "System Overview" },
      { slug: "quickstart", title: "Quickstart" },
      { slug: "architecture", title: "Architecture Topology" },
      { slug: "temporal-workflows", title: "Temporal Workflows" },
    ],
  },
  {
    id: "mcp-guides",
    tab: "mcp",
    title: "MCP Server & AI Agents",
    defaultOpen: true,
    items: [
      { slug: "mcp-overview", title: "MCP Connection & Tools" },
      { slug: "mcp-authentication", title: "OAuth 2.1, PATs & Client Setup" },
      { slug: "mcp-governance", title: "Governance, Drafts & Undo" },
      { slug: "agentic-development", title: "Agentic Dev & AI Discovery" },
    ],
  },
  {
    id: "pos-guides",
    tab: "pos",
    title: "Point of Sale (POS)",
    defaultOpen: true,
    items: [
      { slug: "pos-overview", title: "POS Architecture & Editions" },
      { slug: "pos-setup", title: "Connect & Configure POS" },
      { slug: "pos-hardware", title: "Printers, Drawer & Scanners" },
      { slug: "pos-operations", title: "Checkout & Z-Reports" },
    ],
  },
  {
    id: "api-fundamentals",
    tab: "api",
    title: "API Fundamentals",
    defaultOpen: true,
    items: [
      { slug: "test-mode", title: "Test Mode" },
      { slug: "request-mode", title: "Request Mode" },
      { slug: "authentication", title: "Authentication" },
      { slug: "object-structure", title: "Object Structure" },
      { slug: "pagination", title: "Pagination" },
      { slug: "webhooks", title: "Webhooks" },
    ],
  },
  {
    id: "payment",
    tab: "api",
    title: "Payment",
    defaultOpen: false,
    items: [
      { slug: "mpesa-daraja", title: "M-Pesa Daraja Setup" },
      { slug: "c2b-stk-flows", title: "STK Push & C2B Flows" },
    ],
  },
  {
    id: "error-codes",
    tab: "api",
    title: "Error Codes",
    defaultOpen: false,
    items: [
      { slug: "error-codes", title: "Error Envelope & Codes" },
    ],
  },
  {
    id: "security",
    tab: "api",
    title: "Security & Authentication",
    defaultOpen: false,
    items: [
      { slug: "security", title: "Isolation & Encryption" },
      { slug: "oauth-sso", title: "OAuth2, Devices & SSO" },
      { slug: "android-authentication", title: "Android App Authentication" },
    ],
  },
  {
    id: "sdk",
    tab: "api",
    title: "TypeScript SDK",
    defaultOpen: false,
    items: [
      { slug: "sdk-guide", title: "Using @scace/sdk" },
    ],
  },
  {
    id: "changelog",
    tab: "api",
    title: "Changelog",
    defaultOpen: false,
    items: [
      { slug: "changelog", title: "Release History" },
    ],
  },
  {
    id: "support",
    tab: "api",
    title: "Support",
    defaultOpen: false,
    items: [
      { slug: "support", title: "Troubleshooting & Limits" },
    ],
  },
];

const CORE_GUIDE_PAGES: GuidePage[] = [
  {
    slug: "overview",
    tab: "overview",
    groupId: "getting-started",
    groupTitle: "Getting Started",
    title: "System Overview",
    subtitle: "Multi-organization ERP backend, TypeScript SDK, and automated workflows",
    lead: "Scace is a modular, multi-organization ERP platform built on NestJS (Fastify), Prisma 7, PostgreSQL 18, Redis 7, and Better Auth Organizations. Every endpoint enforces strict organization data isolation, role- and scope-based access control, and subscription entitlements.",
    sections: [
      {
        id: "platform-capabilities",
        heading: "Core Platform Capabilities",
        paragraphs: [
          "The Scace API exposes 723 typed endpoints across 63 NestJS controllers covering catalog management, multi-location inventory with automated FEFO expiry tracking, procurement and vendor bills, manufacturing batches, POS and B2B order fulfillment, M-Pesa Daraja payments, MCP agent governance, scheduled reporting, communication webhooks, and organization billing.",
        ],
        definitions: [
          {
            term: "Organization Isolation",
            description:
              "Every organization-scoped route binds AsyncLocalStorage OrganizationContext and filters all Prisma queries automatically by the verified active organizationId.",
          },
          {
            term: "Unified Auth & Tokens",
            description:
              "Supports Better Auth browser sessions, Personal Access Tokens (scace_pat_*), OAuth2 client credentials, PKCE, RFC 8628 Device Flow, and Enterprise SAML/OIDC SSO.",
          },
          {
            term: "Automated SDK & Docs",
            description:
              "Both @scace/sdk and this documentation portal extract route signatures, Zod schemas, and permissions directly from controller TypeScript ASTs so reference docs never drift.",
          },
        ],
      },
      {
        id: "base-urls",
        heading: "Service Entry Points",
        table: {
          headers: ["Surface", "Base Path / Port", "Purpose"],
          rows: [
            ["API Root & Discovery", "GET /api/v1/health", "PostgreSQL, Redis, and RustFS storage readiness checks"],
            ["Better Auth", "/api/auth/*", "Email sign-up/sign-in, email verification, and organization switching"],
            ["Domain REST API", "/api/v1/*", "Organization-scoped ERP, billing, M-Pesa, reporting, and storage APIs"],
            ["OIDC / OAuth2", "/.well-known/openid-configuration", "OpenID discovery, JWKS public keys, authorize, token, and device endpoints"],
          ],
        },
      },
    ],
  },
  {
    slug: "quickstart",
    tab: "overview",
    groupId: "getting-started",
    groupTitle: "Getting Started",
    title: "Quickstart",
    subtitle: "Configure your environment and execute your first authenticated API call",
    lead: "Follow these steps to inspect live API health, create an organization workspace, and query resources using either cURL or the official @scace/sdk package.",
    sections: [
      {
        id: "verify-health",
        heading: "1. Initialize @scace/sdk & Verify Readiness",
        paragraphs: [
          "Install @scace/sdk and instantiate a shared client once with your base URL, authentication token, and organizationId. All remaining SDK examples in these guides assume this initialized sdk instance.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `import { createScaceClient } from "@scace/sdk";

export const sdk = createScaceClient({
  baseUrl: "https://api.scace.io",
  auth: { type: "pat", token: process.env.SCACE_PAT! },
  organizationId: "org_01J9XYZ",
});

const health = await sdk.health.check();`,
          },
          {
            language: "json",
            label: "JSON",
            code: `{
  "status": "ok",
  "timestamp": "2026-11-27T10:51:29.985Z",
  "services": {
    "postgres": "up",
    "redis": "up",
    "rustfs": "up"
  }
}`,
          },
        ],
      },
      {
        id: "authenticate-and-scope",
        heading: "2. Query Organization Resources",
        paragraphs: [
          "Once sdk is initialized, call any organization-scoped domain namespace directly without repeating client setup.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const overview = await sdk.organizations.getCurrentOrganization();
const items = await sdk.items.listItems({ limit: 25 });
console.log(overview.organization.name, items.items.length);`,
          },
        ],
      },
    ],
  },
  {
    slug: "architecture",
    tab: "overview",
    groupId: "getting-started",
    groupTitle: "Getting Started",
    title: "Monorepo Architecture",
    subtitle: "Workspace packages, runtime boundaries, and Prisma isolation model",
    lead: "Scace is structured as a Bun + Turborepo monorepo separating NestJS API services, Prisma database isolation, typed SDK distribution, and this TanStack Start developer portal.",
    sections: [
      {
        id: "workspace-diagram",
        heading: "System Topology",
        paragraphs: [
          "All packages share TypeScript 7 compiler presets and coordinate builds via Turborepo.",
        ],
        codeBlocks: [
          {
            language: "text",
            label: "ARCHITECTURE",
            code: `┌────────────────────┐      ┌──────────────────────────┐
│  @scace/docs       │      │  @scace/sdk              │
│  TanStack Start    │      │  Typed ESM + CJS Client  │
│  Guides + Try-It   │      │  723 AST Endpoints       │
└─────────┬──────────┘      └────────────┬─────────────┘
          │ /api/* & /.well-known/*       │ HTTPS / Bearer
          └──────────────┬───────────────┘
                         ▼
          ┌──────────────────────────────┐
          │  @scace/api (NestJS/Fastify) │
          │  Auth · RBAC · Billing Guard │
          │  M-Pesa · Expiry · Reports   │
          └──────┬───────────────┬───────┘
                 │               │
                 ▼               ▼
       ┌─────────────────┐  ┌──────────┐
       │  @scace/db      │  │ Redis 7  │
       │  Prisma 7 + PG  │  │ + RustFS │
       └─────────────────┘  └──────────┘`,
          },
        ],
      },
      {
        id: "packages-table",
        heading: "Workspace Packages",
        table: {
          headers: ["Package", "Role", "Key Export / Runtime"],
          rows: [
            ["@scace/api", "Core NestJS + Fastify REST server", "63 controllers, Better Auth, MCP server, billing enforcement, schedulers"],
            ["@scace/db", "Prisma 7 schema, migrations, and isolation client", "OrganizationContext, withOrganizationIsolation, organizationPrisma"],
            ["@scace/sdk", "Zero-dependency typed client library", "createScaceClient, PAT/OAuth2/Bearer auth, sdk.safe()"],
            ["@scace/docs", "TanStack Start documentation & Try-It portal", "SSR guides, AST API catalog, interactive schema & request runner"],
          ],
        },
      },
      {
        id: "docker-deployment",
        heading: "Docker & Release Containers",
        paragraphs: [
          "Both @scace/api (apps/api/Dockerfile) and @scace/docs (apps/docs/Dockerfile) ship multi-stage Node 22 container builds and are published to GHCR during tagged releases. Use apps/docs/docker-compose.yml to launch the documentation portal alongside the API, PostgreSQL 18, Redis 7, and RustFS.",
        ],
        codeBlocks: [
          {
            language: "bash",
            label: "BASH",
            code: `docker compose -f apps/docs/docker-compose.yml up --build`,
          },
        ],
      },
    ],
  },
  {
    slug: "test-mode",
    tab: "api",
    groupId: "api-fundamentals",
    groupTitle: "API",
    title: "Test Mode",
    subtitle: "Local simulators, sandbox credentials, and safe non-production verification",
    lead: "Scace includes built-in local simulation modes so teams can test M-Pesa STK Push, C2B PayBill/Till settlements, subscription billing, and webhook delivery without live carrier credentials or external database infrastructure.",
    sections: [
      {
        id: "mpesa-local-simulator",
        heading: "M-Pesa Local Simulator",
        paragraphs: [
          "Both organization M-Pesa configurations and platform-level subscription M-Pesa settings support an explicit LOCAL_SIMULATOR environment alongside SANDBOX and PRODUCTION.",
        ],
        definitions: [
          {
            term: "LOCAL_SIMULATOR",
            description:
              "Generates deterministic CheckoutRequestIDs and allows authorized admins to trigger simulated STK/C2B callbacks directly via the simulate endpoint for end-to-end POS and billing verification.",
          },
          {
            term: "SANDBOX",
            description:
              "Connects to Safaricom Daraja sandbox endpoints using encrypted organization or platform credentials and verifies incoming callbacks with per-org tokens and optional IP allowlists.",
          },
          {
            term: "PRODUCTION",
            description:
              "Enforces HTTPS public callback URLs, Daraja OAuth token caching, and strict cryptographic callback token verification.",
          },
        ],
        codeBlocks: [
          {
            language: "json",
            label: "JSON",
            code: `{
  "environment": "LOCAL_SIMULATOR",
  "shortcode": "174379",
  "shortcodeType": "PAYBILL",
  "resultCode": 0,
  "mpesaReceiptNumber": "SIM9K42XYZ"
}`,
          },
        ],
      },
      {
        id: "offline-database-fallback",
        heading: "Database Mock Fallback for Unit Suites",
        paragraphs: [
          "When DATABASE_URL is unreachable during automated unit tests, @scace/db transparently falls back to an in-memory Prisma client mock so utility and contract test suites remain deterministic offline.",
        ],
      },
    ],
  },
  {
    slug: "request-mode",
    tab: "api",
    groupId: "api-fundamentals",
    groupTitle: "API",
    title: "Request Mode",
    subtitle: "Organization context headers, correlation IDs, and billing response metadata",
    lead: "Every HTTP request through the Scace Fastify pipeline receives correlation tracing, strict input validation, and real-time organization entitlement headers.",
    sections: [
      {
        id: "standard-headers",
        heading: "Request & Response Headers",
        table: {
          headers: ["Header", "Direction", "Behavior"],
          rows: [
            ["Authorization", "Request", "Bearer <session_token | pat | oauth_access_token>"],
            ["X-Organization-Id", "Request", "Selects active organization context for multi-org PATs or overrides session org"],
            ["X-Request-Id", "Both", "Propagated or auto-generated UUID for end-to-end log and Sentry correlation"],
            ["X-Scace-Billing-Status", "Response", "Current organization entitlement state (TRIALING, ACTIVE, GRACE_PERIOD, LOCKED)"],
            ["X-Scace-Plan-Code", "Response", "Active subscription plan code (e.g., STARTER, GROWTH, ENTERPRISE)"],
            ["X-Scace-Grace-Ends-At", "Response", "Present when an organization is inside its post-trial or past-due grace window"],
          ],
        },
      },
      {
        id: "billing-enforcement-modes",
        heading: "Billing Lockout & Recovery Exemptions",
        paragraphs: [
          "OrganizationGuard enforces subscription status system-wide. During GRACE_PERIOD, all API calls succeed with warning headers. Once locked out, operational routes return HTTP 402 Payment Required while billing recovery endpoints decorated with @AllowWhenBillingLocked() remain accessible so owners can settle invoices via M-Pesa.",
        ],
      },
    ],
  },
  {
    slug: "authentication",
    tab: "api",
    groupId: "api-fundamentals",
    groupTitle: "API",
    title: "Authentication",
    subtitle: "Four unified authentication channels with RBAC and scope intersection",
    lead: "Scace unifies interactive browser authentication, developer tokens, machine-to-machine OAuth2 clients, and hardware POS/kiosk devices under a single authorization pipeline.",
    sections: [
      {
        id: "auth-methods",
        heading: "Supported Authentication Channels",
        definitions: [
          {
            term: "Better Auth Sessions (Cookie or Bearer)",
            description:
              "Interactive user sign-in via email/password or social SSO. Requires emailVerified === true before accessing any organization resource.",
          },
          {
            term: "Personal Access Tokens (scace_pat_*)",
            description:
              "User-owned developer credentials hashed with SHA-256 at rest and optionally bound to an explicit organizationId and grantedScopes list.",
          },
          {
            term: "OAuth2 Access Tokens",
            description:
              "Issued via client_credentials, Authorization Code + PKCE, or Device Authorization Grant (RFC 8628) using RS256/HS256 JWTs verifiable against /.well-known/jwks.json.",
          },
          {
            term: "System Admin Governance",
            description:
              "Routes under /api/v1/system/billing require a verified human user with PlatformRole.SYSTEM_ADMIN (seeded via SYSTEM_ADMIN_EMAILS); service principals are blocked.",
          },
        ],
      },
      {
        id: "effective-permissions",
        heading: "Effective Permission Resolution",
        paragraphs: [
          "When authenticating with a PAT or OAuth2 token, effective permissions equal the intersection of the caller's organization role (owner, admin, manager, member, viewer) and the token's grantedScopes.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const permissions = await sdk.organizations.getPermissions();
console.log(permissions.role, permissions.permissions);`,
          },
        ],
      },
    ],
  },
  {
    slug: "object-structure",
    tab: "api",
    groupId: "api-fundamentals",
    groupTitle: "API",
    title: "Object Structure",
    subtitle: "Consistent identifier formats, minor-unit monetary values, and timestamps",
    lead: "Scace API payloads adhere to strict conventions across every resource so financial math, audit trails, and serialization remain predictable across clients.",
    sections: [
      {
        id: "conventions",
        heading: "Data Representation Rules",
        definitions: [
          {
            term: "Minor-Unit Monetary Integers",
            description:
              "Financial totals, unit costs, tax amounts, and balances are stored and exchanged as exact integer minor units (e.g., amountCents: 25000 for 250.00 KES) to prevent floating-point rounding drift.",
          },
          {
            term: "ISO-8601 UTC Timestamps",
            description:
              "All createdAt, updatedAt, expiresAt, and billing window fields serialize as UTC ISO-8601 strings ending in Z.",
          },
          {
            term: "Masked Secrets",
            description:
              "Credential endpoints (M-Pesa Daraja secrets, webhook signing secrets, CRM keys) never return plaintext secrets after write; responses expose only masked tails such as ****4821.",
          },
        ],
        codeBlocks: [
          {
            language: "json",
            label: "JSON",
            code: `{
  "organization": {
    "id": "org_01J9XYZ",
    "name": "Acme Roasters Ltd",
    "slug": "acme-roasters",
    "createdAt": "2026-11-12T08:30:00.000Z"
  },
  "settings": {
    "defaultCurrency": "KES",
    "timezone": "Africa/Nairobi",
    "fiscalYearStartMonth": 1,
    "storageQuotaBytes": 1073741824
  }
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "pagination",
    tab: "api",
    groupId: "api-fundamentals",
    groupTitle: "API",
    title: "Pagination",
    subtitle: "Cursor-based and offset-free traversal across high-volume endpoints",
    lead: "List endpoints across items, stock movements, audit logs, orders, and outbox events support deterministic pagination with bounded limits.",
    sections: [
      {
        id: "cursor-pagination",
        heading: "Cursor Pagination Pattern",
        paragraphs: [
          "Pass limit (typically 1–100, defaulting to 25) and an opaque cursor returned from the previous response. When nextCursor is null, you have reached the end of the collection.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const page = await sdk.organizations.getAuditLogs({
  limit: 25,
  cursor: "aud_01J9ABC",
});`,
          },
          {
            language: "json",
            label: "JSON",
            code: `{
  "items": [
    {
      "id": "aud_01J9DEF",
      "action": "organization.settings.updated",
      "resourceType": "OrganizationSettings",
      "createdAt": "2026-11-27T09:14:22.000Z"
    }
  ],
  "nextCursor": "aud_01J9XYZ"
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "webhooks",
    tab: "api",
    groupId: "api-fundamentals",
    groupTitle: "API",
    title: "Webhooks",
    subtitle: "Real-time event delivery via the Communication Outbox and inbound M-Pesa callbacks",
    lead: "Webhooks provide a reliable way for Scace to push signed HTTP POST notifications whenever operational events occur—such as stock expiry alerts, scheduled reports completing, or M-Pesa payments settling—instead of polling.",
    sections: [
      {
        id: "configuring-webhooks",
        heading: "Configuring Outbound Webhooks",
        paragraphs: [
          "To configure outbound webhook endpoints for your organization via the Communications module, follow these steps:",
        ],
        definitions: [
          {
            term: "Provide Webhook URL",
            description:
              "Register a publicly reachable HTTPS endpoint under /api/v1/communications/webhooks. Scace validates DNS resolution and blocks loopback, link-local, and private RFC1918 ranges against SSRF.",
          },
          {
            term: "Select Event Triggers",
            description:
              "Subscribe to STOCK_EXPIRING_WARNING, STOCK_EXPIRING_CRITICAL, STOCK_EXPIRED, STOCK_EXPIRY_WRITEOFF, ON_DEMAND_REPORT_DISPATCH, or SCHEDULED_REPORT_READY, and attach AlertRules with cooldown windows.",
          },
          {
            term: "Verify HMAC Signatures",
            description:
              "Each delivery includes an X-Scace-Signature header formatted as t=<unix_seconds>,v1=<hmac_sha256_hex> computed over `${timestamp}.${rawBody}` using your encrypted signing secret (whsec_*).",
          },
        ],
      },
      {
        id: "webhook-payload",
        heading: "Webhook Payload",
        paragraphs: [
          "The outbound Communication Outbox delivers a structured JSON envelope containing the event metadata, organization ID, severity, and domain payload. Below is an example of an expiry or settlement webhook payload:",
        ],
        codeBlocks: [
          {
            language: "json",
            label: "JSON",
            code: `{
  "eventId": "out_01J9WRK92",
  "organizationId": "org_01J9XYZ",
  "eventType": "STOCK_EXPIRED",
  "severity": "CRITICAL",
  "subject": "Expired Stock Detected: Whole Milk 1L (LOT-EXP-01)",
  "payload": {
    "itemId": "item_milk_1l",
    "lotNumber": "LOT-EXP-01",
    "expiredQty": 5,
    "autoQuarantined": true
  },
  "timestamp": "2026-11-27T06:00:00.000Z"
}`,
          },
        ],
      },
      {
        id: "verifying-signature",
        heading: "Signature Verification Example",
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT",
            code: `import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyScaceWebhook(
  rawBody: string,
  signatureHeader: string,
  signingSecret: string,
): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => kv.split("=")),
  );
  const expected = createHmac("sha256", signingSecret)
    .update(\`\${parts.t}.\${rawBody}\`)
    .digest("hex");
  return timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected));
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "organizations-rbac",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "Use Cases",
    title: "Organizations & RBAC",
    subtitle: "Multi-organization workspaces, role hierarchy, invitations, and audit trails",
    lead: "Every resource in Scace belongs to an Organization. Users can hold memberships across multiple organizations with distinct roles and granular resource permissions.",
    sections: [
      {
        id: "role-matrix",
        heading: "Organization Roles",
        table: {
          headers: ["Role", "Scope Summary", "Restricted Actions"],
          rows: [
            ["owner", "Full administrative, billing, SSO, payment, and ownership control", "Cannot demote or remove the last remaining owner"],
            ["admin", "Full operational, settings, billing, M-Pesa, and SSO configuration", "Cannot modify or remove organization owners"],
            ["manager", "Catalog, inventory, expiry write-offs, procurement, production, reports", "Cannot edit organization settings or SSO configuration"],
            ["member", "Day-to-day sales orders, POS checkouts, receiving, production logs", "Cannot manage billing, webhooks, or invite admins"],
            ["viewer", "Read-only access across ERP modules and reports", "All mutations, exports, and secrets blocked"],
          ],
        },
      },
      {
        id: "org-endpoints",
        heading: "Organization Management Flow",
        paragraphs: [
          "All organization settings, member lists, invitations, and audit trails live under /api/v1/organizations/*.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT",
            code: `const settings = await sdk.organizations.updateSettings({
  companyLegalName: "Acme Roasters Ltd",
  defaultCurrency: "KES",
  timezone: "Africa/Nairobi",
});

await sdk.organizations.createInvitation({
  email: "procurement@acme.co.ke",
  role: "manager",
});`,
          },
        ],
      },
    ],
  },
  {
    slug: "inventory-expiry",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "Use Cases",
    title: "Stock Expiry & FEFO",
    subtitle: "Automated First-Expired-First-Out allocation, scheduled scans, and quarantine",
    lead: "Perishable inventory and batch-tracked goods are protected by automated FEFO lot allocation, configurable warning/critical expiry windows, scheduled daily scanning, auto-quarantine holds, and write-off accounting.",
    sections: [
      {
        id: "fefo-rules",
        heading: "FEFO Enforcement Modes",
        definitions: [
          {
            term: "BLOCK_EXPIRED",
            description:
              "Prevents expired stock lots from being allocated during order fulfillment, POS checkout, or inter-location transfers while sorting eligible lots earliest-expiry-first.",
          },
          {
            term: "WARN_ONLY",
            description:
              "Allows operations to proceed while flagging near-expiry lots and recording expiry alert events.",
          },
          {
            term: "Auto-Quarantine & Write-Off",
            description:
              "When autoQuarantineExpired is enabled, expired on-hand quantities move automatically to quarantinedQty during daily scans until inspected, extended, or written off with loss calculation.",
          },
        ],
      },
      {
        id: "manual-scan-example",
        heading: "Triggering a Policy Update & Scan",
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `await sdk.expiry.updatePolicy({
  warningDays: 30,
  criticalDays: 7,
  enforcementMode: "BLOCK_EXPIRED",
  autoQuarantineExpired: true,
  isScannerActive: true,
});

const scanSummary = await sdk.expiry.runScan();
console.log(scanSummary.expiredLotsCount, scanSummary.autoQuarantinedQty);`,
          },
        ],
      },
    ],
  },
  {
    slug: "reporting-communications",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "Use Cases",
    title: "Reporting & Outbox",
    subtitle: "Four operational report domains, CSV/JSON/PDF exports, and alert routing",
    lead: "Scace provides live multi-domain operational reports, artifact storage in RustFS, scheduled UTC report dispatches, and a resilient Communication Outbox with rule-based cooldowns.",
    sections: [
      {
        id: "report-domains",
        heading: "Operational Report Domains",
        table: {
          headers: ["Domain", "Metrics & Rows Included", "Export Formats"],
          rows: [
            ["INVENTORY_EXPIRY", "Stock balances, valuation, expiry bucket classification, write-off losses", "JSON · CSV · PDF"],
            ["SALES_MPESA", "Orders, sales invoices, POS receipts, M-Pesa STK & C2B settlement totals", "JSON · CSV · PDF"],
            ["PROCUREMENT_CLAIMS", "Purchase orders, goods receipts, accounts payable bills, open supplier claims", "JSON · CSV · PDF"],
            ["PRODUCTION_COSTING", "Manufacturing batches, yield percentages, BOM consumption, unit cost variances", "JSON · CSV · PDF"],
          ],
        },
      },
      {
        id: "csv-pdf-safety",
        heading: "Export Safety & Outbox Dispatch",
        paragraphs: [
          "CSV exports neutralize spreadsheet formula injection (=, +, -, @ prefixes). Scheduled and on-demand dispatches store artifacts in organization-isolated buckets and emit structured CommunicationOutboxEvents for email and HMAC webhook consumers.",
        ],
      },
      {
        id: "branch-org-sales-summary",
        heading: "Organization-Wide & Per-Branch Sales Analytics",
        paragraphs: [
          "Fetch live aggregated sales totals and M-Pesa, Cash, and Card channel splits across the entire organization or filtered to a specific branch via GET /api/v1/orders/sales-summary?period=today|7d|30d. Period windows use the organization's configured timezone and automatically exclude DRAFT and CANCELLED orders from active revenue.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const summary = await sdk.orders.getSalesSummary({
  period: "7d",
});

console.log(
  summary.organizationTotals.totalSalesCents,
  summary.organizationTotals.channelSplit.mpesaCents,
  summary.branches.map((b) => \`\${b.code}: \${b.totalSalesCents}\`),
);`,
          },
        ],
      },
    ],
  },
  {
    slug: "billing-governance",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "Use Cases",
    title: "Billing & Free Trials",
    subtitle: "Auto-provisioned trials, grace windows, quotas, and system admin overrides",
    lead: "New organizations automatically start a configurable free trial. Past-due or expired trials enter a grace period before transitioning to system-wide lockout, with M-Pesa self-service recovery and full system-admin governance.",
    sections: [
      {
        id: "lifecycle",
        heading: "Subscription Lifecycle",
        definitions: [
          {
            term: "TRIALING",
            description:
              "Provisioned automatically on organization creation for BILLING_DEFAULT_TRIAL_DAYS with full plan features and quota limits.",
          },
          {
            term: "GRACE_PERIOD",
            description:
              "Triggered when a trial or paid period expires without settlement. Requests continue with X-Scace-Billing-Status: GRACE_PERIOD headers.",
          },
          {
            term: "LOCKED (HTTP 402)",
            description:
              "Once the grace period ends, operational endpoints return HTTP 402 until an invoice is settled via M-Pesa or a system admin applies an override or trial extension.",
          },
        ],
      },
    ],
  },
  {
    slug: "temporal-workflows",
    tab: "overview",
    groupId: "getting-started",
    groupTitle: "Use Cases",
    title: "Temporal Workflows",
    subtitle: "Global Temporal orchestration for organization schedules, lifecycles, and SLAs",
    lead: "Scace connects globally to one Temporal cluster (self-hosted gRPC or Temporal Cloud via API key/mTLS) and handles all organization workflow automation programmatically with per-organization policies, schedules, and graceful offline fallback.",
    sections: [
      {
        id: "temporal-architecture",
        heading: "Global Connection & Worker Topology",
        paragraphs: [
          "Configure TEMPORAL_ENABLED=true, TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE, and TEMPORAL_TASK_QUEUE on apps/api. Authentication supports both self-hosted gRPC (plain or mTLS via TEMPORAL_CLIENT_CERT_* / TEMPORAL_CLIENT_KEY_* / TEMPORAL_ROOT_CA_*) and Temporal Cloud via TEMPORAL_API_KEY.",
          "Workers run embedded inside apps/api by default (TEMPORAL_EMBEDDED_WORKER_ENABLED=true) or as dedicated horizontal worker processes via bun --filter @scace/api worker.",
        ],
      },
      {
        id: "temporal-workflows-catalog",
        heading: "Automated Organization Workflows",
        table: {
          headers: ["Workflow Type", "Category", "Trigger & Behavior"],
          rows: [
            ["EXPIRY_SCAN", "Scheduler", "Replaces interval scanner when Temporal is active; runs stock expiry scans and escalates critical lots."],
            ["SCHEDULED_REPORTS", "Scheduler", "Runs due CSV/JSON/PDF report schedules and emits CommunicationOutbox notifications."],
            ["COMMUNICATION_OUTBOX", "Scheduler", "Dispatches queued email and HMAC webhook outbox deliveries with durable retry backoff."],
            ["ORDER_FULFILLMENT", "Commerce Ops", "Started on POS checkout & B2B order confirmation; awaits paymentConfirmed & fulfillmentUpdated signals."],
            ["PROCUREMENT_LIFECYCLE", "Commerce Ops", "Started on PO submission; tracks expected delivery timers and goodsReceived signals."],
            ["PRODUCTION_BATCH", "Commerce Ops", "Started on batch release; tracks operationCompleted and batchCompleted signals with SLA escalation."],
            ["ORGANIZATION_ONBOARDING", "Tenant Lifecycle", "Started on organization creation; provisions settings, default Temporal schedules, and reminders."],
            ["BILLING_LIFECYCLE", "Tenant Lifecycle", "Daily entitlement & grace sweep plus real-time SUBSCRIPTION_WATCH for checkout payments."],
            ["STAFF_SHIFT_AUTOMATION", "Workforce & CRM", "Checks upcoming/unfilled open shifts on publish or recurring schedule."],
            ["WORK_ITEM_SLA", "Workforce & CRM", "Monitors dueAt SLA timers on created work items until DONE / CANCELLED."],
            ["CRM_SYNC", "Workforce & CRM", "Retries CRM webhook deliveries and synchronizes catalogs to CustomerMates."],
            ["PREORDER_PRODUCTION", "Commerce Ops", "Notifies managers on pre-orders, pauses on raw material shortfalls until restocked, schedules balanced staff shifts & WorkItems, and marks orders READY."],
          ],
        },
      },
      {
        id: "temporal-sdk-usage",
        heading: "Managing Organization Schedules & Runs via @scace/sdk",
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `// Configure recurring Temporal schedule for an organization
await sdk.workflows.upsertPolicy("EXPIRY_SCAN", {
  isEnabled: true,
  scheduleEnabled: true,
  intervalMinutes: 30,
  timezone: "Africa/Nairobi",
});

// Trigger an ad-hoc workflow or monitor runs
await sdk.workflows.triggerPolicy("SCHEDULED_REPORTS");
const { items } = await sdk.workflows.listRuns({ workflowType: "ORDER_FULFILLMENT" });`,
          },
        ],
      },
    ],
  },
  {
    slug: "mpesa-daraja",
    tab: "api",
    groupId: "payment",
    groupTitle: "Payment",
    title: "M-Pesa Daraja Setup",
    subtitle: "Per-organization encrypted Daraja credentials, passkeys, and callback security",
    lead: "Organization administrators configure Safaricom Daraja credentials (consumer key/secret, STK passkey, PayBill or Till shortcode) encrypted at rest with AES-256-GCM using dedicated key separation.",
    sections: [
      {
        id: "security-controls",
        heading: "Callback Hardening & Org Isolation",
        definitions: [
          {
            term: "Per-Organization Callback Token",
            description:
              "Each MpesaConfiguration generates a high-entropy callbackToken (hashed with SHA-256) and embeds an organization-scoped txToken on callback URLs so callbacks cannot cross organization boundaries.",
          },
          {
            term: "Optional CIDR IP Allowlist",
            description:
              "Admins may restrict incoming Daraja STK and C2B webhooks to explicit Safaricom IPv4/CIDR blocks.",
          },
          {
            term: "Idempotent Ledger Settlement",
            description:
              "Duplicate Daraja callbacks or concurrent STK status queries are safely deduplicated via M-Pesa CheckoutRequestID / TransID checks before creating CustomerPayment and PaymentReceipt records.",
          },
        ],
      },
    ],
  },
  {
    slug: "c2b-stk-flows",
    tab: "api",
    groupId: "payment",
    groupTitle: "Payment",
    title: "STK Push & C2B Flows",
    subtitle: "Settling POS checkouts, B2B sales invoices, and order fulfillment deposits",
    lead: "Scace supports both synchronous customer-initiated M-Pesa STK Push (Lipa Na M-Pesa Online) and asynchronous C2B PayBill/Till webhooks.",
    sections: [
      {
        id: "stk-push",
        heading: "1. Initiating STK Push",
        paragraphs: [
          "Kenyan MSISDNs (07..., +254..., 254...) are normalized automatically to 2547XXXXXXXX / 2541XXXXXXXX and amounts are validated in whole KES shillings.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const stk = await sdk.invoices.initiateInvoiceMpesaStkPush("inv_01J9XYZ", {
  phoneNumber: "0712345678",
});

// Reconcile manually if callback is delayed:
const status = await sdk.mpesa.queryStatus(stk.transaction.id);`,
          },
        ],
      },
      {
        id: "c2b-webhooks",
        heading: "2. C2B Validation & Confirmation",
        paragraphs: [
          "Register C2B URLs with Daraja via POST /api/v1/payments/mpesa/c2b/register-urls. When BillRefNumber matches an open sales invoice or order number, Scace settles the balance and issues a receipt; unmatched payments are safely captured in an unmatched queue for manual reconciliation.",
        ],
      },
    ],
  },
  {
    slug: "error-codes",
    tab: "api",
    groupId: "error-codes",
    groupTitle: "Error Codes",
    title: "Error Envelope & Codes",
    subtitle: "Uniform JSON error structure and HTTP status semantics",
    lead: "Every error response from Scace API uses a consistent envelope with correlation metadata so client integrations and @scace/sdk can handle failures deterministically.",
    sections: [
      {
        id: "envelope-example",
        heading: "Standard Error Envelope",
        codeBlocks: [
          {
            language: "json",
            label: "JSON",
            code: `{
  "statusCode": 403,
  "error": "Forbidden",
  "code": "FORBIDDEN",
  "message": "Insufficient organization permissions or token scope for the requested action.",
  "requestId": "c783a3c4-6f78-4f1f-b398-981c234bf970",
  "sentryEventId": null,
  "timestamp": "2026-11-27T10:51:30.008Z",
  "path": "/api/v1/organizations/settings"
}`,
          },
        ],
      },
      {
        id: "status-table",
        heading: "HTTP Status Reference",
        table: {
          headers: ["Status", "Code", "Typical Cause & Resolution"],
          rows: [
            ["400", "BAD_REQUEST", "Zod validation failed; inspect issues[] array on response"],
            ["401", "UNAUTHORIZED", "Missing, expired, or revoked session/PAT/OAuth token"],
            ["402", "PAYMENT_REQUIRED", "Organization trial/subscription is locked; settle invoice via /api/v1/billing/*"],
            ["403", "FORBIDDEN", "Unverified email, missing X-Organization-Id, or insufficient role/token scope"],
            ["404", "NOT_FOUND", "Resource ID does not exist in the active organization scope"],
            ["409", "CONFLICT", "Optimistic lock mismatch, duplicate SKU/slug, or invalid state transition"],
            ["413", "PAYLOAD_TOO_LARGE", "Upload or webhook body exceeded configured size limits"],
          ],
        },
      },
    ],
  },
  {
    slug: "security",
    tab: "api",
    groupId: "security",
    groupTitle: "Security & Authentication",
    title: "Isolation & Encryption",
    subtitle: "Defense-in-depth protections across database, storage, and external webhooks",
    lead: "Scace enforces multi-organization boundaries and secret hygiene at the database extension, storage, cryptographic, and network egress layers.",
    sections: [
      {
        id: "layered-safeguards",
        heading: "Verified Safeguards",
        definitions: [
          {
            term: "Prisma Organization Extension",
            description:
              "All 90 organization-scoped models inject organizationId into reads, creates, updates, and deletes via AsyncLocalStorage while stripping client-supplied organizationId overrides.",
          },
          {
            term: "Dedicated AES-256-GCM Key Domains",
            description:
              "Separate HKDF-derived encryption keys isolate SSO client secrets, M-Pesa Daraja credentials, Communication webhook secrets, CRM tokens, and platform billing secrets.",
          },
          {
            term: "SSRF Network Guards",
            description:
              "All outbound SSO metadata fetches, CRM syncs, and Communication webhooks resolve DNS and block loopback, private RFC1918, and cloud metadata IPs.",
          },
        ],
      },
    ],
  },
  {
    slug: "oauth-sso",
    tab: "api",
    groupId: "security",
    groupTitle: "Security & Authentication",
    title: "OAuth2, Devices & SSO",
    subtitle: "Machine-to-machine tokens, POS/Android device pairing, and Enterprise OIDC",
    lead: "In addition to browser sessions and PATs, Scace operates a built-in OAuth2 & OIDC authorization server alongside organization-level Enterprise SSO.",
    sections: [
      {
        id: "oauth-flows",
        heading: "OAuth2 & Device Grants",
        bullets: [
          "Client Credentials (M2M) with client_secret or asymmetric private_key_jwt assertions",
          "Authorization Code + PKCE (S256) for native mobile or external web apps",
          "RFC 8628 Device Authorization Grant with admin approval for POS terminals and warehouse scanners",
          "Token Introspection (/api/v1/oauth/introspect) and Revocation (/api/v1/oauth/revoke)",
        ],
      },
      {
        id: "enterprise-sso",
        heading: "Organization Enterprise SSO",
        paragraphs: [
          "Owners and admins can configure per-organization Google Workspace, Microsoft Entra ID, Okta, or generic OIDC providers under /api/v1/auth/sso/config with email domain restrictions and automatic role provisioning.",
        ],
      },
    ],
  },
  {
    slug: "android-authentication",
    tab: "api",
    groupId: "security",
    groupTitle: "Security & Authentication",
    title: "Android App Authentication",
    subtitle:
      "Passkeys (Credential Manager), Email & Password, 6-digit Email OTP, and OAuth2 PKCE for android.scace.io",
    lead: "Connect the Scace Android application (android.scace.io) using native Passkeys, Email + Password, and 6-digit Email OTP APIs alongside Chrome Custom Tabs OAuth2 PKCE.",
    sections: [
      {
        id: "android-overview",
        heading: "1. Architecture & Digital Asset Links",
        paragraphs: [
          "Scace serves Digital Asset Links from /.well-known/assetlinks.json on both api.scace.io and auth.scace.io for namespace android_app and package android.scace.io. Each configured SHA-256 signing fingerprint automatically unlocks Android App Links and Passkeys (android:apk-key-hash:*).",
        ],
        table: {
          headers: ["Variable", "Default / Example", "Purpose"],
          rows: [
            [
              "ANDROID_APP_PACKAGE_NAME",
              "android.scace.io",
              "Android application package identifier included in assetlinks.json.",
            ],
            [
              "ANDROID_APP_SHA256_FINGERPRINTS",
              "AA:BB:CC:...",
              "Comma-separated SHA-256 certificate fingerprints (Play App Signing + release/debug keys).",
            ],
            [
              "PASSKEY_RP_ID",
              "scace.io",
              "WebAuthn Relying Party ID shared across auth.scace.io and android.scace.io.",
            ],
            [
              "PASSKEY_RP_NAME",
              "Scace",
              "Human-readable Relying Party display name in system Credential Manager prompts.",
            ],
          ],
        },
        codeBlocks: [
          {
            language: "bash",
            label: "VERIFY ASSET LINKS & ANDROID CONFIG",
            code: `curl -fsSL https://auth.scace.io/.well-known/assetlinks.json
curl -fsSL https://api.scace.io/api/v1/auth/passkeys/android-config`,
          },
          {
            language: "xml",
            label: "ANDROIDMANIFEST.XML",
            code: `<activity android:name=".auth.OAuthCallbackActivity" android:exported="true" android:launchMode="singleTask">
  <intent-filter>
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="scace" android:host="oauth" android:pathPrefix="/callback" />
  </intent-filter>
  <intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="https" android:host="auth.scace.io" android:pathPrefix="/android/callback" />
  </intent-filter>
</activity>`,
          },
        ],
      },
      {
        id: "android-passkeys",
        heading: "2. Native Passkeys (Jetpack Credential Manager)",
        paragraphs: [
          "Native Android HTTP clients should use Scace's stateless challenge-token passkey endpoints under /api/v1/auth/passkeys/*. Challenges are single-use, stored in Redis for 5 minutes, and verified against both WebAuthn origins and android:apk-key-hash:* signing certificates.",
        ],
        table: {
          headers: ["Endpoint", "Auth", "Role"],
          rows: [
            [
              "POST /api/v1/auth/passkeys/register/options",
              "Bearer session",
              "Generate challengeToken and PublicKeyCredentialCreationOptions JSON.",
            ],
            [
              "POST /api/v1/auth/passkeys/register/verify",
              "Bearer session",
              "Verify attestation response and store the credential for the authenticated user.",
            ],
            [
              "POST /api/v1/auth/passkeys/authenticate/options",
              "Anonymous",
              "Generate sign-in challengeToken and PublicKeyCredentialRequestOptions JSON.",
            ],
            [
              "POST /api/v1/auth/passkeys/authenticate/verify",
              "Anonymous",
              "Verify assertion and issue { token, expiresAt, user, activeOrganizationId, organizations }.",
            ],
          ],
        },
        codeBlocks: [
          {
            language: "kotlin",
            label: "KOTLIN CREDENTIAL MANAGER SIGN-IN",
            code: `val start = apiClient.postPasskeyAuthenticateOptions(email = emailHint)
val credentialManager = CredentialManager.create(activity)
val request = GetCredentialRequest(
    listOf(GetPublicKeyCredentialOption(requestJson = start.optionsJson))
)
val result = credentialManager.getCredential(context = activity, request = request)
val passkey = result.credential as PublicKeyCredential
val session = apiClient.postPasskeyAuthenticateVerify(
    challengeToken = start.challengeToken,
    authenticationResponseJson = passkey.authenticationResponseJson,
)`,
          },
        ],
      },
      {
        id: "android-email-otp",
        heading: "3. Email + Password & 6-Digit Email OTP",
        paragraphs: [
          "Better Auth issues bearer session tokens on both /api/auth/sign-in/email and /api/auth/sign-in/email-otp. Request a 6-digit code via /api/auth/email-otp/send-verification-otp with type \"sign-in\" (passwordless login) or \"email-verification\".",
        ],
        codeBlocks: [
          {
            language: "bash",
            label: "SEND & VERIFY 6-DIGIT EMAIL OTP",
            code: `curl -X POST https://api.scace.io/api/auth/email-otp/send-verification-otp \\
  -H "Content-Type: application/json" \\
  -d '{"email":"grace@acme-hardware.co.ke","type":"sign-in"}'

curl -X POST https://api.scace.io/api/auth/sign-in/email-otp \\
  -H "Content-Type: application/json" \\
  -d '{"email":"grace@acme-hardware.co.ke","otp":"482910"}'`,
          },
        ],
      },
      {
        id: "android-custom-tabs-pkce",
        heading: "4. Chrome Custom Tabs OAuth2 PKCE",
        paragraphs: [
          "Launch https://auth.scace.io/oauth/consent in Chrome Custom Tabs with code_challenge_method=S256 using the built-in first-party public client scace_android (or a per-organization PUBLIC_PKCE client registered with appCategory ANDROID_MOBILE via /api/v1/auth/oauth-clients). Scace Auth redirects back through https://auth.scace.io/android/callback or scace://oauth/callback, then exchanges the authorization code at /api/v1/oauth/token.",
        ],
        codeBlocks: [
          {
            language: "kotlin",
            label: "KOTLIN CUSTOM TABS PKCE LAUNCH",
            code: `val authUri = Uri.parse("https://auth.scace.io/oauth/consent").buildUpon()
    .appendQueryParameter("client_id", "scace_android")
    .appendQueryParameter("redirect_uri", "scace://oauth/callback")
    .appendQueryParameter("response_type", "code")
    .appendQueryParameter("scope", "openid profile email offline_access erpWorkspace:read organizationSettings:read staff:read location:read workShift:read workShift:clockIn workItem:read communication:read")
    .appendQueryParameter("state", state)
    .appendQueryParameter("code_challenge", codeChallengeS256)
    .appendQueryParameter("code_challenge_method", "S256")
    .build()

CustomTabsIntent.Builder().build().launchUrl(context, authUri)`,
          },
        ],
        callout: {
          title: "Complete Markdown Reference",
          body: "The full end-to-end Android setup checklist, including Keystore token storage, Play App Signing fingerprint tips, and passkey registration snippets, is available in docs/android-auth.md.",
          tone: "info",
        },
      },
    ],
  },
  {
    slug: "sdk-guide",
    tab: "api",
    groupId: "sdk",
    groupTitle: "TypeScript SDK",
    title: "Using @scace/sdk",
    subtitle: "Zero-dependency ESM & CommonJS client generated from live API controllers",
    lead: "The @scace/sdk package ships complete TypeScript types, automatic OAuth2 token caching, binary PDF/stream downloads, multipart uploads, and discriminated error handling.",
    sections: [
      {
        id: "sdk-initialization",
        heading: "1. Install & Initialize Once",
        paragraphs: [
          "Create a single shared client instance during application startup. Every API endpoint snippet in this portal omits this initialization block by default and reuses the exported sdk instance.",
        ],
        codeBlocks: [
          {
            language: "bash",
            label: "INSTALL",
            code: `npm install @scace/sdk`,
          },
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `import { createScaceClient } from "@scace/sdk";

export const sdk = createScaceClient({
  baseUrl: "https://api.scace.io",
  auth: {
    type: "oauth2ClientCredentials",
    clientId: process.env.SCACE_CLIENT_ID!,
    clientSecret: process.env.SCACE_CLIENT_SECRET!,
    scope: "order:read invoice:read",
  },
  organizationId: "org_01J9XYZ",
});`,
          },
        ],
      },
      {
        id: "sdk-safe-wrapper",
        heading: "2. Calling Endpoints & sdk.safe()",
        paragraphs: [
          "Reuse your initialized sdk client across modules and wrap calls in sdk.safe() when you prefer typed result objects over thrown ScaceApiError exceptions.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const result = await sdk.safe(sdk.orders.listOrders({ limit: 10 }));
if (!result.ok) {
  console.error(result.error.code, result.error.requestId);
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "changelog",
    tab: "api",
    groupId: "changelog",
    groupTitle: "Changelog",
    title: "Release History",
    subtitle: "Platform milestones and API evolution",
    lead: "Track major additions and breaking-free improvements across Scace API, database isolation, SDK, and developer tooling.",
    sections: [
      {
        id: "releases",
        heading: "Recent Milestones",
        definitions: [
          {
            term: "Organization Unification & TanStack Start Docs Portal",
            description:
              "Unified tenant terminology into /api/v1/organizations/*, OrganizationContext, and OrganizationGuard; launched the interactive TanStack Start documentation portal.",
          },
          {
            term: "Organization Billing, Free Trials & System Governance",
            description:
              "Added auto-provisioned free trials, grace period to lockout enforcement, M-Pesa subscription settlement, and system-admin override controls.",
          },
          {
            term: "Stock Expiry Tracking (FEFO) & Multi-Domain Reporting",
            description:
              "Added automated FEFO lot allocation, daily expiry scans with auto-quarantine, CSV/JSON/PDF report exports, and Communication Outbox dispatch rules.",
          },
          {
            term: "M-Pesa Daraja Payment Processing",
            description:
              "Added encrypted per-org Daraja credentials, STK Push, C2B PayBill/Till callbacks, status reconciliation, and local simulator testing.",
          },
        ],
      },
    ],
  },
  {
    slug: "support",
    tab: "api",
    groupId: "support",
    groupTitle: "Support",
    title: "Troubleshooting & Limits",
    subtitle: "Diagnostics, correlation IDs, and operational guidelines",
    lead: "Use X-Request-Id headers and organization audit logs to trace authorization, validation, or billing rejections quickly.",
    sections: [
      {
        id: "diagnostic-checklist",
        heading: "Quick Diagnostic Checklist",
        bullets: [
          "Verify /api/v1/health reports up for postgres, redis, and rustfs.",
          "Confirm X-Organization-Id matches an organization where the authenticated user holds an active membership.",
          "Inspect X-Scace-Billing-Status on responses if mutations unexpectedly return HTTP 402.",
          "Include the response requestId when escalating issues to platform administrators.",
        ],
      },
    ],
  },
  {
    slug: "enterprise-shift-workitems-approvals",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "Use Cases",
    title: "Enterprise Shift Check-In, Work Items & Manager Approvals",
    subtitle: "Policy-driven check-ins, geofencing, shift handovers, work-item review sign-off, and payroll period locks",
    lead: "Configure organization-wide shift compliance policies, guide operators through shift-scoped work item queues and manager reviews, and manage exceptions from a unified approval inbox with Temporal escalation and payroll locking.",
    sections: [
      {
        id: "policy-configuration",
        heading: "1. Shift & Attendance Compliance Policy & Branch GPS",
        paragraphs: [
          "Administrators and branch managers configure branch GPS coordinates and allowed geofence radii via PATCH /api/v1/locations/:locationId. Organization admins set compliance gates via PUT /api/v1/work-shifts/policy, choosing OFF, WARN (flags out-of-geofence or missing-GPS check-ins as PENDING_APPROVAL for manager sign-off), or STRICT (blocks out-of-geofence clock-ins/outs with 403).",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `await sdk.locations.updateLocation("loc_1", {
  latitude: -1.286389,
  longitude: 36.817223,
  geofenceRadiusMeters: 200,
});

await sdk.workShifts.upsertShiftAttendancePolicy({
  earlyCheckInWindowMinutes: 30,
  lateCheckInCutoffMinutes: 120,
  requireScheduledShiftForClockIn: true,
  geofenceEnforcementMode: "WARN",
  defaultGeofenceRadiusMeters: 150,
  requireRegisteredDeviceCheckIn: true,
  requireActiveClockInForWorkItems: true,
  requireChecklistCompletionForReview: true,
  requireManagerApprovalForWorkItems: true,
  unclosedTimerBehavior: "BLOCK",
  requireHandoverOnIncompleteShift: true,
  overtimeApprovalThresholdMinutes: 15,
  approvalEscalationMinutes: 180,
});`,
          },
        ],
      },
      {
        id: "workspace-and-execution",
        heading: "2. Shift Workspace, Geofenced Clock-In & Work Item Review",
        paragraphs: [
          "Operators inspect GET /api/v1/work-shifts/my-workspace to view check-in window readiness, target branch coordinates (checkInReadiness.targetLocation), effective geofence radius, device session status, and prioritized shift work items. Once clocked in, staff execute items, submit completed work for review via POST /api/v1/work-items/:id/submit-review, and capture structured handovers at clock-out.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const workspace = await sdk.workShifts.getMyShiftWorkspace();

const attendance = await sdk.workShifts.clockIn({
  shiftId: workspace.activeOrUpcomingShift?.id,
  locationId: workspace.checkInReadiness.targetLocation?.id,
  latitude: -1.2864,
  longitude: 36.8172,
  deviceCheckInSessionId: workspace.checkInReadiness.activeDeviceSession?.id,
});

await sdk.workItems.submitForReview("wi_123", {
  completionNotes: "Batch quality verified and sealed.",
});

await sdk.workShifts.clockOut(attendance.id, {
  latitude: -1.2864,
  longitude: 36.8172,
  handoverNotes: "2 packaging items carried over to evening shift.",
  targetNextShiftId: "shift_evening",
  reassignCarryOverToNextShift: true,
});`,
          },
        ],
      },
      {
        id: "manager-inbox-and-locking",
        heading: "3. Unified Manager Verification Inbox & Timesheet Period Locks",
        paragraphs: [
          "Managers inspect flagged out-of-geofence/late check-ins, IN_REVIEW work items, shift swaps, and handovers with GPS distance evidence via GET /api/v1/work-shifts/attendance/exceptions or GET /api/v1/manager-approvals?entityType=ATTENDANCE_APPROVAL, and decide them via POST /api/v1/work-shifts/attendance/:id/review or POST /api/v1/manager-approvals/batch-decide. Overdue items automatically emit Temporal escalation notifications, and payroll admins lock TimesheetPeriod windows to freeze attendance adjustments.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const exceptions = await sdk.workShifts.listAttendanceExceptions();
const inbox = await sdk.managerApprovals.listApprovals({ overdueOnly: false });

await sdk.managerApprovals.batchDecide({
  decisions: [
    { entityType: "ATTENDANCE_APPROVAL", entityId: "att_1", decision: "APPROVE", note: "Field delivery confirmed" },
    { entityType: "WORK_ITEM_REVIEW", entityId: "wi_123", decision: "APPROVE" },
    { entityType: "SHIFT_HANDOVER", entityId: "hnd_1", decision: "APPROVE" },
  ],
});

const period = await sdk.workShifts.createTimesheetPeriod({
  name: "Payroll Week 49",
  fromDate: "2026-12-01",
  toDate: "2026-12-07",
});
await sdk.workShifts.submitTimesheetPeriod(period.id);
await sdk.workShifts.approveTimesheetPeriod(period.id, { note: "Verified" });
await sdk.workShifts.lockTimesheetPeriod(period.id);`,
          },
        ],
      },
    ],
  },
  {
    slug: "preorder-production",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "Use Cases",
    title: "Pre-Order Production, Restock Gate & Shift Scheduling",
    subtitle: "Automated manager alerts, raw-material restock pauses, balanced staff shift assignment, and ready completion",
    lead: "Orchestrate custom and pre-order fulfillment end to end: verify finished goods and BOM raw materials, pause and notify managers when restock is needed, auto-create production tasks and balanced staff shifts once stocked, and transition completed builds to READY.",
    sections: [
      {
        id: "preorder-lifecycle",
        heading: "1. Placement, Stock Check & Restock Pause",
        paragraphs: [
          "When a PREORDER or CUSTOM order is placed or confirmed, Scace launches the PREORDER_PRODUCTION workflow, evaluates finished stock and BOM raw-material availability at the target location, and alerts managers (owner, admin, manager). Orders missing raw materials automatically enter OrderPlanningStatus.AWAITING_RESTOCK with detailed shortfall SKUs until stock is replenished.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `// Inspect real-time workflow stage, shortfalls, tasks, and shift allocations
const workflow = await sdk.orderPlanning.getPreorderWorkflowStatus(order.id);

if (workflow.planningStatus === "AWAITING_RESTOCK") {
  console.log("Paused shortfalls:", workflow.shortfalls);
}`,
          },
        ],
      },
      {
        id: "restock-and-shift-scheduling",
        heading: "2. Restock & Resume with Balanced Staff Shifts",
        paragraphs: [
          "Restocking raw materials via inventory adjustments, stock transfers, or accepted procurement deliveries automatically re-evaluates and resumes waiting pre-orders. Managers can also restock inline and resume via POST /api/v1/order-planning/orders/:orderId/restock-resume, which creates production batches, PRODUCTION_OPERATION WorkItems, and balanced StaffShift assignments.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `// Restock short materials inline and resume into balanced shift scheduling
const resumed = await sdk.orderPlanning.restockAndResumePreorder(order.id, {
  adjustments: [
    { itemId: "item_raw_brass", quantityDelta: 12, reason: "Restocked from supplier" },
  ],
  autoAssignOperators: true,
  autoCreateShifts: true,
  maxUtilizationPct: 85,
});

// Or re-run task & shift load balancing independently
await sdk.orderPlanning.schedulePreorderProduction(order.id, {
  autoAssignOperators: true,
  autoCreateShifts: true,
  notes: "Prioritize morning shift",
});`,
          },
        ],
      },
      {
        id: "complete-to-ready",
        heading: "3. Production Completion & Order Ready Notification",
        paragraphs: [
          "Once production and QC complete, either releasing the linked MTO batch or calling POST /api/v1/order-planning/orders/:orderId/complete-production closes remaining WorkItems as DONE, consumes capacity reservations, updates order and fulfillment status to READY, and dispatches PREORDER_READY alerts to internal teams and customers.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const ready = await sdk.orderPlanning.completePreorderProduction(order.id, {
  waivePendingQcCheckpoints: true,
  notes: "QC passed; staged at pickup counter",
});

console.log(ready.planningStatus, ready.stage); // "READY", "READY"`,
          },
        ],
      },
    ],
  },
  {
    slug: "product-workflow-customization",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "Use Cases",
    title: "Product Workflow & QC Customization",
    subtitle: "Rule-matched product workflow profiles, configurable QC checklists, and planned batch overrides.",
    lead: "Define tailored operational sequences and rigorous quality control gates per product customization option, automatically synthesize batch operations from matching profiles, and override planned batches prior to shop-floor release.",
    sections: [
      {
        id: "workflow-profiles",
        heading: "1. Defining Product Workflow Profiles",
        paragraphs: [
          "Production engineers configure reusable ProductWorkflowProfile records via POST /api/v1/production/workflow-profiles. Profiles declare priority-ordered matchCriteria against customer order customizationSpecs (for example finish, engraving, or toleranceTier) alongside ordered operations bound to verified work centers.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `const profile = await sdk.engineering.createWorkflowProfile({
  code: "WFP-ANODIZED-QC",
  name: "Anodized Precision Machining & CMM QC",
  itemId: "item_alloy_frame",
  priority: 10,
  matchCriteria: { finish: "anodized", toleranceTier: "aerospace" },
  operations: [
    {
      sequence: 10,
      operationCode: "OP-CNC",
      name: "5-Axis CNC Machining",
      workCenterId: "wc_cnc_01",
      setupMinutes: 30,
      runMinutesPerUnit: 18,
      requiresQcGate: true,
      qcChecklistTemplate: {
        title: "Precision Bore & Surface QC",
        items: [
          {
            id: "chk_surface",
            code: "SURF_VIS",
            label: "Surface anodize uniformity",
            itemType: "PASS_FAIL",
            required: true,
          },
          {
            id: "chk_bore",
            code: "BORE_MM",
            label: "Inner bore diameter",
            itemType: "NUMERIC_MEASUREMENT",
            unit: "mm",
            targetValue: 25.0,
            minValue: 24.95,
            maxValue: 25.05,
            required: true,
          },
          {
            id: "chk_signoff",
            code: "LEAD_SIGN",
            label: "Lead Inspector Sign-Off",
            itemType: "SIGN_OFF",
            requiredRole: "manager",
            required: true,
          },
        ],
      },
    },
  ],
});`,
          },
        ],
      },
      {
        id: "qc-enforcement",
        heading: "2. Deterministic QC Checklist Validation",
        paragraphs: [
          "When a production batch is initialized from matching customizationSpecs or a linked workflowProfileId, operations and QC gates are synthesized directly into the batch. During inspection via inspectQcCheckpoint, numeric measurements are automatically checked against [minValue, maxValue] tolerances, required pass/fail items are verified, and SIGN_OFF items enforce authorized role sign-offs.",
        ],
        table: {
          headers: ["Checklist Item Type", "Validation Enforced on PASSED", "Failure Behavior"],
          rows: [
            ["PASS_FAIL", "Requires recorded result not marked FAILED", "Rejects transition to PASSED"],
            ["NUMERIC_MEASUREMENT", "Requires numeric measuredValue within [minValue, maxValue]", "Rejects out-of-tolerance measurement"],
            ["SIGN_OFF", "Requires signedOffByUserId and matching requiredRole (or owner/admin)", "Rejects unauthorized or missing sign-off"],
          ],
        },
      },
      {
        id: "batch-overrides",
        heading: "3. Previewing & Overriding Planned Batches",
        paragraphs: [
          "Before a batch leaves PLANNED status, planners can simulate cost and cycle-time impacts via GET /api/v1/production/batches/:batchId/workflow-preview and apply profile switches, custom operation sequences, or additional QC checkpoints via POST /api/v1/production/batches/:batchId/customize-workflow. Once a batch is RELEASED or IN_PROGRESS, workflow replacement is locked to protect shop-floor integrity.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `// Preview simulated labor/machine/overhead conversion costs before committing
const preview = await sdk.production.previewBatchWorkflow(batch.id, {
  workflowProfileId: profile.id,
});

// Apply override on PLANNED batch
const customized = await sdk.production.customizeBatchWorkflow(batch.id, {
  workflowProfileId: profile.id,
  reason: "Upgrade to aerospace QC protocol per customer engineering change order",
  requiresFinalQcRelease: true,
});`,
          },
        ],
      },
    ],
  },
  {
    slug: "inventory-transfers",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "Use Cases",
    title: "Inter-Location Transfers & Packing Lists",
    subtitle: "Approval-gated transfer requests, stock reservations, partial dispatch/receive with variance tracking, PDF/CSV packing lists, and MCP tools",
    lead: "Move inventory across branches and warehouses with dedicated transfer requests, unified manager approval routing, atomic source stock reservation, partial multi-shipment fulfillment, variance tracking, and printable PDF or CSV packing lists.",
    sections: [
      {
        id: "transfer-requests-and-approvals",
        heading: "1. Transfer Requests & Manager Approval Inbox",
        paragraphs: [
          "Locations needing stock submit a StockTransferRequest specifying source/destination locations, priority, neededByAt, and requested line quantities. Submitted requests automatically appear in the unified Manager Approval Inbox (GET /api/v1/manager-approvals?entityType=TRANSFER_REQUEST) and can be approved or rejected individually or via batch-decide.",
          "Approval requires the dedicated inventory:approveTransfer permission (owner, admin, and manager roles). Upon approval, Scace validates non-expired source availability, reserves StockBalance.reservedQty atomically, and converts the request into a linked DRAFT StockTransfer ready for warehouse picking.",
        ],
        table: {
          headers: ["Stage", "Endpoint / Tool", "State & Stock Impact"],
          rows: [
            ["Create / Edit", "POST /api/v1/inventory/transfer-requests", "Creates DRAFT (or SUBMITTED with submitImmediately=true); no stock locked yet."],
            ["Submit", "POST .../transfer-requests/:id/submit", "Moves DRAFT -> SUBMITTED and exposes item in /api/v1/manager-approvals."],
            ["Approve & Convert", "POST .../transfer-requests/:id/approve", "Requires inventory:approveTransfer; increments StockBalance.reservedQty and creates linked StockTransfer."],
            ["Batch Decide", "POST /api/v1/manager-approvals/batch-decide", "Supports entityType=TRANSFER_REQUEST alongside shifts, attendance, and work items."],
          ],
        },
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `// 1. Create and submit an inter-location replenishment request
const request = await sdk.inventory.createTransferRequest({
  fromLocationId: "loc_central_wh",
  toLocationId: "loc_downtown_store",
  priority: "HIGH",
  submitImmediately: true,
  reason: "Weekend stock replenishment",
  lines: [
    { itemId: "item_espresso_1kg", requestedQty: 20 },
    { itemId: "item_oat_milk", requestedQty: 15 },
  ],
});

// 2. Manager approves (with optional approvedQty adjustments) & locks source stock
const approved = await sdk.inventory.approveTransferRequest(request.id, {
  decisionNote: "Approved full espresso, partial oat milk",
  lineApprovals: [{ itemId: "item_oat_milk", approvedQty: 12 }],
});
console.log(approved.transfer.transferNumber, approved.transfer.isStockReserved);`,
          },
        ],
      },
      {
        id: "reservations-partial-variance",
        heading: "2. Reservations, Partial Dispatch & Variance Tracking",
        paragraphs: [
          "Reserved quantities cannot be consumed by competing orders or transfers. Warehouse teams can dispatch full or partial quantities across multiple shipments using automated FEFO/FIFO picking or explicit lotAllocations, and optionally close remaining unshipped reservations via closeRemainingReservation=true.",
          "Receiving teams record receivedGoodQty alongside damagedQty, varianceReason (SHORT_SHIPPED, DAMAGED_IN_TRANSIT, EXPIRED_ON_ARRIVAL, MISPICKED, OTHER), and varianceNotes. Closing short or damaged deliveries with closeWithVariance=true settles remaining in-transit balances into RECEIVED_WITH_VARIANCE for audit review.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `// Partial dispatch with carrier & package metadata
await sdk.inventory.dispatchTransfer(approved.transfer.id, {
  carrierName: "Scace Cold Fleet",
  vehicleNumber: "KDM-402B",
  sealNumber: "SEAL-88412",
  packageCount: 3,
  totalWeightKg: 38.5,
  lines: [{ itemId: "item_espresso_1kg", dispatchQty: 15 }],
});

// Receive good stock and log transit variance
await sdk.inventory.receiveTransfer(approved.transfer.id, {
  closeWithVariance: true,
  lines: [
    {
      itemId: "item_espresso_1kg",
      receivedGoodQty: 14,
      damagedQty: 1,
      varianceReason: "DAMAGED_IN_TRANSIT",
      varianceNotes: "1 bag torn during unloading",
    },
  ],
});`,
          },
        ],
      },
      {
        id: "packing-lists-and-mcp",
        heading: "3. Packing Lists (PDF & CSV) & MCP Tools",
        paragraphs: [
          "Every StockTransfer exposes a structured JSON packing list manifest at GET /api/v1/inventory/transfers/:transferId/packing-list containing ship-from/to addresses, carrier/seal metadata, line quantities, picked lots (or pre-dispatch FEFO/FIFO pick suggestions), and variance notes.",
          "Download printable A4 PDF packing slips or formula-safe UTF-8 CSV exports from GET /api/v1/inventory/transfers/:transferId/packing-list/download?format=pdf|csv, or invoke INVENTORY_TRANSFERS MCP tools (inventory_list_transfer_requests, inventory_create_transfer_request, inventory_submit_transfer_request, inventory_review_transfer_request, inventory_get_packing_list, inventory_dispatch_transfer, inventory_receive_transfer).",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "TYPESCRIPT SDK",
            code: `// Fetch structured manifest + suggested/picked lots
const manifest = await sdk.inventory.getTransferPackingList(approved.transfer.id);

// Download printable PDF or CSV packing list
const pdfFile = await sdk.inventory.downloadTransferPackingList(
  approved.transfer.id,
  { format: "pdf" },
);
const csvFile = await sdk.inventory.downloadTransferPackingList(
  approved.transfer.id,
  { format: "csv" },
);
console.log(manifest.transferNumber, pdfFile.filename, csvFile.data.byteLength);`,
          },
        ],
      },
    ],
  },
  {
    slug: "customermates-crm",
    tab: "overview",
    groupId: "user-guides",
    groupTitle: "User Guides",
    title: "CustomerMates CRM",
    subtitle: "Single-instance auto-provisioning, BYO overrides, Docker setup, and webhooks",
    seoTitle: "CustomerMates CRM Integration Guide — Scace Docs",
    seoDescription:
      "Deploy CustomerMates with Docker, generate secrets, configure platform-managed or custom CRM connections, push catalogs, and verify HMAC webhooks.",
    schemaType: "HowTo",
    lead: "Scace integrates with CustomerMates CRM in two modes: a shared single-instance deployment that auto-provisions an isolated workspace per organization, or a per-organization custom override pointing to your own CustomerMates server.",
    sections: [
      {
        id: "customermates-architecture",
        heading: "Architecture & Connection Modes",
        paragraphs: [
          "Every Scace organization resolves its CustomerMates credentials dynamically through either PLATFORM_MANAGED mode (shared server with per-org workspace isolation) or CUSTOM_OVERRIDE mode (dedicated BYO CustomerMates instance).",
          "All outbound CRM requests pass through the Scace API proxy (/api/v1/crm/*), keeping API keys and webhook signing secrets encrypted at rest with AES-256-GCM (CRM_ENCRYPTION_KEY or derived from BETTER_AUTH_SECRET).",
        ],
        diagram: {
          title: "CUSTOMERMATES INTEGRATION TOPOLOGY",
          content: `Scace ERP / POS / SDK
        |
        v
  Scace API (/api/v1/crm/*  &  /api/v1/system/crm/*)
   |- PLATFORM_MANAGED: uses CUSTOMERMATES_BASE_URL + Provisioning API Key
   |- CUSTOM_OVERRIDE:  uses org-specific baseUrl + encrypted apiKey
        |                                       ^
        |  Authorization: Bearer <key>          |  POST /api/v1/crm/webhooks/:orgId
        |  X-Workspace-Id: <workspaceId>        |  X-CustomerMates-Signature (HMAC-SHA256)
        v                                       |
  CustomerMates CRM (http://customermates:4000 or https://crm.yourdomain.com)
        |
        v
  Dedicated PostgreSQL 16 (customermates-postgres) + optional RustFS/S3`,
        },
        table: {
          headers: ["Mode", "Managed By", "Best For"],
          rows: [
            [
              "PLATFORM_MANAGED",
              "Platform Admin (/api/v1/system/crm)",
              "SaaS & multi-tenant self-hosting with automatic workspace provisioning per organization.",
            ],
            [
              "CUSTOM_OVERRIDE",
              "Org Admin (/api/v1/crm/connection)",
              "Enterprise tenants running a dedicated CustomerMates server or custom credentials.",
            ],
            [
              "Sandbox Mode",
              "CUSTOMERMATES_SANDBOX_MODE=true or org sandboxMode",
              "Local development and CI verification without a live CustomerMates instance.",
            ],
          ],
        },
      },
      {
        id: "customermates-docker",
        heading: "Self-Hosted Docker Deployment",
        paragraphs: [
          "The customermates profile in docker/docker-compose.infra.yml starts a dedicated PostgreSQL 16 database (scace-customermates-postgres) alongside scace-customermates, wired to RustFS/S3 storage and Resend email settings automatically.",
          "First copy .env.example to .env and generate strong secrets before bringing up the containers.",
        ],
        codeBlocks: [
          {
            language: "bash",
            label: "1. GENERATE SECRETS & CONFIGURE .ENV",
            code: `cp .env.example .env

# Generate required CustomerMates & Scace encryption secrets
openssl rand -base64 32   # CRM_ENCRYPTION_KEY
openssl rand -base64 32   # CUSTOMERMATES_BETTER_AUTH_SECRET (32+ chars)
openssl rand -base64 32   # CUSTOMERMATES_SECRET_BOX_KEY
openssl rand -hex 32      # CUSTOMERMATES_PROVISIONING_API_KEY
openssl rand -hex 32      # CUSTOMERMATES_WEBHOOK_SECRET
openssl rand -base64 24 | tr -d '/+='  # CUSTOMERMATES_POSTGRES_PASSWORD`,
          },
          {
            language: "bash",
            label: "2. REQUIRED .ENV VALUES FOR INTERNAL DOCKER DNS",
            code: `CRM_ALLOW_PRIVATE_URLS=true
CUSTOMERMATES_BASE_URL=http://customermates:4000
CUSTOMERMATES_PUBLIC_URL=https://crm.yourdomain.com
CUSTOMERMATES_AUTO_PROVISION=true
CUSTOMERMATES_SANDBOX_MODE=false
CUSTOMERMATES_WORKSPACE_SLUG_PREFIX=scace-
CUSTOMERMATES_APP_MODE=self-hosted`,
          },
          {
            language: "bash",
            label: "3. START INFRASTRUCTURE, API & CUSTOMERMATES",
            code: `# Start backing infra (Postgres, Redis, RustFS), Scace API, and CustomerMates CRM
docker compose -f docker/docker-compose.infra.yml -f docker/docker-compose.api.yml --profile customermates up -d

# Verify containers and API health
docker compose -f docker/docker-compose.infra.yml -f docker/docker-compose.api.yml ps`,
          },
        ],
        callout: {
          title: "Private URL Security (SSRF Protection)",
          body: "Scace blocks http://, localhost, and RFC1918 private IPs by default. Only set CRM_ALLOW_PRIVATE_URLS=true when CustomerMates runs inside a trusted Docker/VPC network (such as http://customermates:4000). Cloud metadata hostnames (169.254.0.0/16) remain blocked even when private URLs are allowed.",
          tone: "warning",
        },
      },
      {
        id: "customermates-env-vars",
        heading: "Environment Variable Reference",
        table: {
          headers: ["Variable", "Default", "Description"],
          rows: [
            ["CUSTOMERMATES_BASE_URL", "none", "Base URL used by Scace API to reach CustomerMates (no trailing slash)."],
            ["CUSTOMERMATES_PUBLIC_URL", "CUSTOMERMATES_BASE_URL", "Public BASE_URL passed to the CustomerMates container."],
            ["CUSTOMERMATES_PROVISIONING_API_KEY", "none", "Master bearer key used to call /api/v1/workspaces for auto-provisioning."],
            ["CUSTOMERMATES_WEBHOOK_SECRET", "none", "HMAC-SHA256 signing secret verifying inbound webhooks from CustomerMates."],
            ["CUSTOMERMATES_AUTO_PROVISION", "true", "Automatically provision a workspace when a new Scace organization is created."],
            ["CUSTOMERMATES_SANDBOX_MODE", "false", "Use built-in sandbox workspace responses instead of hitting a live server."],
            ["CUSTOMERMATES_WORKSPACE_SLUG_PREFIX", "scace-", "Prefix applied to provisioned workspace slugs (lowercase alphanumeric + hyphen)."],
            ["CRM_ENCRYPTION_KEY", "derived from BETTER_AUTH_SECRET", "Dedicated AES-256-GCM key encrypting CRM API keys and webhook secrets."],
            ["CRM_ALLOW_PRIVATE_URLS", "false", "Allow http:// and private VPC/Docker hostnames for self-hosted deployments."],
            ["CRM_REQUEST_TIMEOUT_MS", "10000", "Timeout (1000–60000 ms) for outbound requests to CustomerMates."],
            ["CUSTOMERMATES_BETTER_AUTH_SECRET", "BETTER_AUTH_SECRET", "32+ char session secret for the self-hosted CustomerMates container."],
            ["CUSTOMERMATES_SECRET_BOX_KEY", "none", "32-byte encryption key for the CustomerMates container secret box."],
            ["CUSTOMERMATES_POSTGRES_PASSWORD", "customermates_dev_password", "Password for the dedicated PostgreSQL 16 database container."],
            ["CUSTOMERMATES_RESEND_OPERATOR_EMAIL", "RESEND_FROM_EMAIL", "Bare sender email address (e.g. crm@yourdomain.com). Must NOT contain display names or angle brackets."],
            ["CUSTOMERMATES_S3_* / RESEND_*", "RustFS / Scace Resend", "Optional overrides for CustomerMates file storage and transactional email."],
          ],
        },
      },
      {
        id: "customermates-platform-admin",
        heading: "Platform Admin Setup & Provisioning",
        paragraphs: [
          "System admins (emails listed in SYSTEM_ADMIN_EMAILS) can manage the global single-instance CustomerMates configuration at runtime via /api/v1/system/crm without restarting the API. Database settings override environment defaults, and masked tails (for example ****4821) are returned instead of plaintext secrets.",
          "When provisioning runs, Scace sends POST /api/v1/workspaces to CustomerMates with Authorization: Bearer <provisioningApiKey>. If a workspace already exists for that slug, Scace recovers its workspace ID via GET /api/v1/workspaces?slug=<slug>.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "PLATFORM ADMIN SETUP (@SCACE/SDK)",
            code: `// 1. Configure shared single-instance CustomerMates settings
await sdk.systemCrm.upsertPlatformConfig({
  isEnabled: true,
  autoProvisionOnOrgCreate: true,
  baseUrl: "http://customermates:4000",
  provisioningApiKey: process.env.CUSTOMERMATES_PROVISIONING_API_KEY,
  webhookSecret: process.env.CUSTOMERMATES_WEBHOOK_SECRET,
  defaultSandboxMode: false,
  workspaceSlugPrefix: "scace-",
});

// 2. Verify live connectivity
const status = await sdk.systemCrm.testPlatformConnection();
console.log(status);

// 3. Provision any organizations missing a CustomerMates workspace
const summary = await sdk.systemCrm.provisionMissingWorkspaces();
console.log(summary);`,
          },
        ],
      },
      {
        id: "customermates-org-setup",
        heading: "Organization Connections, Staff Mapping & Catalog Push",
        paragraphs: [
          "Organizations automatically inherit the platform-managed workspace, or admins with crm:configure permission can bind a custom CustomerMates server via PUT /api/v1/crm/connection. Call POST /api/v1/crm/connection/reset-managed to revert to the platform workspace at any time.",
          "Before assigning deal/company owners in CustomerMates, map Scace staff profiles to CustomerMates user IDs via POST /api/v1/crm/staff-mappings. Use POST /api/v1/crm/catalog/push to sync ERP items and services into CustomerMates.",
        ],
        codeBlocks: [
          {
            language: "typescript",
            label: "ORG CONNECTION, STAFF MAPPING & CATALOG SYNC",
            code: `// Check active CRM connection status (masked credentials)
const conn = await sdk.crm.getConnection();

// Optional: override with a dedicated CustomerMates server
await sdk.crm.upsertConnection({
  baseUrl: "https://crm.acme.example",
  workspaceId: "ws_acme_prod",
  apiKey: "cm_live_your_api_key",
  webhookSecret: "cm_whsec_your_secret",
  isEnabled: true,
  sandboxMode: false,
});

// Test connection & map an ERP staff profile to a CustomerMates user ID
await sdk.crm.testConnection();
await sdk.crm.upsertStaffMapping({
  staffId: "stf_01",
  externalUserId: "usr_cm_42",
});

// Push ERP catalog items into CustomerMates
await sdk.crm.pushCatalog({});`,
          },
        ],
      },
      {
        id: "customermates-resources",
        heading: "Proxied CRM Endpoints & SDK Methods",
        table: {
          headers: ["Resource", "API Base Path", "SDK Methods (sdk.crm.*)"],
          rows: [
            ["Contacts", "/api/v1/crm/contacts", "listContacts, getContact, createContact, updateContact, deleteContact"],
            ["Companies", "/api/v1/crm/companies", "listCompanies, getCompany, createCompany, updateCompany, deleteCompany"],
            ["Deals", "/api/v1/crm/deals", "listDeals, getDeal, createDeal, updateDeal, deleteDeal"],
            ["Deal Items", "/api/v1/crm/deals/:dealId/items", "listDealItems, linkDealItem, unlinkDealItem"],
            ["Services", "/api/v1/crm/services", "listServices, createService"],
            ["Tasks", "/api/v1/crm/tasks", "listTasks, createTask, updateTask, deleteTask"],
            ["Webhooks", "/api/v1/crm/webhooks/events", "listWebhookEvents, ingestWebhook"],
          ],
        },
        codeBlocks: [
          {
            language: "typescript",
            label: "CREATE CONTACT, COMPANY & DEAL",
            code: `const company = await sdk.crm.createCompany({
  name: "Acme Wholesale Ltd",
  website: "https://acme.example",
  industry: "Distribution",
});

const contact = await sdk.crm.createContact({
  firstName: "Amina",
  lastName: "Ochieng",
  email: "amina@acme.example",
  phone: "+254712345678",
  companyId: company.id,
});

const deal = await sdk.crm.createDeal({
  title: "Q1 Bulk Supply Agreement",
  contactId: contact.id,
  companyId: company.id,
});`,
          },
        ],
      },
      {
        id: "customermates-webhooks",
        heading: "Inbound Webhooks & HMAC-SHA256 Verification",
        paragraphs: [
          "Configure CustomerMates to send webhooks to POST /api/v1/crm/webhooks/:organizationId (inside Docker compose this defaults to SCACE_WEBHOOK_BASE_URL=http://api:3000/api/v1/crm/webhooks).",
          "Requests are authenticated using timing-safe HMAC-SHA256 verification against the organization's webhookSecret (or the global CUSTOMERMATES_WEBHOOK_SECRET in PLATFORM_MANAGED mode). Duplicate deliveries sharing the same delivery ID are safely ignored and return { accepted: true, duplicate: true }.",
        ],
        bullets: [
          "Accepted signature headers: x-customermates-signature, x-webhook-signature, x-signature-256, or x-hub-signature-256.",
          "Accepted signature formats: raw 64-char hex digest, sha256=<hex>, or v1=<hex> (comma-separated header supported).",
          "Accepted idempotency headers: x-customermates-delivery, x-webhook-id, or x-delivery-id (falls back to payload deliveryId / id).",
          "When Temporal is enabled, ingested webhooks automatically trigger the CRM_SYNC workflow (crmSyncWorkflow) for durable background processing and retries.",
        ],
        codeBlocks: [
          {
            language: "bash",
            label: "TEST AN INBOUND WEBHOOK WITH CURL",
            code: `ORG_ID="org_your_id"
SECRET="$CUSTOMERMATES_WEBHOOK_SECRET"
BODY='{"id":"del_001","event":"deal.updated","data":{"id":"deal_42"}}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$SECRET" | awk '{print $2}')

curl -X POST "http://localhost:3000/api/v1/crm/webhooks/$ORG_ID" \\
  -H "Content-Type: application/json" \\
  -H "x-customermates-delivery: del_001" \\
  -H "x-customermates-signature: sha256=$SIG" \\
  -d "$BODY"`,
          },
        ],
      },
      {
        id: "customermates-troubleshooting",
        heading: "Troubleshooting Common Issues",
        table: {
          headers: ["Error / Symptom", "Cause", "Resolution"],
          rows: [
            [
              "Localhost / private IP URL rejected",
              "CRM_ALLOW_PRIVATE_URLS is false (default SSRF protection).",
              "Set CRM_ALLOW_PRIVATE_URLS=true for trusted Docker/VPC URLs, or use an https:// public endpoint.",
            ],
            [
              "Single-instance CustomerMates is not configured yet",
              "Missing CUSTOMERMATES_BASE_URL or CUSTOMERMATES_PROVISIONING_API_KEY.",
              "Set both env vars or save them via PUT /api/v1/system/crm (or enable sandbox mode for dev).",
            ],
            [
              "Invalid CustomerMates webhook signature (401)",
              "Mismatched secret or modified raw JSON body before signing.",
              "Verify CUSTOMERMATES_WEBHOOK_SECRET matches both services and sign the exact raw UTF-8 request body.",
            ],
            [
              "Staff profile is not mapped to a CustomerMates user",
              "Creating/assigning a record with ownerStaffId before mapping.",
              "Create a mapping first via POST /api/v1/crm/staff-mappings.",
            ],
            [
              "Cannot decrypt stored CRM secret after restart",
              "CRM_ENCRYPTION_KEY (or BETTER_AUTH_SECRET) changed after saving.",
              "Restore the original key or re-save the API key and webhook secret via the connection endpoint.",
            ],
            [
              "Resend rejected an email: validation_error (Invalid `from` field)",
              "CUSTOMERMATES_RESEND_OPERATOR_EMAIL (or inherited RESEND_FROM_EMAIL) is empty, has literal quotes, or already contains a display name like 'Scace <...>', causing CustomerMates to double-wrap it into an invalid format.",
              "Set CUSTOMERMATES_RESEND_OPERATOR_EMAIL to a bare verified email (e.g. crm@yourdomain.com or noreply@yourdomain.com) without angle brackets, verify the domain in Resend, and restart the container.",
            ],
          ],
        },
      },
    ],
  },
];

export const GUIDE_PAGES: GuidePage[] = [
  ...USER_MCP_POS_GUIDES,
  ...CORE_GUIDE_PAGES,
];

export function findGuideBySlug(slug: string): GuidePage | undefined {
  return GUIDE_PAGES.find((g) => g.slug === slug);
}

export function getGuideBySlug(slug: string): GuidePage {
  return findGuideBySlug(slug) ?? GUIDE_PAGES[0]!;
}

export function getGuideGroupsForTab(tab: SidebarTabId): GuideGroup[] {
  return GUIDE_GROUPS.filter((group) => group.tab === tab);
}

export function getTabDefaultPathname(tab: SidebarTabId): string {
  switch (tab) {
    case "overview":
      return "/";
    case "api":
      return "/api";
    case "mcp":
      return "/docs/mcp-overview";
    case "pos":
      return "/docs/pos-overview";
  }
}
