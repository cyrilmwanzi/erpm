# Mpesa Webhook API Reference

> Scace REST API namespace `sdk.mpesaWebhook` (API Reference) — 3 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.mpesaWebhook`
- HTML URL: https://docs.scace.io/api/mpesaWebhook
- Markdown URL: https://docs.scace.io/api/mpesaWebhook.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/webhooks/daraja/o/:orgToken/stk/:txToken` | `sdk.mpesaWebhook.handleStkCallback` | public |
| POST | `/api/v1/webhooks/daraja/o/:orgToken/c2b/validate` | `sdk.mpesaWebhook.handleC2bValidation` | public |
| POST | `/api/v1/webhooks/daraja/o/:orgToken/c2b/confirm` | `sdk.mpesaWebhook.handleC2bConfirmation` | public |

## POST /api/v1/webhooks/daraja/o/:orgToken/stk/:txToken

### Handle Stk Callback

- SDK Method: `sdk.mpesaWebhook.handleStkCallback`
- Auth Mode: `public`
- Controller: `MpesaWebhookController` (`apps/api/src/payments/mpesa-webhook.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orgToken` | `string` |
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
| `ResultCode` | `number` | yes | - |
| `ResultDesc` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesaWebhook.handleStkCallback("orgToken", "txToken", {
  "Body": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/webhooks/daraja/o/{orgToken}/stk/{txToken}" \
  -H "Content-Type: application/json" \
  -d '{
  "Body": "string"
}'
```

## POST /api/v1/webhooks/daraja/o/:orgToken/c2b/validate

### Handle C2b Validation

- SDK Method: `sdk.mpesaWebhook.handleC2bValidation`
- Auth Mode: `public`
- Controller: `MpesaWebhookController` (`apps/api/src/payments/mpesa-webhook.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orgToken` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `TransactionType` | `string` | no | - |
| `TransID` | `string` | yes | - |
| `TransTime` | `string` | no | - |
| `TransAmount` | `string \| number` | yes | - |
| `BusinessShortCode` | `string` | yes | - |
| `BillRefNumber` | `string` | no | - |
| `InvoiceNumber` | `string` | no | - |
| `OrgAccountBalance` | `string \| number` | no | - |
| `ThirdPartyTransID` | `string` | no | - |
| `MSISDN` | `string` | no | - |
| `FirstName` | `string` | no | - |
| `MiddleName` | `string` | no | - |
| `LastName` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ResultCode` | `string` | yes | - |
| `ResultDesc` | `string` | yes | - |
| `} \| { ResultCode` | `number` | yes | - |
| `ResultDesc` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesaWebhook.handleC2bValidation("orgToken", {
  "TransactionType": "string",
  "TransID": "trans_01J9XYZ",
  "TransTime": "string",
  "TransAmount": "string",
  "BusinessShortCode": "174379"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/webhooks/daraja/o/{orgToken}/c2b/validate" \
  -H "Content-Type: application/json" \
  -d '{
  "TransactionType": "string",
  "TransID": "trans_01J9XYZ",
  "TransTime": "string",
  "TransAmount": "string",
  "BusinessShortCode": "174379"
}'
```

## POST /api/v1/webhooks/daraja/o/:orgToken/c2b/confirm

### Handle C2b Confirmation

- SDK Method: `sdk.mpesaWebhook.handleC2bConfirmation`
- Auth Mode: `public`
- Controller: `MpesaWebhookController` (`apps/api/src/payments/mpesa-webhook.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orgToken` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `TransactionType` | `string` | no | - |
| `TransID` | `string` | yes | - |
| `TransTime` | `string` | no | - |
| `TransAmount` | `string \| number` | yes | - |
| `BusinessShortCode` | `string` | yes | - |
| `BillRefNumber` | `string` | no | - |
| `InvoiceNumber` | `string` | no | - |
| `OrgAccountBalance` | `string \| number` | no | - |
| `ThirdPartyTransID` | `string` | no | - |
| `MSISDN` | `string` | no | - |
| `FirstName` | `string` | no | - |
| `MiddleName` | `string` | no | - |
| `LastName` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ResultCode` | `number` | yes | - |
| `ResultDesc` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mpesaWebhook.handleC2bConfirmation("orgToken", {
  "TransactionType": "string",
  "TransID": "trans_01J9XYZ",
  "TransTime": "string",
  "TransAmount": "string",
  "BusinessShortCode": "174379"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/webhooks/daraja/o/{orgToken}/c2b/confirm" \
  -H "Content-Type: application/json" \
  -d '{
  "TransactionType": "string",
  "TransID": "trans_01J9XYZ",
  "TransTime": "string",
  "TransAmount": "string",
  "BusinessShortCode": "174379"
}'
```
