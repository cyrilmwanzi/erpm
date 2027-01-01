# Teams API Reference

> Scace REST API namespace `sdk.teams` (Workforce & Operations) — 7 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.teams`
- HTML URL: https://docs.scace.io/api/teams
- Markdown URL: https://docs.scace.io/api/teams.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/teams` | `sdk.teams.createTeam` | organization |
| GET | `/api/v1/teams` | `sdk.teams.listTeams` | organization |
| GET | `/api/v1/teams/:teamId` | `sdk.teams.getTeam` | organization |
| PATCH | `/api/v1/teams/:teamId` | `sdk.teams.updateTeam` | organization |
| POST | `/api/v1/teams/:teamId/archive` | `sdk.teams.archiveTeam` | organization |
| POST | `/api/v1/teams/:teamId/members` | `sdk.teams.upsertTeamMember` | organization |
| DELETE | `/api/v1/teams/:teamId/members/:staffId` | `sdk.teams.removeTeamMember` | organization |

## POST /api/v1/teams

### Create Team

- SDK Method: `sdk.teams.createTeam`
- Auth Mode: `organization`
- Required Permissions: `team:[create]`
- Controller: `TeamsController` (`apps/api/src/staff/teams.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `slug` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `kind` | `"DEPARTMENT" \| "PROJECT" \| "RESOURCE_POOL"` | no | enum: DEPARTMENT, PROJECT, RESOURCE_POOL |
| `departmentId` | `string` | no | nullable |
| `leadStaffId` | `string` | no | nullable |
| `defaultAllocationPct` | `number` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; leadStaff: null | { displayName: string; id: string; jobTitle: null | string; }; }) & ({ id: string; organizationId: string; name: string; slug: string; description: null | string; kind: "DEPARTMENT" | "PROJECT" | "RESOURCE_POOL"; status: "ACTIVE" | "ARCHIVED"; departmentId: null | string; leadStaffId: null | string; defaultAllocationPct: number; metadata: JsonValue; archivedAt: null | string; createdByUserId: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.teams.createTeam({
  "name": "Acme Operations",
  "slug": "acme-roasters",
  "description": "string",
  "kind": "DEPARTMENT",
  "departmentId": "department_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/teams" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "slug": "acme-roasters",
  "description": "string",
  "kind": "DEPARTMENT",
  "departmentId": "department_01J9XYZ"
}'
```

## GET /api/v1/teams

### List Teams

- SDK Method: `sdk.teams.listTeams`
- Auth Mode: `organization`
- Required Permissions: `team:[read]`
- Controller: `TeamsController` (`apps/api/src/staff/teams.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `kind` | `"DEPARTMENT" \| "PROJECT" \| "RESOURCE_POOL"` | no | enum: DEPARTMENT, PROJECT, RESOURCE_POOL |
| `status` | `"ACTIVE" \| "ARCHIVED"` | no | enum: ACTIVE, ARCHIVED |
| `departmentId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ _count: { members: number; }; department: null \| { code: string; id: string; name: string; }; leadStaff: null \| { displayName: string...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.teams.listTeams({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/teams" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/teams/:teamId

### Get Team

- SDK Method: `sdk.teams.getTeam`
- Auth Mode: `organization`
- Required Permissions: `team:[read]`
- Controller: `TeamsController` (`apps/api/src/staff/teams.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `teamId` | `string` |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; leadStaff: null | { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; members: ({ staff: { displayName: string; id: string; jobTitle: JsonValue; skills: JsonValue[]; status: JsonValue; timezone: string; weeklyCapacityMinutes: number; workEmail: string; }; } & ({ id: string; organizationId: string; teamId: string; staffId: string; roleInTeam: string; allocationPct: number; startDate: null | string; endDate: null | string; isActive: boolean; createdAt: string; updatedAt: string; }))[]; }) & ({ id:...
```

#### TypeScript SDK Example

```ts
const result = await sdk.teams.getTeam("teamId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/teams/{teamId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/teams/:teamId

### Update Team

- SDK Method: `sdk.teams.updateTeam`
- Auth Mode: `organization`
- Required Permissions: `team:[update]`
- Controller: `TeamsController` (`apps/api/src/staff/teams.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `teamId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `slug` | `string` | no | - |
| `description` | `string` | no | nullable |
| `kind` | `"DEPARTMENT" \| "PROJECT" \| "RESOURCE_POOL"` | no | enum: DEPARTMENT, PROJECT, RESOURCE_POOL |
| `departmentId` | `string` | no | nullable |
| `leadStaffId` | `string` | no | nullable |
| `defaultAllocationPct` | `number` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `slug` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `kind` | `"DEPARTMENT" \| "PROJECT" \| "RESOURCE_POOL"` | yes | enum: DEPARTMENT, PROJECT, RESOURCE_POOL |
| `status` | `"ACTIVE" \| "ARCHIVED"` | yes | enum: ACTIVE, ARCHIVED |
| `departmentId` | `string` | yes | nullable |
| `leadStaffId` | `string` | yes | nullable |
| `defaultAllocationPct` | `number` | yes | - |
| `metadata` | `JsonValue` | yes | - |
| `archivedAt` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.teams.updateTeam("teamId", {
  "name": "Acme Operations",
  "slug": "acme-roasters",
  "description": "string",
  "kind": "DEPARTMENT",
  "departmentId": "department_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/teams/{teamId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "slug": "acme-roasters",
  "description": "string",
  "kind": "DEPARTMENT",
  "departmentId": "department_01J9XYZ"
}'
```

## POST /api/v1/teams/:teamId/archive

### Archive Team

- SDK Method: `sdk.teams.archiveTeam`
- Auth Mode: `organization`
- Required Permissions: `team:[archive]`
- Controller: `TeamsController` (`apps/api/src/staff/teams.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `teamId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `slug` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `kind` | `"DEPARTMENT" \| "PROJECT" \| "RESOURCE_POOL"` | yes | enum: DEPARTMENT, PROJECT, RESOURCE_POOL |
| `status` | `"ACTIVE" \| "ARCHIVED"` | yes | enum: ACTIVE, ARCHIVED |
| `departmentId` | `string` | yes | nullable |
| `leadStaffId` | `string` | yes | nullable |
| `defaultAllocationPct` | `number` | yes | - |
| `metadata` | `JsonValue` | yes | - |
| `archivedAt` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.teams.archiveTeam("teamId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/teams/{teamId}/archive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/teams/:teamId/members

### Upsert Team Member

- SDK Method: `sdk.teams.upsertTeamMember`
- Auth Mode: `organization`
- Required Permissions: `team:[update]`
- Controller: `TeamsController` (`apps/api/src/staff/teams.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `teamId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | yes | - |
| `roleInTeam` | `string` | no | - |
| `allocationPct` | `number` | no | - |
| `startDate` | `string` | no | nullable |
| `endDate` | `string` | no | nullable |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `member` | `({ staff: { displayName: string; id: string; jobTitle: null \| string; workEmail: string; }; }) & ({ id: string; organizationId: string; t...` | yes | - |
| `totalActiveAllocationPct` | `number` | yes | - |
| `isOverallocated` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.teams.upsertTeamMember("teamId", {
  "staffId": "staff_01J9XYZ",
  "roleInTeam": "admin",
  "allocationPct": 1,
  "startDate": "2026-12-31T00:00:00.000Z",
  "endDate": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/teams/{teamId}/members" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ",
  "roleInTeam": "admin",
  "allocationPct": 1,
  "startDate": "2026-12-31T00:00:00.000Z",
  "endDate": "2026-12-31T00:00:00.000Z"
}'
```

## DELETE /api/v1/teams/:teamId/members/:staffId

### Remove Team Member

- SDK Method: `sdk.teams.removeTeamMember`
- Auth Mode: `organization`
- Required Permissions: `team:[update]`
- Controller: `TeamsController` (`apps/api/src/staff/teams.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `teamId` | `string` |
| `staffId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `removed` | `boolean` | yes | - |
| `teamId` | `string` | yes | - |
| `staffId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.teams.removeTeamMember("teamId", "staffId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/teams/{teamId}/members/{staffId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
