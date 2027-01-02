# Receipts API Reference

> Scace REST API namespace `sdk.receipts` (Sales & Commerce) — 7 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.receipts`
- HTML URL: https://docs.scace.io/api/receipts
- Markdown URL: https://docs.scace.io/api/receipts.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/receipts` | `sdk.receipts.listReceipts` | organization |
| GET | `/api/v1/receipts/:receiptId` | `sdk.receipts.getReceipt` | organization |
| GET | `/api/v1/receipts/:receiptId/html` | `sdk.receipts.getReceiptHtml` | organization |
| GET | `/api/v1/receipts/:receiptId/pdf` | `sdk.receipts.getReceiptPdf` | organization |
| GET | `/api/v1/orders/:orderId/receipt/html` | `sdk.receipts.getOrderReceiptHtml` | organization |
| GET | `/api/v1/orders/:orderId/receipt/pdf` | `sdk.receipts.getOrderReceiptPdf` | organization |
| POST | `/api/v1/receipts/:receiptId/refund` | `sdk.receipts.refundReceipt` | organization |

## GET /api/v1/receipts

### List Receipts

- SDK Method: `sdk.receipts.listReceipts`
- Auth Mode: `organization`
- Required Permissions: `receipt:[read]`
- Controller: `ReceiptsController` (`apps/api/src/orders/receipts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderId` | `string` | no | - |
| `salesInvoiceId` | `string` | no | - |
| `customerId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ customer: null \| { code: string; companyName: JsonValue; id: string; name: string; }; order: null \| { channel: JsonValue; id: string;...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.receipts.listReceipts({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/receipts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/receipts/:receiptId

### Get Receipt

- SDK Method: `sdk.receipts.getReceipt`
- Auth Mode: `organization`
- Required Permissions: `receipt:[read]`
- Controller: `ReceiptsController` (`apps/api/src/orders/receipts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `receiptId` | `string` |

#### Response Type

```ts
({ customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.receipts.getReceipt("receiptId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/receipts/{receiptId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/receipts/:receiptId/html

### Get Receipt Html

- SDK Method: `sdk.receipts.getReceiptHtml`
- Auth Mode: `organization`
- Required Permissions: `receipt:[read]`
- Controller: `ReceiptsController` (`apps/api/src/orders/receipts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `receiptId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.receipts.getReceiptHtml("receiptId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/receipts/{receiptId}/html" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/receipts/:receiptId/pdf

### Get Receipt Pdf

- SDK Method: `sdk.receipts.getReceiptPdf`
- Auth Mode: `organization`
- Required Permissions: `receipt:[read]`
- Controller: `ReceiptsController` (`apps/api/src/orders/receipts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `receiptId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.receipts.getReceiptPdf("receiptId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/receipts/{receiptId}/pdf" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/orders/:orderId/receipt/html

### Get Order Receipt Html

- SDK Method: `sdk.receipts.getOrderReceiptHtml`
- Auth Mode: `organization`
- Required Permissions: `receipt:[read]`
- Controller: `ReceiptsController` (`apps/api/src/orders/receipts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.receipts.getOrderReceiptHtml("orderId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/orders/{orderId}/receipt/html" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/orders/:orderId/receipt/pdf

### Get Order Receipt Pdf

- SDK Method: `sdk.receipts.getOrderReceiptPdf`
- Auth Mode: `organization`
- Required Permissions: `receipt:[read]`
- Controller: `ReceiptsController` (`apps/api/src/orders/receipts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.receipts.getOrderReceiptPdf("orderId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/orders/{orderId}/receipt/pdf" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/receipts/:receiptId/refund

### Refund Receipt

- SDK Method: `sdk.receipts.refundReceipt`
- Auth Mode: `organization`
- Required Permissions: `payment:[void]`
- Controller: `ReceiptsController` (`apps/api/src/orders/receipts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `receiptId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |
| `managerPin` | `string` | yes | - |
| `refundMethod` | `"AIRTEL_MONEY" \| "CARD" \| "CASH" \| "MPESA_MANUAL" \| "ORIGINAL"` | no | enum: AIRTEL_MONEY, CARD, CASH, MPESA_MANUAL, ORIGINAL |
| `lines` | `({ orderLineId?: string; sku?: string; quantity: number; disposition?: "DAMAGED" \| "RESTOCK"; })[]` | no | - |
| `lines.orderLineId` | `string` | no | - |
| `lines.sku` | `string` | no | - |
| `lines.quantity` | `number` | yes | - |
| `lines.disposition` | `"DAMAGED" \| "RESTOCK"` | no | enum: DAMAGED, RESTOCK |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `refunded` | `boolean` | yes | - |
| `isPartial` | `boolean` | yes | - |
| `refundStatus` | `string` | yes | - |
| `receiptId` | `string` | yes | - |
| `receiptNumber` | `string` | yes | - |
| `paymentId` | `string` | yes | - |
| `orderId` | `string` | yes | nullable |
| `amountRefundedCents` | `number` | yes | - |
| `totalRefundedCents` | `number` | yes | - |
| `refundMethod` | `"AIRTEL_MONEY" \| "CARD" \| "CASH" \| "MPESA_MANUAL" \| "ORIGINAL"` | yes | enum: AIRTEL_MONEY, CARD, CASH, MPESA_MANUAL, ORIGINAL |
| `voidedAt` | `string` | yes | - |
| `reason` | `string` | yes | - |
| `kraCreditNote` | `{ status: "FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"; provider: null \| stri...` | yes | nullable |
| `kraCreditNote.status` | `"FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"` | yes | enum: FAILED_PERMANENT, FAILED_RETRYABLE, FISCALIZED, PENDING, QUEUED, SKIPPED, SUBMITTING |
| `kraCreditNote.provider` | `string` | yes | nullable |
| `kraCreditNote.environment` | `string` | yes | nullable |
| `kraCreditNote.cuInvoiceNumber` | `string` | yes | nullable |
| `kraCreditNote.sdcId` | `string` | yes | nullable |
| `kraCreditNote.mrcNo` | `string` | yes | nullable |
| `kraCreditNote.internalData` | `string` | yes | nullable |
| `kraCreditNote.receiptSignature` | `string` | yes | nullable |
| `kraCreditNote.qrCodePayload` | `string` | yes | nullable |
| `kraCreditNote.verificationUrl` | `string` | yes | nullable |
| `kraCreditNote.originalCuInvoiceNo` | `string` | yes | nullable |
| `kraCreditNote.fiscalizedAt` | `string` | yes | nullable |
| `kraCreditNote.submissionId` | `string` | yes | nullable |
| `kraCreditNote.lastErrorMessage` | `string` | yes | nullable |
| `lines` | `({ orderLineId: string; sku: string; quantity: number; disposition: "DAMAGED" \| "RESTOCK"; amountCents: number; })[]` | yes | - |
| `lines.orderLineId` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.disposition` | `"DAMAGED" \| "RESTOCK"` | yes | enum: DAMAGED, RESTOCK |
| `lines.amountCents` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.receipts.refundReceipt("receiptId", {
  "reason": "string",
  "managerPin": "string",
  "refundMethod": "AIRTEL_MONEY",
  "lines": [
    {
      "orderLineId": "orderline_01J9XYZ",
      "sku": "ESP-250G",
      "quantity": 10,
      "disposition": "DAMAGED"
    }
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/receipts/{receiptId}/refund" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string",
  "managerPin": "string",
  "refundMethod": "AIRTEL_MONEY",
  "lines": [
    {
      "orderLineId": "orderline_01J9XYZ",
      "sku": "ESP-250G",
      "quantity": 10,
      "disposition": "DAMAGED"
    }
  ]
}'
```
