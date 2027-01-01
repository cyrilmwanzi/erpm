# Customer Po API Reference

> Scace REST API namespace `sdk.customerPo` (API Reference) — 7 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.customerPo`
- HTML URL: https://docs.scace.io/api/customerPo
- Markdown URL: https://docs.scace.io/api/customerPo.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/customer-pos` | `sdk.customerPo.createCustomerPo` | organization |
| GET | `/api/v1/customer-pos` | `sdk.customerPo.listCustomerPos` | organization |
| GET | `/api/v1/customer-pos/:poId` | `sdk.customerPo.getCustomerPo` | organization |
| POST | `/api/v1/customer-pos/:poId/confirm` | `sdk.customerPo.confirmCustomerPo` | organization |
| POST | `/api/v1/customer-pos/:poId/cancel` | `sdk.customerPo.cancelCustomerPo` | organization |
| POST | `/api/v1/customer-pos/:poId/convert-to-order` | `sdk.customerPo.convertToOrder` | organization |
| POST | `/api/v1/customer-pos/:poId/convert-to-invoice` | `sdk.customerPo.convertToInvoice` | organization |

## POST /api/v1/customer-pos

### Create Customer Po

- SDK Method: `sdk.customerPo.createCustomerPo`
- Auth Mode: `organization`
- Required Permissions: `customerPo:[create]`
- Controller: `CustomerPoController` (`apps/api/src/orders/customer-pos.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `poNumber` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `internalRef` | `string` | no | - |
| `currency` | `string` | no | - |
| `paymentTermsDays` | `number` | no | - |
| `issueDate` | `string` | no | nullable |
| `expiryDate` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `taxCents` | `number` | no | - |
| `lines` | `{ itemId: string; quantity: number; unitPriceCents?: number; discountCents?: number; description?: string; unitOfMeasure?: string; }[]` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.unitPriceCents` | `number` | no | - |
| `lines.discountCents` | `number` | no | - |
| `lines.description` | `string` | no | - |
| `lines.unitOfMeasure` | `string` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ customer: { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressLine1: n...
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPo.createCustomerPo({
  "poNumber": "string",
  "customerId": "customer_01J9XYZ",
  "internalRef": "string",
  "currency": "KES",
  "paymentTermsDays": 7
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-pos" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "poNumber": "string",
  "customerId": "customer_01J9XYZ",
  "internalRef": "string",
  "currency": "KES",
  "paymentTermsDays": 7
}'
```

## GET /api/v1/customer-pos

### List Customer Pos

- SDK Method: `sdk.customerPo.listCustomerPos`
- Auth Mode: `organization`
- Required Permissions: `customerPo:[read]`
- Controller: `CustomerPoController` (`apps/api/src/orders/customer-pos.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "INVOICED" \| "PARTIALLY_INVOICED" \| "RECEIVED" \| "REJECTED"` | no | enum: CANCELLED, COMPLETED, CONFIRMED, INVOICED, PARTIALLY_INVOICED, RECEIVED, REJECTED |
| `customerId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ _count: { invoices: number; lines: number; orders: number; }; customer: { code: string; companyName: null \| string; creditHold: boole...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPo.listCustomerPos({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-pos" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/customer-pos/:poId

### Get Customer Po

- SDK Method: `sdk.customerPo.getCustomerPo`
- Auth Mode: `organization`
- Required Permissions: `customerPo:[read]`
- Controller: `CustomerPoController` (`apps/api/src/orders/customer-pos.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Response Type

```ts
({ customer: { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressLine1: n...
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPo.getCustomerPo("poId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-pos/{poId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/customer-pos/:poId/confirm

### Confirm Customer Po

- SDK Method: `sdk.customerPo.confirmCustomerPo`
- Auth Mode: `organization`
- Required Permissions: `customerPo:[confirm]`
- Controller: `CustomerPoController` (`apps/api/src/orders/customer-pos.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `allowOverrideCredit` | `boolean` | no | - |

#### Response Type

```ts
({ customer: { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressLine1: n...
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPo.confirmCustomerPo("poId", {
  "allowOverrideCredit": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-pos/{poId}/confirm" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "allowOverrideCredit": true
}'
```

## POST /api/v1/customer-pos/:poId/cancel

### Cancel Customer Po

- SDK Method: `sdk.customerPo.cancelCustomerPo`
- Auth Mode: `organization`
- Required Permissions: `customerPo:[cancel]`
- Controller: `CustomerPoController` (`apps/api/src/orders/customer-pos.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Type

```ts
({ customer: { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressLine1: n...
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPo.cancelCustomerPo("poId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-pos/{poId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/customer-pos/:poId/convert-to-order

### Convert To Order

- SDK Method: `sdk.customerPo.convertToOrder`
- Auth Mode: `organization`
- Required Permissions: `customerPo:[confirm], order:[create]`
- Controller: `CustomerPoController` (`apps/api/src/orders/customer-pos.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | yes | - |
| `orderNumber` | `string` | no | - |
| `notes` | `string` | no | - |

#### Response Type

```ts
({ customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPostalCode: null | string; billingCountry: null | string; shippingAddressL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPo.convertToOrder("poId", {
  "locationId": "location_01J9XYZ",
  "orderNumber": "string",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-pos/{poId}/convert-to-order" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "orderNumber": "string",
  "notes": "string"
}'
```

## POST /api/v1/customer-pos/:poId/convert-to-invoice

### Convert To Invoice

- SDK Method: `sdk.customerPo.convertToInvoice`
- Auth Mode: `organization`
- Required Permissions: `customerPo:[confirm], invoice:[create]`
- Controller: `CustomerPoController` (`apps/api/src/orders/customer-pos.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `invoiceNumber` | `string` | no | - |
| `dueAt` | `string` | no | nullable |
| `notes` | `string` | no | - |
| `status` | `"DRAFT" \| "ISSUED"` | no | enum: DRAFT, ISSUED |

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
| `customerPurchaseOrder` | `{ id: string; organizationId: string; internalRef: string; poNumber: string; customerId: string; status: "CANCELLED" \| "COMPLETED" \| "CON...` | yes | nullable |
| `customerPurchaseOrder.id` | `string` | yes | - |
| `customerPurchaseOrder.organizationId` | `string` | yes | - |
| `customerPurchaseOrder.internalRef` | `string` | yes | - |
| `customerPurchaseOrder.poNumber` | `string` | yes | - |
| `customerPurchaseOrder.customerId` | `string` | yes | - |
| `customerPurchaseOrder.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "INVOICED" \| "PARTIALLY_INVOICED" \| "RECEIVED" \| "REJECTED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, INVOICED, PARTIALLY_INVOICED, RECEIVED, REJECTED |
| `customerPurchaseOrder.currency` | `string` | yes | - |
| `customerPurchaseOrder.paymentTermsDays` | `number` | yes | - |
| `customerPurchaseOrder.subtotalCents` | `number` | yes | - |
| `customerPurchaseOrder.discountTotalCents` | `number` | yes | - |
| `customerPurchaseOrder.taxCents` | `number` | yes | - |
| `customerPurchaseOrder.totalCents` | `number` | yes | - |
| `customerPurchaseOrder.invoicedAmountCents` | `number` | yes | - |
| `customerPurchaseOrder.issueDate` | `string` | yes | - |
| `customerPurchaseOrder.effectiveDate` | `string` | yes | nullable |
| `customerPurchaseOrder.expiryDate` | `string` | yes | nullable |
| `customerPurchaseOrder.billingAddress` | `JsonValue` | yes | - |
| `customerPurchaseOrder.shippingAddress` | `JsonValue` | yes | - |
| `customerPurchaseOrder.notes` | `string` | yes | nullable |
| `customerPurchaseOrder.documentUrl` | `string` | yes | nullable |
| `customerPurchaseOrder.storageKey` | `string` | yes | nullable |
| `customerPurchaseOrder.metadata` | `JsonValue` | yes | - |
| `customerPurchaseOrder.confirmedAt` | `string` | yes | nullable |
| `customerPurchaseOrder.confirmedByUserId` | `string` | yes | nullable |
| `customerPurchaseOrder.cancelledAt` | `string` | yes | nullable |
| `customerPurchaseOrder.cancelledByUserId` | `string` | yes | nullable |
| `customerPurchaseOrder.cancelReason` | `string` | yes | nullable |
| `customerPurchaseOrder.createdByUserId` | `string` | yes | nullable |
| `customerPurchaseOrder.updatedByUserId` | `string` | yes | nullable |
| `customerPurchaseOrder.createdAt` | `string` | yes | - |
| `customerPurchaseOrder.updatedAt` | `string` | yes | - |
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
const result = await sdk.customerPo.convertToInvoice("poId", {
  "invoiceNumber": "string",
  "dueAt": "2026-12-31T00:00:00.000Z",
  "notes": "string",
  "status": "DRAFT"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-pos/{poId}/convert-to-invoice" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "invoiceNumber": "string",
  "dueAt": "2026-12-31T00:00:00.000Z",
  "notes": "string",
  "status": "DRAFT"
}'
```
