# B2 BSchedules API Reference

> Scace REST API namespace `sdk.b2BSchedules` (API Reference) — 9 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.b2BSchedules`
- HTML URL: https://docs.scace.io/api/b2BSchedules
- Markdown URL: https://docs.scace.io/api/b2BSchedules.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/production/b2b-schedules` | `sdk.b2BSchedules.listSchedules` | organization |
| GET | `/api/v1/production/b2b-schedules/runs` | `sdk.b2BSchedules.listRuns` | organization |
| GET | `/api/v1/production/b2b-schedules/:id` | `sdk.b2BSchedules.getSchedule` | organization |
| POST | `/api/v1/production/b2b-schedules` | `sdk.b2BSchedules.createSchedule` | organization |
| PATCH | `/api/v1/production/b2b-schedules/:id` | `sdk.b2BSchedules.updateSchedule` | organization |
| POST | `/api/v1/production/b2b-schedules/:id/status` | `sdk.b2BSchedules.setStatus` | organization |
| POST | `/api/v1/production/b2b-schedules/generate-due` | `sdk.b2BSchedules.generateDue` | organization |
| POST | `/api/v1/production/b2b-schedules/:id/run-now` | `sdk.b2BSchedules.runNow` | organization |
| POST | `/api/v1/production/b2b-schedules/runs/:runId/retry` | `sdk.b2BSchedules.retryRun` | organization |

## GET /api/v1/production/b2b-schedules

### List Schedules

- SDK Method: `sdk.b2BSchedules.listSchedules`
- Auth Mode: `organization`
- Required Permissions: `production:[view]`
- Billing Feature: `production`
- Controller: `B2BSchedulesController` (`apps/api/src/production/b2b-schedules.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `string` | no | - |
| `customerId` | `string` | no | - |
| `locationId` | `string` | no | - |

#### Response Type

```ts
(({ customer: { code: string; companyName: null | string; id: string; name: string; }; lines: ({ bom: JsonValue; item: { defaultPriceCents: JsonValue; id: JsonValue; name: JsonValue; sku: JsonValue; unitOfMeasure: JsonValue; }; unit: JsonValue; } & ({ id: string; scheduleId: string; itemId: string; bomId: JsonValue; unitId: JsonValue; conversionFactorDecimal: JsonValue; quantityDecimal: string | number; baseQuantityDecimal: string | number; unitPriceCentsOverride: JsonValue; notes: JsonValue; sortOrder: number; createdAt: string; updatedAt: string; }))[]; location: { code: string; id: strin...
```

#### TypeScript SDK Example

```ts
const result = await sdk.b2BSchedules.listSchedules({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/b2b-schedules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/b2b-schedules/runs

### List Runs

- SDK Method: `sdk.b2BSchedules.listRuns`
- Auth Mode: `organization`
- Required Permissions: `production:[view]`
- Billing Feature: `production`
- Controller: `B2BSchedulesController` (`apps/api/src/production/b2b-schedules.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `scheduleId` | `string` | no | - |
| `status` | `string` | no | - |
| `limit` | `string` | no | - |

#### Response Type

```ts
(({ order: null | { id: string; orderNumber: string; planningStatus: "AWAITING_RESTOCK" | "CANCELLED" | "IN_PRODUCTION" | "PENDING_REVIEW" | "READY" | "SCHEDULED" | "UNPLANNED"; status: "CANCELLED" | "COMPLETED" | "CONFIRMED" | "DRAFT" | "FULFILLED" | "PARTIALLY_FULFILLED"; }; productionBatch: null | { batchNumber: string; id: string; plannedOutputQtyDecimal: null | string | number; status: "CANCELLED" | "CLOSED" | "COMPLETED" | "IN_PROGRESS" | "PLANNED" | "QC_HOLD" | "RELEASED"; }; schedule: { code: string; customer: { companyName: null | string; id: string; name: string; }; id: string; lo...
```

#### TypeScript SDK Example

```ts
const result = await sdk.b2BSchedules.listRuns({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/b2b-schedules/runs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/b2b-schedules/:id

### Get Schedule

- SDK Method: `sdk.b2BSchedules.getSchedule`
- Auth Mode: `organization`
- Required Permissions: `production:[view]`
- Billing Feature: `production`
- Controller: `B2BSchedulesController` (`apps/api/src/production/b2b-schedules.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `workflowProfileId` | `string` | yes | nullable |
| `status` | `"ACTIVE" \| "ENDED" \| "PAUSED"` | yes | enum: ACTIVE, ENDED, PAUSED |
| `daysOfWeek` | `number[]` | yes | - |
| `intervalWeeks` | `number` | yes | - |
| `timezone` | `string` | yes | - |
| `cutoffTime` | `string` | yes | - |
| `targetReadyTime` | `string` | yes | - |
| `leadHours` | `number` | yes | - |
| `autoCreateBatches` | `boolean` | yes | - |
| `autoRetryOnRestock` | `boolean` | yes | - |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | yes | enum: HIGH, LOW, NORMAL, URGENT |
| `startsOn` | `string` | yes | - |
| `endsOn` | `string` | yes | nullable |
| `nextRunDate` | `string` | yes | nullable |
| `lastGeneratedAt` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `readiness` | `{ ready: boolean; shortages: ({ itemId: string; sku: string; name: string; locationId: string; locationCode: string; unitId: null \| strin...` | yes | - |
| `readiness.ready` | `boolean` | yes | - |
| `readiness.shortages` | `({ itemId: string; sku: string; name: string; locationId: string; locationCode: string; unitId: null \| string; unitSymbol: string; baseUn...` | yes | - |
| `readiness.shortages.itemId` | `string` | yes | - |
| `readiness.shortages.sku` | `string` | yes | - |
| `readiness.shortages.name` | `string` | yes | - |
| `readiness.shortages.locationId` | `string` | yes | - |
| `readiness.shortages.locationCode` | `string` | yes | - |
| `readiness.shortages.unitId` | `string` | yes | nullable |
| `readiness.shortages.unitSymbol` | `string` | yes | - |
| `readiness.shortages.baseUnitSymbol` | `string` | yes | - |
| `readiness.shortages.conversionFactorDecimal` | `string` | yes | - |
| `readiness.shortages.requiredQtyDecimal` | `string` | yes | - |
| `readiness.shortages.requiredBaseQtyDecimal` | `string` | yes | - |
| `readiness.shortages.scrapAllowanceBaseQtyDecimal` | `string` | yes | - |
| `readiness.shortages.availableBaseQtyDecimal` | `string` | yes | - |
| `readiness.shortages.shortageBaseQtyDecimal` | `string` | yes | - |
| `readiness.shortages.shortageQtyDecimal` | `string` | yes | - |
| `readiness.shortages.bomLineId` | `string` | yes | nullable |
| `readiness.shortages.allowNegativeStock` | `boolean` | yes | - |
| `readiness.shortages.trackInventory` | `boolean` | yes | - |
| `readiness.lines` | `({ lineId: string; itemId: string; sku: string; name: string; ready: boolean; bomId: null; shortages: never[]; } \| { ready: boolean; loca...` | yes | - |
| `readiness.lines.lineId` | `string` | yes | - |
| `readiness.lines.itemId` | `string` | yes | - |
| `readiness.lines.sku` | `string` | yes | - |
| `readiness.lines.name` | `string` | yes | - |
| `readiness.lines.ready` | `boolean` | yes | - |
| `readiness.lines.bomId` | `null` | yes | nullable |
| `readiness.lines.shortages` | `never[]` | yes | - |
| `readiness.lines.} \| { ready` | `boolean` | yes | - |
| `readiness.lines.locationId` | `string` | yes | - |
| `readiness.lines.locationCode` | `string` | yes | - |
| `readiness.lines.bomId` | `string` | yes | nullable |
| `readiness.lines.plannedOutputQtyDecimal` | `string` | yes | - |
| `readiness.lines.scaleFactorDecimal` | `string` | yes | - |
| `readiness.lines.shortages` | `{ itemId: JsonValue; sku: JsonValue; name: JsonValue; locationId: JsonValue; locationCode: JsonValue; unitId: JsonValue; unitSymbol: Json...` | yes | - |
| `readiness.lines.shortages.itemId` | `JsonValue` | yes | - |
| `readiness.lines.shortages.sku` | `JsonValue` | yes | - |
| `readiness.lines.shortages.name` | `JsonValue` | yes | - |
| `readiness.lines.shortages.locationId` | `JsonValue` | yes | - |
| `readiness.lines.shortages.locationCode` | `JsonValue` | yes | - |
| `readiness.lines.shortages.unitId` | `JsonValue` | yes | - |
| `readiness.lines.shortages.unitSymbol` | `JsonValue` | yes | - |
| `readiness.lines.shortages.baseUnitSymbol` | `JsonValue` | yes | - |
| `readiness.lines.shortages.conversionFactorDecimal` | `JsonValue` | yes | - |
| `readiness.lines.shortages.requiredQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.shortages.requiredBaseQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.shortages.scrapAllowanceBaseQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.shortages.availableBaseQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.shortages.shortageBaseQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.shortages.shortageQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.shortages.bomLineId` | `JsonValue` | yes | - |
| `readiness.lines.shortages.allowNegativeStock` | `JsonValue` | yes | - |
| `readiness.lines.shortages.trackInventory` | `JsonValue` | yes | - |
| `readiness.lines.items` | `{ bomLineId: JsonValue; itemId: JsonValue; sku: JsonValue; name: JsonValue; unitId: JsonValue; unitSymbol: JsonValue; baseUnitSymbol: Jso...` | yes | - |
| `readiness.lines.items.bomLineId` | `JsonValue` | yes | - |
| `readiness.lines.items.itemId` | `JsonValue` | yes | - |
| `readiness.lines.items.sku` | `JsonValue` | yes | - |
| `readiness.lines.items.name` | `JsonValue` | yes | - |
| `readiness.lines.items.unitId` | `JsonValue` | yes | - |
| `readiness.lines.items.unitSymbol` | `JsonValue` | yes | - |
| `readiness.lines.items.baseUnitSymbol` | `JsonValue` | yes | - |
| `readiness.lines.items.conversionFactorDecimal` | `JsonValue` | yes | - |
| `readiness.lines.items.netRequiredBaseQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.items.scrapAllowanceBaseQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.items.grossRequiredBaseQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.items.availableBaseQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.items.shortageBaseQtyDecimal` | `JsonValue` | yes | - |
| `readiness.lines.items.sufficient` | `JsonValue` | yes | - |
| `readiness.lines.items.trackInventory` | `JsonValue` | yes | - |
| `readiness.lines.items.allowNegativeStock` | `JsonValue` | yes | - |
| `readiness.lines.items.issueMethod` | `JsonValue` | yes | - |
| `readiness.lines.items.operationSequence` | `JsonValue` | yes | - |
| `readiness.lines.lineId` | `string` | yes | - |
| `readiness.lines.itemId` | `string` | yes | - |
| `readiness.lines.sku` | `string` | yes | - |
| `readiness.lines.name` | `string` | yes | - |
| `customer` | `{ code: string; companyName: null \| string; id: string; name: string; }` | yes | - |
| `customer.code` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.id` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `lines` | `(({ bom: null \| { code: string; id: string; name: string; status: JsonValue; version: number; yieldQty: number; }; item: { defaultPriceCe...` | yes | - |
| `location` | `{ code: string; id: string; name: string; }` | yes | - |
| `location.code` | `string` | yes | - |
| `location.id` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `runs` | `(({ order: null \| { id: string; orderNumber: string; planningStatus: JsonValue; status: JsonValue; }; productionBatch: null \| { batchNumb...` | yes | - |
| `workflowProfile` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `workflowProfile.code` | `string` | yes | - |
| `workflowProfile.id` | `string` | yes | - |
| `workflowProfile.name` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.b2BSchedules.getSchedule("id");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/b2b-schedules/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/b2b-schedules

### Create Schedule

- SDK Method: `sdk.b2BSchedules.createSchedule`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `B2BSchedulesController` (`apps/api/src/production/b2b-schedules.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `workflowProfileId` | `string` | no | nullable |
| `daysOfWeek` | `number[]` | yes | - |
| `intervalWeeks` | `number` | no | - |
| `timezone` | `string` | no | - |
| `cutoffTime` | `string` | no | - |
| `targetReadyTime` | `string` | no | - |
| `leadHours` | `number` | no | - |
| `autoCreateBatches` | `boolean` | no | - |
| `autoRetryOnRestock` | `boolean` | no | - |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `startsOn` | `string` | no | nullable |
| `endsOn` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; bomId?: null \| string; unitId?: null \| string; quantityDecimal: string \| number; unitPriceCentsOverride?: null \| numbe...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.bomId` | `string` | no | nullable |
| `lines.unitId` | `string` | no | nullable |
| `lines.quantityDecimal` | `string \| number` | yes | - |
| `lines.unitPriceCentsOverride` | `number` | no | nullable |
| `lines.notes` | `string` | no | nullable |
| `lines.sortOrder` | `number` | no | - |

#### Response Type

```ts
({ customer: { code: string; companyName: null | string; id: string; name: string; }; lines: (({ bom: null | { code: JsonValue; id: JsonValue; name: JsonValue; status: JsonValue; version: JsonValue; yieldQty: JsonValue; }; item: { defaultPriceCents: never; id: string; name: string; sku: string; unitOfMeasure: string; }; unit: null | { code: JsonValue; id: JsonValue; name: JsonValue; symbol: JsonValue; }; }) & ({ id: string; scheduleId: string; itemId: string; bomId: null | string; unitId: null | string; conversionFactorDecimal: null | string | number; quantityDecimal: string | number; baseQ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.b2BSchedules.createSchedule({
  "code": "string",
  "name": "Acme Operations",
  "customerId": "customer_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "workflowProfileId": "workflowprofile_01J9XYZ",
  "daysOfWeek": [
    7
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/b2b-schedules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "customerId": "customer_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "workflowProfileId": "workflowprofile_01J9XYZ",
  "daysOfWeek": [
    7
  ]
}'
```

## PATCH /api/v1/production/b2b-schedules/:id

### Update Schedule

- SDK Method: `sdk.b2BSchedules.updateSchedule`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `B2BSchedulesController` (`apps/api/src/production/b2b-schedules.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `locationId` | `string` | no | - |
| `workflowProfileId` | `string` | no | nullable |
| `status` | `"ACTIVE" \| "ENDED" \| "PAUSED"` | no | enum: ACTIVE, ENDED, PAUSED |
| `daysOfWeek` | `number[]` | no | - |
| `intervalWeeks` | `number` | no | - |
| `timezone` | `string` | no | - |
| `cutoffTime` | `string` | no | - |
| `targetReadyTime` | `string` | no | - |
| `leadHours` | `number` | no | - |
| `autoCreateBatches` | `boolean` | no | - |
| `autoRetryOnRestock` | `boolean` | no | - |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `endsOn` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; bomId?: null \| string; unitId?: null \| string; quantityDecimal: string \| number; unitPriceCentsOverride?: null \| numbe...` | no | - |
| `lines.itemId` | `string` | yes | - |
| `lines.bomId` | `string` | no | nullable |
| `lines.unitId` | `string` | no | nullable |
| `lines.quantityDecimal` | `string \| number` | yes | - |
| `lines.unitPriceCentsOverride` | `number` | no | nullable |
| `lines.notes` | `string` | no | nullable |
| `lines.sortOrder` | `number` | no | - |

#### Response Type

```ts
({ customer: { code: string; companyName: null | string; id: string; name: string; }; lines: (({ bom: null | { code: JsonValue; id: JsonValue; name: JsonValue; status: JsonValue; version: JsonValue; yieldQty: JsonValue; }; item: { defaultPriceCents: never; id: string; name: string; sku: string; unitOfMeasure: string; }; unit: null | { code: JsonValue; id: JsonValue; name: JsonValue; symbol: JsonValue; }; }) & ({ id: string; scheduleId: string; itemId: string; bomId: null | string; unitId: null | string; conversionFactorDecimal: null | string | number; quantityDecimal: string | number; baseQ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.b2BSchedules.updateSchedule("id", {
  "name": "Acme Operations",
  "locationId": "location_01J9XYZ",
  "workflowProfileId": "workflowprofile_01J9XYZ",
  "status": "ACTIVE",
  "daysOfWeek": [
    7
  ]
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/production/b2b-schedules/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "locationId": "location_01J9XYZ",
  "workflowProfileId": "workflowprofile_01J9XYZ",
  "status": "ACTIVE",
  "daysOfWeek": [
    7
  ]
}'
```

## POST /api/v1/production/b2b-schedules/:id/status

### Set Status

- SDK Method: `sdk.b2BSchedules.setStatus`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `B2BSchedulesController` (`apps/api/src/production/b2b-schedules.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "ENDED" \| "PAUSED"` | yes | enum: ACTIVE, ENDED, PAUSED |

#### Response Type

```ts
({ customer: { code: string; companyName: null | string; id: string; name: string; }; lines: (({ bom: null | { code: JsonValue; id: JsonValue; name: JsonValue; status: JsonValue; version: JsonValue; yieldQty: JsonValue; }; item: { defaultPriceCents: never; id: string; name: string; sku: string; unitOfMeasure: string; }; unit: null | { code: JsonValue; id: JsonValue; name: JsonValue; symbol: JsonValue; }; }) & ({ id: string; scheduleId: string; itemId: string; bomId: null | string; unitId: null | string; conversionFactorDecimal: null | string | number; quantityDecimal: string | number; baseQ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.b2BSchedules.setStatus("id", {
  "status": "ACTIVE"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/b2b-schedules/{id}/status" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ACTIVE"
}'
```

## POST /api/v1/production/b2b-schedules/generate-due

### Generate Due

- SDK Method: `sdk.b2BSchedules.generateDue`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `B2BSchedulesController` (`apps/api/src/production/b2b-schedules.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `scheduledForDate` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `evaluated` | `number` | yes | - |
| `generated` | `number` | yes | - |
| `blockedShortage` | `number` | yes | - |
| `skipped` | `number` | yes | - |
| `results` | `({ run: { id: string; organizationId: string; scheduleId: string; scheduledForDate: string; status: "BLOCKED_SHORTAGE" \| "COMPLETED" \| "F...` | yes | - |
| `results.run` | `{ id: string; organizationId: string; scheduleId: string; scheduledForDate: string; status: "BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \|...` | yes | - |
| `results.run.id` | `string` | yes | - |
| `results.run.organizationId` | `string` | yes | - |
| `results.run.scheduleId` | `string` | yes | - |
| `results.run.scheduledForDate` | `string` | yes | - |
| `results.run.status` | `"BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \| "GENERATED" \| "SKIPPED"` | yes | enum: BLOCKED_SHORTAGE, COMPLETED, FAILED, GENERATED, SKIPPED |
| `results.run.orderId` | `string` | yes | nullable |
| `results.run.productionBatchId` | `string` | yes | nullable |
| `results.run.shortageSnapshot` | `JsonValue` | yes | - |
| `results.run.errorMessage` | `string` | yes | nullable |
| `results.run.attemptCount` | `number` | yes | - |
| `results.run.triggeredByUserId` | `string` | yes | nullable |
| `results.run.lastAttemptAt` | `string` | yes | - |
| `results.run.completedAt` | `string` | yes | nullable |
| `results.run.createdAt` | `string` | yes | - |
| `results.run.updatedAt` | `string` | yes | - |
| `results.skipped` | `boolean` | yes | - |
| `results.blocked` | `undefined` | no | - |
| `results.shortages` | `undefined` | no | - |
| `results.scheduleId` | `string` | yes | - |
| `results.code` | `string` | yes | - |
| `results.scheduledForDate` | `string` | yes | - |
| `results.} \| { run` | `{ id: string; organizationId: string; scheduleId: string; scheduledForDate: string; status: "BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \|...` | yes | - |
| `results.} \| { run.id` | `string` | yes | - |
| `results.} \| { run.organizationId` | `string` | yes | - |
| `results.} \| { run.scheduleId` | `string` | yes | - |
| `results.} \| { run.scheduledForDate` | `string` | yes | - |
| `results.} \| { run.status` | `"BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \| "GENERATED" \| "SKIPPED"` | yes | enum: BLOCKED_SHORTAGE, COMPLETED, FAILED, GENERATED, SKIPPED |
| `results.} \| { run.orderId` | `string` | yes | nullable |
| `results.} \| { run.productionBatchId` | `string` | yes | nullable |
| `results.} \| { run.shortageSnapshot` | `JsonValue` | yes | - |
| `results.} \| { run.errorMessage` | `string` | yes | nullable |
| `results.} \| { run.attemptCount` | `number` | yes | - |
| `results.} \| { run.triggeredByUserId` | `string` | yes | nullable |
| `results.} \| { run.lastAttemptAt` | `string` | yes | - |
| `results.} \| { run.completedAt` | `string` | yes | nullable |
| `results.} \| { run.createdAt` | `string` | yes | - |
| `results.} \| { run.updatedAt` | `string` | yes | - |
| `results.skipped` | `boolean` | yes | - |
| `results.blocked` | `boolean` | yes | - |
| `results.shortages` | `{ itemId: string; sku: string; name: string; locationId: string; locationCode: string; unitId: JsonValue; unitSymbol: string; baseUnitSym...` | yes | - |
| `results.shortages.itemId` | `string` | yes | - |
| `results.shortages.sku` | `string` | yes | - |
| `results.shortages.name` | `string` | yes | - |
| `results.shortages.locationId` | `string` | yes | - |
| `results.shortages.locationCode` | `string` | yes | - |
| `results.shortages.unitId` | `JsonValue` | yes | - |
| `results.shortages.unitSymbol` | `string` | yes | - |
| `results.shortages.baseUnitSymbol` | `string` | yes | - |
| `results.shortages.conversionFactorDecimal` | `string` | yes | - |
| `results.shortages.requiredQtyDecimal` | `string` | yes | - |
| `results.shortages.requiredBaseQtyDecimal` | `string` | yes | - |
| `results.shortages.scrapAllowanceBaseQtyDecimal` | `string` | yes | - |
| `results.shortages.availableBaseQtyDecimal` | `string` | yes | - |
| `results.shortages.shortageBaseQtyDecimal` | `string` | yes | - |
| `results.shortages.shortageQtyDecimal` | `string` | yes | - |
| `results.shortages.bomLineId` | `JsonValue` | yes | - |
| `results.shortages.allowNegativeStock` | `boolean` | yes | - |
| `results.shortages.trackInventory` | `boolean` | yes | - |
| `results.scheduleId` | `string` | yes | - |
| `results.code` | `string` | yes | - |
| `results.scheduledForDate` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.b2BSchedules.generateDue({
  "scheduledForDate": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/b2b-schedules/generate-due" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "scheduledForDate": "2026-12-31T00:00:00.000Z"
}'
```

## POST /api/v1/production/b2b-schedules/:id/run-now

### Run Now

- SDK Method: `sdk.b2BSchedules.runNow`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `B2BSchedulesController` (`apps/api/src/production/b2b-schedules.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `scheduledForDate` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `run` | `{ id: string; organizationId: string; scheduleId: string; scheduledForDate: string; status: "BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \|...` | yes | - |
| `run.id` | `string` | yes | - |
| `run.organizationId` | `string` | yes | - |
| `run.scheduleId` | `string` | yes | - |
| `run.scheduledForDate` | `string` | yes | - |
| `run.status` | `"BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \| "GENERATED" \| "SKIPPED"` | yes | enum: BLOCKED_SHORTAGE, COMPLETED, FAILED, GENERATED, SKIPPED |
| `run.orderId` | `string` | yes | nullable |
| `run.productionBatchId` | `string` | yes | nullable |
| `run.shortageSnapshot` | `JsonValue` | yes | - |
| `run.errorMessage` | `string` | yes | nullable |
| `run.attemptCount` | `number` | yes | - |
| `run.triggeredByUserId` | `string` | yes | nullable |
| `run.lastAttemptAt` | `string` | yes | - |
| `run.completedAt` | `string` | yes | nullable |
| `run.createdAt` | `string` | yes | - |
| `run.updatedAt` | `string` | yes | - |
| `skipped` | `boolean` | yes | - |
| `blocked` | `undefined` | no | - |
| `shortages` | `undefined` | no | - |
| `} \| { run` | `{ id: string; organizationId: string; scheduleId: string; scheduledForDate: string; status: "BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \|...` | yes | - |
| `} \| { run.id` | `string` | yes | - |
| `} \| { run.organizationId` | `string` | yes | - |
| `} \| { run.scheduleId` | `string` | yes | - |
| `} \| { run.scheduledForDate` | `string` | yes | - |
| `} \| { run.status` | `"BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \| "GENERATED" \| "SKIPPED"` | yes | enum: BLOCKED_SHORTAGE, COMPLETED, FAILED, GENERATED, SKIPPED |
| `} \| { run.orderId` | `string` | yes | nullable |
| `} \| { run.productionBatchId` | `string` | yes | nullable |
| `} \| { run.shortageSnapshot` | `JsonValue` | yes | - |
| `} \| { run.errorMessage` | `string` | yes | nullable |
| `} \| { run.attemptCount` | `number` | yes | - |
| `} \| { run.triggeredByUserId` | `string` | yes | nullable |
| `} \| { run.lastAttemptAt` | `string` | yes | - |
| `} \| { run.completedAt` | `string` | yes | nullable |
| `} \| { run.createdAt` | `string` | yes | - |
| `} \| { run.updatedAt` | `string` | yes | - |
| `skipped` | `boolean` | yes | - |
| `blocked` | `boolean` | yes | - |
| `shortages` | `({ itemId: string; sku: string; name: string; locationId: string; locationCode: string; unitId: null \| string; unitSymbol: string; baseUn...` | yes | - |
| `shortages.itemId` | `string` | yes | - |
| `shortages.sku` | `string` | yes | - |
| `shortages.name` | `string` | yes | - |
| `shortages.locationId` | `string` | yes | - |
| `shortages.locationCode` | `string` | yes | - |
| `shortages.unitId` | `string` | yes | nullable |
| `shortages.unitSymbol` | `string` | yes | - |
| `shortages.baseUnitSymbol` | `string` | yes | - |
| `shortages.conversionFactorDecimal` | `string` | yes | - |
| `shortages.requiredQtyDecimal` | `string` | yes | - |
| `shortages.requiredBaseQtyDecimal` | `string` | yes | - |
| `shortages.scrapAllowanceBaseQtyDecimal` | `string` | yes | - |
| `shortages.availableBaseQtyDecimal` | `string` | yes | - |
| `shortages.shortageBaseQtyDecimal` | `string` | yes | - |
| `shortages.shortageQtyDecimal` | `string` | yes | - |
| `shortages.bomLineId` | `string` | yes | nullable |
| `shortages.allowNegativeStock` | `boolean` | yes | - |
| `shortages.trackInventory` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.b2BSchedules.runNow("id", {
  "scheduledForDate": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/b2b-schedules/{id}/run-now" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "scheduledForDate": "2026-12-31T00:00:00.000Z"
}'
```

## POST /api/v1/production/b2b-schedules/runs/:runId/retry

### Retry Run

- SDK Method: `sdk.b2BSchedules.retryRun`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `B2BSchedulesController` (`apps/api/src/production/b2b-schedules.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `run` | `{ id: string; organizationId: string; scheduleId: string; scheduledForDate: string; status: "BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \|...` | yes | - |
| `run.id` | `string` | yes | - |
| `run.organizationId` | `string` | yes | - |
| `run.scheduleId` | `string` | yes | - |
| `run.scheduledForDate` | `string` | yes | - |
| `run.status` | `"BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \| "GENERATED" \| "SKIPPED"` | yes | enum: BLOCKED_SHORTAGE, COMPLETED, FAILED, GENERATED, SKIPPED |
| `run.orderId` | `string` | yes | nullable |
| `run.productionBatchId` | `string` | yes | nullable |
| `run.shortageSnapshot` | `JsonValue` | yes | - |
| `run.errorMessage` | `string` | yes | nullable |
| `run.attemptCount` | `number` | yes | - |
| `run.triggeredByUserId` | `string` | yes | nullable |
| `run.lastAttemptAt` | `string` | yes | - |
| `run.completedAt` | `string` | yes | nullable |
| `run.createdAt` | `string` | yes | - |
| `run.updatedAt` | `string` | yes | - |
| `skipped` | `boolean` | yes | - |
| `blocked` | `undefined` | no | - |
| `shortages` | `undefined` | no | - |
| `} \| { run` | `{ id: string; organizationId: string; scheduleId: string; scheduledForDate: string; status: "BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \|...` | yes | - |
| `} \| { run.id` | `string` | yes | - |
| `} \| { run.organizationId` | `string` | yes | - |
| `} \| { run.scheduleId` | `string` | yes | - |
| `} \| { run.scheduledForDate` | `string` | yes | - |
| `} \| { run.status` | `"BLOCKED_SHORTAGE" \| "COMPLETED" \| "FAILED" \| "GENERATED" \| "SKIPPED"` | yes | enum: BLOCKED_SHORTAGE, COMPLETED, FAILED, GENERATED, SKIPPED |
| `} \| { run.orderId` | `string` | yes | nullable |
| `} \| { run.productionBatchId` | `string` | yes | nullable |
| `} \| { run.shortageSnapshot` | `JsonValue` | yes | - |
| `} \| { run.errorMessage` | `string` | yes | nullable |
| `} \| { run.attemptCount` | `number` | yes | - |
| `} \| { run.triggeredByUserId` | `string` | yes | nullable |
| `} \| { run.lastAttemptAt` | `string` | yes | - |
| `} \| { run.completedAt` | `string` | yes | nullable |
| `} \| { run.createdAt` | `string` | yes | - |
| `} \| { run.updatedAt` | `string` | yes | - |
| `skipped` | `boolean` | yes | - |
| `blocked` | `boolean` | yes | - |
| `shortages` | `({ itemId: string; sku: string; name: string; locationId: string; locationCode: string; unitId: null \| string; unitSymbol: string; baseUn...` | yes | - |
| `shortages.itemId` | `string` | yes | - |
| `shortages.sku` | `string` | yes | - |
| `shortages.name` | `string` | yes | - |
| `shortages.locationId` | `string` | yes | - |
| `shortages.locationCode` | `string` | yes | - |
| `shortages.unitId` | `string` | yes | nullable |
| `shortages.unitSymbol` | `string` | yes | - |
| `shortages.baseUnitSymbol` | `string` | yes | - |
| `shortages.conversionFactorDecimal` | `string` | yes | - |
| `shortages.requiredQtyDecimal` | `string` | yes | - |
| `shortages.requiredBaseQtyDecimal` | `string` | yes | - |
| `shortages.scrapAllowanceBaseQtyDecimal` | `string` | yes | - |
| `shortages.availableBaseQtyDecimal` | `string` | yes | - |
| `shortages.shortageBaseQtyDecimal` | `string` | yes | - |
| `shortages.shortageQtyDecimal` | `string` | yes | - |
| `shortages.bomLineId` | `string` | yes | nullable |
| `shortages.allowNegativeStock` | `boolean` | yes | - |
| `shortages.trackInventory` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.b2BSchedules.retryRun("runId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/b2b-schedules/runs/{runId}/retry" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
