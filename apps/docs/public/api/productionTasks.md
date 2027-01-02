# Production Tasks API Reference

> Scace REST API namespace `sdk.productionTasks` (API Reference) — 14 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.productionTasks`
- HTML URL: https://docs.scace.io/api/productionTasks
- Markdown URL: https://docs.scace.io/api/productionTasks.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/production/boms/:bomId/task-templates` | `sdk.productionTasks.listBomTemplates` | organization |
| PUT | `/api/v1/production/boms/:bomId/task-templates` | `sdk.productionTasks.replaceBomTemplates` | organization |
| GET | `/api/v1/production/routings/:routingId/operations/:operationId/task-templates` | `sdk.productionTasks.listRoutingOpTemplates` | organization |
| PUT | `/api/v1/production/routings/:routingId/operations/:operationId/task-templates` | `sdk.productionTasks.replaceRoutingOpTemplates` | organization |
| POST | `/api/v1/production/task-templates/preview` | `sdk.productionTasks.previewTemplates` | organization |
| GET | `/api/v1/production/batches/:batchId/tasks` | `sdk.productionTasks.getBatchTasks` | organization |
| POST | `/api/v1/production/batches/:batchId/tasks` | `sdk.productionTasks.createBatchTask` | organization |
| POST | `/api/v1/production/batches/:batchId/tasks/bulk-assign` | `sdk.productionTasks.bulkAssignTasks` | organization |
| PATCH | `/api/v1/production/batches/:batchId/tasks/:taskId` | `sdk.productionTasks.updateBatchTask` | organization |
| POST | `/api/v1/production/batches/:batchId/tasks/:taskId/start` | `sdk.productionTasks.startBatchTask` | organization |
| POST | `/api/v1/production/batches/:batchId/tasks/:taskId/complete` | `sdk.productionTasks.completeBatchTask` | organization |
| POST | `/api/v1/production/batches/:batchId/tasks/:taskId/reopen` | `sdk.productionTasks.reopenBatchTask` | organization |
| POST | `/api/v1/production/batches/:batchId/tasks/:taskId/waive` | `sdk.productionTasks.waiveBatchTask` | organization |
| GET | `/api/v1/production/batches/:batchId/task-events` | `sdk.productionTasks.listBatchTaskEvents` | organization |

## GET /api/v1/production/boms/:bomId/task-templates

### List Bom Templates

- SDK Method: `sdk.productionTasks.listBomTemplates`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `bomId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `bom` | `{ code: string; id: string; name: string; version: number; }` | yes | - |
| `bom.code` | `string` | yes | - |
| `bom.id` | `string` | yes | - |
| `bom.name` | `string` | yes | - |
| `bom.version` | `number` | yes | - |
| `items` | `({ subtasks: { id: string; organizationId: string; bomId: JsonValue; routingOperationId: JsonValue; parentTemplateId: JsonValue; sequence...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.listBomTemplates("bomId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/boms/{bomId}/task-templates" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/production/boms/:bomId/task-templates

### Replace Bom Templates

- SDK Method: `sdk.productionTasks.replaceBomTemplates`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `bomId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `templates` | `({ id?: string; sequence?: number; title: string; instructions?: null \| string; estimatedMinutes?: number; isRequired?: boolean; defaultR...` | yes | - |
| `templates.id` | `string` | no | - |
| `templates.sequence` | `number` | no | - |
| `templates.title` | `string` | yes | - |
| `templates.instructions` | `string` | no | nullable |
| `templates.estimatedMinutes` | `number` | no | - |
| `templates.isRequired` | `boolean` | no | - |
| `templates.defaultRoleHint` | `string` | no | nullable |
| `templates.isActive` | `boolean` | no | - |
| `templates.subtasks` | `({ id?: JsonValue; sequence?: JsonValue; title: string; instructions?: JsonValue; estimatedMinutes?: JsonValue; isRequired?: JsonValue \| ...` | no | - |
| `templates.subtasks.id` | `JsonValue` | no | - |
| `templates.subtasks.sequence` | `JsonValue` | no | - |
| `templates.subtasks.title` | `string` | yes | - |
| `templates.subtasks.instructions` | `JsonValue` | no | - |
| `templates.subtasks.estimatedMinutes` | `JsonValue` | no | - |
| `templates.subtasks.isRequired` | `JsonValue \| boolean` | no | - |
| `templates.subtasks.defaultRoleHint` | `JsonValue` | no | - |
| `templates.subtasks.isActive` | `JsonValue \| boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `bom` | `{ code: string; id: string; name: string; version: number; }` | yes | - |
| `bom.code` | `string` | yes | - |
| `bom.id` | `string` | yes | - |
| `bom.name` | `string` | yes | - |
| `bom.version` | `number` | yes | - |
| `items` | `({ subtasks: { id: string; organizationId: string; bomId: JsonValue; routingOperationId: JsonValue; parentTemplateId: JsonValue; sequence...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.replaceBomTemplates("bomId", {
  "templates": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/production/boms/{bomId}/task-templates" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "templates": "string"
}'
```

## GET /api/v1/production/routings/:routingId/operations/:operationId/task-templates

### List Routing Op Templates

- SDK Method: `sdk.productionTasks.listRoutingOpTemplates`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `routingId` | `string` |
| `operationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `operation` | `{ id: string; name: string; operationCode: string; routingId: string; sequence: number; }` | yes | - |
| `operation.id` | `string` | yes | - |
| `operation.name` | `string` | yes | - |
| `operation.operationCode` | `string` | yes | - |
| `operation.routingId` | `string` | yes | - |
| `operation.sequence` | `number` | yes | - |
| `items` | `({ subtasks: { id: string; organizationId: string; bomId: JsonValue; routingOperationId: JsonValue; parentTemplateId: JsonValue; sequence...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.listRoutingOpTemplates("routingId", "operationId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/routings/{routingId}/operations/{operationId}/task-templates" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/production/routings/:routingId/operations/:operationId/task-templates

### Replace Routing Op Templates

- SDK Method: `sdk.productionTasks.replaceRoutingOpTemplates`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `routingId` | `string` |
| `operationId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `templates` | `({ id?: string; sequence?: number; title: string; instructions?: null \| string; estimatedMinutes?: number; isRequired?: boolean; defaultR...` | yes | - |
| `templates.id` | `string` | no | - |
| `templates.sequence` | `number` | no | - |
| `templates.title` | `string` | yes | - |
| `templates.instructions` | `string` | no | nullable |
| `templates.estimatedMinutes` | `number` | no | - |
| `templates.isRequired` | `boolean` | no | - |
| `templates.defaultRoleHint` | `string` | no | nullable |
| `templates.isActive` | `boolean` | no | - |
| `templates.subtasks` | `({ id?: JsonValue; sequence?: JsonValue; title: string; instructions?: JsonValue; estimatedMinutes?: JsonValue; isRequired?: JsonValue \| ...` | no | - |
| `templates.subtasks.id` | `JsonValue` | no | - |
| `templates.subtasks.sequence` | `JsonValue` | no | - |
| `templates.subtasks.title` | `string` | yes | - |
| `templates.subtasks.instructions` | `JsonValue` | no | - |
| `templates.subtasks.estimatedMinutes` | `JsonValue` | no | - |
| `templates.subtasks.isRequired` | `JsonValue \| boolean` | no | - |
| `templates.subtasks.defaultRoleHint` | `JsonValue` | no | - |
| `templates.subtasks.isActive` | `JsonValue \| boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `operation` | `{ id: string; name: string; operationCode: string; routingId: string; sequence: number; }` | yes | - |
| `operation.id` | `string` | yes | - |
| `operation.name` | `string` | yes | - |
| `operation.operationCode` | `string` | yes | - |
| `operation.routingId` | `string` | yes | - |
| `operation.sequence` | `number` | yes | - |
| `items` | `({ subtasks: { id: string; organizationId: string; bomId: JsonValue; routingOperationId: JsonValue; parentTemplateId: JsonValue; sequence...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.replaceRoutingOpTemplates("routingId", "operationId", {
  "templates": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/production/routings/{routingId}/operations/{operationId}/task-templates" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "templates": "string"
}'
```

## POST /api/v1/production/task-templates/preview

### Preview Templates

- SDK Method: `sdk.productionTasks.previewTemplates`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `bomId` | `string` | no | nullable |
| `routingId` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ id: string; sourceTemplateId: string; sourceType: "AD_HOC" \| "RECIPE" \| "ROUTING_OPERATION"; routingOperationId: null \| string; operat...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.sourceTemplateId` | `string` | yes | - |
| `items.sourceType` | `"AD_HOC" \| "RECIPE" \| "ROUTING_OPERATION"` | yes | enum: AD_HOC, RECIPE, ROUTING_OPERATION |
| `items.routingOperationId` | `string` | yes | nullable |
| `items.operationCode` | `string` | yes | nullable |
| `items.operationName` | `string` | yes | nullable |
| `items.sequence` | `number` | yes | - |
| `items.title` | `string` | yes | - |
| `items.instructions` | `string` | yes | nullable |
| `items.estimatedMinutes` | `number` | yes | - |
| `items.isRequired` | `boolean` | yes | - |
| `items.defaultRoleHint` | `string` | yes | nullable |
| `items.subtasks` | `({ id: string; sourceTemplateId: string; sequence: number; title: string; instructions: null \| string; estimatedMinutes: number; isRequir...` | yes | - |
| `items.subtasks.id` | `string` | yes | - |
| `items.subtasks.sourceTemplateId` | `string` | yes | - |
| `items.subtasks.sequence` | `number` | yes | - |
| `items.subtasks.title` | `string` | yes | - |
| `items.subtasks.instructions` | `string` | yes | nullable |
| `items.subtasks.estimatedMinutes` | `number` | yes | - |
| `items.subtasks.isRequired` | `boolean` | yes | - |
| `items.subtasks.defaultRoleHint` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.previewTemplates({
  "bomId": "bom_01J9XYZ",
  "routingId": "routing_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/task-templates/preview" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "bomId": "bom_01J9XYZ",
  "routingId": "routing_01J9XYZ"
}'
```

## GET /api/v1/production/batches/:batchId/tasks

### Get Batch Tasks

- SDK Method: `sdk.productionTasks.getBatchTasks`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `batch` | `{ batchNumber: string; id: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; }` | yes | - |
| `batch.batchNumber` | `string` | yes | - |
| `batch.id` | `string` | yes | - |
| `batch.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `items` | `(({ assignedStaff: null \| { displayName: string; employeeCode: JsonValue; id: string; jobTitle: JsonValue; }; completedByStaff: null \| { ...` | yes | - |
| `summary` | `{ totalTasks: number; topLevelTotal: number; subtaskTotal: number; requiredTotal: number; requiredDone: number; requiredOpen: number; una...` | yes | - |
| `summary.totalTasks` | `number` | yes | - |
| `summary.topLevelTotal` | `number` | yes | - |
| `summary.subtaskTotal` | `number` | yes | - |
| `summary.requiredTotal` | `number` | yes | - |
| `summary.requiredDone` | `number` | yes | - |
| `summary.requiredOpen` | `number` | yes | - |
| `summary.unassignedCount` | `number` | yes | - |
| `summary.doneCount` | `number` | yes | - |
| `summary.waivedCount` | `number` | yes | - |
| `summary.inProgressCount` | `number` | yes | - |
| `summary.todoCount` | `number` | yes | - |
| `summary.canCompleteBatch` | `boolean` | yes | - |
| `summary.blockingItems` | `({ id: string; parentTaskId: null \| string; parentTitle: null \| string; title: string; status: "CANCELLED" \| "DONE" \| "IN_PROGRESS" \| "TO...` | yes | - |
| `summary.blockingItems.id` | `string` | yes | - |
| `summary.blockingItems.parentTaskId` | `string` | yes | nullable |
| `summary.blockingItems.parentTitle` | `string` | yes | nullable |
| `summary.blockingItems.title` | `string` | yes | - |
| `summary.blockingItems.status` | `"CANCELLED" \| "DONE" \| "IN_PROGRESS" \| "TODO" \| "WAIVED"` | yes | enum: CANCELLED, DONE, IN_PROGRESS, TODO, WAIVED |
| `summary.blockingItems.isRequired` | `boolean` | yes | - |
| `summary.blockingItems.sourceType` | `"AD_HOC" \| "RECIPE" \| "ROUTING_OPERATION"` | yes | enum: AD_HOC, RECIPE, ROUTING_OPERATION |
| `summary.blockingItems.productionOperationId` | `string` | yes | nullable |
| `summary.blockingItems.assignedStaff` | `{ id: string; displayName: string; employeeCode: JsonValue; jobTitle: JsonValue; }` | yes | nullable |
| `summary.blockingItems.assignedStaff.id` | `string` | yes | - |
| `summary.blockingItems.assignedStaff.displayName` | `string` | yes | - |
| `summary.blockingItems.assignedStaff.employeeCode` | `JsonValue` | yes | - |
| `summary.blockingItems.assignedStaff.jobTitle` | `JsonValue` | yes | - |
| `summary.blockingItems.dueAt` | `string` | yes | nullable |
| `summary.blockingItems.workItemId` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.getBatchTasks("batchId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/tasks" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/batches/:batchId/tasks

### Create Batch Task

- SDK Method: `sdk.productionTasks.createBatchTask`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `parentTaskId` | `string` | no | nullable |
| `productionOperationId` | `string` | no | nullable |
| `title` | `string` | yes | - |
| `instructions` | `string` | no | nullable |
| `estimatedMinutes` | `number` | no | - |
| `isRequired` | `boolean` | no | - |
| `assignedStaffId` | `string` | no | nullable |
| `dueAt` | `string` | no | nullable |
| `sequence` | `number` | no | - |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; completedByStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; subtasks: (({ assignedStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; completedByStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; }) & ({ id: string; organizationId: string; productionBatchId: string; productionOperationId: null | string; sourceTemplat...
```

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.createBatchTask("batchId", {
  "parentTaskId": "parenttask_01J9XYZ",
  "productionOperationId": "productionoperation_01J9XYZ",
  "title": "string",
  "instructions": "string",
  "estimatedMinutes": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/tasks" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "parentTaskId": "parenttask_01J9XYZ",
  "productionOperationId": "productionoperation_01J9XYZ",
  "title": "string",
  "instructions": "string",
  "estimatedMinutes": 1
}'
```

## POST /api/v1/production/batches/:batchId/tasks/bulk-assign

### Bulk Assign Tasks

- SDK Method: `sdk.productionTasks.bulkAssignTasks`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `taskIds` | `string[]` | yes | - |
| `assignedStaffId` | `string` | yes | nullable |
| `applyToSubtasks` | `boolean` | no | - |
| `note` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `updatedCount` | `number` | yes | - |
| `assignedStaffId` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.bulkAssignTasks("batchId", {
  "taskIds": [
    "string"
  ],
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "applyToSubtasks": true,
  "note": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/tasks/bulk-assign" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "taskIds": [
    "string"
  ],
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "applyToSubtasks": true,
  "note": "string"
}'
```

## PATCH /api/v1/production/batches/:batchId/tasks/:taskId

### Update Batch Task

- SDK Method: `sdk.productionTasks.updateBatchTask`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `taskId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `instructions` | `string` | no | nullable |
| `estimatedMinutes` | `number` | no | - |
| `isRequired` | `boolean` | no | - |
| `assignedStaffId` | `string` | no | nullable |
| `dueAt` | `string` | no | nullable |
| `applyToSubtasks` | `boolean` | no | - |
| `note` | `string` | no | nullable |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; completedByStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; subtasks: (({ assignedStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; completedByStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; }) & ({ id: string; organizationId: string; productionBatchId: string; productionOperationId: null | string; sourceTemplat...
```

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.updateBatchTask("batchId", "taskId", {
  "title": "string",
  "instructions": "string",
  "estimatedMinutes": 1,
  "isRequired": true,
  "assignedStaffId": "assignedstaff_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/production/batches/{batchId}/tasks/{taskId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "instructions": "string",
  "estimatedMinutes": 1,
  "isRequired": true,
  "assignedStaffId": "assignedstaff_01J9XYZ"
}'
```

## POST /api/v1/production/batches/:batchId/tasks/:taskId/start

### Start Batch Task

- SDK Method: `sdk.productionTasks.startBatchTask`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `taskId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `note` | `string` | no | nullable |
| `completionNotes` | `string` | no | nullable |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; completedByStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; subtasks: (({ assignedStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; completedByStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; }) & ({ id: string; organizationId: string; productionBatchId: string; productionOperationId: null | string; sourceTemplat...
```

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.startBatchTask("batchId", "taskId", {
  "note": "string",
  "completionNotes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/tasks/{taskId}/start" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "note": "string",
  "completionNotes": "string"
}'
```

## POST /api/v1/production/batches/:batchId/tasks/:taskId/complete

### Complete Batch Task

- SDK Method: `sdk.productionTasks.completeBatchTask`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `taskId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `note` | `string` | no | nullable |
| `completionNotes` | `string` | no | nullable |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; completedByStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; subtasks: (({ assignedStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; completedByStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; }) & ({ id: string; organizationId: string; productionBatchId: string; productionOperationId: null | string; sourceTemplat...
```

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.completeBatchTask("batchId", "taskId", {
  "note": "string",
  "completionNotes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/tasks/{taskId}/complete" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "note": "string",
  "completionNotes": "string"
}'
```

## POST /api/v1/production/batches/:batchId/tasks/:taskId/reopen

### Reopen Batch Task

- SDK Method: `sdk.productionTasks.reopenBatchTask`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `taskId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `note` | `string` | no | nullable |
| `completionNotes` | `string` | no | nullable |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; completedByStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; subtasks: (({ assignedStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; completedByStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; }) & ({ id: string; organizationId: string; productionBatchId: string; productionOperationId: null | string; sourceTemplat...
```

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.reopenBatchTask("batchId", "taskId", {
  "note": "string",
  "completionNotes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/tasks/{taskId}/reopen" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "note": "string",
  "completionNotes": "string"
}'
```

## POST /api/v1/production/batches/:batchId/tasks/:taskId/waive

### Waive Batch Task

- SDK Method: `sdk.productionTasks.waiveBatchTask`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |
| `taskId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | yes | - |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; completedByStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; }; subtasks: (({ assignedStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; completedByStaff: null | { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; }; }) & ({ id: string; organizationId: string; productionBatchId: string; productionOperationId: null | string; sourceTemplat...
```

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.waiveBatchTask("batchId", "taskId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/batches/{batchId}/tasks/{taskId}/waive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/production/batches/:batchId/task-events

### List Batch Task Events

- SDK Method: `sdk.productionTasks.listBatchTaskEvents`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionTasksController` (`apps/api/src/production/production-tasks.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `batchId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `taskId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ actorStaff: null \| { displayName: string; employeeCode: JsonValue; id: string; jobTitle: JsonValue; }; batchTask: { id: string; paren...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.productionTasks.listBatchTaskEvents("batchId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/batches/{batchId}/task-events" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
