# Staff Directory API Reference

> Scace REST API namespace `sdk.staff` (Workforce & Operations) — 10 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.staff`
- HTML URL: https://docs.scace.io/api/staff
- Markdown URL: https://docs.scace.io/api/staff.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/staff/me` | `sdk.staff.getMyProfile` | organization |
| PATCH | `/api/v1/staff/me` | `sdk.staff.updateMyProfile` | organization |
| GET | `/api/v1/staff/org-chart` | `sdk.staff.getOrgChart` | organization |
| POST | `/api/v1/staff/sync-members` | `sdk.staff.syncMembersToStaff` | organization |
| POST | `/api/v1/staff` | `sdk.staff.createStaff` | organization |
| GET | `/api/v1/staff` | `sdk.staff.listStaff` | organization |
| GET | `/api/v1/staff/:staffId` | `sdk.staff.getStaff` | organization |
| PATCH | `/api/v1/staff/:staffId` | `sdk.staff.updateStaff` | organization |
| POST | `/api/v1/staff/:staffId/offboard` | `sdk.staff.offboardStaff` | organization |
| POST | `/api/v1/staff/:staffId/schedule` | `sdk.staff.assignSchedule` | organization |

## GET /api/v1/staff/me

### Get My Profile

- SDK Method: `sdk.staff.getMyProfile`
- Auth Mode: `organization`
- Required Permissions: `staff:[read]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; manager: null | { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; workSchedule: null | { id: string; organizationId: string; name: string; timezone: string; weeklyCapacityMinutes: number; workingDays: JsonValue; isDefault: boolean; isActive: boolean; createdAt: string; updatedAt: string; }; }) & ({ id: string; organizationId: string; memberId: null | string; employeeCode: null | string; firstName: string; lastName: string; displayName: string; workEmail: string; phone: null | string; jobTitle:...
```

#### TypeScript SDK Example

```ts
const result = await sdk.staff.getMyProfile();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/staff/me" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/staff/me

### Update My Profile

- SDK Method: `sdk.staff.updateMyProfile`
- Auth Mode: `organization`
- Required Permissions: `staff:[selfUpdate]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `displayName` | `string` | no | - |
| `phone` | `string` | no | nullable |
| `timezone` | `string` | no | - |
| `skills` | `string[]` | no | - |
| `bio` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; manager: null | { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; workSchedule: null | { id: string; organizationId: string; name: string; timezone: string; weeklyCapacityMinutes: number; workingDays: JsonValue; isDefault: boolean; isActive: boolean; createdAt: string; updatedAt: string; }; }) & ({ id: string; organizationId: string; memberId: null | string; employeeCode: null | string; firstName: string; lastName: string; displayName: string; workEmail: string; phone: null | string; jobTitle:...
```

#### TypeScript SDK Example

```ts
const result = await sdk.staff.updateMyProfile({
  "displayName": "Acme Operations",
  "phone": "254712345678",
  "timezone": "Africa/Nairobi",
  "skills": [
    "string"
  ],
  "bio": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/staff/me" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "displayName": "Acme Operations",
  "phone": "254712345678",
  "timezone": "Africa/Nairobi",
  "skills": [
    "string"
  ],
  "bio": "string"
}'
```

## GET /api/v1/staff/org-chart

### Get Org Chart

- SDK Method: `sdk.staff.getOrgChart`
- Auth Mode: `organization`
- Required Permissions: `staff:[read]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `roots` | `({ id: string; displayName: string; jobTitle: null \| string; workEmail: string; status: "ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDI...` | yes | - |
| `roots.id` | `string` | yes | - |
| `roots.displayName` | `string` | yes | - |
| `roots.jobTitle` | `string` | yes | nullable |
| `roots.workEmail` | `string` | yes | - |
| `roots.status` | `"ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDING"` | yes | enum: ACTIVE, OFFBOARDED, ON_LEAVE, PREBOARDING |
| `roots.departmentId` | `string` | yes | nullable |
| `roots.managerStaffId` | `string` | yes | nullable |
| `roots.directReports` | `JsonValue[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.staff.getOrgChart();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/staff/org-chart" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/staff/sync-members

### Sync Members To Staff

- SDK Method: `sdk.staff.syncMembersToStaff`
- Auth Mode: `organization`
- Required Permissions: `staff:[create]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `totalMembers` | `number` | yes | - |
| `linkedCount` | `number` | yes | - |
| `createdCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.staff.syncMembersToStaff();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/staff/sync-members" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/staff

### Create Staff

- SDK Method: `sdk.staff.createStaff`
- Auth Mode: `organization`
- Required Permissions: `staff:[create]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `memberId` | `string` | no | nullable |
| `employeeCode` | `string` | no | nullable |
| `firstName` | `string` | yes | - |
| `lastName` | `string` | yes | - |
| `displayName` | `string` | no | - |
| `workEmail` | `string` | yes | - |
| `phone` | `string` | no | nullable |
| `jobTitle` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `managerStaffId` | `string` | no | nullable |
| `locationId` | `string` | no | nullable |
| `workScheduleId` | `string` | no | nullable |
| `employmentType` | `"CONTRACTOR" \| "FULL_TIME" \| "INTERN" \| "PART_TIME"` | no | enum: CONTRACTOR, FULL_TIME, INTERN, PART_TIME |
| `status` | `"ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDING"` | no | enum: ACTIVE, OFFBOARDED, ON_LEAVE, PREBOARDING |
| `startDate` | `string` | no | nullable |
| `endDate` | `string` | no | nullable |
| `timezone` | `string` | no | - |
| `weeklyCapacityMinutes` | `number` | no | - |
| `skills` | `string[]` | no | - |
| `bio` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; manager: null | { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; workSchedule: null | { id: string; name: string; timezone: string; weeklyCapacityMinutes: number; }; }) & ({ id: string; organizationId: string; memberId: null | string; employeeCode: null | string; firstName: string; lastName: string; displayName: string; workEmail: string; phone: null | string; jobTitle: null | string; departmentId: null | string; managerStaffId: null | string; locationId: null | string; workScheduleId: null |...
```

#### TypeScript SDK Example

```ts
const result = await sdk.staff.createStaff({
  "memberId": "member_01J9XYZ",
  "employeeCode": "string",
  "firstName": "Acme Operations",
  "lastName": "Acme Operations",
  "displayName": "Acme Operations",
  "workEmail": "ops@acme.co.ke"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/staff" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "memberId": "member_01J9XYZ",
  "employeeCode": "string",
  "firstName": "Acme Operations",
  "lastName": "Acme Operations",
  "displayName": "Acme Operations",
  "workEmail": "ops@acme.co.ke"
}'
```

## GET /api/v1/staff

### List Staff

- SDK Method: `sdk.staff.listStaff`
- Auth Mode: `organization`
- Required Permissions: `staff:[read]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDING"` | no | enum: ACTIVE, OFFBOARDED, ON_LEAVE, PREBOARDING |
| `departmentId` | `string` | no | - |
| `managerStaffId` | `string` | no | - |
| `employmentType` | `"CONTRACTOR" \| "FULL_TIME" \| "INTERN" \| "PART_TIME"` | no | enum: CONTRACTOR, FULL_TIME, INTERN, PART_TIME |
| `skill` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ department: null \| { code: string; id: string; name: string; }; manager: null \| { displayName: string; id: string; jobTitle: JsonValu...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.staff.listStaff({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/staff" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/staff/:staffId

### Get Staff

- SDK Method: `sdk.staff.getStaff`
- Auth Mode: `organization`
- Required Permissions: `staff:[read]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffId` | `string` |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; directReports: ({ displayName: string; id: string; jobTitle: null | string; status: "ACTIVE" | "OFFBOARDED" | "ON_LEAVE" | "PREBOARDING"; })[]; location: null | { code: string; id: string; name: string; timezone: null | string; }; manager: null | { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; member: null | { id: string; role: string; userId: string; }; teamMemberships: ({ team: { id: string; kind: JsonValue; name: string; slug: string; }; } & ({ id: string; organizationId: string; teamId: ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.staff.getStaff("staffId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/staff/{staffId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/staff/:staffId

### Update Staff

- SDK Method: `sdk.staff.updateStaff`
- Auth Mode: `organization`
- Required Permissions: `staff:[update]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `memberId` | `string` | no | nullable |
| `employeeCode` | `string` | no | nullable |
| `firstName` | `string` | no | - |
| `lastName` | `string` | no | - |
| `displayName` | `string` | no | - |
| `workEmail` | `string` | no | - |
| `phone` | `string` | no | nullable |
| `jobTitle` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `managerStaffId` | `string` | no | nullable |
| `locationId` | `string` | no | nullable |
| `workScheduleId` | `string` | no | nullable |
| `employmentType` | `"CONTRACTOR" \| "FULL_TIME" \| "INTERN" \| "PART_TIME"` | no | enum: CONTRACTOR, FULL_TIME, INTERN, PART_TIME |
| `status` | `"ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDING"` | no | enum: ACTIVE, OFFBOARDED, ON_LEAVE, PREBOARDING |
| `startDate` | `string` | no | nullable |
| `endDate` | `string` | no | nullable |
| `timezone` | `string` | no | - |
| `weeklyCapacityMinutes` | `number` | no | - |
| `skills` | `string[]` | no | - |
| `bio` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; manager: null | { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; workSchedule: null | { id: string; name: string; timezone: string; weeklyCapacityMinutes: number; }; }) & ({ id: string; organizationId: string; memberId: null | string; employeeCode: null | string; firstName: string; lastName: string; displayName: string; workEmail: string; phone: null | string; jobTitle: null | string; departmentId: null | string; managerStaffId: null | string; locationId: null | string; workScheduleId: null |...
```

#### TypeScript SDK Example

```ts
const result = await sdk.staff.updateStaff("staffId", {
  "memberId": "member_01J9XYZ",
  "employeeCode": "string",
  "firstName": "Acme Operations",
  "lastName": "Acme Operations",
  "displayName": "Acme Operations"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/staff/{staffId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "memberId": "member_01J9XYZ",
  "employeeCode": "string",
  "firstName": "Acme Operations",
  "lastName": "Acme Operations",
  "displayName": "Acme Operations"
}'
```

## POST /api/v1/staff/:staffId/offboard

### Offboard Staff

- SDK Method: `sdk.staff.offboardStaff`
- Auth Mode: `organization`
- Required Permissions: `staff:[archive]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `endDate` | `string` | no | - |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `memberId` | `string` | yes | nullable |
| `employeeCode` | `string` | yes | nullable |
| `firstName` | `string` | yes | - |
| `lastName` | `string` | yes | - |
| `displayName` | `string` | yes | - |
| `workEmail` | `string` | yes | - |
| `phone` | `string` | yes | nullable |
| `jobTitle` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `managerStaffId` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `workScheduleId` | `string` | yes | nullable |
| `employmentType` | `"CONTRACTOR" \| "FULL_TIME" \| "INTERN" \| "PART_TIME"` | yes | enum: CONTRACTOR, FULL_TIME, INTERN, PART_TIME |
| `status` | `"ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDING"` | yes | enum: ACTIVE, OFFBOARDED, ON_LEAVE, PREBOARDING |
| `startDate` | `string` | yes | nullable |
| `endDate` | `string` | yes | nullable |
| `timezone` | `string` | yes | - |
| `weeklyCapacityMinutes` | `number` | yes | - |
| `skills` | `string[]` | yes | - |
| `bio` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `offboardedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.staff.offboardStaff("staffId", {
  "endDate": "2026-12-31T00:00:00.000Z",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/staff/{staffId}/offboard" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "endDate": "2026-12-31T00:00:00.000Z",
  "reason": "string"
}'
```

## POST /api/v1/staff/:staffId/schedule

### Assign Schedule

- SDK Method: `sdk.staff.assignSchedule`
- Auth Mode: `organization`
- Required Permissions: `staff:[update]`
- Controller: `StaffController` (`apps/api/src/staff/staff.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workScheduleId` | `string` | yes | - |

#### Response Type

```ts
({ workSchedule: null | { id: string; organizationId: string; name: string; timezone: string; weeklyCapacityMinutes: number; workingDays: JsonValue; isDefault: boolean; isActive: boolean; createdAt: string; updatedAt: string; }; }) & ({ id: string; organizationId: string; memberId: null | string; employeeCode: null | string; firstName: string; lastName: string; displayName: string; workEmail: string; phone: null | string; jobTitle: null | string; departmentId: null | string; managerStaffId: null | string; locationId: null | string; workScheduleId: null | string; employmentType: "CONTRACTOR"...
```

#### TypeScript SDK Example

```ts
const result = await sdk.staff.assignSchedule("staffId", {
  "workScheduleId": "workschedule_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/staff/{staffId}/schedule" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "workScheduleId": "workschedule_01J9XYZ"
}'
```
