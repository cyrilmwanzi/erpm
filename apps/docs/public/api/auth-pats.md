# Personal Access Tokens API Reference

> Scace REST API namespace `sdk.auth.pats` (Identity & Access) — 5 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.auth.pats`
- HTML URL: https://docs.scace.io/api/auth-pats
- Markdown URL: https://docs.scace.io/api/auth-pats.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/auth/pats/scopes` | `sdk.auth.pats.listScopes` | organization |
| POST | `/api/v1/auth/pats` | `sdk.auth.pats.create` | organization |
| GET | `/api/v1/auth/pats` | `sdk.auth.pats.list` | organization |
| POST | `/api/v1/auth/pats/:patId/revoke` | `sdk.auth.pats.revoke` | organization |
| DELETE | `/api/v1/auth/pats/:patId` | `sdk.auth.pats.delete` | organization |

## GET /api/v1/auth/pats/scopes

### List Scopes

- SDK Method: `sdk.auth.pats.listScopes`
- Auth Mode: `organization`
- Required Permissions: `apiToken:[read]`
- Controller: `PatController` (`apps/api/src/auth/pat.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `scopes` | `string[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.pats.listScopes();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/pats/scopes" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/auth/pats

### Create

- SDK Method: `sdk.auth.pats.create`
- Auth Mode: `organization`
- Required Permissions: `apiToken:[create]`
- Controller: `PatController` (`apps/api/src/auth/pat.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `scopes` | `string[]` | yes | - |
| `expiresAt` | `string` | no | - |
| `expiresInDays` | `number` | no | - |
| `ipAllowlist` | `string[]` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `token` | `string` | yes | - |
| `warning` | `string` | yes | - |
| `createdAt` | `string` | yes | - |
| `expiresAt` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `ipAllowlist` | `string[]` | yes | - |
| `name` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `scopes` | `string[]` | yes | - |
| `tokenPrefix` | `string` | yes | - |
| `userId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.pats.create({
  "name": "Acme Operations",
  "scopes": [
    "string"
  ],
  "expiresAt": "2026-12-31T00:00:00.000Z",
  "expiresInDays": 7,
  "ipAllowlist": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/pats" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "scopes": [
    "string"
  ],
  "expiresAt": "2026-12-31T00:00:00.000Z",
  "expiresInDays": 7,
  "ipAllowlist": [
    "string"
  ]
}'
```

## GET /api/v1/auth/pats

### List

- SDK Method: `sdk.auth.pats.list`
- Auth Mode: `organization`
- Required Permissions: `apiToken:[read]`
- Controller: `PatController` (`apps/api/src/auth/pat.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `includeAll` | `"false" \| "true"` | no | enum: false, true |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ createdAt: string; expiresAt: null \| string; id: string; ipAllowlist: string[]; lastUsedAt: null \| string; lastUsedIp: null \| string; ...` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.expiresAt` | `string` | yes | nullable |
| `items.id` | `string` | yes | - |
| `items.ipAllowlist` | `string[]` | yes | - |
| `items.lastUsedAt` | `string` | yes | nullable |
| `items.lastUsedIp` | `string` | yes | nullable |
| `items.name` | `string` | yes | - |
| `items.revokedAt` | `string` | yes | nullable |
| `items.revokedByUserId` | `string` | yes | nullable |
| `items.scopes` | `string[]` | yes | - |
| `items.tokenPrefix` | `string` | yes | - |
| `items.user` | `{ email: string; id: string; name: string; }` | yes | - |
| `items.user.email` | `string` | yes | - |
| `items.user.id` | `string` | yes | - |
| `items.user.name` | `string` | yes | - |
| `items.userId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.pats.list({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/pats" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/auth/pats/:patId/revoke

### Revoke

- SDK Method: `sdk.auth.pats.revoke`
- Auth Mode: `organization`
- Required Permissions: `apiToken:[revoke]`
- Controller: `PatController` (`apps/api/src/auth/pat.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `patId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `revoked` | `boolean` | yes | - |
| `revokedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.pats.revoke("patId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/pats/{patId}/revoke" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/auth/pats/:patId

### Delete

- SDK Method: `sdk.auth.pats.delete`
- Auth Mode: `organization`
- Required Permissions: `apiToken:[revoke]`
- Controller: `PatController` (`apps/api/src/auth/pat.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `patId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `revoked` | `boolean` | yes | - |
| `revokedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.pats.delete("patId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/auth/pats/{patId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
