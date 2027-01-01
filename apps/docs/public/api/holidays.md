# Holidays API Reference

> Scace REST API namespace `sdk.holidays` (Workforce & Operations) — 3 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.holidays`
- HTML URL: https://docs.scace.io/api/holidays
- Markdown URL: https://docs.scace.io/api/holidays.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/holidays` | `sdk.holidays.createHoliday` | organization |
| GET | `/api/v1/holidays` | `sdk.holidays.listHolidays` | organization |
| DELETE | `/api/v1/holidays/:holidayId` | `sdk.holidays.deleteHoliday` | organization |

## POST /api/v1/holidays

### Create Holiday

- SDK Method: `sdk.holidays.createHoliday`
- Auth Mode: `organization`
- Required Permissions: `calendar:[manage]`
- Controller: `HolidaysController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `date` | `string` | yes | - |
| `isRecurringAnnual` | `boolean` | no | - |
| `isHalfDay` | `boolean` | no | - |
| `locationId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ location: null | { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; name: string; date: string; isRecurringAnnual: boolean; isHalfDay: boolean; locationId: null | string; notes: null | string; createdByUserId: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.holidays.createHoliday({
  "name": "Acme Operations",
  "date": "2026-12-31T00:00:00.000Z",
  "isRecurringAnnual": true,
  "isHalfDay": true,
  "locationId": "location_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/holidays" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "date": "2026-12-31T00:00:00.000Z",
  "isRecurringAnnual": true,
  "isHalfDay": true,
  "locationId": "location_01J9XYZ"
}'
```

## GET /api/v1/holidays

### List Holidays

- SDK Method: `sdk.holidays.listHolidays`
- Auth Mode: `organization`
- Required Permissions: `calendar:[read]`
- Controller: `HolidaysController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `locationId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ location: null \| { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; name: string; date: string;...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.holidays.listHolidays({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/holidays" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/holidays/:holidayId

### Delete Holiday

- SDK Method: `sdk.holidays.deleteHoliday`
- Auth Mode: `organization`
- Required Permissions: `calendar:[manage]`
- Controller: `HolidaysController` (`apps/api/src/staff/schedules-leave.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `holidayId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.holidays.deleteHoliday("holidayId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/holidays/{holidayId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
