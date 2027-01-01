# Staff Jobs API Reference

> Scace REST API namespace `sdk.staffJobs` (Workforce & Operations) — 5 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.staffJobs`
- HTML URL: https://docs.scace.io/api/staffJobs
- Markdown URL: https://docs.scace.io/api/staffJobs.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/staff-jobs` | `sdk.staffJobs.createStaffJob` | organization |
| GET | `/api/v1/staff-jobs` | `sdk.staffJobs.listStaffJobs` | organization |
| GET | `/api/v1/staff-jobs/:jobId` | `sdk.staffJobs.getStaffJob` | organization |
| PATCH | `/api/v1/staff-jobs/:jobId/assign` | `sdk.staffJobs.assignStaffJob` | organization |
| PATCH | `/api/v1/staff-jobs/:jobId/status` | `sdk.staffJobs.updateStaffJobStatus` | organization |

## POST /api/v1/staff-jobs

### Create Staff Job

- SDK Method: `sdk.staffJobs.createStaffJob`
- Auth Mode: `organization`
- Required Permissions: `staffJob:[create]`
- Controller: `StaffJobsController` (`apps/api/src/fulfillments/staff-jobs.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillmentId` | `string` | yes | - |
| `title` | `string` | yes | - |
| `instructions` | `string` | no | nullable |
| `priority` | `number` | no | - |
| `assignedStaffId` | `string` | no | nullable |
| `assignedDepartmentId` | `string` | no | nullable |
| `assignedTeamId` | `string` | no | nullable |
| `assignedRole` | `string` | no | nullable |
| `targetDueAt` | `string` | no | nullable |
| `syncToCrm` | `boolean` | no | - |

#### Response Type

```ts
({ assignedDepartment: null | { code: string; id: string; name: string; }; assignedStaff: null | { displayName: string; id: string; jobTitle: null | string; status: "ACTIVE" | "OFFBOARDED" | "ON_LEAVE" | "PREBOARDING"; workEmail: string; }; assignedTeam: null | { id: string; name: string; slug: string; }; fulfillment: { deliveryWindowEnd: null | string; deliveryWindowStart: null | string; fulfillmentNumber: string; id: string; pickupWindowEnd: null | string; pickupWindowStart: null | string; preparationNotes: null | string; scheduledFulfillmentAt: null | string; status: "CANCELLED" | "COMPL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.staffJobs.createStaffJob({
  "fulfillmentId": "fulfillment_01J9XYZ",
  "title": "string",
  "instructions": "string",
  "priority": 1,
  "assignedStaffId": "assignedstaff_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/staff-jobs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "fulfillmentId": "fulfillment_01J9XYZ",
  "title": "string",
  "instructions": "string",
  "priority": 1,
  "assignedStaffId": "assignedstaff_01J9XYZ"
}'
```

## GET /api/v1/staff-jobs

### List Staff Jobs

- SDK Method: `sdk.staffJobs.listStaffJobs`
- Auth Mode: `organization`
- Required Permissions: `staffJob:[read]`
- Controller: `StaffJobsController` (`apps/api/src/fulfillments/staff-jobs.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillmentId` | `string` | no | - |
| `orderId` | `string` | no | - |
| `status` | `"ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"` | no | enum: ASSIGNED, CANCELLED, COMPLETED, IN_PROGRESS |
| `assignedStaffId` | `string` | no | - |
| `assignedDepartmentId` | `string` | no | - |
| `assignedTeamId` | `string` | no | - |
| `assignedRole` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ assignedDepartment: null \| { code: string; id: string; name: string; }; assignedStaff: null \| { displayName: string; id: string; jobT...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.staffJobs.listStaffJobs({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/staff-jobs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/staff-jobs/:jobId

### Get Staff Job

- SDK Method: `sdk.staffJobs.getStaffJob`
- Auth Mode: `organization`
- Required Permissions: `staffJob:[read]`
- Controller: `StaffJobsController` (`apps/api/src/fulfillments/staff-jobs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `jobId` | `string` |

#### Response Type

```ts
({ assignedDepartment: null | { code: string; id: string; name: string; }; assignedStaff: null | { displayName: string; id: string; jobTitle: null | string; status: "ACTIVE" | "OFFBOARDED" | "ON_LEAVE" | "PREBOARDING"; workEmail: string; }; assignedTeam: null | { id: string; name: string; slug: string; }; fulfillment: { deliveryWindowEnd: null | string; deliveryWindowStart: null | string; fulfillmentNumber: string; id: string; pickupWindowEnd: null | string; pickupWindowStart: null | string; preparationNotes: null | string; scheduledFulfillmentAt: null | string; status: "CANCELLED" | "COMPL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.staffJobs.getStaffJob("jobId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/staff-jobs/{jobId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/staff-jobs/:jobId/assign

### Assign Staff Job

- SDK Method: `sdk.staffJobs.assignStaffJob`
- Auth Mode: `organization`
- Required Permissions: `staffJob:[assign]`
- Controller: `StaffJobsController` (`apps/api/src/fulfillments/staff-jobs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `jobId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `assignedStaffId` | `string` | no | nullable |
| `assignedDepartmentId` | `string` | no | nullable |
| `assignedTeamId` | `string` | no | nullable |
| `assignedRole` | `string` | no | nullable |
| `priority` | `number` | no | - |
| `targetDueAt` | `string` | no | nullable |
| `instructions` | `string` | no | nullable |

#### Response Type

```ts
({ assignedDepartment: null | { code: string; id: string; name: string; }; assignedStaff: null | { displayName: string; id: string; jobTitle: null | string; status: "ACTIVE" | "OFFBOARDED" | "ON_LEAVE" | "PREBOARDING"; workEmail: string; }; assignedTeam: null | { id: string; name: string; slug: string; }; fulfillment: { deliveryWindowEnd: null | string; deliveryWindowStart: null | string; fulfillmentNumber: string; id: string; pickupWindowEnd: null | string; pickupWindowStart: null | string; preparationNotes: null | string; scheduledFulfillmentAt: null | string; status: "CANCELLED" | "COMPL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.staffJobs.assignStaffJob("jobId", {
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "assignedDepartmentId": "assigneddepartment_01J9XYZ",
  "assignedTeamId": "assignedteam_01J9XYZ",
  "assignedRole": "admin",
  "priority": 1
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/staff-jobs/{jobId}/assign" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "assignedDepartmentId": "assigneddepartment_01J9XYZ",
  "assignedTeamId": "assignedteam_01J9XYZ",
  "assignedRole": "admin",
  "priority": 1
}'
```

## PATCH /api/v1/staff-jobs/:jobId/status

### Update Staff Job Status

- SDK Method: `sdk.staffJobs.updateStaffJobStatus`
- Auth Mode: `organization`
- Required Permissions: `staffJob:[update]`
- Controller: `StaffJobsController` (`apps/api/src/fulfillments/staff-jobs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `jobId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"` | yes | enum: ASSIGNED, CANCELLED, COMPLETED, IN_PROGRESS |
| `notes` | `string` | no | nullable |
| `notifyCustomerOnComplete` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `job` | `({ assignedDepartment: null \| { code: string; id: string; name: string; }; assignedStaff: null \| { displayName: string; id: string; jobTi...` | yes | - |
| `fulfillmentMovedToReady` | `boolean` | yes | - |
| `fulfillmentMovedToInProgress` | `boolean` | yes | - |
| `notifications` | `({ id: string; organizationId: string; fulfillmentId: string; orderId: string; staffJobId: null \| string; customerId: null \| string; even...` | yes | - |
| `notifications.id` | `string` | yes | - |
| `notifications.organizationId` | `string` | yes | - |
| `notifications.fulfillmentId` | `string` | yes | - |
| `notifications.orderId` | `string` | yes | - |
| `notifications.staffJobId` | `string` | yes | nullable |
| `notifications.customerId` | `string` | yes | nullable |
| `notifications.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `notifications.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `notifications.triggerSource` | `string` | yes | - |
| `notifications.recipient` | `string` | yes | nullable |
| `notifications.subject` | `string` | yes | nullable |
| `notifications.message` | `string` | yes | - |
| `notifications.status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | yes | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `notifications.provider` | `string` | yes | nullable |
| `notifications.externalMessageId` | `string` | yes | nullable |
| `notifications.errorMessage` | `string` | yes | nullable |
| `notifications.sentAt` | `string` | yes | nullable |
| `notifications.sentByUserId` | `string` | yes | nullable |
| `notifications.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.staffJobs.updateStaffJobStatus("jobId", {
  "status": "ASSIGNED",
  "notes": "string",
  "notifyCustomerOnComplete": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/staff-jobs/{jobId}/status" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ASSIGNED",
  "notes": "string",
  "notifyCustomerOnComplete": true
}'
```
