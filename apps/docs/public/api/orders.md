# Orders & POS Checkout API Reference

> Scace REST API namespace `sdk.orders` (Sales & Commerce) — 13 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.orders`
- HTML URL: https://docs.scace.io/api/orders
- Markdown URL: https://docs.scace.io/api/orders.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/orders/pos/checkout` | `sdk.orders.posCheckout` | organization |
| POST | `/api/v1/orders/pos/hold` | `sdk.orders.holdPosOrder` | organization |
| PATCH | `/api/v1/orders/pos/hold/:orderId` | `sdk.orders.updateHeldPosOrder` | organization |
| POST | `/api/v1/orders/b2b` | `sdk.orders.createB2bOrder` | organization |
| GET | `/api/v1/orders` | `sdk.orders.listOrders` | organization |
| GET | `/api/v1/orders/sales-summary` | `sdk.orders.getSalesSummary` | organization |
| GET | `/api/v1/orders/:orderId` | `sdk.orders.getOrder` | organization |
| PATCH | `/api/v1/orders/:orderId` | `sdk.orders.updateDraftB2bOrder` | organization |
| POST | `/api/v1/orders/:orderId/confirm` | `sdk.orders.confirmB2bOrder` | organization |
| POST | `/api/v1/orders/:orderId/fulfill` | `sdk.orders.fulfillB2bOrder` | organization |
| POST | `/api/v1/orders/:orderId/cancel` | `sdk.orders.cancelB2bOrder` | organization |
| POST | `/api/v1/orders/:orderId/invoices` | `sdk.orders.createInvoiceFromOrder` | organization |
| POST | `/api/v1/orders/:orderId/payments/mpesa/stk-push` | `sdk.orders.initiateOrderMpesaStkPush` | organization |

## POST /api/v1/orders/pos/checkout

### Pos Checkout

- SDK Method: `sdk.orders.posCheckout`
- Auth Mode: `organization`
- Required Permissions: `order:[posCheckout]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderNumber` | `string` | no | - |
| `locationId` | `string` | yes | - |
| `customerId` | `string` | no | nullable |
| `priceBookId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `currency` | `string` | no | - |
| `taxCents` | `number` | no | - |
| `cashTenderedCents` | `number` | no | - |
| `paymentMethod` | `"CASH" \| "MPESA"` | no | enum: CASH, MPESA |
| `manualPayment` | `boolean` | no | - |
| `paymentChannel` | `"AIRTEL_MONEY" \| "CARD" \| "CASH" \| "MPESA_MANUAL" \| "MPESA_STK"` | no | enum: AIRTEL_MONEY, CARD, CASH, MPESA_MANUAL, MPESA_STK |
| `tenders` | `({ channel: "AIRTEL_MONEY" \| "CARD" \| "CASH" \| "MPESA_MANUAL" \| "MPESA_STK"; amountCents: number; cashTenderedCents?: number; reference?:...` | no | - |
| `tenders.channel` | `"AIRTEL_MONEY" \| "CARD" \| "CASH" \| "MPESA_MANUAL" \| "MPESA_STK"` | yes | enum: AIRTEL_MONEY, CARD, CASH, MPESA_MANUAL, MPESA_STK |
| `tenders.amountCents` | `number` | yes | - |
| `tenders.cashTenderedCents` | `number` | no | - |
| `tenders.reference` | `string` | no | nullable |
| `tenders.phoneNumber` | `string` | no | nullable |
| `cartDiscount` | `{ type: "FIXED" \| "PERCENT"; value: number; reason?: null \| string; }` | no | nullable |
| `cartDiscount.type` | `"FIXED" \| "PERCENT"` | yes | enum: FIXED, PERCENT |
| `cartDiscount.value` | `number` | yes | - |
| `cartDiscount.reason` | `string` | no | nullable |
| `managerPin` | `string` | no | - |
| `mpesaPhoneNumber` | `string` | no | nullable |
| `mpesaAccountReference` | `string` | no | nullable |
| `mpesaTransactionDesc` | `string` | no | nullable |
| `reference` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `heldOrderId` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; overrideUnitPriceCents?: null \| number; manua...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.overrideUnitPriceCents` | `number` | no | nullable |
| `lines.manualDiscount` | `{ type: "FIXED" \| "PERCENT"; value: number; reason?: null \| string; }` | no | nullable |
| `lines.manualDiscount.type` | `"FIXED" \| "PERCENT"` | yes | enum: FIXED, PERCENT |
| `lines.manualDiscount.value` | `number` | yes | - |
| `lines.manualDiscount.reason` | `string` | no | nullable |
| `lines.description` | `string` | no | nullable |
| `lines.addonSelections` | `{ addonOptionId?: JsonValue; addonGroupId?: JsonValue; groupCode?: JsonValue; optionCode?: JsonValue; quantity?: JsonValue; customNote?: ...` | no | - |
| `lines.addonSelections.addonOptionId` | `JsonValue` | no | - |
| `lines.addonSelections.addonGroupId` | `JsonValue` | no | - |
| `lines.addonSelections.groupCode` | `JsonValue` | no | - |
| `lines.addonSelections.optionCode` | `JsonValue` | no | - |
| `lines.addonSelections.quantity` | `JsonValue` | no | - |
| `lines.addonSelections.customNote` | `JsonValue` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `transaction` | `{ id: string; organizationId: string; transactionNumber: string; provider: "MPESA"; flow: "C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"; status...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.transactionNumber` | `string` | yes | - |
| `transaction.provider` | `"MPESA"` | yes | - |
| `transaction.flow` | `"C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"` | yes | enum: C2B_PAYBILL, C2B_TILL, STK_PUSH |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED" \| "UNMATCHED_C2B"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED, UNMATCHED_C2B |
| `transaction.targetType` | `"FULFILLMENT" \| "ORDER" \| "POS_ORDER" \| "SALES_INVOICE" \| "UNMATCHED"` | yes | enum: FULFILLMENT, ORDER, POS_ORDER, SALES_INVOICE, UNMATCHED |
| `transaction.orderId` | `string` | yes | nullable |
| `transaction.salesInvoiceId` | `string` | yes | nullable |
| `transaction.fulfillmentId` | `string` | yes | nullable |
| `transaction.customerId` | `string` | yes | nullable |
| `transaction.customerPaymentId` | `string` | yes | nullable |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.businessShortCode` | `string` | yes | - |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.transactionDesc` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.payerName` | `string` | yes | nullable |
| `transaction.callbackMetadata` | `JsonValue` | yes | - |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.reconciledByUserId` | `string` | yes | nullable |
| `transaction.reconciledAt` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.initiatedAt` | `string` | yes | - |
| `transaction.completedAt` | `string` | yes | nullable |
| `transaction.expiresAt` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `stkResponse` | `{ merchantRequestId: string; checkoutRequestId: string; responseCode: string; responseDescription: string; customerMessage: string; simul...` | yes | - |
| `stkResponse.merchantRequestId` | `string` | yes | - |
| `stkResponse.checkoutRequestId` | `string` | yes | - |
| `stkResponse.responseCode` | `string` | yes | - |
| `stkResponse.responseDescription` | `string` | yes | - |
| `stkResponse.customerMessage` | `string` | yes | - |
| `stkResponse.simulated` | `boolean` | yes | - |
| `simulatorTxToken` | `string` | no | - |
| `checkoutStatus` | `string` | yes | - |
| `order` | `({ customer: null \| { id: string; organizationId: string; code: string; type: JsonValue; status: JsonValue; name: string; companyName: Js...` | yes | - |
| `} \| { order` | `({ customer: null \| { code: string; companyName: JsonValue; email: JsonValue; id: string; name: string; phone: JsonValue; taxId: JsonValu...` | yes | - |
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
| `payments` | `({ id: string; organizationId: string; paymentNumber: string; orderId: null \| string; salesInvoiceId: null \| string; customerId: null \| s...` | yes | - |
| `payments.id` | `string` | yes | - |
| `payments.organizationId` | `string` | yes | - |
| `payments.paymentNumber` | `string` | yes | - |
| `payments.orderId` | `string` | yes | nullable |
| `payments.salesInvoiceId` | `string` | yes | nullable |
| `payments.customerId` | `string` | yes | nullable |
| `payments.method` | `"CASH" \| "MPESA"` | yes | enum: CASH, MPESA |
| `payments.status` | `"COMPLETED" \| "VOIDED"` | yes | enum: COMPLETED, VOIDED |
| `payments.currency` | `string` | yes | - |
| `payments.amountAppliedCents` | `number` | yes | - |
| `payments.cashTenderedCents` | `number` | yes | - |
| `payments.changeGivenCents` | `number` | yes | - |
| `payments.reference` | `string` | yes | nullable |
| `payments.notes` | `string` | yes | nullable |
| `payments.receivedByUserId` | `string` | yes | nullable |
| `payments.receivedAt` | `string` | yes | - |
| `payments.voidedAt` | `string` | yes | nullable |
| `payments.voidReason` | `string` | yes | nullable |
| `payments.createdAt` | `string` | yes | - |
| `payments.updatedAt` | `string` | yes | - |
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
| `kraFiscal` | `{ status: "FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"; provider: null \| stri...` | yes | nullable |
| `kraFiscal.status` | `"FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"` | yes | enum: FAILED_PERMANENT, FAILED_RETRYABLE, FISCALIZED, PENDING, QUEUED, SKIPPED, SUBMITTING |
| `kraFiscal.provider` | `string` | yes | nullable |
| `kraFiscal.environment` | `string` | yes | nullable |
| `kraFiscal.cuInvoiceNumber` | `string` | yes | nullable |
| `kraFiscal.sdcId` | `string` | yes | nullable |
| `kraFiscal.mrcNo` | `string` | yes | nullable |
| `kraFiscal.internalData` | `string` | yes | nullable |
| `kraFiscal.receiptSignature` | `string` | yes | nullable |
| `kraFiscal.qrCodePayload` | `string` | yes | nullable |
| `kraFiscal.verificationUrl` | `string` | yes | nullable |
| `kraFiscal.originalCuInvoiceNo` | `string` | yes | nullable |
| `kraFiscal.fiscalizedAt` | `string` | yes | nullable |
| `kraFiscal.submissionId` | `string` | yes | nullable |
| `kraFiscal.lastErrorMessage` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.orders.posCheckout({
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/orders/pos/checkout" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ]
}'
```

## POST /api/v1/orders/pos/hold

### Hold Pos Order

- SDK Method: `sdk.orders.holdPosOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[posCheckout]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderNumber` | `string` | no | - |
| `locationId` | `string` | yes | - |
| `customerId` | `string` | no | nullable |
| `priceBookId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `currency` | `string` | no | - |
| `taxCents` | `number` | no | - |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; overrideUnitPriceCents?: null \| number; manua...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.overrideUnitPriceCents` | `number` | no | nullable |
| `lines.manualDiscount` | `{ type: "FIXED" \| "PERCENT"; value: number; reason?: null \| string; }` | no | nullable |
| `lines.manualDiscount.type` | `"FIXED" \| "PERCENT"` | yes | enum: FIXED, PERCENT |
| `lines.manualDiscount.value` | `number` | yes | - |
| `lines.manualDiscount.reason` | `string` | no | nullable |
| `lines.description` | `string` | no | nullable |
| `lines.addonSelections` | `{ addonOptionId?: JsonValue; addonGroupId?: JsonValue; groupCode?: JsonValue; optionCode?: JsonValue; quantity?: JsonValue; customNote?: ...` | no | - |
| `lines.addonSelections.addonOptionId` | `JsonValue` | no | - |
| `lines.addonSelections.addonGroupId` | `JsonValue` | no | - |
| `lines.addonSelections.groupCode` | `JsonValue` | no | - |
| `lines.addonSelections.optionCode` | `JsonValue` | no | - |
| `lines.addonSelections.quantity` | `JsonValue` | no | - |
| `lines.addonSelections.customNote` | `JsonValue` | no | - |

#### Response Type

```ts
({ customer: null | { code: string; companyName: null | string; email: null | string; id: string; name: string; phone: null | string; type: "BUSINESS" | "INDIVIDUAL"; }; lines: ({ addons: { id: JsonValue; organizationId: JsonValue; orderLineId: JsonValue; addonGroupId: JsonValue; addonOptionId: JsonValue; groupCode: JsonValue; groupName: JsonValue; optionCode: JsonValue; optionName: JsonValue; quantity: JsonValue; chargeScope: JsonValue; unitPriceDeltaCents: JsonValue; totalPriceDeltaCents: JsonValue; componentItemId: JsonValue; componentPackId: JsonValue; componentBaseQtyPerUnit: JsonValue...
```

#### TypeScript SDK Example

```ts
const result = await sdk.orders.holdPosOrder({
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/orders/pos/hold" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ]
}'
```

## PATCH /api/v1/orders/pos/hold/:orderId

### Update Held Pos Order

- SDK Method: `sdk.orders.updateHeldPosOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[posCheckout]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderNumber` | `string` | no | - |
| `locationId` | `string` | yes | - |
| `customerId` | `string` | no | nullable |
| `priceBookId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `currency` | `string` | no | - |
| `taxCents` | `number` | no | - |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; overrideUnitPriceCents?: null \| number; manua...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.overrideUnitPriceCents` | `number` | no | nullable |
| `lines.manualDiscount` | `{ type: "FIXED" \| "PERCENT"; value: number; reason?: null \| string; }` | no | nullable |
| `lines.manualDiscount.type` | `"FIXED" \| "PERCENT"` | yes | enum: FIXED, PERCENT |
| `lines.manualDiscount.value` | `number` | yes | - |
| `lines.manualDiscount.reason` | `string` | no | nullable |
| `lines.description` | `string` | no | nullable |
| `lines.addonSelections` | `{ addonOptionId?: JsonValue; addonGroupId?: JsonValue; groupCode?: JsonValue; optionCode?: JsonValue; quantity?: JsonValue; customNote?: ...` | no | - |
| `lines.addonSelections.addonOptionId` | `JsonValue` | no | - |
| `lines.addonSelections.addonGroupId` | `JsonValue` | no | - |
| `lines.addonSelections.groupCode` | `JsonValue` | no | - |
| `lines.addonSelections.optionCode` | `JsonValue` | no | - |
| `lines.addonSelections.quantity` | `JsonValue` | no | - |
| `lines.addonSelections.customNote` | `JsonValue` | no | - |

#### Response Type

```ts
({ customer: null | { code: string; companyName: null | string; email: null | string; id: string; name: string; phone: null | string; type: "BUSINESS" | "INDIVIDUAL"; }; lines: ({ addons: { id: JsonValue; organizationId: JsonValue; orderLineId: JsonValue; addonGroupId: JsonValue; addonOptionId: JsonValue; groupCode: JsonValue; groupName: JsonValue; optionCode: JsonValue; optionName: JsonValue; quantity: JsonValue; chargeScope: JsonValue; unitPriceDeltaCents: JsonValue; totalPriceDeltaCents: JsonValue; componentItemId: JsonValue; componentPackId: JsonValue; componentBaseQtyPerUnit: JsonValue...
```

#### TypeScript SDK Example

```ts
const result = await sdk.orders.updateHeldPosOrder("orderId", {
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/orders/pos/hold/{orderId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ]
}'
```

## POST /api/v1/orders/b2b

### Create B2b Order

- SDK Method: `sdk.orders.createB2bOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[create]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderNumber` | `string` | no | - |
| `locationId` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `priceBookId` | `string` | no | nullable |
| `externalDealId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `currency` | `string` | no | - |
| `taxCents` | `number` | no | - |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; overrideUnitPriceCents?: null \| number; manua...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.overrideUnitPriceCents` | `number` | no | nullable |
| `lines.manualDiscount` | `{ type: "FIXED" \| "PERCENT"; value: number; reason?: null \| string; }` | no | nullable |
| `lines.manualDiscount.type` | `"FIXED" \| "PERCENT"` | yes | enum: FIXED, PERCENT |
| `lines.manualDiscount.value` | `number` | yes | - |
| `lines.manualDiscount.reason` | `string` | no | nullable |
| `lines.description` | `string` | no | nullable |
| `lines.addonSelections` | `{ addonOptionId?: JsonValue; addonGroupId?: JsonValue; groupCode?: JsonValue; optionCode?: JsonValue; quantity?: JsonValue; customNote?: ...` | no | - |
| `lines.addonSelections.addonOptionId` | `JsonValue` | no | - |
| `lines.addonSelections.addonGroupId` | `JsonValue` | no | - |
| `lines.addonSelections.groupCode` | `JsonValue` | no | - |
| `lines.addonSelections.optionCode` | `JsonValue` | no | - |
| `lines.addonSelections.quantity` | `JsonValue` | no | - |
| `lines.addonSelections.customNote` | `JsonValue` | no | - |

#### Response Type

```ts
({ customer: null | { code: string; companyName: null | string; id: string; name: string; type: "BUSINESS" | "INDIVIDUAL"; }; lines: ({ addons: { id: JsonValue; organizationId: JsonValue; orderLineId: JsonValue; addonGroupId: JsonValue; addonOptionId: JsonValue; groupCode: JsonValue; groupName: JsonValue; optionCode: JsonValue; optionName: JsonValue; quantity: JsonValue; chargeScope: JsonValue; unitPriceDeltaCents: JsonValue; totalPriceDeltaCents: JsonValue; componentItemId: JsonValue; componentPackId: JsonValue; componentBaseQtyPerUnit: JsonValue; scrapBps: JsonValue; operationSequence: Js...
```

#### TypeScript SDK Example

```ts
const result = await sdk.orders.createB2bOrder({
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "externalDealId": "externaldeal_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/orders/b2b" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "externalDealId": "externaldeal_01J9XYZ"
}'
```

## GET /api/v1/orders

### List Orders

- SDK Method: `sdk.orders.listOrders`
- Auth Mode: `organization`
- Required Permissions: `order:[read]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `channel` | `"B2B" \| "PORTAL" \| "POS"` | no | enum: B2B, PORTAL, POS |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | no | enum: CUSTOM, PREORDER, STANDARD |
| `status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | no | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `customerId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; orderNumber: string; channel: "B2B" \| "PORTAL" \| "POS"; orderType: "CUSTOM" \| "PREORDER" \| "STANDA...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.orderNumber` | `string` | yes | - |
| `items.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `items.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `items.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `items.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `items.locationId` | `string` | yes | - |
| `items.customerId` | `string` | yes | nullable |
| `items.customerPurchaseOrderId` | `string` | yes | nullable |
| `items.customerPoNumber` | `string` | yes | nullable |
| `items.priceBookId` | `string` | yes | nullable |
| `items.externalDealId` | `string` | yes | nullable |
| `items.customerSegment` | `string` | yes | nullable |
| `items.promoCodes` | `string[]` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.subtotalCents` | `number` | yes | - |
| `items.discountTotalCents` | `number` | yes | - |
| `items.taxCents` | `number` | yes | - |
| `items.totalCents` | `number` | yes | - |
| `items.paidAmountCents` | `number` | yes | - |
| `items.depositRequiredCents` | `number` | yes | - |
| `items.scheduledTargetAt` | `string` | yes | nullable |
| `items.slotWindowStart` | `string` | yes | nullable |
| `items.slotWindowEnd` | `string` | yes | nullable |
| `items.autoPlanProduction` | `boolean` | yes | - |
| `items.notes` | `string` | yes | nullable |
| `items.metadata` | `JsonValue` | yes | - |
| `items.confirmedAt` | `string` | yes | nullable |
| `items.confirmedByUserId` | `string` | yes | nullable |
| `items.fulfilledAt` | `string` | yes | nullable |
| `items.fulfilledByUserId` | `string` | yes | nullable |
| `items.completedAt` | `string` | yes | nullable |
| `items.cancelledAt` | `string` | yes | nullable |
| `items.cancelReason` | `string` | yes | nullable |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.updatedByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.paymentMethod` | `"CARD" \| "CASH" \| "MPESA"` | yes | enum: CARD, CASH, MPESA |
| `items._count` | `{ invoices: number; lines: number; payments: number; receipts: number; }` | yes | - |
| `items._count.invoices` | `number` | yes | - |
| `items._count.lines` | `number` | yes | - |
| `items._count.payments` | `number` | yes | - |
| `items._count.receipts` | `number` | yes | - |
| `items.customer` | `{ code: string; companyName: null \| string; id: string; name: string; type: "BUSINESS" \| "INDIVIDUAL"; }` | yes | nullable |
| `items.customer.code` | `string` | yes | - |
| `items.customer.companyName` | `string` | yes | nullable |
| `items.customer.id` | `string` | yes | - |
| `items.customer.name` | `string` | yes | - |
| `items.customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `items.fulfillment` | `{ depositRequiredCents: number; depositStatus: "DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"; fulfillmentNumber: string; handoffCon...` | yes | nullable |
| `items.fulfillment.depositRequiredCents` | `number` | yes | - |
| `items.fulfillment.depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `items.fulfillment.fulfillmentNumber` | `string` | yes | - |
| `items.fulfillment.handoffConfirmedAt` | `string` | yes | nullable |
| `items.fulfillment.id` | `string` | yes | - |
| `items.fulfillment.pickupInstructions` | `string` | yes | nullable |
| `items.fulfillment.preparationNotes` | `string` | yes | nullable |
| `items.fulfillment.readyAt` | `string` | yes | nullable |
| `items.fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `items.fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `items.fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `items.lines` | `({ addons: JsonValue[]; } & ({ id: string; organizationId: string; orderId: string; itemId: string; packId: JsonValue; servicePlanId: Jso...` | yes | - |
| `items.location` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `items.location.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `items.paymentTransactions` | `({ amountCents: number; customerPaymentId: null \| string; id: string; provider: "MPESA"; status: "CANCELLED" \| "EXPIRED" \| "FAILED" \| "PE...` | yes | - |
| `items.paymentTransactions.amountCents` | `number` | yes | - |
| `items.paymentTransactions.customerPaymentId` | `string` | yes | nullable |
| `items.paymentTransactions.id` | `string` | yes | - |
| `items.paymentTransactions.provider` | `"MPESA"` | yes | - |
| `items.paymentTransactions.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED" \| "UNMATCHED_C2B"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED, UNMATCHED_C2B |
| `items.payments` | `({ amountAppliedCents: number; id: string; method: "CASH" \| "MPESA"; notes: null \| string; receivedAt: string; reference: null \| string; ...` | yes | - |
| `items.payments.amountAppliedCents` | `number` | yes | - |
| `items.payments.id` | `string` | yes | - |
| `items.payments.method` | `"CASH" \| "MPESA"` | yes | enum: CASH, MPESA |
| `items.payments.notes` | `string` | yes | nullable |
| `items.payments.receivedAt` | `string` | yes | - |
| `items.payments.reference` | `string` | yes | nullable |
| `items.payments.status` | `"COMPLETED" \| "VOIDED"` | yes | enum: COMPLETED, VOIDED |
| `items.productionBatches` | `({ actualOutputQty: number; batchNumber: string; completedAt: null \| string; id: string; orderLineId: null \| string; plannedOutputQty: nu...` | yes | - |
| `items.productionBatches.actualOutputQty` | `number` | yes | - |
| `items.productionBatches.batchNumber` | `string` | yes | - |
| `items.productionBatches.completedAt` | `string` | yes | nullable |
| `items.productionBatches.id` | `string` | yes | - |
| `items.productionBatches.orderLineId` | `string` | yes | nullable |
| `items.productionBatches.plannedOutputQty` | `number` | yes | - |
| `items.productionBatches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.orders.listOrders({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/orders" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/orders/sales-summary

### Get Sales Summary

- SDK Method: `sdk.orders.getSalesSummary`
- Auth Mode: `organization`
- Required Permissions: `order:[read]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `period` | `"30d" \| "7d" \| "today"` | no | enum: 30d, 7d, today |
| `locationId` | `string` | no | - |
| `channel` | `"B2B" \| "PORTAL" \| "POS"` | no | enum: B2B, PORTAL, POS |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `period` | `"30d" \| "7d" \| "today"` | yes | enum: 30d, 7d, today |
| `timezone` | `string` | yes | - |
| `fromAt` | `string` | yes | - |
| `toAt` | `string` | yes | - |
| `currency` | `unknown` | yes | - |
| `totals` | `{ orderCount: number; cancelledOrderCount: number; branchCount: number; activeBranchCount: number; totalSalesCents: number; paidSalesCent...` | yes | - |
| `totals.orderCount` | `number` | yes | - |
| `totals.cancelledOrderCount` | `number` | yes | - |
| `totals.branchCount` | `number` | yes | - |
| `totals.activeBranchCount` | `number` | yes | - |
| `totals.totalSalesCents` | `number` | yes | - |
| `totals.paidSalesCents` | `number` | yes | - |
| `totals.averageOrderCents` | `number` | yes | - |
| `totals.channelSplit` | `{ mpesaCents: number; cashCents: number; cardCents: number; otherCents: number; mpesaOrderCount: number; cashOrderCount: number; cardOrde...` | yes | - |
| `totals.channelSplit.mpesaCents` | `number` | yes | - |
| `totals.channelSplit.cashCents` | `number` | yes | - |
| `totals.channelSplit.cardCents` | `number` | yes | - |
| `totals.channelSplit.otherCents` | `number` | yes | - |
| `totals.channelSplit.mpesaOrderCount` | `number` | yes | - |
| `totals.channelSplit.cashOrderCount` | `number` | yes | - |
| `totals.channelSplit.cardOrderCount` | `number` | yes | - |
| `branches` | `({ locationId: string; locationCode: string; locationName: string; locationType: string; status: string; currency: string; orderCount: nu...` | yes | - |
| `branches.locationId` | `string` | yes | - |
| `branches.locationCode` | `string` | yes | - |
| `branches.locationName` | `string` | yes | - |
| `branches.locationType` | `string` | yes | - |
| `branches.status` | `string` | yes | - |
| `branches.currency` | `string` | yes | - |
| `branches.orderCount` | `number` | yes | - |
| `branches.cancelledOrderCount` | `number` | yes | - |
| `branches.totalSalesCents` | `number` | yes | - |
| `branches.paidSalesCents` | `number` | yes | - |
| `branches.averageOrderCents` | `number` | yes | - |
| `branches.channelSplit` | `{ mpesaCents: number; cashCents: number; cardCents: number; otherCents: number; mpesaOrderCount: number; cashOrderCount: number; cardOrde...` | yes | - |
| `branches.channelSplit.mpesaCents` | `number` | yes | - |
| `branches.channelSplit.cashCents` | `number` | yes | - |
| `branches.channelSplit.cardCents` | `number` | yes | - |
| `branches.channelSplit.otherCents` | `number` | yes | - |
| `branches.channelSplit.mpesaOrderCount` | `number` | yes | - |
| `branches.channelSplit.cashOrderCount` | `number` | yes | - |
| `branches.channelSplit.cardOrderCount` | `number` | yes | - |
| `branches.lastOrderAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.orders.getSalesSummary({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/orders/sales-summary" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/orders/:orderId

### Get Order

- SDK Method: `sdk.orders.getOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[read]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Response Type

```ts
({ customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.orders.getOrder("orderId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/orders/{orderId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/orders/:orderId

### Update Draft B2b Order

- SDK Method: `sdk.orders.updateDraftB2bOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[update]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `customerId` | `string` | no | - |
| `priceBookId` | `string` | no | nullable |
| `externalDealId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `currency` | `string` | no | - |
| `taxCents` | `number` | no | - |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; overrideUnitPriceCents?: null \| number; manua...` | no | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.overrideUnitPriceCents` | `number` | no | nullable |
| `lines.manualDiscount` | `{ type: JsonValue; value: number; reason?: JsonValue; }` | no | nullable |
| `lines.manualDiscount.type` | `JsonValue` | yes | - |
| `lines.manualDiscount.value` | `number` | yes | - |
| `lines.manualDiscount.reason` | `JsonValue` | no | - |
| `lines.description` | `string` | no | nullable |
| `lines.addonSelections` | `{ addonOptionId?: JsonValue; addonGroupId?: JsonValue; groupCode?: JsonValue; optionCode?: JsonValue; quantity?: JsonValue; customNote?: ...` | no | - |
| `lines.addonSelections.addonOptionId` | `JsonValue` | no | - |
| `lines.addonSelections.addonGroupId` | `JsonValue` | no | - |
| `lines.addonSelections.groupCode` | `JsonValue` | no | - |
| `lines.addonSelections.optionCode` | `JsonValue` | no | - |
| `lines.addonSelections.quantity` | `JsonValue` | no | - |
| `lines.addonSelections.customNote` | `JsonValue` | no | - |

#### Response Type

```ts
({ customer: null | { code: string; companyName: null | string; id: string; name: string; type: "BUSINESS" | "INDIVIDUAL"; }; lines: ({ addons: { id: JsonValue; organizationId: JsonValue; orderLineId: JsonValue; addonGroupId: JsonValue; addonOptionId: JsonValue; groupCode: JsonValue; groupName: JsonValue; optionCode: JsonValue; optionName: JsonValue; quantity: JsonValue; chargeScope: JsonValue; unitPriceDeltaCents: JsonValue; totalPriceDeltaCents: JsonValue; componentItemId: JsonValue; componentPackId: JsonValue; componentBaseQtyPerUnit: JsonValue; scrapBps: JsonValue; operationSequence: Js...
```

#### TypeScript SDK Example

```ts
const result = await sdk.orders.updateDraftB2bOrder("orderId", {
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "externalDealId": "externaldeal_01J9XYZ",
  "promoCodes": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/orders/{orderId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "priceBookId": "pricebook_01J9XYZ",
  "externalDealId": "externaldeal_01J9XYZ",
  "promoCodes": [
    "string"
  ]
}'
```

## POST /api/v1/orders/:orderId/confirm

### Confirm B2b Order

- SDK Method: `sdk.orders.confirmB2bOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[confirm]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `issueInvoice` | `boolean` | no | - |
| `invoiceDueAt` | `string` | no | nullable |
| `invoiceNotes` | `string` | no | nullable |

#### Response Type

```ts
({ customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.orders.confirmB2bOrder("orderId", {
  "issueInvoice": true,
  "invoiceDueAt": "2026-12-31T00:00:00.000Z",
  "invoiceNotes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/orders/{orderId}/confirm" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "issueInvoice": true,
  "invoiceDueAt": "2026-12-31T00:00:00.000Z",
  "invoiceNotes": "string"
}'
```

## POST /api/v1/orders/:orderId/fulfill

### Fulfill B2b Order

- SDK Method: `sdk.orders.fulfillB2bOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[fulfill]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `lines` | `{ orderLineId: string; quantity: number; }[]` | no | - |
| `lines.orderLineId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.orders.fulfillB2bOrder("orderId", {
  "lines": [
    {
      "orderLineId": "orderline_01J9XYZ",
      "quantity": 10
    }
  ],
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/orders/{orderId}/fulfill" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "lines": [
    {
      "orderLineId": "orderline_01J9XYZ",
      "quantity": 10
    }
  ],
  "notes": "string"
}'
```

## POST /api/v1/orders/:orderId/cancel

### Cancel B2b Order

- SDK Method: `sdk.orders.cancelB2bOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[cancel]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Type

```ts
({ customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.orders.cancelB2bOrder("orderId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/orders/{orderId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/orders/:orderId/invoices

### Create Invoice From Order

- SDK Method: `sdk.orders.createInvoiceFromOrder`
- Auth Mode: `organization`
- Required Permissions: `invoice:[create]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `invoiceNumber` | `string` | no | - |
| `status` | `"DRAFT" \| "ISSUED"` | no | enum: DRAFT, ISSUED |
| `taxCents` | `number` | no | - |
| `dueAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `invoiceNumber` | `string` | yes | - |
| `orderId` | `string` | yes | nullable |
| `customerPurchaseOrderId` | `string` | yes | nullable |
| `customerPoNumber` | `string` | yes | nullable |
| `customerId` | `string` | yes | nullable |
| `status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `currency` | `string` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `discountTotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `paidAmountCents` | `number` | yes | - |
| `issuedAt` | `string` | yes | nullable |
| `dueAt` | `string` | yes | nullable |
| `paidAt` | `string` | yes | nullable |
| `voidedAt` | `string` | yes | nullable |
| `voidReason` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `customerSnapshot` | `JsonValue` | yes | - |
| `organizationSnapshot` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `balanceDueCents` | `number` | yes | - |
| `kraFiscal` | `{ status: "FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"; provider: null \| stri...` | yes | nullable |
| `kraFiscal.status` | `"FAILED_PERMANENT" \| "FAILED_RETRYABLE" \| "FISCALIZED" \| "PENDING" \| "QUEUED" \| "SKIPPED" \| "SUBMITTING"` | yes | enum: FAILED_PERMANENT, FAILED_RETRYABLE, FISCALIZED, PENDING, QUEUED, SKIPPED, SUBMITTING |
| `kraFiscal.provider` | `string` | yes | nullable |
| `kraFiscal.environment` | `string` | yes | nullable |
| `kraFiscal.cuInvoiceNumber` | `string` | yes | nullable |
| `kraFiscal.sdcId` | `string` | yes | nullable |
| `kraFiscal.mrcNo` | `string` | yes | nullable |
| `kraFiscal.internalData` | `string` | yes | nullable |
| `kraFiscal.receiptSignature` | `string` | yes | nullable |
| `kraFiscal.qrCodePayload` | `string` | yes | nullable |
| `kraFiscal.verificationUrl` | `string` | yes | nullable |
| `kraFiscal.originalCuInvoiceNo` | `string` | yes | nullable |
| `kraFiscal.fiscalizedAt` | `string` | yes | nullable |
| `kraFiscal.submissionId` | `string` | yes | nullable |
| `kraFiscal.lastErrorMessage` | `string` | yes | nullable |
| `customer` | `{ id: string; organizationId: string; code: string; type: "BUSINESS" \| "INDIVIDUAL"; status: "ACTIVE" \| "ARCHIVED" \| "INACTIVE"; name: st...` | yes | nullable |
| `customer.id` | `string` | yes | - |
| `customer.organizationId` | `string` | yes | - |
| `customer.code` | `string` | yes | - |
| `customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `customer.status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `customer.name` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.email` | `string` | yes | nullable |
| `customer.phone` | `string` | yes | nullable |
| `customer.taxId` | `string` | yes | nullable |
| `customer.customerSegment` | `string` | yes | nullable |
| `customer.currency` | `string` | yes | - |
| `customer.paymentTermsDays` | `number` | yes | - |
| `customer.creditLimitCents` | `number` | yes | nullable |
| `customer.creditHold` | `boolean` | yes | - |
| `customer.billingAddressLine1` | `string` | yes | nullable |
| `customer.billingAddressLine2` | `string` | yes | nullable |
| `customer.billingCity` | `string` | yes | nullable |
| `customer.billingState` | `string` | yes | nullable |
| `customer.billingPostalCode` | `string` | yes | nullable |
| `customer.billingCountry` | `string` | yes | nullable |
| `customer.shippingAddressLine1` | `string` | yes | nullable |
| `customer.shippingAddressLine2` | `string` | yes | nullable |
| `customer.shippingCity` | `string` | yes | nullable |
| `customer.shippingState` | `string` | yes | nullable |
| `customer.shippingPostalCode` | `string` | yes | nullable |
| `customer.shippingCountry` | `string` | yes | nullable |
| `customer.crmProvider` | `"CUSTOMERMATES"` | yes | nullable |
| `customer.externalContactId` | `string` | yes | nullable |
| `customer.externalCompanyId` | `string` | yes | nullable |
| `customer.externalAccountId` | `string` | yes | nullable |
| `customer.crmLastSyncedAt` | `string` | yes | nullable |
| `customer.notes` | `string` | yes | nullable |
| `customer.metadata` | `JsonValue` | yes | - |
| `customer.createdByUserId` | `string` | yes | nullable |
| `customer.updatedByUserId` | `string` | yes | nullable |
| `customer.archivedAt` | `string` | yes | nullable |
| `customer.archivedByUserId` | `string` | yes | nullable |
| `customer.createdAt` | `string` | yes | - |
| `customer.updatedAt` | `string` | yes | - |
| `lines` | `({ id: string; organizationId: string; salesInvoiceId: string; orderLineId: null \| string; itemId: null \| string; sku: null \| string; des...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.organizationId` | `string` | yes | - |
| `lines.salesInvoiceId` | `string` | yes | - |
| `lines.orderLineId` | `string` | yes | nullable |
| `lines.itemId` | `string` | yes | nullable |
| `lines.sku` | `string` | yes | nullable |
| `lines.description` | `string` | yes | - |
| `lines.unitOfMeasure` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.unitPriceCents` | `number` | yes | - |
| `lines.discountCents` | `number` | yes | - |
| `lines.lineTotalCents` | `number` | yes | - |
| `lines.createdAt` | `string` | yes | - |
| `order` | `{ channel: "B2B" \| "PORTAL" \| "POS"; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFIL...` | yes | nullable |
| `order.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |

#### TypeScript SDK Example

```ts
const result = await sdk.orders.createInvoiceFromOrder("orderId", {
  "invoiceNumber": "string",
  "status": "DRAFT",
  "taxCents": 25000,
  "dueAt": "2026-12-31T00:00:00.000Z",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/orders/{orderId}/invoices" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "invoiceNumber": "string",
  "status": "DRAFT",
  "taxCents": 25000,
  "dueAt": "2026-12-31T00:00:00.000Z",
  "notes": "string"
}'
```

## POST /api/v1/orders/:orderId/payments/mpesa/stk-push

### Initiate Order Mpesa Stk Push

- SDK Method: `sdk.orders.initiateOrderMpesaStkPush`
- Auth Mode: `organization`
- Required Permissions: `payment:[record]`
- Controller: `OrdersController` (`apps/api/src/orders/orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `phoneNumber` | `string` | yes | - |
| `amountCents` | `number` | no | - |
| `accountReference` | `string` | no | nullable |
| `transactionDesc` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `transaction` | `{ id: string; organizationId: string; transactionNumber: string; provider: "MPESA"; flow: "C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"; status...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.transactionNumber` | `string` | yes | - |
| `transaction.provider` | `"MPESA"` | yes | - |
| `transaction.flow` | `"C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"` | yes | enum: C2B_PAYBILL, C2B_TILL, STK_PUSH |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED" \| "UNMATCHED_C2B"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED, UNMATCHED_C2B |
| `transaction.targetType` | `"FULFILLMENT" \| "ORDER" \| "POS_ORDER" \| "SALES_INVOICE" \| "UNMATCHED"` | yes | enum: FULFILLMENT, ORDER, POS_ORDER, SALES_INVOICE, UNMATCHED |
| `transaction.orderId` | `string` | yes | nullable |
| `transaction.salesInvoiceId` | `string` | yes | nullable |
| `transaction.fulfillmentId` | `string` | yes | nullable |
| `transaction.customerId` | `string` | yes | nullable |
| `transaction.customerPaymentId` | `string` | yes | nullable |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.businessShortCode` | `string` | yes | - |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.transactionDesc` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.payerName` | `string` | yes | nullable |
| `transaction.callbackMetadata` | `JsonValue` | yes | - |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.reconciledByUserId` | `string` | yes | nullable |
| `transaction.reconciledAt` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.initiatedAt` | `string` | yes | - |
| `transaction.completedAt` | `string` | yes | nullable |
| `transaction.expiresAt` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `stkResponse` | `{ merchantRequestId: string; checkoutRequestId: string; responseCode: string; responseDescription: string; customerMessage: string; simul...` | yes | - |
| `stkResponse.merchantRequestId` | `string` | yes | - |
| `stkResponse.checkoutRequestId` | `string` | yes | - |
| `stkResponse.responseCode` | `string` | yes | - |
| `stkResponse.responseDescription` | `string` | yes | - |
| `stkResponse.customerMessage` | `string` | yes | - |
| `stkResponse.simulated` | `boolean` | yes | - |
| `simulatorTxToken` | `string` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orders.initiateOrderMpesaStkPush("orderId", {
  "phoneNumber": "254712345678",
  "amountCents": 25000,
  "accountReference": "string",
  "transactionDesc": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/orders/{orderId}/payments/mpesa/stk-push" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "phoneNumber": "254712345678",
  "amountCents": 25000,
  "accountReference": "string",
  "transactionDesc": "string"
}'
```
