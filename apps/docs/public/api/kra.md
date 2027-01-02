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
| GET | `/api/v1/kra/entitlement` | `sdk.kra.getEntitlement` | organization |
| GET | `/api/v1/kra/config` | `sdk.kra.getConfig` | organization |
| PUT | `/api/v1/kra/config` | `sdk.kra.upsertConfig` | organization |
| PUT | `/api/v1/kra/branches` | `sdk.kra.upsertBranches` | organization |
| POST | `/api/v1/kra/initialize` | `sdk.kra.initializeAndTest` | organization |
| POST | `/api/v1/kra/test` | `sdk.kra.testConnection` | organization |
| POST | `/api/v1/kra/items/:itemId/sync` | `sdk.kra.syncItem` | organization |
| POST | `/api/v1/kra/items/sync-pending` | `sdk.kra.syncPendingItems` | organization |
| GET | `/api/v1/kra/submissions` | `sdk.kra.listSubmissions` | organization |
| POST | `/api/v1/kra/submissions/:submissionId/retry` | `sdk.kra.retrySubmission` | organization |
| POST | `/api/v1/kra/submissions/retry-pending` | `sdk.kra.retryAllPending` | organization |

## GET /api/v1/kra/entitlement

### Get Entitlement

- SDK Method: `sdk.kra.getEntitlement`
- Auth Mode: `organization`
- Required Permissions: `kra:[read]`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `platformAllowed` | `boolean` | yes | - |
| `reason` | `string` | yes | nullable |
| `availabilityMode` | `"ALL_ORGS" \| "PLAN_GATED"` | yes | enum: ALL_ORGS, PLAN_GATED |
| `planCode` | `string` | yes | - |
| `planName` | `string` | yes | - |
| `planAllowsKra` | `boolean` | yes | - |
| `allowedProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `defaultProvider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `defaultEnvironment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `allowOrgCustomRest` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.getEntitlement();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/kra/entitlement" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/kra/config

### Get Config

- SDK Method: `sdk.kra.getConfig`
- Auth Mode: `organization`
- Required Permissions: `kra:[read]`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `entitlement` | `{ platformAllowed: boolean; reason: null \| string; availabilityMode: "ALL_ORGS" \| "PLAN_GATED"; planCode: string; planName: string; planA...` | yes | - |
| `entitlement.platformAllowed` | `boolean` | yes | - |
| `entitlement.reason` | `string` | yes | nullable |
| `entitlement.availabilityMode` | `"ALL_ORGS" \| "PLAN_GATED"` | yes | enum: ALL_ORGS, PLAN_GATED |
| `entitlement.planCode` | `string` | yes | - |
| `entitlement.planName` | `string` | yes | - |
| `entitlement.planAllowsKra` | `boolean` | yes | - |
| `entitlement.allowedProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `entitlement.defaultProvider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `entitlement.defaultEnvironment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `entitlement.allowOrgCustomRest` | `boolean` | yes | - |
| `config` | `{ id: string; organizationId: string; isEnabled: boolean; provider: "CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"; environment: "PRODUCTION"...` | yes | nullable |
| `config.id` | `string` | yes | - |
| `config.organizationId` | `string` | yes | - |
| `config.isEnabled` | `boolean` | yes | - |
| `config.provider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `config.environment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `config.failureMode` | `"ASYNC_RETRY" \| "STRICT_BLOCK"` | yes | enum: ASYNC_RETRY, STRICT_BLOCK |
| `config.autoSyncItems` | `boolean` | yes | - |
| `config.autoSyncStock` | `boolean` | yes | - |
| `config.kraPin` | `string` | yes | nullable |
| `config.taxpayerName` | `string` | yes | nullable |
| `config.defaultBranchId` | `string` | yes | - |
| `config.deviceSerialNumber` | `string` | yes | nullable |
| `config.hasCmcKey` | `boolean` | yes | - |
| `config.maskedCmcKey` | `string` | yes | nullable |
| `config.hasApiKey` | `boolean` | yes | - |
| `config.maskedApiKey` | `string` | yes | nullable |
| `config.hasApiSecret` | `boolean` | yes | - |
| `config.maskedApiSecret` | `string` | yes | nullable |
| `config.customEndpointUrl` | `string` | yes | nullable |
| `config.hasCustomWebhookSecret` | `boolean` | yes | - |
| `config.maskedCustomWebhookSecret` | `string` | yes | nullable |
| `config.lastInitializedAt` | `string` | yes | nullable |
| `config.lastConnectionTestAt` | `string` | yes | nullable |
| `config.lastConnectionStatus` | `string` | yes | nullable |
| `config.lastConnectionError` | `string` | yes | nullable |
| `config.createdAt` | `string` | yes | - |
| `config.updatedAt` | `string` | yes | - |
| `branches` | `({ id: string; locationId: null \| string; locationName: null \| string; locationCode: null \| string; branchId: string; branchName: null \| ...` | yes | - |
| `branches.id` | `string` | yes | - |
| `branches.locationId` | `string` | yes | nullable |
| `branches.locationName` | `string` | yes | nullable |
| `branches.locationCode` | `string` | yes | nullable |
| `branches.branchId` | `string` | yes | - |
| `branches.branchName` | `string` | yes | nullable |
| `branches.deviceSerialNumber` | `string` | yes | nullable |
| `branches.sdcId` | `string` | yes | nullable |
| `branches.mrcNo` | `string` | yes | nullable |
| `branches.hasCmcKey` | `boolean` | yes | - |
| `branches.maskedCmcKey` | `string` | yes | nullable |
| `branches.lastInvoiceSequence` | `number` | yes | - |
| `branches.lastReceiptSequence` | `number` | yes | - |
| `branches.isInitialized` | `boolean` | yes | - |
| `branches.lastInitializedAt` | `string` | yes | nullable |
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
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/kra/config

### Upsert Config

- SDK Method: `sdk.kra.upsertConfig`
- Auth Mode: `organization`
- Required Permissions: `kra:[configure]`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isEnabled` | `boolean` | no | - |
| `provider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | no | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `environment` | `"PRODUCTION" \| "SANDBOX"` | no | enum: PRODUCTION, SANDBOX |
| `failureMode` | `"ASYNC_RETRY" \| "STRICT_BLOCK"` | no | enum: ASYNC_RETRY, STRICT_BLOCK |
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
| `entitlement` | `{ platformAllowed: boolean; reason: null \| string; availabilityMode: "ALL_ORGS" \| "PLAN_GATED"; planCode: string; planName: string; planA...` | yes | - |
| `entitlement.platformAllowed` | `boolean` | yes | - |
| `entitlement.reason` | `string` | yes | nullable |
| `entitlement.availabilityMode` | `"ALL_ORGS" \| "PLAN_GATED"` | yes | enum: ALL_ORGS, PLAN_GATED |
| `entitlement.planCode` | `string` | yes | - |
| `entitlement.planName` | `string` | yes | - |
| `entitlement.planAllowsKra` | `boolean` | yes | - |
| `entitlement.allowedProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `entitlement.defaultProvider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `entitlement.defaultEnvironment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `entitlement.allowOrgCustomRest` | `boolean` | yes | - |
| `config` | `{ id: string; organizationId: string; isEnabled: boolean; provider: "CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"; environment: "PRODUCTION"...` | yes | nullable |
| `config.id` | `string` | yes | - |
| `config.organizationId` | `string` | yes | - |
| `config.isEnabled` | `boolean` | yes | - |
| `config.provider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `config.environment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `config.failureMode` | `"ASYNC_RETRY" \| "STRICT_BLOCK"` | yes | enum: ASYNC_RETRY, STRICT_BLOCK |
| `config.autoSyncItems` | `boolean` | yes | - |
| `config.autoSyncStock` | `boolean` | yes | - |
| `config.kraPin` | `string` | yes | nullable |
| `config.taxpayerName` | `string` | yes | nullable |
| `config.defaultBranchId` | `string` | yes | - |
| `config.deviceSerialNumber` | `string` | yes | nullable |
| `config.hasCmcKey` | `boolean` | yes | - |
| `config.maskedCmcKey` | `string` | yes | nullable |
| `config.hasApiKey` | `boolean` | yes | - |
| `config.maskedApiKey` | `string` | yes | nullable |
| `config.hasApiSecret` | `boolean` | yes | - |
| `config.maskedApiSecret` | `string` | yes | nullable |
| `config.customEndpointUrl` | `string` | yes | nullable |
| `config.hasCustomWebhookSecret` | `boolean` | yes | - |
| `config.maskedCustomWebhookSecret` | `string` | yes | nullable |
| `config.lastInitializedAt` | `string` | yes | nullable |
| `config.lastConnectionTestAt` | `string` | yes | nullable |
| `config.lastConnectionStatus` | `string` | yes | nullable |
| `config.lastConnectionError` | `string` | yes | nullable |
| `config.createdAt` | `string` | yes | - |
| `config.updatedAt` | `string` | yes | - |
| `branches` | `({ id: string; locationId: null \| string; locationName: null \| string; locationCode: null \| string; branchId: string; branchName: null \| ...` | yes | - |
| `branches.id` | `string` | yes | - |
| `branches.locationId` | `string` | yes | nullable |
| `branches.locationName` | `string` | yes | nullable |
| `branches.locationCode` | `string` | yes | nullable |
| `branches.branchId` | `string` | yes | - |
| `branches.branchName` | `string` | yes | nullable |
| `branches.deviceSerialNumber` | `string` | yes | nullable |
| `branches.sdcId` | `string` | yes | nullable |
| `branches.mrcNo` | `string` | yes | nullable |
| `branches.hasCmcKey` | `boolean` | yes | - |
| `branches.maskedCmcKey` | `string` | yes | nullable |
| `branches.lastInvoiceSequence` | `number` | yes | - |
| `branches.lastReceiptSequence` | `number` | yes | - |
| `branches.isInitialized` | `boolean` | yes | - |
| `branches.lastInitializedAt` | `string` | yes | nullable |
| `stats` | `{ fiscalized: number; pending: number; failed: number; total: number; }` | yes | - |
| `stats.fiscalized` | `number` | yes | - |
| `stats.pending` | `number` | yes | - |
| `stats.failed` | `number` | yes | - |
| `stats.total` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.upsertConfig({
  "isEnabled": true,
  "provider": "CUSTOM_REST",
  "environment": "PRODUCTION",
  "failureMode": "ASYNC_RETRY",
  "autoSyncItems": true
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/kra/config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "isEnabled": true,
  "provider": "CUSTOM_REST",
  "environment": "PRODUCTION",
  "failureMode": "ASYNC_RETRY",
  "autoSyncItems": true
}'
```

## PUT /api/v1/kra/branches

### Upsert Branches

- SDK Method: `sdk.kra.upsertBranches`
- Auth Mode: `organization`
- Required Permissions: `kra:[configure]`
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
| `entitlement` | `{ platformAllowed: boolean; reason: null \| string; availabilityMode: "ALL_ORGS" \| "PLAN_GATED"; planCode: string; planName: string; planA...` | yes | - |
| `entitlement.platformAllowed` | `boolean` | yes | - |
| `entitlement.reason` | `string` | yes | nullable |
| `entitlement.availabilityMode` | `"ALL_ORGS" \| "PLAN_GATED"` | yes | enum: ALL_ORGS, PLAN_GATED |
| `entitlement.planCode` | `string` | yes | - |
| `entitlement.planName` | `string` | yes | - |
| `entitlement.planAllowsKra` | `boolean` | yes | - |
| `entitlement.allowedProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `entitlement.defaultProvider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `entitlement.defaultEnvironment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `entitlement.allowOrgCustomRest` | `boolean` | yes | - |
| `config` | `{ id: string; organizationId: string; isEnabled: boolean; provider: "CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"; environment: "PRODUCTION"...` | yes | nullable |
| `config.id` | `string` | yes | - |
| `config.organizationId` | `string` | yes | - |
| `config.isEnabled` | `boolean` | yes | - |
| `config.provider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `config.environment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `config.failureMode` | `"ASYNC_RETRY" \| "STRICT_BLOCK"` | yes | enum: ASYNC_RETRY, STRICT_BLOCK |
| `config.autoSyncItems` | `boolean` | yes | - |
| `config.autoSyncStock` | `boolean` | yes | - |
| `config.kraPin` | `string` | yes | nullable |
| `config.taxpayerName` | `string` | yes | nullable |
| `config.defaultBranchId` | `string` | yes | - |
| `config.deviceSerialNumber` | `string` | yes | nullable |
| `config.hasCmcKey` | `boolean` | yes | - |
| `config.maskedCmcKey` | `string` | yes | nullable |
| `config.hasApiKey` | `boolean` | yes | - |
| `config.maskedApiKey` | `string` | yes | nullable |
| `config.hasApiSecret` | `boolean` | yes | - |
| `config.maskedApiSecret` | `string` | yes | nullable |
| `config.customEndpointUrl` | `string` | yes | nullable |
| `config.hasCustomWebhookSecret` | `boolean` | yes | - |
| `config.maskedCustomWebhookSecret` | `string` | yes | nullable |
| `config.lastInitializedAt` | `string` | yes | nullable |
| `config.lastConnectionTestAt` | `string` | yes | nullable |
| `config.lastConnectionStatus` | `string` | yes | nullable |
| `config.lastConnectionError` | `string` | yes | nullable |
| `config.createdAt` | `string` | yes | - |
| `config.updatedAt` | `string` | yes | - |
| `branches` | `({ id: string; locationId: null \| string; locationName: null \| string; locationCode: null \| string; branchId: string; branchName: null \| ...` | yes | - |
| `branches.id` | `string` | yes | - |
| `branches.locationId` | `string` | yes | nullable |
| `branches.locationName` | `string` | yes | nullable |
| `branches.locationCode` | `string` | yes | nullable |
| `branches.branchId` | `string` | yes | - |
| `branches.branchName` | `string` | yes | nullable |
| `branches.deviceSerialNumber` | `string` | yes | nullable |
| `branches.sdcId` | `string` | yes | nullable |
| `branches.mrcNo` | `string` | yes | nullable |
| `branches.hasCmcKey` | `boolean` | yes | - |
| `branches.maskedCmcKey` | `string` | yes | nullable |
| `branches.lastInvoiceSequence` | `number` | yes | - |
| `branches.lastReceiptSequence` | `number` | yes | - |
| `branches.isInitialized` | `boolean` | yes | - |
| `branches.lastInitializedAt` | `string` | yes | nullable |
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
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "branches": "string"
}'
```

## POST /api/v1/kra/initialize

### Initialize And Test

- SDK Method: `sdk.kra.initializeAndTest`
- Auth Mode: `organization`
- Required Permissions: `kra:[configure]`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `branchId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ok` | `boolean` | yes | - |
| `provider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `environment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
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
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "branchId": "branch_01J9XYZ"
}'
```

## POST /api/v1/kra/test

### Test Connection

- SDK Method: `sdk.kra.testConnection`
- Auth Mode: `organization`
- Required Permissions: `kra:[configure]`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `branchId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ok` | `boolean` | yes | - |
| `provider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `environment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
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
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "branchId": "branch_01J9XYZ"
}'
```

## POST /api/v1/kra/items/:itemId/sync

### Sync Item

- SDK Method: `sdk.kra.syncItem`
- Auth Mode: `organization`
- Required Permissions: `kra:[sync]`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `item` | `{ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL...` | yes | - |
| `item.id` | `string` | yes | - |
| `item.organizationId` | `string` | yes | - |
| `item.sku` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.description` | `string` | yes | nullable |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `item.unitOfMeasure` | `string` | yes | - |
| `item.baseUnitId` | `string` | yes | nullable |
| `item.defaultPurchaseUnitId` | `string` | yes | nullable |
| `item.defaultSalesUnitId` | `string` | yes | nullable |
| `item.defaultProductionUnitId` | `string` | yes | nullable |
| `item.currency` | `string` | yes | - |
| `item.salePriceCents` | `number` | yes | - |
| `item.costPriceCents` | `number` | yes | - |
| `item.trackInventory` | `boolean` | yes | - |
| `item.allowNegativeStock` | `boolean` | yes | - |
| `item.reorderPoint` | `number` | yes | nullable |
| `item.targetStockQty` | `number` | yes | nullable |
| `item.trackExpiry` | `boolean` | yes | - |
| `item.shelfLifeDays` | `number` | yes | nullable |
| `item.expiryWarningDays` | `number` | yes | nullable |
| `item.expiryCriticalDays` | `number` | yes | nullable |
| `item.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `item.isBundle` | `boolean` | yes | - |
| `item.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `item.parentItemId` | `string` | yes | nullable |
| `item.variantKey` | `string` | yes | nullable |
| `item.inheritParentPricing` | `boolean` | yes | - |
| `item.salePriceOverrideCents` | `number` | yes | nullable |
| `item.costPriceOverrideCents` | `number` | yes | nullable |
| `item.barcode` | `string` | yes | nullable |
| `item.imageUrl` | `string` | yes | nullable |
| `item.weightGrams` | `number` | yes | nullable |
| `item.lengthMm` | `number` | yes | nullable |
| `item.widthMm` | `number` | yes | nullable |
| `item.heightMm` | `number` | yes | nullable |
| `item.shippingClass` | `string` | yes | nullable |
| `item.visibleInPos` | `boolean` | yes | - |
| `item.visibleInB2b` | `boolean` | yes | - |
| `item.visibleOnline` | `boolean` | yes | - |
| `item.tags` | `string[]` | yes | - |
| `item.metadata` | `JsonValue` | yes | - |
| `item.version` | `number` | yes | - |
| `item.createdByUserId` | `string` | yes | nullable |
| `item.updatedByUserId` | `string` | yes | nullable |
| `item.archivedAt` | `string` | yes | nullable |
| `item.archivedByUserId` | `string` | yes | nullable |
| `item.createdAt` | `string` | yes | - |
| `item.updatedAt` | `string` | yes | - |
| `item.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `item.kraItemClassCode` | `string` | yes | nullable |
| `item.kraItemTypeCode` | `string` | yes | nullable |
| `item.kraPackagingUnitCode` | `string` | yes | nullable |
| `item.kraQuantityUnitCode` | `string` | yes | nullable |
| `item.kraOriginNationCode` | `string` | yes | nullable |
| `item.kraRegisteredItemCode` | `string` | yes | nullable |
| `item.kraLastSyncedAt` | `string` | yes | nullable |
| `item.kraLastSyncError` | `string` | yes | nullable |
| `submission` | `{ status: "FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"; provider: null \| stri...` | yes | nullable |
| `submission.status` | `"FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"` | yes | enum: FAILED_PERMANENT, FAILED_RETRYABLE, FISCALIZED, PENDING, QUEUED, SKIPPED, SUBMITTING |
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
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/kra/items/sync-pending

### Sync Pending Items

- SDK Method: `sdk.kra.syncPendingItems`
- Auth Mode: `organization`
- Required Permissions: `kra:[sync]`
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
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "limit": 25
}'
```

## GET /api/v1/kra/submissions

### List Submissions

- SDK Method: `sdk.kra.listSubmissions`
- Auth Mode: `organization`
- Required Permissions: `kra:[read]`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `documentType` | `"CREDIT_NOTE_INVOICE_VOID" \| "CREDIT_NOTE_RECEIPT_REFUND" \| "ITEM_REGISTRATION" \| "POS_RECEIPT" \| "SALES_INVOICE" \| "STOCK_MOVEMENT"` | no | enum: CREDIT_NOTE_INVOICE_VOID, CREDIT_NOTE_RECEIPT_REFUND, ITEM_REGISTRATION, POS_RECEIPT, SALES_INVOICE, STOCK_MOVEMENT |
| `status` | `"FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"` | no | enum: FAILED_PERMANENT, FAILED_RETRYABLE, FISCALIZED, PENDING, QUEUED, SKIPPED, SUBMITTING |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ id: string; organizationId: string; kraConfigurationId: null \| string; salesInvoiceId: null \| string; paymentReceiptId: null \| string;...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.kraConfigurationId` | `string` | yes | nullable |
| `items.salesInvoiceId` | `string` | yes | nullable |
| `items.paymentReceiptId` | `string` | yes | nullable |
| `items.documentType` | `"CREDIT_NOTE_INVOICE_VOID" \| "CREDIT_NOTE_RECEIPT_REFUND" \| "ITEM_REGISTRATION" \| "POS_RECEIPT" \| "SALES_INVOICE" \| "STOCK_MOVEMENT"` | yes | enum: CREDIT_NOTE_INVOICE_VOID, CREDIT_NOTE_RECEIPT_REFUND, ITEM_REGISTRATION, POS_RECEIPT, SALES_INVOICE, STOCK_MOVEMENT |
| `items.entityType` | `string` | yes | - |
| `items.entityId` | `string` | yes | - |
| `items.documentNumber` | `string` | yes | nullable |
| `items.provider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `items.environment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `items.status` | `"FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"` | yes | enum: FAILED_PERMANENT, FAILED_RETRYABLE, FISCALIZED, PENDING, QUEUED, SKIPPED, SUBMITTING |
| `items.idempotencyKey` | `string` | yes | - |
| `items.branchId` | `string` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.subtotalCents` | `number` | yes | - |
| `items.taxCents` | `number` | yes | - |
| `items.totalCents` | `number` | yes | - |
| `items.cuInvoiceNumber` | `string` | yes | nullable |
| `items.sdcId` | `string` | yes | nullable |
| `items.mrcNo` | `string` | yes | nullable |
| `items.internalData` | `string` | yes | nullable |
| `items.receiptSignature` | `string` | yes | nullable |
| `items.qrCodePayload` | `string` | yes | nullable |
| `items.verificationUrl` | `string` | yes | nullable |
| `items.originalCuInvoiceNo` | `string` | yes | nullable |
| `items.requestPayload` | `JsonValue` | yes | - |
| `items.responsePayload` | `JsonValue` | yes | - |
| `items.attemptCount` | `number` | yes | - |
| `items.maxAttempts` | `number` | yes | - |
| `items.nextRetryAt` | `string` | yes | nullable |
| `items.lastErrorCode` | `string` | yes | nullable |
| `items.lastErrorMessage` | `string` | yes | nullable |
| `items.fiscalizedAt` | `string` | yes | nullable |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.listSubmissions({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/kra/submissions" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/kra/submissions/:submissionId/retry

### Retry Submission

- SDK Method: `sdk.kra.retrySubmission`
- Auth Mode: `organization`
- Required Permissions: `kra:[retry]`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `submissionId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `kraConfigurationId` | `string` | yes | nullable |
| `salesInvoiceId` | `string` | yes | nullable |
| `paymentReceiptId` | `string` | yes | nullable |
| `documentType` | `"CREDIT_NOTE_INVOICE_VOID" \| "CREDIT_NOTE_RECEIPT_REFUND" \| "ITEM_REGISTRATION" \| "POS_RECEIPT" \| "SALES_INVOICE" \| "STOCK_MOVEMENT"` | yes | enum: CREDIT_NOTE_INVOICE_VOID, CREDIT_NOTE_RECEIPT_REFUND, ITEM_REGISTRATION, POS_RECEIPT, SALES_INVOICE, STOCK_MOVEMENT |
| `entityType` | `string` | yes | - |
| `entityId` | `string` | yes | - |
| `documentNumber` | `string` | yes | nullable |
| `provider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `environment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `status` | `"FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"` | yes | enum: FAILED_PERMANENT, FAILED_RETRYABLE, FISCALIZED, PENDING, QUEUED, SKIPPED, SUBMITTING |
| `idempotencyKey` | `string` | yes | - |
| `branchId` | `string` | yes | - |
| `currency` | `string` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `cuInvoiceNumber` | `string` | yes | nullable |
| `sdcId` | `string` | yes | nullable |
| `mrcNo` | `string` | yes | nullable |
| `internalData` | `string` | yes | nullable |
| `receiptSignature` | `string` | yes | nullable |
| `qrCodePayload` | `string` | yes | nullable |
| `verificationUrl` | `string` | yes | nullable |
| `originalCuInvoiceNo` | `string` | yes | nullable |
| `requestPayload` | `JsonValue` | yes | - |
| `responsePayload` | `JsonValue` | yes | - |
| `attemptCount` | `number` | yes | - |
| `maxAttempts` | `number` | yes | - |
| `nextRetryAt` | `string` | yes | nullable |
| `lastErrorCode` | `string` | yes | nullable |
| `lastErrorMessage` | `string` | yes | nullable |
| `fiscalizedAt` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.retrySubmission("submissionId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/kra/submissions/{submissionId}/retry" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/kra/submissions/retry-pending

### Retry All Pending

- SDK Method: `sdk.kra.retryAllPending`
- Auth Mode: `organization`
- Required Permissions: `kra:[retry]`
- Controller: `KraController` (`apps/api/src/kra/kra.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `attempted` | `number` | yes | - |
| `fiscalized` | `number` | yes | - |
| `remaining` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.kra.retryAllPending();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/kra/submissions/retry-pending" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
