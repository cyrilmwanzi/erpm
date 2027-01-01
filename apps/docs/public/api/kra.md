# Kra API Reference

> Scace REST API namespace `sdk.kra` (API Reference) — 11 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.kra`
- HTML URL: https://docs.scace.io/api/kra
- Markdown URL: https://docs.scace.io/api/kra.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/kra/entitlement` | `sdk.kra.getEntitlement` | authenticated |
| GET | `/api/v1/kra/config` | `sdk.kra.getConfig` | authenticated |
| PUT | `/api/v1/kra/config` | `sdk.kra.upsertConfig` | authenticated |
| PUT | `/api/v1/kra/branches` | `sdk.kra.upsertBranches` | authenticated |
| POST | `/api/v1/kra/initialize` | `sdk.kra.initializeAndTest` | authenticated |
| POST | `/api/v1/kra/test` | `sdk.kra.testConnection` | authenticated |
| POST | `/api/v1/kra/items/:itemId/sync` | `sdk.kra.syncItem` | authenticated |
| POST | `/api/v1/kra/items/sync-pending` | `sdk.kra.syncPendingItems` | authenticated |
| GET | `/api/v1/kra/submissions` | `sdk.kra.listSubmissions` | authenticated |
| POST | `/api/v1/kra/submissions/:submissionId/retry` | `sdk.kra.retrySubmission` | authenticated |
| POST | `/api/v1/kra/submissions/retry-pending` | `sdk.kra.retryAllPending` | authenticated |

## GET /api/v1/kra/entitlement

### Get Entitlement

- SDK Method: `sdk.kra.getEntitlement`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `platformAllowed` | `boolean` | yes | - |
| `reason` | `string` | yes | nullable |
| `availabilityMode` | `unknown` | yes | - |
| `planCode` | `string` | yes | - |
| `planName` | `string` | yes | - |
| `planAllowsKra` | `boolean` | yes | - |
| `allowedProviders` | `unknown[]` | yes | - |
| `defaultProvider` | `unknown` | yes | - |
| `defaultEnvironment` | `unknown` | yes | - |
| `allowOrgCustomRest` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.getEntitlement();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/kra/entitlement" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/kra/config

### Get Config

- SDK Method: `sdk.kra.getConfig`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `entitlement` | `unknown` | yes | - |
| `config` | `{ id: unknown; organizationId: unknown; isEnabled: unknown; provider: unknown; environment: unknown; failureMode: unknown; autoSyncItems:...` | yes | nullable |
| `config.id` | `unknown` | yes | - |
| `config.organizationId` | `unknown` | yes | - |
| `config.isEnabled` | `unknown` | yes | - |
| `config.provider` | `unknown` | yes | - |
| `config.environment` | `unknown` | yes | - |
| `config.failureMode` | `unknown` | yes | - |
| `config.autoSyncItems` | `unknown` | yes | - |
| `config.autoSyncStock` | `unknown` | yes | - |
| `config.kraPin` | `unknown` | yes | - |
| `config.taxpayerName` | `unknown` | yes | - |
| `config.defaultBranchId` | `unknown` | yes | - |
| `config.deviceSerialNumber` | `unknown` | yes | - |
| `config.hasCmcKey` | `boolean` | yes | - |
| `config.maskedCmcKey` | `string` | yes | nullable |
| `config.hasApiKey` | `boolean` | yes | - |
| `config.maskedApiKey` | `string` | yes | nullable |
| `config.hasApiSecret` | `boolean` | yes | - |
| `config.maskedApiSecret` | `string` | yes | nullable |
| `config.customEndpointUrl` | `unknown` | yes | - |
| `config.hasCustomWebhookSecret` | `boolean` | yes | - |
| `config.maskedCustomWebhookSecret` | `string` | yes | nullable |
| `config.lastInitializedAt` | `unknown` | yes | - |
| `config.lastConnectionTestAt` | `unknown` | yes | - |
| `config.lastConnectionStatus` | `unknown` | yes | - |
| `config.lastConnectionError` | `unknown` | yes | - |
| `config.createdAt` | `unknown` | yes | - |
| `config.updatedAt` | `unknown` | yes | - |
| `branches` | `unknown` | yes | - |
| `stats` | `{ fiscalized: number; pending: number; failed: number; total: number; }` | yes | - |
| `stats.fiscalized` | `number` | yes | - |
| `stats.pending` | `number` | yes | - |
| `stats.failed` | `number` | yes | - |
| `stats.total` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.getConfig();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/kra/config" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## PUT /api/v1/kra/config

### Upsert Config

- SDK Method: `sdk.kra.upsertConfig`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isEnabled` | `boolean` | no | - |
| `provider` | `unknown` | no | - |
| `environment` | `unknown` | no | - |
| `failureMode` | `unknown` | no | - |
| `autoSyncItems` | `boolean` | no | - |
| `autoSyncStock` | `boolean` | no | - |
| `kraPin` | `string` | no | nullable |
| `taxpayerName` | `string` | no | nullable |
| `defaultBranchId` | `string` | no | - |
| `deviceSerialNumber` | `string` | no | nullable |
| `cmcKey` | `string` | no | nullable |
| `apiKey` | `string` | no | nullable |
| `apiSecret` | `string` | no | nullable |
| `customEndpointUrl` | `string` | no | nullable |
| `customWebhookSecret` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `entitlement` | `unknown` | yes | - |
| `config` | `{ id: unknown; organizationId: unknown; isEnabled: unknown; provider: unknown; environment: unknown; failureMode: unknown; autoSyncItems:...` | yes | nullable |
| `config.id` | `unknown` | yes | - |
| `config.organizationId` | `unknown` | yes | - |
| `config.isEnabled` | `unknown` | yes | - |
| `config.provider` | `unknown` | yes | - |
| `config.environment` | `unknown` | yes | - |
| `config.failureMode` | `unknown` | yes | - |
| `config.autoSyncItems` | `unknown` | yes | - |
| `config.autoSyncStock` | `unknown` | yes | - |
| `config.kraPin` | `unknown` | yes | - |
| `config.taxpayerName` | `unknown` | yes | - |
| `config.defaultBranchId` | `unknown` | yes | - |
| `config.deviceSerialNumber` | `unknown` | yes | - |
| `config.hasCmcKey` | `boolean` | yes | - |
| `config.maskedCmcKey` | `string` | yes | nullable |
| `config.hasApiKey` | `boolean` | yes | - |
| `config.maskedApiKey` | `string` | yes | nullable |
| `config.hasApiSecret` | `boolean` | yes | - |
| `config.maskedApiSecret` | `string` | yes | nullable |
| `config.customEndpointUrl` | `unknown` | yes | - |
| `config.hasCustomWebhookSecret` | `boolean` | yes | - |
| `config.maskedCustomWebhookSecret` | `string` | yes | nullable |
| `config.lastInitializedAt` | `unknown` | yes | - |
| `config.lastConnectionTestAt` | `unknown` | yes | - |
| `config.lastConnectionStatus` | `unknown` | yes | - |
| `config.lastConnectionError` | `unknown` | yes | - |
| `config.createdAt` | `unknown` | yes | - |
| `config.updatedAt` | `unknown` | yes | - |
| `branches` | `unknown` | yes | - |
| `stats` | `{ fiscalized: number; pending: number; failed: number; total: number; }` | yes | - |
| `stats.fiscalized` | `number` | yes | - |
| `stats.pending` | `number` | yes | - |
| `stats.failed` | `number` | yes | - |
| `stats.total` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.upsertConfig({
  "isEnabled": true,
  "provider": "string",
  "environment": "string",
  "failureMode": "string",
  "autoSyncItems": true
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/kra/config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "isEnabled": true,
  "provider": "string",
  "environment": "string",
  "failureMode": "string",
  "autoSyncItems": true
}'
```

## PUT /api/v1/kra/branches

### Upsert Branches

- SDK Method: `sdk.kra.upsertBranches`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `branches` | `({ locationId?: null \| string; branchId: string; branchName?: null \| string; deviceSerialNumber?: null \| string; cmcKey?: null \| string; ...` | yes | - |
| `branches.locationId` | `string` | no | nullable |
| `branches.branchId` | `string` | yes | - |
| `branches.branchName` | `string` | no | nullable |
| `branches.deviceSerialNumber` | `string` | no | nullable |
| `branches.cmcKey` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `entitlement` | `unknown` | yes | - |
| `config` | `{ id: unknown; organizationId: unknown; isEnabled: unknown; provider: unknown; environment: unknown; failureMode: unknown; autoSyncItems:...` | yes | nullable |
| `config.id` | `unknown` | yes | - |
| `config.organizationId` | `unknown` | yes | - |
| `config.isEnabled` | `unknown` | yes | - |
| `config.provider` | `unknown` | yes | - |
| `config.environment` | `unknown` | yes | - |
| `config.failureMode` | `unknown` | yes | - |
| `config.autoSyncItems` | `unknown` | yes | - |
| `config.autoSyncStock` | `unknown` | yes | - |
| `config.kraPin` | `unknown` | yes | - |
| `config.taxpayerName` | `unknown` | yes | - |
| `config.defaultBranchId` | `unknown` | yes | - |
| `config.deviceSerialNumber` | `unknown` | yes | - |
| `config.hasCmcKey` | `boolean` | yes | - |
| `config.maskedCmcKey` | `string` | yes | nullable |
| `config.hasApiKey` | `boolean` | yes | - |
| `config.maskedApiKey` | `string` | yes | nullable |
| `config.hasApiSecret` | `boolean` | yes | - |
| `config.maskedApiSecret` | `string` | yes | nullable |
| `config.customEndpointUrl` | `unknown` | yes | - |
| `config.hasCustomWebhookSecret` | `boolean` | yes | - |
| `config.maskedCustomWebhookSecret` | `string` | yes | nullable |
| `config.lastInitializedAt` | `unknown` | yes | - |
| `config.lastConnectionTestAt` | `unknown` | yes | - |
| `config.lastConnectionStatus` | `unknown` | yes | - |
| `config.lastConnectionError` | `unknown` | yes | - |
| `config.createdAt` | `unknown` | yes | - |
| `config.updatedAt` | `unknown` | yes | - |
| `branches` | `unknown` | yes | - |
| `stats` | `{ fiscalized: number; pending: number; failed: number; total: number; }` | yes | - |
| `stats.fiscalized` | `number` | yes | - |
| `stats.pending` | `number` | yes | - |
| `stats.failed` | `number` | yes | - |
| `stats.total` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.upsertBranches({
  "branches": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/kra/branches" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "branches": "string"
}'
```

## POST /api/v1/kra/initialize

### Initialize And Test

- SDK Method: `sdk.kra.initializeAndTest`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `branchId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ok` | `boolean` | yes | - |
| `provider` | `unknown` | yes | - |
| `environment` | `unknown` | yes | - |
| `mode` | `"live" \| "sandbox_simulated"` | yes | enum: live, sandbox_simulated |
| `branchId` | `string` | yes | - |
| `sdcId` | `string` | yes | - |
| `mrcNo` | `string` | yes | - |
| `detail` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.initializeAndTest({
  "branchId": "branch_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/kra/initialize" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "branchId": "branch_01J9XYZ"
}'
```

## POST /api/v1/kra/test

### Test Connection

- SDK Method: `sdk.kra.testConnection`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `branchId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ok` | `boolean` | yes | - |
| `provider` | `unknown` | yes | - |
| `environment` | `unknown` | yes | - |
| `mode` | `"live" \| "sandbox_simulated"` | yes | enum: live, sandbox_simulated |
| `branchId` | `string` | yes | - |
| `sdcId` | `string` | yes | - |
| `mrcNo` | `string` | yes | - |
| `detail` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.testConnection({
  "branchId": "branch_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/kra/test" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "branchId": "branch_01J9XYZ"
}'
```

## POST /api/v1/kra/items/:itemId/sync

### Sync Item

- SDK Method: `sdk.kra.syncItem`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `item` | `unknown` | yes | - |
| `submission` | `{ status: unknown; provider: null \| string; environment: null \| string; cuInvoiceNumber: null \| string; sdcId: null \| string; mrcNo: null...` | yes | nullable |
| `submission.status` | `unknown` | yes | - |
| `submission.provider` | `string` | yes | nullable |
| `submission.environment` | `string` | yes | nullable |
| `submission.cuInvoiceNumber` | `string` | yes | nullable |
| `submission.sdcId` | `string` | yes | nullable |
| `submission.mrcNo` | `string` | yes | nullable |
| `submission.internalData` | `string` | yes | nullable |
| `submission.receiptSignature` | `string` | yes | nullable |
| `submission.qrCodePayload` | `string` | yes | nullable |
| `submission.verificationUrl` | `string` | yes | nullable |
| `submission.originalCuInvoiceNo` | `string` | yes | nullable |
| `submission.fiscalizedAt` | `string` | yes | nullable |
| `submission.submissionId` | `string` | yes | nullable |
| `submission.lastErrorMessage` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.syncItem("itemId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/kra/items/{itemId}/sync" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/kra/items/sync-pending

### Sync Pending Items

- SDK Method: `sdk.kra.syncPendingItems`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `attempted` | `number` | yes | - |
| `synced` | `number` | yes | - |
| `failed` | `number` | yes | - |
| `errors` | `{ itemId: string; sku: string; error: string; }[]` | yes | - |
| `errors.itemId` | `string` | yes | - |
| `errors.sku` | `string` | yes | - |
| `errors.error` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.syncPendingItems({
  "limit": 25
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/kra/items/sync-pending" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "limit": 25
}'
```

## GET /api/v1/kra/submissions

### List Submissions

- SDK Method: `sdk.kra.listSubmissions`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `documentType` | `unknown` | no | - |
| `status` | `unknown` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `unknown` | yes | - |
| `nextCursor` | `unknown` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.listSubmissions({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/kra/submissions" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/kra/submissions/:submissionId/retry

### Retry Submission

- SDK Method: `sdk.kra.retrySubmission`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `submissionId` | `string` |

#### Response Type

```ts
unknown
```

#### TypeScript SDK Example

```ts
const result = await sdk.kra.retrySubmission("submissionId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/kra/submissions/{submissionId}/retry" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/kra/submissions/retry-pending

### Retry All Pending

- SDK Method: `sdk.kra.retryAllPending`
- Auth Mode: `authenticated`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `attempted` | `unknown` | yes | - |
| `fiscalized` | `number` | yes | - |
| `remaining` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.retryAllPending();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/kra/submissions/retry-pending" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```
