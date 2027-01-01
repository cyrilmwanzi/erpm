# CRM Connections API Reference

> Scace REST API namespace `sdk.crm` (Sales & Commerce) — 36 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.crm`
- HTML URL: https://docs.scace.io/api/crm
- Markdown URL: https://docs.scace.io/api/crm.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/crm/connection` | `sdk.crm.getConnection` | organization |
| PUT | `/api/v1/crm/connection` | `sdk.crm.upsertConnection` | organization |
| POST | `/api/v1/crm/provision` | `sdk.crm.provisionWorkspace` | organization |
| POST | `/api/v1/crm/connection/reset-managed` | `sdk.crm.resetToManagedConnection` | organization |
| POST | `/api/v1/crm/connection/test` | `sdk.crm.testConnection` | organization |
| DELETE | `/api/v1/crm/connection` | `sdk.crm.deleteConnection` | organization |
| GET | `/api/v1/crm/staff-mappings` | `sdk.crm.listStaffMappings` | organization |
| POST | `/api/v1/crm/staff-mappings` | `sdk.crm.upsertStaffMapping` | organization |
| DELETE | `/api/v1/crm/staff-mappings/:staffId` | `sdk.crm.deleteStaffMapping` | organization |
| POST | `/api/v1/crm/catalog/push` | `sdk.crm.pushCatalog` | organization |
| GET | `/api/v1/crm/contacts` | `sdk.crm.listContacts` | organization |
| GET | `/api/v1/crm/contacts/:id` | `sdk.crm.getContact` | organization |
| POST | `/api/v1/crm/contacts` | `sdk.crm.createContact` | organization |
| PATCH | `/api/v1/crm/contacts/:id` | `sdk.crm.updateContact` | organization |
| DELETE | `/api/v1/crm/contacts/:id` | `sdk.crm.deleteContact` | organization |
| GET | `/api/v1/crm/companies` | `sdk.crm.listCompanies` | organization |
| GET | `/api/v1/crm/companies/:id` | `sdk.crm.getCompany` | organization |
| POST | `/api/v1/crm/companies` | `sdk.crm.createCompany` | organization |
| PATCH | `/api/v1/crm/companies/:id` | `sdk.crm.updateCompany` | organization |
| DELETE | `/api/v1/crm/companies/:id` | `sdk.crm.deleteCompany` | organization |
| GET | `/api/v1/crm/deals` | `sdk.crm.listDeals` | organization |
| GET | `/api/v1/crm/deals/:id` | `sdk.crm.getDeal` | organization |
| POST | `/api/v1/crm/deals` | `sdk.crm.createDeal` | organization |
| PATCH | `/api/v1/crm/deals/:id` | `sdk.crm.updateDeal` | organization |
| DELETE | `/api/v1/crm/deals/:id` | `sdk.crm.deleteDeal` | organization |
| GET | `/api/v1/crm/deals/:dealId/items` | `sdk.crm.listDealItems` | organization |
| POST | `/api/v1/crm/deals/:dealId/items` | `sdk.crm.linkDealItem` | organization |
| DELETE | `/api/v1/crm/deals/:dealId/items/:itemId` | `sdk.crm.unlinkDealItem` | organization |
| GET | `/api/v1/crm/services` | `sdk.crm.listServices` | organization |
| POST | `/api/v1/crm/services` | `sdk.crm.createService` | organization |
| GET | `/api/v1/crm/tasks` | `sdk.crm.listTasks` | organization |
| POST | `/api/v1/crm/tasks` | `sdk.crm.createTask` | organization |
| PATCH | `/api/v1/crm/tasks/:id` | `sdk.crm.updateTask` | organization |
| DELETE | `/api/v1/crm/tasks/:id` | `sdk.crm.deleteTask` | organization |
| GET | `/api/v1/crm/webhooks/events` | `sdk.crm.listWebhookEvents` | organization |
| POST | `/api/v1/crm/webhooks/:organizationId` | `sdk.crm.ingestWebhook` | public |

## GET /api/v1/crm/connection

### Get Connection

- SDK Method: `sdk.crm.getConnection`
- Auth Mode: `organization`
- Required Permissions: `crm:[configure]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `configured` | `boolean` | yes | - |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `provider` | `"CUSTOMERMATES"` | yes | - |
| `connectionMode` | `"CUSTOM_OVERRIDE" \| "PLATFORM_MANAGED"` | yes | enum: CUSTOM_OVERRIDE, PLATFORM_MANAGED |
| `provisioningStatus` | `"FAILED" \| "NOT_PROVISIONED" \| "PENDING" \| "PROVISIONED"` | yes | enum: FAILED, NOT_PROVISIONED, PENDING, PROVISIONED |
| `baseUrl` | `string` | yes | - |
| `workspaceId` | `string` | yes | nullable |
| `externalWorkspaceSlug` | `string` | yes | nullable |
| `usesPlatformApiKey` | `boolean` | yes | - |
| `apiKeyMasked` | `string` | yes | nullable |
| `hasWebhookSecret` | `boolean` | yes | - |
| `webhookCallbackPath` | `string` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `sandboxMode` | `boolean` | yes | - |
| `provisionedAt` | `string` | yes | nullable |
| `lastProvisionAttemptAt` | `string` | yes | nullable |
| `lastProvisionError` | `string` | yes | nullable |
| `lastTestedAt` | `string` | yes | nullable |
| `lastTestStatus` | `string` | yes | nullable |
| `lastTestMessage` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `platformConfigured` | `boolean` | yes | - |
| `platformEnabled` | `boolean` | yes | - |
| `autoProvisionEnabled` | `boolean` | yes | - |
| `canProvision` | `boolean` | yes | - |
| `canResetToPlatform` | `boolean` | yes | - |
| `} \| { configured` | `boolean` | yes | - |
| `organizationId` | `string` | yes | - |
| `provider` | `"CUSTOMERMATES"` | yes | - |
| `connectionMode` | `"PLATFORM_MANAGED"` | yes | - |
| `provisioningStatus` | `"NOT_PROVISIONED"` | yes | - |
| `baseUrl` | `string` | yes | nullable |
| `workspaceId` | `null` | yes | nullable |
| `externalWorkspaceSlug` | `null` | yes | nullable |
| `usesPlatformApiKey` | `boolean` | yes | - |
| `apiKeyMasked` | `null` | yes | nullable |
| `hasWebhookSecret` | `boolean` | yes | - |
| `webhookCallbackPath` | `string` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `sandboxMode` | `boolean` | yes | - |
| `provisionedAt` | `null` | yes | nullable |
| `lastProvisionAttemptAt` | `null` | yes | nullable |
| `lastProvisionError` | `null` | yes | nullable |
| `platformConfigured` | `boolean` | yes | - |
| `platformEnabled` | `boolean` | yes | - |
| `autoProvisionEnabled` | `boolean` | yes | - |
| `canProvision` | `boolean` | yes | - |
| `canResetToPlatform` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.getConnection();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/connection" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/crm/connection

### Upsert Connection

- SDK Method: `sdk.crm.upsertConnection`
- Auth Mode: `organization`
- Required Permissions: `crm:[configure]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `baseUrl` | `string` | yes | - |
| `workspaceId` | `string` | no | nullable |
| `apiKey` | `string` | no | - |
| `webhookSecret` | `string` | no | nullable |
| `isEnabled` | `boolean` | no | - |
| `sandboxMode` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `configured` | `boolean` | yes | - |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `provider` | `"CUSTOMERMATES"` | yes | - |
| `connectionMode` | `"CUSTOM_OVERRIDE" \| "PLATFORM_MANAGED"` | yes | enum: CUSTOM_OVERRIDE, PLATFORM_MANAGED |
| `provisioningStatus` | `"FAILED" \| "NOT_PROVISIONED" \| "PENDING" \| "PROVISIONED"` | yes | enum: FAILED, NOT_PROVISIONED, PENDING, PROVISIONED |
| `baseUrl` | `string` | yes | - |
| `workspaceId` | `string` | yes | nullable |
| `externalWorkspaceSlug` | `string` | yes | nullable |
| `usesPlatformApiKey` | `boolean` | yes | - |
| `apiKeyMasked` | `string` | yes | nullable |
| `hasWebhookSecret` | `boolean` | yes | - |
| `webhookCallbackPath` | `string` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `sandboxMode` | `boolean` | yes | - |
| `provisionedAt` | `string` | yes | nullable |
| `lastProvisionAttemptAt` | `string` | yes | nullable |
| `lastProvisionError` | `string` | yes | nullable |
| `lastTestedAt` | `string` | yes | nullable |
| `lastTestStatus` | `string` | yes | nullable |
| `lastTestMessage` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `platformConfigured` | `boolean` | yes | - |
| `platformEnabled` | `boolean` | yes | - |
| `autoProvisionEnabled` | `boolean` | yes | - |
| `canProvision` | `boolean` | yes | - |
| `canResetToPlatform` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.upsertConnection({
  "baseUrl": "https://api.scace.io/webhooks/scace",
  "workspaceId": "workspace_01J9XYZ",
  "apiKey": "string",
  "webhookSecret": "string",
  "isEnabled": true
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/crm/connection" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "baseUrl": "https://api.scace.io/webhooks/scace",
  "workspaceId": "workspace_01J9XYZ",
  "apiKey": "string",
  "webhookSecret": "string",
  "isEnabled": true
}'
```

## POST /api/v1/crm/provision

### Provision Workspace

- SDK Method: `sdk.crm.provisionWorkspace`
- Auth Mode: `organization`
- Required Permissions: `crm:[configure]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `forceRetry` | `boolean` | no | - |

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
const result = await sdk.crm.provisionWorkspace({
  "forceRetry": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/provision" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "forceRetry": true
}'
```

## POST /api/v1/crm/connection/reset-managed

### Reset To Managed Connection

- SDK Method: `sdk.crm.resetToManagedConnection`
- Auth Mode: `organization`
- Required Permissions: `crm:[configure]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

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
const result = await sdk.crm.resetToManagedConnection();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/connection/reset-managed" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/connection/test

### Test Connection

- SDK Method: `sdk.crm.testConnection`
- Auth Mode: `organization`
- Required Permissions: `crm:[configure]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reachable` | `boolean` | yes | - |
| `mode` | `"live" \| "sandbox"` | yes | enum: live, sandbox |
| `detail` | `string` | yes | - |
| `connection` | `{ configured: boolean; id: string; organizationId: string; provider: "CUSTOMERMATES"; connectionMode: "CUSTOM_OVERRIDE" \| "PLATFORM_MANAG...` | yes | - |
| `connection.configured` | `boolean` | yes | - |
| `connection.id` | `string` | yes | - |
| `connection.organizationId` | `string` | yes | - |
| `connection.provider` | `"CUSTOMERMATES"` | yes | - |
| `connection.connectionMode` | `"CUSTOM_OVERRIDE" \| "PLATFORM_MANAGED"` | yes | enum: CUSTOM_OVERRIDE, PLATFORM_MANAGED |
| `connection.provisioningStatus` | `"FAILED" \| "NOT_PROVISIONED" \| "PENDING" \| "PROVISIONED"` | yes | enum: FAILED, NOT_PROVISIONED, PENDING, PROVISIONED |
| `connection.baseUrl` | `string` | yes | - |
| `connection.workspaceId` | `string` | yes | nullable |
| `connection.externalWorkspaceSlug` | `string` | yes | nullable |
| `connection.usesPlatformApiKey` | `boolean` | yes | - |
| `connection.apiKeyMasked` | `string` | yes | nullable |
| `connection.hasWebhookSecret` | `boolean` | yes | - |
| `connection.webhookCallbackPath` | `string` | yes | - |
| `connection.isEnabled` | `boolean` | yes | - |
| `connection.sandboxMode` | `boolean` | yes | - |
| `connection.provisionedAt` | `string` | yes | nullable |
| `connection.lastProvisionAttemptAt` | `string` | yes | nullable |
| `connection.lastProvisionError` | `string` | yes | nullable |
| `connection.lastTestedAt` | `string` | yes | nullable |
| `connection.lastTestStatus` | `string` | yes | nullable |
| `connection.lastTestMessage` | `string` | yes | nullable |
| `connection.createdAt` | `string` | yes | - |
| `connection.updatedAt` | `string` | yes | - |
| `connection.platformConfigured` | `boolean` | yes | - |
| `connection.platformEnabled` | `boolean` | yes | - |
| `connection.autoProvisionEnabled` | `boolean` | yes | - |
| `connection.canProvision` | `boolean` | yes | - |
| `connection.canResetToPlatform` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.testConnection();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/connection/test" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/crm/connection

### Delete Connection

- SDK Method: `sdk.crm.deleteConnection`
- Auth Mode: `organization`
- Required Permissions: `crm:[configure]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `organizationId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.deleteConnection();
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/crm/connection" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/crm/staff-mappings

### List Staff Mappings

- SDK Method: `sdk.crm.listStaffMappings`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ staff: { departmentId: null \| string; displayName: string; id: string; jobTitle: null \| string; status: "ACTIVE" \| "OFFBOARDED" \| "ON...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.listStaffMappings();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/staff-mappings" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/staff-mappings

### Upsert Staff Mapping

- SDK Method: `sdk.crm.upsertStaffMapping`
- Auth Mode: `organization`
- Required Permissions: `crm:[configure]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | yes | - |
| `externalUserId` | `string` | yes | - |
| `externalEmail` | `string` | no | nullable |
| `externalName` | `string` | no | nullable |

#### Response Type

```ts
({ staff: { displayName: string; id: string; jobTitle: null | string; status: "ACTIVE" | "OFFBOARDED" | "ON_LEAVE" | "PREBOARDING"; workEmail: string; }; }) & ({ id: string; organizationId: string; staffId: string; externalUserId: string; externalEmail: null | string; externalName: null | string; createdByUserId: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.upsertStaffMapping({
  "staffId": "staff_01J9XYZ",
  "externalUserId": "externaluser_01J9XYZ",
  "externalEmail": "ops@acme.co.ke",
  "externalName": "Acme Operations"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/staff-mappings" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ",
  "externalUserId": "externaluser_01J9XYZ",
  "externalEmail": "ops@acme.co.ke",
  "externalName": "Acme Operations"
}'
```

## DELETE /api/v1/crm/staff-mappings/:staffId

### Delete Staff Mapping

- SDK Method: `sdk.crm.deleteStaffMapping`
- Auth Mode: `organization`
- Required Permissions: `crm:[configure]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `staffId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.deleteStaffMapping("staffId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/crm/staff-mappings/{staffId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/catalog/push

### Push Catalog

- SDK Method: `sdk.crm.pushCatalog`
- Auth Mode: `organization`
- Required Permissions: `crm:[create]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemIds` | `string[]` | no | - |
| `types` | `("CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE")[]` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `pushedCount` | `number` | yes | - |
| `services` | `{ itemId: string; sku: string; externalServiceId: string; }[]` | yes | - |
| `services.itemId` | `string` | yes | - |
| `services.sku` | `string` | yes | - |
| `services.externalServiceId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.pushCatalog({
  "itemIds": [
    "string"
  ],
  "types": [
    "CONSUMABLE"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/catalog/push" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemIds": [
    "string"
  ],
  "types": [
    "CONSUMABLE"
  ]
}'
```

## GET /api/v1/crm/contacts

### List Contacts

- SDK Method: `sdk.crm.listContacts`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |
| `stage` | `string` | no | - |
| `status` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(Record<string, unknown> & { id: string; })[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.listContacts({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/contacts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/crm/contacts/:id

### Get Contact

- SDK Method: `sdk.crm.getContact`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.getContact("id");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/contacts/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/contacts

### Create Contact

- SDK Method: `sdk.crm.createContact`
- Auth Mode: `organization`
- Required Permissions: `crm:[create]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `firstName` | `string` | no | - |
| `lastName` | `string` | no | - |
| `name` | `string` | no | - |
| `email` | `string` | no | - |
| `phone` | `string` | no | - |
| `companyId` | `string` | no | - |
| `organizationId` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |
| `title` | `string` | no | - |
| `notes` | `string` | no | - |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.createContact({
  "firstName": "Acme Operations",
  "lastName": "Acme Operations",
  "name": "Acme Operations",
  "email": "ops@acme.co.ke",
  "phone": "254712345678"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/contacts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "firstName": "Acme Operations",
  "lastName": "Acme Operations",
  "name": "Acme Operations",
  "email": "ops@acme.co.ke",
  "phone": "254712345678"
}'
```

## PATCH /api/v1/crm/contacts/:id

### Update Contact

- SDK Method: `sdk.crm.updateContact`
- Auth Mode: `organization`
- Required Permissions: `crm:[update]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `firstName` | `string` | no | - |
| `lastName` | `string` | no | - |
| `name` | `string` | no | - |
| `email` | `string` | no | - |
| `phone` | `string` | no | - |
| `companyId` | `string` | no | - |
| `organizationId` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |
| `title` | `string` | no | - |
| `notes` | `string` | no | - |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.updateContact("id", {
  "firstName": "Acme Operations",
  "lastName": "Acme Operations",
  "name": "Acme Operations",
  "email": "ops@acme.co.ke",
  "phone": "254712345678"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/crm/contacts/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "firstName": "Acme Operations",
  "lastName": "Acme Operations",
  "name": "Acme Operations",
  "email": "ops@acme.co.ke",
  "phone": "254712345678"
}'
```

## DELETE /api/v1/crm/contacts/:id

### Delete Contact

- SDK Method: `sdk.crm.deleteContact`
- Auth Mode: `organization`
- Required Permissions: `crm:[delete]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.deleteContact("id");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/crm/contacts/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/crm/companies

### List Companies

- SDK Method: `sdk.crm.listCompanies`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |
| `stage` | `string` | no | - |
| `status` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(Record<string, unknown> & { id: string; })[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.listCompanies({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/companies" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/crm/companies/:id

### Get Company

- SDK Method: `sdk.crm.getCompany`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.getCompany("id");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/companies/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/companies

### Create Company

- SDK Method: `sdk.crm.createCompany`
- Auth Mode: `organization`
- Required Permissions: `crm:[create]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `domain` | `string` | no | - |
| `website` | `string` | no | - |
| `industry` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |
| `notes` | `string` | no | - |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.createCompany({
  "name": "Acme Operations",
  "domain": "string",
  "website": "string",
  "industry": "string",
  "ownerStaffId": "ownerstaff_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/companies" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "domain": "string",
  "website": "string",
  "industry": "string",
  "ownerStaffId": "ownerstaff_01J9XYZ"
}'
```

## PATCH /api/v1/crm/companies/:id

### Update Company

- SDK Method: `sdk.crm.updateCompany`
- Auth Mode: `organization`
- Required Permissions: `crm:[update]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `domain` | `string` | no | - |
| `website` | `string` | no | - |
| `industry` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |
| `notes` | `string` | no | - |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.updateCompany("id", {
  "name": "Acme Operations",
  "domain": "string",
  "website": "string",
  "industry": "string",
  "ownerStaffId": "ownerstaff_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/crm/companies/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "domain": "string",
  "website": "string",
  "industry": "string",
  "ownerStaffId": "ownerstaff_01J9XYZ"
}'
```

## DELETE /api/v1/crm/companies/:id

### Delete Company

- SDK Method: `sdk.crm.deleteCompany`
- Auth Mode: `organization`
- Required Permissions: `crm:[delete]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.deleteCompany("id");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/crm/companies/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/crm/deals

### List Deals

- SDK Method: `sdk.crm.listDeals`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |
| `stage` | `string` | no | - |
| `status` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(Record<string, unknown> & { id: string; })[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.listDeals({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/deals" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/crm/deals/:id

### Get Deal

- SDK Method: `sdk.crm.getDeal`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.getDeal("id");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/deals/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/deals

### Create Deal

- SDK Method: `sdk.crm.createDeal`
- Auth Mode: `organization`
- Required Permissions: `crm:[create]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `name` | `string` | no | - |
| `stage` | `string` | no | - |
| `status` | `string` | no | - |
| `amount` | `number` | no | - |
| `currency` | `string` | no | - |
| `contactId` | `string` | no | - |
| `companyId` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |
| `expectedCloseDate` | `string` | no | - |
| `priceBookId` | `string` | no | nullable |
| `customerSegment` | `string` | no | nullable |
| `externalAccountId` | `string` | no | nullable |
| `promoCode` | `string` | no | nullable |
| `items` | `({ itemId: string; packId?: null \| string; servicePlanId?: null \| string; priceBookId?: null \| string; customerSegment?: null \| string; e...` | no | - |
| `items.itemId` | `string` | yes | - |
| `items.packId` | `string` | no | nullable |
| `items.servicePlanId` | `string` | no | nullable |
| `items.priceBookId` | `string` | no | nullable |
| `items.customerSegment` | `string` | no | nullable |
| `items.externalAccountId` | `string` | no | nullable |
| `items.promoCode` | `string` | no | nullable |
| `items.externalServiceId` | `string` | no | nullable |
| `items.quantity` | `number` | no | - |
| `items.unitPriceCents` | `number` | no | - |
| `items.currency` | `string` | no | - |
| `items.notes` | `string` | no | nullable |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.createDeal({
  "title": "string",
  "name": "Acme Operations",
  "stage": "string",
  "status": "string",
  "amount": 25000
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/deals" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "name": "Acme Operations",
  "stage": "string",
  "status": "string",
  "amount": 25000
}'
```

## PATCH /api/v1/crm/deals/:id

### Update Deal

- SDK Method: `sdk.crm.updateDeal`
- Auth Mode: `organization`
- Required Permissions: `crm:[update]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `name` | `string` | no | - |
| `stage` | `string` | no | - |
| `status` | `string` | no | - |
| `amount` | `number` | no | - |
| `currency` | `string` | no | - |
| `contactId` | `string` | no | - |
| `companyId` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |
| `expectedCloseDate` | `string` | no | - |
| `priceBookId` | `string` | no | nullable |
| `customerSegment` | `string` | no | nullable |
| `externalAccountId` | `string` | no | nullable |
| `promoCode` | `string` | no | nullable |
| `items` | `({ itemId: string; packId?: null \| string; servicePlanId?: null \| string; priceBookId?: null \| string; customerSegment?: null \| string; e...` | no | - |
| `items.itemId` | `string` | yes | - |
| `items.packId` | `string` | no | nullable |
| `items.servicePlanId` | `string` | no | nullable |
| `items.priceBookId` | `string` | no | nullable |
| `items.customerSegment` | `string` | no | nullable |
| `items.externalAccountId` | `string` | no | nullable |
| `items.promoCode` | `string` | no | nullable |
| `items.externalServiceId` | `string` | no | nullable |
| `items.quantity` | `number` | no | - |
| `items.unitPriceCents` | `number` | no | - |
| `items.currency` | `string` | no | - |
| `items.notes` | `string` | no | nullable |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.updateDeal("id", {
  "title": "string",
  "name": "Acme Operations",
  "stage": "string",
  "status": "string",
  "amount": 25000
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/crm/deals/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "name": "Acme Operations",
  "stage": "string",
  "status": "string",
  "amount": 25000
}'
```

## DELETE /api/v1/crm/deals/:id

### Delete Deal

- SDK Method: `sdk.crm.deleteDeal`
- Auth Mode: `organization`
- Required Permissions: `crm:[delete]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.deleteDeal("id");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/crm/deals/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/crm/deals/:dealId/items

### List Deal Items

- SDK Method: `sdk.crm.listDealItems`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `dealId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `externalDealId` | `string` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `totalDiscountCents` | `number` | yes | - |
| `items` | `({ id: string; organizationId: string; externalDealId: string; itemId: string; packId: null \| string; servicePlanId: null \| string; price...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.externalDealId` | `string` | yes | - |
| `items.itemId` | `string` | yes | - |
| `items.packId` | `string` | yes | nullable |
| `items.servicePlanId` | `string` | yes | nullable |
| `items.priceBookId` | `string` | yes | nullable |
| `items.promoCode` | `string` | yes | nullable |
| `items.externalServiceId` | `string` | yes | nullable |
| `items.quantity` | `number` | yes | - |
| `items.unitPriceCents` | `number` | yes | - |
| `items.baseSubtotalCents` | `number` | yes | nullable |
| `items.discountCents` | `number` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.appliedPricing` | `JsonValue` | yes | - |
| `items.notes` | `string` | yes | nullable |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.lineTotalCents` | `number` | yes | - |
| `items.item` | `{ currency: string; id: string; name: string; salePriceCents: number; sku: string; status: "ACTIVE" \| "ARCHIVED" \| "DRAFT"; type: "CONSUM...` | yes | - |
| `items.item.currency` | `string` | yes | - |
| `items.item.id` | `string` | yes | - |
| `items.item.name` | `string` | yes | - |
| `items.item.salePriceCents` | `number` | yes | - |
| `items.item.sku` | `string` | yes | - |
| `items.item.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `items.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `items.item.unitOfMeasure` | `string` | yes | - |
| `items.pack` | `{ code: string; id: string; name: string; unitOfMeasure: string; unitsPerPack: number; }` | yes | nullable |
| `items.pack.code` | `string` | yes | - |
| `items.pack.id` | `string` | yes | - |
| `items.pack.name` | `string` | yes | - |
| `items.pack.unitOfMeasure` | `string` | yes | - |
| `items.pack.unitsPerPack` | `number` | yes | - |
| `items.servicePlan` | `{ billingCycle: "ANNUAL" \| "MONTHLY" \| "ONE_TIME" \| "QUARTERLY" \| "WEEKLY"; code: string; id: string; includedUnits: number; name: string...` | yes | nullable |
| `items.servicePlan.billingCycle` | `"ANNUAL" \| "MONTHLY" \| "ONE_TIME" \| "QUARTERLY" \| "WEEKLY"` | yes | enum: ANNUAL, MONTHLY, ONE_TIME, QUARTERLY, WEEKLY |
| `items.servicePlan.code` | `string` | yes | - |
| `items.servicePlan.id` | `string` | yes | - |
| `items.servicePlan.includedUnits` | `number` | yes | - |
| `items.servicePlan.name` | `string` | yes | - |
| `items.servicePlan.planType` | `"HOUR_PACK" \| "MILESTONE" \| "RETAINER" \| "SUBSCRIPTION"` | yes | enum: HOUR_PACK, MILESTONE, RETAINER, SUBSCRIPTION |
| `items.servicePlan.unitLabel` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.listDealItems("dealId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/deals/{dealId}/items" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/deals/:dealId/items

### Link Deal Item

- SDK Method: `sdk.crm.linkDealItem`
- Auth Mode: `organization`
- Required Permissions: `crm:[update]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `dealId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `packId` | `string` | no | nullable |
| `servicePlanId` | `string` | no | nullable |
| `priceBookId` | `string` | no | nullable |
| `customerSegment` | `string` | no | nullable |
| `externalAccountId` | `string` | no | nullable |
| `promoCode` | `string` | no | nullable |
| `externalServiceId` | `string` | no | nullable |
| `quantity` | `number` | no | - |
| `unitPriceCents` | `number` | no | - |
| `currency` | `string` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `externalDealId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `packId` | `string` | yes | nullable |
| `servicePlanId` | `string` | yes | nullable |
| `priceBookId` | `string` | yes | nullable |
| `promoCode` | `string` | yes | nullable |
| `externalServiceId` | `string` | yes | nullable |
| `quantity` | `number` | yes | - |
| `unitPriceCents` | `number` | yes | - |
| `baseSubtotalCents` | `number` | yes | nullable |
| `discountCents` | `number` | yes | - |
| `currency` | `string` | yes | - |
| `appliedPricing` | `JsonValue` | yes | - |
| `notes` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `lineTotalCents` | `number` | yes | - |
| `item` | `{ id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; unitOfMeasure: string; }` | yes | - |
| `item.id` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.sku` | `string` | yes | - |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.unitOfMeasure` | `string` | yes | - |
| `pack` | `{ code: string; id: string; name: string; unitOfMeasure: string; unitsPerPack: number; }` | yes | nullable |
| `pack.code` | `string` | yes | - |
| `pack.id` | `string` | yes | - |
| `pack.name` | `string` | yes | - |
| `pack.unitOfMeasure` | `string` | yes | - |
| `pack.unitsPerPack` | `number` | yes | - |
| `servicePlan` | `{ billingCycle: "ANNUAL" \| "MONTHLY" \| "ONE_TIME" \| "QUARTERLY" \| "WEEKLY"; code: string; id: string; includedUnits: number; name: string...` | yes | nullable |
| `servicePlan.billingCycle` | `"ANNUAL" \| "MONTHLY" \| "ONE_TIME" \| "QUARTERLY" \| "WEEKLY"` | yes | enum: ANNUAL, MONTHLY, ONE_TIME, QUARTERLY, WEEKLY |
| `servicePlan.code` | `string` | yes | - |
| `servicePlan.id` | `string` | yes | - |
| `servicePlan.includedUnits` | `number` | yes | - |
| `servicePlan.name` | `string` | yes | - |
| `servicePlan.planType` | `"HOUR_PACK" \| "MILESTONE" \| "RETAINER" \| "SUBSCRIPTION"` | yes | enum: HOUR_PACK, MILESTONE, RETAINER, SUBSCRIPTION |
| `servicePlan.unitLabel` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.linkDealItem("dealId", {
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "servicePlanId": "serviceplan_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "customerSegment": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/deals/{dealId}/items" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "servicePlanId": "serviceplan_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "customerSegment": "string"
}'
```

## DELETE /api/v1/crm/deals/:dealId/items/:itemId

### Unlink Deal Item

- SDK Method: `sdk.crm.unlinkDealItem`
- Auth Mode: `organization`
- Required Permissions: `crm:[update]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `dealId` | `string` |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `externalDealId` | `string` | yes | - |
| `itemId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.unlinkDealItem("dealId", "itemId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/crm/deals/{dealId}/items/{itemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/crm/services

### List Services

- SDK Method: `sdk.crm.listServices`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |
| `stage` | `string` | no | - |
| `status` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(Record<string, unknown> & { id: string; })[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.listServices({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/services" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/services

### Create Service

- SDK Method: `sdk.crm.createService`
- Auth Mode: `organization`
- Required Permissions: `crm:[create]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `description` | `string` | no | - |
| `price` | `number` | no | - |
| `currency` | `string` | no | - |
| `unit` | `string` | no | - |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.createService({
  "name": "Acme Operations",
  "description": "string",
  "price": 25000,
  "currency": "KES",
  "unit": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/services" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "price": 25000,
  "currency": "KES",
  "unit": "string"
}'
```

## GET /api/v1/crm/tasks

### List Tasks

- SDK Method: `sdk.crm.listTasks`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |
| `stage` | `string` | no | - |
| `status` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(Record<string, unknown> & { id: string; })[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.listTasks({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/tasks" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/tasks

### Create Task

- SDK Method: `sdk.crm.createTask`
- Auth Mode: `organization`
- Required Permissions: `crm:[create]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `description` | `string` | no | - |
| `status` | `string` | no | - |
| `dueAt` | `string` | no | - |
| `dealId` | `string` | no | - |
| `contactId` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.createTask({
  "title": "string",
  "description": "string",
  "status": "string",
  "dueAt": "2026-12-31T00:00:00.000Z",
  "dealId": "deal_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/tasks" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "description": "string",
  "status": "string",
  "dueAt": "2026-12-31T00:00:00.000Z",
  "dealId": "deal_01J9XYZ"
}'
```

## PATCH /api/v1/crm/tasks/:id

### Update Task

- SDK Method: `sdk.crm.updateTask`
- Auth Mode: `organization`
- Required Permissions: `crm:[update]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `description` | `string` | no | - |
| `status` | `string` | no | - |
| `dueAt` | `string` | no | - |
| `dealId` | `string` | no | - |
| `contactId` | `string` | no | - |
| `ownerStaffId` | `string` | no | - |

#### Response Type

```ts
Record<string, unknown> & { id: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.crm.updateTask("id", {
  "title": "string",
  "description": "string",
  "status": "string",
  "dueAt": "2026-12-31T00:00:00.000Z",
  "dealId": "deal_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/crm/tasks/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "description": "string",
  "status": "string",
  "dueAt": "2026-12-31T00:00:00.000Z",
  "dealId": "deal_01J9XYZ"
}'
```

## DELETE /api/v1/crm/tasks/:id

### Delete Task

- SDK Method: `sdk.crm.deleteTask`
- Auth Mode: `organization`
- Required Permissions: `crm:[delete]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.deleteTask("id");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/crm/tasks/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/crm/webhooks/events

### List Webhook Events

- SDK Method: `sdk.crm.listWebhookEvents`
- Auth Mode: `organization`
- Required Permissions: `crm:[read]`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `eventType` | `string` | no | - |
| `status` | `"FAILED" \| "IGNORED" \| "PROCESSED" \| "RECEIVED"` | no | enum: FAILED, IGNORED, PROCESSED, RECEIVED |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; deliveryId: null \| string; eventType: string; externalEntityType: null \| string; externalEntityId:...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.deliveryId` | `string` | yes | nullable |
| `items.eventType` | `string` | yes | - |
| `items.externalEntityType` | `string` | yes | nullable |
| `items.externalEntityId` | `string` | yes | nullable |
| `items.signatureValid` | `boolean` | yes | - |
| `items.status` | `"FAILED" \| "IGNORED" \| "PROCESSED" \| "RECEIVED"` | yes | enum: FAILED, IGNORED, PROCESSED, RECEIVED |
| `items.payload` | `JsonValue` | yes | - |
| `items.errorMessage` | `string` | yes | nullable |
| `items.receivedAt` | `string` | yes | - |
| `items.processedAt` | `string` | yes | nullable |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.listWebhookEvents({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/crm/webhooks/events" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/crm/webhooks/:organizationId

### Ingest Webhook

- SDK Method: `sdk.crm.ingestWebhook`
- Auth Mode: `public`
- Billing Feature: `crm`
- Controller: `CrmController` (`apps/api/src/crm/crm.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Request Body

`unknown`

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `accepted` | `boolean` | yes | - |
| `duplicate` | `boolean` | yes | - |
| `eventId` | `string` | yes | - |
| `status` | `"FAILED" \| "IGNORED" \| "PROCESSED" \| "RECEIVED"` | yes | enum: FAILED, IGNORED, PROCESSED, RECEIVED |
| `eventType` | `undefined` | no | - |
| `} \| { accepted` | `boolean` | yes | - |
| `duplicate` | `boolean` | yes | - |
| `eventId` | `string` | yes | - |
| `eventType` | `string` | yes | - |
| `status` | `"FAILED" \| "IGNORED" \| "PROCESSED" \| "RECEIVED"` | yes | enum: FAILED, IGNORED, PROCESSED, RECEIVED |

#### TypeScript SDK Example

```ts
const result = await sdk.crm.ingestWebhook("organizationId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/crm/webhooks/{organizationId}"
```
