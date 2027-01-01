# CustomerMates CRM

> Scace integrates with CustomerMates CRM in two modes: a shared single-instance deployment that auto-provisions an isolated workspace per organization, or a per-organization custom override pointing to your own CustomerMates server.

- Category: User Guides
- Track: overview
- HTML URL: https://docs.scace.io/docs/customermates-crm
- Markdown URL: https://docs.scace.io/docs/customermates-crm.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Architecture & Connection Modes

Every Scace organization resolves its CustomerMates credentials dynamically through either PLATFORM_MANAGED mode (shared server with per-org workspace isolation) or CUSTOM_OVERRIDE mode (dedicated BYO CustomerMates instance).

All outbound CRM requests pass through the Scace API proxy (/api/v1/crm/*), keeping API keys and webhook signing secrets encrypted at rest with AES-256-GCM (CRM_ENCRYPTION_KEY or derived from BETTER_AUTH_SECRET).

**CUSTOMERMATES INTEGRATION TOPOLOGY**

```text
Scace ERP / POS / SDK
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
  Dedicated PostgreSQL 16 (customermates-postgres) + optional RustFS/S3
```

| Mode | Managed By | Best For |
| --- | --- | --- |
| PLATFORM_MANAGED | Platform Admin (/api/v1/system/crm) | SaaS & multi-tenant self-hosting with automatic workspace provisioning per organization. |
| CUSTOM_OVERRIDE | Org Admin (/api/v1/crm/connection) | Enterprise tenants running a dedicated CustomerMates server or custom credentials. |
| Sandbox Mode | CUSTOMERMATES_SANDBOX_MODE=true or org sandboxMode | Local development and CI verification without a live CustomerMates instance. |

## Self-Hosted Docker Deployment

The customermates profile in docker/docker-compose.infra.yml starts a dedicated PostgreSQL 16 database (scace-customermates-postgres) alongside scace-customermates, wired to RustFS/S3 storage and Resend email settings automatically.

First copy .env.example to .env and generate strong secrets before bringing up the containers.

> **WARNING — Private URL Security (SSRF Protection)**: Scace blocks http://, localhost, and RFC1918 private IPs by default. Only set CRM_ALLOW_PRIVATE_URLS=true when CustomerMates runs inside a trusted Docker/VPC network (such as http://customermates:4000). Cloud metadata hostnames (169.254.0.0/16) remain blocked even when private URLs are allowed.

**1. GENERATE SECRETS & CONFIGURE .ENV**

```bash
cp .env.example .env

# Generate required CustomerMates & Scace encryption secrets
openssl rand -base64 32   # CRM_ENCRYPTION_KEY
openssl rand -base64 32   # CUSTOMERMATES_BETTER_AUTH_SECRET (32+ chars)
openssl rand -base64 32   # CUSTOMERMATES_SECRET_BOX_KEY
openssl rand -hex 32      # CUSTOMERMATES_PROVISIONING_API_KEY
openssl rand -hex 32      # CUSTOMERMATES_WEBHOOK_SECRET
openssl rand -base64 24 | tr -d '/+='  # CUSTOMERMATES_POSTGRES_PASSWORD
```

**2. REQUIRED .ENV VALUES FOR INTERNAL DOCKER DNS**

```bash
CRM_ALLOW_PRIVATE_URLS=true
CUSTOMERMATES_BASE_URL=http://customermates:4000
CUSTOMERMATES_PUBLIC_URL=https://crm.yourdomain.com
CUSTOMERMATES_AUTO_PROVISION=true
CUSTOMERMATES_SANDBOX_MODE=false
CUSTOMERMATES_WORKSPACE_SLUG_PREFIX=scace-
CUSTOMERMATES_APP_MODE=self-hosted
```

**3. START INFRASTRUCTURE, API & CUSTOMERMATES**

```bash
# Start backing infra (Postgres, Redis, RustFS), Scace API, and CustomerMates CRM
docker compose -f docker/docker-compose.infra.yml -f docker/docker-compose.api.yml --profile customermates up -d

# Verify containers and API health
docker compose -f docker/docker-compose.infra.yml -f docker/docker-compose.api.yml ps
```

## Environment Variable Reference

| Variable | Default | Description |
| --- | --- | --- |
| CUSTOMERMATES_BASE_URL | none | Base URL used by Scace API to reach CustomerMates (no trailing slash). |
| CUSTOMERMATES_PUBLIC_URL | CUSTOMERMATES_BASE_URL | Public BASE_URL passed to the CustomerMates container. |
| CUSTOMERMATES_PROVISIONING_API_KEY | none | Master bearer key used to call /api/v1/workspaces for auto-provisioning. |
| CUSTOMERMATES_WEBHOOK_SECRET | none | HMAC-SHA256 signing secret verifying inbound webhooks from CustomerMates. |
| CUSTOMERMATES_AUTO_PROVISION | true | Automatically provision a workspace when a new Scace organization is created. |
| CUSTOMERMATES_SANDBOX_MODE | false | Use built-in sandbox workspace responses instead of hitting a live server. |
| CUSTOMERMATES_WORKSPACE_SLUG_PREFIX | scace- | Prefix applied to provisioned workspace slugs (lowercase alphanumeric + hyphen). |
| CRM_ENCRYPTION_KEY | derived from BETTER_AUTH_SECRET | Dedicated AES-256-GCM key encrypting CRM API keys and webhook secrets. |
| CRM_ALLOW_PRIVATE_URLS | false | Allow http:// and private VPC/Docker hostnames for self-hosted deployments. |
| CRM_REQUEST_TIMEOUT_MS | 10000 | Timeout (1000–60000 ms) for outbound requests to CustomerMates. |
| CUSTOMERMATES_BETTER_AUTH_SECRET | BETTER_AUTH_SECRET | 32+ char session secret for the self-hosted CustomerMates container. |
| CUSTOMERMATES_SECRET_BOX_KEY | none | 32-byte encryption key for the CustomerMates container secret box. |
| CUSTOMERMATES_POSTGRES_PASSWORD | customermates_dev_password | Password for the dedicated PostgreSQL 16 database container. |
| CUSTOMERMATES_RESEND_OPERATOR_EMAIL | RESEND_FROM_EMAIL | Bare sender email address (e.g. crm@yourdomain.com). Must NOT contain display names or angle brackets. |
| CUSTOMERMATES_S3_* / RESEND_* | RustFS / Scace Resend | Optional overrides for CustomerMates file storage and transactional email. |

## Platform Admin Setup & Provisioning

System admins (emails listed in SYSTEM_ADMIN_EMAILS) can manage the global single-instance CustomerMates configuration at runtime via /api/v1/system/crm without restarting the API. Database settings override environment defaults, and masked tails (for example ****4821) are returned instead of plaintext secrets.

When provisioning runs, Scace sends POST /api/v1/workspaces to CustomerMates with Authorization: Bearer <provisioningApiKey>. If a workspace already exists for that slug, Scace recovers its workspace ID via GET /api/v1/workspaces?slug=<slug>.

**PLATFORM ADMIN SETUP (@SCACE/SDK)**

```typescript
// 1. Configure shared single-instance CustomerMates settings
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
console.log(summary);
```

## Organization Connections, Staff Mapping & Catalog Push

Organizations automatically inherit the platform-managed workspace, or admins with crm:configure permission can bind a custom CustomerMates server via PUT /api/v1/crm/connection. Call POST /api/v1/crm/connection/reset-managed to revert to the platform workspace at any time.

Before assigning deal/company owners in CustomerMates, map Scace staff profiles to CustomerMates user IDs via POST /api/v1/crm/staff-mappings. Use POST /api/v1/crm/catalog/push to sync ERP items and services into CustomerMates.

**ORG CONNECTION, STAFF MAPPING & CATALOG SYNC**

```typescript
// Check active CRM connection status (masked credentials)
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
await sdk.crm.pushCatalog({});
```

## Proxied CRM Endpoints & SDK Methods

| Resource | API Base Path | SDK Methods (sdk.crm.*) |
| --- | --- | --- |
| Contacts | /api/v1/crm/contacts | listContacts, getContact, createContact, updateContact, deleteContact |
| Companies | /api/v1/crm/companies | listCompanies, getCompany, createCompany, updateCompany, deleteCompany |
| Deals | /api/v1/crm/deals | listDeals, getDeal, createDeal, updateDeal, deleteDeal |
| Deal Items | /api/v1/crm/deals/:dealId/items | listDealItems, linkDealItem, unlinkDealItem |
| Services | /api/v1/crm/services | listServices, createService |
| Tasks | /api/v1/crm/tasks | listTasks, createTask, updateTask, deleteTask |
| Webhooks | /api/v1/crm/webhooks/events | listWebhookEvents, ingestWebhook |

**CREATE CONTACT, COMPANY & DEAL**

```typescript
const company = await sdk.crm.createCompany({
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
});
```

## Inbound Webhooks & HMAC-SHA256 Verification

Configure CustomerMates to send webhooks to POST /api/v1/crm/webhooks/:organizationId (inside Docker compose this defaults to SCACE_WEBHOOK_BASE_URL=http://api:3000/api/v1/crm/webhooks).

Requests are authenticated using timing-safe HMAC-SHA256 verification against the organization's webhookSecret (or the global CUSTOMERMATES_WEBHOOK_SECRET in PLATFORM_MANAGED mode). Duplicate deliveries sharing the same delivery ID are safely ignored and return { accepted: true, duplicate: true }.

- Accepted signature headers: x-customermates-signature, x-webhook-signature, x-signature-256, or x-hub-signature-256.
- Accepted signature formats: raw 64-char hex digest, sha256=<hex>, or v1=<hex> (comma-separated header supported).
- Accepted idempotency headers: x-customermates-delivery, x-webhook-id, or x-delivery-id (falls back to payload deliveryId / id).
- When Temporal is enabled, ingested webhooks automatically trigger the CRM_SYNC workflow (crmSyncWorkflow) for durable background processing and retries.

**TEST AN INBOUND WEBHOOK WITH CURL**

```bash
ORG_ID="org_your_id"
SECRET="$CUSTOMERMATES_WEBHOOK_SECRET"
BODY='{"id":"del_001","event":"deal.updated","data":{"id":"deal_42"}}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$SECRET" | awk '{print $2}')

curl -X POST "http://localhost:3000/api/v1/crm/webhooks/$ORG_ID" \
  -H "Content-Type: application/json" \
  -H "x-customermates-delivery: del_001" \
  -H "x-customermates-signature: sha256=$SIG" \
  -d "$BODY"
```

## Troubleshooting Common Issues

| Error / Symptom | Cause | Resolution |
| --- | --- | --- |
| Localhost / private IP URL rejected | CRM_ALLOW_PRIVATE_URLS is false (default SSRF protection). | Set CRM_ALLOW_PRIVATE_URLS=true for trusted Docker/VPC URLs, or use an https:// public endpoint. |
| Single-instance CustomerMates is not configured yet | Missing CUSTOMERMATES_BASE_URL or CUSTOMERMATES_PROVISIONING_API_KEY. | Set both env vars or save them via PUT /api/v1/system/crm (or enable sandbox mode for dev). |
| Invalid CustomerMates webhook signature (401) | Mismatched secret or modified raw JSON body before signing. | Verify CUSTOMERMATES_WEBHOOK_SECRET matches both services and sign the exact raw UTF-8 request body. |
| Staff profile is not mapped to a CustomerMates user | Creating/assigning a record with ownerStaffId before mapping. | Create a mapping first via POST /api/v1/crm/staff-mappings. |
| Cannot decrypt stored CRM secret after restart | CRM_ENCRYPTION_KEY (or BETTER_AUTH_SECRET) changed after saving. | Restore the original key or re-save the API key and webhook secret via the connection endpoint. |
| Resend rejected an email: validation_error (Invalid `from` field) | CUSTOMERMATES_RESEND_OPERATOR_EMAIL (or inherited RESEND_FROM_EMAIL) is empty, has literal quotes, or already contains a display name like 'Scace <...>', causing CustomerMates to double-wrap it into an invalid format. | Set CUSTOMERMATES_RESEND_OPERATOR_EMAIL to a bare verified email (e.g. crm@yourdomain.com or noreply@yourdomain.com) without angle brackets, verify the domain in Resend, and restart the container. |
