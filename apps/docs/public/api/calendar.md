# Availability & Calendar API Reference

> Scace REST API namespace `sdk.calendar` (Workforce & Operations) — 11 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.calendar`
- HTML URL: https://docs.scace.io/api/calendar
- Markdown URL: https://docs.scace.io/api/calendar.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/availability/query` | `sdk.calendar.queryAvailabilityPost` | organization |
| GET | `/api/v1/availability` | `sdk.calendar.queryAvailabilityGet` | organization |
| GET | `/api/v1/calendar/events` | `sdk.calendar.getCalendarEvents` | organization |
| POST | `/api/v1/calendar/events` | `sdk.calendar.createCalendarEvent` | organization |
| PATCH | `/api/v1/calendar/events/:eventId` | `sdk.calendar.updateCalendarEvent` | organization |
| DELETE | `/api/v1/calendar/events/:eventId` | `sdk.calendar.deleteCalendarEvent` | organization |
| POST | `/api/v1/calendar/feeds` | `sdk.calendar.createCalendarFeed` | organization |
| GET | `/api/v1/calendar/feeds` | `sdk.calendar.listCalendarFeeds` | organization |
| POST | `/api/v1/calendar/feeds/:feedId/rotate` | `sdk.calendar.rotateCalendarFeed` | organization |
| DELETE | `/api/v1/calendar/feeds/:feedId` | `sdk.calendar.revokeCalendarFeed` | organization |
| GET | `/api/v1/calendar/ical` | `sdk.calendar.getIcalFeed` | public |

## POST /api/v1/availability/query

### Query Availability Post

- SDK Method: `sdk.calendar.queryAvailabilityPost`
- Auth Mode: `organization`
- Required Permissions: `staff:[read]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | yes | - |
| `to` | `string` | yes | - |
| `departmentId` | `string` | no | - |
| `teamId` | `string` | no | - |
| `staffIds` | `string[]` | no | - |
| `skills` | `string[]` | no | - |
| `minTotalFreeMinutes` | `number` | no | - |
| `includeBreakdown` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `window` | `{ from: string; to: string; days: number; }` | yes | - |
| `window.from` | `string` | yes | - |
| `window.to` | `string` | yes | - |
| `window.days` | `number` | yes | - |
| `totals` | `{ staffCount: number; scheduledMinutes: number; holidayMinutesDeducted: number; timeOffMinutesDeducted: number; allocatedMinutes: number;...` | yes | - |
| `totals.staffCount` | `number` | yes | - |
| `totals.scheduledMinutes` | `number` | yes | - |
| `totals.holidayMinutesDeducted` | `number` | yes | - |
| `totals.timeOffMinutesDeducted` | `number` | yes | - |
| `totals.allocatedMinutes` | `number` | yes | - |
| `totals.netAvailableMinutes` | `number` | yes | - |
| `totals.netAvailableHours` | `number` | yes | - |
| `staff` | `({ staffId: string; displayName: string; jobTitle: null \| string; workEmail: string; status: "ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREB...` | yes | - |
| `staff.staffId` | `string` | yes | - |
| `staff.displayName` | `string` | yes | - |
| `staff.jobTitle` | `string` | yes | nullable |
| `staff.workEmail` | `string` | yes | - |
| `staff.status` | `"ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDING"` | yes | enum: ACTIVE, OFFBOARDED, ON_LEAVE, PREBOARDING |
| `staff.timezone` | `string` | yes | - |
| `staff.skills` | `string[]` | yes | - |
| `staff.department` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `staff.department.code` | `string` | yes | - |
| `staff.department.id` | `string` | yes | - |
| `staff.department.name` | `string` | yes | - |
| `staff.teams` | `({ teamId: string; teamName: string; teamSlug: string; kind: "DEPARTMENT" \| "PROJECT" \| "RESOURCE_POOL"; roleInTeam: string; allocationPc...` | yes | - |
| `staff.teams.teamId` | `string` | yes | - |
| `staff.teams.teamName` | `string` | yes | - |
| `staff.teams.teamSlug` | `string` | yes | - |
| `staff.teams.kind` | `"DEPARTMENT" \| "PROJECT" \| "RESOURCE_POOL"` | yes | enum: DEPARTMENT, PROJECT, RESOURCE_POOL |
| `staff.teams.roleInTeam` | `string` | yes | - |
| `staff.teams.allocationPct` | `number` | yes | - |
| `staff.summary` | `{ scheduledMinutes: number; holidayMinutesDeducted: number; timeOffMinutesDeducted: number; allocatedMinutes: number; netAvailableMinutes...` | yes | - |
| `staff.summary.scheduledMinutes` | `number` | yes | - |
| `staff.summary.holidayMinutesDeducted` | `number` | yes | - |
| `staff.summary.timeOffMinutesDeducted` | `number` | yes | - |
| `staff.summary.allocatedMinutes` | `number` | yes | - |
| `staff.summary.netAvailableMinutes` | `number` | yes | - |
| `staff.summary.netAvailableHours` | `number` | yes | - |
| `staff.daily` | `{ date: string; scheduledMinutes: number; holidayMinutesDeducted: number; timeOffMinutesDeducted: number; allocatedMinutes: number; netAv...` | no | - |
| `staff.daily.date` | `string` | yes | - |
| `staff.daily.scheduledMinutes` | `number` | yes | - |
| `staff.daily.holidayMinutesDeducted` | `number` | yes | - |
| `staff.daily.timeOffMinutesDeducted` | `number` | yes | - |
| `staff.daily.allocatedMinutes` | `number` | yes | - |
| `staff.daily.netAvailableMinutes` | `number` | yes | - |
| `staff.daily.isWorkingDay` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.queryAvailabilityPost({
  "from": "string",
  "to": "string",
  "departmentId": "department_01J9XYZ",
  "teamId": "team_01J9XYZ",
  "staffIds": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/availability/query" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "from": "string",
  "to": "string",
  "departmentId": "department_01J9XYZ",
  "teamId": "team_01J9XYZ",
  "staffIds": [
    "string"
  ]
}'
```

## GET /api/v1/availability

### Query Availability Get

- SDK Method: `sdk.calendar.queryAvailabilityGet`
- Auth Mode: `organization`
- Required Permissions: `staff:[read]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | yes | - |
| `to` | `string` | yes | - |
| `departmentId` | `string` | no | - |
| `teamId` | `string` | no | - |
| `skill` | `string` | no | - |
| `minTotalFreeMinutes` | `number` | no | - |
| `includeBreakdown` | `"false" \| "true"` | no | enum: false, true |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `window` | `{ from: string; to: string; days: number; }` | yes | - |
| `window.from` | `string` | yes | - |
| `window.to` | `string` | yes | - |
| `window.days` | `number` | yes | - |
| `totals` | `{ staffCount: number; scheduledMinutes: number; holidayMinutesDeducted: number; timeOffMinutesDeducted: number; allocatedMinutes: number;...` | yes | - |
| `totals.staffCount` | `number` | yes | - |
| `totals.scheduledMinutes` | `number` | yes | - |
| `totals.holidayMinutesDeducted` | `number` | yes | - |
| `totals.timeOffMinutesDeducted` | `number` | yes | - |
| `totals.allocatedMinutes` | `number` | yes | - |
| `totals.netAvailableMinutes` | `number` | yes | - |
| `totals.netAvailableHours` | `number` | yes | - |
| `staff` | `({ staffId: string; displayName: string; jobTitle: null \| string; workEmail: string; status: "ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREB...` | yes | - |
| `staff.staffId` | `string` | yes | - |
| `staff.displayName` | `string` | yes | - |
| `staff.jobTitle` | `string` | yes | nullable |
| `staff.workEmail` | `string` | yes | - |
| `staff.status` | `"ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDING"` | yes | enum: ACTIVE, OFFBOARDED, ON_LEAVE, PREBOARDING |
| `staff.timezone` | `string` | yes | - |
| `staff.skills` | `string[]` | yes | - |
| `staff.department` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `staff.department.code` | `string` | yes | - |
| `staff.department.id` | `string` | yes | - |
| `staff.department.name` | `string` | yes | - |
| `staff.teams` | `({ teamId: string; teamName: string; teamSlug: string; kind: "DEPARTMENT" \| "PROJECT" \| "RESOURCE_POOL"; roleInTeam: string; allocationPc...` | yes | - |
| `staff.teams.teamId` | `string` | yes | - |
| `staff.teams.teamName` | `string` | yes | - |
| `staff.teams.teamSlug` | `string` | yes | - |
| `staff.teams.kind` | `"DEPARTMENT" \| "PROJECT" \| "RESOURCE_POOL"` | yes | enum: DEPARTMENT, PROJECT, RESOURCE_POOL |
| `staff.teams.roleInTeam` | `string` | yes | - |
| `staff.teams.allocationPct` | `number` | yes | - |
| `staff.summary` | `{ scheduledMinutes: number; holidayMinutesDeducted: number; timeOffMinutesDeducted: number; allocatedMinutes: number; netAvailableMinutes...` | yes | - |
| `staff.summary.scheduledMinutes` | `number` | yes | - |
| `staff.summary.holidayMinutesDeducted` | `number` | yes | - |
| `staff.summary.timeOffMinutesDeducted` | `number` | yes | - |
| `staff.summary.allocatedMinutes` | `number` | yes | - |
| `staff.summary.netAvailableMinutes` | `number` | yes | - |
| `staff.summary.netAvailableHours` | `number` | yes | - |
| `staff.daily` | `{ date: string; scheduledMinutes: number; holidayMinutesDeducted: number; timeOffMinutesDeducted: number; allocatedMinutes: number; netAv...` | no | - |
| `staff.daily.date` | `string` | yes | - |
| `staff.daily.scheduledMinutes` | `number` | yes | - |
| `staff.daily.holidayMinutesDeducted` | `number` | yes | - |
| `staff.daily.timeOffMinutesDeducted` | `number` | yes | - |
| `staff.daily.allocatedMinutes` | `number` | yes | - |
| `staff.daily.netAvailableMinutes` | `number` | yes | - |
| `staff.daily.isWorkingDay` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.queryAvailabilityGet({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/availability" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/calendar/events

### Get Calendar Events

- SDK Method: `sdk.calendar.getCalendarEvents`
- Auth Mode: `organization`
- Required Permissions: `calendar:[read]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | yes | - |
| `to` | `string` | yes | - |
| `scope` | `"ORGANIZATION" \| "STAFF" \| "TEAM"` | no | enum: ORGANIZATION, STAFF, TEAM |
| `staffId` | `string` | no | - |
| `teamId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `includeTimeOff` | `"false" \| "true"` | no | enum: false, true |
| `includeHolidays` | `"false" \| "true"` | no | enum: false, true |
| `includeShifts` | `"false" \| "true"` | no | enum: false, true |
| `includeCustomEvents` | `"false" \| "true"` | no | enum: false, true |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `from` | `string` | yes | - |
| `to` | `string` | yes | - |
| `count` | `number` | yes | - |
| `events` | `({ id: string; kind: "CUSTOM_EVENT" \| "HOLIDAY" \| "TIME_OFF" \| "WORK_SHIFT"; title: string; start: string; end: string; allDay: boolean; ...` | yes | - |
| `events.id` | `string` | yes | - |
| `events.kind` | `"CUSTOM_EVENT" \| "HOLIDAY" \| "TIME_OFF" \| "WORK_SHIFT"` | yes | enum: CUSTOM_EVENT, HOLIDAY, TIME_OFF, WORK_SHIFT |
| `events.title` | `string` | yes | - |
| `events.start` | `string` | yes | - |
| `events.end` | `string` | yes | - |
| `events.allDay` | `boolean` | yes | - |
| `events.timezone` | `string` | yes | - |
| `events.staffId` | `string` | no | nullable |
| `events.staffName` | `string` | no | nullable |
| `events.locationId` | `string` | no | nullable |
| `events.metadata` | `Record<string, unknown>` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.getCalendarEvents({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/calendar/events" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/calendar/events

### Create Calendar Event

- SDK Method: `sdk.calendar.createCalendarEvent`
- Auth Mode: `organization`
- Required Permissions: `calendar:[manage]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | yes | - |
| `category` | `"AUDIT" \| "OTHER" \| "RECEPTION" \| "SHIFT" \| "TRANSFER"` | no | enum: AUDIT, OTHER, RECEPTION, SHIFT, TRANSFER |
| `date` | `string` | yes | - |
| `timeRange` | `string` | no | - |
| `locationId` | `string` | no | nullable |
| `ownerStaffId` | `string` | no | nullable |
| `ownerName` | `string` | no | nullable |
| `linkedRoute` | `string` | no | nullable |
| `linkedLabel` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `title` | `string` | yes | - |
| `category` | `"AUDIT" \| "OTHER" \| "RECEPTION" \| "SHIFT" \| "TRANSFER"` | yes | enum: AUDIT, OTHER, RECEPTION, SHIFT, TRANSFER |
| `date` | `string` | yes | - |
| `timeRange` | `string` | yes | - |
| `locationId` | `string` | yes | nullable |
| `locationName` | `string` | yes | nullable |
| `ownerStaffId` | `string` | yes | nullable |
| `ownerName` | `string` | yes | nullable |
| `linkedRoute` | `string` | yes | nullable |
| `linkedLabel` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `metadata` | `Record<string, never>` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.createCalendarEvent({
  "title": "string",
  "category": "AUDIT",
  "date": "2026-12-31T00:00:00.000Z",
  "timeRange": "string",
  "locationId": "location_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/calendar/events" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "category": "AUDIT",
  "date": "2026-12-31T00:00:00.000Z",
  "timeRange": "string",
  "locationId": "location_01J9XYZ"
}'
```

## PATCH /api/v1/calendar/events/:eventId

### Update Calendar Event

- SDK Method: `sdk.calendar.updateCalendarEvent`
- Auth Mode: `organization`
- Required Permissions: `calendar:[manage]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `eventId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `category` | `"AUDIT" \| "OTHER" \| "RECEPTION" \| "SHIFT" \| "TRANSFER"` | no | enum: AUDIT, OTHER, RECEPTION, SHIFT, TRANSFER |
| `date` | `string` | no | - |
| `timeRange` | `string` | no | - |
| `locationId` | `string` | no | nullable |
| `ownerStaffId` | `string` | no | nullable |
| `ownerName` | `string` | no | nullable |
| `linkedRoute` | `string` | no | nullable |
| `linkedLabel` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `title` | `string` | yes | - |
| `category` | `"AUDIT" \| "OTHER" \| "RECEPTION" \| "SHIFT" \| "TRANSFER"` | yes | enum: AUDIT, OTHER, RECEPTION, SHIFT, TRANSFER |
| `date` | `string` | yes | - |
| `timeRange` | `string` | yes | - |
| `locationId` | `string` | yes | nullable |
| `locationName` | `string` | yes | nullable |
| `ownerStaffId` | `string` | yes | nullable |
| `ownerName` | `string` | yes | nullable |
| `linkedRoute` | `string` | yes | nullable |
| `linkedLabel` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `metadata` | `Record<string, never>` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.updateCalendarEvent("eventId", {
  "title": "string",
  "category": "AUDIT",
  "date": "2026-12-31T00:00:00.000Z",
  "timeRange": "string",
  "locationId": "location_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/calendar/events/{eventId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "category": "AUDIT",
  "date": "2026-12-31T00:00:00.000Z",
  "timeRange": "string",
  "locationId": "location_01J9XYZ"
}'
```

## DELETE /api/v1/calendar/events/:eventId

### Delete Calendar Event

- SDK Method: `sdk.calendar.deleteCalendarEvent`
- Auth Mode: `organization`
- Required Permissions: `calendar:[manage]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `eventId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.deleteCalendarEvent("eventId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/calendar/events/{eventId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/calendar/feeds

### Create Calendar Feed

- SDK Method: `sdk.calendar.createCalendarFeed`
- Auth Mode: `organization`
- Required Permissions: `calendar:[read]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `scope` | `"ORGANIZATION" \| "STAFF" \| "TEAM"` | no | enum: ORGANIZATION, STAFF, TEAM |
| `staffId` | `string` | no | nullable |
| `teamId` | `string` | no | nullable |
| `includeTimeOff` | `boolean` | no | - |
| `includeHolidays` | `boolean` | no | - |
| `includeShifts` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `feed` | `{ id: string; organizationId: string; name: string; scope: "ORGANIZATION" \| "STAFF" \| "TEAM"; staffId: null \| string; teamId: null \| stri...` | yes | - |
| `feed.id` | `string` | yes | - |
| `feed.organizationId` | `string` | yes | - |
| `feed.name` | `string` | yes | - |
| `feed.scope` | `"ORGANIZATION" \| "STAFF" \| "TEAM"` | yes | enum: ORGANIZATION, STAFF, TEAM |
| `feed.staffId` | `string` | yes | nullable |
| `feed.teamId` | `string` | yes | nullable |
| `feed.includeTimeOff` | `boolean` | yes | - |
| `feed.includeHolidays` | `boolean` | yes | - |
| `feed.includeShifts` | `boolean` | yes | - |
| `feed.revokedAt` | `string` | yes | nullable |
| `feed.lastAccessedAt` | `string` | yes | nullable |
| `feed.createdByUserId` | `string` | yes | nullable |
| `feed.createdAt` | `string` | yes | - |
| `feed.updatedAt` | `string` | yes | - |
| `token` | `string` | yes | - |
| `icalPath` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.createCalendarFeed({
  "name": "Acme Operations",
  "scope": "ORGANIZATION",
  "staffId": "staff_01J9XYZ",
  "teamId": "team_01J9XYZ",
  "includeTimeOff": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/calendar/feeds" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "scope": "ORGANIZATION",
  "staffId": "staff_01J9XYZ",
  "teamId": "team_01J9XYZ",
  "includeTimeOff": true
}'
```

## GET /api/v1/calendar/feeds

### List Calendar Feeds

- SDK Method: `sdk.calendar.listCalendarFeeds`
- Auth Mode: `organization`
- Required Permissions: `calendar:[read]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; name: string; scope: "ORGANIZATION" \| "STAFF" \| "TEAM"; staffId: null \| string; teamId: null \| str...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.scope` | `"ORGANIZATION" \| "STAFF" \| "TEAM"` | yes | enum: ORGANIZATION, STAFF, TEAM |
| `items.staffId` | `string` | yes | nullable |
| `items.teamId` | `string` | yes | nullable |
| `items.includeTimeOff` | `boolean` | yes | - |
| `items.includeHolidays` | `boolean` | yes | - |
| `items.includeShifts` | `boolean` | yes | - |
| `items.revokedAt` | `string` | yes | nullable |
| `items.lastAccessedAt` | `string` | yes | nullable |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.listCalendarFeeds();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/calendar/feeds" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/calendar/feeds/:feedId/rotate

### Rotate Calendar Feed

- SDK Method: `sdk.calendar.rotateCalendarFeed`
- Auth Mode: `organization`
- Required Permissions: `calendar:[read]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `feedId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `feed` | `{ id: string; organizationId: string; name: string; scope: "ORGANIZATION" \| "STAFF" \| "TEAM"; staffId: null \| string; teamId: null \| stri...` | yes | - |
| `feed.id` | `string` | yes | - |
| `feed.organizationId` | `string` | yes | - |
| `feed.name` | `string` | yes | - |
| `feed.scope` | `"ORGANIZATION" \| "STAFF" \| "TEAM"` | yes | enum: ORGANIZATION, STAFF, TEAM |
| `feed.staffId` | `string` | yes | nullable |
| `feed.teamId` | `string` | yes | nullable |
| `feed.includeTimeOff` | `boolean` | yes | - |
| `feed.includeHolidays` | `boolean` | yes | - |
| `feed.includeShifts` | `boolean` | yes | - |
| `feed.revokedAt` | `string` | yes | nullable |
| `feed.lastAccessedAt` | `string` | yes | nullable |
| `feed.createdByUserId` | `string` | yes | nullable |
| `feed.createdAt` | `string` | yes | - |
| `feed.updatedAt` | `string` | yes | - |
| `token` | `string` | yes | - |
| `icalPath` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.rotateCalendarFeed("feedId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/calendar/feeds/{feedId}/rotate" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/calendar/feeds/:feedId

### Revoke Calendar Feed

- SDK Method: `sdk.calendar.revokeCalendarFeed`
- Auth Mode: `organization`
- Required Permissions: `calendar:[read]`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `feedId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `scope` | `"ORGANIZATION" \| "STAFF" \| "TEAM"` | yes | enum: ORGANIZATION, STAFF, TEAM |
| `staffId` | `string` | yes | nullable |
| `teamId` | `string` | yes | nullable |
| `includeTimeOff` | `boolean` | yes | - |
| `includeHolidays` | `boolean` | yes | - |
| `includeShifts` | `boolean` | yes | - |
| `revokedAt` | `string` | yes | nullable |
| `lastAccessedAt` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.revokeCalendarFeed("feedId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/calendar/feeds/{feedId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/calendar/ical

### Get Ical Feed

- SDK Method: `sdk.calendar.getIcalFeed`
- Auth Mode: `public`
- Controller: `AvailabilityCalendarController` (`apps/api/src/staff/calendar.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `token` | `string` | yes | - |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.calendar.getIcalFeed({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/calendar/ical"
```
