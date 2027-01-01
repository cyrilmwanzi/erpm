# Mpesa API Reference

> Scace REST API namespace `sdk.mpesa` (API Reference) — 11 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.mpesa`
- HTML URL: https://docs.scace.io/api/mpesa
- Markdown URL: https://docs.scace.io/api/mpesa.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/payments/mpesa/config` | `sdk.mpesa.getConfig` | organization |
| PUT | `/api/v1/payments/mpesa/config` | `sdk.mpesa.upsertConfig` | organization |
| POST | `/api/v1/payments/mpesa/config/rotate-token` | `sdk.mpesa.rotateCallbackToken` | organization |
| POST | `/api/v1/payments/mpesa/config/test` | `sdk.mpesa.testConnection` | organization |
| POST | `/api/v1/payments/mpesa/config/register-c2b` | `sdk.mpesa.registerC2bUrls` | organization |
| GET | `/api/v1/payments/mpesa/transactions` | `sdk.mpesa.listTransactions` | organization |
| GET | `/api/v1/payments/mpesa/transactions/:transactionId` | `sdk.mpesa.getTransaction` | organization |
| POST | `/api/v1/payments/mpesa/transactions/:transactionId/query-status` | `sdk.mpesa.queryStatus` | organization |
| POST | `/api/v1/payments/mpesa/transactions/:transactionId/reconcile` | `sdk.mpesa.reconcileUnmatchedC2b` | organization |
| POST | `/api/v1/payments/mpesa/simulator/stk-callback` | `sdk.mpesa.simulateStkCallback` | organization |
| POST | `/api/v1/payments/mpesa/simulator/c2b` | `sdk.mpesa.simulateC2b` | organization |

## GET /api/v1/payments/mpesa/config

### Get Config

- SDK Method: `sdk.mpesa.getConfig`
- Auth Mode: `organization`
- Required Permissions: `payment:[configure]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `shortcodeType` | `"PAYBILL" \| "TILL"` | yes | enum: PAYBILL, TILL |
| `businessShortCode` | `string` | yes | - |
| `partyB` | `string` | yes | nullable |
| `hasConsumerKey` | `boolean` | yes | - |
| `maskedConsumerKey` | `string` | yes | nullable |
| `hasConsumerSecret` | `boolean` | yes | - |
| `maskedConsumerSecret` | `string` | yes | nullable |
| `hasPasskey` | `boolean` | yes | - |
| `maskedPasskey` | `string` | yes | nullable |
| `callbackIpAllowlist` | `string[]` | yes | - |
| `c2bResponseType` | `"CANCELLED" \| "COMPLETED"` | yes | enum: CANCELLED, COMPLETED |
| `c2bValidateReference` | `boolean` | yes | - |
| `accountReferencePrefix` | `string` | yes | nullable |
| `transactionDescTemplate` | `string` | yes | nullable |
| `callbackUrls` | `{ stkCallbackTemplate: string; c2bValidationUrl: string; c2bConfirmationUrl: string; }` | yes | - |
| `callbackUrls.stkCallbackTemplate` | `string` | yes | - |
| `callbackUrls.c2bValidationUrl` | `string` | yes | - |
| `callbackUrls.c2bConfirmationUrl` | `string` | yes | - |
| `c2bRegisteredAt` | `string` | yes | nullable |
| `lastTestedAt` | `string` | yes | nullable |
| `lastTestStatus` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.getConfig();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/payments/mpesa/config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/payments/mpesa/config

### Upsert Config

- SDK Method: `sdk.mpesa.upsertConfig`
- Auth Mode: `organization`
- Required Permissions: `payment:[configure]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isEnabled` | `boolean` | no | - |
| `environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | no | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `shortcodeType` | `"PAYBILL" \| "TILL"` | no | enum: PAYBILL, TILL |
| `businessShortCode` | `string` | yes | - |
| `partyB` | `string` | no | nullable |
| `consumerKey` | `string` | no | nullable |
| `consumerSecret` | `string` | no | nullable |
| `passkey` | `string` | no | nullable |
| `callbackIpAllowlist` | `string[]` | no | - |
| `c2bResponseType` | `"CANCELLED" \| "COMPLETED"` | no | enum: CANCELLED, COMPLETED |
| `c2bValidateReference` | `boolean` | no | - |
| `accountReferencePrefix` | `string` | no | nullable |
| `transactionDescTemplate` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `shortcodeType` | `"PAYBILL" \| "TILL"` | yes | enum: PAYBILL, TILL |
| `businessShortCode` | `string` | yes | - |
| `partyB` | `string` | yes | nullable |
| `hasConsumerKey` | `boolean` | yes | - |
| `maskedConsumerKey` | `string` | yes | nullable |
| `hasConsumerSecret` | `boolean` | yes | - |
| `maskedConsumerSecret` | `string` | yes | nullable |
| `hasPasskey` | `boolean` | yes | - |
| `maskedPasskey` | `string` | yes | nullable |
| `callbackIpAllowlist` | `string[]` | yes | - |
| `c2bResponseType` | `"CANCELLED" \| "COMPLETED"` | yes | enum: CANCELLED, COMPLETED |
| `c2bValidateReference` | `boolean` | yes | - |
| `accountReferencePrefix` | `string` | yes | nullable |
| `transactionDescTemplate` | `string` | yes | nullable |
| `callbackUrls` | `{ stkCallbackTemplate: string; c2bValidationUrl: string; c2bConfirmationUrl: string; }` | yes | - |
| `callbackUrls.stkCallbackTemplate` | `string` | yes | - |
| `callbackUrls.c2bValidationUrl` | `string` | yes | - |
| `callbackUrls.c2bConfirmationUrl` | `string` | yes | - |
| `c2bRegisteredAt` | `string` | yes | nullable |
| `lastTestedAt` | `string` | yes | nullable |
| `lastTestStatus` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.upsertConfig({
  "isEnabled": true,
  "environment": "LOCAL_SIMULATOR",
  "shortcodeType": "PAYBILL",
  "businessShortCode": "174379",
  "partyB": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/payments/mpesa/config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "isEnabled": true,
  "environment": "LOCAL_SIMULATOR",
  "shortcodeType": "PAYBILL",
  "businessShortCode": "174379",
  "partyB": "string"
}'
```

## POST /api/v1/payments/mpesa/config/rotate-token

### Rotate Callback Token

- SDK Method: `sdk.mpesa.rotateCallbackToken`
- Auth Mode: `organization`
- Required Permissions: `payment:[configure]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `shortcodeType` | `"PAYBILL" \| "TILL"` | yes | enum: PAYBILL, TILL |
| `businessShortCode` | `string` | yes | - |
| `partyB` | `string` | yes | nullable |
| `hasConsumerKey` | `boolean` | yes | - |
| `maskedConsumerKey` | `string` | yes | nullable |
| `hasConsumerSecret` | `boolean` | yes | - |
| `maskedConsumerSecret` | `string` | yes | nullable |
| `hasPasskey` | `boolean` | yes | - |
| `maskedPasskey` | `string` | yes | nullable |
| `callbackIpAllowlist` | `string[]` | yes | - |
| `c2bResponseType` | `"CANCELLED" \| "COMPLETED"` | yes | enum: CANCELLED, COMPLETED |
| `c2bValidateReference` | `boolean` | yes | - |
| `accountReferencePrefix` | `string` | yes | nullable |
| `transactionDescTemplate` | `string` | yes | nullable |
| `callbackUrls` | `{ stkCallbackTemplate: string; c2bValidationUrl: string; c2bConfirmationUrl: string; }` | yes | - |
| `callbackUrls.stkCallbackTemplate` | `string` | yes | - |
| `callbackUrls.c2bValidationUrl` | `string` | yes | - |
| `callbackUrls.c2bConfirmationUrl` | `string` | yes | - |
| `c2bRegisteredAt` | `string` | yes | nullable |
| `lastTestedAt` | `string` | yes | nullable |
| `lastTestStatus` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.rotateCallbackToken();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/payments/mpesa/config/rotate-token" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/payments/mpesa/config/test

### Test Connection

- SDK Method: `sdk.mpesa.testConnection`
- Auth Mode: `organization`
- Required Permissions: `payment:[configure]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `status` | `string` | yes | - |
| `simulated` | `boolean` | yes | - |
| `testedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.testConnection();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/payments/mpesa/config/test" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/payments/mpesa/config/register-c2b

### Register C2b Urls

- SDK Method: `sdk.mpesa.registerC2bUrls`
- Auth Mode: `organization`
- Required Permissions: `payment:[configure]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `businessShortCode` | `string` | yes | - |
| `validationUrl` | `string` | yes | - |
| `confirmationUrl` | `string` | yes | - |
| `registeredAt` | `string` | yes | - |
| `darajaResponse` | `{ originatorCoversationID?: string; responseCode: string; responseDescription: string; simulated: boolean; }` | yes | - |
| `darajaResponse.originatorCoversationID` | `string` | no | - |
| `darajaResponse.responseCode` | `string` | yes | - |
| `darajaResponse.responseDescription` | `string` | yes | - |
| `darajaResponse.simulated` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.registerC2bUrls();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/payments/mpesa/config/register-c2b" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/payments/mpesa/transactions

### List Transactions

- SDK Method: `sdk.mpesa.listTransactions`
- Auth Mode: `organization`
- Required Permissions: `payment:[read]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED" \| "UNMATCHED_C2B"` | no | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED, UNMATCHED_C2B |
| `flow` | `"C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"` | no | enum: C2B_PAYBILL, C2B_TILL, STK_PUSH |
| `targetType` | `"FULFILLMENT" \| "ORDER" \| "POS_ORDER" \| "SALES_INVOICE" \| "UNMATCHED"` | no | enum: FULFILLMENT, ORDER, POS_ORDER, SALES_INVOICE, UNMATCHED |
| `orderId` | `string` | no | - |
| `salesInvoiceId` | `string` | no | - |
| `fulfillmentId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; transactionNumber: string; provider: "MPESA"; flow: "C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"; statu...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.transactionNumber` | `string` | yes | - |
| `items.provider` | `"MPESA"` | yes | - |
| `items.flow` | `"C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"` | yes | enum: C2B_PAYBILL, C2B_TILL, STK_PUSH |
| `items.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED" \| "UNMATCHED_C2B"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED, UNMATCHED_C2B |
| `items.targetType` | `"FULFILLMENT" \| "ORDER" \| "POS_ORDER" \| "SALES_INVOICE" \| "UNMATCHED"` | yes | enum: FULFILLMENT, ORDER, POS_ORDER, SALES_INVOICE, UNMATCHED |
| `items.orderId` | `string` | yes | nullable |
| `items.salesInvoiceId` | `string` | yes | nullable |
| `items.fulfillmentId` | `string` | yes | nullable |
| `items.customerId` | `string` | yes | nullable |
| `items.customerPaymentId` | `string` | yes | nullable |
| `items.currency` | `string` | yes | - |
| `items.amountCents` | `number` | yes | - |
| `items.phoneNumber` | `string` | yes | nullable |
| `items.businessShortCode` | `string` | yes | - |
| `items.accountReference` | `string` | yes | nullable |
| `items.transactionDesc` | `string` | yes | nullable |
| `items.merchantRequestId` | `string` | yes | nullable |
| `items.checkoutRequestId` | `string` | yes | nullable |
| `items.mpesaReceiptNumber` | `string` | yes | nullable |
| `items.resultCode` | `string` | yes | nullable |
| `items.resultDesc` | `string` | yes | nullable |
| `items.payerName` | `string` | yes | nullable |
| `items.callbackMetadata` | `JsonValue` | yes | - |
| `items.rawCallbackPayload` | `JsonValue` | yes | - |
| `items.reconciledByUserId` | `string` | yes | nullable |
| `items.reconciledAt` | `string` | yes | nullable |
| `items.initiatedByUserId` | `string` | yes | nullable |
| `items.initiatedAt` | `string` | yes | - |
| `items.completedAt` | `string` | yes | nullable |
| `items.expiresAt` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.customer` | `{ code: string; id: string; name: string; phone: null \| string; }` | yes | nullable |
| `items.customer.code` | `string` | yes | - |
| `items.customer.id` | `string` | yes | - |
| `items.customer.name` | `string` | yes | - |
| `items.customer.phone` | `string` | yes | nullable |
| `items.customerPayment` | `{ amountAppliedCents: number; id: string; paymentNumber: string; receipt: null \| { id: JsonValue; receiptNumber: JsonValue; }; }` | yes | nullable |
| `items.customerPayment.amountAppliedCents` | `number` | yes | - |
| `items.customerPayment.id` | `string` | yes | - |
| `items.customerPayment.paymentNumber` | `string` | yes | - |
| `items.customerPayment.receipt` | `{ id: JsonValue; receiptNumber: JsonValue; }` | yes | nullable |
| `items.customerPayment.receipt.id` | `JsonValue` | yes | - |
| `items.customerPayment.receipt.receiptNumber` | `JsonValue` | yes | - |
| `items.fulfillment` | `{ fulfillmentNumber: string; id: string; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"; }` | yes | nullable |
| `items.fulfillment.fulfillmentNumber` | `string` | yes | - |
| `items.fulfillment.id` | `string` | yes | - |
| `items.fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `items.order` | `{ channel: "B2B" \| "PORTAL" \| "POS"; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFIL...` | yes | nullable |
| `items.order.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `items.order.id` | `string` | yes | - |
| `items.order.orderNumber` | `string` | yes | - |
| `items.order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `items.salesInvoice` | `{ id: string; invoiceNumber: string; status: "DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"; }` | yes | nullable |
| `items.salesInvoice.id` | `string` | yes | - |
| `items.salesInvoice.invoiceNumber` | `string` | yes | - |
| `items.salesInvoice.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.listTransactions({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/payments/mpesa/transactions" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/payments/mpesa/transactions/:transactionId

### Get Transaction

- SDK Method: `sdk.mpesa.getTransaction`
- Auth Mode: `organization`
- Required Permissions: `payment:[read]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transactionId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `transactionNumber` | `string` | yes | - |
| `provider` | `"MPESA"` | yes | - |
| `flow` | `"C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"` | yes | enum: C2B_PAYBILL, C2B_TILL, STK_PUSH |
| `status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED" \| "UNMATCHED_C2B"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED, UNMATCHED_C2B |
| `targetType` | `"FULFILLMENT" \| "ORDER" \| "POS_ORDER" \| "SALES_INVOICE" \| "UNMATCHED"` | yes | enum: FULFILLMENT, ORDER, POS_ORDER, SALES_INVOICE, UNMATCHED |
| `orderId` | `string` | yes | nullable |
| `salesInvoiceId` | `string` | yes | nullable |
| `fulfillmentId` | `string` | yes | nullable |
| `customerId` | `string` | yes | nullable |
| `customerPaymentId` | `string` | yes | nullable |
| `currency` | `string` | yes | - |
| `amountCents` | `number` | yes | - |
| `phoneNumber` | `string` | yes | nullable |
| `businessShortCode` | `string` | yes | - |
| `accountReference` | `string` | yes | nullable |
| `transactionDesc` | `string` | yes | nullable |
| `merchantRequestId` | `string` | yes | nullable |
| `checkoutRequestId` | `string` | yes | nullable |
| `mpesaReceiptNumber` | `string` | yes | nullable |
| `resultCode` | `string` | yes | nullable |
| `resultDesc` | `string` | yes | nullable |
| `payerName` | `string` | yes | nullable |
| `callbackMetadata` | `JsonValue` | yes | - |
| `rawCallbackPayload` | `JsonValue` | yes | - |
| `reconciledByUserId` | `string` | yes | nullable |
| `reconciledAt` | `string` | yes | nullable |
| `initiatedByUserId` | `string` | yes | nullable |
| `initiatedAt` | `string` | yes | - |
| `completedAt` | `string` | yes | nullable |
| `expiresAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `customer` | `{ code: string; id: string; name: string; phone: null \| string; }` | yes | nullable |
| `customer.code` | `string` | yes | - |
| `customer.id` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.phone` | `string` | yes | nullable |
| `customerPayment` | `({ receipt: null \| { id: string; organizationId: string; receiptNumber: string; paymentId: string; orderId: JsonValue; salesInvoiceId: Js...` | yes | nullable |
| `fulfillment` | `{ fulfillmentNumber: string; id: string; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"; }` | yes | nullable |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `order` | `{ channel: "B2B" \| "PORTAL" \| "POS"; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFIL...` | yes | nullable |
| `order.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `salesInvoice` | `{ id: string; invoiceNumber: string; status: "DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"; }` | yes | nullable |
| `salesInvoice.id` | `string` | yes | - |
| `salesInvoice.invoiceNumber` | `string` | yes | - |
| `salesInvoice.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.getTransaction("transactionId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/payments/mpesa/transactions/{transactionId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/payments/mpesa/transactions/:transactionId/query-status

### Query Status

- SDK Method: `sdk.mpesa.queryStatus`
- Auth Mode: `organization`
- Required Permissions: `payment:[reconcile]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transactionId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `string` | yes | - |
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
| `payment` | `undefined` | no | - |
| `receipt` | `undefined` | no | - |
| `queryResponse` | `undefined` | no | - |
| `} \| { status` | `string` | yes | - |
| `queryResponse` | `{ responseCode: string; responseDescription: string; merchantRequestId: string; checkoutRequestId: string; resultCode: string; resultDesc...` | yes | - |
| `queryResponse.responseCode` | `string` | yes | - |
| `queryResponse.responseDescription` | `string` | yes | - |
| `queryResponse.merchantRequestId` | `string` | yes | - |
| `queryResponse.checkoutRequestId` | `string` | yes | - |
| `queryResponse.resultCode` | `string` | yes | - |
| `queryResponse.resultDesc` | `string` | yes | - |
| `queryResponse.simulated` | `boolean` | yes | - |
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
| `payment` | `{ id: string; organizationId: string; paymentNumber: string; orderId: null \| string; salesInvoiceId: null \| string; customerId: null \| st...` | yes | nullable |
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
| `receipt` | `{ id: string; organizationId: string; receiptNumber: string; paymentId: string; orderId: null \| string; salesInvoiceId: null \| string; cu...` | yes | nullable |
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
| `} \| { payment` | `undefined` | no | - |
| `receipt` | `undefined` | no | - |
| `status` | `string` | yes | - |
| `queryResponse` | `{ responseCode: string; responseDescription: string; merchantRequestId: string; checkoutRequestId: string; resultCode: string; resultDesc...` | yes | - |
| `queryResponse.responseCode` | `string` | yes | - |
| `queryResponse.responseDescription` | `string` | yes | - |
| `queryResponse.merchantRequestId` | `string` | yes | - |
| `queryResponse.checkoutRequestId` | `string` | yes | - |
| `queryResponse.resultCode` | `string` | yes | - |
| `queryResponse.resultDesc` | `string` | yes | - |
| `queryResponse.simulated` | `boolean` | yes | - |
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

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.queryStatus("transactionId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/payments/mpesa/transactions/{transactionId}/query-status" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/payments/mpesa/transactions/:transactionId/reconcile

### Reconcile Unmatched C2b

- SDK Method: `sdk.mpesa.reconcileUnmatchedC2b`
- Auth Mode: `organization`
- Required Permissions: `payment:[reconcile]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transactionId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `targetType` | `"FULFILLMENT" \| "ORDER" \| "SALES_INVOICE"` | yes | enum: FULFILLMENT, ORDER, SALES_INVOICE |
| `targetId` | `string` | yes | - |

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
| `payment` | `{ id: string; organizationId: string; paymentNumber: string; orderId: null \| string; salesInvoiceId: null \| string; customerId: null \| st...` | yes | nullable |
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
| `receipt` | `{ id: string; organizationId: string; receiptNumber: string; paymentId: string; orderId: null \| string; salesInvoiceId: null \| string; cu...` | yes | nullable |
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

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.reconcileUnmatchedC2b("transactionId", {
  "targetType": "FULFILLMENT",
  "targetId": "target_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/payments/mpesa/transactions/{transactionId}/reconcile" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "targetType": "FULFILLMENT",
  "targetId": "target_01J9XYZ"
}'
```

## POST /api/v1/payments/mpesa/simulator/stk-callback

### Simulate Stk Callback

- SDK Method: `sdk.mpesa.simulateStkCallback`
- Auth Mode: `organization`
- Required Permissions: `payment:[record]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `transactionId` | `string` | yes | - |
| `outcome` | `"CANCELLED" \| "FAILED" \| "SUCCESS" \| "TIMEOUT"` | no | enum: CANCELLED, FAILED, SUCCESS, TIMEOUT |
| `mpesaReceiptNumber` | `string` | no | - |
| `resultDesc` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ack` | `{ ResultCode: number; ResultDesc: string; }` | yes | - |
| `ack.ResultCode` | `number` | yes | - |
| `ack.ResultDesc` | `string` | yes | - |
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
| `transaction.customer` | `{ code: string; id: string; name: string; phone: null \| string; }` | yes | nullable |
| `transaction.customer.code` | `string` | yes | - |
| `transaction.customer.id` | `string` | yes | - |
| `transaction.customer.name` | `string` | yes | - |
| `transaction.customer.phone` | `string` | yes | nullable |
| `transaction.customerPayment` | `({ receipt: null \| { id: JsonValue; organizationId: JsonValue; receiptNumber: JsonValue; paymentId: JsonValue; orderId: JsonValue; salesI...` | yes | nullable |
| `transaction.fulfillment` | `{ fulfillmentNumber: string; id: string; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"; }` | yes | nullable |
| `transaction.fulfillment.fulfillmentNumber` | `string` | yes | - |
| `transaction.fulfillment.id` | `string` | yes | - |
| `transaction.fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `transaction.order` | `{ channel: "B2B" \| "PORTAL" \| "POS"; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFIL...` | yes | nullable |
| `transaction.order.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `transaction.order.id` | `string` | yes | - |
| `transaction.order.orderNumber` | `string` | yes | - |
| `transaction.order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `transaction.salesInvoice` | `{ id: string; invoiceNumber: string; status: "DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"; }` | yes | nullable |
| `transaction.salesInvoice.id` | `string` | yes | - |
| `transaction.salesInvoice.invoiceNumber` | `string` | yes | - |
| `transaction.salesInvoice.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.simulateStkCallback({
  "transactionId": "transaction_01J9XYZ",
  "outcome": "CANCELLED",
  "mpesaReceiptNumber": "string",
  "resultDesc": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/payments/mpesa/simulator/stk-callback" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "transactionId": "transaction_01J9XYZ",
  "outcome": "CANCELLED",
  "mpesaReceiptNumber": "string",
  "resultDesc": "string"
}'
```

## POST /api/v1/payments/mpesa/simulator/c2b

### Simulate C2b

- SDK Method: `sdk.mpesa.simulateC2b`
- Auth Mode: `organization`
- Required Permissions: `payment:[record]`
- Billing Feature: `mpesa`
- Controller: `MpesaController` (`apps/api/src/payments/mpesa.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `action` | `"CONFIRM" \| "VALIDATE" \| "VALIDATE_AND_CONFIRM"` | no | enum: CONFIRM, VALIDATE, VALIDATE_AND_CONFIRM |
| `transId` | `string` | no | - |
| `amountCents` | `number` | yes | - |
| `billRefNumber` | `string` | yes | - |
| `phoneNumber` | `string` | yes | - |
| `firstName` | `string` | no | - |
| `lastName` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `validationResult` | `{ ResultCode: string; ResultDesc: string; } \| { ResultCode: number; ResultDesc: string; }` | yes | - |
| `validationResult.ResultCode` | `string` | yes | - |
| `validationResult.ResultDesc` | `string` | yes | - |
| `validationResult.} \| { ResultCode` | `number` | yes | - |
| `validationResult.ResultDesc` | `string` | yes | - |
| `confirmationResult` | `null` | yes | nullable |
| `transId` | `undefined` | no | - |
| `} \| { validationResult` | `{ ResultCode: string; ResultDesc: string; } \| { ResultCode: number; ResultDesc: string; }` | yes | nullable |
| `} \| { validationResult.ResultCode` | `string` | yes | - |
| `} \| { validationResult.ResultDesc` | `string` | yes | - |
| `} \| { validationResult.} \| { ResultCode` | `number` | yes | - |
| `} \| { validationResult.ResultDesc` | `string` | yes | - |
| `confirmationResult` | `{ ResultCode: number; ResultDesc: string; }` | yes | nullable |
| `confirmationResult.ResultCode` | `number` | yes | - |
| `confirmationResult.ResultDesc` | `string` | yes | - |
| `transId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesa.simulateC2b({
  "action": "CONFIRM",
  "transId": "trans_01J9XYZ",
  "amountCents": 25000,
  "billRefNumber": "string",
  "phoneNumber": "254712345678"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/payments/mpesa/simulator/c2b" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "action": "CONFIRM",
  "transId": "trans_01J9XYZ",
  "amountCents": 25000,
  "billRefNumber": "string",
  "phoneNumber": "254712345678"
}'
```
