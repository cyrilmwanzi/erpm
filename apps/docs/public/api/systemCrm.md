# System Crm API Reference

> Scace REST API namespace `sdk.systemCrm` (API Reference) — 6 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.systemCrm`
- HTML URL: https://docs.scace.io/api/systemCrm
- Markdown URL: https://docs.scace.io/api/systemCrm.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/system/crm` | `sdk.systemCrm.getPlatformConfig` | systemAdmin |
| PUT | `/api/v1/system/crm` | `sdk.systemCrm.upsertPlatformConfig` | systemAdmin |
| POST | `/api/v1/system/crm/test` | `sdk.systemCrm.testPlatformConnection` | systemAdmin |
| GET | `/api/v1/system/crm/organizations` | `sdk.systemCrm.listOrganizationProvisioningStates` | systemAdmin |
| POST | `/api/v1/system/crm/organizations/:organizationId/provision` | `sdk.systemCrm.provisionOrganizationWorkspace` | systemAdmin |
| POST | `/api/v1/system/crm/provision-missing` | `sdk.systemCrm.provisionMissingWorkspaces` | systemAdmin |

## GET /api/v1/system/crm

### Get Platform Config

- SDK Method: `sdk.systemCrm.getPlatformConfig`
- Auth Mode: `systemAdmin`
- Controller: `SystemCrmController` (`apps/api/src/crm/system-crm.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `configured` | `boolean` | yes | - |
| `source` | `"database" \| "environment" \| "unconfigured"` | yes | enum: database, environment, unconfigured |
| `provider` | `"CUSTOMERMATES"` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `autoProvisionOnOrgCreate` | `boolean` | yes | - |
| `baseUrl` | `string` | yes | nullable |
| `hasProvisioningApiKey` | `boolean` | yes | - |
| `provisioningApiKeyMasked` | `string` | yes | nullable |
| `hasWebhookSecret` | `boolean` | yes | - |
| `defaultSandboxMode` | `boolean` | yes | - |
| `workspaceSlugPrefix` | `string` | yes | - |
| `lastTestedAt` | `string` | yes | nullable |
| `lastTestStatus` | `string` | yes | nullable |
| `lastTestMessage` | `string` | yes | nullable |
| `updatedAt` | `string` | yes | nullable |
| `stats` | `{ totalOrganizations: number; provisionedManagedCount: number; pendingManagedCount: number; failedManagedCount: number; customOverrideCou...` | yes | - |
| `stats.totalOrganizations` | `number` | yes | - |
| `stats.provisionedManagedCount` | `number` | yes | - |
| `stats.pendingManagedCount` | `number` | yes | - |
| `stats.failedManagedCount` | `number` | yes | - |
| `stats.customOverrideCount` | `number` | yes | - |
| `stats.unprovisionedCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemCrm.getPlatformConfig();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/crm" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## PUT /api/v1/system/crm

### Upsert Platform Config

- SDK Method: `sdk.systemCrm.upsertPlatformConfig`
- Auth Mode: `systemAdmin`
- Controller: `SystemCrmController` (`apps/api/src/crm/system-crm.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isEnabled` | `boolean` | no | - |
| `autoProvisionOnOrgCreate` | `boolean` | no | - |
| `baseUrl` | `string` | no | nullable |
| `provisioningApiKey` | `string` | no | nullable |
| `webhookSecret` | `string` | no | nullable |
| `defaultSandboxMode` | `boolean` | no | - |
| `workspaceSlugPrefix` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `configured` | `boolean` | yes | - |
| `source` | `"database" \| "environment" \| "unconfigured"` | yes | enum: database, environment, unconfigured |
| `provider` | `"CUSTOMERMATES"` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `autoProvisionOnOrgCreate` | `boolean` | yes | - |
| `baseUrl` | `string` | yes | nullable |
| `hasProvisioningApiKey` | `boolean` | yes | - |
| `provisioningApiKeyMasked` | `string` | yes | nullable |
| `hasWebhookSecret` | `boolean` | yes | - |
| `defaultSandboxMode` | `boolean` | yes | - |
| `workspaceSlugPrefix` | `string` | yes | - |
| `lastTestedAt` | `string` | yes | nullable |
| `lastTestStatus` | `string` | yes | nullable |
| `lastTestMessage` | `string` | yes | nullable |
| `updatedAt` | `string` | yes | nullable |
| `stats` | `{ totalOrganizations: number; provisionedManagedCount: number; pendingManagedCount: number; failedManagedCount: number; customOverrideCou...` | yes | - |
| `stats.totalOrganizations` | `number` | yes | - |
| `stats.provisionedManagedCount` | `number` | yes | - |
| `stats.pendingManagedCount` | `number` | yes | - |
| `stats.failedManagedCount` | `number` | yes | - |
| `stats.customOverrideCount` | `number` | yes | - |
| `stats.unprovisionedCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemCrm.upsertPlatformConfig({
  "isEnabled": true,
  "autoProvisionOnOrgCreate": true,
  "baseUrl": "https://api.scace.io/webhooks/scace",
  "provisioningApiKey": "string",
  "webhookSecret": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/system/crm" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "isEnabled": true,
  "autoProvisionOnOrgCreate": true,
  "baseUrl": "https://api.scace.io/webhooks/scace",
  "provisioningApiKey": "string",
  "webhookSecret": "string"
}'
```

## POST /api/v1/system/crm/test

### Test Platform Connection

- SDK Method: `sdk.systemCrm.testPlatformConnection`
- Auth Mode: `systemAdmin`
- Controller: `SystemCrmController` (`apps/api/src/crm/system-crm.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reachable` | `boolean` | yes | - |
| `mode` | `"live" \| "sandbox"` | yes | enum: live, sandbox |
| `detail` | `string` | yes | - |
| `source` | `"database" \| "environment" \| "unconfigured"` | yes | enum: database, environment, unconfigured |
| `baseUrl` | `string` | yes | - |
| `config` | `{ configured: boolean; source: "database" \| "environment" \| "unconfigured"; provider: "CUSTOMERMATES"; isEnabled: boolean; autoProvisionO...` | yes | - |
| `config.configured` | `boolean` | yes | - |
| `config.source` | `"database" \| "environment" \| "unconfigured"` | yes | enum: database, environment, unconfigured |
| `config.provider` | `"CUSTOMERMATES"` | yes | - |
| `config.isEnabled` | `boolean` | yes | - |
| `config.autoProvisionOnOrgCreate` | `boolean` | yes | - |
| `config.baseUrl` | `string` | yes | nullable |
| `config.hasProvisioningApiKey` | `boolean` | yes | - |
| `config.provisioningApiKeyMasked` | `string` | yes | nullable |
| `config.hasWebhookSecret` | `boolean` | yes | - |
| `config.defaultSandboxMode` | `boolean` | yes | - |
| `config.workspaceSlugPrefix` | `string` | yes | - |
| `config.lastTestedAt` | `string` | yes | nullable |
| `config.lastTestStatus` | `string` | yes | nullable |
| `config.lastTestMessage` | `string` | yes | nullable |
| `config.updatedAt` | `string` | yes | nullable |
| `config.stats` | `{ totalOrganizations: number; provisionedManagedCount: number; pendingManagedCount: number; failedManagedCount: number; customOverrideCou...` | yes | - |
| `config.stats.totalOrganizations` | `number` | yes | - |
| `config.stats.provisionedManagedCount` | `number` | yes | - |
| `config.stats.pendingManagedCount` | `number` | yes | - |
| `config.stats.failedManagedCount` | `number` | yes | - |
| `config.stats.customOverrideCount` | `number` | yes | - |
| `config.stats.unprovisionedCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemCrm.testPlatformConnection();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/crm/test" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/system/crm/organizations

### List Organization Provisioning States

- SDK Method: `sdk.systemCrm.listOrganizationProvisioningStates`
- Auth Mode: `systemAdmin`
- Controller: `SystemCrmController` (`apps/api/src/crm/system-crm.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `search` | `string` | no | - |
| `status` | `"FAILED" \| "NOT_PROVISIONED" \| "PENDING" \| "PROVISIONED"` | no | enum: FAILED, NOT_PROVISIONED, PENDING, PROVISIONED |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ organizationId: string; organizationName: string; organizationSlug: string; createdAt: string; provisioningStatus: "FAILED" \| "NOT_PRO...` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.organizationName` | `string` | yes | - |
| `items.organizationSlug` | `string` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.provisioningStatus` | `"FAILED" \| "NOT_PROVISIONED" \| "PENDING" \| "PROVISIONED"` | yes | enum: FAILED, NOT_PROVISIONED, PENDING, PROVISIONED |
| `items.connectionMode` | `"CUSTOM_OVERRIDE" \| "PLATFORM_MANAGED"` | yes | nullable; enum: CUSTOM_OVERRIDE, PLATFORM_MANAGED |
| `items.workspaceId` | `string` | yes | nullable |
| `items.externalWorkspaceSlug` | `string` | yes | nullable |
| `items.usesPlatformApiKey` | `boolean` | yes | - |
| `items.isEnabled` | `boolean` | yes | - |
| `items.sandboxMode` | `boolean` | yes | - |
| `items.provisionedAt` | `string` | yes | nullable |
| `items.lastProvisionAttemptAt` | `string` | yes | nullable |
| `items.lastProvisionError` | `string` | yes | nullable |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemCrm.listOrganizationProvisioningStates({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/crm/organizations" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/system/crm/organizations/:organizationId/provision

### Provision Organization Workspace

- SDK Method: `sdk.systemCrm.provisionOrganizationWorkspace`
- Auth Mode: `systemAdmin`
- Controller: `SystemCrmController` (`apps/api/src/crm/system-crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `provisioned` | `boolean` | yes | - |
| `status` | `"ALREADY_PROVISIONED" \| "FAILED" \| "PLATFORM_UNCONFIGURED" \| "PROVISIONED" \| "SKIPPED_CUSTOM_OVERRIDE"` | yes | enum: ALREADY_PROVISIONED, FAILED, PLATFORM_UNCONFIGURED, PROVISIONED, SKIPPED_CUSTOM_OVERRIDE |
| `organizationId` | `string` | yes | - |
| `workspaceId` | `string` | yes | nullable |
| `externalWorkspaceSlug` | `string` | yes | nullable |
| `detail` | `string` | yes | - |
| `connection` | `Record<string, unknown>` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemCrm.provisionOrganizationWorkspace("organizationId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/crm/organizations/{organizationId}/provision" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/system/crm/provision-missing

### Provision Missing Workspaces

- SDK Method: `sdk.systemCrm.provisionMissingWorkspaces`
- Auth Mode: `systemAdmin`
- Controller: `SystemCrmController` (`apps/api/src/crm/system-crm.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `totalCandidates` | `number` | yes | - |
| `provisionedCount` | `number` | yes | - |
| `failedCount` | `number` | yes | - |
| `results` | `({ organizationId: string; organizationName: string; status: string; workspaceId: null \| string; detail: string; })[]` | yes | - |
| `results.organizationId` | `string` | yes | - |
| `results.organizationName` | `string` | yes | - |
| `results.status` | `string` | yes | - |
| `results.workspaceId` | `string` | yes | nullable |
| `results.detail` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemCrm.provisionMissingWorkspaces();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/crm/provision-missing" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```
