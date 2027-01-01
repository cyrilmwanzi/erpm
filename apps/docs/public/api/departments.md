# Departments API Reference

> Scace REST API namespace `sdk.departments` (Workforce & Operations) — 6 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.departments`
- HTML URL: https://docs.scace.io/api/departments
- Markdown URL: https://docs.scace.io/api/departments.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/departments` | `sdk.departments.createDepartment` | organization |
| GET | `/api/v1/departments` | `sdk.departments.listDepartments` | organization |
| GET | `/api/v1/departments/tree` | `sdk.departments.getDepartmentTree` | organization |
| GET | `/api/v1/departments/:departmentId` | `sdk.departments.getDepartment` | organization |
| PATCH | `/api/v1/departments/:departmentId` | `sdk.departments.updateDepartment` | organization |
| POST | `/api/v1/departments/:departmentId/archive` | `sdk.departments.archiveDepartment` | organization |

## POST /api/v1/departments

### Create Department

- SDK Method: `sdk.departments.createDepartment`
- Auth Mode: `organization`
- Required Permissions: `department:[create]`
- Controller: `DepartmentsController` (`apps/api/src/staff/departments.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `code` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `parentDepartmentId` | `string` | no | nullable |
| `leadStaffId` | `string` | no | nullable |

#### Response Type

```ts
({ leadStaff: null | { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; }) & ({ id: string; organizationId: string; name: string; code: string; description: null | string; parentDepartmentId: null | string; leadStaffId: null | string; status: "ACTIVE" | "ARCHIVED"; archivedAt: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.departments.createDepartment({
  "name": "Acme Operations",
  "code": "string",
  "description": "string",
  "parentDepartmentId": "parentdepartment_01J9XYZ",
  "leadStaffId": "leadstaff_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/departments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "code": "string",
  "description": "string",
  "parentDepartmentId": "parentdepartment_01J9XYZ",
  "leadStaffId": "leadstaff_01J9XYZ"
}'
```

## GET /api/v1/departments

### List Departments

- SDK Method: `sdk.departments.listDepartments`
- Auth Mode: `organization`
- Required Permissions: `department:[read]`
- Controller: `DepartmentsController` (`apps/api/src/staff/departments.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "ARCHIVED"` | no | enum: ACTIVE, ARCHIVED |
| `parentDepartmentId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ _count: { childDepartments: number; staffMembers: number; }; leadStaff: null \| { displayName: string; id: string; jobTitle: JsonValue...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.departments.listDepartments({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/departments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/departments/tree

### Get Department Tree

- SDK Method: `sdk.departments.getDepartmentTree`
- Auth Mode: `organization`
- Required Permissions: `department:[read]`
- Controller: `DepartmentsController` (`apps/api/src/staff/departments.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `tree` | `({ id: string; name: string; code: string; status: "ACTIVE" \| "ARCHIVED"; parentDepartmentId: null \| string; leadStaffId: null \| string; ...` | yes | - |
| `tree.id` | `string` | yes | - |
| `tree.name` | `string` | yes | - |
| `tree.code` | `string` | yes | - |
| `tree.status` | `"ACTIVE" \| "ARCHIVED"` | yes | enum: ACTIVE, ARCHIVED |
| `tree.parentDepartmentId` | `string` | yes | nullable |
| `tree.leadStaffId` | `string` | yes | nullable |
| `tree.children` | `JsonValue[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.departments.getDepartmentTree();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/departments/tree" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/departments/:departmentId

### Get Department

- SDK Method: `sdk.departments.getDepartment`
- Auth Mode: `organization`
- Required Permissions: `department:[read]`
- Controller: `DepartmentsController` (`apps/api/src/staff/departments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `departmentId` | `string` |

#### Response Type

```ts
({ _count: { staffMembers: number; teams: number; }; childDepartments: ({ code: string; id: string; name: string; status: "ACTIVE" | "ARCHIVED"; })[]; leadStaff: null | { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; parentDepartment: null | { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; name: string; code: string; description: null | string; parentDepartmentId: null | string; leadStaffId: null | string; status: "ACTIVE" | "ARCHIVED"; archivedAt: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.departments.getDepartment("departmentId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/departments/{departmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/departments/:departmentId

### Update Department

- SDK Method: `sdk.departments.updateDepartment`
- Auth Mode: `organization`
- Required Permissions: `department:[update]`
- Controller: `DepartmentsController` (`apps/api/src/staff/departments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `departmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `code` | `string` | no | - |
| `description` | `string` | no | nullable |
| `parentDepartmentId` | `string` | no | nullable |
| `leadStaffId` | `string` | no | nullable |

#### Response Type

```ts
({ leadStaff: null | { displayName: string; id: string; jobTitle: null | string; workEmail: string; }; }) & ({ id: string; organizationId: string; name: string; code: string; description: null | string; parentDepartmentId: null | string; leadStaffId: null | string; status: "ACTIVE" | "ARCHIVED"; archivedAt: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.departments.updateDepartment("departmentId", {
  "name": "Acme Operations",
  "code": "string",
  "description": "string",
  "parentDepartmentId": "parentdepartment_01J9XYZ",
  "leadStaffId": "leadstaff_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/departments/{departmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "code": "string",
  "description": "string",
  "parentDepartmentId": "parentdepartment_01J9XYZ",
  "leadStaffId": "leadstaff_01J9XYZ"
}'
```

## POST /api/v1/departments/:departmentId/archive

### Archive Department

- SDK Method: `sdk.departments.archiveDepartment`
- Auth Mode: `organization`
- Required Permissions: `department:[archive]`
- Controller: `DepartmentsController` (`apps/api/src/staff/departments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `departmentId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `code` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `parentDepartmentId` | `string` | yes | nullable |
| `leadStaffId` | `string` | yes | nullable |
| `status` | `"ACTIVE" \| "ARCHIVED"` | yes | enum: ACTIVE, ARCHIVED |
| `archivedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.departments.archiveDepartment("departmentId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/departments/{departmentId}/archive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
