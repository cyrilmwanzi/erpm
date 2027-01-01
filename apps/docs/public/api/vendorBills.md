# Vendor Bills API Reference

> Scace REST API namespace `sdk.vendorBills` (Supply Chain & Production) — 7 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.vendorBills`
- HTML URL: https://docs.scace.io/api/vendorBills
- Markdown URL: https://docs.scace.io/api/vendorBills.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/vendor-bills` | `sdk.vendorBills.createVendorBill` | organization |
| POST | `/api/v1/vendor-bills/from-delivery/:deliveryId` | `sdk.vendorBills.createVendorBillFromDelivery` | organization |
| GET | `/api/v1/vendor-bills` | `sdk.vendorBills.listVendorBills` | organization |
| GET | `/api/v1/vendor-bills/:billId` | `sdk.vendorBills.getVendorBill` | organization |
| POST | `/api/v1/vendor-bills/:billId/post` | `sdk.vendorBills.postVendorBill` | organization |
| POST | `/api/v1/vendor-bills/:billId/payments` | `sdk.vendorBills.recordPayment` | organization |
| POST | `/api/v1/vendor-bills/:billId/void` | `sdk.vendorBills.voidVendorBill` | organization |

## POST /api/v1/vendor-bills

### Create Vendor Bill

- SDK Method: `sdk.vendorBills.createVendorBill`
- Auth Mode: `organization`
- Required Permissions: `vendorBill:[create]`
- Controller: `VendorBillsController` (`apps/api/src/procurement/vendor-bills.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `billNumber` | `string` | yes | - |
| `supplierId` | `string` | yes | - |
| `purchaseOrderId` | `string` | no | nullable |
| `goodsReceiptId` | `string` | no | nullable |
| `status` | `"DRAFT" \| "OPEN"` | no | enum: DRAFT, OPEN |
| `currency` | `string` | no | - |
| `taxCents` | `number` | no | - |
| `issuedAt` | `string` | no | - |
| `dueAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId?: null \| string; goodsReceiptLineId?: null \| string; description: string; quantity: number; baseQty?: number; unitCostCents: nu...` | yes | - |
| `lines.itemId` | `string` | no | nullable |
| `lines.goodsReceiptLineId` | `string` | no | nullable |
| `lines.description` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.baseQty` | `number` | no | - |
| `lines.unitCostCents` | `number` | yes | - |

#### Response Type

```ts
({ lines: ({ id: string; organizationId: string; vendorBillId: string; itemId: null | string; goodsReceiptLineId: null | string; description: string; quantity: number; baseQty: number; unitCostCents: number; lineTotalCents: number; createdAt: string; })[]; supplier: { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; billNumber: string; supplierId: string; purchaseOrderId: null | string; goodsReceiptId: null | string; status: "DRAFT" | "OPEN" | "PAID" | "PARTIALLY_PAID" | "VOID"; currency: string; subtotalCents: number; taxCents: number; totalCents: numb...
```

#### TypeScript SDK Example

```ts
const result = await sdk.vendorBills.createVendorBill({
  "billNumber": "string",
  "supplierId": "supplier_01J9XYZ",
  "purchaseOrderId": "purchaseorder_01J9XYZ",
  "goodsReceiptId": "goodsreceipt_01J9XYZ",
  "status": "DRAFT"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/vendor-bills" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "billNumber": "string",
  "supplierId": "supplier_01J9XYZ",
  "purchaseOrderId": "purchaseorder_01J9XYZ",
  "goodsReceiptId": "goodsreceipt_01J9XYZ",
  "status": "DRAFT"
}'
```

## POST /api/v1/vendor-bills/from-delivery/:deliveryId

### Create Vendor Bill From Delivery

- SDK Method: `sdk.vendorBills.createVendorBillFromDelivery`
- Auth Mode: `organization`
- Required Permissions: `vendorBill:[create]`
- Controller: `VendorBillsController` (`apps/api/src/procurement/vendor-bills.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deliveryId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `billNumber` | `string` | yes | - |
| `status` | `"DRAFT" \| "OPEN"` | no | enum: DRAFT, OPEN |
| `taxCents` | `number` | no | - |
| `issuedAt` | `string` | no | - |
| `dueAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ lines: ({ id: string; organizationId: string; vendorBillId: string; itemId: null | string; goodsReceiptLineId: null | string; description: string; quantity: number; baseQty: number; unitCostCents: number; lineTotalCents: number; createdAt: string; })[]; supplier: { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; billNumber: string; supplierId: string; purchaseOrderId: null | string; goodsReceiptId: null | string; status: "DRAFT" | "OPEN" | "PAID" | "PARTIALLY_PAID" | "VOID"; currency: string; subtotalCents: number; taxCents: number; totalCents: numb...
```

#### TypeScript SDK Example

```ts
const result = await sdk.vendorBills.createVendorBillFromDelivery("deliveryId", {
  "billNumber": "string",
  "status": "DRAFT",
  "taxCents": 25000,
  "issuedAt": "2026-12-31T00:00:00.000Z",
  "dueAt": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/vendor-bills/from-delivery/{deliveryId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "billNumber": "string",
  "status": "DRAFT",
  "taxCents": 25000,
  "issuedAt": "2026-12-31T00:00:00.000Z",
  "dueAt": "2026-12-31T00:00:00.000Z"
}'
```

## GET /api/v1/vendor-bills

### List Vendor Bills

- SDK Method: `sdk.vendorBills.listVendorBills`
- Auth Mode: `organization`
- Required Permissions: `vendorBill:[read]`
- Controller: `VendorBillsController` (`apps/api/src/procurement/vendor-bills.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"DRAFT" \| "OPEN" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | no | enum: DRAFT, OPEN, PAID, PARTIALLY_PAID, VOID |
| `supplierId` | `string` | no | - |
| `purchaseOrderId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; billNumber: string; supplierId: string; purchaseOrderId: null \| string; goodsReceiptId: null \| str...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.billNumber` | `string` | yes | - |
| `items.supplierId` | `string` | yes | - |
| `items.purchaseOrderId` | `string` | yes | nullable |
| `items.goodsReceiptId` | `string` | yes | nullable |
| `items.status` | `"DRAFT" \| "OPEN" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, OPEN, PAID, PARTIALLY_PAID, VOID |
| `items.currency` | `string` | yes | - |
| `items.subtotalCents` | `number` | yes | - |
| `items.taxCents` | `number` | yes | - |
| `items.totalCents` | `number` | yes | - |
| `items.paidAmountCents` | `number` | yes | - |
| `items.issuedAt` | `string` | yes | - |
| `items.dueAt` | `string` | yes | nullable |
| `items.paidAt` | `string` | yes | nullable |
| `items.voidedAt` | `string` | yes | nullable |
| `items.notes` | `string` | yes | nullable |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.updatedByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.balanceDueCents` | `number` | yes | - |
| `items.supplier` | `{ code: string; id: string; name: string; }` | yes | - |
| `items.supplier.code` | `string` | yes | - |
| `items.supplier.id` | `string` | yes | - |
| `items.supplier.name` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.vendorBills.listVendorBills({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/vendor-bills" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/vendor-bills/:billId

### Get Vendor Bill

- SDK Method: `sdk.vendorBills.getVendorBill`
- Auth Mode: `organization`
- Required Permissions: `vendorBill:[read]`
- Controller: `VendorBillsController` (`apps/api/src/procurement/vendor-bills.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `billId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `billNumber` | `string` | yes | - |
| `supplierId` | `string` | yes | - |
| `purchaseOrderId` | `string` | yes | nullable |
| `goodsReceiptId` | `string` | yes | nullable |
| `status` | `"DRAFT" \| "OPEN" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, OPEN, PAID, PARTIALLY_PAID, VOID |
| `currency` | `string` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `paidAmountCents` | `number` | yes | - |
| `issuedAt` | `string` | yes | - |
| `dueAt` | `string` | yes | nullable |
| `paidAt` | `string` | yes | nullable |
| `voidedAt` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `balanceDueCents` | `number` | yes | - |
| `goodsReceipt` | `{ id: string; receiptNumber: string; }` | yes | nullable |
| `goodsReceipt.id` | `string` | yes | - |
| `goodsReceipt.receiptNumber` | `string` | yes | - |
| `lines` | `(({ item: null \| { id: string; name: string; sku: string; }; }) & ({ id: string; organizationId: string; vendorBillId: string; itemId: nu...` | yes | - |
| `purchaseOrder` | `{ id: string; poNumber: string; status: "CANCELLED" \| "DRAFT" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "SUBMITTED"; }` | yes | nullable |
| `purchaseOrder.id` | `string` | yes | - |
| `purchaseOrder.poNumber` | `string` | yes | - |
| `purchaseOrder.status` | `"CANCELLED" \| "DRAFT" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "SUBMITTED"` | yes | enum: CANCELLED, DRAFT, PARTIALLY_RECEIVED, RECEIVED, SUBMITTED |
| `supplier` | `{ code: string; email: null \| string; id: string; name: string; }` | yes | - |
| `supplier.code` | `string` | yes | - |
| `supplier.email` | `string` | yes | nullable |
| `supplier.id` | `string` | yes | - |
| `supplier.name` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.vendorBills.getVendorBill("billId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/vendor-bills/{billId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/vendor-bills/:billId/post

### Post Vendor Bill

- SDK Method: `sdk.vendorBills.postVendorBill`
- Auth Mode: `organization`
- Required Permissions: `vendorBill:[update]`
- Controller: `VendorBillsController` (`apps/api/src/procurement/vendor-bills.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `billId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `billNumber` | `string` | yes | - |
| `supplierId` | `string` | yes | - |
| `purchaseOrderId` | `string` | yes | nullable |
| `goodsReceiptId` | `string` | yes | nullable |
| `status` | `"DRAFT" \| "OPEN" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, OPEN, PAID, PARTIALLY_PAID, VOID |
| `currency` | `string` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `paidAmountCents` | `number` | yes | - |
| `issuedAt` | `string` | yes | - |
| `dueAt` | `string` | yes | nullable |
| `paidAt` | `string` | yes | nullable |
| `voidedAt` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.vendorBills.postVendorBill("billId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/vendor-bills/{billId}/post" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/vendor-bills/:billId/payments

### Record Payment

- SDK Method: `sdk.vendorBills.recordPayment`
- Auth Mode: `organization`
- Required Permissions: `vendorBill:[pay]`
- Controller: `VendorBillsController` (`apps/api/src/procurement/vendor-bills.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `billId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `amountCents` | `number` | yes | - |
| `reference` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `billNumber` | `string` | yes | - |
| `supplierId` | `string` | yes | - |
| `purchaseOrderId` | `string` | yes | nullable |
| `goodsReceiptId` | `string` | yes | nullable |
| `status` | `"DRAFT" \| "OPEN" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, OPEN, PAID, PARTIALLY_PAID, VOID |
| `currency` | `string` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `paidAmountCents` | `number` | yes | - |
| `issuedAt` | `string` | yes | - |
| `dueAt` | `string` | yes | nullable |
| `paidAt` | `string` | yes | nullable |
| `voidedAt` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `balanceDueCents` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.vendorBills.recordPayment("billId", {
  "amountCents": 25000,
  "reference": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/vendor-bills/{billId}/payments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "amountCents": 25000,
  "reference": "string"
}'
```

## POST /api/v1/vendor-bills/:billId/void

### Void Vendor Bill

- SDK Method: `sdk.vendorBills.voidVendorBill`
- Auth Mode: `organization`
- Required Permissions: `vendorBill:[void]`
- Controller: `VendorBillsController` (`apps/api/src/procurement/vendor-bills.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `billId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `billNumber` | `string` | yes | - |
| `supplierId` | `string` | yes | - |
| `purchaseOrderId` | `string` | yes | nullable |
| `goodsReceiptId` | `string` | yes | nullable |
| `status` | `"DRAFT" \| "OPEN" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, OPEN, PAID, PARTIALLY_PAID, VOID |
| `currency` | `string` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `paidAmountCents` | `number` | yes | - |
| `issuedAt` | `string` | yes | - |
| `dueAt` | `string` | yes | nullable |
| `paidAt` | `string` | yes | nullable |
| `voidedAt` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.vendorBills.voidVendorBill("billId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/vendor-bills/{billId}/void" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```
