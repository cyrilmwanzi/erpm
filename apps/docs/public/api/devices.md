# Branch Devices & Check-In API Reference

> Scace REST API namespace `sdk.devices` (Identity & Access) — 15 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.devices`
- HTML URL: https://docs.scace.io/api/devices
- Markdown URL: https://docs.scace.io/api/devices.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/devices/initialize` | `sdk.devices.initialize` | public |
| GET | `/api/v1/devices/current` | `sdk.devices.getCurrentContext` | organization |
| POST | `/api/v1/devices/check-in` | `sdk.devices.checkIn` | organization |
| POST | `/api/v1/devices/check-out` | `sdk.devices.checkOut` | organization |
| PUT | `/api/v1/devices/staff/:staffId/credential` | `sdk.devices.setStaffCredential` | organization |
| DELETE | `/api/v1/devices/staff/:staffId/credential` | `sdk.devices.revokeStaffCredential` | organization |
| POST | `/api/v1/devices` | `sdk.devices.createDevice` | organization |
| GET | `/api/v1/devices` | `sdk.devices.listDevices` | organization |
| GET | `/api/v1/devices/:deviceId` | `sdk.devices.getDevice` | organization |
| PATCH | `/api/v1/devices/:deviceId` | `sdk.devices.updateDevice` | organization |
| POST | `/api/v1/devices/:deviceId/setup-token` | `sdk.devices.issueSetupToken` | organization |
| POST | `/api/v1/devices/:deviceId/force-checkout` | `sdk.devices.forceCheckOut` | organization |
| GET | `/api/v1/devices/:deviceId/activity` | `sdk.devices.listActivity` | organization |
| POST | `/api/v1/devices/:deviceId/revoke` | `sdk.devices.revokeDevicePost` | organization |
| DELETE | `/api/v1/devices/:deviceId` | `sdk.devices.revokeDeviceDelete` | organization |

## POST /api/v1/devices/initialize

### Initialize

- SDK Method: `sdk.devices.initialize`
- Auth Mode: `public`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `setupToken` | `string` | no | - |
| `setupCode` | `string` | no | - |
| `setupCredential` | `unknown` | no | - |
| `deviceIdentifier` | `string` | no | - |
| `hardwareId` | `unknown` | no | - |
| `deviceId` | `unknown` | no | - |
| `name` | `string` | no | - |
| `osVersion` | `string` | no | - |
| `appVersion` | `string` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `device` | `{ [key: string]: unknown; }` | yes | - |
| `credential` | `string` | yes | - |
| `credentialPrefix` | `string` | yes | - |
| `branch` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | nullable |
| `branch.code` | `string` | yes | - |
| `branch.id` | `string` | yes | - |
| `branch.name` | `string` | yes | - |
| `branch.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `workCenter` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `workCenter.code` | `string` | yes | - |
| `workCenter.id` | `string` | yes | - |
| `workCenter.name` | `string` | yes | - |
| `requireUserCheckIn` | `boolean` | yes | - |
| `warning` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.initialize({
  "setupToken": "string",
  "setupCode": "string",
  "setupCredential": "string",
  "deviceIdentifier": "string",
  "hardwareId": "hardware_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/devices/initialize" \
  -H "Content-Type: application/json" \
  -d '{
  "setupToken": "string",
  "setupCode": "string",
  "setupCredential": "string",
  "deviceIdentifier": "string",
  "hardwareId": "hardware_01J9XYZ"
}'
```

## GET /api/v1/devices/current

### Get Current Context

- SDK Method: `sdk.devices.getCurrentContext`
- Auth Mode: `organization`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `device` | `{ [key: string]: unknown; }` | yes | - |
| `branch` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | nullable |
| `branch.code` | `string` | yes | - |
| `branch.id` | `string` | yes | - |
| `branch.name` | `string` | yes | - |
| `branch.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `workCenter` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `workCenter.code` | `string` | yes | - |
| `workCenter.id` | `string` | yes | - |
| `workCenter.name` | `string` | yes | - |
| `checkInRequired` | `boolean` | yes | - |
| `isUserCheckedIn` | `boolean` | yes | - |
| `activeCheckIn` | `({ staff: { displayName: string; employeeCode: null \| string; id: string; jobTitle: null \| string; }; }) & ({ id: string; organizationId:...` | yes | nullable |
| `operator` | `{ userId: string; memberId: string; role: string; staffId: string; employeeCode: null \| string; displayName: string; jobTitle: null \| str...` | yes | nullable |
| `operator.userId` | `string` | yes | - |
| `operator.memberId` | `string` | yes | - |
| `operator.role` | `string` | yes | - |
| `operator.staffId` | `string` | yes | - |
| `operator.employeeCode` | `string` | yes | nullable |
| `operator.displayName` | `string` | yes | - |
| `operator.jobTitle` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.getCurrentContext();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/devices/current" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/devices/check-in

### Check In

- SDK Method: `sdk.devices.checkIn`
- Auth Mode: `organization`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `pin` | `string` | no | - |
| `badgeCode` | `string` | no | - |
| `employeeCode` | `string` | no | - |
| `staffId` | `string` | no | - |
| `deviceId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `checkInSession` | `{ id: string; deviceId: string; staffId: string; memberId: string; userId: string; locationId: null \| string; checkInMethod: "BADGE" \| "M...` | yes | - |
| `checkInSession.id` | `string` | yes | - |
| `checkInSession.deviceId` | `string` | yes | - |
| `checkInSession.staffId` | `string` | yes | - |
| `checkInSession.memberId` | `string` | yes | - |
| `checkInSession.userId` | `string` | yes | - |
| `checkInSession.locationId` | `string` | yes | nullable |
| `checkInSession.checkInMethod` | `"BADGE" \| "MANUAL" \| "PIN"` | yes | enum: BADGE, MANUAL, PIN |
| `checkInSession.status` | `"ACTIVE" \| "CHECKED_OUT" \| "EXPIRED" \| "FORCE_REVOKED" \| "SWITCHED"` | yes | enum: ACTIVE, CHECKED_OUT, EXPIRED, FORCE_REVOKED, SWITCHED |
| `checkInSession.checkedInAt` | `string` | yes | - |
| `checkInSession.expiresAt` | `string` | yes | - |
| `checkInToken` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |
| `device` | `{ [key: string]: unknown; }` | yes | - |
| `branch` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | nullable |
| `branch.code` | `string` | yes | - |
| `branch.id` | `string` | yes | - |
| `branch.name` | `string` | yes | - |
| `branch.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `workCenter` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `workCenter.code` | `string` | yes | - |
| `workCenter.id` | `string` | yes | - |
| `workCenter.name` | `string` | yes | - |
| `operator` | `{ userId: string; email: string; name: string; memberId: string; role: string; staffId: string; employeeCode: null \| string; displayName:...` | yes | - |
| `operator.userId` | `string` | yes | - |
| `operator.email` | `string` | yes | - |
| `operator.name` | `string` | yes | - |
| `operator.memberId` | `string` | yes | - |
| `operator.role` | `string` | yes | - |
| `operator.staffId` | `string` | yes | - |
| `operator.employeeCode` | `string` | yes | nullable |
| `operator.displayName` | `string` | yes | - |
| `operator.jobTitle` | `string` | yes | nullable |
| `operator.permissions` | `Record<"ac" \| "apiToken" \| "auditLog" \| "billing" \| "calendar" \| "communication" \| "crm" \| "customer" \| "customerPo" \| "deliveryCarrier" ...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.checkIn({
  "pin": "string",
  "badgeCode": "string",
  "employeeCode": "string",
  "staffId": "staff_01J9XYZ",
  "deviceId": "device_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/devices/check-in" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "pin": "string",
  "badgeCode": "string",
  "employeeCode": "string",
  "staffId": "staff_01J9XYZ",
  "deviceId": "device_01J9XYZ"
}'
```

## POST /api/v1/devices/check-out

### Check Out

- SDK Method: `sdk.devices.checkOut`
- Auth Mode: `organization`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `checkedOut` | `boolean` | yes | - |
| `count` | `number` | yes | - |
| `checkedOutAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.checkOut({
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/devices/check-out" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## PUT /api/v1/devices/staff/:staffId/credential

### Set Staff Credential

- SDK Method: `sdk.devices.setStaffCredential`
- Auth Mode: `organization`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `pin` | `string` | no | - |
| `badgeCode` | `string` | no | - |
| `clearBadge` | `boolean` | no | nullable |
| `isActive` | `boolean` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `hasPin` | `boolean` | yes | - |
| `hasBadge` | `boolean` | yes | - |
| `badgeCodeLast4` | `string` | yes | nullable |
| `isActive` | `boolean` | yes | - |
| `lockedUntil` | `string` | yes | nullable |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.setStaffCredential("staffId", {
  "pin": "string",
  "badgeCode": "string",
  "clearBadge": true,
  "isActive": true
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/devices/staff/{staffId}/credential" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "pin": "string",
  "badgeCode": "string",
  "clearBadge": true,
  "isActive": true
}'
```

## DELETE /api/v1/devices/staff/:staffId/credential

### Revoke Staff Credential

- SDK Method: `sdk.devices.revokeStaffCredential`
- Auth Mode: `organization`
- Required Permissions: `device:[manageCheckIns]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | yes | - |
| `revoked` | `boolean` | yes | - |
| `revokedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.revokeStaffCredential("staffId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/devices/staff/{staffId}/credential" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/devices

### Create Device

- SDK Method: `sdk.devices.createDevice`
- Auth Mode: `organization`
- Required Permissions: `device:[create]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `deviceCode` | `string` | no | - |
| `deviceType` | `"ANDROID" \| "POS_TERMINAL" \| "PRODUCTION_KIOSK" \| "SCANNER" \| "SYSTEM_AGENT"` | yes | enum: ANDROID, POS_TERMINAL, PRODUCTION_KIOSK, SCANNER, SYSTEM_AGENT |
| `locationId` | `string` | yes | - |
| `workCenterId` | `string` | no | nullable |
| `allowedScopes` | `string[]` | no | - |
| `requireUserCheckIn` | `boolean` | no | - |
| `restrictToBranchStaff` | `boolean` | no | - |
| `checkInTtlMinutes` | `number` | no | - |
| `idleTimeoutMinutes` | `number` | no | - |
| `ipAllowlist` | `string[]` | no | - |
| `setupExpiresInMinutes` | `number` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `device` | `{ [key: string]: unknown; }` | yes | - |
| `setupCode` | `string` | yes | - |
| `setupToken` | `string` | yes | - |
| `setupExpiresAt` | `string` | yes | - |
| `warning` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.createDevice({
  "name": "Acme Operations",
  "deviceCode": "string",
  "deviceType": "ANDROID",
  "locationId": "location_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/devices" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "deviceCode": "string",
  "deviceType": "ANDROID",
  "locationId": "location_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ"
}'
```

## GET /api/v1/devices

### List Devices

- SDK Method: `sdk.devices.listDevices`
- Auth Mode: `organization`
- Required Permissions: `device:[read]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deviceType` | `"ANDROID" \| "POS_TERMINAL" \| "PRODUCTION_KIOSK" \| "SCANNER" \| "SYSTEM_AGENT"` | no | enum: ANDROID, POS_TERMINAL, PRODUCTION_KIOSK, SCANNER, SYSTEM_AGENT |
| `status` | `"ACTIVE" \| "PENDING_INITIALIZATION" \| "REVOKED" \| "SUSPENDED"` | no | enum: ACTIVE, PENDING_INITIALIZATION, REVOKED, SUSPENDED |
| `locationId` | `string` | no | - |
| `workCenterId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `{ [key: string]: unknown; }[]` | yes | - |
| `nextCursor` | `Record<string, never>` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.listDevices({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/devices" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/devices/:deviceId

### Get Device

- SDK Method: `sdk.devices.getDevice`
- Auth Mode: `organization`
- Required Permissions: `device:[read]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deviceId` | `string` |

#### Response Type

```ts
{ [key: string]: unknown; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.devices.getDevice("deviceId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/devices/{deviceId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/devices/:deviceId

### Update Device

- SDK Method: `sdk.devices.updateDevice`
- Auth Mode: `organization`
- Required Permissions: `device:[update]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deviceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `deviceCode` | `string` | no | nullable |
| `locationId` | `string` | no | - |
| `workCenterId` | `string` | no | nullable |
| `status` | `"ACTIVE" \| "SUSPENDED"` | no | enum: ACTIVE, SUSPENDED |
| `allowedScopes` | `string[]` | no | - |
| `requireUserCheckIn` | `boolean` | no | - |
| `restrictToBranchStaff` | `boolean` | no | - |
| `checkInTtlMinutes` | `number` | no | - |
| `idleTimeoutMinutes` | `number` | no | - |
| `ipAllowlist` | `string[]` | no | - |
| `trusted` | `boolean` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
{ [key: string]: unknown; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.devices.updateDevice("deviceId", {
  "name": "Acme Operations",
  "deviceCode": "string",
  "locationId": "location_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ",
  "status": "ACTIVE"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/devices/{deviceId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "deviceCode": "string",
  "locationId": "location_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ",
  "status": "ACTIVE"
}'
```

## POST /api/v1/devices/:deviceId/setup-token

### Issue Setup Token

- SDK Method: `sdk.devices.issueSetupToken`
- Auth Mode: `organization`
- Required Permissions: `device:[create]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deviceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `expiresInMinutes` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deviceId` | `string` | yes | - |
| `deviceCode` | `string` | yes | nullable |
| `setupCode` | `string` | yes | - |
| `setupToken` | `string` | yes | - |
| `setupExpiresAt` | `string` | yes | - |
| `warning` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.issueSetupToken("deviceId", {
  "expiresInMinutes": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/devices/{deviceId}/setup-token" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "expiresInMinutes": 1
}'
```

## POST /api/v1/devices/:deviceId/force-checkout

### Force Check Out

- SDK Method: `sdk.devices.forceCheckOut`
- Auth Mode: `organization`
- Required Permissions: `device:[manageCheckIns]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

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
| `deviceId` | `string` | yes | - |
| `revokedSessions` | `number` | yes | - |
| `checkedOutAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.forceCheckOut("deviceId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/devices/{deviceId}/force-checkout" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/devices/:deviceId/activity

### List Activity

- SDK Method: `sdk.devices.listActivity`
- Auth Mode: `organization`
- Required Permissions: `device:[read]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deviceId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `device` | `{ deviceCode: null \| string; id: string; locationId: null \| string; name: string; }` | yes | - |
| `device.deviceCode` | `string` | yes | nullable |
| `device.id` | `string` | yes | - |
| `device.locationId` | `string` | yes | nullable |
| `device.name` | `string` | yes | - |
| `checkInSessions` | `(({ location: null \| { code: string; id: string; name: string; }; staff: { displayName: string; employeeCode: null \| string; id: string; ...` | yes | - |
| `auditEvents` | `({ id: string; organizationId: string; actorUserId: null \| string; action: string; resourceType: string; resourceId: null \| string; metad...` | yes | - |
| `auditEvents.id` | `string` | yes | - |
| `auditEvents.organizationId` | `string` | yes | - |
| `auditEvents.actorUserId` | `string` | yes | nullable |
| `auditEvents.action` | `string` | yes | - |
| `auditEvents.resourceType` | `string` | yes | - |
| `auditEvents.resourceId` | `string` | yes | nullable |
| `auditEvents.metadata` | `JsonValue` | yes | - |
| `auditEvents.ipAddress` | `string` | yes | nullable |
| `auditEvents.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.devices.listActivity("deviceId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/devices/{deviceId}/activity" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/devices/:deviceId/revoke

### Revoke Device Post

- SDK Method: `sdk.devices.revokeDevicePost`
- Auth Mode: `organization`
- Required Permissions: `device:[revoke]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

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
const result = await sdk.devices.revokeDevicePost("deviceId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/devices/{deviceId}/revoke" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## DELETE /api/v1/devices/:deviceId

### Revoke Device Delete

- SDK Method: `sdk.devices.revokeDeviceDelete`
- Auth Mode: `organization`
- Required Permissions: `device:[revoke]`
- Controller: `DevicesController` (`apps/api/src/devices/devices.controller.ts`)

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
const result = await sdk.devices.revokeDeviceDelete("deviceId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/devices/{deviceId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
