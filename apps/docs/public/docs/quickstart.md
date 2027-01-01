# Quickstart

> Follow these steps to inspect live API health, create an organization workspace, and query resources using either cURL or the official @scace/sdk package.

- Category: Getting Started
- Track: overview
- HTML URL: https://docs.scace.io/docs/quickstart
- Markdown URL: https://docs.scace.io/docs/quickstart.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Initialize @scace/sdk & Verify Readiness

Install @scace/sdk and instantiate a shared client once with your base URL, authentication token, and organizationId. All remaining SDK examples in these guides assume this initialized sdk instance.

**TYPESCRIPT SDK**

```typescript
import { createScaceClient } from "@scace/sdk";

export const sdk = createScaceClient({
  baseUrl: "https://api.scace.io",
  auth: { type: "pat", token: process.env.SCACE_PAT! },
  organizationId: "org_01J9XYZ",
});

const health = await sdk.health.check();
```

**JSON**

```json
{
  "status": "ok",
  "timestamp": "2026-11-27T10:51:29.985Z",
  "services": {
    "postgres": "up",
    "redis": "up",
    "rustfs": "up"
  }
}
```

## 2. Query Organization Resources

Once sdk is initialized, call any organization-scoped domain namespace directly without repeating client setup.

**TYPESCRIPT SDK**

```typescript
const overview = await sdk.organizations.getCurrentOrganization();
const items = await sdk.items.listItems({ limit: 25 });
console.log(overview.organization.name, items.items.length);
```
