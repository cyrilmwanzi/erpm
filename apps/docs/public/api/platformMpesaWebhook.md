# Platform Mpesa Webhook API Reference

> Scace REST API namespace `sdk.platformMpesaWebhook` (API Reference) — 1 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.platformMpesaWebhook`
- HTML URL: https://docs.scace.io/api/platformMpesaWebhook
- Markdown URL: https://docs.scace.io/api/platformMpesaWebhook.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/webhooks/platform-daraja/:platformToken/stk/:txToken` | `sdk.platformMpesaWebhook.handleStkCallback` | public |

## POST /api/v1/webhooks/platform-daraja/:platformToken/stk/:txToken

### Handle Stk Callback

- SDK Method: `sdk.platformMpesaWebhook.handleStkCallback`
- Auth Mode: `public`
- Controller: `PlatformMpesaWebhookController` (`apps/api/src/billing/platform-mpesa-webhook.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `platformToken` | `string` |
| `txToken` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `Body` | `{ stkCallback: { MerchantRequestID: string; CheckoutRequestID: string; ResultCode: number; ResultDesc: string; CallbackMetadata?: { Item?...` | yes | - |
| `Body.stkCallback` | `{ MerchantRequestID: string; CheckoutRequestID: string; ResultCode: number; ResultDesc: string; CallbackMetadata?: { Item?: JsonValue[]; ...` | yes | - |
| `Body.stkCallback.MerchantRequestID` | `string` | yes | - |
| `Body.stkCallback.CheckoutRequestID` | `string` | yes | - |
| `Body.stkCallback.ResultCode` | `number` | yes | - |
| `Body.stkCallback.ResultDesc` | `string` | yes | - |
| `Body.stkCallback.CallbackMetadata` | `{ Item?: JsonValue[]; }` | no | - |
| `Body.stkCallback.CallbackMetadata.Item` | `JsonValue[]` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `idempotentReplay` | `boolean` | yes | - |
| `transaction` | `{ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; stat...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.referenceNumber` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.invoiceId` | `string` | yes | - |
| `transaction.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.processedAt` | `string` | yes | nullable |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.notes` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `} \| { idempotentReplay` | `boolean` | yes | - |
| `transaction` | `{ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; stat...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.referenceNumber` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.invoiceId` | `string` | yes | - |
| `transaction.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.processedAt` | `string` | yes | nullable |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.notes` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `invoice` | `({ plan: { id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: bool...` | yes | - |
| `subscription` | `({ plan: { id: string; code: string; name: string; description: JsonValue; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean;...` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.platformMpesaWebhook.handleStkCallback("platformToken", "txToken", {
  "Body": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/webhooks/platform-daraja/{platformToken}/stk/{txToken}" \
  -H "Content-Type: application/json" \
  -d '{
  "Body": "string"
}'
```
