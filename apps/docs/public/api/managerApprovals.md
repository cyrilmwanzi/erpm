# Manager Approvals & Inbox API Reference

> Scace REST API namespace `sdk.managerApprovals` (Workforce & Operations) — 3 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.managerApprovals`
- HTML URL: https://docs.scace.io/api/managerApprovals
- Markdown URL: https://docs.scace.io/api/managerApprovals.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/manager-approvals` | `sdk.managerApprovals.listApprovals` | organization |
| GET | `/api/v1/manager-approvals/summary` | `sdk.managerApprovals.getApprovalsSummary` | organization |
| POST | `/api/v1/manager-approvals/batch-decide` | `sdk.managerApprovals.batchDecide` | organization |

## GET /api/v1/manager-approvals

### List Approvals

- SDK Method: `sdk.managerApprovals.listApprovals`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `ManagerApprovalsController` (`apps/api/src/staff/manager-approvals.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `entityType` | `"ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW"` | no | enum: ATTENDANCE_APPROVAL, SHIFT_HANDOVER, SHIFT_SWAP, TRANSFER_REQUEST, WORK_ITEM_REVIEW |
| `locationId` | `string` | no | - |
| `departmentId` | `string` | no | - |
| `overdueOnly` | `"false" \| "true"` | no | enum: false, true |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `escalationMinutes` | `number` | yes | - |
| `summary` | `{ total: number; overdue: number; byType: Record<"ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITE...` | yes | - |
| `summary.total` | `number` | yes | - |
| `summary.overdue` | `number` | yes | - |
| `summary.byType` | `Record<"ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW", number>` | yes | - |
| `items` | `({ entityType: "ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW"; entityId: string; title...` | yes | - |
| `items.entityType` | `"ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW"` | yes | enum: ATTENDANCE_APPROVAL, SHIFT_HANDOVER, SHIFT_SWAP, TRANSFER_REQUEST, WORK_ITEM_REVIEW |
| `items.entityId` | `string` | yes | - |
| `items.title` | `string` | yes | - |
| `items.status` | `string` | yes | - |
| `items.locationId` | `string` | yes | nullable |
| `items.staffId` | `string` | yes | nullable |
| `items.staffDisplayName` | `string` | yes | nullable |
| `items.submittedAt` | `string` | yes | - |
| `items.ageMinutes` | `number` | yes | - |
| `items.isOverdue` | `boolean` | yes | - |
| `items.details` | `Record<string, unknown>` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.managerApprovals.listApprovals({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/manager-approvals" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/manager-approvals/summary

### Get Approvals Summary

- SDK Method: `sdk.managerApprovals.getApprovalsSummary`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `ManagerApprovalsController` (`apps/api/src/staff/manager-approvals.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `entityType` | `"ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW"` | no | enum: ATTENDANCE_APPROVAL, SHIFT_HANDOVER, SHIFT_SWAP, TRANSFER_REQUEST, WORK_ITEM_REVIEW |
| `locationId` | `string` | no | - |
| `departmentId` | `string` | no | - |
| `overdueOnly` | `"false" \| "true"` | no | enum: false, true |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `escalationMinutes` | `number` | yes | - |
| `summary` | `{ total: number; overdue: number; byType: Record<"ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITE...` | yes | - |
| `summary.total` | `number` | yes | - |
| `summary.overdue` | `number` | yes | - |
| `summary.byType` | `Record<"ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW", number>` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.managerApprovals.getApprovalsSummary({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/manager-approvals/summary" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/manager-approvals/batch-decide

### Batch Decide

- SDK Method: `sdk.managerApprovals.batchDecide`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `ManagerApprovalsController` (`apps/api/src/staff/manager-approvals.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `decisions` | `({ entityType: "ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW"; entityId: string; decis...` | yes | - |
| `decisions.entityType` | `"ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW"` | yes | enum: ATTENDANCE_APPROVAL, SHIFT_HANDOVER, SHIFT_SWAP, TRANSFER_REQUEST, WORK_ITEM_REVIEW |
| `decisions.entityId` | `string` | yes | - |
| `decisions.decision` | `"APPROVE" \| "REJECT"` | yes | enum: APPROVE, REJECT |
| `decisions.note` | `string` | no | nullable |
| `decisions.approvedOvertimeMinutes` | `number` | no | nullable |
| `decisions.targetStatus` | `"IN_PROGRESS" \| "TODO"` | no | enum: IN_PROGRESS, TODO |
| `decisions.transferNotes` | `string` | no | nullable |
| `decisions.lineApprovals` | `{ itemId: string; approvedQty: number; notes?: JsonValue; }[]` | no | - |
| `decisions.lineApprovals.itemId` | `string` | yes | - |
| `decisions.lineApprovals.approvedQty` | `number` | yes | - |
| `decisions.lineApprovals.notes` | `JsonValue` | no | - |
| `continueOnError` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `totalRequested` | `number` | yes | - |
| `succeeded` | `number` | yes | - |
| `failed` | `number` | yes | - |
| `results` | `({ entityType: "ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW"; entityId: string; decis...` | yes | - |
| `results.entityType` | `"ATTENDANCE_APPROVAL" \| "SHIFT_HANDOVER" \| "SHIFT_SWAP" \| "TRANSFER_REQUEST" \| "WORK_ITEM_REVIEW"` | yes | enum: ATTENDANCE_APPROVAL, SHIFT_HANDOVER, SHIFT_SWAP, TRANSFER_REQUEST, WORK_ITEM_REVIEW |
| `results.entityId` | `string` | yes | - |
| `results.decision` | `"APPROVE" \| "REJECT"` | yes | enum: APPROVE, REJECT |
| `results.ok` | `boolean` | yes | - |
| `results.error` | `string` | no | - |
| `results.record` | `unknown` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.managerApprovals.batchDecide({
  "decisions": "string",
  "continueOnError": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/manager-approvals/batch-decide" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "decisions": "string",
  "continueOnError": true
}'
```
