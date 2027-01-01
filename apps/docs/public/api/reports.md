# Reporting & Exports API Reference

> Scace REST API namespace `sdk.reports` (Reporting & Communications) — 14 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.reports`
- HTML URL: https://docs.scace.io/api/reports
- Markdown URL: https://docs.scace.io/api/reports.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/reports/inventory-expiry` | `sdk.reports.getInventoryExpiryReport` | organization |
| GET | `/api/v1/reports/sales-mpesa` | `sdk.reports.getSalesMpesaReport` | organization |
| GET | `/api/v1/reports/procurement-claims` | `sdk.reports.getProcurementClaimsReport` | organization |
| GET | `/api/v1/reports/production-costing` | `sdk.reports.getProductionCostingReport` | organization |
| GET | `/api/v1/reports/export` | `sdk.reports.exportReport` | organization |
| POST | `/api/v1/reports/dispatch` | `sdk.reports.dispatchReport` | organization |
| GET | `/api/v1/reports/schedules` | `sdk.reports.listSchedules` | organization |
| POST | `/api/v1/reports/schedules` | `sdk.reports.createSchedule` | organization |
| PATCH | `/api/v1/reports/schedules/:scheduleId` | `sdk.reports.updateSchedule` | organization |
| DELETE | `/api/v1/reports/schedules/:scheduleId` | `sdk.reports.deleteSchedule` | organization |
| POST | `/api/v1/reports/schedules/:scheduleId/run-now` | `sdk.reports.runScheduleNow` | organization |
| GET | `/api/v1/reports/runs` | `sdk.reports.listRuns` | organization |
| GET | `/api/v1/reports/runs/:runId` | `sdk.reports.getRun` | organization |
| GET | `/api/v1/reports/runs/:runId/download` | `sdk.reports.downloadRunArtifact` | organization |

## GET /api/v1/reports/inventory-expiry

### Get Inventory Expiry Report

- SDK Method: `sdk.reports.getInventoryExpiryReport`
- Auth Mode: `organization`
- Required Permissions: `report:[read]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `supplierId` | `string` | no | - |
| `channel` | `string` | no | - |
| `status` | `string` | no | - |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `organizationName` | `string` | yes | - |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `title` | `string` | yes | - |
| `generatedAt` | `string` | yes | - |
| `filters` | `Record<string, unknown>` | yes | - |
| `summaryKpis` | `Record<string, string \| number>` | yes | - |
| `columns` | `({ key: string; label: string; align?: "left" \| "right"; widthChars?: number; })[]` | yes | - |
| `columns.key` | `string` | yes | - |
| `columns.label` | `string` | yes | - |
| `columns.align` | `"left" \| "right"` | no | enum: left, right |
| `columns.widthChars` | `number` | no | - |
| `rows` | `Record<string, unknown>[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.getInventoryExpiryReport({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/reports/inventory-expiry" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/reports/sales-mpesa

### Get Sales Mpesa Report

- SDK Method: `sdk.reports.getSalesMpesaReport`
- Auth Mode: `organization`
- Required Permissions: `report:[read]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `supplierId` | `string` | no | - |
| `channel` | `string` | no | - |
| `status` | `string` | no | - |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `organizationName` | `string` | yes | - |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `title` | `string` | yes | - |
| `generatedAt` | `string` | yes | - |
| `filters` | `Record<string, unknown>` | yes | - |
| `summaryKpis` | `Record<string, string \| number>` | yes | - |
| `columns` | `({ key: string; label: string; align?: "left" \| "right"; widthChars?: number; })[]` | yes | - |
| `columns.key` | `string` | yes | - |
| `columns.label` | `string` | yes | - |
| `columns.align` | `"left" \| "right"` | no | enum: left, right |
| `columns.widthChars` | `number` | no | - |
| `rows` | `Record<string, unknown>[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.getSalesMpesaReport({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/reports/sales-mpesa" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/reports/procurement-claims

### Get Procurement Claims Report

- SDK Method: `sdk.reports.getProcurementClaimsReport`
- Auth Mode: `organization`
- Required Permissions: `report:[read]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `supplierId` | `string` | no | - |
| `channel` | `string` | no | - |
| `status` | `string` | no | - |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `organizationName` | `string` | yes | - |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `title` | `string` | yes | - |
| `generatedAt` | `string` | yes | - |
| `filters` | `Record<string, unknown>` | yes | - |
| `summaryKpis` | `Record<string, string \| number>` | yes | - |
| `columns` | `({ key: string; label: string; align?: "left" \| "right"; widthChars?: number; })[]` | yes | - |
| `columns.key` | `string` | yes | - |
| `columns.label` | `string` | yes | - |
| `columns.align` | `"left" \| "right"` | no | enum: left, right |
| `columns.widthChars` | `number` | no | - |
| `rows` | `Record<string, unknown>[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.getProcurementClaimsReport({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/reports/procurement-claims" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/reports/production-costing

### Get Production Costing Report

- SDK Method: `sdk.reports.getProductionCostingReport`
- Auth Mode: `organization`
- Required Permissions: `report:[read]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `supplierId` | `string` | no | - |
| `channel` | `string` | no | - |
| `status` | `string` | no | - |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `organizationName` | `string` | yes | - |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `title` | `string` | yes | - |
| `generatedAt` | `string` | yes | - |
| `filters` | `Record<string, unknown>` | yes | - |
| `summaryKpis` | `Record<string, string \| number>` | yes | - |
| `columns` | `({ key: string; label: string; align?: "left" \| "right"; widthChars?: number; })[]` | yes | - |
| `columns.key` | `string` | yes | - |
| `columns.label` | `string` | yes | - |
| `columns.align` | `"left" \| "right"` | no | enum: left, right |
| `columns.widthChars` | `number` | no | - |
| `rows` | `Record<string, unknown>[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.getProductionCostingReport({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/reports/production-costing" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/reports/export

### Export Report

- SDK Method: `sdk.reports.exportReport`
- Auth Mode: `organization`
- Required Permissions: `report:[export]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `supplierId` | `string` | no | - |
| `channel` | `string` | no | - |
| `status` | `string` | no | - |
| `limit` | `number` | no | - |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `format` | `"CSV" \| "JSON" \| "PDF"` | no | enum: CSV, JSON, PDF |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.reports.exportReport({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/reports/export" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/reports/dispatch

### Dispatch Report

- SDK Method: `sdk.reports.dispatchReport`
- Auth Mode: `organization`
- Required Permissions: `report:[export]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `format` | `"CSV" \| "JSON" \| "PDF"` | no | enum: CSV, JSON, PDF |
| `filters` | `{ from?: string; to?: string; locationId?: string; itemId?: string; supplierId?: string; channel?: string; status?: string; limit?: unkno...` | no | - |
| `filters.from` | `string` | no | - |
| `filters.to` | `string` | no | - |
| `filters.locationId` | `string` | no | - |
| `filters.itemId` | `string` | no | - |
| `filters.supplierId` | `string` | no | - |
| `filters.channel` | `string` | no | - |
| `filters.status` | `string` | no | - |
| `filters.limit` | `unknown` | no | - |
| `recipientEmails` | `string[]` | no | - |
| `channelHints` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | no | - |
| `subject` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `run` | `{ id: string; organizationId: string; scheduleId: null \| string; domain: "INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING"...` | yes | - |
| `run.id` | `string` | yes | - |
| `run.organizationId` | `string` | yes | - |
| `run.scheduleId` | `string` | yes | nullable |
| `run.domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `run.format` | `"CSV" \| "JSON" \| "PDF"` | yes | enum: CSV, JSON, PDF |
| `run.status` | `"COMPLETED" \| "FAILED" \| "RUNNING"` | yes | enum: COMPLETED, FAILED, RUNNING |
| `run.filters` | `JsonValue` | yes | - |
| `run.summaryKpis` | `JsonValue` | yes | - |
| `run.rowCount` | `number` | yes | - |
| `run.storedObjectId` | `string` | yes | nullable |
| `run.outboxEventId` | `string` | yes | nullable |
| `run.durationMs` | `number` | yes | - |
| `run.errorMessage` | `string` | yes | nullable |
| `run.triggeredByUserId` | `string` | yes | nullable |
| `run.startedAt` | `string` | yes | - |
| `run.completedAt` | `string` | yes | nullable |
| `run.createdAt` | `string` | yes | - |
| `outboxEventId` | `string` | yes | - |
| `downloadPath` | `string` | yes | - |
| `summaryKpis` | `Record<string, string \| number>` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.dispatchReport({
  "domain": "INVENTORY_EXPIRY",
  "format": "CSV",
  "filters": "string",
  "recipientEmails": [
    "ops@acme.co.ke"
  ],
  "channelHints": [
    "EMAIL"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/reports/dispatch" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "domain": "INVENTORY_EXPIRY",
  "format": "CSV",
  "filters": "string",
  "recipientEmails": [
    "ops@acme.co.ke"
  ],
  "channelHints": [
    "EMAIL"
  ]
}'
```

## GET /api/v1/reports/schedules

### List Schedules

- SDK Method: `sdk.reports.listSchedules`
- Auth Mode: `organization`
- Required Permissions: `report:[read]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; name: string; domain: "INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MP...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `items.format` | `"CSV" \| "JSON" \| "PDF"` | yes | enum: CSV, JSON, PDF |
| `items.frequency` | `"DAILY" \| "MONTHLY" \| "WEEKLY"` | yes | enum: DAILY, MONTHLY, WEEKLY |
| `items.cronHourUtc` | `number` | yes | - |
| `items.dayOfWeek` | `number` | yes | nullable |
| `items.dayOfMonth` | `number` | yes | nullable |
| `items.filters` | `JsonValue` | yes | - |
| `items.recipientEmails` | `string[]` | yes | - |
| `items.channelHints` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | yes | - |
| `items.isActive` | `boolean` | yes | - |
| `items.lastRunAt` | `string` | yes | nullable |
| `items.nextRunAt` | `string` | yes | - |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.updatedByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.listSchedules();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/reports/schedules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/reports/schedules

### Create Schedule

- SDK Method: `sdk.reports.createSchedule`
- Auth Mode: `organization`
- Required Permissions: `report:[schedule]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `format` | `"CSV" \| "JSON" \| "PDF"` | no | enum: CSV, JSON, PDF |
| `frequency` | `"DAILY" \| "MONTHLY" \| "WEEKLY"` | no | enum: DAILY, MONTHLY, WEEKLY |
| `cronHourUtc` | `number` | no | - |
| `dayOfWeek` | `number` | no | nullable |
| `dayOfMonth` | `number` | no | nullable |
| `filters` | `{ from?: string; to?: string; locationId?: string; itemId?: string; supplierId?: string; channel?: string; status?: string; limit?: unkno...` | no | nullable |
| `filters.from` | `string` | no | - |
| `filters.to` | `string` | no | - |
| `filters.locationId` | `string` | no | - |
| `filters.itemId` | `string` | no | - |
| `filters.supplierId` | `string` | no | - |
| `filters.channel` | `string` | no | - |
| `filters.status` | `string` | no | - |
| `filters.limit` | `unknown` | no | - |
| `recipientEmails` | `string[]` | no | - |
| `channelHints` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | no | - |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `format` | `"CSV" \| "JSON" \| "PDF"` | yes | enum: CSV, JSON, PDF |
| `frequency` | `"DAILY" \| "MONTHLY" \| "WEEKLY"` | yes | enum: DAILY, MONTHLY, WEEKLY |
| `cronHourUtc` | `number` | yes | - |
| `dayOfWeek` | `number` | yes | nullable |
| `dayOfMonth` | `number` | yes | nullable |
| `filters` | `JsonValue` | yes | - |
| `recipientEmails` | `string[]` | yes | - |
| `channelHints` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | yes | - |
| `isActive` | `boolean` | yes | - |
| `lastRunAt` | `string` | yes | nullable |
| `nextRunAt` | `string` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.createSchedule({
  "name": "Acme Operations",
  "domain": "INVENTORY_EXPIRY",
  "format": "CSV",
  "frequency": "DAILY",
  "cronHourUtc": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/reports/schedules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "domain": "INVENTORY_EXPIRY",
  "format": "CSV",
  "frequency": "DAILY",
  "cronHourUtc": 1
}'
```

## PATCH /api/v1/reports/schedules/:scheduleId

### Update Schedule

- SDK Method: `sdk.reports.updateSchedule`
- Auth Mode: `organization`
- Required Permissions: `report:[schedule]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `scheduleId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `format` | `"CSV" \| "JSON" \| "PDF"` | no | enum: CSV, JSON, PDF |
| `frequency` | `"DAILY" \| "MONTHLY" \| "WEEKLY"` | no | enum: DAILY, MONTHLY, WEEKLY |
| `cronHourUtc` | `number` | no | - |
| `dayOfWeek` | `number` | no | nullable |
| `dayOfMonth` | `number` | no | nullable |
| `filters` | `{ from?: string; to?: string; locationId?: string; itemId?: string; supplierId?: string; channel?: string; status?: string; limit?: unkno...` | no | nullable |
| `filters.from` | `string` | no | - |
| `filters.to` | `string` | no | - |
| `filters.locationId` | `string` | no | - |
| `filters.itemId` | `string` | no | - |
| `filters.supplierId` | `string` | no | - |
| `filters.channel` | `string` | no | - |
| `filters.status` | `string` | no | - |
| `filters.limit` | `unknown` | no | - |
| `recipientEmails` | `string[]` | no | - |
| `channelHints` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | no | - |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `format` | `"CSV" \| "JSON" \| "PDF"` | yes | enum: CSV, JSON, PDF |
| `frequency` | `"DAILY" \| "MONTHLY" \| "WEEKLY"` | yes | enum: DAILY, MONTHLY, WEEKLY |
| `cronHourUtc` | `number` | yes | - |
| `dayOfWeek` | `number` | yes | nullable |
| `dayOfMonth` | `number` | yes | nullable |
| `filters` | `JsonValue` | yes | - |
| `recipientEmails` | `string[]` | yes | - |
| `channelHints` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | yes | - |
| `isActive` | `boolean` | yes | - |
| `lastRunAt` | `string` | yes | nullable |
| `nextRunAt` | `string` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.updateSchedule("scheduleId", {
  "name": "Acme Operations",
  "format": "CSV",
  "frequency": "DAILY",
  "cronHourUtc": 1,
  "dayOfWeek": 1
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/reports/schedules/{scheduleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "format": "CSV",
  "frequency": "DAILY",
  "cronHourUtc": 1,
  "dayOfWeek": 1
}'
```

## DELETE /api/v1/reports/schedules/:scheduleId

### Delete Schedule

- SDK Method: `sdk.reports.deleteSchedule`
- Auth Mode: `organization`
- Required Permissions: `report:[schedule]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `scheduleId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.deleteSchedule("scheduleId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/reports/schedules/{scheduleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/reports/schedules/:scheduleId/run-now

### Run Schedule Now

- SDK Method: `sdk.reports.runScheduleNow`
- Auth Mode: `organization`
- Required Permissions: `report:[schedule]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `scheduleId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `trigger` | `"MANUAL" \| "SCHEDULED"` | yes | enum: MANUAL, SCHEDULED |
| `nextRunAt` | `string` | yes | - |
| `run` | `{ id: string; organizationId: string; scheduleId: null \| string; domain: "INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING"...` | yes | - |
| `run.id` | `string` | yes | - |
| `run.organizationId` | `string` | yes | - |
| `run.scheduleId` | `string` | yes | nullable |
| `run.domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `run.format` | `"CSV" \| "JSON" \| "PDF"` | yes | enum: CSV, JSON, PDF |
| `run.status` | `"COMPLETED" \| "FAILED" \| "RUNNING"` | yes | enum: COMPLETED, FAILED, RUNNING |
| `run.filters` | `JsonValue` | yes | - |
| `run.summaryKpis` | `JsonValue` | yes | - |
| `run.rowCount` | `number` | yes | - |
| `run.storedObjectId` | `string` | yes | nullable |
| `run.outboxEventId` | `string` | yes | nullable |
| `run.durationMs` | `number` | yes | - |
| `run.errorMessage` | `string` | yes | nullable |
| `run.triggeredByUserId` | `string` | yes | nullable |
| `run.startedAt` | `string` | yes | - |
| `run.completedAt` | `string` | yes | nullable |
| `run.createdAt` | `string` | yes | - |
| `outboxEventId` | `string` | yes | - |
| `downloadPath` | `string` | yes | - |
| `summaryKpis` | `Record<string, string \| number>` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.runScheduleNow("scheduleId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/reports/schedules/{scheduleId}/run-now" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/reports/runs

### List Runs

- SDK Method: `sdk.reports.listRuns`
- Auth Mode: `organization`
- Required Permissions: `report:[read]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | no | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `scheduleId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; scheduleId: null \| string; domain: "INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.scheduleId` | `string` | yes | nullable |
| `items.domain` | `"INVENTORY_EXPIRY" \| "PROCUREMENT_CLAIMS" \| "PRODUCTION_COSTING" \| "SALES_MPESA"` | yes | enum: INVENTORY_EXPIRY, PROCUREMENT_CLAIMS, PRODUCTION_COSTING, SALES_MPESA |
| `items.format` | `"CSV" \| "JSON" \| "PDF"` | yes | enum: CSV, JSON, PDF |
| `items.status` | `"COMPLETED" \| "FAILED" \| "RUNNING"` | yes | enum: COMPLETED, FAILED, RUNNING |
| `items.filters` | `JsonValue` | yes | - |
| `items.summaryKpis` | `JsonValue` | yes | - |
| `items.rowCount` | `number` | yes | - |
| `items.storedObjectId` | `string` | yes | nullable |
| `items.outboxEventId` | `string` | yes | nullable |
| `items.durationMs` | `number` | yes | - |
| `items.errorMessage` | `string` | yes | nullable |
| `items.triggeredByUserId` | `string` | yes | nullable |
| `items.startedAt` | `string` | yes | - |
| `items.completedAt` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.reports.listRuns({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/reports/runs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/reports/runs/:runId

### Get Run

- SDK Method: `sdk.reports.getRun`
- Auth Mode: `organization`
- Required Permissions: `report:[read]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Response Type

```ts
({ schedule: null | { frequency: "DAILY" | "MONTHLY" | "WEEKLY"; id: string; name: string; }; }) & ({ id: string; organizationId: string; scheduleId: null | string; domain: "INVENTORY_EXPIRY" | "PROCUREMENT_CLAIMS" | "PRODUCTION_COSTING" | "SALES_MPESA"; format: "CSV" | "JSON" | "PDF"; status: "COMPLETED" | "FAILED" | "RUNNING"; filters: JsonValue; summaryKpis: JsonValue; rowCount: number; storedObjectId: null | string; outboxEventId: null | string; durationMs: number; errorMessage: null | string; triggeredByUserId: null | string; startedAt: string; completedAt: null | string; createdAt: st...
```

#### TypeScript SDK Example

```ts
const result = await sdk.reports.getRun("runId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/reports/runs/{runId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/reports/runs/:runId/download

### Download Run Artifact

- SDK Method: `sdk.reports.downloadRunArtifact`
- Auth Mode: `organization`
- Required Permissions: `report:[export]`
- Billing Feature: `reports`
- Controller: `ReportsController` (`apps/api/src/reports/reports.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.reports.downloadRunArtifact("runId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/reports/runs/{runId}/download" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
