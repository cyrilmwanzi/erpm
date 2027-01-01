# Device Terminals API Reference

> Scace REST API namespace `sdk.auth.devices` (Identity & Access) — 4 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.auth.devices`
- HTML URL: https://docs.scace.io/api/auth-devices
- Markdown URL: https://docs.scace.io/api/auth-devices.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/auth/devices` | `sdk.auth.devices.list` | organization |
| PATCH | `/api/v1/auth/devices/:deviceId` | `sdk.auth.devices.update` | organization |
| POST | `/api/v1/auth/devices/:deviceId/revoke` | `sdk.auth.devices.revoke` | organization |
| DELETE | `/api/v1/auth/devices/:deviceId` | `sdk.auth.devices.delete` | organization |

## GET /api/v1/auth/devices

### List

- SDK Method: `sdk.auth.devices.list`
- Auth Mode: `organization`
- Required Permissions: `device:[read]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deviceType` | `"ANDROID" \| "POS_TERMINAL" \| "PRODUCTION_KIOSK" \| "SCANNER" \| "SYSTEM_AGENT"` | no | enum: ANDROID, POS_TERMINAL, PRODUCTION_KIOSK, SCANNER, SYSTEM_AGENT |
| `status` | `"ACTIVE" \| "REVOKED" \| "SUSPENDED"` | no | enum: ACTIVE, REVOKED, SUSPENDED |
| `locationId` | `string` | no | - |
| `userId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ location: null \| { code: string; id: string; name: string; type: JsonValue; }; oauthClient: null \| { appCategory: JsonValue; clientId...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.devices.list({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/devices" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/auth/devices/:deviceId

### Update

- SDK Method: `sdk.auth.devices.update`
- Auth Mode: `organization`
- Required Permissions: `device:[update]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deviceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `status` | `"ACTIVE" \| "SUSPENDED"` | no | enum: ACTIVE, SUSPENDED |
| `trusted` | `boolean` | no | - |
| `locationId` | `string` | no | nullable |
| `ipAllowlist` | `string[]` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `oauthClientId` | `string` | yes | nullable |
| `userId` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `workCenterId` | `string` | yes | nullable |
| `deviceType` | `"ANDROID" \| "POS_TERMINAL" \| "PRODUCTION_KIOSK" \| "SCANNER" \| "SYSTEM_AGENT"` | yes | enum: ANDROID, POS_TERMINAL, PRODUCTION_KIOSK, SCANNER, SYSTEM_AGENT |
| `deviceCode` | `string` | yes | nullable |
| `deviceIdentifier` | `string` | yes | - |
| `name` | `string` | yes | - |
| `osVersion` | `string` | yes | nullable |
| `appVersion` | `string` | yes | nullable |
| `credentialPrefix` | `string` | yes | nullable |
| `credentialHash` | `string` | yes | nullable |
| `allowedScopes` | `string[]` | yes | - |
| `requireUserCheckIn` | `boolean` | yes | - |
| `restrictToBranchStaff` | `boolean` | yes | - |
| `checkInTtlMinutes` | `number` | yes | - |
| `idleTimeoutMinutes` | `number` | yes | - |
| `status` | `"ACTIVE" \| "PENDING_INITIALIZATION" \| "REVOKED" \| "SUSPENDED"` | yes | enum: ACTIVE, PENDING_INITIALIZATION, REVOKED, SUSPENDED |
| `trusted` | `boolean` | yes | - |
| `ipAllowlist` | `string[]` | yes | - |
| `initializedAt` | `string` | yes | nullable |
| `initializedByUserId` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `lastSeenAt` | `string` | yes | nullable |
| `lastIp` | `string` | yes | nullable |
| `revokedAt` | `string` | yes | nullable |
| `revokedByUserId` | `string` | yes | nullable |
| `revokeReason` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.devices.update("deviceId", {
  "name": "Acme Operations",
  "status": "ACTIVE",
  "trusted": true,
  "locationId": "location_01J9XYZ",
  "ipAllowlist": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/auth/devices/{deviceId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "status": "ACTIVE",
  "trusted": true,
  "locationId": "location_01J9XYZ",
  "ipAllowlist": [
    "string"
  ]
}'
```

## POST /api/v1/auth/devices/:deviceId/revoke

### Revoke

- SDK Method: `sdk.auth.devices.revoke`
- Auth Mode: `organization`
- Required Permissions: `device:[revoke]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deviceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `status` | `"ACTIVE" \| "PENDING_INITIALIZATION" \| "REVOKED" \| "SUSPENDED"` | yes | enum: ACTIVE, PENDING_INITIALIZATION, REVOKED, SUSPENDED |
| `revokedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.devices.revoke("deviceId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/devices/{deviceId}/revoke" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## DELETE /api/v1/auth/devices/:deviceId

### Delete

- SDK Method: `sdk.auth.devices.delete`
- Auth Mode: `organization`
- Required Permissions: `device:[revoke]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deviceId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `status` | `"ACTIVE" \| "PENDING_INITIALIZATION" \| "REVOKED" \| "SUSPENDED"` | yes | enum: ACTIVE, PENDING_INITIALIZATION, REVOKED, SUSPENDED |
| `revokedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.devices.delete("deviceId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/auth/devices/{deviceId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
