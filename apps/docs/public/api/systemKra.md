# System Kra API Reference

> Scace REST API namespace `sdk.systemKra` (API Reference) — 6 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.systemKra`
- HTML URL: https://docs.scace.io/api/systemKra
- Markdown URL: https://docs.scace.io/api/systemKra.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/system/kra` | `sdk.systemKra.getPlatformConfig` | systemAdmin |
| PUT | `/api/v1/system/kra` | `sdk.systemKra.upsertPlatformConfig` | systemAdmin |
| GET | `/api/v1/system/kra/plans` | `sdk.systemKra.listPlansWithKraFeature` | systemAdmin |
| PUT | `/api/v1/system/kra/plans/:planId` | `sdk.systemKra.setPlanKraFeature` | systemAdmin |
| GET | `/api/v1/system/kra/organizations` | `sdk.systemKra.listOrganizations` | systemAdmin |
| PUT | `/api/v1/system/kra/organizations/:organizationId/override` | `sdk.systemKra.setOrganizationKraOverride` | systemAdmin |

## GET /api/v1/system/kra

### Get Platform Config

- SDK Method: `sdk.systemKra.getPlatformConfig`
- Auth Mode: `systemAdmin`
- Controller: `SystemKraController` (`apps/api/src/kra/system-kra.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `availabilityMode` | `"ALL_ORGS" \| "PLAN_GATED"` | yes | enum: ALL_ORGS, PLAN_GATED |
| `allowedProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `effectiveAllowedProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `defaultProvider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `defaultEnvironment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `allowOrgCustomRest` | `boolean` | yes | - |
| `hasPlatformApiKey` | `boolean` | yes | - |
| `maskedPlatformApiKey` | `string` | yes | nullable |
| `platformEtimsBaseUrl` | `string` | yes | nullable |
| `platformDigitaxBaseUrl` | `string` | yes | nullable |
| `platformCustomRestUrl` | `string` | yes | nullable |
| `updatedAt` | `string` | yes | - |
| `envConfig` | `{ enabledProviders: ("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]; defaultProvider: "CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"; defaultA...` | yes | - |
| `envConfig.enabledProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `envConfig.defaultProvider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `envConfig.defaultAvailability` | `"ALL_ORGS" \| "PLAN_GATED"` | yes | enum: ALL_ORGS, PLAN_GATED |
| `envConfig.requestTimeoutMs` | `number` | yes | - |
| `envConfig.allowPrivateUrls` | `boolean` | yes | - |
| `envConfig.outboxWorkerEnabled` | `boolean` | yes | - |
| `envConfig.etimsSandboxUrl` | `string` | yes | - |
| `envConfig.etimsProdUrl` | `string` | yes | - |
| `envConfig.digitaxBaseUrl` | `string` | yes | - |
| `envConfig.customRestDefaultUrl` | `string` | yes | nullable |
| `envConfig.hasEnvEtimsApiKey` | `boolean` | yes | - |
| `envConfig.hasEnvDigitaxApiKey` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemKra.getPlatformConfig();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/kra" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## PUT /api/v1/system/kra

### Upsert Platform Config

- SDK Method: `sdk.systemKra.upsertPlatformConfig`
- Auth Mode: `systemAdmin`
- Controller: `SystemKraController` (`apps/api/src/kra/system-kra.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `availabilityMode` | `"ALL_ORGS" \| "PLAN_GATED"` | no | enum: ALL_ORGS, PLAN_GATED |
| `allowedProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | no | - |
| `defaultProvider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | no | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `defaultEnvironment` | `"PRODUCTION" \| "SANDBOX"` | no | enum: PRODUCTION, SANDBOX |
| `platformApiKey` | `string` | no | nullable |
| `platformEtimsBaseUrl` | `string` | no | nullable |
| `platformDigitaxBaseUrl` | `string` | no | nullable |
| `platformCustomRestUrl` | `string` | no | nullable |
| `allowOrgCustomRest` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `availabilityMode` | `"ALL_ORGS" \| "PLAN_GATED"` | yes | enum: ALL_ORGS, PLAN_GATED |
| `allowedProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `effectiveAllowedProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `defaultProvider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `defaultEnvironment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `allowOrgCustomRest` | `boolean` | yes | - |
| `hasPlatformApiKey` | `boolean` | yes | - |
| `maskedPlatformApiKey` | `string` | yes | nullable |
| `platformEtimsBaseUrl` | `string` | yes | nullable |
| `platformDigitaxBaseUrl` | `string` | yes | nullable |
| `platformCustomRestUrl` | `string` | yes | nullable |
| `updatedAt` | `string` | yes | - |
| `envConfig` | `{ enabledProviders: ("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]; defaultProvider: "CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"; defaultA...` | yes | - |
| `envConfig.enabledProviders` | `("CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS")[]` | yes | - |
| `envConfig.defaultProvider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `envConfig.defaultAvailability` | `"ALL_ORGS" \| "PLAN_GATED"` | yes | enum: ALL_ORGS, PLAN_GATED |
| `envConfig.requestTimeoutMs` | `number` | yes | - |
| `envConfig.allowPrivateUrls` | `boolean` | yes | - |
| `envConfig.outboxWorkerEnabled` | `boolean` | yes | - |
| `envConfig.etimsSandboxUrl` | `string` | yes | - |
| `envConfig.etimsProdUrl` | `string` | yes | - |
| `envConfig.digitaxBaseUrl` | `string` | yes | - |
| `envConfig.customRestDefaultUrl` | `string` | yes | nullable |
| `envConfig.hasEnvEtimsApiKey` | `boolean` | yes | - |
| `envConfig.hasEnvDigitaxApiKey` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemKra.upsertPlatformConfig({
  "availabilityMode": "ALL_ORGS",
  "allowedProviders": [
    "CUSTOM_REST"
  ],
  "defaultProvider": "CUSTOM_REST",
  "defaultEnvironment": "PRODUCTION",
  "platformApiKey": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/system/kra" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "availabilityMode": "ALL_ORGS",
  "allowedProviders": [
    "CUSTOM_REST"
  ],
  "defaultProvider": "CUSTOM_REST",
  "defaultEnvironment": "PRODUCTION",
  "platformApiKey": "string"
}'
```

## GET /api/v1/system/kra/plans

### List Plans With Kra Feature

- SDK Method: `sdk.systemKra.listPlansWithKraFeature`
- Auth Mode: `systemAdmin`
- Controller: `SystemKraController` (`apps/api/src/kra/system-kra.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `{ id: string; code: string; name: string; isActive: boolean; isDefaultTrial: boolean; monthlyPriceCents: number; currency: string; kraCom...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.code` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.isActive` | `boolean` | yes | - |
| `items.isDefaultTrial` | `boolean` | yes | - |
| `items.monthlyPriceCents` | `number` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.kraCompliance` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemKra.listPlansWithKraFeature();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/kra/plans" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## PUT /api/v1/system/kra/plans/:planId

### Set Plan Kra Feature

- SDK Method: `sdk.systemKra.setPlanKraFeature`
- Auth Mode: `systemAdmin`
- Controller: `SystemKraController` (`apps/api/src/kra/system-kra.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `planId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `kraCompliance` | `boolean` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `{ id: string; code: string; name: string; isActive: boolean; isDefaultTrial: boolean; monthlyPriceCents: number; currency: string; kraCom...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.code` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.isActive` | `boolean` | yes | - |
| `items.isDefaultTrial` | `boolean` | yes | - |
| `items.monthlyPriceCents` | `number` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.kraCompliance` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemKra.setPlanKraFeature("planId", {
  "kraCompliance": true
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/system/kra/plans/{planId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "kraCompliance": true
}'
```

## GET /api/v1/system/kra/organizations

### List Organizations

- SDK Method: `sdk.systemKra.listOrganizations`
- Auth Mode: `systemAdmin`
- Controller: `SystemKraController` (`apps/api/src/kra/system-kra.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ organizationId: string; name: string; slug: string; planName: string; planCode: string; platformAllowed: boolean; overrideKraComplianc...` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.slug` | `string` | yes | - |
| `items.planName` | `string` | yes | - |
| `items.planCode` | `string` | yes | - |
| `items.platformAllowed` | `boolean` | yes | - |
| `items.overrideKraCompliance` | `boolean` | yes | nullable |
| `items.orgConfig` | `{ isEnabled: boolean; provider: "CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"; environment: "PRODUCTION" \| "SANDBOX"; failureMode: "ASYNC_RE...` | yes | nullable |
| `items.orgConfig.isEnabled` | `boolean` | yes | - |
| `items.orgConfig.provider` | `"CUSTOM_REST" \| "DIGITAX" \| "DIRECT_ETIMS"` | yes | enum: CUSTOM_REST, DIGITAX, DIRECT_ETIMS |
| `items.orgConfig.environment` | `"PRODUCTION" \| "SANDBOX"` | yes | enum: PRODUCTION, SANDBOX |
| `items.orgConfig.failureMode` | `"ASYNC_RETRY" \| "STRICT_BLOCK"` | yes | enum: ASYNC_RETRY, STRICT_BLOCK |
| `items.orgConfig.kraPin` | `string` | yes | nullable |
| `items.orgConfig.lastConnectionStatus` | `string` | yes | nullable |
| `items.orgConfig.lastConnectionTestAt` | `string` | yes | nullable |
| `items.counts` | `{ fiscalized: number; pending: number; failed: number; }` | yes | - |
| `items.counts.fiscalized` | `number` | yes | - |
| `items.counts.pending` | `number` | yes | - |
| `items.counts.failed` | `number` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemKra.listOrganizations({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/kra/organizations" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## PUT /api/v1/system/kra/organizations/:organizationId/override

### Set Organization Kra Override

- SDK Method: `sdk.systemKra.setOrganizationKraOverride`
- Auth Mode: `systemAdmin`
- Controller: `SystemKraController` (`apps/api/src/kra/system-kra.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `kraCompliance` | `boolean` | yes | nullable |
| `reason` | `string` | no | nullable |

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
const result = await sdk.systemKra.setOrganizationKraOverride("organizationId", {
  "kraCompliance": true,
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/system/kra/organizations/{organizationId}/override" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "kraCompliance": true,
  "reason": "string"
}'
```
