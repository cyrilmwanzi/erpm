# Sales Invoices API Reference

> Scace REST API namespace `sdk.invoices` (Sales & Commerce) — 9 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.invoices`
- HTML URL: https://docs.scace.io/api/invoices
- Markdown URL: https://docs.scace.io/api/invoices.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/invoices` | `sdk.invoices.createStandaloneInvoice` | organization |
| GET | `/api/v1/invoices` | `sdk.invoices.listInvoices` | organization |
| GET | `/api/v1/invoices/:invoiceId` | `sdk.invoices.getInvoice` | organization |
| GET | `/api/v1/invoices/:invoiceId/html` | `sdk.invoices.getInvoiceHtml` | organization |
| GET | `/api/v1/invoices/:invoiceId/pdf` | `sdk.invoices.getInvoicePdf` | organization |
| POST | `/api/v1/invoices/:invoiceId/issue` | `sdk.invoices.issueInvoice` | organization |
| POST | `/api/v1/invoices/:invoiceId/payments` | `sdk.invoices.recordCashPayment` | organization |
| POST | `/api/v1/invoices/:invoiceId/payments/mpesa/stk-push` | `sdk.invoices.initiateInvoiceMpesaStkPush` | organization |
| POST | `/api/v1/invoices/:invoiceId/void` | `sdk.invoices.voidInvoice` | organization |

## POST /api/v1/invoices

### Create Standalone Invoice

- SDK Method: `sdk.invoices.createStandaloneInvoice`
- Auth Mode: `organization`
- Required Permissions: `invoice:[create]`
- Controller: `InvoicesController` (`apps/api/src/orders/invoices.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `customerId` | `string` | yes | - |
| `invoiceNumber` | `string` | no | - |
| `status` | `"DRAFT" \| "ISSUED"` | no | enum: DRAFT, ISSUED |
| `currency` | `string` | no | - |
| `paymentTermsDays` | `number` | no | - |
| `customerPoNumber` | `string` | no | nullable |
| `dueAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `taxCents` | `number` | no | - |
| `lines` | `({ itemId: string; quantity: number; unitPriceCents?: number; discountCents?: number; description?: null \| string; unitOfMeasure?: null \|...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.unitPriceCents` | `number` | no | - |
| `lines.discountCents` | `number` | no | - |
| `lines.description` | `string` | no | nullable |
| `lines.unitOfMeasure` | `string` | no | nullable |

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

#### TypeScript SDK Example

```ts
const result = await sdk.invoices.createStandaloneInvoice({
  "customerId": "customer_01J9XYZ",
  "invoiceNumber": "string",
  "status": "DRAFT",
  "currency": "KES",
  "paymentTermsDays": 7
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/invoices" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "customerId": "customer_01J9XYZ",
  "invoiceNumber": "string",
  "status": "DRAFT",
  "currency": "KES",
  "paymentTermsDays": 7
}'
```

## GET /api/v1/invoices

### List Invoices

- SDK Method: `sdk.invoices.listInvoices`
- Auth Mode: `organization`
- Required Permissions: `invoice:[read]`
- Controller: `InvoicesController` (`apps/api/src/orders/invoices.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | no | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `orderId` | `string` | no | - |
| `customerId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; invoiceNumber: string; orderId: null \| string; customerPurchaseOrderId: null \| string; customerPoN...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.invoiceNumber` | `string` | yes | - |
| `items.orderId` | `string` | yes | nullable |
| `items.customerPurchaseOrderId` | `string` | yes | nullable |
| `items.customerPoNumber` | `string` | yes | nullable |
| `items.customerId` | `string` | yes | nullable |
| `items.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `items.currency` | `string` | yes | - |
| `items.paymentTermsDays` | `number` | yes | - |
| `items.subtotalCents` | `number` | yes | - |
| `items.discountTotalCents` | `number` | yes | - |
| `items.taxCents` | `number` | yes | - |
| `items.totalCents` | `number` | yes | - |
| `items.paidAmountCents` | `number` | yes | - |
| `items.issuedAt` | `string` | yes | nullable |
| `items.dueAt` | `string` | yes | nullable |
| `items.paidAt` | `string` | yes | nullable |
| `items.voidedAt` | `string` | yes | nullable |
| `items.voidReason` | `string` | yes | nullable |
| `items.notes` | `string` | yes | nullable |
| `items.customerSnapshot` | `JsonValue` | yes | - |
| `items.organizationSnapshot` | `JsonValue` | yes | - |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.updatedByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.balanceDueCents` | `number` | yes | - |
| `items._count` | `{ lines: number; payments: number; }` | yes | - |
| `items._count.lines` | `number` | yes | - |
| `items._count.payments` | `number` | yes | - |
| `items.customer` | `{ code: string; companyName: null \| string; id: string; name: string; type: "BUSINESS" \| "INDIVIDUAL"; }` | yes | nullable |
| `items.customer.code` | `string` | yes | - |
| `items.customer.companyName` | `string` | yes | nullable |
| `items.customer.id` | `string` | yes | - |
| `items.customer.name` | `string` | yes | - |
| `items.customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `items.order` | `{ channel: "B2B" \| "PORTAL" \| "POS"; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFIL...` | yes | nullable |
| `items.order.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `items.order.id` | `string` | yes | - |
| `items.order.orderNumber` | `string` | yes | - |
| `items.order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.invoices.listInvoices({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/invoices" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/invoices/:invoiceId

### Get Invoice

- SDK Method: `sdk.invoices.getInvoice`
- Auth Mode: `organization`
- Required Permissions: `invoice:[read]`
- Controller: `InvoicesController` (`apps/api/src/orders/invoices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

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
| `payments` | `(({ receipt: null \| { id: string; organizationId: string; receiptNumber: string; paymentId: string; orderId: JsonValue; salesInvoiceId: J...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.invoices.getInvoice("invoiceId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/invoices/{invoiceId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/invoices/:invoiceId/html

### Get Invoice Html

- SDK Method: `sdk.invoices.getInvoiceHtml`
- Auth Mode: `organization`
- Required Permissions: `invoice:[read]`
- Controller: `InvoicesController` (`apps/api/src/orders/invoices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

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
const result = await sdk.invoices.getInvoiceHtml("invoiceId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/invoices/{invoiceId}/html" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/invoices/:invoiceId/pdf

### Get Invoice Pdf

- SDK Method: `sdk.invoices.getInvoicePdf`
- Auth Mode: `organization`
- Required Permissions: `invoice:[read]`
- Controller: `InvoicesController` (`apps/api/src/orders/invoices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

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
const result = await sdk.invoices.getInvoicePdf("invoiceId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/invoices/{invoiceId}/pdf" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/invoices/:invoiceId/issue

### Issue Invoice

- SDK Method: `sdk.invoices.issueInvoice`
- Auth Mode: `organization`
- Required Permissions: `invoice:[issue]`
- Controller: `InvoicesController` (`apps/api/src/orders/invoices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `dueAt` | `string` | no | nullable |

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
const result = await sdk.invoices.issueInvoice("invoiceId", {
  "dueAt": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/invoices/{invoiceId}/issue" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "dueAt": "2026-12-31T00:00:00.000Z"
}'
```

## POST /api/v1/invoices/:invoiceId/payments

### Record Cash Payment

- SDK Method: `sdk.invoices.recordCashPayment`
- Auth Mode: `organization`
- Required Permissions: `payment:[record]`
- Controller: `InvoicesController` (`apps/api/src/orders/invoices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `method` | `"CASH"` | no | - |
| `amountCents` | `number` | no | - |
| `cashTenderedCents` | `number` | no | - |
| `reference` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `invoice` | `{ id: string; organizationId: string; invoiceNumber: string; orderId: null \| string; customerPurchaseOrderId: null \| string; customerPoNu...` | yes | - |
| `invoice.id` | `string` | yes | - |
| `invoice.organizationId` | `string` | yes | - |
| `invoice.invoiceNumber` | `string` | yes | - |
| `invoice.orderId` | `string` | yes | nullable |
| `invoice.customerPurchaseOrderId` | `string` | yes | nullable |
| `invoice.customerPoNumber` | `string` | yes | nullable |
| `invoice.customerId` | `string` | yes | nullable |
| `invoice.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `invoice.currency` | `string` | yes | - |
| `invoice.paymentTermsDays` | `number` | yes | - |
| `invoice.subtotalCents` | `number` | yes | - |
| `invoice.discountTotalCents` | `number` | yes | - |
| `invoice.taxCents` | `number` | yes | - |
| `invoice.totalCents` | `number` | yes | - |
| `invoice.paidAmountCents` | `number` | yes | - |
| `invoice.issuedAt` | `string` | yes | nullable |
| `invoice.dueAt` | `string` | yes | nullable |
| `invoice.paidAt` | `string` | yes | nullable |
| `invoice.voidedAt` | `string` | yes | nullable |
| `invoice.voidReason` | `string` | yes | nullable |
| `invoice.notes` | `string` | yes | nullable |
| `invoice.customerSnapshot` | `JsonValue` | yes | - |
| `invoice.organizationSnapshot` | `JsonValue` | yes | - |
| `invoice.createdByUserId` | `string` | yes | nullable |
| `invoice.updatedByUserId` | `string` | yes | nullable |
| `invoice.createdAt` | `string` | yes | - |
| `invoice.updatedAt` | `string` | yes | - |
| `invoice.balanceDueCents` | `number` | yes | - |
| `invoice.customer` | `{ id: string; organizationId: string; code: string; type: "BUSINESS" \| "INDIVIDUAL"; status: "ACTIVE" \| "ARCHIVED" \| "INACTIVE"; name: st...` | yes | nullable |
| `invoice.customer.id` | `string` | yes | - |
| `invoice.customer.organizationId` | `string` | yes | - |
| `invoice.customer.code` | `string` | yes | - |
| `invoice.customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `invoice.customer.status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `invoice.customer.name` | `string` | yes | - |
| `invoice.customer.companyName` | `string` | yes | nullable |
| `invoice.customer.email` | `string` | yes | nullable |
| `invoice.customer.phone` | `string` | yes | nullable |
| `invoice.customer.taxId` | `string` | yes | nullable |
| `invoice.customer.customerSegment` | `string` | yes | nullable |
| `invoice.customer.currency` | `string` | yes | - |
| `invoice.customer.paymentTermsDays` | `number` | yes | - |
| `invoice.customer.creditLimitCents` | `number` | yes | nullable |
| `invoice.customer.creditHold` | `boolean` | yes | - |
| `invoice.customer.billingAddressLine1` | `string` | yes | nullable |
| `invoice.customer.billingAddressLine2` | `string` | yes | nullable |
| `invoice.customer.billingCity` | `string` | yes | nullable |
| `invoice.customer.billingState` | `string` | yes | nullable |
| `invoice.customer.billingPostalCode` | `string` | yes | nullable |
| `invoice.customer.billingCountry` | `string` | yes | nullable |
| `invoice.customer.shippingAddressLine1` | `string` | yes | nullable |
| `invoice.customer.shippingAddressLine2` | `string` | yes | nullable |
| `invoice.customer.shippingCity` | `string` | yes | nullable |
| `invoice.customer.shippingState` | `string` | yes | nullable |
| `invoice.customer.shippingPostalCode` | `string` | yes | nullable |
| `invoice.customer.shippingCountry` | `string` | yes | nullable |
| `invoice.customer.crmProvider` | `"CUSTOMERMATES"` | yes | nullable |
| `invoice.customer.externalContactId` | `string` | yes | nullable |
| `invoice.customer.externalCompanyId` | `string` | yes | nullable |
| `invoice.customer.externalAccountId` | `string` | yes | nullable |
| `invoice.customer.crmLastSyncedAt` | `string` | yes | nullable |
| `invoice.customer.notes` | `string` | yes | nullable |
| `invoice.customer.metadata` | `JsonValue` | yes | - |
| `invoice.customer.createdByUserId` | `string` | yes | nullable |
| `invoice.customer.updatedByUserId` | `string` | yes | nullable |
| `invoice.customer.archivedAt` | `string` | yes | nullable |
| `invoice.customer.archivedByUserId` | `string` | yes | nullable |
| `invoice.customer.createdAt` | `string` | yes | - |
| `invoice.customer.updatedAt` | `string` | yes | - |
| `invoice.lines` | `({ id: string; organizationId: string; salesInvoiceId: string; orderLineId: null \| string; itemId: null \| string; sku: null \| string; des...` | yes | - |
| `invoice.lines.id` | `string` | yes | - |
| `invoice.lines.organizationId` | `string` | yes | - |
| `invoice.lines.salesInvoiceId` | `string` | yes | - |
| `invoice.lines.orderLineId` | `string` | yes | nullable |
| `invoice.lines.itemId` | `string` | yes | nullable |
| `invoice.lines.sku` | `string` | yes | nullable |
| `invoice.lines.description` | `string` | yes | - |
| `invoice.lines.unitOfMeasure` | `string` | yes | - |
| `invoice.lines.quantity` | `number` | yes | - |
| `invoice.lines.unitPriceCents` | `number` | yes | - |
| `invoice.lines.discountCents` | `number` | yes | - |
| `invoice.lines.lineTotalCents` | `number` | yes | - |
| `invoice.lines.createdAt` | `string` | yes | - |
| `invoice.order` | `{ channel: "B2B" \| "PORTAL" \| "POS"; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFIL...` | yes | nullable |
| `invoice.order.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `invoice.order.id` | `string` | yes | - |
| `invoice.order.orderNumber` | `string` | yes | - |
| `invoice.order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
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
const result = await sdk.invoices.recordCashPayment("invoiceId", {
  "method": "CASH",
  "amountCents": 25000,
  "cashTenderedCents": 25000,
  "reference": "string",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/invoices/{invoiceId}/payments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "method": "CASH",
  "amountCents": 25000,
  "cashTenderedCents": 25000,
  "reference": "string",
  "notes": "string"
}'
```

## POST /api/v1/invoices/:invoiceId/payments/mpesa/stk-push

### Initiate Invoice Mpesa Stk Push

- SDK Method: `sdk.invoices.initiateInvoiceMpesaStkPush`
- Auth Mode: `organization`
- Required Permissions: `payment:[record]`
- Controller: `InvoicesController` (`apps/api/src/orders/invoices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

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
const result = await sdk.invoices.initiateInvoiceMpesaStkPush("invoiceId", {
  "phoneNumber": "254712345678",
  "amountCents": 25000,
  "accountReference": "string",
  "transactionDesc": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/invoices/{invoiceId}/payments/mpesa/stk-push" \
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

## POST /api/v1/invoices/:invoiceId/void

### Void Invoice

- SDK Method: `sdk.invoices.voidInvoice`
- Auth Mode: `organization`
- Required Permissions: `invoice:[void]`
- Controller: `InvoicesController` (`apps/api/src/orders/invoices.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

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
const result = await sdk.invoices.voidInvoice("invoiceId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/invoices/{invoiceId}/void" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```
