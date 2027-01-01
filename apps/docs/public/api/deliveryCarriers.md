# Third-Party Carriers API Reference

> Scace REST API namespace `sdk.deliveryCarriers` (Delivery & Logistics) — 10 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.deliveryCarriers`
- HTML URL: https://docs.scace.io/api/deliveryCarriers
- Markdown URL: https://docs.scace.io/api/deliveryCarriers.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/delivery-carriers` | `sdk.deliveryCarriers.createCarrier` | organization |
| GET | `/api/v1/delivery-carriers` | `sdk.deliveryCarriers.listCarriers` | organization |
| GET | `/api/v1/delivery-carriers/shipments` | `sdk.deliveryCarriers.listShipments` | organization |
| POST | `/api/v1/delivery-carriers/shipments` | `sdk.deliveryCarriers.createShipment` | organization |
| GET | `/api/v1/delivery-carriers/shipments/:shipmentId` | `sdk.deliveryCarriers.getShipment` | organization |
| PATCH | `/api/v1/delivery-carriers/shipments/:shipmentId` | `sdk.deliveryCarriers.updateManualTracking` | organization |
| POST | `/api/v1/delivery-carriers/shipments/:shipmentId/cancel` | `sdk.deliveryCarriers.cancelShipment` | organization |
| GET | `/api/v1/delivery-carriers/:carrierId` | `sdk.deliveryCarriers.getCarrier` | organization |
| PATCH | `/api/v1/delivery-carriers/:carrierId` | `sdk.deliveryCarriers.updateCarrier` | organization |
| POST | `/api/v1/delivery-carriers/:carrierId/rotate-secret` | `sdk.deliveryCarriers.rotateWebhookSecret` | organization |

## POST /api/v1/delivery-carriers

### Create Carrier

- SDK Method: `sdk.deliveryCarriers.createCarrier`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[create]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | yes | - |
| `providerType` | `"CUSTOM_WEBHOOK" \| "DHL" \| "FARAS" \| "FEDEX" \| "GLOVO" \| "MANUAL" \| "SENDY" \| "UPS"` | no | enum: CUSTOM_WEBHOOK, DHL, FARAS, FEDEX, GLOVO, MANUAL, SENDY, UPS |
| `isActive` | `boolean` | no | - |
| `isDefault` | `boolean` | no | - |
| `outboundDispatchUrl` | `string` | no | nullable |
| `trackingUrlTemplate` | `string` | no | nullable |
| `defaultServiceLevel` | `string` | no | nullable |
| `apiCredentials` | `string \| Record<string, unknown>` | no | nullable |
| `webhookSecret` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `carrier` | `({ id: string; organizationId: string; code: string; name: string; providerType: "CUSTOM_WEBHOOK" \| "DHL" \| "FARAS" \| "FEDEX" \| "GLOVO" \|...` | yes | - |
| `webhookSigningSecret` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.createCarrier({
  "code": "string",
  "name": "Acme Operations",
  "providerType": "CUSTOM_WEBHOOK",
  "isActive": true,
  "isDefault": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-carriers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "providerType": "CUSTOM_WEBHOOK",
  "isActive": true,
  "isDefault": true
}'
```

## GET /api/v1/delivery-carriers

### List Carriers

- SDK Method: `sdk.deliveryCarriers.listCarriers`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[read]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isActive` | `"false" \| "true" \| boolean` | no | - |
| `providerType` | `"CUSTOM_WEBHOOK" \| "DHL" \| "FARAS" \| "FEDEX" \| "GLOVO" \| "MANUAL" \| "SENDY" \| "UPS"` | no | enum: CUSTOM_WEBHOOK, DHL, FARAS, FEDEX, GLOVO, MANUAL, SENDY, UPS |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ id: string; organizationId: string; code: string; name: string; providerType: "CUSTOM_WEBHOOK" \| "DHL" \| "FARAS" \| "FEDEX" \| "GLOVO" ...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.listCarriers({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-carriers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/delivery-carriers/shipments

### List Shipments

- SDK Method: `sdk.deliveryCarriers.listShipments`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[read]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillmentId` | `string` | no | - |
| `carrierId` | `string` | no | - |
| `mode` | `"API_DISPATCH" \| "MANUAL"` | no | enum: API_DISPATCH, MANUAL |
| `status` | `"ATTEMPT_FAILED" \| "CANCELLED" \| "CREATED" \| "DELIVERED" \| "IN_TRANSIT" \| "LABEL_READY" \| "OUT_FOR_DELIVERY" \| "PICKED_UP" \| "RETURNED"` | no | enum: ATTEMPT_FAILED, CANCELLED, CREATED, DELIVERED, IN_TRANSIT, LABEL_READY, OUT_FOR_DELIVERY, PICKED_UP, RETURNED |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ carrier: null \| { code: string; id: string; name: string; providerType: JsonValue; }; fulfillment: { deliveryStage: "ASSIGNED" \| "ATT...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.listShipments({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-carriers/shipments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/delivery-carriers/shipments

### Create Shipment

- SDK Method: `sdk.deliveryCarriers.createShipment`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[dispatch]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillmentId` | `string` | yes | - |
| `carrierId` | `string` | no | nullable |
| `carrierName` | `string` | no | nullable |
| `mode` | `"API_DISPATCH" \| "MANUAL"` | no | enum: API_DISPATCH, MANUAL |
| `serviceLevel` | `string` | no | nullable |
| `trackingNumber` | `string` | no | nullable |
| `waybillNumber` | `string` | no | nullable |
| `trackingUrl` | `string` | no | nullable |
| `labelStoredObjectId` | `string` | no | nullable |
| `shippingCostCents` | `number` | no | - |
| `currency` | `string` | no | - |
| `notes` | `string` | no | nullable |
| `fallbackToManualOnFailure` | `boolean` | no | - |
| `autoDispatch` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `shipment` | `({ carrier: null \| { code: string; id: string; name: string; providerType: "CUSTOM_WEBHOOK" \| "DHL" \| "FARAS" \| "FEDEX" \| "GLOVO" \| "MANU...` | yes | - |
| `fallbackUsed` | `boolean` | yes | - |
| `publicTrackingToken` | `string` | no | - |
| `notification` | `{ id: string; organizationId: string; fulfillmentId: string; orderId: string; staffJobId: null \| string; customerId: null \| string; event...` | yes | - |
| `notification.id` | `string` | yes | - |
| `notification.organizationId` | `string` | yes | - |
| `notification.fulfillmentId` | `string` | yes | - |
| `notification.orderId` | `string` | yes | - |
| `notification.staffJobId` | `string` | yes | nullable |
| `notification.customerId` | `string` | yes | nullable |
| `notification.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `notification.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `notification.triggerSource` | `string` | yes | - |
| `notification.recipient` | `string` | yes | nullable |
| `notification.subject` | `string` | yes | nullable |
| `notification.message` | `string` | yes | - |
| `notification.status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | yes | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `notification.provider` | `string` | yes | nullable |
| `notification.externalMessageId` | `string` | yes | nullable |
| `notification.errorMessage` | `string` | yes | nullable |
| `notification.sentAt` | `string` | yes | nullable |
| `notification.sentByUserId` | `string` | yes | nullable |
| `notification.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.createShipment({
  "fulfillmentId": "fulfillment_01J9XYZ",
  "carrierId": "carrier_01J9XYZ",
  "carrierName": "Acme Operations",
  "mode": "API_DISPATCH",
  "serviceLevel": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-carriers/shipments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "fulfillmentId": "fulfillment_01J9XYZ",
  "carrierId": "carrier_01J9XYZ",
  "carrierName": "Acme Operations",
  "mode": "API_DISPATCH",
  "serviceLevel": "string"
}'
```

## GET /api/v1/delivery-carriers/shipments/:shipmentId

### Get Shipment

- SDK Method: `sdk.deliveryCarriers.getShipment`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[read]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `shipmentId` | `string` |

#### Response Type

```ts
({ carrier: null | { code: string; id: string; name: string; providerType: "CUSTOM_WEBHOOK" | "DHL" | "FARAS" | "FEDEX" | "GLOVO" | "MANUAL" | "SENDY" | "UPS"; trackingUrlTemplate: null | string; }; fulfillment: { deliveryAddressLine1: null | string; deliveryCity: null | string; deliveryCountry: null | string; deliveryStage: "ASSIGNED" | "ATTEMPT_FAILED" | "CANCELLED" | "DELIVERED" | "IN_TRANSIT" | "NONE" | "OUT_FOR_DELIVERY" | "PENDING_DISPATCH" | "PICKED_UP" | "RESCHEDULED" | "RETURNED"; fulfillmentNumber: string; id: string; status: "CANCELLED" | "COMPLETED" | "IN_PROGRESS" | "PENDING" |...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.getShipment("shipmentId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-carriers/shipments/{shipmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/delivery-carriers/shipments/:shipmentId

### Update Manual Tracking

- SDK Method: `sdk.deliveryCarriers.updateManualTracking`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[update]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `shipmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ATTEMPT_FAILED" \| "CANCELLED" \| "CREATED" \| "DELIVERED" \| "IN_TRANSIT" \| "LABEL_READY" \| "OUT_FOR_DELIVERY" \| "PICKED_UP" \| "RETURNED"` | no | enum: ATTEMPT_FAILED, CANCELLED, CREATED, DELIVERED, IN_TRANSIT, LABEL_READY, OUT_FOR_DELIVERY, PICKED_UP, RETURNED |
| `serviceLevel` | `string` | no | nullable |
| `externalShipmentId` | `string` | no | nullable |
| `trackingNumber` | `string` | no | nullable |
| `waybillNumber` | `string` | no | nullable |
| `trackingUrl` | `string` | no | nullable |
| `labelStoredObjectId` | `string` | no | nullable |
| `shippingCostCents` | `number` | no | - |
| `currency` | `string` | no | - |
| `notes` | `string` | no | nullable |
| `recipientName` | `string` | no | nullable |
| `failureReason` | `"ACCESS_ISSUE" \| "CUSTOMER_REFUSED" \| "DAMAGED_GOODS" \| "NO_ANSWER" \| "OTHER" \| "PAYMENT_UNAVAILABLE" \| "WEATHER_DELAY" \| "WRONG_ADDRESS"` | no | enum: ACCESS_ISSUE, CUSTOMER_REFUSED, DAMAGED_GOODS, NO_ANSWER, OTHER, PAYMENT_UNAVAILABLE, WEATHER_DELAY, WRONG_ADDRESS |

#### Response Type

```ts
({ carrier: null | { code: string; id: string; name: string; providerType: "CUSTOM_WEBHOOK" | "DHL" | "FARAS" | "FEDEX" | "GLOVO" | "MANUAL" | "SENDY" | "UPS"; trackingUrlTemplate: null | string; }; fulfillment: { deliveryAddressLine1: null | string; deliveryCity: null | string; deliveryCountry: null | string; deliveryStage: "ASSIGNED" | "ATTEMPT_FAILED" | "CANCELLED" | "DELIVERED" | "IN_TRANSIT" | "NONE" | "OUT_FOR_DELIVERY" | "PENDING_DISPATCH" | "PICKED_UP" | "RESCHEDULED" | "RETURNED"; fulfillmentNumber: string; id: string; status: "CANCELLED" | "COMPLETED" | "IN_PROGRESS" | "PENDING" |...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.updateManualTracking("shipmentId", {
  "status": "ATTEMPT_FAILED",
  "serviceLevel": "string",
  "externalShipmentId": "externalshipment_01J9XYZ",
  "trackingNumber": "string",
  "waybillNumber": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/delivery-carriers/shipments/{shipmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ATTEMPT_FAILED",
  "serviceLevel": "string",
  "externalShipmentId": "externalshipment_01J9XYZ",
  "trackingNumber": "string",
  "waybillNumber": "string"
}'
```

## POST /api/v1/delivery-carriers/shipments/:shipmentId/cancel

### Cancel Shipment

- SDK Method: `sdk.deliveryCarriers.cancelShipment`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[update]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `shipmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | nullable |

#### Response Type

```ts
({ carrier: null | { code: string; id: string; name: string; providerType: "CUSTOM_WEBHOOK" | "DHL" | "FARAS" | "FEDEX" | "GLOVO" | "MANUAL" | "SENDY" | "UPS"; trackingUrlTemplate: null | string; }; fulfillment: { deliveryAddressLine1: null | string; deliveryCity: null | string; deliveryCountry: null | string; deliveryStage: "ASSIGNED" | "ATTEMPT_FAILED" | "CANCELLED" | "DELIVERED" | "IN_TRANSIT" | "NONE" | "OUT_FOR_DELIVERY" | "PENDING_DISPATCH" | "PICKED_UP" | "RESCHEDULED" | "RETURNED"; fulfillmentNumber: string; id: string; status: "CANCELLED" | "COMPLETED" | "IN_PROGRESS" | "PENDING" |...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.cancelShipment("shipmentId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-carriers/shipments/{shipmentId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/delivery-carriers/:carrierId

### Get Carrier

- SDK Method: `sdk.deliveryCarriers.getCarrier`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[read]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `carrierId` | `string` |

#### Response Type

```ts
({ id: string; organizationId: string; code: string; name: string; providerType: "CUSTOM_WEBHOOK" | "DHL" | "FARAS" | "FEDEX" | "GLOVO" | "MANUAL" | "SENDY" | "UPS"; isActive: boolean; isDefault: boolean; outboundDispatchUrl: null | string; trackingUrlTemplate: null | string; defaultServiceLevel: null | string; apiCredentialHint: null | string; webhookToken: string; webhookSecretHint: null | string; metadata: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; createdAt: string; updatedAt: string; _count: { shipments: number; webhookEvents: number; }; }) & { hasApiCre...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.getCarrier("carrierId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-carriers/{carrierId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/delivery-carriers/:carrierId

### Update Carrier

- SDK Method: `sdk.deliveryCarriers.updateCarrier`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[update]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `carrierId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `providerType` | `"CUSTOM_WEBHOOK" \| "DHL" \| "FARAS" \| "FEDEX" \| "GLOVO" \| "MANUAL" \| "SENDY" \| "UPS"` | no | enum: CUSTOM_WEBHOOK, DHL, FARAS, FEDEX, GLOVO, MANUAL, SENDY, UPS |
| `isActive` | `boolean` | no | - |
| `isDefault` | `boolean` | no | - |
| `outboundDispatchUrl` | `string` | no | nullable |
| `trackingUrlTemplate` | `string` | no | nullable |
| `defaultServiceLevel` | `string` | no | nullable |
| `apiCredentials` | `string \| Record<string, unknown>` | no | nullable |
| `webhookSecret` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ id: string; organizationId: string; code: string; name: string; providerType: "CUSTOM_WEBHOOK" | "DHL" | "FARAS" | "FEDEX" | "GLOVO" | "MANUAL" | "SENDY" | "UPS"; isActive: boolean; isDefault: boolean; outboundDispatchUrl: null | string; trackingUrlTemplate: null | string; defaultServiceLevel: null | string; apiCredentialHint: null | string; webhookToken: string; webhookSecretHint: null | string; metadata: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; createdAt: string; updatedAt: string; }) & { hasApiCredentials: boolean; hasWebhookSecret: boolean; webhookEn...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.updateCarrier("carrierId", {
  "name": "Acme Operations",
  "providerType": "CUSTOM_WEBHOOK",
  "isActive": true,
  "isDefault": true,
  "outboundDispatchUrl": "https://api.scace.io/webhooks/scace"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/delivery-carriers/{carrierId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "providerType": "CUSTOM_WEBHOOK",
  "isActive": true,
  "isDefault": true,
  "outboundDispatchUrl": "https://api.scace.io/webhooks/scace"
}'
```

## POST /api/v1/delivery-carriers/:carrierId/rotate-secret

### Rotate Webhook Secret

- SDK Method: `sdk.deliveryCarriers.rotateWebhookSecret`
- Auth Mode: `organization`
- Required Permissions: `deliveryCarrier:[update]`
- Controller: `DeliveryCarriersController` (`apps/api/src/fulfillments/delivery-carriers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `carrierId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `rotateToken` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `carrier` | `({ id: string; organizationId: string; code: string; name: string; providerType: "CUSTOM_WEBHOOK" \| "DHL" \| "FARAS" \| "FEDEX" \| "GLOVO" \|...` | yes | - |
| `webhookSigningSecret` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryCarriers.rotateWebhookSecret("carrierId", {
  "rotateToken": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-carriers/{carrierId}/rotate-secret" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "rotateToken": true
}'
```
