# Notifications API Reference

> Scace REST API namespace `sdk.notifications` (API Reference) — 9 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.notifications`
- HTML URL: https://docs.scace.io/api/notifications
- Markdown URL: https://docs.scace.io/api/notifications.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/notifications` | `sdk.notifications.list` | organization |
| GET | `/api/v1/notifications/unread-count` | `sdk.notifications.getUnreadCount` | organization |
| POST | `/api/v1/notifications/read-all` | `sdk.notifications.markAllRead` | organization |
| GET | `/api/v1/notifications/preferences` | `sdk.notifications.getPreferences` | organization |
| PUT | `/api/v1/notifications/preferences` | `sdk.notifications.updatePreferences` | organization |
| POST | `/api/v1/notifications/push-tokens` | `sdk.notifications.registerPushToken` | organization |
| DELETE | `/api/v1/notifications/push-tokens` | `sdk.notifications.unregisterPushToken` | organization |
| POST | `/api/v1/notifications/:id/read` | `sdk.notifications.markRead` | organization |
| DELETE | `/api/v1/notifications/:id` | `sdk.notifications.deleteNotification` | organization |

## GET /api/v1/notifications

### List

- SDK Method: `sdk.notifications.list`
- Auth Mode: `organization`
- Controller: `NotificationsController` (`apps/api/src/notifications/notifications.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `category` | `"APPROVAL" \| "EXPIRY" \| "HANDOVER" \| "LEAVE" \| "LOW_STOCK" \| "SHIFT" \| "SYSTEM" \| "TASK"` | no | enum: APPROVAL, EXPIRY, HANDOVER, LEAVE, LOW_STOCK, SHIFT, SYSTEM, TASK |
| `unreadOnly` | `"false" \| "true"` | no | enum: false, true |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ id: string; organizationId: string; userId: string; staffId: null \| string; category: "APPROVAL" \| "EXPIRY" \| "HANDOVER" \| "LEAVE" \| "...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.userId` | `string` | yes | - |
| `items.staffId` | `string` | yes | nullable |
| `items.category` | `"APPROVAL" \| "EXPIRY" \| "HANDOVER" \| "LEAVE" \| "LOW_STOCK" \| "SHIFT" \| "SYSTEM" \| "TASK"` | yes | enum: APPROVAL, EXPIRY, HANDOVER, LEAVE, LOW_STOCK, SHIFT, SYSTEM, TASK |
| `items.severity` | `"CRITICAL" \| "INFO" \| "SUCCESS" \| "WARNING"` | yes | enum: CRITICAL, INFO, SUCCESS, WARNING |
| `items.title` | `string` | yes | - |
| `items.body` | `string` | yes | - |
| `items.targetType` | `string` | yes | nullable |
| `items.referenceId` | `string` | yes | nullable |
| `items.metadata` | `JsonValue` | yes | - |
| `items.readAt` | `string` | yes | nullable |
| `items.dedupeKey` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `unreadCount` | `number` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.notifications.list({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/notifications" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/notifications/unread-count

### Get Unread Count

- SDK Method: `sdk.notifications.getUnreadCount`
- Auth Mode: `organization`
- Controller: `NotificationsController` (`apps/api/src/notifications/notifications.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `unreadCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.notifications.getUnreadCount();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/notifications/unread-count" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/notifications/read-all

### Mark All Read

- SDK Method: `sdk.notifications.markAllRead`
- Auth Mode: `organization`
- Controller: `NotificationsController` (`apps/api/src/notifications/notifications.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `updatedCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.notifications.markAllRead();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/notifications/read-all" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/notifications/preferences

### Get Preferences

- SDK Method: `sdk.notifications.getPreferences`
- Auth Mode: `organization`
- Controller: `NotificationsController` (`apps/api/src/notifications/notifications.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `userId` | `string` | yes | - |
| `shiftsEnabled` | `boolean` | yes | - |
| `tasksEnabled` | `boolean` | yes | - |
| `approvalsEnabled` | `boolean` | yes | - |
| `leaveEnabled` | `boolean` | yes | - |
| `handoversEnabled` | `boolean` | yes | - |
| `expiryEnabled` | `boolean` | yes | - |
| `lowStockEnabled` | `boolean` | yes | - |
| `systemEnabled` | `boolean` | yes | - |
| `pushEnabled` | `boolean` | yes | - |
| `fcmConfigured` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.notifications.getPreferences();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/notifications/preferences" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/notifications/preferences

### Update Preferences

- SDK Method: `sdk.notifications.updatePreferences`
- Auth Mode: `organization`
- Controller: `NotificationsController` (`apps/api/src/notifications/notifications.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `shiftsEnabled` | `boolean` | no | - |
| `tasksEnabled` | `boolean` | no | - |
| `approvalsEnabled` | `boolean` | no | - |
| `leaveEnabled` | `boolean` | no | - |
| `handoversEnabled` | `boolean` | no | - |
| `expiryEnabled` | `boolean` | no | - |
| `lowStockEnabled` | `boolean` | no | - |
| `systemEnabled` | `boolean` | no | - |
| `pushEnabled` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `userId` | `string` | yes | - |
| `shiftsEnabled` | `boolean` | yes | - |
| `tasksEnabled` | `boolean` | yes | - |
| `approvalsEnabled` | `boolean` | yes | - |
| `leaveEnabled` | `boolean` | yes | - |
| `handoversEnabled` | `boolean` | yes | - |
| `systemEnabled` | `boolean` | yes | - |
| `pushEnabled` | `boolean` | yes | - |
| `fcmConfigured` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.notifications.updatePreferences({
  "shiftsEnabled": true,
  "tasksEnabled": true,
  "approvalsEnabled": true,
  "leaveEnabled": true,
  "handoversEnabled": true
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/notifications/preferences" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "shiftsEnabled": true,
  "tasksEnabled": true,
  "approvalsEnabled": true,
  "leaveEnabled": true,
  "handoversEnabled": true
}'
```

## POST /api/v1/notifications/push-tokens

### Register Push Token

- SDK Method: `sdk.notifications.registerPushToken`
- Auth Mode: `organization`
- Controller: `NotificationsController` (`apps/api/src/notifications/notifications.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `token` | `string` | yes | - |
| `platform` | `"ANDROID" \| "IOS" \| "WEB"` | no | enum: ANDROID, IOS, WEB |
| `deviceLabel` | `string` | no | nullable |
| `appVersion` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `platform` | `"ANDROID" \| "IOS" \| "WEB"` | yes | enum: ANDROID, IOS, WEB |
| `enabled` | `boolean` | yes | - |
| `lastSeenAt` | `string` | yes | - |
| `fcmConfigured` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.notifications.registerPushToken({
  "token": "string",
  "platform": "ANDROID",
  "deviceLabel": "string",
  "appVersion": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/notifications/push-tokens" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "token": "string",
  "platform": "ANDROID",
  "deviceLabel": "string",
  "appVersion": "string"
}'
```

## DELETE /api/v1/notifications/push-tokens

### Unregister Push Token

- SDK Method: `sdk.notifications.unregisterPushToken`
- Auth Mode: `organization`
- Controller: `NotificationsController` (`apps/api/src/notifications/notifications.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `token` | `string` | no | - |

#### Request Body

`unknown`

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `removed` | `boolean` | yes | - |
| `removedCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.notifications.unregisterPushToken({});
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/notifications/push-tokens" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/notifications/:id/read

### Mark Read

- SDK Method: `sdk.notifications.markRead`
- Auth Mode: `organization`
- Controller: `NotificationsController` (`apps/api/src/notifications/notifications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `userId` | `string` | yes | - |
| `staffId` | `string` | yes | nullable |
| `category` | `"APPROVAL" \| "EXPIRY" \| "HANDOVER" \| "LEAVE" \| "LOW_STOCK" \| "SHIFT" \| "SYSTEM" \| "TASK"` | yes | enum: APPROVAL, EXPIRY, HANDOVER, LEAVE, LOW_STOCK, SHIFT, SYSTEM, TASK |
| `severity` | `"CRITICAL" \| "INFO" \| "SUCCESS" \| "WARNING"` | yes | enum: CRITICAL, INFO, SUCCESS, WARNING |
| `title` | `string` | yes | - |
| `body` | `string` | yes | - |
| `targetType` | `string` | yes | nullable |
| `referenceId` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `readAt` | `string` | yes | nullable |
| `dedupeKey` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.notifications.markRead("id");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/notifications/{id}/read" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/notifications/:id

### Delete Notification

- SDK Method: `sdk.notifications.deleteNotification`
- Auth Mode: `organization`
- Controller: `NotificationsController` (`apps/api/src/notifications/notifications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `id` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.notifications.deleteNotification("id");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/notifications/{id}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
