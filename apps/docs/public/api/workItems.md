# Work Items & Tasks API Reference

> Scace REST API namespace `sdk.workItems` (Workforce & Operations) — 17 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.workItems`
- HTML URL: https://docs.scace.io/api/workItems
- Markdown URL: https://docs.scace.io/api/workItems.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/work-items` | `sdk.workItems.createWorkItem` | organization |
| POST | `/api/v1/work-items/sync-from-operation/:operationId` | `sdk.workItems.syncFromProductionOperation` | organization |
| POST | `/api/v1/work-items/sync-from-staff-job/:staffJobId` | `sdk.workItems.syncFromStaffJob` | organization |
| GET | `/api/v1/work-items/my-queue` | `sdk.workItems.getMyWorkQueue` | organization |
| GET | `/api/v1/work-items` | `sdk.workItems.listWorkItems` | organization |
| GET | `/api/v1/work-items/:workItemId` | `sdk.workItems.getWorkItem` | organization |
| PATCH | `/api/v1/work-items/:workItemId` | `sdk.workItems.updateWorkItem` | organization |
| PATCH | `/api/v1/work-items/:workItemId/assign` | `sdk.workItems.assignWorkItem` | organization |
| PATCH | `/api/v1/work-items/:workItemId/status` | `sdk.workItems.updateWorkItemStatus` | organization |
| POST | `/api/v1/work-items/:workItemId/submit-review` | `sdk.workItems.submitForReview` | organization |
| POST | `/api/v1/work-items/:workItemId/review` | `sdk.workItems.reviewWorkItem` | organization |
| POST | `/api/v1/work-items/:workItemId/dependencies` | `sdk.workItems.addDependency` | organization |
| DELETE | `/api/v1/work-items/:workItemId/dependencies/:dependsOnWorkItemId` | `sdk.workItems.removeDependency` | organization |
| POST | `/api/v1/work-items/:workItemId/time-entries/start` | `sdk.workItems.startTimer` | organization |
| POST | `/api/v1/work-items/:workItemId/time-entries/:entryId/stop` | `sdk.workItems.stopTimer` | organization |
| POST | `/api/v1/work-items/:workItemId/time-entries` | `sdk.workItems.logTime` | organization |
| POST | `/api/v1/work-items/:workItemId/comments` | `sdk.workItems.addComment` | organization |

## POST /api/v1/work-items

### Create Work Item

- SDK Method: `sdk.workItems.createWorkItem`
- Auth Mode: `organization`
- Required Permissions: `workItem:[create]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemNumber` | `string` | no | - |
| `title` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `sourceType` | `"DELIVERY" \| "GENERAL" \| "MAINTENANCE" \| "PRODUCTION_OPERATION" \| "QUALITY_CHECK" \| "STAFF_JOB"` | no | enum: DELIVERY, GENERAL, MAINTENANCE, PRODUCTION_OPERATION, QUALITY_CHECK, STAFF_JOB |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `locationId` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `teamId` | `string` | no | nullable |
| `assignedStaffId` | `string` | no | nullable |
| `staffShiftId` | `string` | no | nullable |
| `workCenterId` | `string` | no | nullable |
| `productionBatchId` | `string` | no | nullable |
| `productionOperationId` | `string` | no | nullable |
| `staffJobId` | `string` | no | nullable |
| `fulfillmentId` | `string` | no | nullable |
| `orderId` | `string` | no | nullable |
| `parentWorkItemId` | `string` | no | nullable |
| `requiredSkills` | `string[]` | no | - |
| `tags` | `string[]` | no | - |
| `checklist` | `{ id: string; label: string; done: boolean; }[]` | no | nullable |
| `checklist.id` | `string` | yes | - |
| `checklist.label` | `string` | yes | - |
| `checklist.done` | `boolean` | yes | - |
| `estimatedMinutes` | `number` | no | - |
| `scheduledStartAt` | `string` | no | nullable |
| `scheduledEndAt` | `string` | no | nullable |
| `dueAt` | `string` | no | nullable |
| `dependsOnWorkItemIds` | `string[]` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; }; blockingFor: ({ workItem: { id: string; itemNumber: string; status: JsonValue; title: string; }; } & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; })[]; comments: (({ authorStaff: null | { displayName: JsonValue; id: JsonValue; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string;...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.createWorkItem({
  "itemNumber": "string",
  "title": "string",
  "description": "string",
  "sourceType": "DELIVERY",
  "priority": "HIGH"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemNumber": "string",
  "title": "string",
  "description": "string",
  "sourceType": "DELIVERY",
  "priority": "HIGH"
}'
```

## POST /api/v1/work-items/sync-from-operation/:operationId

### Sync From Production Operation

- SDK Method: `sdk.workItems.syncFromProductionOperation`
- Auth Mode: `organization`
- Required Permissions: `workItem:[create]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `operationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `assignedStaffId` | `string` | no | nullable |
| `staffShiftId` | `string` | no | nullable |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `dueAt` | `string` | no | nullable |
| `requiredSkills` | `string[]` | no | - |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; }; blockingFor: ({ workItem: { id: string; itemNumber: string; status: JsonValue; title: string; }; } & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; })[]; comments: (({ authorStaff: null | { displayName: JsonValue; id: JsonValue; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string;...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.syncFromProductionOperation("operationId", {
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "staffShiftId": "staffshift_01J9XYZ",
  "priority": "HIGH",
  "dueAt": "2026-12-31T00:00:00.000Z",
  "requiredSkills": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items/sync-from-operation/{operationId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "staffShiftId": "staffshift_01J9XYZ",
  "priority": "HIGH",
  "dueAt": "2026-12-31T00:00:00.000Z",
  "requiredSkills": [
    "string"
  ]
}'
```

## POST /api/v1/work-items/sync-from-staff-job/:staffJobId

### Sync From Staff Job

- SDK Method: `sdk.workItems.syncFromStaffJob`
- Auth Mode: `organization`
- Required Permissions: `workItem:[create]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffJobId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `estimatedMinutes` | `number` | no | - |
| `staffShiftId` | `string` | no | nullable |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; }; blockingFor: ({ workItem: { id: string; itemNumber: string; status: JsonValue; title: string; }; } & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; })[]; comments: (({ authorStaff: null | { displayName: JsonValue; id: JsonValue; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string;...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.syncFromStaffJob("staffJobId", {
  "priority": "HIGH",
  "estimatedMinutes": 1,
  "staffShiftId": "staffshift_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items/sync-from-staff-job/{staffJobId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "priority": "HIGH",
  "estimatedMinutes": 1,
  "staffShiftId": "staffshift_01J9XYZ"
}'
```

## GET /api/v1/work-items/my-queue

### Get My Work Queue

- SDK Method: `sdk.workItems.getMyWorkQueue`
- Auth Mode: `organization`
- Required Permissions: `workItem:[read]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"BACKLOG" \| "BLOCKED" \| "CANCELLED" \| "DONE" \| "IN_PROGRESS" \| "IN_REVIEW" \| "TODO"` | no | enum: BACKLOG, BLOCKED, CANCELLED, DONE, IN_PROGRESS, IN_REVIEW, TODO |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `null` | yes | nullable |
| `items` | `never[]` | yes | - |
| `displayName` | `undefined` | no | - |
| `} \| { staffId` | `string` | yes | - |
| `displayName` | `string` | yes | - |
| `items` | `(({ assignedStaff: null \| { displayName: JsonValue; employeeCode: JsonValue; id: JsonValue; jobTitle: JsonValue; skills: JsonValue; }; de...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.getMyWorkQueue({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-items/my-queue" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/work-items

### List Work Items

- SDK Method: `sdk.workItems.listWorkItems`
- Auth Mode: `organization`
- Required Permissions: `workItem:[read]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `sourceType` | `"DELIVERY" \| "GENERAL" \| "MAINTENANCE" \| "PRODUCTION_OPERATION" \| "QUALITY_CHECK" \| "STAFF_JOB"` | no | enum: DELIVERY, GENERAL, MAINTENANCE, PRODUCTION_OPERATION, QUALITY_CHECK, STAFF_JOB |
| `status` | `"BACKLOG" \| "BLOCKED" \| "CANCELLED" \| "DONE" \| "IN_PROGRESS" \| "IN_REVIEW" \| "TODO"` | no | enum: BACKLOG, BLOCKED, CANCELLED, DONE, IN_PROGRESS, IN_REVIEW, TODO |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `assignedStaffId` | `string` | no | - |
| `departmentId` | `string` | no | - |
| `teamId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `workCenterId` | `string` | no | - |
| `productionBatchId` | `string` | no | - |
| `productionOperationId` | `string` | no | - |
| `staffJobId` | `string` | no | - |
| `fulfillmentId` | `string` | no | - |
| `staffShiftId` | `string` | no | - |
| `slaBreached` | `"false" \| "true"` | no | enum: false, true |
| `dueBefore` | `string` | no | - |
| `dueAfter` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ assignedStaff: null \| { displayName: string; employeeCode: JsonValue; id: string; jobTitle: JsonValue; skills: JsonValue[]; }; depart...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.listWorkItems({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-items" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/work-items/:workItemId

### Get Work Item

- SDK Method: `sdk.workItems.getWorkItem`
- Auth Mode: `organization`
- Required Permissions: `workItem:[read]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; }; blockingFor: ({ workItem: { id: string; itemNumber: string; status: JsonValue; title: string; }; } & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; })[]; comments: (({ authorStaff: null | { displayName: JsonValue; id: JsonValue; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string;...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.getWorkItem("workItemId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-items/{workItemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/work-items/:workItemId

### Update Work Item

- SDK Method: `sdk.workItems.updateWorkItem`
- Auth Mode: `organization`
- Required Permissions: `workItem:[update]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `description` | `string` | no | nullable |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `locationId` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `teamId` | `string` | no | nullable |
| `staffShiftId` | `string` | no | nullable |
| `workCenterId` | `string` | no | nullable |
| `requiredSkills` | `string[]` | no | - |
| `tags` | `string[]` | no | - |
| `checklist` | `{ id: string; label: string; done: boolean; }[]` | no | nullable |
| `checklist.id` | `string` | yes | - |
| `checklist.label` | `string` | yes | - |
| `checklist.done` | `boolean` | yes | - |
| `estimatedMinutes` | `number` | no | - |
| `scheduledStartAt` | `string` | no | nullable |
| `scheduledEndAt` | `string` | no | nullable |
| `dueAt` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; }; blockingFor: ({ workItem: { id: string; itemNumber: string; status: JsonValue; title: string; }; } & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; })[]; comments: (({ authorStaff: null | { displayName: JsonValue; id: JsonValue; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string;...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.updateWorkItem("workItemId", {
  "title": "string",
  "description": "string",
  "priority": "HIGH",
  "locationId": "location_01J9XYZ",
  "departmentId": "department_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/work-items/{workItemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "description": "string",
  "priority": "HIGH",
  "locationId": "location_01J9XYZ",
  "departmentId": "department_01J9XYZ"
}'
```

## PATCH /api/v1/work-items/:workItemId/assign

### Assign Work Item

- SDK Method: `sdk.workItems.assignWorkItem`
- Auth Mode: `organization`
- Required Permissions: `workItem:[assign]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `assignedStaffId` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `teamId` | `string` | no | nullable |
| `staffShiftId` | `string` | no | nullable |
| `strictSkillCheck` | `boolean` | no | - |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; }; blockingFor: ({ workItem: { id: string; itemNumber: string; status: JsonValue; title: string; }; } & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; })[]; comments: (({ authorStaff: null | { displayName: JsonValue; id: JsonValue; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string;...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.assignWorkItem("workItemId", {
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "departmentId": "department_01J9XYZ",
  "teamId": "team_01J9XYZ",
  "staffShiftId": "staffshift_01J9XYZ",
  "strictSkillCheck": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/work-items/{workItemId}/assign" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "departmentId": "department_01J9XYZ",
  "teamId": "team_01J9XYZ",
  "staffShiftId": "staffshift_01J9XYZ",
  "strictSkillCheck": true
}'
```

## PATCH /api/v1/work-items/:workItemId/status

### Update Work Item Status

- SDK Method: `sdk.workItems.updateWorkItemStatus`
- Auth Mode: `organization`
- Required Permissions: `workItem:[update]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"BACKLOG" \| "BLOCKED" \| "CANCELLED" \| "DONE" \| "IN_PROGRESS" \| "IN_REVIEW" \| "TODO"` | yes | enum: BACKLOG, BLOCKED, CANCELLED, DONE, IN_PROGRESS, IN_REVIEW, TODO |
| `blockedReason` | `string` | no | nullable |
| `completionNotes` | `string` | no | nullable |
| `completionOutcome` | `"CANCELLED" \| "LATE" \| "ON_TIME" \| "REWORK"` | no | nullable; enum: CANCELLED, LATE, ON_TIME, REWORK |
| `syncLinkedEntity` | `boolean` | no | - |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; }; blockingFor: ({ workItem: { id: string; itemNumber: string; status: JsonValue; title: string; }; } & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; })[]; comments: (({ authorStaff: null | { displayName: JsonValue; id: JsonValue; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string;...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.updateWorkItemStatus("workItemId", {
  "status": "BACKLOG",
  "blockedReason": "string",
  "completionNotes": "string",
  "completionOutcome": "CANCELLED",
  "syncLinkedEntity": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/work-items/{workItemId}/status" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "BACKLOG",
  "blockedReason": "string",
  "completionNotes": "string",
  "completionOutcome": "CANCELLED",
  "syncLinkedEntity": true
}'
```

## POST /api/v1/work-items/:workItemId/submit-review

### Submit For Review

- SDK Method: `sdk.workItems.submitForReview`
- Auth Mode: `organization`
- Required Permissions: `workItem:[submitReview]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `completionNotes` | `string` | no | nullable |
| `waiveChecklist` | `boolean` | no | - |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; }; blockingFor: ({ workItem: { id: string; itemNumber: string; status: JsonValue; title: string; }; } & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; })[]; comments: (({ authorStaff: null | { displayName: JsonValue; id: JsonValue; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string;...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.submitForReview("workItemId", {
  "staffId": "staff_01J9XYZ",
  "completionNotes": "string",
  "waiveChecklist": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items/{workItemId}/submit-review" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ",
  "completionNotes": "string",
  "waiveChecklist": true
}'
```

## POST /api/v1/work-items/:workItemId/review

### Review Work Item

- SDK Method: `sdk.workItems.reviewWorkItem`
- Auth Mode: `organization`
- Required Permissions: `workItem:[approve]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `decision` | `"APPROVE" \| "REJECT"` | yes | enum: APPROVE, REJECT |
| `note` | `string` | no | nullable |
| `targetStatus` | `"IN_PROGRESS" \| "TODO"` | no | enum: IN_PROGRESS, TODO |
| `completionOutcome` | `"CANCELLED" \| "LATE" \| "ON_TIME" \| "REWORK"` | no | nullable; enum: CANCELLED, LATE, ON_TIME, REWORK |
| `syncLinkedEntity` | `boolean` | no | - |

#### Response Type

```ts
({ assignedStaff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; }; blockingFor: ({ workItem: { id: string; itemNumber: string; status: JsonValue; title: string; }; } & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; })[]; comments: (({ authorStaff: null | { displayName: JsonValue; id: JsonValue; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string;...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.reviewWorkItem("workItemId", {
  "decision": "APPROVE",
  "note": "string",
  "targetStatus": "IN_PROGRESS",
  "completionOutcome": "CANCELLED",
  "syncLinkedEntity": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items/{workItemId}/review" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "decision": "APPROVE",
  "note": "string",
  "targetStatus": "IN_PROGRESS",
  "completionOutcome": "CANCELLED",
  "syncLinkedEntity": true
}'
```

## POST /api/v1/work-items/:workItemId/dependencies

### Add Dependency

- SDK Method: `sdk.workItems.addDependency`
- Auth Mode: `organization`
- Required Permissions: `workItem:[update]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `dependsOnWorkItemId` | `string` | yes | - |

#### Response Type

```ts
({ dependsOnWorkItem: { id: string; itemNumber: string; status: "BACKLOG" | "BLOCKED" | "CANCELLED" | "DONE" | "IN_PROGRESS" | "IN_REVIEW" | "TODO"; title: string; }; }) & { id: string; organizationId: string; workItemId: string; dependsOnWorkItemId: string; dependencyType: "FINISH_TO_START"; createdAt: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.addDependency("workItemId", {
  "dependsOnWorkItemId": "dependsonworkitem_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items/{workItemId}/dependencies" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "dependsOnWorkItemId": "dependsonworkitem_01J9XYZ"
}'
```

## DELETE /api/v1/work-items/:workItemId/dependencies/:dependsOnWorkItemId

### Remove Dependency

- SDK Method: `sdk.workItems.removeDependency`
- Auth Mode: `organization`
- Required Permissions: `workItem:[update]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |
| `dependsOnWorkItemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `removed` | `boolean` | yes | - |
| `workItemId` | `string` | yes | - |
| `dependsOnWorkItemId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.removeDependency("workItemId", "dependsOnWorkItemId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/work-items/{workItemId}/dependencies/{dependsOnWorkItemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/work-items/:workItemId/time-entries/start

### Start Timer

- SDK Method: `sdk.workItems.startTimer`
- Auth Mode: `organization`
- Required Permissions: `workItem:[logTime]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `startedAt` | `string` | no | - |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
{ staff: { displayName: string; id: string; }; } & ({ id: string; organizationId: string; workItemId: string; staffId: string; userId: null | string; startedAt: string; endedAt: null | string; durationMinutes: number; isRunning: boolean; notes: null | string; productionTimeLogId: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.startTimer("workItemId", {
  "staffId": "staff_01J9XYZ",
  "startedAt": "2026-12-31T00:00:00.000Z",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items/{workItemId}/time-entries/start" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ",
  "startedAt": "2026-12-31T00:00:00.000Z",
  "notes": "string"
}'
```

## POST /api/v1/work-items/:workItemId/time-entries/:entryId/stop

### Stop Timer

- SDK Method: `sdk.workItems.stopTimer`
- Auth Mode: `organization`
- Required Permissions: `workItem:[logTime]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |
| `entryId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `endedAt` | `string` | no | - |
| `notes` | `string` | no | nullable |
| `syncToProductionTimeLog` | `boolean` | no | - |
| `logType` | `"REWORK" \| "RUN" \| "SETUP"` | no | enum: REWORK, RUN, SETUP |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `workItemId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `userId` | `string` | yes | nullable |
| `startedAt` | `string` | yes | - |
| `endedAt` | `string` | yes | nullable |
| `durationMinutes` | `number` | yes | - |
| `isRunning` | `boolean` | yes | - |
| `notes` | `string` | yes | nullable |
| `productionTimeLogId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.stopTimer("workItemId", "entryId", {
  "endedAt": "2026-12-31T00:00:00.000Z",
  "notes": "string",
  "syncToProductionTimeLog": true,
  "logType": "REWORK"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items/{workItemId}/time-entries/{entryId}/stop" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "endedAt": "2026-12-31T00:00:00.000Z",
  "notes": "string",
  "syncToProductionTimeLog": true,
  "logType": "REWORK"
}'
```

## POST /api/v1/work-items/:workItemId/time-entries

### Log Time

- SDK Method: `sdk.workItems.logTime`
- Auth Mode: `organization`
- Required Permissions: `workItem:[logTime]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `startedAt` | `string` | no | - |
| `endedAt` | `string` | no | - |
| `durationMinutes` | `number` | yes | - |
| `notes` | `string` | no | nullable |
| `syncToProductionTimeLog` | `boolean` | no | - |
| `logType` | `"REWORK" \| "RUN" \| "SETUP"` | no | enum: REWORK, RUN, SETUP |

#### Response Type

```ts
{ staff: { displayName: string; id: string; }; } & ({ id: string; organizationId: string; workItemId: string; staffId: string; userId: null | string; startedAt: string; endedAt: null | string; durationMinutes: number; isRunning: boolean; notes: null | string; productionTimeLogId: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.logTime("workItemId", {
  "staffId": "staff_01J9XYZ",
  "startedAt": "2026-12-31T00:00:00.000Z",
  "endedAt": "2026-12-31T00:00:00.000Z",
  "durationMinutes": 1,
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items/{workItemId}/time-entries" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ",
  "startedAt": "2026-12-31T00:00:00.000Z",
  "endedAt": "2026-12-31T00:00:00.000Z",
  "durationMinutes": 1,
  "notes": "string"
}'
```

## POST /api/v1/work-items/:workItemId/comments

### Add Comment

- SDK Method: `sdk.workItems.addComment`
- Auth Mode: `organization`
- Required Permissions: `workItem:[update]`
- Controller: `WorkItemsController` (`apps/api/src/work-items/work-items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workItemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `body` | `string` | yes | - |

#### Response Type

```ts
({ authorStaff: null | { displayName: string; id: string; }; }) & ({ id: string; organizationId: string; workItemId: string; authorUserId: null | string; authorStaffId: null | string; body: string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.workItems.addComment("workItemId", {
  "body": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-items/{workItemId}/comments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "body": "string"
}'
```
