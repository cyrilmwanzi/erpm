# Carrier Webhooks API Reference

> Scace REST API namespace `sdk.carrierWebhooks` (Delivery & Logistics) — 1 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.carrierWebhooks`
- HTML URL: https://docs.scace.io/api/carrierWebhooks
- Markdown URL: https://docs.scace.io/api/carrierWebhooks.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/webhooks/carriers/:webhookToken` | `sdk.carrierWebhooks.receiveWebhook` | public |

## POST /api/v1/webhooks/carriers/:webhookToken

### Receive Webhook

- SDK Method: `sdk.carrierWebhooks.receiveWebhook`
- Auth Mode: `public`
- Controller: `CarrierWebhookController` (`apps/api/src/fulfillments/carrier-webhook.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `webhookToken` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `eventId` | `string` | no | - |
| `id` | `string` | no | - |
| `eventType` | `string` | no | - |
| `status` | `string` | no | - |
| `shipmentId` | `string` | no | - |
| `externalShipmentId` | `string` | no | - |
| `trackingNumber` | `string` | no | - |
| `waybillNumber` | `string` | no | - |
| `trackingUrl` | `string` | no | - |
| `failureReason` | `string` | no | - |
| `recipientName` | `string` | no | - |
| `notes` | `string` | no | - |
| `occurredAt` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `received` | `boolean` | yes | - |
| `duplicate` | `boolean` | yes | - |
| `webhookEventId` | `string` | yes | - |
| `shipmentId` | `string` | yes | nullable |
| `} \| { received` | `boolean` | yes | - |
| `duplicate` | `boolean` | yes | - |
| `matchedShipment` | `boolean` | yes | - |
| `webhookEventId` | `string` | yes | - |
| `shipmentId` | `undefined` | no | - |
| `mappedStatus` | `undefined` | no | - |
| `} \| { received` | `boolean` | yes | - |
| `duplicate` | `boolean` | yes | - |
| `matchedShipment` | `boolean` | yes | - |
| `webhookEventId` | `string` | yes | - |
| `shipmentId` | `string` | yes | - |
| `mappedStatus` | `"ATTEMPT_FAILED" \| "CANCELLED" \| "CREATED" \| "DELIVERED" \| "DISPATCHED" \| "IN_TRANSIT" \| "LABEL_READY" \| "OUT_FOR_DELIVERY" \| "PICKED_UP"...` | yes | nullable; enum: ATTEMPT_FAILED, CANCELLED, CREATED, DELIVERED, DISPATCHED, IN_TRANSIT, LABEL_READY, OUT_FOR_DELIVERY, PICKED_UP, RETURNED |

#### TypeScript SDK Example

```ts
const result = await sdk.carrierWebhooks.receiveWebhook("webhookToken", {
  "eventId": "event_01J9XYZ",
  "id": "rec_01J9XYZ",
  "eventType": "string",
  "status": "string",
  "shipmentId": "shipment_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/webhooks/carriers/{webhookToken}" \
  -H "Content-Type: application/json" \
  -d '{
  "eventId": "event_01J9XYZ",
  "id": "rec_01J9XYZ",
  "eventType": "string",
  "status": "string",
  "shipmentId": "shipment_01J9XYZ"
}'
```
