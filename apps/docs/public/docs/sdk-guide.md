# Using @scace/sdk

> The @scace/sdk package ships complete TypeScript types, automatic OAuth2 token caching, binary PDF/stream downloads, multipart uploads, and discriminated error handling.

- Category: TypeScript SDK
- Track: api
- HTML URL: https://docs.scace.io/docs/sdk-guide
- Markdown URL: https://docs.scace.io/docs/sdk-guide.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Install & Initialize Once

Create a single shared client instance during application startup. Every API endpoint snippet in this portal omits this initialization block by default and reuses the exported sdk instance.

**INSTALL**

```bash
npm install @scace/sdk
```

**TYPESCRIPT SDK**

```typescript
import { createScaceClient } from "@scace/sdk";

export const sdk = createScaceClient({
  baseUrl: "https://api.scace.io",
  auth: {
    type: "oauth2ClientCredentials",
    clientId: process.env.SCACE_CLIENT_ID!,
    clientSecret: process.env.SCACE_CLIENT_SECRET!,
    scope: "order:read invoice:read",
  },
  organizationId: "org_01J9XYZ",
});
```

## 2. Calling Endpoints & sdk.safe()

Reuse your initialized sdk client across modules and wrap calls in sdk.safe() when you prefer typed result objects over thrown ScaceApiError exceptions.

**TYPESCRIPT SDK**

```typescript
const result = await sdk.safe(sdk.orders.listOrders({ limit: 10 }));
if (!result.ok) {
  console.error(result.error.code, result.error.requestId);
}
```
