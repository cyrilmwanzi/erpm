# Work Schedules API Reference

> Scace REST API namespace `sdk.schedules` (Workforce & Operations) — 3 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.schedules`
- HTML URL: https://docs.scace.io/api/schedules
- Markdown URL: https://docs.scace.io/api/schedules.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/schedules` | `sdk.schedules.createSchedule` | organization |
| GET | `/api/v1/schedules` | `sdk.schedules.listSchedules` | organization |
| PATCH | `/api/v1/schedules/:scheduleId` | `sdk.schedules.updateSchedule` | organization |

## POST /api/v1/schedules

### Create Schedule

- SDK Method: `sdk.schedules.createSchedule`
- Auth Mode: `organization`
- Required Permissions: `staff:[update]`
- Controller: `SchedulesController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `timezone` | `string` | no | - |
| `workingDays` | `{ monday?: { enabled: boolean; start: string; end: string; breakMinutes?: number; }; tuesday?: { enabled: boolean; start: string; end: st...` | no | - |
| `workingDays.monday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.monday.enabled` | `boolean` | yes | - |
| `workingDays.monday.start` | `string` | yes | - |
| `workingDays.monday.end` | `string` | yes | - |
| `workingDays.monday.breakMinutes` | `number` | no | - |
| `workingDays.tuesday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.tuesday.enabled` | `boolean` | yes | - |
| `workingDays.tuesday.start` | `string` | yes | - |
| `workingDays.tuesday.end` | `string` | yes | - |
| `workingDays.tuesday.breakMinutes` | `number` | no | - |
| `workingDays.wednesday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.wednesday.enabled` | `boolean` | yes | - |
| `workingDays.wednesday.start` | `string` | yes | - |
| `workingDays.wednesday.end` | `string` | yes | - |
| `workingDays.wednesday.breakMinutes` | `number` | no | - |
| `workingDays.thursday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.thursday.enabled` | `boolean` | yes | - |
| `workingDays.thursday.start` | `string` | yes | - |
| `workingDays.thursday.end` | `string` | yes | - |
| `workingDays.thursday.breakMinutes` | `number` | no | - |
| `workingDays.friday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.friday.enabled` | `boolean` | yes | - |
| `workingDays.friday.start` | `string` | yes | - |
| `workingDays.friday.end` | `string` | yes | - |
| `workingDays.friday.breakMinutes` | `number` | no | - |
| `workingDays.saturday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.saturday.enabled` | `boolean` | yes | - |
| `workingDays.saturday.start` | `string` | yes | - |
| `workingDays.saturday.end` | `string` | yes | - |
| `workingDays.saturday.breakMinutes` | `number` | no | - |
| `workingDays.sunday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.sunday.enabled` | `boolean` | yes | - |
| `workingDays.sunday.start` | `string` | yes | - |
| `workingDays.sunday.end` | `string` | yes | - |
| `workingDays.sunday.breakMinutes` | `number` | no | - |
| `isDefault` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `timezone` | `string` | yes | - |
| `weeklyCapacityMinutes` | `number` | yes | - |
| `workingDays` | `JsonValue` | yes | - |
| `isDefault` | `boolean` | yes | - |
| `isActive` | `boolean` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.schedules.createSchedule({
  "name": "Acme Operations",
  "timezone": "Africa/Nairobi",
  "workingDays": "string",
  "isDefault": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/schedules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "timezone": "Africa/Nairobi",
  "workingDays": "string",
  "isDefault": true
}'
```

## GET /api/v1/schedules

### List Schedules

- SDK Method: `sdk.schedules.listSchedules`
- Auth Mode: `organization`
- Required Permissions: `staff:[read]`
- Controller: `SchedulesController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `includeInactive` | `"false" \| "true"` | no | enum: false, true |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ _count: { staffProfiles: number; }; } & { id: string; organizationId: string; name: string; timezone: string; weeklyCapacityMinutes: n...` | yes | - |
| `items._count` | `{ staffProfiles: number; }` | yes | - |
| `items._count.staffProfiles` | `number` | yes | - |
| `items.} & { id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.timezone` | `string` | yes | - |
| `items.weeklyCapacityMinutes` | `number` | yes | - |
| `items.workingDays` | `JsonValue` | yes | - |
| `items.isDefault` | `boolean` | yes | - |
| `items.isActive` | `boolean` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.schedules.listSchedules({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/schedules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/schedules/:scheduleId

### Update Schedule

- SDK Method: `sdk.schedules.updateSchedule`
- Auth Mode: `organization`
- Required Permissions: `staff:[update]`
- Controller: `SchedulesController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `scheduleId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `timezone` | `string` | no | - |
| `workingDays` | `{ monday?: { enabled: boolean; start: string; end: string; breakMinutes?: number; }; tuesday?: { enabled: boolean; start: string; end: st...` | no | - |
| `workingDays.monday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.monday.enabled` | `boolean` | yes | - |
| `workingDays.monday.start` | `string` | yes | - |
| `workingDays.monday.end` | `string` | yes | - |
| `workingDays.monday.breakMinutes` | `number` | no | - |
| `workingDays.tuesday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.tuesday.enabled` | `boolean` | yes | - |
| `workingDays.tuesday.start` | `string` | yes | - |
| `workingDays.tuesday.end` | `string` | yes | - |
| `workingDays.tuesday.breakMinutes` | `number` | no | - |
| `workingDays.wednesday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.wednesday.enabled` | `boolean` | yes | - |
| `workingDays.wednesday.start` | `string` | yes | - |
| `workingDays.wednesday.end` | `string` | yes | - |
| `workingDays.wednesday.breakMinutes` | `number` | no | - |
| `workingDays.thursday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.thursday.enabled` | `boolean` | yes | - |
| `workingDays.thursday.start` | `string` | yes | - |
| `workingDays.thursday.end` | `string` | yes | - |
| `workingDays.thursday.breakMinutes` | `number` | no | - |
| `workingDays.friday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.friday.enabled` | `boolean` | yes | - |
| `workingDays.friday.start` | `string` | yes | - |
| `workingDays.friday.end` | `string` | yes | - |
| `workingDays.friday.breakMinutes` | `number` | no | - |
| `workingDays.saturday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.saturday.enabled` | `boolean` | yes | - |
| `workingDays.saturday.start` | `string` | yes | - |
| `workingDays.saturday.end` | `string` | yes | - |
| `workingDays.saturday.breakMinutes` | `number` | no | - |
| `workingDays.sunday` | `{ enabled: boolean; start: string; end: string; breakMinutes?: number; }` | no | - |
| `workingDays.sunday.enabled` | `boolean` | yes | - |
| `workingDays.sunday.start` | `string` | yes | - |
| `workingDays.sunday.end` | `string` | yes | - |
| `workingDays.sunday.breakMinutes` | `number` | no | - |
| `isDefault` | `boolean` | no | - |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `timezone` | `string` | yes | - |
| `weeklyCapacityMinutes` | `number` | yes | - |
| `workingDays` | `JsonValue` | yes | - |
| `isDefault` | `boolean` | yes | - |
| `isActive` | `boolean` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.schedules.updateSchedule("scheduleId", {
  "name": "Acme Operations",
  "timezone": "Africa/Nairobi",
  "workingDays": "string",
  "isDefault": true,
  "isActive": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/schedules/{scheduleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "timezone": "Africa/Nairobi",
  "workingDays": "string",
  "isDefault": true,
  "isActive": true
}'
```
