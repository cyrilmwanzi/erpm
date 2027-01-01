# Public Order Tracking API Reference

> Scace REST API namespace `sdk.tracking` (Delivery & Logistics) — 1 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.tracking`
- HTML URL: https://docs.scace.io/api/tracking
- Markdown URL: https://docs.scace.io/api/tracking.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/tracking/:trackingCode` | `sdk.tracking.getPublicTracking` | public |

## GET /api/v1/tracking/:trackingCode

### Get Public Tracking

- SDK Method: `sdk.tracking.getPublicTracking`
- Auth Mode: `public`
- Controller: `DeliveryTrackingController` (`apps/api/src/fulfillments/delivery-tracking.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `trackingCode` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `token` | `string` | no | - |
| `phoneLast4` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `trackingCode` | `string` | yes | nullable |
| `organizationName` | `string` | yes | - |
| `originCity` | `string` | yes | - |
| `destinationCity` | `string` | yes | nullable |
| `orderNumber` | `string` | yes | - |
| `status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | yes | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | yes | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `parcelCount` | `number` | yes | - |
| `deliveryWindowStart` | `string` | yes | nullable |
| `deliveryWindowEnd` | `string` | yes | nullable |
| `courierFirstName` | `string` | yes | nullable |
| `carrier` | `{ name: string; trackingNumber: null \| string; trackingUrl: null \| string; status: "ATTEMPT_FAILED" \| "CANCELLED" \| "CREATED" \| "DELIVERE...` | yes | nullable |
| `carrier.name` | `string` | yes | - |
| `carrier.trackingNumber` | `string` | yes | nullable |
| `carrier.trackingUrl` | `string` | yes | nullable |
| `carrier.status` | `"ATTEMPT_FAILED" \| "CANCELLED" \| "CREATED" \| "DELIVERED" \| "DISPATCHED" \| "IN_TRANSIT" \| "LABEL_READY" \| "OUT_FOR_DELIVERY" \| "PICKED_UP"...` | yes | enum: ATTEMPT_FAILED, CANCELLED, CREATED, DELIVERED, DISPATCHED, IN_TRANSIT, LABEL_READY, OUT_FOR_DELIVERY, PICKED_UP, RETURNED |
| `attemptCount` | `number` | yes | - |
| `nextRetryAt` | `string` | yes | nullable |
| `outForDeliveryAt` | `string` | yes | nullable |
| `deliveredAt` | `string` | yes | nullable |
| `returnedAt` | `string` | yes | nullable |
| `proofCaptured` | `boolean` | yes | - |
| `attempts` | `({ attemptNumber: number; outcome: "FAILED" \| "SUCCEEDED"; failureReason: null \| "ACCESS_ISSUE" \| "CUSTOMER_REFUSED" \| "DAMAGED_GOODS" \| ...` | yes | - |
| `attempts.attemptNumber` | `number` | yes | - |
| `attempts.outcome` | `"FAILED" \| "SUCCEEDED"` | yes | enum: FAILED, SUCCEEDED |
| `attempts.failureReason` | `"ACCESS_ISSUE" \| "CUSTOMER_REFUSED" \| "DAMAGED_GOODS" \| "NO_ANSWER" \| "OTHER" \| "PAYMENT_UNAVAILABLE" \| "WEATHER_DELAY" \| "WRONG_ADDRESS"` | yes | nullable; enum: ACCESS_ISSUE, CUSTOMER_REFUSED, DAMAGED_GOODS, NO_ANSWER, OTHER, PAYMENT_UNAVAILABLE, WEATHER_DELAY, WRONG_ADDRESS |
| `attempts.attemptedAt` | `string` | yes | - |
| `attempts.nextRetryAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.tracking.getPublicTracking("trackingCode", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/tracking/{trackingCode}"
```
