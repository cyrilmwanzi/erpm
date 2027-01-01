# Dispatch Runs & COD API Reference

> Scace REST API namespace `sdk.deliveryRuns` (Delivery & Logistics) — 12 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.deliveryRuns`
- HTML URL: https://docs.scace.io/api/deliveryRuns
- Markdown URL: https://docs.scace.io/api/deliveryRuns.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/delivery-runs` | `sdk.deliveryRuns.createRun` | organization |
| GET | `/api/v1/delivery-runs` | `sdk.deliveryRuns.listRuns` | organization |
| GET | `/api/v1/delivery-runs/:runId` | `sdk.deliveryRuns.getRun` | organization |
| PATCH | `/api/v1/delivery-runs/:runId` | `sdk.deliveryRuns.updateRun` | organization |
| POST | `/api/v1/delivery-runs/:runId/stops` | `sdk.deliveryRuns.addStops` | organization |
| PATCH | `/api/v1/delivery-runs/:runId/stops/reorder` | `sdk.deliveryRuns.reorderStops` | organization |
| DELETE | `/api/v1/delivery-runs/:runId/stops/:stopId` | `sdk.deliveryRuns.removeStop` | organization |
| POST | `/api/v1/delivery-runs/:runId/dispatch` | `sdk.deliveryRuns.dispatchRun` | organization |
| POST | `/api/v1/delivery-runs/:runId/stops/:stopId/arrive` | `sdk.deliveryRuns.arriveAtStop` | organization |
| POST | `/api/v1/delivery-runs/:runId/stops/:stopId/cod` | `sdk.deliveryRuns.recordStopCodCollection` | organization |
| POST | `/api/v1/delivery-runs/:runId/reconcile-cod` | `sdk.deliveryRuns.reconcileRunCod` | organization |
| POST | `/api/v1/delivery-runs/:runId/cancel` | `sdk.deliveryRuns.cancelRun` | organization |

## POST /api/v1/delivery-runs

### Create Run

- SDK Method: `sdk.deliveryRuns.createRun`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[create]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | yes | - |
| `driverStaffId` | `string` | no | nullable |
| `driverName` | `string` | no | nullable |
| `driverPhone` | `string` | no | nullable |
| `vehicleId` | `string` | no | nullable |
| `plannedDepartureAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `fulfillmentIds` | `string[]` | no | - |

#### Response Type

```ts
({ driverStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; location: { code: string; id: string; name: string; }; stops: ({ fulfillment: { customer: JsonValue; order: JsonValue; } & { id: JsonValue; organizationId: JsonValue; fulfillmentNumber: JsonValue; orderId: JsonValue; locationId: JsonValue; customerId: JsonValue; type: JsonValue; status: JsonValue; deliveryMode: JsonValue; deliveryStage: JsonValue; trackingCode: JsonValue; trackingTokenHash: JsonValue; deliveryFeeCents: JsonValue; parcelCount: JsonValue; totalWeightGrams: JsonValue; codExpec...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.createRun({
  "locationId": "location_01J9XYZ",
  "driverStaffId": "driverstaff_01J9XYZ",
  "driverName": "Acme Operations",
  "driverPhone": "254712345678",
  "vehicleId": "vehicle_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-runs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "driverStaffId": "driverstaff_01J9XYZ",
  "driverName": "Acme Operations",
  "driverPhone": "254712345678",
  "vehicleId": "vehicle_01J9XYZ"
}'
```

## GET /api/v1/delivery-runs

### List Runs

- SDK Method: `sdk.deliveryRuns.listRuns`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[read]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"AWAITING_SETTLEMENT" \| "CANCELLED" \| "COMPLETED" \| "DISPATCHED" \| "IN_PROGRESS" \| "LOADING" \| "PLANNED"` | no | enum: AWAITING_SETTLEMENT, CANCELLED, COMPLETED, DISPATCHED, IN_PROGRESS, LOADING, PLANNED |
| `locationId` | `string` | no | - |
| `driverStaffId` | `string` | no | - |
| `vehicleId` | `string` | no | - |
| `dateFrom` | `string` | no | - |
| `dateTo` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ _count: { stops: number; }; driverStaff: null \| { displayName: string; id: string; phone: JsonValue; }; location: { code: string; id:...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.listRuns({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-runs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/delivery-runs/:runId

### Get Run

- SDK Method: `sdk.deliveryRuns.getRun`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[read]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Response Type

```ts
({ driverStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; location: { code: string; id: string; name: string; }; stops: ({ fulfillment: { customer: JsonValue; order: JsonValue; } & { id: JsonValue; organizationId: JsonValue; fulfillmentNumber: JsonValue; orderId: JsonValue; locationId: JsonValue; customerId: JsonValue; type: JsonValue; status: JsonValue; deliveryMode: JsonValue; deliveryStage: JsonValue; trackingCode: JsonValue; trackingTokenHash: JsonValue; deliveryFeeCents: JsonValue; parcelCount: JsonValue; totalWeightGrams: JsonValue; codExpec...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.getRun("runId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-runs/{runId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/delivery-runs/:runId

### Update Run

- SDK Method: `sdk.deliveryRuns.updateRun`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[assign]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `driverStaffId` | `string` | no | nullable |
| `driverName` | `string` | no | nullable |
| `driverPhone` | `string` | no | nullable |
| `vehicleId` | `string` | no | nullable |
| `plannedDepartureAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `status` | `"AWAITING_SETTLEMENT" \| "CANCELLED" \| "COMPLETED" \| "DISPATCHED" \| "IN_PROGRESS" \| "LOADING" \| "PLANNED"` | no | enum: AWAITING_SETTLEMENT, CANCELLED, COMPLETED, DISPATCHED, IN_PROGRESS, LOADING, PLANNED |

#### Response Type

```ts
({ driverStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; location: { code: string; id: string; name: string; }; stops: ({ fulfillment: { customer: JsonValue; order: JsonValue; } & { id: JsonValue; organizationId: JsonValue; fulfillmentNumber: JsonValue; orderId: JsonValue; locationId: JsonValue; customerId: JsonValue; type: JsonValue; status: JsonValue; deliveryMode: JsonValue; deliveryStage: JsonValue; trackingCode: JsonValue; trackingTokenHash: JsonValue; deliveryFeeCents: JsonValue; parcelCount: JsonValue; totalWeightGrams: JsonValue; codExpec...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.updateRun("runId", {
  "driverStaffId": "driverstaff_01J9XYZ",
  "driverName": "Acme Operations",
  "driverPhone": "254712345678",
  "vehicleId": "vehicle_01J9XYZ",
  "plannedDepartureAt": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/delivery-runs/{runId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "driverStaffId": "driverstaff_01J9XYZ",
  "driverName": "Acme Operations",
  "driverPhone": "254712345678",
  "vehicleId": "vehicle_01J9XYZ",
  "plannedDepartureAt": "2026-12-31T00:00:00.000Z"
}'
```

## POST /api/v1/delivery-runs/:runId/stops

### Add Stops

- SDK Method: `sdk.deliveryRuns.addStops`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[assign]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `stops` | `({ fulfillmentId: string; etaAt?: null \| string; notes?: null \| string; })[]` | yes | - |
| `stops.fulfillmentId` | `string` | yes | - |
| `stops.etaAt` | `string` | no | nullable |
| `stops.notes` | `string` | no | nullable |

#### Response Type

```ts
({ driverStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; location: { code: string; id: string; name: string; }; stops: ({ fulfillment: { customer: JsonValue; order: JsonValue; } & { id: JsonValue; organizationId: JsonValue; fulfillmentNumber: JsonValue; orderId: JsonValue; locationId: JsonValue; customerId: JsonValue; type: JsonValue; status: JsonValue; deliveryMode: JsonValue; deliveryStage: JsonValue; trackingCode: JsonValue; trackingTokenHash: JsonValue; deliveryFeeCents: JsonValue; parcelCount: JsonValue; totalWeightGrams: JsonValue; codExpec...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.addStops("runId", {
  "stops": [
    {
      "fulfillmentId": "fulfillment_01J9XYZ",
      "etaAt": "2026-12-31T00:00:00.000Z",
      "notes": "string"
    }
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-runs/{runId}/stops" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "stops": [
    {
      "fulfillmentId": "fulfillment_01J9XYZ",
      "etaAt": "2026-12-31T00:00:00.000Z",
      "notes": "string"
    }
  ]
}'
```

## PATCH /api/v1/delivery-runs/:runId/stops/reorder

### Reorder Stops

- SDK Method: `sdk.deliveryRuns.reorderStops`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[assign]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderedStopIds` | `string[]` | yes | - |

#### Response Type

```ts
({ driverStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; location: { code: string; id: string; name: string; }; stops: ({ fulfillment: { customer: JsonValue; order: JsonValue; } & { id: JsonValue; organizationId: JsonValue; fulfillmentNumber: JsonValue; orderId: JsonValue; locationId: JsonValue; customerId: JsonValue; type: JsonValue; status: JsonValue; deliveryMode: JsonValue; deliveryStage: JsonValue; trackingCode: JsonValue; trackingTokenHash: JsonValue; deliveryFeeCents: JsonValue; parcelCount: JsonValue; totalWeightGrams: JsonValue; codExpec...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.reorderStops("runId", {
  "orderedStopIds": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/delivery-runs/{runId}/stops/reorder" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "orderedStopIds": [
    "string"
  ]
}'
```

## DELETE /api/v1/delivery-runs/:runId/stops/:stopId

### Remove Stop

- SDK Method: `sdk.deliveryRuns.removeStop`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[assign]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |
| `stopId` | `string` |

#### Response Type

```ts
({ driverStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; location: { code: string; id: string; name: string; }; stops: ({ fulfillment: { customer: JsonValue; order: JsonValue; } & { id: JsonValue; organizationId: JsonValue; fulfillmentNumber: JsonValue; orderId: JsonValue; locationId: JsonValue; customerId: JsonValue; type: JsonValue; status: JsonValue; deliveryMode: JsonValue; deliveryStage: JsonValue; trackingCode: JsonValue; trackingTokenHash: JsonValue; deliveryFeeCents: JsonValue; parcelCount: JsonValue; totalWeightGrams: JsonValue; codExpec...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.removeStop("runId", "stopId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/delivery-runs/{runId}/stops/{stopId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/delivery-runs/:runId/dispatch

### Dispatch Run

- SDK Method: `sdk.deliveryRuns.dispatchRun`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[dispatch]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `issueOtp` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `run` | `({ driverStaff: null \| { displayName: string; id: string; phone: null \| string; workEmail: string; }; location: { code: string; id: strin...` | yes | - |
| `notificationsSent` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.dispatchRun("runId", {
  "issueOtp": true,
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-runs/{runId}/dispatch" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "issueOtp": true,
  "notes": "string"
}'
```

## POST /api/v1/delivery-runs/:runId/stops/:stopId/arrive

### Arrive At Stop

- SDK Method: `sdk.deliveryRuns.arriveAtStop`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[update]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |
| `stopId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ driverStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; location: { code: string; id: string; name: string; }; stops: ({ fulfillment: { customer: JsonValue; order: JsonValue; } & { id: JsonValue; organizationId: JsonValue; fulfillmentNumber: JsonValue; orderId: JsonValue; locationId: JsonValue; customerId: JsonValue; type: JsonValue; status: JsonValue; deliveryMode: JsonValue; deliveryStage: JsonValue; trackingCode: JsonValue; trackingTokenHash: JsonValue; deliveryFeeCents: JsonValue; parcelCount: JsonValue; totalWeightGrams: JsonValue; codExpec...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.arriveAtStop("runId", "stopId", {
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-runs/{runId}/stops/{stopId}/arrive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "notes": "string"
}'
```

## POST /api/v1/delivery-runs/:runId/stops/:stopId/cod

### Record Stop Cod Collection

- SDK Method: `sdk.deliveryRuns.recordStopCodCollection`
- Auth Mode: `organization`
- Required Permissions: `payment:[record]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |
| `stopId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `method` | `"CASH" \| "MPESA"` | yes | enum: CASH, MPESA |
| `amountCents` | `number` | yes | - |
| `cashTenderedCents` | `number` | no | - |
| `phoneNumber` | `string` | no | - |
| `reference` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `mode` | `"MPESA_STK_INITIATED"` | yes | - |
| `stopId` | `string` | yes | - |
| `stkResult` | `{ transaction: { id: string; organizationId: string; transactionNumber: string; provider: "MPESA"; flow: "C2B_PAYBILL" \| "C2B_TILL" \| "ST...` | yes | - |
| `stkResult.transaction` | `{ id: string; organizationId: string; transactionNumber: string; provider: "MPESA"; flow: "C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"; status...` | yes | - |
| `stkResult.transaction.id` | `string` | yes | - |
| `stkResult.transaction.organizationId` | `string` | yes | - |
| `stkResult.transaction.transactionNumber` | `string` | yes | - |
| `stkResult.transaction.provider` | `"MPESA"` | yes | - |
| `stkResult.transaction.flow` | `"C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"` | yes | enum: C2B_PAYBILL, C2B_TILL, STK_PUSH |
| `stkResult.transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED" \| "UNMATCHED_C2B"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED, UNMATCHED_C2B |
| `stkResult.transaction.targetType` | `"FULFILLMENT" \| "ORDER" \| "POS_ORDER" \| "SALES_INVOICE" \| "UNMATCHED"` | yes | enum: FULFILLMENT, ORDER, POS_ORDER, SALES_INVOICE, UNMATCHED |
| `stkResult.transaction.orderId` | `string` | yes | nullable |
| `stkResult.transaction.salesInvoiceId` | `string` | yes | nullable |
| `stkResult.transaction.fulfillmentId` | `string` | yes | nullable |
| `stkResult.transaction.customerId` | `string` | yes | nullable |
| `stkResult.transaction.customerPaymentId` | `string` | yes | nullable |
| `stkResult.transaction.currency` | `string` | yes | - |
| `stkResult.transaction.amountCents` | `number` | yes | - |
| `stkResult.transaction.phoneNumber` | `string` | yes | nullable |
| `stkResult.transaction.businessShortCode` | `string` | yes | - |
| `stkResult.transaction.accountReference` | `string` | yes | nullable |
| `stkResult.transaction.transactionDesc` | `string` | yes | nullable |
| `stkResult.transaction.merchantRequestId` | `string` | yes | nullable |
| `stkResult.transaction.checkoutRequestId` | `string` | yes | nullable |
| `stkResult.transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `stkResult.transaction.resultCode` | `string` | yes | nullable |
| `stkResult.transaction.resultDesc` | `string` | yes | nullable |
| `stkResult.transaction.payerName` | `string` | yes | nullable |
| `stkResult.transaction.callbackMetadata` | `JsonValue` | yes | - |
| `stkResult.transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `stkResult.transaction.reconciledByUserId` | `string` | yes | nullable |
| `stkResult.transaction.reconciledAt` | `string` | yes | nullable |
| `stkResult.transaction.initiatedByUserId` | `string` | yes | nullable |
| `stkResult.transaction.initiatedAt` | `string` | yes | - |
| `stkResult.transaction.completedAt` | `string` | yes | nullable |
| `stkResult.transaction.expiresAt` | `string` | yes | nullable |
| `stkResult.transaction.createdAt` | `string` | yes | - |
| `stkResult.transaction.updatedAt` | `string` | yes | - |
| `stkResult.stkResponse` | `{ merchantRequestId: string; checkoutRequestId: string; responseCode: string; responseDescription: string; customerMessage: string; simul...` | yes | - |
| `stkResult.stkResponse.merchantRequestId` | `string` | yes | - |
| `stkResult.stkResponse.checkoutRequestId` | `string` | yes | - |
| `stkResult.stkResponse.responseCode` | `string` | yes | - |
| `stkResult.stkResponse.responseDescription` | `string` | yes | - |
| `stkResult.stkResponse.customerMessage` | `string` | yes | - |
| `stkResult.stkResponse.simulated` | `boolean` | yes | - |
| `stkResult.simulatorTxToken` | `string` | no | - |
| `run` | `({ driverStaff: null \| { displayName: string; id: string; phone: JsonValue; workEmail: string; }; location: { code: string; id: string; n...` | yes | - |
| `payment` | `undefined` | no | - |
| `receipt` | `undefined` | no | - |
| `} \| { stkResult` | `undefined` | no | - |
| `mode` | `"CASH_RECORDED"` | yes | - |
| `stopId` | `string` | yes | - |
| `payment` | `{ id: string; organizationId: string; paymentNumber: string; orderId: null \| string; salesInvoiceId: null \| string; customerId: null \| st...` | yes | - |
| `payment.id` | `string` | yes | - |
| `payment.organizationId` | `string` | yes | - |
| `payment.paymentNumber` | `string` | yes | - |
| `payment.orderId` | `string` | yes | nullable |
| `payment.salesInvoiceId` | `string` | yes | nullable |
| `payment.customerId` | `string` | yes | nullable |
| `payment.method` | `"CASH" \| "MPESA"` | yes | enum: CASH, MPESA |
| `payment.status` | `"COMPLETED" \| "VOIDED"` | yes | enum: COMPLETED, VOIDED |
| `payment.currency` | `string` | yes | - |
| `payment.amountAppliedCents` | `number` | yes | - |
| `payment.cashTenderedCents` | `number` | yes | - |
| `payment.changeGivenCents` | `number` | yes | - |
| `payment.reference` | `string` | yes | nullable |
| `payment.notes` | `string` | yes | nullable |
| `payment.receivedByUserId` | `string` | yes | nullable |
| `payment.receivedAt` | `string` | yes | - |
| `payment.voidedAt` | `string` | yes | nullable |
| `payment.voidReason` | `string` | yes | nullable |
| `payment.createdAt` | `string` | yes | - |
| `payment.updatedAt` | `string` | yes | - |
| `receipt` | `{ id: string; organizationId: string; receiptNumber: string; paymentId: string; orderId: null \| string; salesInvoiceId: null \| string; cu...` | yes | - |
| `receipt.id` | `string` | yes | - |
| `receipt.organizationId` | `string` | yes | - |
| `receipt.receiptNumber` | `string` | yes | - |
| `receipt.paymentId` | `string` | yes | - |
| `receipt.orderId` | `string` | yes | nullable |
| `receipt.salesInvoiceId` | `string` | yes | nullable |
| `receipt.customerId` | `string` | yes | nullable |
| `receipt.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `receipt.currency` | `string` | yes | - |
| `receipt.totalCents` | `number` | yes | - |
| `receipt.cashTenderedCents` | `number` | yes | - |
| `receipt.changeGivenCents` | `number` | yes | - |
| `receipt.snapshot` | `JsonValue` | yes | - |
| `receipt.issuedAt` | `string` | yes | - |
| `receipt.issuedByUserId` | `string` | yes | nullable |
| `receipt.createdAt` | `string` | yes | - |
| `run` | `({ driverStaff: null \| { displayName: string; id: string; phone: JsonValue; workEmail: string; }; location: { code: string; id: string; n...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.recordStopCodCollection("runId", "stopId", {
  "method": "CASH",
  "amountCents": 25000,
  "cashTenderedCents": 25000,
  "phoneNumber": "254712345678",
  "reference": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-runs/{runId}/stops/{stopId}/cod" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "method": "CASH",
  "amountCents": 25000,
  "cashTenderedCents": 25000,
  "phoneNumber": "254712345678",
  "reference": "string"
}'
```

## POST /api/v1/delivery-runs/:runId/reconcile-cod

### Reconcile Run Cod

- SDK Method: `sdk.deliveryRuns.reconcileRunCod`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[reconcile]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reconciledCents` | `number` | yes | - |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ driverStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; location: { code: string; id: string; name: string; }; stops: ({ fulfillment: { customer: JsonValue; order: JsonValue; } & { id: JsonValue; organizationId: JsonValue; fulfillmentNumber: JsonValue; orderId: JsonValue; locationId: JsonValue; customerId: JsonValue; type: JsonValue; status: JsonValue; deliveryMode: JsonValue; deliveryStage: JsonValue; trackingCode: JsonValue; trackingTokenHash: JsonValue; deliveryFeeCents: JsonValue; parcelCount: JsonValue; totalWeightGrams: JsonValue; codExpec...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.reconcileRunCod("runId", {
  "reconciledCents": 25000,
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-runs/{runId}/reconcile-cod" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reconciledCents": 25000,
  "notes": "string"
}'
```

## POST /api/v1/delivery-runs/:runId/cancel

### Cancel Run

- SDK Method: `sdk.deliveryRuns.cancelRun`
- Auth Mode: `organization`
- Required Permissions: `deliveryRun:[cancel]`
- Controller: `DeliveryRunsController` (`apps/api/src/fulfillments/delivery-runs.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `runId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | nullable |

#### Response Type

```ts
({ driverStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; location: { code: string; id: string; name: string; }; stops: ({ fulfillment: { customer: JsonValue; order: JsonValue; } & { id: JsonValue; organizationId: JsonValue; fulfillmentNumber: JsonValue; orderId: JsonValue; locationId: JsonValue; customerId: JsonValue; type: JsonValue; status: JsonValue; deliveryMode: JsonValue; deliveryStage: JsonValue; trackingCode: JsonValue; trackingTokenHash: JsonValue; deliveryFeeCents: JsonValue; parcelCount: JsonValue; totalWeightGrams: JsonValue; codExpec...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryRuns.cancelRun("runId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-runs/{runId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```
