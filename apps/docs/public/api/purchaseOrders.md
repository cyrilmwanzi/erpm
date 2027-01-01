# Purchase Orders API Reference

> Scace REST API namespace `sdk.purchaseOrders` (Supply Chain & Production) — 10 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.purchaseOrders`
- HTML URL: https://docs.scace.io/api/purchaseOrders
- Markdown URL: https://docs.scace.io/api/purchaseOrders.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/purchase-orders` | `sdk.purchaseOrders.createPurchaseOrder` | organization |
| GET | `/api/v1/purchase-orders` | `sdk.purchaseOrders.listPurchaseOrders` | organization |
| GET | `/api/v1/purchase-orders/:poId` | `sdk.purchaseOrders.getPurchaseOrder` | organization |
| PATCH | `/api/v1/purchase-orders/:poId` | `sdk.purchaseOrders.updateDraftPurchaseOrder` | organization |
| POST | `/api/v1/purchase-orders/:poId/submit` | `sdk.purchaseOrders.submitPurchaseOrder` | organization |
| POST | `/api/v1/purchase-orders/:poId/cancel` | `sdk.purchaseOrders.cancelPurchaseOrder` | organization |
| GET | `/api/v1/purchase-orders/:poId/delivery-preview` | `sdk.purchaseOrders.getDeliveryPreview` | organization |
| GET | `/api/v1/purchase-orders/:poId/deliveries` | `sdk.purchaseOrders.listPoDeliveries` | organization |
| POST | `/api/v1/purchase-orders/:poId/deliveries` | `sdk.purchaseOrders.createDelivery` | organization |
| POST | `/api/v1/purchase-orders/:poId/receive` | `sdk.purchaseOrders.receiveGoods` | organization |

## POST /api/v1/purchase-orders

### Create Purchase Order

- SDK Method: `sdk.purchaseOrders.createPurchaseOrder`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `poNumber` | `string` | no | - |
| `supplierId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `currency` | `string` | no | - |
| `priceBookId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `taxCents` | `number` | no | - |
| `expectedAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; packId?: null \| string; unitId?: null \| string; orderedQty: number; orderedQtyDecimal?: null \| string \| number; conver...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.unitId` | `string` | no | nullable |
| `lines.orderedQty` | `number` | yes | - |
| `lines.orderedQtyDecimal` | `string \| number` | no | nullable |
| `lines.conversionFactorDecimal` | `string \| number` | no | nullable |
| `lines.unitCostCents` | `number` | no | - |
| `lines.supplierSku` | `string` | no | nullable |
| `lines.description` | `string` | no | nullable |

#### Response Type

```ts
({ lines: (({ item: { id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; pack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitOfMeasure: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; purchaseOrderId: string; itemId: string; packId: null | string; unitsPerPack: number; unitId: null | string; conversionFactorDecimal: null | string | number; orderedQtyDecimal: null | string | number; orderedBaseQtyDecimal: null | string | number; receivedBaseQtyDecimal: null | string | number; acceptedBaseQtyDecimal: null | stri...
```

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.createPurchaseOrder({
  "poNumber": "string",
  "supplierId": "supplier_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "currency": "KES",
  "priceBookId": "pricebook_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/purchase-orders" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "poNumber": "string",
  "supplierId": "supplier_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "currency": "KES",
  "priceBookId": "pricebook_01J9XYZ"
}'
```

## GET /api/v1/purchase-orders

### List Purchase Orders

- SDK Method: `sdk.purchaseOrders.listPurchaseOrders`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[read]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CANCELLED" \| "DRAFT" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "SUBMITTED"` | no | enum: CANCELLED, DRAFT, PARTIALLY_RECEIVED, RECEIVED, SUBMITTED |
| `supplierId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ location: { code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }; supplier: { code: string; id: string; name...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.listPurchaseOrders({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/purchase-orders" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/purchase-orders/:poId

### Get Purchase Order

- SDK Method: `sdk.purchaseOrders.getPurchaseOrder`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[read]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `poNumber` | `string` | yes | - |
| `supplierId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `status` | `"CANCELLED" \| "DRAFT" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "SUBMITTED"` | yes | enum: CANCELLED, DRAFT, PARTIALLY_RECEIVED, RECEIVED, SUBMITTED |
| `currency` | `string` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `notes` | `string` | yes | nullable |
| `expectedAt` | `string` | yes | nullable |
| `submittedAt` | `string` | yes | nullable |
| `submittedByUserId` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `lines` | `({ id: string; organizationId: string; purchaseOrderId: string; itemId: string; packId: null \| string; unitsPerPack: number; unitId: null...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.organizationId` | `string` | yes | - |
| `lines.purchaseOrderId` | `string` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.packId` | `string` | yes | nullable |
| `lines.unitsPerPack` | `number` | yes | - |
| `lines.unitId` | `string` | yes | nullable |
| `lines.conversionFactorDecimal` | `string \| number` | yes | nullable |
| `lines.orderedQtyDecimal` | `string \| number` | yes | nullable |
| `lines.orderedBaseQtyDecimal` | `string \| number` | yes | nullable |
| `lines.receivedBaseQtyDecimal` | `string \| number` | yes | nullable |
| `lines.acceptedBaseQtyDecimal` | `string \| number` | yes | nullable |
| `lines.orderedBaseQty` | `number` | yes | - |
| `lines.receivedBaseQty` | `number` | yes | - |
| `lines.acceptedBaseQty` | `number` | yes | - |
| `lines.rejectedBaseQty` | `number` | yes | - |
| `lines.quarantinedBaseQty` | `number` | yes | - |
| `lines.creditedClaimBaseQty` | `number` | yes | - |
| `lines.billedBaseQty` | `number` | yes | - |
| `lines.supplierSku` | `string` | yes | nullable |
| `lines.description` | `string` | yes | nullable |
| `lines.orderedQty` | `number` | yes | - |
| `lines.receivedQty` | `number` | yes | - |
| `lines.unitCostCents` | `number` | yes | - |
| `lines.lineTotalCents` | `number` | yes | - |
| `lines.pricingSnapshot` | `JsonValue` | yes | - |
| `lines.createdAt` | `string` | yes | - |
| `lines.updatedAt` | `string` | yes | - |
| `lines.pendingQcBaseQty` | `number` | yes | - |
| `lines.openBaseQty` | `number` | yes | - |
| `lines.openBreakdown` | `{ unitsPerPack: number; packQty: number; looseBaseQty: number; totalBaseQty: number; packEquivalentCeil: number; formattedSummary: string; }` | yes | - |
| `lines.openBreakdown.unitsPerPack` | `number` | yes | - |
| `lines.openBreakdown.packQty` | `number` | yes | - |
| `lines.openBreakdown.looseBaseQty` | `number` | yes | - |
| `lines.openBreakdown.totalBaseQty` | `number` | yes | - |
| `lines.openBreakdown.packEquivalentCeil` | `number` | yes | - |
| `lines.openBreakdown.formattedSummary` | `string` | yes | - |
| `lines.billableRemainingBaseQty` | `number` | yes | - |
| `lines.item` | `{ id: string; name: string; sku: string; trackInventory: boolean; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE";...` | yes | - |
| `lines.item.id` | `string` | yes | - |
| `lines.item.name` | `string` | yes | - |
| `lines.item.sku` | `string` | yes | - |
| `lines.item.trackInventory` | `boolean` | yes | - |
| `lines.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `lines.item.unitOfMeasure` | `string` | yes | - |
| `lines.pack` | `{ code: string; id: string; name: string; unitOfMeasure: string; unitsPerPack: number; }` | yes | nullable |
| `lines.pack.code` | `string` | yes | - |
| `lines.pack.id` | `string` | yes | - |
| `lines.pack.name` | `string` | yes | - |
| `lines.pack.unitOfMeasure` | `string` | yes | - |
| `lines.pack.unitsPerPack` | `number` | yes | - |
| `goodsReceipts` | `(({ lines: ({ id: string; organizationId: string; goodsReceiptId: string; purchaseOrderLineId: string; itemId: string; packId: JsonValue;...` | yes | - |
| `location` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `location.code` | `string` | yes | - |
| `location.id` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `location.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `supplier` | `{ code: string; email: null \| string; id: string; name: string; }` | yes | - |
| `supplier.code` | `string` | yes | - |
| `supplier.email` | `string` | yes | nullable |
| `supplier.id` | `string` | yes | - |
| `supplier.name` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.getPurchaseOrder("poId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/purchase-orders/{poId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/purchase-orders/:poId

### Update Draft Purchase Order

- SDK Method: `sdk.purchaseOrders.updateDraftPurchaseOrder`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[update]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `currency` | `string` | no | - |
| `priceBookId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `taxCents` | `number` | no | - |
| `expectedAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; packId?: null \| string; unitId?: null \| string; orderedQty: number; orderedQtyDecimal?: null \| string \| number; conver...` | no | - |
| `lines.itemId` | `string` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.unitId` | `string` | no | nullable |
| `lines.orderedQty` | `number` | yes | - |
| `lines.orderedQtyDecimal` | `string \| number` | no | nullable |
| `lines.conversionFactorDecimal` | `string \| number` | no | nullable |
| `lines.unitCostCents` | `number` | no | - |
| `lines.supplierSku` | `string` | no | nullable |
| `lines.description` | `string` | no | nullable |

#### Response Type

```ts
({ lines: (({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; pack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitOfMeasure: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; purchaseOrderId: string; itemId: string; packId: null | string; unitsPerPack: number; unitId: null | string; conversionFactorDecimal: null | string | number; orderedQtyDecimal: null | string | number; orderedBaseQtyDecimal: null | string | number; receivedBaseQtyDecimal: null | string | number; acceptedBaseQtyDecimal: null | string | number; orde...
```

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.updateDraftPurchaseOrder("poId", {
  "locationId": "location_01J9XYZ",
  "currency": "KES",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ],
  "taxCents": 25000
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/purchase-orders/{poId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "currency": "KES",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ],
  "taxCents": 25000
}'
```

## POST /api/v1/purchase-orders/:poId/submit

### Submit Purchase Order

- SDK Method: `sdk.purchaseOrders.submitPurchaseOrder`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[submit]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Response Type

```ts
({ lines: ({ id: string; organizationId: string; purchaseOrderId: string; itemId: string; packId: null | string; unitsPerPack: number; unitId: null | string; conversionFactorDecimal: null | string | number; orderedQtyDecimal: null | string | number; orderedBaseQtyDecimal: null | string | number; receivedBaseQtyDecimal: null | string | number; acceptedBaseQtyDecimal: null | string | number; orderedBaseQty: number; receivedBaseQty: number; acceptedBaseQty: number; rejectedBaseQty: number; quarantinedBaseQty: number; creditedClaimBaseQty: number; billedBaseQty: number; supplierSku: null | stri...
```

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.submitPurchaseOrder("poId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/purchase-orders/{poId}/submit" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/purchase-orders/:poId/cancel

### Cancel Purchase Order

- SDK Method: `sdk.purchaseOrders.cancelPurchaseOrder`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[cancel]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `poNumber` | `string` | yes | - |
| `supplierId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `status` | `"CANCELLED" \| "DRAFT" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "SUBMITTED"` | yes | enum: CANCELLED, DRAFT, PARTIALLY_RECEIVED, RECEIVED, SUBMITTED |
| `currency` | `string` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `notes` | `string` | yes | nullable |
| `expectedAt` | `string` | yes | nullable |
| `submittedAt` | `string` | yes | nullable |
| `submittedByUserId` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.cancelPurchaseOrder("poId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/purchase-orders/{poId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/purchase-orders/:poId/delivery-preview

### Get Delivery Preview

- SDK Method: `sdk.purchaseOrders.getDeliveryPreview`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[read]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `purchaseOrderId` | `string` | yes | - |
| `poNumber` | `string` | yes | - |
| `status` | `"CANCELLED" \| "DRAFT" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "SUBMITTED"` | yes | enum: CANCELLED, DRAFT, PARTIALLY_RECEIVED, RECEIVED, SUBMITTED |
| `currency` | `string` | yes | - |
| `supplier` | `{ code: string; currency: string; id: string; name: string; }` | yes | - |
| `supplier.code` | `string` | yes | - |
| `supplier.currency` | `string` | yes | - |
| `supplier.id` | `string` | yes | - |
| `supplier.name` | `string` | yes | - |
| `defaultLocation` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `defaultLocation.code` | `string` | yes | - |
| `defaultLocation.id` | `string` | yes | - |
| `defaultLocation.name` | `string` | yes | - |
| `defaultLocation.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `canReceiveDelivery` | `boolean` | yes | - |
| `lines` | `({ purchaseOrderLineId: string; itemId: string; sku: string; itemName: string; baseUnitOfMeasure: string; orderedPack: null \| { code: str...` | yes | - |
| `lines.purchaseOrderLineId` | `string` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.itemName` | `string` | yes | - |
| `lines.baseUnitOfMeasure` | `string` | yes | - |
| `lines.orderedPack` | `{ code: string; id: string; name: string; unitOfMeasure: string; unitsPerPack: number; }` | yes | nullable |
| `lines.orderedPack.code` | `string` | yes | - |
| `lines.orderedPack.id` | `string` | yes | - |
| `lines.orderedPack.name` | `string` | yes | - |
| `lines.orderedPack.unitOfMeasure` | `string` | yes | - |
| `lines.orderedPack.unitsPerPack` | `number` | yes | - |
| `lines.unitsPerPack` | `number` | yes | - |
| `lines.orderedQty` | `number` | yes | - |
| `lines.orderedBaseQty` | `number` | yes | - |
| `lines.orderedSummary` | `{ unitsPerPack: number; packQty: number; looseBaseQty: number; totalBaseQty: number; packEquivalentCeil: number; formattedSummary: string; }` | yes | - |
| `lines.orderedSummary.unitsPerPack` | `number` | yes | - |
| `lines.orderedSummary.packQty` | `number` | yes | - |
| `lines.orderedSummary.looseBaseQty` | `number` | yes | - |
| `lines.orderedSummary.totalBaseQty` | `number` | yes | - |
| `lines.orderedSummary.packEquivalentCeil` | `number` | yes | - |
| `lines.orderedSummary.formattedSummary` | `string` | yes | - |
| `lines.acceptedBaseQty` | `number` | yes | - |
| `lines.rejectedBaseQty` | `number` | yes | - |
| `lines.quarantinedBaseQty` | `number` | yes | - |
| `lines.creditedClaimBaseQty` | `number` | yes | - |
| `lines.pendingQcBaseQty` | `number` | yes | - |
| `lines.openBaseQty` | `number` | yes | - |
| `lines.openBreakdown` | `{ unitsPerPack: number; packQty: number; looseBaseQty: number; totalBaseQty: number; packEquivalentCeil: number; formattedSummary: string; }` | yes | - |
| `lines.openBreakdown.unitsPerPack` | `number` | yes | - |
| `lines.openBreakdown.packQty` | `number` | yes | - |
| `lines.openBreakdown.looseBaseQty` | `number` | yes | - |
| `lines.openBreakdown.totalBaseQty` | `number` | yes | - |
| `lines.openBreakdown.packEquivalentCeil` | `number` | yes | - |
| `lines.openBreakdown.formattedSummary` | `string` | yes | - |
| `lines.unitCostCents` | `number` | yes | - |
| `lines.availablePacks` | `({ id: string; organizationId: string; itemId: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string; unitsPer...` | yes | - |
| `lines.availablePacks.id` | `string` | yes | - |
| `lines.availablePacks.organizationId` | `string` | yes | - |
| `lines.availablePacks.itemId` | `string` | yes | - |
| `lines.availablePacks.code` | `string` | yes | - |
| `lines.availablePacks.name` | `string` | yes | - |
| `lines.availablePacks.unitOfMeasure` | `string` | yes | - |
| `lines.availablePacks.unitId` | `string` | yes | nullable |
| `lines.availablePacks.unitsPerPack` | `number` | yes | - |
| `lines.availablePacks.conversionFactorDecimal` | `string \| number` | yes | - |
| `lines.availablePacks.allowDecimals` | `boolean` | yes | - |
| `lines.availablePacks.minOrderQtyDecimal` | `string \| number` | yes | nullable |
| `lines.availablePacks.stepQtyDecimal` | `string \| number` | yes | nullable |
| `lines.availablePacks.barcode` | `string` | yes | nullable |
| `lines.availablePacks.packSku` | `string` | yes | nullable |
| `lines.availablePacks.salePriceCents` | `number` | yes | nullable |
| `lines.availablePacks.costPriceCents` | `number` | yes | nullable |
| `lines.availablePacks.isSellable` | `boolean` | yes | - |
| `lines.availablePacks.isPurchasable` | `boolean` | yes | - |
| `lines.availablePacks.isProducible` | `boolean` | yes | - |
| `lines.availablePacks.isConsumable` | `boolean` | yes | - |
| `lines.availablePacks.isDefaultSalesPack` | `boolean` | yes | - |
| `lines.availablePacks.isDefaultPurchasePack` | `boolean` | yes | - |
| `lines.availablePacks.minOrderPacks` | `number` | yes | - |
| `lines.availablePacks.packStep` | `number` | yes | - |
| `lines.availablePacks.weightGrams` | `number` | yes | nullable |
| `lines.availablePacks.dimensionsJson` | `JsonValue` | yes | - |
| `lines.availablePacks.isActive` | `boolean` | yes | - |
| `lines.availablePacks.metadata` | `JsonValue` | yes | - |
| `lines.availablePacks.createdAt` | `string` | yes | - |
| `lines.availablePacks.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.getDeliveryPreview("poId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/purchase-orders/{poId}/delivery-preview" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/purchase-orders/:poId/deliveries

### List Po Deliveries

- SDK Method: `sdk.purchaseOrders.listPoDeliveries`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[read]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `limit` | `string` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ documentAttachments: ({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentT...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.listPoDeliveries("poId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/purchase-orders/{poId}/deliveries" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/purchase-orders/:poId/deliveries

### Create Delivery

- SDK Method: `sdk.purchaseOrders.createDelivery`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[receive]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `receiptNumber` | `string` | no | - |
| `locationId` | `string` | no | - |
| `carrier` | `string` | no | nullable |
| `trackingNumber` | `string` | no | nullable |
| `packingSlipNumber` | `string` | no | nullable |
| `deliveredAt` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `attachments` | `({ storedObjectId: string; documentType?: "BILL_OF_LADING" \| "COA" \| "INSPECTION_REPORT" \| "OTHER" \| "PACKING_SLIP" \| "POD_PHOTO" \| "POD_...` | no | - |
| `attachments.storedObjectId` | `string` | yes | - |
| `attachments.documentType` | `"BILL_OF_LADING" \| "COA" \| "INSPECTION_REPORT" \| "OTHER" \| "PACKING_SLIP" \| "POD_PHOTO" \| "POD_SIGNATURE" \| "QC_PHOTO" \| "SAFETY_DATA_SHE...` | no | enum: BILL_OF_LADING, COA, INSPECTION_REPORT, OTHER, PACKING_SLIP, POD_PHOTO, POD_SIGNATURE, QC_PHOTO, SAFETY_DATA_SHEET, SHIPPING_LABEL, SUPPLIER_INVOICE, WAYBILL |
| `attachments.caption` | `string` | no | nullable |
| `lines` | `({ purchaseOrderLineId: string; packId?: null \| string; packQty?: number; looseBaseQty?: number; baseQty?: number; lotNumber?: null \| str...` | yes | - |
| `lines.purchaseOrderLineId` | `string` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.packQty` | `number` | no | - |
| `lines.looseBaseQty` | `number` | no | - |
| `lines.baseQty` | `number` | no | - |
| `lines.lotNumber` | `string` | no | nullable |
| `lines.batchCode` | `string` | no | nullable |
| `lines.supplierBatchNumber` | `string` | no | nullable |
| `lines.manufacturedAt` | `string` | no | nullable |
| `lines.expiresAt` | `string` | no | nullable |
| `lines.serialNumbers` | `string[]` | no | nullable |
| `lines.attachments` | `{ storedObjectId: string; documentType?: JsonValue; caption?: JsonValue; }[]` | no | - |
| `lines.attachments.storedObjectId` | `string` | yes | - |
| `lines.attachments.documentType` | `JsonValue` | no | - |
| `lines.attachments.caption` | `JsonValue` | no | - |

#### Response Type

```ts
({ documentAttachments: ({ storedObject: { createdAt: string; entityId: JsonValue; entityType: JsonValue; id: string; mimeType: string; originalName: string; sizeBytes: number; status: JsonValue; }; } & ({ id: string; organizationId: string; storedObjectId: string; documentType: "BILL_OF_LADING" | "COA" | "INSPECTION_REPORT" | "OTHER" | "PACKING_SLIP" | "POD_PHOTO" | "POD_SIGNATURE" | "QC_PHOTO" | "SAFETY_DATA_SHEET" | "SHIPPING_LABEL" | "SUPPLIER_INVOICE" | "WAYBILL"; caption: null | string; goodsReceiptId: null | string; goodsReceiptLineId: null | string; stockLotId: null | string; produc...
```

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.createDelivery("poId", {
  "receiptNumber": "string",
  "locationId": "location_01J9XYZ",
  "carrier": "string",
  "trackingNumber": "string",
  "packingSlipNumber": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/purchase-orders/{poId}/deliveries" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "receiptNumber": "string",
  "locationId": "location_01J9XYZ",
  "carrier": "string",
  "trackingNumber": "string",
  "packingSlipNumber": "string"
}'
```

## POST /api/v1/purchase-orders/:poId/receive

### Receive Goods

- SDK Method: `sdk.purchaseOrders.receiveGoods`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[receive]`
- Controller: `PurchaseOrdersController` (`apps/api/src/procurement/purchase-orders.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `receiptNumber` | `string` | no | - |
| `locationId` | `string` | no | - |
| `carrier` | `string` | no | nullable |
| `trackingNumber` | `string` | no | nullable |
| `packingSlipNumber` | `string` | no | nullable |
| `notes` | `string` | no | - |
| `lines` | `({ purchaseOrderLineId: string; receivedQty?: number; packId?: null \| string; packQty?: number; looseBaseQty?: number; baseQty?: number; ...` | yes | - |
| `lines.purchaseOrderLineId` | `string` | yes | - |
| `lines.receivedQty` | `number` | no | - |
| `lines.packId` | `string` | no | nullable |
| `lines.packQty` | `number` | no | - |
| `lines.looseBaseQty` | `number` | no | - |
| `lines.baseQty` | `number` | no | - |
| `lines.lotNumber` | `string` | no | nullable |
| `lines.batchCode` | `string` | no | nullable |
| `lines.manufacturedAt` | `string` | no | nullable |
| `lines.expiresAt` | `string` | no | nullable |
| `lines.serialNumbers` | `string[]` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `receipt` | `({ documentAttachments: ({ storedObject: { createdAt: JsonValue; entityId: JsonValue; entityType: JsonValue; id: JsonValue; mimeType: Jso...` | yes | - |
| `delivery` | `({ documentAttachments: ({ storedObject: { createdAt: JsonValue; entityId: JsonValue; entityType: JsonValue; id: JsonValue; mimeType: Jso...` | yes | - |
| `purchaseOrder` | `{ id: string; organizationId: string; poNumber: string; supplierId: string; locationId: string; status: "CANCELLED" \| "DRAFT" \| "PARTIALL...` | yes | nullable |
| `purchaseOrder.id` | `string` | yes | - |
| `purchaseOrder.organizationId` | `string` | yes | - |
| `purchaseOrder.poNumber` | `string` | yes | - |
| `purchaseOrder.supplierId` | `string` | yes | - |
| `purchaseOrder.locationId` | `string` | yes | - |
| `purchaseOrder.status` | `"CANCELLED" \| "DRAFT" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "SUBMITTED"` | yes | enum: CANCELLED, DRAFT, PARTIALLY_RECEIVED, RECEIVED, SUBMITTED |
| `purchaseOrder.currency` | `string` | yes | - |
| `purchaseOrder.subtotalCents` | `number` | yes | - |
| `purchaseOrder.taxCents` | `number` | yes | - |
| `purchaseOrder.totalCents` | `number` | yes | - |
| `purchaseOrder.notes` | `string` | yes | nullable |
| `purchaseOrder.expectedAt` | `string` | yes | nullable |
| `purchaseOrder.submittedAt` | `string` | yes | nullable |
| `purchaseOrder.submittedByUserId` | `string` | yes | nullable |
| `purchaseOrder.cancelledAt` | `string` | yes | nullable |
| `purchaseOrder.createdByUserId` | `string` | yes | nullable |
| `purchaseOrder.updatedByUserId` | `string` | yes | nullable |
| `purchaseOrder.createdAt` | `string` | yes | - |
| `purchaseOrder.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.purchaseOrders.receiveGoods("poId", {
  "receiptNumber": "string",
  "locationId": "location_01J9XYZ",
  "carrier": "string",
  "trackingNumber": "string",
  "packingSlipNumber": "string",
  "lines": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/purchase-orders/{poId}/receive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "receiptNumber": "string",
  "locationId": "location_01J9XYZ",
  "carrier": "string",
  "trackingNumber": "string",
  "packingSlipNumber": "string",
  "lines": "string"
}'
```
