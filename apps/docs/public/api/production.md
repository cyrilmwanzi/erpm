# Production Batches API Reference

> Scace REST API namespace `sdk.production` (Supply Chain & Production) — 38 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.production`
- HTML URL: https://docs.scace.io/api/production
- Markdown URL: https://docs.scace.io/api/production.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/production/schedule` | `sdk.production.getScheduleOverview` | organization |
| GET | `/api/v1/production/work-centers/:workCenterId/dispatch-queue` | `sdk.production.getWorkCenterDispatchQueue` | organization |
| POST | `/api/v1/production/batches/:batchId/schedule` | `sdk.production.scheduleBatch` | organization |
| GET | `/api/v1/production/batches/:batchId/operations` | `sdk.production.listOperations` | organization |
| GET | `/api/v1/production/batches/:batchId/operations/:operationId` | `sdk.production.getOperation` | organization |
| POST | `/api/v1/production/batches/:batchId/operations/:operationId/start` | `sdk.production.startOperation` | organization |
| POST | `/api/v1/production/batches/:batchId/operations/:operationId/pause` | `sdk.production.pauseOperation` | organization |
| POST | `/api/v1/production/batches/:batchId/operations/:operationId/time-logs` | `sdk.production.logTime` | organization |
| POST | `/api/v1/production/batches/:batchId/operations/:operationId/complete` | `sdk.production.completeOperation` | organization |
| GET | `/api/v1/production/batches/:batchId/operations/:operationId/files` | `sdk.production.listOperationFiles` | organization |
| POST | `/api/v1/production/batches/:batchId/operations/:operationId/files` | `sdk.production.addOperationFile` | organization |
| DELETE | `/api/v1/production/batches/:batchId/operations/:operationId/files/:attachmentId` | `sdk.production.removeOperationFile` | organization |
| POST | `/api/v1/production/batches/:batchId/qc-checkpoints` | `sdk.production.createQcCheckpoint` | organization |
| POST | `/api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/inspect` | `sdk.production.inspectQcCheckpoint` | organization |
| GET | `/api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/files` | `sdk.production.listQcCheckpointFiles` | organization |
| POST | `/api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/files` | `sdk.production.addQcCheckpointFile` | organization |
| DELETE | `/api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/files/:attachmentId` | `sdk.production.removeQcCheckpointFile` | organization |
| POST | `/api/v1/production/batches/:batchId/qc-release` | `sdk.production.qcReleaseBatch` | organization |
| GET | `/api/v1/production/batches/:batchId/costing` | `sdk.production.getBatchCosting` | organization |
| POST | `/api/v1/production/batches/:batchId/cost-entries` | `sdk.production.addCostEntry` | organization |
| POST | `/api/v1/production/batches/:batchId/close` | `sdk.production.closeBatch` | organization |
| GET | `/api/v1/production/batches/:batchId/batch-record` | `sdk.production.getElectronicBatchRecord` | organization |
| POST | `/api/v1/production/batches/check-availability` | `sdk.production.checkAvailability` | organization |
| POST | `/api/v1/production/batches` | `sdk.production.createBatch` | organization |
| GET | `/api/v1/production/batches` | `sdk.production.listBatches` | organization |
| GET | `/api/v1/production/batches/:batchId` | `sdk.production.getBatch` | organization |
| POST | `/api/v1/production/batches/:batchId/release` | `sdk.production.releaseBatch` | organization |
| POST | `/api/v1/production/batches/:batchId/start` | `sdk.production.startBatch` | organization |
| POST | `/api/v1/production/batches/:batchId/suggest-lots` | `sdk.production.suggestLotsForBatch` | organization |
| POST | `/api/v1/production/batches/:batchId/consume` | `sdk.production.consumeMaterials` | organization |
| POST | `/api/v1/production/batches/:batchId/complete` | `sdk.production.completeBatch` | organization |
| POST | `/api/v1/production/batches/:batchId/cancel` | `sdk.production.cancelBatch` | organization |
| GET | `/api/v1/production/batches/:batchId/traceability` | `sdk.production.getBatchTraceability` | organization |
| GET | `/api/v1/production/batches/:batchId/files` | `sdk.production.listBatchFiles` | organization |
| POST | `/api/v1/production/batches/:batchId/files` | `sdk.production.addBatchFile` | organization |
| DELETE | `/api/v1/production/batches/:batchId/files/:attachmentId` | `sdk.production.removeBatchFile` | organization |
| POST | `/api/v1/production/batches/:batchId/customize-workflow` | `sdk.production.customizeBatchWorkflow` | organization |
| GET | `/api/v1/production/batches/:batchId/workflow-preview` | `sdk.production.previewBatchWorkflow` | organization |

## GET /api/v1/production/schedule

### Get Schedule Overview

- SDK Method: `sdk.production.getScheduleOverview`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `locationId` | `string` | no | - |
| `workCenterId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `window` | `{ from: string; to: string; }` | yes | - |
| `window.from` | `string` | yes | - |
| `window.to` | `string` | yes | - |
| `summary` | `{ workCenterCount: number; operationCount: number; unassignedOperationCount: number; scheduledOperationMinutes: number; shiftCount: numbe...` | yes | - |
| `summary.workCenterCount` | `number` | yes | - |
| `summary.operationCount` | `number` | yes | - |
| `summary.unassignedOperationCount` | `number` | yes | - |
| `summary.scheduledOperationMinutes` | `number` | yes | - |
| `summary.shiftCount` | `number` | yes | - |
| `summary.shiftStaffMinutes` | `number` | yes | - |
| `workCenters` | `{ code: string; dailyCapacityMinutes: number; id: string; name: string; }[]` | yes | - |
| `workCenters.code` | `string` | yes | - |
| `workCenters.dailyCapacityMinutes` | `number` | yes | - |
| `workCenters.id` | `string` | yes | - |
| `workCenters.name` | `string` | yes | - |
| `operations` | `(({ assignedStaff: null \| { displayName: string; employeeCode: JsonValue; id: string; }; productionBatch: { batchNumber: string; id: stri...` | yes | - |
| `shifts` | `never[] \| (({ staff: null \| { displayName: JsonValue; id: JsonValue; skills: JsonValue; }; workCenter: null \| { code: JsonValue; id: Json...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.getScheduleOverview({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/schedule" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/work-centers/:workCenterId/dispatch-queue

### Get Work Center Dispatch Queue

- SDK Method: `sdk.production.getWorkCenterDispatchQueue`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workCenterId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `statuses` | `string \| ("COMPLETED" \| "IN_PROGRESS" \| "PAUSED" \| "PENDING" \| "QC_PENDING" \| "READY" \| "SKIPPED")[]` | no | - |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workCenter` | `{ location: { code: string; id: string; name: string; }; } & ({ id: string; organizationId: string; locationId: string; code: string; nam...` | yes | - |
| `queueCount` | `number` | yes | - |
| `dailyLoad` | `{ date: string; scheduledMinutes: number; dailyCapacityMinutes: number; utilizationPct: number; }[]` | yes | - |
| `dailyLoad.date` | `string` | yes | - |
| `dailyLoad.scheduledMinutes` | `number` | yes | - |
| `dailyLoad.dailyCapacityMinutes` | `number` | yes | - |
| `dailyLoad.utilizationPct` | `number` | yes | - |
| `queue` | `(({ assignedStaff: null \| { displayName: string; employeeCode: JsonValue; id: string; }; productionBatch: { batchNumber: string; id: stri...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.getWorkCenterDispatchQueue("workCenterId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/work-centers/{workCenterId}/dispatch-queue" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/schedule

### Schedule Batch

- SDK Method: `sdk.production.scheduleBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[schedule]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `startAt` | `string` | no | nullable |
| `respectStaffShifts` | `boolean` | no | - |
| `autoAssignOperators` | `boolean` | no | - |
| `createWorkItems` | `boolean` | no | - |
| `requiredSkills` | `string[]` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `productionBatchId` | `string` | yes | - |
| `batchNumber` | `string` | yes | - |
| `scheduledStartAt` | `string` | yes | nullable |
| `scheduledEndAt` | `string` | yes | nullable |
| `operations` | `(({ assignedStaff: null \| { displayName: string; employeeCode: JsonValue; id: string; }; workCenter: { code: string; id: string; name: st...` | yes | - |
| `staffingSummary` | `{ coveredOperations: number; uncoveredOperations: number; assignedOperators: number; }` | yes | - |
| `staffingSummary.coveredOperations` | `number` | yes | - |
| `staffingSummary.uncoveredOperations` | `number` | yes | - |
| `staffingSummary.assignedOperators` | `number` | yes | - |
| `staffingWarnings` | `{ operationId: string; operationCode: string; workCenterId: string; windowStart: string; windowEnd: string; message: string; }[]` | yes | - |
| `staffingWarnings.operationId` | `string` | yes | - |
| `staffingWarnings.operationCode` | `string` | yes | - |
| `staffingWarnings.workCenterId` | `string` | yes | - |
| `staffingWarnings.windowStart` | `string` | yes | - |
| `staffingWarnings.windowEnd` | `string` | yes | - |
| `staffingWarnings.message` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.scheduleBatch("batchId", {
  "startAt": "2026-12-31T00:00:00.000Z",
  "respectStaffShifts": true,
  "autoAssignOperators": true,
  "createWorkItems": true,
  "requiredSkills": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/schedule" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "startAt": "2026-12-31T00:00:00.000Z",
  "respectStaffShifts": true,
  "autoAssignOperators": true,
  "createWorkItems": true,
  "requiredSkills": [
    "string"
  ]
}'
```

## GET /api/v1/production/batches/:batchId/operations

### List Operations

- SDK Method: `sdk.production.listOperations`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `productionBatchId` | `string` | yes | - |
| `batchNumber` | `string` | yes | - |
| `items` | `(({ assignedStaff: null \| { displayName: string; employeeCode: JsonValue; id: string; }; documentAttachments: ({ storedObject: JsonValue;...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.listOperations("batchId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/operations" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/batches/:batchId/operations/:operationId

### Get Operation

- SDK Method: `sdk.production.getOperation`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `operationId` | `string` |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; }; documentAttachments: ({ storedObject: { createdAt: string; entityId: JsonValue; entityType: JsonValue; id: string; mimeType: string; originalName: string; sizeBytes: number; status: JsonValue; }; } & ({ id: string; organizationId: string; storedObjectId: string; documentType: "BILL_OF_LADING" | "COA" | "INSPECTION_REPORT" | "OTHER" | "PACKING_SLIP" | "POD_PHOTO" | "POD_SIGNATURE" | "QC_PHOTO" | "SAFETY_DATA_SHEET" | "SHIPPING_LABEL" | "SUPPLIER_INVOICE" | "WAYBILL"; caption: null | string; goodsRecei...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.getOperation("batchId", "operationId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/operations/{operationId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/operations/:operationId/start

### Start Operation

- SDK Method: `sdk.production.startOperation`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `operationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `assignedStaffId` | `string` | no | nullable |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; }; documentAttachments: ({ storedObject: { createdAt: string; entityId: JsonValue; entityType: JsonValue; id: string; mimeType: string; originalName: string; sizeBytes: number; status: JsonValue; }; } & ({ id: string; organizationId: string; storedObjectId: string; documentType: "BILL_OF_LADING" | "COA" | "INSPECTION_REPORT" | "OTHER" | "PACKING_SLIP" | "POD_PHOTO" | "POD_SIGNATURE" | "QC_PHOTO" | "SAFETY_DATA_SHEET" | "SHIPPING_LABEL" | "SUPPLIER_INVOICE" | "WAYBILL"; caption: null | string; goodsRecei...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.startOperation("batchId", "operationId", {
  "assignedStaffId": "assignedstaff_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/operations/{operationId}/start" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "assignedStaffId": "assignedstaff_01J9XYZ"
}'
```

## POST /api/v1/production/batches/:batchId/operations/:operationId/pause

### Pause Operation

- SDK Method: `sdk.production.pauseOperation`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `operationId` | `string` |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; }; documentAttachments: ({ storedObject: { createdAt: string; entityId: JsonValue; entityType: JsonValue; id: string; mimeType: string; originalName: string; sizeBytes: number; status: JsonValue; }; } & ({ id: string; organizationId: string; storedObjectId: string; documentType: "BILL_OF_LADING" | "COA" | "INSPECTION_REPORT" | "OTHER" | "PACKING_SLIP" | "POD_PHOTO" | "POD_SIGNATURE" | "QC_PHOTO" | "SAFETY_DATA_SHEET" | "SHIPPING_LABEL" | "SUPPLIER_INVOICE" | "WAYBILL"; caption: null | string; goodsRecei...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.pauseOperation("batchId", "operationId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/operations/{operationId}/pause" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/operations/:operationId/time-logs

### Log Time

- SDK Method: `sdk.production.logTime`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `operationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `timeLogId` | `string` | no | nullable |
| `staffId` | `string` | no | nullable |
| `logType` | `"REWORK" \| "RUN" \| "SETUP"` | no | enum: REWORK, RUN, SETUP |
| `startedAt` | `string` | no | nullable |
| `endedAt` | `string` | no | nullable |
| `durationMinutes` | `number` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `timeLog` | `{ id: string; organizationId: string; productionBatchId: string; productionOperationId: string; workCenterId: null \| string; staffId: nul...` | yes | - |
| `timeLog.id` | `string` | yes | - |
| `timeLog.organizationId` | `string` | yes | - |
| `timeLog.productionBatchId` | `string` | yes | - |
| `timeLog.productionOperationId` | `string` | yes | - |
| `timeLog.workCenterId` | `string` | yes | nullable |
| `timeLog.staffId` | `string` | yes | nullable |
| `timeLog.userId` | `string` | yes | nullable |
| `timeLog.logType` | `string` | yes | - |
| `timeLog.startedAt` | `string` | yes | - |
| `timeLog.endedAt` | `string` | yes | nullable |
| `timeLog.durationMinutes` | `number` | yes | - |
| `timeLog.hourlyLaborRateCents` | `number` | yes | - |
| `timeLog.hourlyMachineRateCents` | `number` | yes | - |
| `timeLog.overheadRateCents` | `number` | yes | - |
| `timeLog.overheadType` | `"FIXED_PER_HOUR" \| "PERCENT_OF_LABOR" \| "PER_UNIT"` | yes | enum: FIXED_PER_HOUR, PERCENT_OF_LABOR, PER_UNIT |
| `timeLog.laborCostCents` | `number` | yes | - |
| `timeLog.machineCostCents` | `number` | yes | - |
| `timeLog.overheadCostCents` | `number` | yes | - |
| `timeLog.notes` | `string` | yes | nullable |
| `timeLog.createdAt` | `string` | yes | - |
| `costing` | `{ productionBatchId: string; batchNumber: string; plannedOutputQty: number; actualOutputQty: number; scrapQty: number; standard: { materi...` | yes | nullable |
| `costing.productionBatchId` | `string` | yes | - |
| `costing.batchNumber` | `string` | yes | - |
| `costing.plannedOutputQty` | `number` | yes | - |
| `costing.actualOutputQty` | `number` | yes | - |
| `costing.scrapQty` | `number` | yes | - |
| `costing.standard` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; totalCostCents: number; unitCos...` | yes | - |
| `costing.standard.materialCostCents` | `number` | yes | - |
| `costing.standard.laborCostCents` | `number` | yes | - |
| `costing.standard.machineCostCents` | `number` | yes | - |
| `costing.standard.overheadCostCents` | `number` | yes | - |
| `costing.standard.totalCostCents` | `number` | yes | - |
| `costing.standard.unitCostCents` | `number` | yes | - |
| `costing.actual` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; scrapCostCents: number; totalCo...` | yes | - |
| `costing.actual.materialCostCents` | `number` | yes | - |
| `costing.actual.laborCostCents` | `number` | yes | - |
| `costing.actual.machineCostCents` | `number` | yes | - |
| `costing.actual.overheadCostCents` | `number` | yes | - |
| `costing.actual.scrapCostCents` | `number` | yes | - |
| `costing.actual.totalCostCents` | `number` | yes | - |
| `costing.actual.unitCostCents` | `number` | yes | - |
| `costing.variance` | `{ materialVarianceCents: number; materialPriceVarianceCents: number; materialUsageVarianceCents: number; laborVarianceCents: number; labo...` | yes | - |
| `costing.variance.materialVarianceCents` | `number` | yes | - |
| `costing.variance.materialPriceVarianceCents` | `number` | yes | - |
| `costing.variance.materialUsageVarianceCents` | `number` | yes | - |
| `costing.variance.laborVarianceCents` | `number` | yes | - |
| `costing.variance.laborRateVarianceCents` | `number` | yes | - |
| `costing.variance.laborEfficiencyVarianceCents` | `number` | yes | - |
| `costing.variance.machineVarianceCents` | `number` | yes | - |
| `costing.variance.overheadVarianceCents` | `number` | yes | - |
| `costing.variance.scrapVarianceCents` | `number` | yes | - |
| `costing.variance.totalVarianceCents` | `number` | yes | - |
| `costing.timeSummary` | `{ plannedMinutes: number; actualMinutes: number; }` | yes | - |
| `costing.timeSummary.plannedMinutes` | `number` | yes | - |
| `costing.timeSummary.actualMinutes` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.logTime("batchId", "operationId", {
  "timeLogId": "timelog_01J9XYZ",
  "staffId": "staff_01J9XYZ",
  "logType": "REWORK",
  "startedAt": "2026-12-31T00:00:00.000Z",
  "endedAt": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/operations/{operationId}/time-logs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "timeLogId": "timelog_01J9XYZ",
  "staffId": "staff_01J9XYZ",
  "logType": "REWORK",
  "startedAt": "2026-12-31T00:00:00.000Z",
  "endedAt": "2026-12-31T00:00:00.000Z"
}'
```

## POST /api/v1/production/batches/:batchId/operations/:operationId/complete

### Complete Operation

- SDK Method: `sdk.production.completeOperation`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `operationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `completedQty` | `number` | no | - |
| `scrapQty` | `number` | no | - |
| `signOffNotes` | `string` | no | nullable |
| `backflushMaterials` | `boolean` | no | - |
| `includeExpired` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `operation` | `({ assignedStaff: null \| { displayName: string; employeeCode: null \| string; id: string; }; documentAttachments: ({ storedObject: { creat...` | yes | - |
| `backflushedConsumptions` | `unknown[]` | yes | - |
| `costing` | `{ productionBatchId: string; batchNumber: string; plannedOutputQty: number; actualOutputQty: number; scrapQty: number; standard: { materi...` | yes | nullable |
| `costing.productionBatchId` | `string` | yes | - |
| `costing.batchNumber` | `string` | yes | - |
| `costing.plannedOutputQty` | `number` | yes | - |
| `costing.actualOutputQty` | `number` | yes | - |
| `costing.scrapQty` | `number` | yes | - |
| `costing.standard` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; totalCostCents: number; unitCos...` | yes | - |
| `costing.standard.materialCostCents` | `number` | yes | - |
| `costing.standard.laborCostCents` | `number` | yes | - |
| `costing.standard.machineCostCents` | `number` | yes | - |
| `costing.standard.overheadCostCents` | `number` | yes | - |
| `costing.standard.totalCostCents` | `number` | yes | - |
| `costing.standard.unitCostCents` | `number` | yes | - |
| `costing.actual` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; scrapCostCents: number; totalCo...` | yes | - |
| `costing.actual.materialCostCents` | `number` | yes | - |
| `costing.actual.laborCostCents` | `number` | yes | - |
| `costing.actual.machineCostCents` | `number` | yes | - |
| `costing.actual.overheadCostCents` | `number` | yes | - |
| `costing.actual.scrapCostCents` | `number` | yes | - |
| `costing.actual.totalCostCents` | `number` | yes | - |
| `costing.actual.unitCostCents` | `number` | yes | - |
| `costing.variance` | `{ materialVarianceCents: number; materialPriceVarianceCents: number; materialUsageVarianceCents: number; laborVarianceCents: number; labo...` | yes | - |
| `costing.variance.materialVarianceCents` | `number` | yes | - |
| `costing.variance.materialPriceVarianceCents` | `number` | yes | - |
| `costing.variance.materialUsageVarianceCents` | `number` | yes | - |
| `costing.variance.laborVarianceCents` | `number` | yes | - |
| `costing.variance.laborRateVarianceCents` | `number` | yes | - |
| `costing.variance.laborEfficiencyVarianceCents` | `number` | yes | - |
| `costing.variance.machineVarianceCents` | `number` | yes | - |
| `costing.variance.overheadVarianceCents` | `number` | yes | - |
| `costing.variance.scrapVarianceCents` | `number` | yes | - |
| `costing.variance.totalVarianceCents` | `number` | yes | - |
| `costing.timeSummary` | `{ plannedMinutes: number; actualMinutes: number; }` | yes | - |
| `costing.timeSummary.plannedMinutes` | `number` | yes | - |
| `costing.timeSummary.actualMinutes` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.completeOperation("batchId", "operationId", {
  "completedQty": 10,
  "scrapQty": 10,
  "signOffNotes": "string",
  "backflushMaterials": true,
  "includeExpired": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/operations/{operationId}/complete" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "completedQty": 10,
  "scrapQty": 10,
  "signOffNotes": "string",
  "backflushMaterials": true,
  "includeExpired": true
}'
```

## GET /api/v1/production/batches/:batchId/operations/:operationId/files

### List Operation Files

- SDK Method: `sdk.production.listOperationFiles`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `operationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `productionBatchId` | `string` | yes | - |
| `productionOperationId` | `string` | yes | - |
| `items` | `(({ storedObject: { createdAt: string; entityId: null \| string; entityType: "CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECE...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.listOperationFiles("batchId", "operationId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/operations/{operationId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/operations/:operationId/files

### Add Operation File

- SDK Method: `sdk.production.addOperationFile`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `operationId` | `string` |

#### Request Body

`unknown`

#### Response Type

```ts
({ storedObject: { createdAt: string; entityId: null | string; entityType: "CUSTOMER" | "DELIVERY_PROOF" | "GOODS_RECEIPT" | "GOODS_RECEIPT_LINE" | "ITEM" | "ORDER" | "ORGANIZATION" | "PAYMENT_RECEIPT" | "PRODUCTION_BATCH" | "PRODUCTION_OPERATION" | "PRODUCTION_QC_CHECKPOINT" | "PURCHASE_ORDER" | "REPORT_RUN" | "SALES_INVOICE" | "STOCK_LOT" | "SUPPLIER" | "THIRD_PARTY_SHIPMENT" | "VENDOR_BILL"; id: string; mimeType: string; originalName: string; sizeBytes: number; status: "DELETED" | "PENDING" | "READY"; }; }) & ({ id: string; organizationId: string; storedObjectId: string; documentType: "B...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.addOperationFile("batchId", "operationId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/operations/{operationId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/production/batches/:batchId/operations/:operationId/files/:attachmentId

### Remove Operation File

- SDK Method: `sdk.production.removeOperationFile`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `operationId` | `string` |
| `attachmentId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.removeOperationFile("batchId", "operationId", "attachmentId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/production/batches/{batchId}/operations/{operationId}/files/{attachmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/qc-checkpoints

### Create Qc Checkpoint

- SDK Method: `sdk.production.createQcCheckpoint`
- Auth Mode: `organization`
- Required Permissions: `production:[qc]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `productionOperationId` | `string` | no | nullable |
| `checkpointType` | `"FINAL_RELEASE" \| "IN_PROCESS"` | no | enum: FINAL_RELEASE, IN_PROCESS |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `checklistTemplate` | `Record<string, unknown>[] \| Record<string, unknown>` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ documentAttachments: ({ storedObject: { createdAt: string; entityId: JsonValue; entityType: JsonValue; id: string; mimeType: string; originalName: string; sizeBytes: number; status: JsonValue; }; } & ({ id: string; organizationId: string; storedObjectId: string; documentType: "BILL_OF_LADING" | "COA" | "INSPECTION_REPORT" | "OTHER" | "PACKING_SLIP" | "POD_PHOTO" | "POD_SIGNATURE" | "QC_PHOTO" | "SAFETY_DATA_SHEET" | "SHIPPING_LABEL" | "SUPPLIER_INVOICE" | "WAYBILL"; caption: null | string; goodsReceiptId: null | string; goodsReceiptLineId: null | string; stockLotId: null | string; produc...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.createQcCheckpoint("batchId", {
  "productionOperationId": "productionoperation_01J9XYZ",
  "checkpointType": "FINAL_RELEASE",
  "code": "string",
  "name": "Acme Operations",
  "checklistTemplate": [
    {}
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/qc-checkpoints" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "productionOperationId": "productionoperation_01J9XYZ",
  "checkpointType": "FINAL_RELEASE",
  "code": "string",
  "name": "Acme Operations",
  "checklistTemplate": [
    {}
  ]
}'
```

## POST /api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/inspect

### Inspect Qc Checkpoint

- SDK Method: `sdk.production.inspectQcCheckpoint`
- Auth Mode: `organization`
- Required Permissions: `production:[qc]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `checkpointId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"FAILED" \| "PASSED" \| "WAIVED"` | yes | enum: FAILED, PASSED, WAIVED |
| `checklistResults` | `Record<string, unknown>[] \| Record<string, unknown>` | no | nullable |
| `disposition` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ documentAttachments: ({ storedObject: { createdAt: string; entityId: JsonValue; entityType: JsonValue; id: string; mimeType: string; originalName: string; sizeBytes: number; status: JsonValue; }; } & ({ id: string; organizationId: string; storedObjectId: string; documentType: "BILL_OF_LADING" | "COA" | "INSPECTION_REPORT" | "OTHER" | "PACKING_SLIP" | "POD_PHOTO" | "POD_SIGNATURE" | "QC_PHOTO" | "SAFETY_DATA_SHEET" | "SHIPPING_LABEL" | "SUPPLIER_INVOICE" | "WAYBILL"; caption: null | string; goodsReceiptId: null | string; goodsReceiptLineId: null | string; stockLotId: null | string; produc...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.inspectQcCheckpoint("batchId", "checkpointId", {
  "status": "FAILED",
  "checklistResults": [
    {}
  ],
  "disposition": "string",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/qc-checkpoints/{checkpointId}/inspect" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "FAILED",
  "checklistResults": [
    {}
  ],
  "disposition": "string",
  "notes": "string"
}'
```

## GET /api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/files

### List Qc Checkpoint Files

- SDK Method: `sdk.production.listQcCheckpointFiles`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `checkpointId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `productionBatchId` | `string` | yes | - |
| `productionQcCheckpointId` | `string` | yes | - |
| `items` | `(({ storedObject: { createdAt: string; entityId: null \| string; entityType: "CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECE...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.listQcCheckpointFiles("batchId", "checkpointId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/qc-checkpoints/{checkpointId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/files

### Add Qc Checkpoint File

- SDK Method: `sdk.production.addQcCheckpointFile`
- Auth Mode: `organization`
- Required Permissions: `production:[qc]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `checkpointId` | `string` |

#### Request Body

`unknown`

#### Response Type

```ts
({ storedObject: { createdAt: string; entityId: null | string; entityType: "CUSTOMER" | "DELIVERY_PROOF" | "GOODS_RECEIPT" | "GOODS_RECEIPT_LINE" | "ITEM" | "ORDER" | "ORGANIZATION" | "PAYMENT_RECEIPT" | "PRODUCTION_BATCH" | "PRODUCTION_OPERATION" | "PRODUCTION_QC_CHECKPOINT" | "PURCHASE_ORDER" | "REPORT_RUN" | "SALES_INVOICE" | "STOCK_LOT" | "SUPPLIER" | "THIRD_PARTY_SHIPMENT" | "VENDOR_BILL"; id: string; mimeType: string; originalName: string; sizeBytes: number; status: "DELETED" | "PENDING" | "READY"; }; }) & ({ id: string; organizationId: string; storedObjectId: string; documentType: "B...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.addQcCheckpointFile("batchId", "checkpointId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/qc-checkpoints/{checkpointId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/files/:attachmentId

### Remove Qc Checkpoint File

- SDK Method: `sdk.production.removeQcCheckpointFile`
- Auth Mode: `organization`
- Required Permissions: `production:[qc]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `checkpointId` | `string` |
| `attachmentId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.removeQcCheckpointFile("batchId", "checkpointId", "attachmentId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/production/batches/{batchId}/qc-checkpoints/{checkpointId}/files/{attachmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/qc-release

### Qc Release Batch

- SDK Method: `sdk.production.qcReleaseBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[qc]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `disposition` | `"QUARANTINE" \| "RELEASE" \| "SCRAP"` | no | enum: QUARANTINE, RELEASE, SCRAP |
| `waivePendingCheckpoints` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `batchNumber` | `string` | yes | - |
| `status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `qcReleasedAt` | `string` | yes | nullable |
| `qcReleasedByUserId` | `string` | yes | nullable |
| `outputLot` | `{ id: string; organizationId: string; itemId: string; locationId: string; goodsReceiptLineId: null \| string; supplierId: null \| string; s...` | yes | nullable |
| `outputLot.id` | `string` | yes | - |
| `outputLot.organizationId` | `string` | yes | - |
| `outputLot.itemId` | `string` | yes | - |
| `outputLot.locationId` | `string` | yes | - |
| `outputLot.goodsReceiptLineId` | `string` | yes | nullable |
| `outputLot.supplierId` | `string` | yes | nullable |
| `outputLot.supplierItemId` | `string` | yes | nullable |
| `outputLot.supplierSku` | `string` | yes | nullable |
| `outputLot.supplierBatchNumber` | `string` | yes | nullable |
| `outputLot.lotNumber` | `string` | yes | - |
| `outputLot.batchCode` | `string` | yes | nullable |
| `outputLot.manufacturedAt` | `string` | yes | nullable |
| `outputLot.expiresAt` | `string` | yes | nullable |
| `outputLot.serialNumbers` | `JsonValue` | yes | - |
| `outputLot.onHandQty` | `number` | yes | - |
| `outputLot.quarantinedQty` | `number` | yes | - |
| `outputLot.onHandQtyDecimal` | `string \| number` | yes | - |
| `outputLot.quarantinedQtyDecimal` | `string \| number` | yes | - |
| `outputLot.parentLotId` | `string` | yes | nullable |
| `outputLot.initialQty` | `string \| number` | yes | - |
| `outputLot.consumedQty` | `string \| number` | yes | - |
| `outputLot.unitCostCents` | `number` | yes | - |
| `outputLot.createdAt` | `string` | yes | - |
| `outputLot.updatedAt` | `string` | yes | - |
| `qcCheckpoints` | `({ documentAttachments: ({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentTy...` | yes | - |
| `qcCheckpoints.documentAttachments` | `({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentType: JsonValue; caption: ...` | yes | - |
| `qcCheckpoints.documentAttachments.storedObject` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.} & { id` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.organizationId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.storedObjectId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.documentType` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.caption` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.goodsReceiptId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.goodsReceiptLineId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.stockLotId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.productionBatchId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.productionOperationId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.productionQcCheckpointId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.uploadedByUserId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.createdAt` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.updatedAt` | `JsonValue` | yes | - |
| `qcCheckpoints.} & ({ id` | `string; organizationId: string; productionBatchId: string; productionOperationId: null \| string; checkpointType: "FINAL_RELEASE" \| "IN_PR...` | yes | - |
| `costing` | `{ productionBatchId: string; batchNumber: string; plannedOutputQty: number; actualOutputQty: number; scrapQty: number; standard: { materi...` | yes | nullable |
| `costing.productionBatchId` | `string` | yes | - |
| `costing.batchNumber` | `string` | yes | - |
| `costing.plannedOutputQty` | `number` | yes | - |
| `costing.actualOutputQty` | `number` | yes | - |
| `costing.scrapQty` | `number` | yes | - |
| `costing.standard` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; totalCostCents: number; unitCos...` | yes | - |
| `costing.standard.materialCostCents` | `number` | yes | - |
| `costing.standard.laborCostCents` | `number` | yes | - |
| `costing.standard.machineCostCents` | `number` | yes | - |
| `costing.standard.overheadCostCents` | `number` | yes | - |
| `costing.standard.totalCostCents` | `number` | yes | - |
| `costing.standard.unitCostCents` | `number` | yes | - |
| `costing.actual` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; scrapCostCents: number; totalCo...` | yes | - |
| `costing.actual.materialCostCents` | `number` | yes | - |
| `costing.actual.laborCostCents` | `number` | yes | - |
| `costing.actual.machineCostCents` | `number` | yes | - |
| `costing.actual.overheadCostCents` | `number` | yes | - |
| `costing.actual.scrapCostCents` | `number` | yes | - |
| `costing.actual.totalCostCents` | `number` | yes | - |
| `costing.actual.unitCostCents` | `number` | yes | - |
| `costing.variance` | `{ materialVarianceCents: number; materialPriceVarianceCents: number; materialUsageVarianceCents: number; laborVarianceCents: number; labo...` | yes | - |
| `costing.variance.materialVarianceCents` | `number` | yes | - |
| `costing.variance.materialPriceVarianceCents` | `number` | yes | - |
| `costing.variance.materialUsageVarianceCents` | `number` | yes | - |
| `costing.variance.laborVarianceCents` | `number` | yes | - |
| `costing.variance.laborRateVarianceCents` | `number` | yes | - |
| `costing.variance.laborEfficiencyVarianceCents` | `number` | yes | - |
| `costing.variance.machineVarianceCents` | `number` | yes | - |
| `costing.variance.overheadVarianceCents` | `number` | yes | - |
| `costing.variance.scrapVarianceCents` | `number` | yes | - |
| `costing.variance.totalVarianceCents` | `number` | yes | - |
| `costing.timeSummary` | `{ plannedMinutes: number; actualMinutes: number; }` | yes | - |
| `costing.timeSummary.plannedMinutes` | `number` | yes | - |
| `costing.timeSummary.actualMinutes` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.qcReleaseBatch("batchId", {
  "disposition": "QUARANTINE",
  "waivePendingCheckpoints": true,
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/qc-release" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "disposition": "QUARANTINE",
  "waivePendingCheckpoints": true,
  "notes": "string"
}'
```

## GET /api/v1/production/batches/:batchId/costing

### Get Batch Costing

- SDK Method: `sdk.production.getBatchCosting`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `productionBatchId` | `string` | yes | - |
| `batchNumber` | `string` | yes | - |
| `plannedOutputQty` | `number` | yes | - |
| `actualOutputQty` | `number` | yes | - |
| `scrapQty` | `number` | yes | - |
| `standard` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; totalCostCents: number; unitCos...` | yes | - |
| `standard.materialCostCents` | `number` | yes | - |
| `standard.laborCostCents` | `number` | yes | - |
| `standard.machineCostCents` | `number` | yes | - |
| `standard.overheadCostCents` | `number` | yes | - |
| `standard.totalCostCents` | `number` | yes | - |
| `standard.unitCostCents` | `number` | yes | - |
| `actual` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; scrapCostCents: number; totalCo...` | yes | - |
| `actual.materialCostCents` | `number` | yes | - |
| `actual.laborCostCents` | `number` | yes | - |
| `actual.machineCostCents` | `number` | yes | - |
| `actual.overheadCostCents` | `number` | yes | - |
| `actual.scrapCostCents` | `number` | yes | - |
| `actual.totalCostCents` | `number` | yes | - |
| `actual.unitCostCents` | `number` | yes | - |
| `variance` | `{ materialVarianceCents: number; materialPriceVarianceCents: number; materialUsageVarianceCents: number; laborVarianceCents: number; labo...` | yes | - |
| `variance.materialVarianceCents` | `number` | yes | - |
| `variance.materialPriceVarianceCents` | `number` | yes | - |
| `variance.materialUsageVarianceCents` | `number` | yes | - |
| `variance.laborVarianceCents` | `number` | yes | - |
| `variance.laborRateVarianceCents` | `number` | yes | - |
| `variance.laborEfficiencyVarianceCents` | `number` | yes | - |
| `variance.machineVarianceCents` | `number` | yes | - |
| `variance.overheadVarianceCents` | `number` | yes | - |
| `variance.scrapVarianceCents` | `number` | yes | - |
| `variance.totalVarianceCents` | `number` | yes | - |
| `timeSummary` | `{ plannedMinutes: number; actualMinutes: number; }` | yes | - |
| `timeSummary.plannedMinutes` | `number` | yes | - |
| `timeSummary.actualMinutes` | `number` | yes | - |
| `costEntries` | `({ id: string; organizationId: string; productionBatchId: string; category: "ADJUSTMENT" \| "LABOR" \| "MACHINE" \| "MATERIAL" \| "OVERHEAD" ...` | yes | - |
| `costEntries.id` | `string` | yes | - |
| `costEntries.organizationId` | `string` | yes | - |
| `costEntries.productionBatchId` | `string` | yes | - |
| `costEntries.category` | `"ADJUSTMENT" \| "LABOR" \| "MACHINE" \| "MATERIAL" \| "OVERHEAD" \| "SCRAP"` | yes | enum: ADJUSTMENT, LABOR, MACHINE, MATERIAL, OVERHEAD, SCRAP |
| `costEntries.description` | `string` | yes | - |
| `costEntries.quantity` | `number` | yes | nullable |
| `costEntries.unitCostCents` | `number` | yes | nullable |
| `costEntries.totalCostCents` | `number` | yes | - |
| `costEntries.isStandard` | `boolean` | yes | - |
| `costEntries.createdByUserId` | `string` | yes | nullable |
| `costEntries.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.getBatchCosting("batchId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/costing" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/cost-entries

### Add Cost Entry

- SDK Method: `sdk.production.addCostEntry`
- Auth Mode: `organization`
- Required Permissions: `production:[costing]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `category` | `"ADJUSTMENT" \| "LABOR" \| "MACHINE" \| "MATERIAL" \| "OVERHEAD" \| "SCRAP"` | yes | enum: ADJUSTMENT, LABOR, MACHINE, MATERIAL, OVERHEAD, SCRAP |
| `description` | `string` | yes | - |
| `quantity` | `number` | no | - |
| `unitCostCents` | `number` | no | - |
| `totalCostCents` | `number` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `entry` | `{ id: string; organizationId: string; productionBatchId: string; category: "ADJUSTMENT" \| "LABOR" \| "MACHINE" \| "MATERIAL" \| "OVERHEAD" \|...` | yes | - |
| `entry.id` | `string` | yes | - |
| `entry.organizationId` | `string` | yes | - |
| `entry.productionBatchId` | `string` | yes | - |
| `entry.category` | `"ADJUSTMENT" \| "LABOR" \| "MACHINE" \| "MATERIAL" \| "OVERHEAD" \| "SCRAP"` | yes | enum: ADJUSTMENT, LABOR, MACHINE, MATERIAL, OVERHEAD, SCRAP |
| `entry.description` | `string` | yes | - |
| `entry.quantity` | `number` | yes | nullable |
| `entry.unitCostCents` | `number` | yes | nullable |
| `entry.totalCostCents` | `number` | yes | - |
| `entry.isStandard` | `boolean` | yes | - |
| `entry.createdByUserId` | `string` | yes | nullable |
| `entry.createdAt` | `string` | yes | - |
| `costing` | `{ productionBatchId: string; batchNumber: string; plannedOutputQty: number; actualOutputQty: number; scrapQty: number; standard: { materi...` | yes | nullable |
| `costing.productionBatchId` | `string` | yes | - |
| `costing.batchNumber` | `string` | yes | - |
| `costing.plannedOutputQty` | `number` | yes | - |
| `costing.actualOutputQty` | `number` | yes | - |
| `costing.scrapQty` | `number` | yes | - |
| `costing.standard` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; totalCostCents: number; unitCos...` | yes | - |
| `costing.standard.materialCostCents` | `number` | yes | - |
| `costing.standard.laborCostCents` | `number` | yes | - |
| `costing.standard.machineCostCents` | `number` | yes | - |
| `costing.standard.overheadCostCents` | `number` | yes | - |
| `costing.standard.totalCostCents` | `number` | yes | - |
| `costing.standard.unitCostCents` | `number` | yes | - |
| `costing.actual` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; scrapCostCents: number; totalCo...` | yes | - |
| `costing.actual.materialCostCents` | `number` | yes | - |
| `costing.actual.laborCostCents` | `number` | yes | - |
| `costing.actual.machineCostCents` | `number` | yes | - |
| `costing.actual.overheadCostCents` | `number` | yes | - |
| `costing.actual.scrapCostCents` | `number` | yes | - |
| `costing.actual.totalCostCents` | `number` | yes | - |
| `costing.actual.unitCostCents` | `number` | yes | - |
| `costing.variance` | `{ materialVarianceCents: number; materialPriceVarianceCents: number; materialUsageVarianceCents: number; laborVarianceCents: number; labo...` | yes | - |
| `costing.variance.materialVarianceCents` | `number` | yes | - |
| `costing.variance.materialPriceVarianceCents` | `number` | yes | - |
| `costing.variance.materialUsageVarianceCents` | `number` | yes | - |
| `costing.variance.laborVarianceCents` | `number` | yes | - |
| `costing.variance.laborRateVarianceCents` | `number` | yes | - |
| `costing.variance.laborEfficiencyVarianceCents` | `number` | yes | - |
| `costing.variance.machineVarianceCents` | `number` | yes | - |
| `costing.variance.overheadVarianceCents` | `number` | yes | - |
| `costing.variance.scrapVarianceCents` | `number` | yes | - |
| `costing.variance.totalVarianceCents` | `number` | yes | - |
| `costing.timeSummary` | `{ plannedMinutes: number; actualMinutes: number; }` | yes | - |
| `costing.timeSummary.plannedMinutes` | `number` | yes | - |
| `costing.timeSummary.actualMinutes` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.addCostEntry("batchId", {
  "category": "ADJUSTMENT",
  "description": "string",
  "quantity": 10,
  "unitCostCents": 25000,
  "totalCostCents": 25000
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/cost-entries" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "category": "ADJUSTMENT",
  "description": "string",
  "quantity": 10,
  "unitCostCents": 25000,
  "totalCostCents": 25000
}'
```

## POST /api/v1/production/batches/:batchId/close

### Close Batch

- SDK Method: `sdk.production.closeBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[costing]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `batchNumber` | `string` | yes | - |
| `status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `closedAt` | `string` | yes | nullable |
| `costing` | `{ productionBatchId: string; batchNumber: string; plannedOutputQty: number; actualOutputQty: number; scrapQty: number; standard: { materi...` | yes | nullable |
| `costing.productionBatchId` | `string` | yes | - |
| `costing.batchNumber` | `string` | yes | - |
| `costing.plannedOutputQty` | `number` | yes | - |
| `costing.actualOutputQty` | `number` | yes | - |
| `costing.scrapQty` | `number` | yes | - |
| `costing.standard` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; totalCostCents: number; unitCos...` | yes | - |
| `costing.standard.materialCostCents` | `number` | yes | - |
| `costing.standard.laborCostCents` | `number` | yes | - |
| `costing.standard.machineCostCents` | `number` | yes | - |
| `costing.standard.overheadCostCents` | `number` | yes | - |
| `costing.standard.totalCostCents` | `number` | yes | - |
| `costing.standard.unitCostCents` | `number` | yes | - |
| `costing.actual` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; scrapCostCents: number; totalCo...` | yes | - |
| `costing.actual.materialCostCents` | `number` | yes | - |
| `costing.actual.laborCostCents` | `number` | yes | - |
| `costing.actual.machineCostCents` | `number` | yes | - |
| `costing.actual.overheadCostCents` | `number` | yes | - |
| `costing.actual.scrapCostCents` | `number` | yes | - |
| `costing.actual.totalCostCents` | `number` | yes | - |
| `costing.actual.unitCostCents` | `number` | yes | - |
| `costing.variance` | `{ materialVarianceCents: number; materialPriceVarianceCents: number; materialUsageVarianceCents: number; laborVarianceCents: number; labo...` | yes | - |
| `costing.variance.materialVarianceCents` | `number` | yes | - |
| `costing.variance.materialPriceVarianceCents` | `number` | yes | - |
| `costing.variance.materialUsageVarianceCents` | `number` | yes | - |
| `costing.variance.laborVarianceCents` | `number` | yes | - |
| `costing.variance.laborRateVarianceCents` | `number` | yes | - |
| `costing.variance.laborEfficiencyVarianceCents` | `number` | yes | - |
| `costing.variance.machineVarianceCents` | `number` | yes | - |
| `costing.variance.overheadVarianceCents` | `number` | yes | - |
| `costing.variance.scrapVarianceCents` | `number` | yes | - |
| `costing.variance.totalVarianceCents` | `number` | yes | - |
| `costing.timeSummary` | `{ plannedMinutes: number; actualMinutes: number; }` | yes | - |
| `costing.timeSummary.plannedMinutes` | `number` | yes | - |
| `costing.timeSummary.actualMinutes` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.closeBatch("batchId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/close" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/batches/:batchId/batch-record

### Get Electronic Batch Record

- SDK Method: `sdk.production.getElectronicBatchRecord`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionExecutionController` (`apps/api/src/production/production-execution.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `recordGeneratedAt` | `string` | yes | - |
| `batch` | `{ id: string; batchNumber: string; name: null \| string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HO...` | yes | - |
| `batch.id` | `string` | yes | - |
| `batch.batchNumber` | `string` | yes | - |
| `batch.name` | `string` | yes | nullable |
| `batch.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `batch.priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | yes | enum: HIGH, LOW, NORMAL, URGENT |
| `batch.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `batch.requiresFinalQcRelease` | `boolean` | yes | - |
| `batch.location` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `batch.location.code` | `string` | yes | - |
| `batch.location.id` | `string` | yes | - |
| `batch.location.name` | `string` | yes | - |
| `batch.location.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `batch.outputItem` | `{ id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; unitOfMeasure: string; }` | yes | nullable |
| `batch.outputItem.id` | `string` | yes | - |
| `batch.outputItem.name` | `string` | yes | - |
| `batch.outputItem.sku` | `string` | yes | - |
| `batch.outputItem.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `batch.outputItem.unitOfMeasure` | `string` | yes | - |
| `batch.outputLot` | `{ batchCode: null \| string; expiresAt: null \| string; id: string; initialQty: string \| number; lotNumber: string; manufacturedAt: null \| ...` | yes | nullable |
| `batch.outputLot.batchCode` | `string` | yes | nullable |
| `batch.outputLot.expiresAt` | `string` | yes | nullable |
| `batch.outputLot.id` | `string` | yes | - |
| `batch.outputLot.initialQty` | `string \| number` | yes | - |
| `batch.outputLot.lotNumber` | `string` | yes | - |
| `batch.outputLot.manufacturedAt` | `string` | yes | nullable |
| `batch.outputLot.onHandQty` | `number` | yes | - |
| `batch.outputLot.quarantinedQty` | `number` | yes | - |
| `batch.outputLot.unitCostCents` | `number` | yes | - |
| `batch.plannedOutputQty` | `number` | yes | - |
| `batch.actualOutputQty` | `number` | yes | - |
| `batch.scrapQty` | `number` | yes | - |
| `batch.scheduledStartAt` | `string` | yes | nullable |
| `batch.scheduledEndAt` | `string` | yes | nullable |
| `batch.releasedAt` | `string` | yes | nullable |
| `batch.releasedByUserId` | `string` | yes | nullable |
| `batch.startedAt` | `string` | yes | nullable |
| `batch.completedAt` | `string` | yes | nullable |
| `batch.qcReleasedAt` | `string` | yes | nullable |
| `batch.qcReleasedByUserId` | `string` | yes | nullable |
| `batch.closedAt` | `string` | yes | nullable |
| `batch.createdByUserId` | `string` | yes | nullable |
| `engineering` | `{ bom: null \| { lines: JsonValue[]; } & ({ id: string; organizationId: string; itemId: string; packId: null \| string; code: string; name:...` | yes | - |
| `engineering.bom` | `{ lines: JsonValue[]; } & ({ id: string; organizationId: string; itemId: string; packId: null \| string; code: string; name: string; descr...` | yes | nullable |
| `engineering.routing` | `{ code: string; id: string; name: string; version: number; }` | yes | nullable |
| `engineering.routing.code` | `string` | yes | - |
| `engineering.routing.id` | `string` | yes | - |
| `engineering.routing.name` | `string` | yes | - |
| `engineering.routing.version` | `number` | yes | - |
| `hierarchy` | `{ parentBatch: null \| { batchNumber: string; id: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_H...` | yes | - |
| `hierarchy.parentBatch` | `{ batchNumber: string; id: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; }` | yes | nullable |
| `hierarchy.parentBatch.batchNumber` | `string` | yes | - |
| `hierarchy.parentBatch.id` | `string` | yes | - |
| `hierarchy.parentBatch.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `hierarchy.childBatches` | `({ actualOutputQty: number; batchNumber: string; id: string; outputItem: null \| { id: string; name: string; sku: string; }; plannedOutput...` | yes | - |
| `hierarchy.childBatches.actualOutputQty` | `number` | yes | - |
| `hierarchy.childBatches.batchNumber` | `string` | yes | - |
| `hierarchy.childBatches.id` | `string` | yes | - |
| `hierarchy.childBatches.outputItem` | `{ id: string; name: string; sku: string; }` | yes | nullable |
| `hierarchy.childBatches.outputItem.id` | `string` | yes | - |
| `hierarchy.childBatches.outputItem.name` | `string` | yes | - |
| `hierarchy.childBatches.outputItem.sku` | `string` | yes | - |
| `hierarchy.childBatches.plannedOutputQty` | `number` | yes | - |
| `hierarchy.childBatches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `materialReservations` | `({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; productionBatchId:...` | yes | - |
| `operations` | `(({ assignedStaff: null \| { displayName: string; employeeCode: JsonValue; id: string; }; documentAttachments: ({ storedObject: JsonValue;...` | yes | - |
| `timeLogs` | `(({ staff: null \| { displayName: string; employeeCode: JsonValue; id: string; }; workCenter: null \| { code: string; id: string; name: str...` | yes | - |
| `consumedLots` | `({ id: string; organizationId: string; productionBatchId: string; productionOperationId: null \| string; itemId: string; locationId: null ...` | yes | - |
| `consumedLots.id` | `string` | yes | - |
| `consumedLots.organizationId` | `string` | yes | - |
| `consumedLots.productionBatchId` | `string` | yes | - |
| `consumedLots.productionOperationId` | `string` | yes | nullable |
| `consumedLots.itemId` | `string` | yes | - |
| `consumedLots.locationId` | `string` | yes | nullable |
| `consumedLots.packId` | `string` | yes | nullable |
| `consumedLots.stockLotId` | `string` | yes | - |
| `consumedLots.unitsPerPack` | `number` | yes | - |
| `consumedLots.unitId` | `string` | yes | nullable |
| `consumedLots.conversionFactorDecimal` | `string \| number` | yes | nullable |
| `consumedLots.consumedQtyDecimal` | `string \| number` | yes | nullable |
| `consumedLots.consumedBaseQtyDecimal` | `string \| number` | yes | nullable |
| `consumedLots.plannedBaseQtyDecimal` | `string \| number` | yes | nullable |
| `consumedLots.varianceBaseQtyDecimal` | `string \| number` | yes | nullable |
| `consumedLots.variancePercent` | `string \| number` | yes | nullable |
| `consumedLots.varianceCostCents` | `number` | yes | nullable |
| `consumedLots.varianceReason` | `string` | yes | nullable |
| `consumedLots.packQty` | `number` | yes | - |
| `consumedLots.looseBaseQty` | `number` | yes | - |
| `consumedLots.consumedBaseQty` | `number` | yes | - |
| `consumedLots.unitCostCents` | `number` | yes | - |
| `consumedLots.totalCostCents` | `number` | yes | - |
| `consumedLots.allocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `consumedLots.consumedByUserId` | `string` | yes | nullable |
| `consumedLots.consumedAt` | `string` | yes | - |
| `consumedLots.notes` | `string` | yes | nullable |
| `consumedLots.stockLot` | `{ id: string; organizationId: string; itemId: string; locationId: string; goodsReceiptLineId: null \| string; supplierId: null \| string; s...` | yes | - |
| `consumedLots.stockLot.id` | `string` | yes | - |
| `consumedLots.stockLot.organizationId` | `string` | yes | - |
| `consumedLots.stockLot.itemId` | `string` | yes | - |
| `consumedLots.stockLot.locationId` | `string` | yes | - |
| `consumedLots.stockLot.goodsReceiptLineId` | `string` | yes | nullable |
| `consumedLots.stockLot.supplierId` | `string` | yes | nullable |
| `consumedLots.stockLot.supplierItemId` | `string` | yes | nullable |
| `consumedLots.stockLot.supplierSku` | `string` | yes | nullable |
| `consumedLots.stockLot.supplierBatchNumber` | `string` | yes | nullable |
| `consumedLots.stockLot.lotNumber` | `string` | yes | - |
| `consumedLots.stockLot.batchCode` | `string` | yes | nullable |
| `consumedLots.stockLot.manufacturedAt` | `string` | yes | nullable |
| `consumedLots.stockLot.expiresAt` | `string` | yes | nullable |
| `consumedLots.stockLot.serialNumbers` | `JsonValue` | yes | - |
| `consumedLots.stockLot.onHandQty` | `number` | yes | - |
| `consumedLots.stockLot.quarantinedQty` | `number` | yes | - |
| `consumedLots.stockLot.onHandQtyDecimal` | `string \| number` | yes | - |
| `consumedLots.stockLot.quarantinedQtyDecimal` | `string \| number` | yes | - |
| `consumedLots.stockLot.parentLotId` | `string` | yes | nullable |
| `consumedLots.stockLot.initialQty` | `string \| number` | yes | - |
| `consumedLots.stockLot.consumedQty` | `string \| number` | yes | - |
| `consumedLots.stockLot.unitCostCents` | `number` | yes | - |
| `consumedLots.stockLot.createdAt` | `string` | yes | - |
| `consumedLots.stockLot.updatedAt` | `string` | yes | - |
| `consumedLots.stockLot.documentAttachments` | `({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentType: JsonValue; caption: ...` | yes | - |
| `consumedLots.stockLot.documentAttachments.storedObject` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.} & { id` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.organizationId` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.storedObjectId` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.documentType` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.caption` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.goodsReceiptId` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.goodsReceiptLineId` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.stockLotId` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.productionBatchId` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.productionOperationId` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.productionQcCheckpointId` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.uploadedByUserId` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.createdAt` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.updatedAt` | `JsonValue` | yes | - |
| `consumedLots.stockLot.documentAttachments.} & { storedObject` | `JsonValue` | no | - |
| `consumedLots.stockLot.goodsReceiptLine` | `{ documentAttachments: JsonValue[]; goodsReceipt: { documentAttachments: JsonValue; acceptedAt: JsonValue; deliveredAt: JsonValue; id: Js...` | yes | nullable |
| `consumedLots.stockLot.goodsReceiptLine.documentAttachments` | `JsonValue[]` | yes | - |
| `consumedLots.stockLot.goodsReceiptLine.goodsReceipt` | `{ documentAttachments: JsonValue; acceptedAt: JsonValue; deliveredAt: JsonValue; id: JsonValue; purchaseOrder: JsonValue; receiptNumber: ...` | yes | - |
| `consumedLots.stockLot.goodsReceiptLine.batchCode` | `JsonValue` | yes | - |
| `consumedLots.stockLot.goodsReceiptLine.id` | `string` | yes | - |
| `consumedLots.stockLot.goodsReceiptLine.lotNumber` | `JsonValue` | yes | - |
| `consumedLots.stockLot.goodsReceiptLine.supplierBatchNumber` | `JsonValue` | yes | - |
| `consumedLots.stockLot.supplier` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `consumedLots.stockLot.supplier.code` | `string` | yes | - |
| `consumedLots.stockLot.supplier.id` | `string` | yes | - |
| `consumedLots.stockLot.supplier.name` | `string` | yes | - |
| `consumedLots.stockLot.supplierItem` | `{ id: string; supplierSku: JsonValue; unitCostCents: number; }` | yes | nullable |
| `consumedLots.stockLot.supplierItem.id` | `string` | yes | - |
| `consumedLots.stockLot.supplierItem.supplierSku` | `JsonValue` | yes | - |
| `consumedLots.stockLot.supplierItem.unitCostCents` | `number` | yes | - |
| `consumedLots.item` | `{ id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; unitOfMeasure: string; }` | yes | - |
| `consumedLots.item.id` | `string` | yes | - |
| `consumedLots.item.name` | `string` | yes | - |
| `consumedLots.item.sku` | `string` | yes | - |
| `consumedLots.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `consumedLots.item.unitOfMeasure` | `string` | yes | - |
| `consumedLots.location` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `consumedLots.location.code` | `string` | yes | - |
| `consumedLots.location.id` | `string` | yes | - |
| `consumedLots.location.name` | `string` | yes | - |
| `consumedLots.pack` | `{ code: string; id: string; name: string; unitOfMeasure: string; unitsPerPack: number; }` | yes | nullable |
| `consumedLots.pack.code` | `string` | yes | - |
| `consumedLots.pack.id` | `string` | yes | - |
| `consumedLots.pack.name` | `string` | yes | - |
| `consumedLots.pack.unitOfMeasure` | `string` | yes | - |
| `consumedLots.pack.unitsPerPack` | `number` | yes | - |
| `qcCheckpoints` | `({ documentAttachments: ({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentTy...` | yes | - |
| `qcCheckpoints.documentAttachments` | `({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentType: JsonValue; caption: ...` | yes | - |
| `qcCheckpoints.documentAttachments.storedObject` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.} & { id` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.organizationId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.storedObjectId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.documentType` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.caption` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.goodsReceiptId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.goodsReceiptLineId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.stockLotId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.productionBatchId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.productionOperationId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.productionQcCheckpointId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.uploadedByUserId` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.createdAt` | `JsonValue` | yes | - |
| `qcCheckpoints.documentAttachments.updatedAt` | `JsonValue` | yes | - |
| `qcCheckpoints.} & ({ id` | `string; organizationId: string; productionBatchId: string; productionOperationId: null \| string; checkpointType: "FINAL_RELEASE" \| "IN_PR...` | yes | - |
| `batchAttachments` | `(({ storedObject: { createdAt: string; entityId: null \| string; entityType: "CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECE...` | yes | - |
| `costing` | `{ productionBatchId: string; batchNumber: string; plannedOutputQty: number; actualOutputQty: number; scrapQty: number; standard: { materi...` | yes | - |
| `costing.productionBatchId` | `string` | yes | - |
| `costing.batchNumber` | `string` | yes | - |
| `costing.plannedOutputQty` | `number` | yes | - |
| `costing.actualOutputQty` | `number` | yes | - |
| `costing.scrapQty` | `number` | yes | - |
| `costing.standard` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; totalCostCents: number; unitCos...` | yes | - |
| `costing.standard.materialCostCents` | `number` | yes | - |
| `costing.standard.laborCostCents` | `number` | yes | - |
| `costing.standard.machineCostCents` | `number` | yes | - |
| `costing.standard.overheadCostCents` | `number` | yes | - |
| `costing.standard.totalCostCents` | `number` | yes | - |
| `costing.standard.unitCostCents` | `number` | yes | - |
| `costing.actual` | `{ materialCostCents: number; laborCostCents: number; machineCostCents: number; overheadCostCents: number; scrapCostCents: number; totalCo...` | yes | - |
| `costing.actual.materialCostCents` | `number` | yes | - |
| `costing.actual.laborCostCents` | `number` | yes | - |
| `costing.actual.machineCostCents` | `number` | yes | - |
| `costing.actual.overheadCostCents` | `number` | yes | - |
| `costing.actual.scrapCostCents` | `number` | yes | - |
| `costing.actual.totalCostCents` | `number` | yes | - |
| `costing.actual.unitCostCents` | `number` | yes | - |
| `costing.variance` | `{ materialVarianceCents: number; materialPriceVarianceCents: number; materialUsageVarianceCents: number; laborVarianceCents: number; labo...` | yes | - |
| `costing.variance.materialVarianceCents` | `number` | yes | - |
| `costing.variance.materialPriceVarianceCents` | `number` | yes | - |
| `costing.variance.materialUsageVarianceCents` | `number` | yes | - |
| `costing.variance.laborVarianceCents` | `number` | yes | - |
| `costing.variance.laborRateVarianceCents` | `number` | yes | - |
| `costing.variance.laborEfficiencyVarianceCents` | `number` | yes | - |
| `costing.variance.machineVarianceCents` | `number` | yes | - |
| `costing.variance.overheadVarianceCents` | `number` | yes | - |
| `costing.variance.scrapVarianceCents` | `number` | yes | - |
| `costing.variance.totalVarianceCents` | `number` | yes | - |
| `costing.timeSummary` | `{ plannedMinutes: number; actualMinutes: number; }` | yes | - |
| `costing.timeSummary.plannedMinutes` | `number` | yes | - |
| `costing.timeSummary.actualMinutes` | `number` | yes | - |
| `costing.costEntries` | `({ id: string; organizationId: string; productionBatchId: string; category: "ADJUSTMENT" \| "LABOR" \| "MACHINE" \| "MATERIAL" \| "OVERHEAD" ...` | yes | - |
| `costing.costEntries.id` | `string` | yes | - |
| `costing.costEntries.organizationId` | `string` | yes | - |
| `costing.costEntries.productionBatchId` | `string` | yes | - |
| `costing.costEntries.category` | `"ADJUSTMENT" \| "LABOR" \| "MACHINE" \| "MATERIAL" \| "OVERHEAD" \| "SCRAP"` | yes | enum: ADJUSTMENT, LABOR, MACHINE, MATERIAL, OVERHEAD, SCRAP |
| `costing.costEntries.description` | `string` | yes | - |
| `costing.costEntries.quantity` | `number` | yes | nullable |
| `costing.costEntries.unitCostCents` | `number` | yes | nullable |
| `costing.costEntries.totalCostCents` | `number` | yes | - |
| `costing.costEntries.isStandard` | `boolean` | yes | - |
| `costing.costEntries.createdByUserId` | `string` | yes | nullable |
| `costing.costEntries.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.getElectronicBatchRecord("batchId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/batch-record" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/check-availability

### Check Availability

- SDK Method: `sdk.production.checkAvailability`
- Auth Mode: `organization`
- Required Permissions: `production:[view]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | yes | - |
| `bomId` | `string` | yes | - |
| `plannedOutputQty` | `number` | no | - |
| `plannedOutputQtyDecimal` | `string \| number` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ready` | `boolean` | yes | - |
| `locationId` | `string` | yes | - |
| `locationCode` | `string` | yes | - |
| `bomId` | `string` | yes | nullable |
| `plannedOutputQtyDecimal` | `string` | yes | - |
| `scaleFactorDecimal` | `string` | yes | - |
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
| `items` | `({ bomLineId: string; itemId: string; sku: string; name: string; unitId: null \| string; unitSymbol: string; baseUnitSymbol: string; conve...` | yes | - |
| `items.bomLineId` | `string` | yes | - |
| `items.itemId` | `string` | yes | - |
| `items.sku` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.unitId` | `string` | yes | nullable |
| `items.unitSymbol` | `string` | yes | - |
| `items.baseUnitSymbol` | `string` | yes | - |
| `items.conversionFactorDecimal` | `string` | yes | - |
| `items.netRequiredBaseQtyDecimal` | `string` | yes | - |
| `items.scrapAllowanceBaseQtyDecimal` | `string` | yes | - |
| `items.grossRequiredBaseQtyDecimal` | `string` | yes | - |
| `items.availableBaseQtyDecimal` | `string` | yes | - |
| `items.shortageBaseQtyDecimal` | `string` | yes | - |
| `items.sufficient` | `boolean` | yes | - |
| `items.trackInventory` | `boolean` | yes | - |
| `items.allowNegativeStock` | `boolean` | yes | - |
| `items.issueMethod` | `string` | yes | - |
| `items.operationSequence` | `number` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.production.checkAvailability({
  "locationId": "location_01J9XYZ",
  "bomId": "bom_01J9XYZ",
  "plannedOutputQty": 10,
  "plannedOutputQtyDecimal": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/check-availability" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "bomId": "bom_01J9XYZ",
  "plannedOutputQty": 10,
  "plannedOutputQtyDecimal": "string"
}'
```

## POST /api/v1/production/batches

### Create Batch

- SDK Method: `sdk.production.createBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `batchNumber` | `string` | no | - |
| `name` | `string` | no | nullable |
| `locationId` | `string` | yes | - |
| `outputItemId` | `string` | no | nullable |
| `bomId` | `string` | no | nullable |
| `routingId` | `string` | no | nullable |
| `workflowProfileId` | `string` | no | nullable |
| `customizationSpecs` | `Record<string, unknown>` | no | nullable |
| `useDefaultEngineering` | `boolean` | no | - |
| `autoCreateSubAssemblyBatches` | `boolean` | no | - |
| `parentBatchId` | `string` | no | nullable |
| `plannedOutputQty` | `number` | no | - |
| `outputUnitId` | `string` | no | nullable |
| `plannedOutputQtyDecimal` | `string \| number` | no | nullable |
| `autoReserveMaterials` | `boolean` | no | - |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `templateItemId` | `string` | no | nullable |
| `variantAttributes` | `{ optionId?: string; optionCode?: string; optionValueId?: string; valueCode?: string; }[]` | no | - |
| `variantAttributes.optionId` | `string` | no | - |
| `variantAttributes.optionCode` | `string` | no | - |
| `variantAttributes.optionValueId` | `string` | no | - |
| `variantAttributes.valueCode` | `string` | no | - |
| `requiresFinalQcRelease` | `boolean` | no | - |
| `scheduledStartAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |
| `addonSelections` | `({ addonOptionId?: string; addonGroupId?: string; groupCode?: string; optionCode?: string; quantity?: number; customNote?: null \| string;...` | no | - |
| `addonSelections.addonOptionId` | `string` | no | - |
| `addonSelections.addonGroupId` | `string` | no | - |
| `addonSelections.groupCode` | `string` | no | - |
| `addonSelections.optionCode` | `string` | no | - |
| `addonSelections.quantity` | `number` | no | - |
| `addonSelections.customNote` | `string` | no | nullable |
| `attachments` | `({ storedObjectId: string; documentType?: "BILL_OF_LADING" \| "COA" \| "INSPECTION_REPORT" \| "OTHER" \| "PACKING_SLIP" \| "POD_PHOTO" \| "POD_...` | no | - |
| `attachments.storedObjectId` | `string` | yes | - |
| `attachments.documentType` | `"BILL_OF_LADING" \| "COA" \| "INSPECTION_REPORT" \| "OTHER" \| "PACKING_SLIP" \| "POD_PHOTO" \| "POD_SIGNATURE" \| "QC_PHOTO" \| "SAFETY_DATA_SHE...` | no | enum: BILL_OF_LADING, COA, INSPECTION_REPORT, OTHER, PACKING_SLIP, POD_PHOTO, POD_SIGNATURE, QC_PHOTO, SAFETY_DATA_SHEET, SHIPPING_LABEL, SUPPLIER_INVOICE, WAYBILL |
| `attachments.caption` | `string` | no | nullable |
| `taskAssignments` | `({ sourceTemplateId?: null \| string; parentTaskRef?: null \| string; sourceType?: "AD_HOC" \| "RECIPE" \| "ROUTING_OPERATION"; routingOperat...` | no | - |
| `taskAssignments.sourceTemplateId` | `string` | no | nullable |
| `taskAssignments.parentTaskRef` | `string` | no | nullable |
| `taskAssignments.sourceType` | `"AD_HOC" \| "RECIPE" \| "ROUTING_OPERATION"` | no | enum: AD_HOC, RECIPE, ROUTING_OPERATION |
| `taskAssignments.routingOperationId` | `string` | no | nullable |
| `taskAssignments.productionOperationId` | `string` | no | nullable |
| `taskAssignments.sequence` | `number` | no | - |
| `taskAssignments.title` | `string` | no | - |
| `taskAssignments.instructions` | `string` | no | nullable |
| `taskAssignments.estimatedMinutes` | `number` | no | - |
| `taskAssignments.isRequired` | `boolean` | no | - |
| `taskAssignments.assignedStaffId` | `string` | no | nullable |
| `taskAssignments.dueAt` | `string` | no | nullable |
| `taskAssignments.applyToSubtasks` | `boolean` | no | - |

#### Response Type

```ts
({ addons: ({ id: string; organizationId: string; productionBatchId: string; orderLineAddonId: null | string; addonGroupId: null | string; addonOptionId: null | string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; componentItemId: null | string; componentPackId: null | string; totalRequiredBaseQty: number; scrapAllowanceQty: number; operationSequence: null | number; productionInstructions: null | string; createdAt: string; })[]; bom: null | { code: string; id: string; name: string; version: number; }; childBatches: ({ actualOutputQty: numbe...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.createBatch({
  "batchNumber": "string",
  "name": "Acme Operations",
  "locationId": "location_01J9XYZ",
  "outputItemId": "outputitem_01J9XYZ",
  "bomId": "bom_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "batchNumber": "string",
  "name": "Acme Operations",
  "locationId": "location_01J9XYZ",
  "outputItemId": "outputitem_01J9XYZ",
  "bomId": "bom_01J9XYZ"
}'
```

## GET /api/v1/production/batches

### List Batches

- SDK Method: `sdk.production.listBatches`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | no | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `locationId` | `string` | no | - |
| `outputItemId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ _count: { consumptions: number; documentAttachments: number; operations: number; qcCheckpoints: number; reservations: number; }; bom:...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.production.listBatches({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/batches/:batchId

### Get Batch

- SDK Method: `sdk.production.getBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Response Type

```ts
({ addons: ({ id: string; organizationId: string; productionBatchId: string; orderLineAddonId: null | string; addonGroupId: null | string; addonOptionId: null | string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; componentItemId: null | string; componentPackId: null | string; totalRequiredBaseQty: number; scrapAllowanceQty: number; operationSequence: null | number; productionInstructions: null | string; createdAt: string; })[]; bom: null | { code: string; id: string; name: string; version: number; }; childBatches: ({ actualOutputQty: numbe...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.getBatch("batchId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/release

### Release Batch

- SDK Method: `sdk.production.releaseBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[release]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `strictReserve` | `boolean` | no | - |
| `autoSchedule` | `boolean` | no | - |
| `scheduledStartAt` | `string` | no | nullable |

#### Response Type

```ts
({ addons: ({ id: string; organizationId: string; productionBatchId: string; orderLineAddonId: null | string; addonGroupId: null | string; addonOptionId: null | string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; componentItemId: null | string; componentPackId: null | string; totalRequiredBaseQty: number; scrapAllowanceQty: number; operationSequence: null | number; productionInstructions: null | string; createdAt: string; })[]; bom: null | { code: string; id: string; name: string; version: number; }; childBatches: ({ actualOutputQty: numbe...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.releaseBatch("batchId", {
  "strictReserve": true,
  "autoSchedule": true,
  "scheduledStartAt": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/release" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "strictReserve": true,
  "autoSchedule": true,
  "scheduledStartAt": "2026-12-31T00:00:00.000Z"
}'
```

## POST /api/v1/production/batches/:batchId/start

### Start Batch

- SDK Method: `sdk.production.startBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Response Type

```ts
({ addons: ({ id: string; organizationId: string; productionBatchId: string; orderLineAddonId: null | string; addonGroupId: null | string; addonOptionId: null | string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; componentItemId: null | string; componentPackId: null | string; totalRequiredBaseQty: number; scrapAllowanceQty: number; operationSequence: null | number; productionInstructions: null | string; createdAt: string; })[]; bom: null | { code: string; id: string; name: string; version: number; }; childBatches: ({ actualOutputQty: numbe...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.startBatch("batchId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/start" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/suggest-lots

### Suggest Lots For Batch

- SDK Method: `sdk.production.suggestLotsForBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | no | - |
| `strategy` | `"FEFO" \| "FIFO"` | no | enum: FEFO, FIFO |
| `packId` | `string` | no | nullable |
| `packQty` | `number` | no | - |
| `looseBaseQty` | `number` | no | - |
| `baseQty` | `number` | no | - |
| `includeExpired` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `sku` | `string` | yes | - |
| `itemName` | `string` | yes | - |
| `itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `locationId` | `string` | yes | - |
| `locationCode` | `string` | yes | - |
| `strategy` | `"FEFO" \| "FIFO"` | yes | enum: FEFO, FIFO |
| `includeExpired` | `boolean` | yes | - |
| `requestedBaseQty` | `number` | yes | - |
| `requestedSummary` | `string` | yes | - |
| `totalAllocatedQty` | `number` | yes | - |
| `shortfallQty` | `number` | yes | - |
| `fullySatisfied` | `boolean` | yes | - |
| `allocations` | `({ stockLotId: string; lotNumber: string; batchCode: null \| string; supplierBatchNumber: null \| string; supplier: null \| { id: string; co...` | yes | - |
| `allocations.stockLotId` | `string` | yes | - |
| `allocations.lotNumber` | `string` | yes | - |
| `allocations.batchCode` | `string` | yes | nullable |
| `allocations.supplierBatchNumber` | `string` | yes | nullable |
| `allocations.supplier` | `{ id: string; code: string; name: string; }` | yes | nullable |
| `allocations.supplier.id` | `string` | yes | - |
| `allocations.supplier.code` | `string` | yes | - |
| `allocations.supplier.name` | `string` | yes | - |
| `allocations.supplierItem` | `{ id: string; supplierSku: null \| string; }` | yes | nullable |
| `allocations.supplierItem.id` | `string` | yes | - |
| `allocations.supplierItem.supplierSku` | `string` | yes | nullable |
| `allocations.supplierSku` | `string` | yes | nullable |
| `allocations.manufacturedAt` | `string` | yes | nullable |
| `allocations.expiresAt` | `string` | yes | nullable |
| `allocations.availableQty` | `number` | yes | - |
| `allocations.suggestedQty` | `number` | yes | - |
| `allocations.suggestedBreakdown` | `{ unitsPerPack: number; packQty: number; looseBaseQty: number; totalBaseQty: number; packEquivalentCeil: number; formattedSummary: string; }` | yes | - |
| `allocations.suggestedBreakdown.unitsPerPack` | `number` | yes | - |
| `allocations.suggestedBreakdown.packQty` | `number` | yes | - |
| `allocations.suggestedBreakdown.looseBaseQty` | `number` | yes | - |
| `allocations.suggestedBreakdown.totalBaseQty` | `number` | yes | - |
| `allocations.suggestedBreakdown.packEquivalentCeil` | `number` | yes | - |
| `allocations.suggestedBreakdown.formattedSummary` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.suggestLotsForBatch("batchId", {
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "strategy": "FEFO",
  "packId": "pack_01J9XYZ",
  "packQty": 10
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/suggest-lots" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "strategy": "FEFO",
  "packId": "pack_01J9XYZ",
  "packQty": 10
}'
```

## POST /api/v1/production/batches/:batchId/consume

### Consume Materials

- SDK Method: `sdk.production.consumeMaterials`
- Auth Mode: `organization`
- Required Permissions: `production:[consume]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | no | - |
| `packId` | `string` | no | nullable |
| `unitId` | `string` | no | nullable |
| `quantityDecimal` | `string \| number` | no | nullable |
| `varianceReason` | `string` | no | nullable |
| `packQty` | `number` | no | - |
| `looseBaseQty` | `number` | no | - |
| `baseQty` | `number` | no | - |
| `stockLotId` | `string` | no | nullable |
| `allocationStrategy` | `"FEFO" \| "FIFO"` | no | enum: FEFO, FIFO |
| `includeExpired` | `boolean` | no | - |
| `notes` | `string` | no | nullable |
| `productionOperationId` | `string` | no | nullable |
| `reservationId` | `string` | no | nullable |
| `} \| { lines` | `({ itemId: string; locationId?: string; packId?: null \| string; unitId?: null \| string; quantityDecimal?: null \| string \| number; varianc...` | yes | - |
| `} \| { lines.itemId` | `string` | yes | - |
| `} \| { lines.locationId` | `string` | no | - |
| `} \| { lines.packId` | `string` | no | nullable |
| `} \| { lines.unitId` | `string` | no | nullable |
| `} \| { lines.quantityDecimal` | `string \| number` | no | nullable |
| `} \| { lines.varianceReason` | `string` | no | nullable |
| `} \| { lines.packQty` | `number` | no | - |
| `} \| { lines.looseBaseQty` | `number` | no | - |
| `} \| { lines.baseQty` | `number` | no | - |
| `} \| { lines.stockLotId` | `string` | no | nullable |
| `} \| { lines.allocationStrategy` | `"FEFO" \| "FIFO"` | no | enum: FEFO, FIFO |
| `} \| { lines.includeExpired` | `boolean` | no | - |
| `} \| { lines.notes` | `string` | no | nullable |
| `} \| { lines.productionOperationId` | `string` | no | nullable |
| `} \| { lines.reservationId` | `string` | no | nullable |

#### Response Type

```ts
({ addons: ({ id: string; organizationId: string; productionBatchId: string; orderLineAddonId: null | string; addonGroupId: null | string; addonOptionId: null | string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; componentItemId: null | string; componentPackId: null | string; totalRequiredBaseQty: number; scrapAllowanceQty: number; operationSequence: null | number; productionInstructions: null | string; createdAt: string; })[]; bom: null | { code: string; id: string; name: string; version: number; }; childBatches: ({ actualOutputQty: numbe...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.consumeMaterials("batchId", {
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "unitId": "unit_01J9XYZ",
  "quantityDecimal": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/consume" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "unitId": "unit_01J9XYZ",
  "quantityDecimal": "string"
}'
```

## POST /api/v1/production/batches/:batchId/complete

### Complete Batch

- SDK Method: `sdk.production.completeBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[complete]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `actualOutputQty` | `number` | no | - |
| `actualOutputQtyDecimal` | `string \| number` | no | nullable |
| `scrapQty` | `number` | no | - |
| `scrapQtyDecimal` | `string \| number` | no | nullable |
| `createOutputLot` | `boolean` | no | - |
| `outputLotNumber` | `string` | no | nullable |
| `outputBatchCode` | `string` | no | nullable |
| `manufacturedAt` | `string` | no | nullable |
| `expiresAt` | `string` | no | nullable |
| `backflushRemaining` | `boolean` | no | - |
| `includeExpired` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ addons: ({ id: string; organizationId: string; productionBatchId: string; orderLineAddonId: null | string; addonGroupId: null | string; addonOptionId: null | string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; componentItemId: null | string; componentPackId: null | string; totalRequiredBaseQty: number; scrapAllowanceQty: number; operationSequence: null | number; productionInstructions: null | string; createdAt: string; })[]; bom: null | { code: string; id: string; name: string; version: number; }; childBatches: ({ actualOutputQty: numbe...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.completeBatch("batchId", {
  "actualOutputQty": 10,
  "actualOutputQtyDecimal": "string",
  "scrapQty": 10,
  "scrapQtyDecimal": "string",
  "createOutputLot": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/complete" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "actualOutputQty": 10,
  "actualOutputQtyDecimal": "string",
  "scrapQty": 10,
  "scrapQtyDecimal": "string",
  "createOutputLot": true
}'
```

## POST /api/v1/production/batches/:batchId/cancel

### Cancel Batch

- SDK Method: `sdk.production.cancelBatch`
- Auth Mode: `organization`
- Required Permissions: `production:[cancel]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Type

```ts
({ addons: ({ id: string; organizationId: string; productionBatchId: string; orderLineAddonId: null | string; addonGroupId: null | string; addonOptionId: null | string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; componentItemId: null | string; componentPackId: null | string; totalRequiredBaseQty: number; scrapAllowanceQty: number; operationSequence: null | number; productionInstructions: null | string; createdAt: string; })[]; bom: null | { code: string; id: string; name: string; version: number; }; childBatches: ({ actualOutputQty: numbe...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.cancelBatch("batchId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/production/batches/:batchId/traceability

### Get Batch Traceability

- SDK Method: `sdk.production.getBatchTraceability`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `batchNumber` | `string` | yes | - |
| `name` | `string` | yes | nullable |
| `locationId` | `string` | yes | - |
| `outputItemId` | `string` | yes | nullable |
| `bomId` | `string` | yes | nullable |
| `routingId` | `string` | yes | nullable |
| `workflowProfileId` | `string` | yes | nullable |
| `orderId` | `string` | yes | nullable |
| `orderLineId` | `string` | yes | nullable |
| `orderFulfillmentId` | `string` | yes | nullable |
| `parentBatchId` | `string` | yes | nullable |
| `status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | yes | enum: HIGH, LOW, NORMAL, URGENT |
| `qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `plannedOutputQty` | `number` | yes | - |
| `actualOutputQty` | `number` | yes | - |
| `scrapQty` | `number` | yes | - |
| `outputUnitId` | `string` | yes | nullable |
| `outputConversionFactorDecimal` | `string \| number` | yes | nullable |
| `plannedOutputQtyDecimal` | `string \| number` | yes | nullable |
| `actualOutputQtyDecimal` | `string \| number` | yes | nullable |
| `scrapQtyDecimal` | `string \| number` | yes | nullable |
| `outputLotId` | `string` | yes | nullable |
| `scheduledStartAt` | `string` | yes | nullable |
| `scheduledEndAt` | `string` | yes | nullable |
| `releasedAt` | `string` | yes | nullable |
| `releasedByUserId` | `string` | yes | nullable |
| `startedAt` | `string` | yes | nullable |
| `completedAt` | `string` | yes | nullable |
| `closedAt` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `requiresFinalQcRelease` | `boolean` | yes | - |
| `qcReleasedAt` | `string` | yes | nullable |
| `qcReleasedByUserId` | `string` | yes | nullable |
| `standardMaterialCostCents` | `number` | yes | - |
| `standardLaborCostCents` | `number` | yes | - |
| `standardMachineCostCents` | `number` | yes | - |
| `standardOverheadCostCents` | `number` | yes | - |
| `standardTotalCostCents` | `number` | yes | - |
| `actualMaterialCostCents` | `number` | yes | - |
| `actualLaborCostCents` | `number` | yes | - |
| `actualMachineCostCents` | `number` | yes | - |
| `actualOverheadCostCents` | `number` | yes | - |
| `actualScrapCostCents` | `number` | yes | - |
| `actualTotalCostCents` | `number` | yes | - |
| `costVarianceCents` | `number` | yes | - |
| `notes` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `documentAttachments` | `(({ storedObject: { createdAt: string; entityId: null \| string; entityType: "CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECE...` | yes | - |
| `consumptions` | `({ id: string; organizationId: string; productionBatchId: string; productionOperationId: null \| string; itemId: string; locationId: null ...` | yes | - |
| `consumptions.id` | `string` | yes | - |
| `consumptions.organizationId` | `string` | yes | - |
| `consumptions.productionBatchId` | `string` | yes | - |
| `consumptions.productionOperationId` | `string` | yes | nullable |
| `consumptions.itemId` | `string` | yes | - |
| `consumptions.locationId` | `string` | yes | nullable |
| `consumptions.packId` | `string` | yes | nullable |
| `consumptions.stockLotId` | `string` | yes | - |
| `consumptions.unitsPerPack` | `number` | yes | - |
| `consumptions.unitId` | `string` | yes | nullable |
| `consumptions.conversionFactorDecimal` | `string \| number` | yes | nullable |
| `consumptions.consumedQtyDecimal` | `string \| number` | yes | nullable |
| `consumptions.consumedBaseQtyDecimal` | `string \| number` | yes | nullable |
| `consumptions.plannedBaseQtyDecimal` | `string \| number` | yes | nullable |
| `consumptions.varianceBaseQtyDecimal` | `string \| number` | yes | nullable |
| `consumptions.variancePercent` | `string \| number` | yes | nullable |
| `consumptions.varianceCostCents` | `number` | yes | nullable |
| `consumptions.varianceReason` | `string` | yes | nullable |
| `consumptions.packQty` | `number` | yes | - |
| `consumptions.looseBaseQty` | `number` | yes | - |
| `consumptions.consumedBaseQty` | `number` | yes | - |
| `consumptions.unitCostCents` | `number` | yes | - |
| `consumptions.totalCostCents` | `number` | yes | - |
| `consumptions.allocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `consumptions.consumedByUserId` | `string` | yes | nullable |
| `consumptions.consumedAt` | `string` | yes | - |
| `consumptions.notes` | `string` | yes | nullable |
| `consumptions.stockLot` | `{ id: string; organizationId: string; itemId: string; locationId: string; goodsReceiptLineId: null \| string; supplierId: null \| string; s...` | yes | - |
| `consumptions.stockLot.id` | `string` | yes | - |
| `consumptions.stockLot.organizationId` | `string` | yes | - |
| `consumptions.stockLot.itemId` | `string` | yes | - |
| `consumptions.stockLot.locationId` | `string` | yes | - |
| `consumptions.stockLot.goodsReceiptLineId` | `string` | yes | nullable |
| `consumptions.stockLot.supplierId` | `string` | yes | nullable |
| `consumptions.stockLot.supplierItemId` | `string` | yes | nullable |
| `consumptions.stockLot.supplierSku` | `string` | yes | nullable |
| `consumptions.stockLot.supplierBatchNumber` | `string` | yes | nullable |
| `consumptions.stockLot.lotNumber` | `string` | yes | - |
| `consumptions.stockLot.batchCode` | `string` | yes | nullable |
| `consumptions.stockLot.manufacturedAt` | `string` | yes | nullable |
| `consumptions.stockLot.expiresAt` | `string` | yes | nullable |
| `consumptions.stockLot.serialNumbers` | `JsonValue` | yes | - |
| `consumptions.stockLot.onHandQty` | `number` | yes | - |
| `consumptions.stockLot.quarantinedQty` | `number` | yes | - |
| `consumptions.stockLot.onHandQtyDecimal` | `string \| number` | yes | - |
| `consumptions.stockLot.quarantinedQtyDecimal` | `string \| number` | yes | - |
| `consumptions.stockLot.parentLotId` | `string` | yes | nullable |
| `consumptions.stockLot.initialQty` | `string \| number` | yes | - |
| `consumptions.stockLot.consumedQty` | `string \| number` | yes | - |
| `consumptions.stockLot.unitCostCents` | `number` | yes | - |
| `consumptions.stockLot.createdAt` | `string` | yes | - |
| `consumptions.stockLot.updatedAt` | `string` | yes | - |
| `consumptions.stockLot.documentAttachments` | `({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentType: JsonValue; caption: ...` | yes | - |
| `consumptions.stockLot.documentAttachments.storedObject` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.} & { id` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.organizationId` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.storedObjectId` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.documentType` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.caption` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.goodsReceiptId` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.goodsReceiptLineId` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.stockLotId` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.productionBatchId` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.productionOperationId` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.productionQcCheckpointId` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.uploadedByUserId` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.createdAt` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.updatedAt` | `JsonValue` | yes | - |
| `consumptions.stockLot.documentAttachments.} & { storedObject` | `JsonValue` | no | - |
| `consumptions.stockLot.goodsReceiptLine` | `{ documentAttachments: JsonValue[]; goodsReceipt: { documentAttachments: JsonValue; acceptedAt: JsonValue; deliveredAt: JsonValue; id: Js...` | yes | nullable |
| `consumptions.stockLot.goodsReceiptLine.documentAttachments` | `JsonValue[]` | yes | - |
| `consumptions.stockLot.goodsReceiptLine.goodsReceipt` | `{ documentAttachments: JsonValue; acceptedAt: JsonValue; deliveredAt: JsonValue; id: JsonValue; packingSlipNumber: JsonValue; purchaseOrd...` | yes | - |
| `consumptions.stockLot.goodsReceiptLine.batchCode` | `JsonValue` | yes | - |
| `consumptions.stockLot.goodsReceiptLine.id` | `string` | yes | - |
| `consumptions.stockLot.goodsReceiptLine.lotNumber` | `JsonValue` | yes | - |
| `consumptions.stockLot.goodsReceiptLine.supplierBatchNumber` | `JsonValue` | yes | - |
| `consumptions.stockLot.supplier` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `consumptions.stockLot.supplier.code` | `string` | yes | - |
| `consumptions.stockLot.supplier.id` | `string` | yes | - |
| `consumptions.stockLot.supplier.name` | `string` | yes | - |
| `consumptions.stockLot.supplierItem` | `{ id: string; supplierSku: JsonValue; unitCostCents: number; }` | yes | nullable |
| `consumptions.stockLot.supplierItem.id` | `string` | yes | - |
| `consumptions.stockLot.supplierItem.supplierSku` | `JsonValue` | yes | - |
| `consumptions.stockLot.supplierItem.unitCostCents` | `number` | yes | - |
| `consumptions.item` | `{ id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; unitOfMeasure: string; }` | yes | - |
| `consumptions.item.id` | `string` | yes | - |
| `consumptions.item.name` | `string` | yes | - |
| `consumptions.item.sku` | `string` | yes | - |
| `consumptions.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `consumptions.item.unitOfMeasure` | `string` | yes | - |
| `consumptions.location` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `consumptions.location.code` | `string` | yes | - |
| `consumptions.location.id` | `string` | yes | - |
| `consumptions.location.name` | `string` | yes | - |
| `consumptions.pack` | `{ code: string; id: string; name: string; unitOfMeasure: string; unitsPerPack: number; }` | yes | nullable |
| `consumptions.pack.code` | `string` | yes | - |
| `consumptions.pack.id` | `string` | yes | - |
| `consumptions.pack.name` | `string` | yes | - |
| `consumptions.pack.unitOfMeasure` | `string` | yes | - |
| `consumptions.pack.unitsPerPack` | `number` | yes | - |
| `bom` | `{ code: string; id: string; name: string; version: number; }` | yes | nullable |
| `bom.code` | `string` | yes | - |
| `bom.id` | `string` | yes | - |
| `bom.name` | `string` | yes | - |
| `bom.version` | `number` | yes | - |
| `location` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `location.code` | `string` | yes | - |
| `location.id` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `location.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `outputItem` | `{ id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; unitOfMeasure: string; }` | yes | nullable |
| `outputItem.id` | `string` | yes | - |
| `outputItem.name` | `string` | yes | - |
| `outputItem.sku` | `string` | yes | - |
| `outputItem.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `outputItem.unitOfMeasure` | `string` | yes | - |
| `outputLot` | `{ batchCode: null \| string; expiresAt: null \| string; id: string; initialQty: string \| number; lotNumber: string; manufacturedAt: null \| ...` | yes | nullable |
| `outputLot.batchCode` | `string` | yes | nullable |
| `outputLot.expiresAt` | `string` | yes | nullable |
| `outputLot.id` | `string` | yes | - |
| `outputLot.initialQty` | `string \| number` | yes | - |
| `outputLot.lotNumber` | `string` | yes | - |
| `outputLot.manufacturedAt` | `string` | yes | nullable |
| `outputLot.onHandQty` | `number` | yes | - |
| `outputLot.quarantinedQty` | `number` | yes | - |
| `outputLot.unitCostCents` | `number` | yes | - |
| `routing` | `{ code: string; id: string; name: string; version: number; }` | yes | nullable |
| `routing.code` | `string` | yes | - |
| `routing.id` | `string` | yes | - |
| `routing.name` | `string` | yes | - |
| `routing.version` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.getBatchTraceability("batchId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/traceability" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/batches/:batchId/files

### List Batch Files

- SDK Method: `sdk.production.listBatchFiles`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `productionBatchId` | `string` | yes | - |
| `batchNumber` | `string` | yes | - |
| `items` | `(({ storedObject: { createdAt: string; entityId: null \| string; entityType: "CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECE...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.listBatchFiles("batchId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/files

### Add Batch File

- SDK Method: `sdk.production.addBatchFile`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body

`unknown`

#### Response Type

```ts
({ storedObject: { createdAt: string; entityId: null | string; entityType: "CUSTOMER" | "DELIVERY_PROOF" | "GOODS_RECEIPT" | "GOODS_RECEIPT_LINE" | "ITEM" | "ORDER" | "ORGANIZATION" | "PAYMENT_RECEIPT" | "PRODUCTION_BATCH" | "PRODUCTION_OPERATION" | "PRODUCTION_QC_CHECKPOINT" | "PURCHASE_ORDER" | "REPORT_RUN" | "SALES_INVOICE" | "STOCK_LOT" | "SUPPLIER" | "THIRD_PARTY_SHIPMENT" | "VENDOR_BILL"; id: string; mimeType: string; originalName: string; sizeBytes: number; status: "DELETED" | "PENDING" | "READY"; }; }) & ({ id: string; organizationId: string; storedObjectId: string; documentType: "B...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.addBatchFile("batchId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/production/batches/:batchId/files/:attachmentId

### Remove Batch File

- SDK Method: `sdk.production.removeBatchFile`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `attachmentId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.removeBatchFile("batchId", "attachmentId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/production/batches/{batchId}/files/{attachmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/customize-workflow

### Customize Batch Workflow

- SDK Method: `sdk.production.customizeBatchWorkflow`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workflowProfileId` | `string` | no | nullable |
| `reason` | `string` | no | - |
| `operations` | `({ sequence: number; operationCode: string; name: string; workCenterId: string; setupMinutes?: number; runMinutesPerUnit?: number; requir...` | no | - |
| `operations.sequence` | `number` | yes | - |
| `operations.operationCode` | `string` | yes | - |
| `operations.name` | `string` | yes | - |
| `operations.workCenterId` | `string` | yes | - |
| `operations.setupMinutes` | `number` | no | - |
| `operations.runMinutesPerUnit` | `number` | no | - |
| `operations.requiresQcGate` | `boolean` | no | - |
| `operations.qcChecklistTemplate` | `unknown` | no | - |
| `operations.instructions` | `string` | no | nullable |
| `qcCheckpoints` | `({ checkpointType?: "FINAL_RELEASE" \| "IN_PROCESS"; code: string; name: string; operationSequence?: null \| number; checklistTemplate?: un...` | no | - |
| `qcCheckpoints.checkpointType` | `"FINAL_RELEASE" \| "IN_PROCESS"` | no | enum: FINAL_RELEASE, IN_PROCESS |
| `qcCheckpoints.code` | `string` | yes | - |
| `qcCheckpoints.name` | `string` | yes | - |
| `qcCheckpoints.operationSequence` | `number` | no | nullable |
| `qcCheckpoints.checklistTemplate` | `unknown` | no | - |
| `qcCheckpoints.notes` | `string` | no | nullable |
| `requiresFinalQcRelease` | `boolean` | no | - |

#### Response Type

```ts
({ addons: ({ id: string; organizationId: string; productionBatchId: string; orderLineAddonId: null | string; addonGroupId: null | string; addonOptionId: null | string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; componentItemId: null | string; componentPackId: null | string; totalRequiredBaseQty: number; scrapAllowanceQty: number; operationSequence: null | number; productionInstructions: null | string; createdAt: string; })[]; bom: null | { code: string; id: string; name: string; version: number; }; childBatches: ({ actualOutputQty: numbe...
```

#### TypeScript SDK Example

```ts
const result = await sdk.production.customizeBatchWorkflow("batchId", {
  "workflowProfileId": "workflowprofile_01J9XYZ",
  "reason": "string",
  "operations": "string",
  "qcCheckpoints": "string",
  "requiresFinalQcRelease": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/customize-workflow" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "workflowProfileId": "workflowprofile_01J9XYZ",
  "reason": "string",
  "operations": "string",
  "qcCheckpoints": "string",
  "requiresFinalQcRelease": true
}'
```

## GET /api/v1/production/batches/:batchId/workflow-preview

### Preview Batch Workflow

- SDK Method: `sdk.production.previewBatchWorkflow`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionController` (`apps/api/src/production/production.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workflowProfileId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `batchId` | `string` | yes | - |
| `batchNumber` | `string` | yes | - |
| `status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `plannedOutputQty` | `number` | yes | - |
| `canCustomize` | `boolean` | yes | - |
| `workflowProfile` | `{ code: string; id: string; name: string; version: number; }` | yes | nullable |
| `workflowProfile.code` | `string` | yes | - |
| `workflowProfile.id` | `string` | yes | - |
| `workflowProfile.name` | `string` | yes | - |
| `workflowProfile.version` | `number` | yes | - |
| `totalMinutes` | `number` | yes | - |
| `qcGateCount` | `number` | yes | - |
| `costSummary` | `{ standardMaterialCostCents: number; simulatedLaborCostCents: number; simulatedMachineCostCents: number; simulatedOverheadCostCents: numb...` | yes | - |
| `costSummary.standardMaterialCostCents` | `number` | yes | - |
| `costSummary.simulatedLaborCostCents` | `number` | yes | - |
| `costSummary.simulatedMachineCostCents` | `number` | yes | - |
| `costSummary.simulatedOverheadCostCents` | `number` | yes | - |
| `costSummary.simulatedTotalCostCents` | `number` | yes | - |
| `operations` | `{ sequence: number; operationCode: string; name: string; workCenterId: string; workCenterCode: string; workCenterName: string; plannedSet...` | yes | - |
| `operations.sequence` | `number` | yes | - |
| `operations.operationCode` | `string` | yes | - |
| `operations.name` | `string` | yes | - |
| `operations.workCenterId` | `string` | yes | - |
| `operations.workCenterCode` | `string` | yes | - |
| `operations.workCenterName` | `string` | yes | - |
| `operations.plannedSetupMinutes` | `number` | yes | - |
| `operations.plannedRunMinutes` | `number` | yes | - |
| `operations.totalMinutes` | `number` | yes | - |
| `operations.requiresQcGate` | `boolean` | yes | - |
| `operations.laborCostCents` | `number` | yes | - |
| `operations.machineCostCents` | `number` | yes | - |
| `operations.overheadCostCents` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.production.previewBatchWorkflow("batchId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/workflow-preview" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
