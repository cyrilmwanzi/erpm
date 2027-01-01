# Service Discovery API Reference

> Scace REST API namespace `sdk.system` (Platform & Observability) — 5 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.system`
- HTML URL: https://docs.scace.io/api/system
- Markdown URL: https://docs.scace.io/api/system.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/.well-known/assetlinks.json` | `sdk.system.getAssetLinks` | public |
| GET | `/healthz` | `sdk.system.getHealthz` | public |
| GET | `/live` | `sdk.system.getLive` | public |
| GET | `/ready` | `sdk.system.getReady` | public |
| GET | `/` | `sdk.system.getServiceInfo` | public |

## GET /.well-known/assetlinks.json

### Get Asset Links

- SDK Method: `sdk.system.getAssetLinks`
- Auth Mode: `public`
- Controller: `RootController` (`apps/api/src/health/root.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `relation` | `string[]` | yes | - |
| `target` | `{ namespace: "android_app"; package_name: string; sha256_cert_fingerprints: string[]; }` | yes | - |
| `target.namespace` | `"android_app"` | yes | - |
| `target.package_name` | `string` | yes | - |
| `target.sha256_cert_fingerprints` | `string[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.system.getAssetLinks();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/.well-known/assetlinks.json"
```

## GET /healthz

### Get Healthz

- SDK Method: `sdk.system.getHealthz`
- Auth Mode: `public`
- Controller: `RootController` (`apps/api/src/health/root.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `string` | yes | - |
| `timestamp` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.system.getHealthz();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/healthz"
```

## GET /live

### Get Live

- SDK Method: `sdk.system.getLive`
- Auth Mode: `public`
- Controller: `RootController` (`apps/api/src/health/root.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `string` | yes | - |
| `timestamp` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.system.getLive();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/live"
```

## GET /ready

### Get Ready

- SDK Method: `sdk.system.getReady`
- Auth Mode: `public`
- Controller: `RootController` (`apps/api/src/health/root.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `string` | yes | - |
| `timestamp` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.system.getReady();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/ready"
```

## GET /

### Get Service Info

- SDK Method: `sdk.system.getServiceInfo`
- Auth Mode: `public`
- Controller: `RootController` (`apps/api/src/health/root.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `service` | `string` | yes | - |
| `status` | `string` | yes | - |
| `endpoints` | `{ health: string; auth: string; me: string; organizationCurrent: string; organizationPermissions: string; organizationSettings: string; o...` | yes | - |
| `endpoints.health` | `string` | yes | - |
| `endpoints.auth` | `string` | yes | - |
| `endpoints.me` | `string` | yes | - |
| `endpoints.organizationCurrent` | `string` | yes | - |
| `endpoints.organizationPermissions` | `string` | yes | - |
| `endpoints.organizationSettings` | `string` | yes | - |
| `endpoints.organizationMembers` | `string` | yes | - |
| `endpoints.organizationInvitations` | `string` | yes | - |
| `endpoints.organizationAuditLogs` | `string` | yes | - |
| `endpoints.items` | `string` | yes | - |
| `endpoints.locations` | `string` | yes | - |
| `endpoints.inventory` | `string` | yes | - |
| `endpoints.suppliers` | `string` | yes | - |
| `endpoints.purchaseOrders` | `string` | yes | - |
| `endpoints.deliveries` | `string` | yes | - |
| `endpoints.production` | `string` | yes | - |
| `endpoints.vendorBills` | `string` | yes | - |
| `endpoints.storage` | `string` | yes | - |
| `endpoints.departments` | `string` | yes | - |
| `endpoints.staff` | `string` | yes | - |
| `endpoints.teams` | `string` | yes | - |
| `endpoints.schedules` | `string` | yes | - |
| `endpoints.holidays` | `string` | yes | - |
| `endpoints.timeOff` | `string` | yes | - |
| `endpoints.availability` | `string` | yes | - |
| `endpoints.calendar` | `string` | yes | - |
| `endpoints.crm` | `string` | yes | - |
| `endpoints.pricing` | `string` | yes | - |
| `endpoints.customers` | `string` | yes | - |
| `endpoints.orders` | `string` | yes | - |
| `endpoints.invoices` | `string` | yes | - |
| `endpoints.payments` | `string` | yes | - |
| `endpoints.receipts` | `string` | yes | - |
| `endpoints.fulfillments` | `string` | yes | - |
| `endpoints.staffJobs` | `string` | yes | - |
| `endpoints.openidConfiguration` | `string` | yes | - |
| `endpoints.oauthAuthorizationServer` | `string` | yes | - |
| `endpoints.oauthProtectedResource` | `string` | yes | - |
| `endpoints.jwks` | `string` | yes | - |
| `endpoints.assetLinks` | `string` | yes | - |
| `endpoints.oauthAuthorize` | `string` | yes | - |
| `endpoints.oauthRegister` | `string` | yes | - |
| `endpoints.oauthToken` | `string` | yes | - |
| `endpoints.oauthDeviceCode` | `string` | yes | - |
| `endpoints.oauthDeviceVerify` | `string` | yes | - |
| `endpoints.oauthIntrospect` | `string` | yes | - |
| `endpoints.oauthRevoke` | `string` | yes | - |
| `endpoints.pats` | `string` | yes | - |
| `endpoints.oauthClients` | `string` | yes | - |
| `endpoints.devices` | `string` | yes | - |
| `endpoints.passkeys` | `string` | yes | - |
| `endpoints.ssoProviders` | `string` | yes | - |
| `endpoints.ssoConfig` | `string` | yes | - |
| `endpoints.mcp` | `string` | yes | - |
| `endpoints.mcpRpc` | `string` | yes | - |
| `endpoints.mcpPolicy` | `string` | yes | - |
| `endpoints.mcpClientRules` | `string` | yes | - |
| `endpoints.mcpTools` | `string` | yes | - |
| `endpoints.mcpActions` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.system.getServiceInfo();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/"
```
