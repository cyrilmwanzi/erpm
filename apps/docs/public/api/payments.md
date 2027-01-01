# Payments & M-Pesa API Reference

> Scace REST API namespace `sdk.payments` (Billing & Payments) — 2 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.payments`
- HTML URL: https://docs.scace.io/api/payments
- Markdown URL: https://docs.scace.io/api/payments.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/payments` | `sdk.payments.listPayments` | organization |
| GET | `/api/v1/payments/:paymentId` | `sdk.payments.getPayment` | organization |

## GET /api/v1/payments

### List Payments

- SDK Method: `sdk.payments.listPayments`
- Auth Mode: `organization`
- Required Permissions: `payment:[read]`
- Controller: `ReceiptsController` (`apps/api/src/orders/receipts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderId` | `string` | no | - |
| `salesInvoiceId` | `string` | no | - |
| `customerId` | `string` | no | - |
| `status` | `"COMPLETED" \| "VOIDED"` | no | enum: COMPLETED, VOIDED |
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
const result = await sdk.payments.listPayments({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/payments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/payments/:paymentId

### Get Payment

- SDK Method: `sdk.payments.getPayment`
- Auth Mode: `organization`
- Required Permissions: `payment:[read]`
- Controller: `ReceiptsController` (`apps/api/src/orders/receipts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `paymentId` | `string` |

#### Response Type

```ts
({ customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.payments.getPayment("paymentId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/payments/{paymentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
