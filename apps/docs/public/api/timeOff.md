# Time Off Requests API Reference

> Scace REST API namespace `sdk.timeOff` (Workforce & Operations) — 6 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.timeOff`
- HTML URL: https://docs.scace.io/api/timeOff
- Markdown URL: https://docs.scace.io/api/timeOff.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/time-off` | `sdk.timeOff.requestTimeOff` | organization |
| GET | `/api/v1/time-off/mine` | `sdk.timeOff.listMyTimeOff` | organization |
| GET | `/api/v1/time-off` | `sdk.timeOff.listTimeOff` | organization |
| POST | `/api/v1/time-off/:requestId/approve` | `sdk.timeOff.approveTimeOff` | organization |
| POST | `/api/v1/time-off/:requestId/reject` | `sdk.timeOff.rejectTimeOff` | organization |
| POST | `/api/v1/time-off/:requestId/cancel` | `sdk.timeOff.cancelTimeOff` | organization |

## POST /api/v1/time-off

### Request Time Off

- SDK Method: `sdk.timeOff.requestTimeOff`
- Auth Mode: `organization`
- Required Permissions: `timeOff:[request]`
- Controller: `TimeOffController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `leaveType` | `"OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"` | yes | enum: OTHER, PARENTAL, PERSONAL, SICK, UNPAID, VACATION |
| `startDate` | `string` | yes | - |
| `endDate` | `string` | yes | - |
| `totalMinutes` | `number` | no | - |
| `reason` | `string` | no | nullable |

#### Response Type

```ts
({ staff: { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; }) & ({ id: string; organizationId: string; staffId: string; leaveType: "OTHER" | "PARENTAL" | "PERSONAL" | "SICK" | "UNPAID" | "VACATION"; startDate: string; endDate: string; totalMinutes: number; status: "APPROVED" | "CANCELLED" | "PENDING" | "REJECTED"; reason: null | string; reviewedByStaffId: null | string; reviewedAt: null | string; reviewNote: null | string; createdByUserId: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.timeOff.requestTimeOff({
  "staffId": "staff_01J9XYZ",
  "leaveType": "OTHER",
  "startDate": "2026-12-31T00:00:00.000Z",
  "endDate": "2026-12-31T00:00:00.000Z",
  "totalMinutes": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/time-off" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ",
  "leaveType": "OTHER",
  "startDate": "2026-12-31T00:00:00.000Z",
  "endDate": "2026-12-31T00:00:00.000Z",
  "totalMinutes": 1
}'
```

## GET /api/v1/time-off/mine

### List My Time Off

- SDK Method: `sdk.timeOff.listMyTimeOff`
- Auth Mode: `organization`
- Required Permissions: `timeOff:[read]`
- Controller: `TimeOffController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `status` | `"APPROVED" \| "CANCELLED" \| "PENDING" \| "REJECTED"` | no | enum: APPROVED, CANCELLED, PENDING, REJECTED |
| `leaveType` | `"OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"` | no | enum: OTHER, PARENTAL, PERSONAL, SICK, UNPAID, VACATION |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ reviewedByStaff: null \| { displayName: string; id: string; }; staff: { departmentId: null \| string; displayName: string; id: string; ...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.timeOff.listMyTimeOff({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/time-off/mine" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/time-off

### List Time Off

- SDK Method: `sdk.timeOff.listTimeOff`
- Auth Mode: `organization`
- Required Permissions: `timeOff:[read]`
- Controller: `TimeOffController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `status` | `"APPROVED" \| "CANCELLED" \| "PENDING" \| "REJECTED"` | no | enum: APPROVED, CANCELLED, PENDING, REJECTED |
| `leaveType` | `"OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"` | no | enum: OTHER, PARENTAL, PERSONAL, SICK, UNPAID, VACATION |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ reviewedByStaff: null \| { displayName: string; id: string; }; staff: { departmentId: null \| string; displayName: string; id: string; ...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.timeOff.listTimeOff({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/time-off" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/time-off/:requestId/approve

### Approve Time Off

- SDK Method: `sdk.timeOff.approveTimeOff`
- Auth Mode: `organization`
- Required Permissions: `timeOff:[approve]`
- Controller: `TimeOffController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `requestId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reviewNote` | `string` | no | nullable |

#### Response Type

```ts
({ reviewedByStaff: null | { displayName: string; id: string; }; staff: { displayName: string; id: string; workEmail: string; }; }) & ({ id: string; organizationId: string; staffId: string; leaveType: "OTHER" | "PARENTAL" | "PERSONAL" | "SICK" | "UNPAID" | "VACATION"; startDate: string; endDate: string; totalMinutes: number; status: "APPROVED" | "CANCELLED" | "PENDING" | "REJECTED"; reason: null | string; reviewedByStaffId: null | string; reviewedAt: null | string; reviewNote: null | string; createdByUserId: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.timeOff.approveTimeOff("requestId", {
  "reviewNote": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/time-off/{requestId}/approve" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reviewNote": "string"
}'
```

## POST /api/v1/time-off/:requestId/reject

### Reject Time Off

- SDK Method: `sdk.timeOff.rejectTimeOff`
- Auth Mode: `organization`
- Required Permissions: `timeOff:[approve]`
- Controller: `TimeOffController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `requestId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reviewNote` | `string` | no | nullable |

#### Response Type

```ts
({ reviewedByStaff: null | { displayName: string; id: string; }; staff: { displayName: string; id: string; workEmail: string; }; }) & ({ id: string; organizationId: string; staffId: string; leaveType: "OTHER" | "PARENTAL" | "PERSONAL" | "SICK" | "UNPAID" | "VACATION"; startDate: string; endDate: string; totalMinutes: number; status: "APPROVED" | "CANCELLED" | "PENDING" | "REJECTED"; reason: null | string; reviewedByStaffId: null | string; reviewedAt: null | string; reviewNote: null | string; createdByUserId: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.timeOff.rejectTimeOff("requestId", {
  "reviewNote": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/time-off/{requestId}/reject" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reviewNote": "string"
}'
```

## POST /api/v1/time-off/:requestId/cancel

### Cancel Time Off

- SDK Method: `sdk.timeOff.cancelTimeOff`
- Auth Mode: `organization`
- Required Permissions: `timeOff:[request]`
- Controller: `TimeOffController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `requestId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `leaveType` | `"OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"` | yes | enum: OTHER, PARENTAL, PERSONAL, SICK, UNPAID, VACATION |
| `startDate` | `string` | yes | - |
| `endDate` | `string` | yes | - |
| `totalMinutes` | `number` | yes | - |
| `status` | `"APPROVED" \| "CANCELLED" \| "PENDING" \| "REJECTED"` | yes | enum: APPROVED, CANCELLED, PENDING, REJECTED |
| `reason` | `string` | yes | nullable |
| `reviewedByStaffId` | `string` | yes | nullable |
| `reviewedAt` | `string` | yes | nullable |
| `reviewNote` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.timeOff.cancelTimeOff("requestId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/time-off/{requestId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
