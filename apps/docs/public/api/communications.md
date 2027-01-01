# Communications Outbox API Reference

> Scace REST API namespace `sdk.communications` (Reporting & Communications) — 16 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.communications`
- HTML URL: https://docs.scace.io/api/communications
- Markdown URL: https://docs.scace.io/api/communications.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/communications/outbox` | `sdk.communications.listOutboxEvents` | organization |
| GET | `/api/v1/communications/outbox/:eventId` | `sdk.communications.getOutboxEvent` | organization |
| POST | `/api/v1/communications/outbox/dispatch` | `sdk.communications.dispatchOutboxNow` | organization |
| POST | `/api/v1/communications/outbox/claim` | `sdk.communications.claimOutboxEvents` | organization |
| POST | `/api/v1/communications/outbox/:eventId/acknowledge` | `sdk.communications.acknowledgeOutboxEvent` | organization |
| POST | `/api/v1/communications/outbox/:eventId/retry` | `sdk.communications.retryOutboxEvent` | organization |
| GET | `/api/v1/communications/rules` | `sdk.communications.listAlertRules` | organization |
| POST | `/api/v1/communications/rules` | `sdk.communications.createAlertRule` | organization |
| PATCH | `/api/v1/communications/rules/:ruleId` | `sdk.communications.updateAlertRule` | organization |
| DELETE | `/api/v1/communications/rules/:ruleId` | `sdk.communications.deleteAlertRule` | organization |
| GET | `/api/v1/communications/webhooks` | `sdk.communications.listWebhooks` | organization |
| POST | `/api/v1/communications/webhooks` | `sdk.communications.createWebhook` | organization |
| PATCH | `/api/v1/communications/webhooks/:webhookId` | `sdk.communications.updateWebhook` | organization |
| POST | `/api/v1/communications/webhooks/:webhookId/rotate-secret` | `sdk.communications.rotateWebhookSecret` | organization |
| POST | `/api/v1/communications/webhooks/:webhookId/test` | `sdk.communications.testWebhook` | organization |
| DELETE | `/api/v1/communications/webhooks/:webhookId` | `sdk.communications.deleteWebhook` | organization |

## GET /api/v1/communications/outbox

### List Outbox Events

- SDK Method: `sdk.communications.listOutboxEvents`
- Auth Mode: `organization`
- Required Permissions: `communication:[read]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `eventType` | `"ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK_AUTO_QUARANTINED" \| "STOCK_EXPIRED" \| "STOCK_EXPIRY_CRITICAL" \| "STOCK_EX...` | no | enum: ON_DEMAND_REPORT_DISPATCH, SCHEDULED_REPORT_READY, STOCK_AUTO_QUARANTINED, STOCK_EXPIRED, STOCK_EXPIRY_CRITICAL, STOCK_EXPIRY_WARNING, STOCK_EXPIRY_WRITEOFF |
| `deliveryStatus` | `"ACKNOWLEDGED" \| "CANCELLED" \| "DISPATCHED" \| "FAILED" \| "PARTIAL" \| "PENDING" \| "PROCESSING"` | no | enum: ACKNOWLEDGED, CANCELLED, DISPATCHED, FAILED, PARTIAL, PENDING, PROCESSING |
| `severity` | `"CRITICAL" \| "INFO" \| "WARNING"` | no | enum: CRITICAL, INFO, WARNING |
| `channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | no | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ deliveryAttempts: { id: string; organizationId: string; outboxEventId: string; channel: JsonValue; target: string; status: string; htt...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.listOutboxEvents({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/communications/outbox" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/communications/outbox/:eventId

### Get Outbox Event

- SDK Method: `sdk.communications.getOutboxEvent`
- Auth Mode: `organization`
- Required Permissions: `communication:[read]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `eventId` | `string` |

#### Response Type

```ts
({ deliveryAttempts: ({ id: string; organizationId: string; outboxEventId: string; channel: "EMAIL" | "IN_APP" | "SMS" | "WEBHOOK" | "WHATSAPP"; target: string; status: string; httpStatus: null | number; providerMessageId: null | string; errorMessage: null | string; attemptedAt: string; })[]; }) & ({ id: string; organizationId: string; eventType: "CUSTOMER_PO_CONFIRMED" | "INVOICE_ISSUED" | "INVOICE_PAYMENT_RECEIVED" | "ON_DEMAND_REPORT_DISPATCH" | "SCHEDULED_REPORT_READY" | "STOCK_AUTO_QUARANTINED" | "STOCK_EXPIRED" | "STOCK_EXPIRY_CRITICAL" | "STOCK_EXPIRY_WARNING" | "STOCK_EXPIRY_WRITEOF...
```

#### TypeScript SDK Example

```ts
const result = await sdk.communications.getOutboxEvent("eventId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/communications/outbox/{eventId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/communications/outbox/dispatch

### Dispatch Outbox Now

- SDK Method: `sdk.communications.dispatchOutboxNow`
- Auth Mode: `organization`
- Required Permissions: `communication:[dispatch]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `processedCount` | `number` | yes | - |
| `dispatchedCount` | `number` | yes | - |
| `partialCount` | `number` | yes | - |
| `failedCount` | `number` | yes | - |
| `results` | `({ eventId: string; status: "ACKNOWLEDGED" \| "CANCELLED" \| "DISPATCHED" \| "FAILED" \| "PARTIAL" \| "PENDING" \| "PROCESSING"; attempts: numb...` | yes | - |
| `results.eventId` | `string` | yes | - |
| `results.status` | `"ACKNOWLEDGED" \| "CANCELLED" \| "DISPATCHED" \| "FAILED" \| "PARTIAL" \| "PENDING" \| "PROCESSING"` | yes | enum: ACKNOWLEDGED, CANCELLED, DISPATCHED, FAILED, PARTIAL, PENDING, PROCESSING |
| `results.attempts` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.dispatchOutboxNow({
  "limit": 25
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/communications/outbox/dispatch" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "limit": 25
}'
```

## POST /api/v1/communications/outbox/claim

### Claim Outbox Events

- SDK Method: `sdk.communications.claimOutboxEvents`
- Auth Mode: `organization`
- Required Permissions: `communication:[dispatch]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `consumerId` | `string` | yes | - |
| `eventTypes` | `("ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK_AUTO_QUARANTINED" \| "STOCK_EXPIRED" \| "STOCK_EXPIRY_CRITICAL" \| "STOCK_E...` | no | - |
| `channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | no | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `limit` | `number` | no | - |
| `leaseSeconds` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `consumerId` | `string` | yes | - |
| `leaseExpiresAt` | `string` | yes | - |
| `count` | `number` | yes | - |
| `items` | `({ id: string; organizationId: string; eventType: "CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \| "ON_DEMAND_RE...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.eventType` | `"CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \| "ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK...` | yes | enum: CUSTOMER_PO_CONFIRMED, INVOICE_ISSUED, INVOICE_PAYMENT_RECEIVED, ON_DEMAND_REPORT_DISPATCH, SCHEDULED_REPORT_READY, STOCK_AUTO_QUARANTINED, STOCK_EXPIRED, STOCK_EXPIRY_CRITICAL, STOCK_EXPIRY_WARNING, STOCK_EXPIRY_WRITEOFF |
| `items.severity` | `"CRITICAL" \| "INFO" \| "WARNING"` | yes | enum: CRITICAL, INFO, WARNING |
| `items.sourceEntityType` | `string` | yes | nullable |
| `items.sourceEntityId` | `string` | yes | nullable |
| `items.dedupeKey` | `string` | yes | nullable |
| `items.channelHints` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | yes | - |
| `items.targetRoles` | `string[]` | yes | - |
| `items.targetEmails` | `string[]` | yes | - |
| `items.targetWebhookIds` | `string[]` | yes | - |
| `items.subject` | `string` | yes | - |
| `items.summaryText` | `string` | yes | - |
| `items.payload` | `JsonValue` | yes | - |
| `items.deliveryStatus` | `"ACKNOWLEDGED" \| "CANCELLED" \| "DISPATCHED" \| "FAILED" \| "PARTIAL" \| "PENDING" \| "PROCESSING"` | yes | enum: ACKNOWLEDGED, CANCELLED, DISPATCHED, FAILED, PARTIAL, PENDING, PROCESSING |
| `items.attemptCount` | `number` | yes | - |
| `items.maxAttempts` | `number` | yes | - |
| `items.nextRetryAt` | `string` | yes | nullable |
| `items.lockedUntil` | `string` | yes | nullable |
| `items.lockedBy` | `string` | yes | nullable |
| `items.dispatchedAt` | `string` | yes | nullable |
| `items.acknowledgedAt` | `string` | yes | nullable |
| `items.acknowledgedByUserId` | `string` | yes | nullable |
| `items.lastError` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.claimOutboxEvents({
  "consumerId": "consumer_01J9XYZ",
  "eventTypes": "string",
  "channel": "EMAIL",
  "limit": 25,
  "leaseSeconds": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/communications/outbox/claim" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "consumerId": "consumer_01J9XYZ",
  "eventTypes": "string",
  "channel": "EMAIL",
  "limit": 25,
  "leaseSeconds": 1
}'
```

## POST /api/v1/communications/outbox/:eventId/acknowledge

### Acknowledge Outbox Event

- SDK Method: `sdk.communications.acknowledgeOutboxEvent`
- Auth Mode: `organization`
- Required Permissions: `communication:[read]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `eventId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACKNOWLEDGED" \| "CANCELLED" \| "DISPATCHED" \| "FAILED"` | no | enum: ACKNOWLEDGED, CANCELLED, DISPATCHED, FAILED |
| `channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | no | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `target` | `string` | no | - |
| `providerMessageId` | `string` | no | nullable |
| `errorMessage` | `string` | no | nullable |

#### Response Type

```ts
({ deliveryAttempts: ({ id: string; organizationId: string; outboxEventId: string; channel: "EMAIL" | "IN_APP" | "SMS" | "WEBHOOK" | "WHATSAPP"; target: string; status: string; httpStatus: null | number; providerMessageId: null | string; errorMessage: null | string; attemptedAt: string; })[]; }) & ({ id: string; organizationId: string; eventType: "CUSTOMER_PO_CONFIRMED" | "INVOICE_ISSUED" | "INVOICE_PAYMENT_RECEIVED" | "ON_DEMAND_REPORT_DISPATCH" | "SCHEDULED_REPORT_READY" | "STOCK_AUTO_QUARANTINED" | "STOCK_EXPIRED" | "STOCK_EXPIRY_CRITICAL" | "STOCK_EXPIRY_WARNING" | "STOCK_EXPIRY_WRITEOF...
```

#### TypeScript SDK Example

```ts
const result = await sdk.communications.acknowledgeOutboxEvent("eventId", {
  "status": "ACKNOWLEDGED",
  "channel": "EMAIL",
  "target": "string",
  "providerMessageId": "providermessage_01J9XYZ",
  "errorMessage": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/communications/outbox/{eventId}/acknowledge" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ACKNOWLEDGED",
  "channel": "EMAIL",
  "target": "string",
  "providerMessageId": "providermessage_01J9XYZ",
  "errorMessage": "string"
}'
```

## POST /api/v1/communications/outbox/:eventId/retry

### Retry Outbox Event

- SDK Method: `sdk.communications.retryOutboxEvent`
- Auth Mode: `organization`
- Required Permissions: `communication:[dispatch]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `eventId` | `string` |

#### Response Type

```ts
({ deliveryAttempts: ({ id: string; organizationId: string; outboxEventId: string; channel: "EMAIL" | "IN_APP" | "SMS" | "WEBHOOK" | "WHATSAPP"; target: string; status: string; httpStatus: null | number; providerMessageId: null | string; errorMessage: null | string; attemptedAt: string; })[]; }) & ({ id: string; organizationId: string; eventType: "CUSTOMER_PO_CONFIRMED" | "INVOICE_ISSUED" | "INVOICE_PAYMENT_RECEIVED" | "ON_DEMAND_REPORT_DISPATCH" | "SCHEDULED_REPORT_READY" | "STOCK_AUTO_QUARANTINED" | "STOCK_EXPIRED" | "STOCK_EXPIRY_CRITICAL" | "STOCK_EXPIRY_WARNING" | "STOCK_EXPIRY_WRITEOF...
```

#### TypeScript SDK Example

```ts
const result = await sdk.communications.retryOutboxEvent("eventId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/communications/outbox/{eventId}/retry" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/communications/rules

### List Alert Rules

- SDK Method: `sdk.communications.listAlertRules`
- Auth Mode: `organization`
- Required Permissions: `communication:[read]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; name: string; eventType: "CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \|...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.eventType` | `"CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \| "ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK...` | yes | enum: CUSTOMER_PO_CONFIRMED, INVOICE_ISSUED, INVOICE_PAYMENT_RECEIVED, ON_DEMAND_REPORT_DISPATCH, SCHEDULED_REPORT_READY, STOCK_AUTO_QUARANTINED, STOCK_EXPIRED, STOCK_EXPIRY_CRITICAL, STOCK_EXPIRY_WARNING, STOCK_EXPIRY_WRITEOFF |
| `items.isActive` | `boolean` | yes | - |
| `items.channels` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | yes | - |
| `items.recipientRoles` | `string[]` | yes | - |
| `items.recipientEmails` | `string[]` | yes | - |
| `items.webhookIds` | `string[]` | yes | - |
| `items.cooldownMinutes` | `number` | yes | - |
| `items.lastTriggeredAt` | `string` | yes | nullable |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.updatedByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.listAlertRules();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/communications/rules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/communications/rules

### Create Alert Rule

- SDK Method: `sdk.communications.createAlertRule`
- Auth Mode: `organization`
- Required Permissions: `communication:[manage]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `eventType` | `"ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK_AUTO_QUARANTINED" \| "STOCK_EXPIRED" \| "STOCK_EXPIRY_CRITICAL" \| "STOCK_EX...` | yes | enum: ON_DEMAND_REPORT_DISPATCH, SCHEDULED_REPORT_READY, STOCK_AUTO_QUARANTINED, STOCK_EXPIRED, STOCK_EXPIRY_CRITICAL, STOCK_EXPIRY_WARNING, STOCK_EXPIRY_WRITEOFF |
| `isActive` | `boolean` | no | - |
| `channels` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | yes | - |
| `recipientRoles` | `("admin" \| "manager" \| "member" \| "owner" \| "viewer")[]` | no | - |
| `recipientEmails` | `string[]` | no | - |
| `webhookIds` | `string[]` | no | - |
| `cooldownMinutes` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `eventType` | `"CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \| "ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK...` | yes | enum: CUSTOMER_PO_CONFIRMED, INVOICE_ISSUED, INVOICE_PAYMENT_RECEIVED, ON_DEMAND_REPORT_DISPATCH, SCHEDULED_REPORT_READY, STOCK_AUTO_QUARANTINED, STOCK_EXPIRED, STOCK_EXPIRY_CRITICAL, STOCK_EXPIRY_WARNING, STOCK_EXPIRY_WRITEOFF |
| `isActive` | `boolean` | yes | - |
| `channels` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | yes | - |
| `recipientRoles` | `string[]` | yes | - |
| `recipientEmails` | `string[]` | yes | - |
| `webhookIds` | `string[]` | yes | - |
| `cooldownMinutes` | `number` | yes | - |
| `lastTriggeredAt` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.createAlertRule({
  "name": "Acme Operations",
  "eventType": "ON_DEMAND_REPORT_DISPATCH",
  "isActive": true,
  "channels": [
    "EMAIL"
  ],
  "recipientRoles": [
    "admin"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/communications/rules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "eventType": "ON_DEMAND_REPORT_DISPATCH",
  "isActive": true,
  "channels": [
    "EMAIL"
  ],
  "recipientRoles": [
    "admin"
  ]
}'
```

## PATCH /api/v1/communications/rules/:ruleId

### Update Alert Rule

- SDK Method: `sdk.communications.updateAlertRule`
- Auth Mode: `organization`
- Required Permissions: `communication:[manage]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `ruleId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `eventType` | `"ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK_AUTO_QUARANTINED" \| "STOCK_EXPIRED" \| "STOCK_EXPIRY_CRITICAL" \| "STOCK_EX...` | no | enum: ON_DEMAND_REPORT_DISPATCH, SCHEDULED_REPORT_READY, STOCK_AUTO_QUARANTINED, STOCK_EXPIRED, STOCK_EXPIRY_CRITICAL, STOCK_EXPIRY_WARNING, STOCK_EXPIRY_WRITEOFF |
| `isActive` | `boolean` | no | - |
| `channels` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | no | - |
| `recipientRoles` | `("admin" \| "manager" \| "member" \| "owner" \| "viewer")[]` | no | - |
| `recipientEmails` | `string[]` | no | - |
| `webhookIds` | `string[]` | no | - |
| `cooldownMinutes` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `eventType` | `"CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \| "ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK...` | yes | enum: CUSTOMER_PO_CONFIRMED, INVOICE_ISSUED, INVOICE_PAYMENT_RECEIVED, ON_DEMAND_REPORT_DISPATCH, SCHEDULED_REPORT_READY, STOCK_AUTO_QUARANTINED, STOCK_EXPIRED, STOCK_EXPIRY_CRITICAL, STOCK_EXPIRY_WARNING, STOCK_EXPIRY_WRITEOFF |
| `isActive` | `boolean` | yes | - |
| `channels` | `("EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP")[]` | yes | - |
| `recipientRoles` | `string[]` | yes | - |
| `recipientEmails` | `string[]` | yes | - |
| `webhookIds` | `string[]` | yes | - |
| `cooldownMinutes` | `number` | yes | - |
| `lastTriggeredAt` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.updateAlertRule("ruleId", {
  "name": "Acme Operations",
  "eventType": "ON_DEMAND_REPORT_DISPATCH",
  "isActive": true,
  "channels": [
    "EMAIL"
  ],
  "recipientRoles": [
    "admin"
  ]
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/communications/rules/{ruleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "eventType": "ON_DEMAND_REPORT_DISPATCH",
  "isActive": true,
  "channels": [
    "EMAIL"
  ],
  "recipientRoles": [
    "admin"
  ]
}'
```

## DELETE /api/v1/communications/rules/:ruleId

### Delete Alert Rule

- SDK Method: `sdk.communications.deleteAlertRule`
- Auth Mode: `organization`
- Required Permissions: `communication:[manage]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `ruleId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.deleteAlertRule("ruleId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/communications/rules/{ruleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/communications/webhooks

### List Webhooks

- SDK Method: `sdk.communications.listWebhooks`
- Auth Mode: `organization`
- Required Permissions: `communication:[read]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; name: string; url: string; eventTypes: ("CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYM...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.url` | `string` | yes | - |
| `items.eventTypes` | `("CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \| "ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOC...` | yes | - |
| `items.signingSecretHint` | `string` | yes | - |
| `items.isActive` | `boolean` | yes | - |
| `items.failureCount` | `number` | yes | - |
| `items.lastSuccessAt` | `string` | yes | nullable |
| `items.lastFailureAt` | `string` | yes | nullable |
| `items.lastError` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.listWebhooks();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/communications/webhooks" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/communications/webhooks

### Create Webhook

- SDK Method: `sdk.communications.createWebhook`
- Auth Mode: `organization`
- Required Permissions: `communication:[manage]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `url` | `string` | yes | - |
| `eventTypes` | `("ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK_AUTO_QUARANTINED" \| "STOCK_EXPIRED" \| "STOCK_EXPIRY_CRITICAL" \| "STOCK_E...` | no | - |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `url` | `string` | yes | - |
| `eventTypes` | `("CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \| "ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOC...` | yes | - |
| `signingSecretHint` | `string` | yes | - |
| `isActive` | `boolean` | yes | - |
| `failureCount` | `number` | yes | - |
| `lastSuccessAt` | `string` | yes | nullable |
| `lastFailureAt` | `string` | yes | nullable |
| `lastError` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `signingSecret` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.createWebhook({
  "name": "Acme Operations",
  "url": "https://api.scace.io/webhooks/scace",
  "eventTypes": "string",
  "isActive": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/communications/webhooks" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "url": "https://api.scace.io/webhooks/scace",
  "eventTypes": "string",
  "isActive": true
}'
```

## PATCH /api/v1/communications/webhooks/:webhookId

### Update Webhook

- SDK Method: `sdk.communications.updateWebhook`
- Auth Mode: `organization`
- Required Permissions: `communication:[manage]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `webhookId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `url` | `string` | no | - |
| `eventTypes` | `("ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOCK_AUTO_QUARANTINED" \| "STOCK_EXPIRED" \| "STOCK_EXPIRY_CRITICAL" \| "STOCK_E...` | no | - |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `url` | `string` | yes | - |
| `eventTypes` | `("CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \| "ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOC...` | yes | - |
| `signingSecretHint` | `string` | yes | - |
| `isActive` | `boolean` | yes | - |
| `failureCount` | `number` | yes | - |
| `lastSuccessAt` | `string` | yes | nullable |
| `lastFailureAt` | `string` | yes | nullable |
| `lastError` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.updateWebhook("webhookId", {
  "name": "Acme Operations",
  "url": "https://api.scace.io/webhooks/scace",
  "eventTypes": "string",
  "isActive": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/communications/webhooks/{webhookId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "url": "https://api.scace.io/webhooks/scace",
  "eventTypes": "string",
  "isActive": true
}'
```

## POST /api/v1/communications/webhooks/:webhookId/rotate-secret

### Rotate Webhook Secret

- SDK Method: `sdk.communications.rotateWebhookSecret`
- Auth Mode: `organization`
- Required Permissions: `communication:[manage]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `webhookId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `url` | `string` | yes | - |
| `eventTypes` | `("CUSTOMER_PO_CONFIRMED" \| "INVOICE_ISSUED" \| "INVOICE_PAYMENT_RECEIVED" \| "ON_DEMAND_REPORT_DISPATCH" \| "SCHEDULED_REPORT_READY" \| "STOC...` | yes | - |
| `signingSecretHint` | `string` | yes | - |
| `isActive` | `boolean` | yes | - |
| `failureCount` | `number` | yes | - |
| `lastSuccessAt` | `string` | yes | nullable |
| `lastFailureAt` | `string` | yes | nullable |
| `lastError` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `signingSecret` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.rotateWebhookSecret("webhookId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/communications/webhooks/{webhookId}/rotate-secret" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/communications/webhooks/:webhookId/test

### Test Webhook

- SDK Method: `sdk.communications.testWebhook`
- Auth Mode: `organization`
- Required Permissions: `communication:[manage]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `webhookId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `webhookId` | `string` | yes | - |
| `deliveryId` | `string` | yes | - |
| `ok` | `boolean` | yes | - |
| `statusCode` | `number` | yes | nullable |
| `errorMessage` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.testWebhook("webhookId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/communications/webhooks/{webhookId}/test" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/communications/webhooks/:webhookId

### Delete Webhook

- SDK Method: `sdk.communications.deleteWebhook`
- Auth Mode: `organization`
- Required Permissions: `communication:[manage]`
- Billing Feature: `communications`
- Controller: `CommunicationsController` (`apps/api/src/communications/communications.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `webhookId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.communications.deleteWebhook("webhookId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/communications/webhooks/{webhookId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
