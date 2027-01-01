# Stock Balances & Transfers API Reference

> Scace REST API namespace `sdk.inventory` (Catalog & Inventory) — 25 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.inventory`
- HTML URL: https://docs.scace.io/api/inventory
- Markdown URL: https://docs.scace.io/api/inventory.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/inventory/balances` | `sdk.inventory.listBalances` | organization |
| GET | `/api/v1/inventory/movements` | `sdk.inventory.listMovements` | organization |
| GET | `/api/v1/inventory/lots` | `sdk.inventory.listLots` | organization |
| POST | `/api/v1/inventory/lots/suggest` | `sdk.inventory.suggestLots` | organization |
| GET | `/api/v1/inventory/lots/:lotId/traceability` | `sdk.inventory.getLotTraceability` | organization |
| GET | `/api/v1/inventory/lots/:lotId/files` | `sdk.inventory.listLotFiles` | organization |
| POST | `/api/v1/inventory/lots/:lotId/files` | `sdk.inventory.addLotFile` | organization |
| DELETE | `/api/v1/inventory/lots/:lotId/files/:attachmentId` | `sdk.inventory.removeLotFile` | organization |
| POST | `/api/v1/inventory/adjustments` | `sdk.inventory.adjustStock` | organization |
| GET | `/api/v1/inventory/transfer-requests` | `sdk.inventory.listTransferRequests` | organization |
| POST | `/api/v1/inventory/transfer-requests` | `sdk.inventory.createTransferRequest` | organization |
| GET | `/api/v1/inventory/transfer-requests/:requestId` | `sdk.inventory.getTransferRequest` | organization |
| PATCH | `/api/v1/inventory/transfer-requests/:requestId` | `sdk.inventory.updateTransferRequest` | organization |
| POST | `/api/v1/inventory/transfer-requests/:requestId/submit` | `sdk.inventory.submitTransferRequest` | organization |
| POST | `/api/v1/inventory/transfer-requests/:requestId/approve` | `sdk.inventory.approveTransferRequest` | organization |
| POST | `/api/v1/inventory/transfer-requests/:requestId/reject` | `sdk.inventory.rejectTransferRequest` | organization |
| POST | `/api/v1/inventory/transfer-requests/:requestId/cancel` | `sdk.inventory.cancelTransferRequest` | organization |
| GET | `/api/v1/inventory/transfers` | `sdk.inventory.listTransfers` | organization |
| POST | `/api/v1/inventory/transfers` | `sdk.inventory.createTransfer` | organization |
| GET | `/api/v1/inventory/transfers/:transferId` | `sdk.inventory.getTransfer` | organization |
| GET | `/api/v1/inventory/transfers/:transferId/packing-list` | `sdk.inventory.getTransferPackingList` | organization |
| GET | `/api/v1/inventory/transfers/:transferId/packing-list/download` | `sdk.inventory.downloadTransferPackingList` | organization |
| POST | `/api/v1/inventory/transfers/:transferId/dispatch` | `sdk.inventory.dispatchTransfer` | organization |
| POST | `/api/v1/inventory/transfers/:transferId/receive` | `sdk.inventory.receiveTransfer` | organization |
| POST | `/api/v1/inventory/transfers/:transferId/cancel` | `sdk.inventory.cancelTransfer` | organization |

## GET /api/v1/inventory/balances

### List Balances

- SDK Method: `sdk.inventory.listBalances`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `lowStockOnly` | `"false" \| "true"` | no | enum: false, true |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; itemId: string; locationId: string; onHandQty: number; reservedQty: number; onHandQtyDecimal: stri...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.itemId` | `string` | yes | - |
| `items.locationId` | `string` | yes | - |
| `items.onHandQty` | `number` | yes | - |
| `items.reservedQty` | `number` | yes | - |
| `items.onHandQtyDecimal` | `string \| number` | yes | - |
| `items.reservedQtyDecimal` | `string \| number` | yes | - |
| `items.reorderPointOverride` | `number` | yes | nullable |
| `items.targetStockQtyOverride` | `number` | yes | nullable |
| `items.lowStockAlertsEnabled` | `boolean` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.availableQty` | `number` | yes | - |
| `items.item` | `{ allowNegativeStock: boolean; id: string; name: string; reorderPoint: null \| number; sku: string; status: "ACTIVE" \| "ARCHIVED" \| "DRAFT...` | yes | - |
| `items.item.allowNegativeStock` | `boolean` | yes | - |
| `items.item.id` | `string` | yes | - |
| `items.item.name` | `string` | yes | - |
| `items.item.reorderPoint` | `number` | yes | nullable |
| `items.item.sku` | `string` | yes | - |
| `items.item.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `items.item.trackInventory` | `boolean` | yes | - |
| `items.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `items.item.unitOfMeasure` | `string` | yes | - |
| `items.location` | `{ code: string; id: string; name: string; status: "ACTIVE" \| "ARCHIVED" \| "INACTIVE"; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `items.location.status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `items.location.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.listBalances({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/balances" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/inventory/movements

### List Movements

- SDK Method: `sdk.inventory.listMovements`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `type` | `"ADJUSTMENT" \| "PRODUCTION_CONSUMPTION" \| "PRODUCTION_OUTPUT" \| "RECEIPT" \| "TRANSFER_IN" \| "TRANSFER_OUT"` | no | enum: ADJUSTMENT, PRODUCTION_CONSUMPTION, PRODUCTION_OUTPUT, RECEIPT, TRANSFER_IN, TRANSFER_OUT |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; location: { code: string; id: string; name: string; type: "R...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.listMovements({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/movements" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/inventory/lots

### List Lots

- SDK Method: `sdk.inventory.listLots`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `supplierId` | `string` | no | - |
| `supplierItemId` | `string` | no | - |
| `supplierBatchNumber` | `string` | no | - |
| `itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | no | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `lotNumber` | `string` | no | - |
| `expiringBefore` | `string` | no | - |
| `includeZero` | `"false" \| "true"` | no | enum: false, true |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; itemId: string; locationId: string; goodsReceiptLineId: null \| string; supplierId: null \| string; ...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.itemId` | `string` | yes | - |
| `items.locationId` | `string` | yes | - |
| `items.goodsReceiptLineId` | `string` | yes | nullable |
| `items.supplierId` | `string` | yes | nullable |
| `items.supplierItemId` | `string` | yes | nullable |
| `items.supplierSku` | `string` | yes | nullable |
| `items.supplierBatchNumber` | `string` | yes | nullable |
| `items.lotNumber` | `string` | yes | - |
| `items.batchCode` | `string` | yes | nullable |
| `items.manufacturedAt` | `string` | yes | nullable |
| `items.expiresAt` | `string` | yes | nullable |
| `items.serialNumbers` | `JsonValue` | yes | - |
| `items.onHandQty` | `number` | yes | - |
| `items.quarantinedQty` | `number` | yes | - |
| `items.onHandQtyDecimal` | `string \| number` | yes | - |
| `items.quarantinedQtyDecimal` | `string \| number` | yes | - |
| `items.parentLotId` | `string` | yes | nullable |
| `items.initialQty` | `string \| number` | yes | - |
| `items.consumedQty` | `string \| number` | yes | - |
| `items.unitCostCents` | `number` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.documentAttachments` | `({ storedObject: { createdAt: JsonValue; entityId: JsonValue; entityType: JsonValue; id: JsonValue; mimeType: JsonValue; originalName: Js...` | yes | - |
| `items.documentAttachments.storedObject` | `{ createdAt: JsonValue; entityId: JsonValue; entityType: JsonValue; id: JsonValue; mimeType: JsonValue; originalName: JsonValue; sizeByte...` | yes | - |
| `items.documentAttachments.storedObject.createdAt` | `JsonValue` | yes | - |
| `items.documentAttachments.storedObject.entityId` | `JsonValue` | yes | - |
| `items.documentAttachments.storedObject.entityType` | `JsonValue` | yes | - |
| `items.documentAttachments.storedObject.id` | `JsonValue` | yes | - |
| `items.documentAttachments.storedObject.mimeType` | `JsonValue` | yes | - |
| `items.documentAttachments.storedObject.originalName` | `JsonValue` | yes | - |
| `items.documentAttachments.storedObject.sizeBytes` | `JsonValue` | yes | - |
| `items.documentAttachments.storedObject.status` | `JsonValue` | yes | - |
| `items.documentAttachments.} & { id` | `string` | yes | - |
| `items.documentAttachments.organizationId` | `string` | yes | - |
| `items.documentAttachments.storedObjectId` | `string` | yes | - |
| `items.documentAttachments.documentType` | `JsonValue` | yes | - |
| `items.documentAttachments.caption` | `JsonValue` | yes | - |
| `items.documentAttachments.goodsReceiptId` | `JsonValue` | yes | - |
| `items.documentAttachments.goodsReceiptLineId` | `JsonValue` | yes | - |
| `items.documentAttachments.stockLotId` | `JsonValue` | yes | - |
| `items.documentAttachments.productionBatchId` | `JsonValue` | yes | - |
| `items.documentAttachments.productionOperationId` | `JsonValue` | yes | - |
| `items.documentAttachments.productionQcCheckpointId` | `JsonValue` | yes | - |
| `items.documentAttachments.uploadedByUserId` | `JsonValue` | yes | - |
| `items.documentAttachments.createdAt` | `string` | yes | - |
| `items.documentAttachments.updatedAt` | `string` | yes | - |
| `items.documentAttachments.} & { storedObject` | `JsonValue` | no | - |
| `items.item` | `{ id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; unitOfMeasure: string; }` | yes | - |
| `items.item.id` | `string` | yes | - |
| `items.item.name` | `string` | yes | - |
| `items.item.sku` | `string` | yes | - |
| `items.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `items.item.unitOfMeasure` | `string` | yes | - |
| `items.location` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `items.location.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `items.supplier` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `items.supplier.code` | `string` | yes | - |
| `items.supplier.id` | `string` | yes | - |
| `items.supplier.name` | `string` | yes | - |
| `items.supplierItem` | `{ id: string; supplierSku: null \| string; unitCostCents: number; }` | yes | nullable |
| `items.supplierItem.id` | `string` | yes | - |
| `items.supplierItem.supplierSku` | `string` | yes | nullable |
| `items.supplierItem.unitCostCents` | `number` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.listLots({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/lots" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/lots/suggest

### Suggest Lots

- SDK Method: `sdk.inventory.suggestLots`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `strategy` | `"FEFO" \| "FIFO"` | no | enum: FEFO, FIFO |
| `packId` | `string` | no | nullable |
| `packQty` | `number` | no | - |
| `looseBaseQty` | `number` | no | - |
| `baseQty` | `number` | no | - |
| `includeExpired` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `sku` | `string` | yes | - |
| `itemName` | `string` | yes | - |
| `itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `locationId` | `string` | yes | - |
| `locationCode` | `string` | yes | - |
| `strategy` | `"FEFO" \| "FIFO"` | yes | enum: FEFO, FIFO |
| `includeExpired` | `boolean` | yes | - |
| `requestedBaseQty` | `number` | yes | - |
| `requestedSummary` | `string` | yes | - |
| `totalAllocatedQty` | `number` | yes | - |
| `shortfallQty` | `number` | yes | - |
| `fullySatisfied` | `boolean` | yes | - |
| `allocations` | `({ stockLotId: string; lotNumber: string; batchCode: null \| string; supplierBatchNumber: null \| string; supplier: null \| { id: string; co...` | yes | - |
| `allocations.stockLotId` | `string` | yes | - |
| `allocations.lotNumber` | `string` | yes | - |
| `allocations.batchCode` | `string` | yes | nullable |
| `allocations.supplierBatchNumber` | `string` | yes | nullable |
| `allocations.supplier` | `{ id: string; code: string; name: string; }` | yes | nullable |
| `allocations.supplier.id` | `string` | yes | - |
| `allocations.supplier.code` | `string` | yes | - |
| `allocations.supplier.name` | `string` | yes | - |
| `allocations.supplierItem` | `{ id: string; supplierSku: null \| string; }` | yes | nullable |
| `allocations.supplierItem.id` | `string` | yes | - |
| `allocations.supplierItem.supplierSku` | `string` | yes | nullable |
| `allocations.supplierSku` | `string` | yes | nullable |
| `allocations.manufacturedAt` | `string` | yes | nullable |
| `allocations.expiresAt` | `string` | yes | nullable |
| `allocations.availableQty` | `number` | yes | - |
| `allocations.suggestedQty` | `number` | yes | - |
| `allocations.suggestedBreakdown` | `{ unitsPerPack: number; packQty: number; looseBaseQty: number; totalBaseQty: number; packEquivalentCeil: number; formattedSummary: string; }` | yes | - |
| `allocations.suggestedBreakdown.unitsPerPack` | `number` | yes | - |
| `allocations.suggestedBreakdown.packQty` | `number` | yes | - |
| `allocations.suggestedBreakdown.looseBaseQty` | `number` | yes | - |
| `allocations.suggestedBreakdown.totalBaseQty` | `number` | yes | - |
| `allocations.suggestedBreakdown.packEquivalentCeil` | `number` | yes | - |
| `allocations.suggestedBreakdown.formattedSummary` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.suggestLots({
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "strategy": "FEFO",
  "packId": "pack_01J9XYZ",
  "packQty": 10
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/lots/suggest" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "strategy": "FEFO",
  "packId": "pack_01J9XYZ",
  "packQty": 10
}'
```

## GET /api/v1/inventory/lots/:lotId/traceability

### Get Lot Traceability

- SDK Method: `sdk.inventory.getLotTraceability`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `lotId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `goodsReceiptLineId` | `string` | yes | nullable |
| `supplierId` | `string` | yes | nullable |
| `supplierItemId` | `string` | yes | nullable |
| `supplierSku` | `string` | yes | nullable |
| `supplierBatchNumber` | `string` | yes | nullable |
| `lotNumber` | `string` | yes | - |
| `batchCode` | `string` | yes | nullable |
| `manufacturedAt` | `string` | yes | nullable |
| `expiresAt` | `string` | yes | nullable |
| `serialNumbers` | `JsonValue` | yes | - |
| `onHandQty` | `number` | yes | - |
| `quarantinedQty` | `number` | yes | - |
| `onHandQtyDecimal` | `string \| number` | yes | - |
| `quarantinedQtyDecimal` | `string \| number` | yes | - |
| `parentLotId` | `string` | yes | nullable |
| `initialQty` | `string \| number` | yes | - |
| `consumedQty` | `string \| number` | yes | - |
| `unitCostCents` | `number` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `documentAttachments` | `(({ storedObject: { createdAt: string; entityId: null \| string; entityType: "CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECE...` | yes | - |
| `goodsReceiptLine` | `{ id: string; organizationId: string; goodsReceiptId: string; purchaseOrderLineId: string; itemId: string; packId: null \| string; supplie...` | yes | nullable |
| `goodsReceiptLine.id` | `string` | yes | - |
| `goodsReceiptLine.organizationId` | `string` | yes | - |
| `goodsReceiptLine.goodsReceiptId` | `string` | yes | - |
| `goodsReceiptLine.purchaseOrderLineId` | `string` | yes | - |
| `goodsReceiptLine.itemId` | `string` | yes | - |
| `goodsReceiptLine.packId` | `string` | yes | nullable |
| `goodsReceiptLine.supplierItemId` | `string` | yes | nullable |
| `goodsReceiptLine.supplierBatchNumber` | `string` | yes | nullable |
| `goodsReceiptLine.unitsPerPack` | `number` | yes | - |
| `goodsReceiptLine.unitId` | `string` | yes | nullable |
| `goodsReceiptLine.conversionFactorDecimal` | `string \| number` | yes | nullable |
| `goodsReceiptLine.packQtyDecimal` | `string \| number` | yes | nullable |
| `goodsReceiptLine.looseBaseQtyDecimal` | `string \| number` | yes | nullable |
| `goodsReceiptLine.receivedBaseQtyDecimal` | `string \| number` | yes | nullable |
| `goodsReceiptLine.acceptedBaseQtyDecimal` | `string \| number` | yes | nullable |
| `goodsReceiptLine.packQty` | `number` | yes | - |
| `goodsReceiptLine.looseBaseQty` | `number` | yes | - |
| `goodsReceiptLine.receivedQty` | `number` | yes | - |
| `goodsReceiptLine.receivedBaseQty` | `number` | yes | - |
| `goodsReceiptLine.unitCostCents` | `number` | yes | - |
| `goodsReceiptLine.lotNumber` | `string` | yes | nullable |
| `goodsReceiptLine.batchCode` | `string` | yes | nullable |
| `goodsReceiptLine.manufacturedAt` | `string` | yes | nullable |
| `goodsReceiptLine.expiresAt` | `string` | yes | nullable |
| `goodsReceiptLine.serialNumbers` | `JsonValue` | yes | - |
| `goodsReceiptLine.qcStatus` | `"FAILED" \| "PARTIAL" \| "PASSED" \| "PENDING" \| "QUARANTINED"` | yes | enum: FAILED, PARTIAL, PASSED, PENDING, QUARANTINED |
| `goodsReceiptLine.acceptedBaseQty` | `number` | yes | - |
| `goodsReceiptLine.rejectedBaseQty` | `number` | yes | - |
| `goodsReceiptLine.quarantinedBaseQty` | `number` | yes | - |
| `goodsReceiptLine.rejectionDisposition` | `"QUARANTINE" \| "REOPEN_PO" \| "SCRAP" \| "SUPPLIER_CLAIM"` | yes | nullable; enum: QUARANTINE, REOPEN_PO, SCRAP, SUPPLIER_CLAIM |
| `goodsReceiptLine.defectReasonCode` | `string` | yes | nullable |
| `goodsReceiptLine.qcNotes` | `string` | yes | nullable |
| `goodsReceiptLine.qcInspectedByUserId` | `string` | yes | nullable |
| `goodsReceiptLine.qcInspectedAt` | `string` | yes | nullable |
| `goodsReceiptLine.billedBaseQty` | `number` | yes | - |
| `goodsReceiptLine.createdAt` | `string` | yes | - |
| `goodsReceiptLine.updatedAt` | `string` | yes | - |
| `goodsReceiptLine.documentAttachments` | `({ storedObject: { createdAt: JsonValue; entityId: JsonValue; entityType: JsonValue; id: JsonValue; mimeType: JsonValue; originalName: Js...` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObject` | `{ createdAt: JsonValue; entityId: JsonValue; entityType: JsonValue; id: JsonValue; mimeType: JsonValue; originalName: JsonValue; sizeByte...` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObject.createdAt` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObject.entityId` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObject.entityType` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObject.id` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObject.mimeType` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObject.originalName` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObject.sizeBytes` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObject.status` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.} & { id` | `string` | yes | - |
| `goodsReceiptLine.documentAttachments.organizationId` | `string` | yes | - |
| `goodsReceiptLine.documentAttachments.storedObjectId` | `string` | yes | - |
| `goodsReceiptLine.documentAttachments.documentType` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.caption` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.goodsReceiptId` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.goodsReceiptLineId` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.stockLotId` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.productionBatchId` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.productionOperationId` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.productionQcCheckpointId` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.uploadedByUserId` | `JsonValue` | yes | - |
| `goodsReceiptLine.documentAttachments.createdAt` | `string` | yes | - |
| `goodsReceiptLine.documentAttachments.updatedAt` | `string` | yes | - |
| `goodsReceiptLine.documentAttachments.} & { storedObject` | `JsonValue` | no | - |
| `goodsReceiptLine.goodsReceipt` | `{ documentAttachments: ({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentTyp...` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments` | `({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentType: JsonValue; caption: ...` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.storedObject` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.} & { id` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.organizationId` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.storedObjectId` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.documentType` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.caption` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.goodsReceiptId` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.goodsReceiptLineId` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.stockLotId` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.productionBatchId` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.productionOperationId` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.productionQcCheckpointId` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.uploadedByUserId` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.createdAt` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.updatedAt` | `JsonValue` | yes | - |
| `goodsReceiptLine.goodsReceipt.documentAttachments.} & { storedObject` | `JsonValue` | no | - |
| `goodsReceiptLine.goodsReceipt.acceptedAt` | `string` | yes | nullable |
| `goodsReceiptLine.goodsReceipt.deliveredAt` | `string` | yes | - |
| `goodsReceiptLine.goodsReceipt.id` | `string` | yes | - |
| `goodsReceiptLine.goodsReceipt.packingSlipNumber` | `string` | yes | nullable |
| `goodsReceiptLine.goodsReceipt.purchaseOrder` | `{ id: string; poNumber: string; status: "CANCELLED" \| "DRAFT" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "SUBMITTED"; supplierId: string; }` | yes | - |
| `goodsReceiptLine.goodsReceipt.purchaseOrder.id` | `string` | yes | - |
| `goodsReceiptLine.goodsReceipt.purchaseOrder.poNumber` | `string` | yes | - |
| `goodsReceiptLine.goodsReceipt.purchaseOrder.status` | `"CANCELLED" \| "DRAFT" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "SUBMITTED"` | yes | enum: CANCELLED, DRAFT, PARTIALLY_RECEIVED, RECEIVED, SUBMITTED |
| `goodsReceiptLine.goodsReceipt.purchaseOrder.supplierId` | `string` | yes | - |
| `goodsReceiptLine.goodsReceipt.receiptNumber` | `string` | yes | - |
| `goodsReceiptLine.goodsReceipt.status` | `"ACCEPTED" \| "CANCELLED" \| "PARTIALLY_ACCEPTED" \| "PENDING_QC" \| "QC_COMPLETED" \| "QC_IN_PROGRESS" \| "REJECTED"` | yes | enum: ACCEPTED, CANCELLED, PARTIALLY_ACCEPTED, PENDING_QC, QC_COMPLETED, QC_IN_PROGRESS, REJECTED |
| `item` | `{ id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; unitOfMeasure: string; }` | yes | - |
| `item.id` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.sku` | `string` | yes | - |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.unitOfMeasure` | `string` | yes | - |
| `location` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `location.code` | `string` | yes | - |
| `location.id` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `location.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `producedFromBatches` | `({ actualOutputQty: number; batchNumber: string; completedAt: null \| string; id: string; location: { code: string; id: string; name: stri...` | yes | - |
| `producedFromBatches.actualOutputQty` | `number` | yes | - |
| `producedFromBatches.batchNumber` | `string` | yes | - |
| `producedFromBatches.completedAt` | `string` | yes | nullable |
| `producedFromBatches.id` | `string` | yes | - |
| `producedFromBatches.location` | `{ code: string; id: string; name: string; }` | yes | - |
| `producedFromBatches.location.code` | `string` | yes | - |
| `producedFromBatches.location.id` | `string` | yes | - |
| `producedFromBatches.location.name` | `string` | yes | - |
| `producedFromBatches.name` | `string` | yes | nullable |
| `producedFromBatches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `productionConsumptions` | `(({ pack: null \| { code: string; id: string; name: string; unitOfMeasure: string; unitsPerPack: number; }; productionBatch: { actualOutpu...` | yes | - |
| `quarantineHolds` | `({ id: string; organizationId: string; goodsReceiptId: string; goodsReceiptLineId: string; itemId: string; locationId: string; stockLotId...` | yes | - |
| `quarantineHolds.id` | `string` | yes | - |
| `quarantineHolds.organizationId` | `string` | yes | - |
| `quarantineHolds.goodsReceiptId` | `string` | yes | - |
| `quarantineHolds.goodsReceiptLineId` | `string` | yes | - |
| `quarantineHolds.itemId` | `string` | yes | - |
| `quarantineHolds.locationId` | `string` | yes | - |
| `quarantineHolds.stockLotId` | `string` | yes | nullable |
| `quarantineHolds.quantityBase` | `number` | yes | - |
| `quarantineHolds.resolvedBaseQty` | `number` | yes | - |
| `quarantineHolds.status` | `"CLAIMED" \| "OPEN" \| "RELEASED_TO_STOCK" \| "RETURNED_TO_SUPPLIER" \| "SCRAPPED"` | yes | enum: CLAIMED, OPEN, RELEASED_TO_STOCK, RETURNED_TO_SUPPLIER, SCRAPPED |
| `quarantineHolds.reasonCode` | `string` | yes | nullable |
| `quarantineHolds.notes` | `string` | yes | nullable |
| `quarantineHolds.resolutionNotes` | `string` | yes | nullable |
| `quarantineHolds.resolvedByUserId` | `string` | yes | nullable |
| `quarantineHolds.resolvedAt` | `string` | yes | nullable |
| `quarantineHolds.createdAt` | `string` | yes | - |
| `quarantineHolds.updatedAt` | `string` | yes | - |
| `supplier` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `supplier.code` | `string` | yes | - |
| `supplier.id` | `string` | yes | - |
| `supplier.name` | `string` | yes | - |
| `supplierItem` | `{ id: string; supplierSku: null \| string; unitCostCents: number; }` | yes | nullable |
| `supplierItem.id` | `string` | yes | - |
| `supplierItem.supplierSku` | `string` | yes | nullable |
| `supplierItem.unitCostCents` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.getLotTraceability("lotId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/lots/{lotId}/traceability" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/inventory/lots/:lotId/files

### List Lot Files

- SDK Method: `sdk.inventory.listLotFiles`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `lotId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `stockLotId` | `string` | yes | - |
| `lotNumber` | `string` | yes | - |
| `items` | `(({ storedObject: { createdAt: string; entityId: null \| string; entityType: "CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECE...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.listLotFiles("lotId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/lots/{lotId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/lots/:lotId/files

### Add Lot File

- SDK Method: `sdk.inventory.addLotFile`
- Auth Mode: `organization`
- Required Permissions: `inventory:[adjust]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `lotId` | `string` |

#### Request Body

`unknown`

#### Response Type

```ts
({ storedObject: { createdAt: string; entityId: null | string; entityType: "CUSTOMER" | "DELIVERY_PROOF" | "GOODS_RECEIPT" | "GOODS_RECEIPT_LINE" | "ITEM" | "ORDER" | "ORGANIZATION" | "PAYMENT_RECEIPT" | "PRODUCTION_BATCH" | "PRODUCTION_OPERATION" | "PRODUCTION_QC_CHECKPOINT" | "PURCHASE_ORDER" | "REPORT_RUN" | "SALES_INVOICE" | "STOCK_LOT" | "SUPPLIER" | "THIRD_PARTY_SHIPMENT" | "VENDOR_BILL"; id: string; mimeType: string; originalName: string; sizeBytes: number; status: "DELETED" | "PENDING" | "READY"; }; }) & ({ id: string; organizationId: string; storedObjectId: string; documentType: "B...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.addLotFile("lotId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/lots/{lotId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/inventory/lots/:lotId/files/:attachmentId

### Remove Lot File

- SDK Method: `sdk.inventory.removeLotFile`
- Auth Mode: `organization`
- Required Permissions: `inventory:[adjust]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `lotId` | `string` |
| `attachmentId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.removeLotFile("lotId", "attachmentId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/inventory/lots/{lotId}/files/{attachmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/adjustments

### Adjust Stock

- SDK Method: `sdk.inventory.adjustStock`
- Auth Mode: `organization`
- Required Permissions: `inventory:[adjust]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `quantityDelta` | `number` | yes | - |
| `reason` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `balance` | `{ id: string; organizationId: string; itemId: string; locationId: string; onHandQty: number; reservedQty: number; onHandQtyDecimal: strin...` | yes | - |
| `balance.id` | `string` | yes | - |
| `balance.organizationId` | `string` | yes | - |
| `balance.itemId` | `string` | yes | - |
| `balance.locationId` | `string` | yes | - |
| `balance.onHandQty` | `number` | yes | - |
| `balance.reservedQty` | `number` | yes | - |
| `balance.onHandQtyDecimal` | `string \| number` | yes | - |
| `balance.reservedQtyDecimal` | `string \| number` | yes | - |
| `balance.reorderPointOverride` | `number` | yes | nullable |
| `balance.targetStockQtyOverride` | `number` | yes | nullable |
| `balance.lowStockAlertsEnabled` | `boolean` | yes | - |
| `balance.updatedAt` | `string` | yes | - |
| `balance.availableQty` | `number` | yes | - |
| `movement` | `{ id: string; organizationId: string; itemId: string; locationId: string; type: "ADJUSTMENT" \| "CONVERSION_LOSS" \| "EXPIRY_WRITEOFF" \| "P...` | yes | - |
| `movement.id` | `string` | yes | - |
| `movement.organizationId` | `string` | yes | - |
| `movement.itemId` | `string` | yes | - |
| `movement.locationId` | `string` | yes | - |
| `movement.type` | `"ADJUSTMENT" \| "CONVERSION_LOSS" \| "EXPIRY_WRITEOFF" \| "PRODUCTION_CONSUMPTION" \| "PRODUCTION_OUTPUT" \| "RECEIPT" \| "REPACK_IN" \| "REPACK...` | yes | enum: ADJUSTMENT, CONVERSION_LOSS, EXPIRY_WRITEOFF, PRODUCTION_CONSUMPTION, PRODUCTION_OUTPUT, RECEIPT, REPACK_IN, REPACK_OUT, SALE, SALE_RETURN, TRANSFER_IN, TRANSFER_OUT |
| `movement.quantityDelta` | `number` | yes | - |
| `movement.balanceAfter` | `number` | yes | - |
| `movement.quantityDeltaDecimal` | `string \| number` | yes | nullable |
| `movement.balanceAfterDecimal` | `string \| number` | yes | nullable |
| `movement.enteredQtyDecimal` | `string \| number` | yes | nullable |
| `movement.unitId` | `string` | yes | nullable |
| `movement.unitCode` | `string` | yes | nullable |
| `movement.stockLotId` | `string` | yes | nullable |
| `movement.referenceType` | `string` | yes | nullable |
| `movement.referenceId` | `string` | yes | nullable |
| `movement.reason` | `string` | yes | nullable |
| `movement.actorUserId` | `string` | yes | nullable |
| `movement.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.adjustStock({
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "quantityDelta": 10,
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/adjustments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "quantityDelta": 10,
  "reason": "string"
}'
```

## GET /api/v1/inventory/transfer-requests

### List Transfer Requests

- SDK Method: `sdk.inventory.listTransferRequests`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"APPROVED" \| "CANCELLED" \| "CONVERTED" \| "DRAFT" \| "REJECTED" \| "SUBMITTED"` | no | enum: APPROVED, CANCELLED, CONVERTED, DRAFT, REJECTED, SUBMITTED |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `fromLocationId` | `string` | no | - |
| `toLocationId` | `string` | no | - |
| `departmentId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ department: null \| { code: string; id: string; name: string; }; fromLocation: { code: string; id: string; name: string; type: "RETAIL...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.listTransferRequests({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/transfer-requests" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/transfer-requests

### Create Transfer Request

- SDK Method: `sdk.inventory.createTransferRequest`
- Auth Mode: `organization`
- Required Permissions: `inventory:[transfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `requestNumber` | `string` | no | - |
| `fromLocationId` | `string` | yes | - |
| `toLocationId` | `string` | yes | - |
| `departmentId` | `string` | no | nullable |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `neededByAt` | `string` | no | nullable |
| `reason` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `submitImmediately` | `boolean` | no | - |
| `lines` | `({ itemId: string; requestedQty: number; notes?: null \| string; })[]` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.requestedQty` | `number` | yes | - |
| `lines.notes` | `string` | no | nullable |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { allowNegativeStock: boolean; id: string; name: string; sku: string; trackInventory: boolean; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; transferRequestId: string; itemId: string; requestedQty: number; approvedQty: null | number; notes: null | string; createdAt: string; updatedAt: string; }))[]; toLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; tr...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.createTransferRequest({
  "requestNumber": "string",
  "fromLocationId": "fromlocation_01J9XYZ",
  "toLocationId": "tolocation_01J9XYZ",
  "departmentId": "department_01J9XYZ",
  "priority": "HIGH"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/transfer-requests" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "requestNumber": "string",
  "fromLocationId": "fromlocation_01J9XYZ",
  "toLocationId": "tolocation_01J9XYZ",
  "departmentId": "department_01J9XYZ",
  "priority": "HIGH"
}'
```

## GET /api/v1/inventory/transfer-requests/:requestId

### Get Transfer Request

- SDK Method: `sdk.inventory.getTransferRequest`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `requestId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `requestNumber` | `string` | yes | - |
| `fromLocationId` | `string` | yes | - |
| `toLocationId` | `string` | yes | - |
| `departmentId` | `string` | yes | nullable |
| `status` | `"APPROVED" \| "CANCELLED" \| "CONVERTED" \| "DRAFT" \| "REJECTED" \| "SUBMITTED"` | yes | enum: APPROVED, CANCELLED, CONVERTED, DRAFT, REJECTED, SUBMITTED |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | yes | enum: HIGH, LOW, NORMAL, URGENT |
| `neededByAt` | `string` | yes | nullable |
| `reason` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `requestedByUserId` | `string` | yes | nullable |
| `submittedByUserId` | `string` | yes | nullable |
| `submittedAt` | `string` | yes | nullable |
| `reviewedByUserId` | `string` | yes | nullable |
| `reviewedAt` | `string` | yes | nullable |
| `decisionNote` | `string` | yes | nullable |
| `cancelledByUserId` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `cancellationReason` | `string` | yes | nullable |
| `convertedTransferId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `lines` | `({ id: string; organizationId: string; transferRequestId: string; itemId: string; requestedQty: number; approvedQty: null \| number; notes...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.organizationId` | `string` | yes | - |
| `lines.transferRequestId` | `string` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.requestedQty` | `number` | yes | - |
| `lines.approvedQty` | `number` | yes | nullable |
| `lines.notes` | `string` | yes | nullable |
| `lines.createdAt` | `string` | yes | - |
| `lines.updatedAt` | `string` | yes | - |
| `lines.sourceOnHandQty` | `number` | yes | - |
| `lines.sourceReservedQty` | `number` | yes | - |
| `lines.sourceAvailableQty` | `number` | yes | - |
| `lines.item` | `{ allowNegativeStock: boolean; id: string; name: string; sku: string; trackInventory: boolean; unitOfMeasure: string; }` | yes | - |
| `lines.item.allowNegativeStock` | `boolean` | yes | - |
| `lines.item.id` | `string` | yes | - |
| `lines.item.name` | `string` | yes | - |
| `lines.item.sku` | `string` | yes | - |
| `lines.item.trackInventory` | `boolean` | yes | - |
| `lines.item.unitOfMeasure` | `string` | yes | - |
| `department` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `department.code` | `string` | yes | - |
| `department.id` | `string` | yes | - |
| `department.name` | `string` | yes | - |
| `fromLocation` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `fromLocation.code` | `string` | yes | - |
| `fromLocation.id` | `string` | yes | - |
| `fromLocation.name` | `string` | yes | - |
| `fromLocation.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `toLocation` | `{ code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }` | yes | - |
| `toLocation.code` | `string` | yes | - |
| `toLocation.id` | `string` | yes | - |
| `toLocation.name` | `string` | yes | - |
| `toLocation.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `transfers` | `({ createdAt: string; dispatchedAt: null \| string; id: string; isStockReserved: boolean; receivedAt: null \| string; status: "CANCELLED" \|...` | yes | - |
| `transfers.createdAt` | `string` | yes | - |
| `transfers.dispatchedAt` | `string` | yes | nullable |
| `transfers.id` | `string` | yes | - |
| `transfers.isStockReserved` | `boolean` | yes | - |
| `transfers.receivedAt` | `string` | yes | nullable |
| `transfers.status` | `"CANCELLED" \| "DRAFT" \| "IN_TRANSIT" \| "PARTIALLY_DISPATCHED" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "RECEIVED_WITH_VARIANCE"` | yes | enum: CANCELLED, DRAFT, IN_TRANSIT, PARTIALLY_DISPATCHED, PARTIALLY_RECEIVED, RECEIVED, RECEIVED_WITH_VARIANCE |
| `transfers.transferNumber` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.getTransferRequest("requestId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/transfer-requests/{requestId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/inventory/transfer-requests/:requestId

### Update Transfer Request

- SDK Method: `sdk.inventory.updateTransferRequest`
- Auth Mode: `organization`
- Required Permissions: `inventory:[transfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `requestId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `departmentId` | `string` | no | nullable |
| `neededByAt` | `string` | no | nullable |
| `reason` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; requestedQty: number; notes?: null \| string; })[]` | no | - |
| `lines.itemId` | `string` | yes | - |
| `lines.requestedQty` | `number` | yes | - |
| `lines.notes` | `string` | no | nullable |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { allowNegativeStock: boolean; id: string; name: string; sku: string; trackInventory: boolean; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; transferRequestId: string; itemId: string; requestedQty: number; approvedQty: null | number; notes: null | string; createdAt: string; updatedAt: string; }))[]; toLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; tr...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.updateTransferRequest("requestId", {
  "priority": "HIGH",
  "departmentId": "department_01J9XYZ",
  "neededByAt": "2026-12-31T00:00:00.000Z",
  "reason": "string",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/inventory/transfer-requests/{requestId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "priority": "HIGH",
  "departmentId": "department_01J9XYZ",
  "neededByAt": "2026-12-31T00:00:00.000Z",
  "reason": "string",
  "notes": "string"
}'
```

## POST /api/v1/inventory/transfer-requests/:requestId/submit

### Submit Transfer Request

- SDK Method: `sdk.inventory.submitTransferRequest`
- Auth Mode: `organization`
- Required Permissions: `inventory:[transfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `requestId` | `string` |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { allowNegativeStock: boolean; id: string; name: string; sku: string; trackInventory: boolean; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; transferRequestId: string; itemId: string; requestedQty: number; approvedQty: null | number; notes: null | string; createdAt: string; updatedAt: string; }))[]; toLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; tr...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.submitTransferRequest("requestId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/transfer-requests/{requestId}/submit" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/transfer-requests/:requestId/approve

### Approve Transfer Request

- SDK Method: `sdk.inventory.approveTransferRequest`
- Auth Mode: `organization`
- Required Permissions: `inventory:[approveTransfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `requestId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `decisionNote` | `string` | no | nullable |
| `transferNumber` | `string` | no | - |
| `transferNotes` | `string` | no | nullable |
| `lineApprovals` | `({ itemId: string; approvedQty: number; notes?: null \| string; })[]` | no | - |
| `lineApprovals.itemId` | `string` | yes | - |
| `lineApprovals.approvedQty` | `number` | yes | - |
| `lineApprovals.notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `request` | `({ department: null \| { code: string; id: string; name: string; }; fromLocation: { code: string; id: string; name: string; type: "RETAIL_...` | yes | - |
| `transfer` | `({ fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }; lines: ({ item: { id: JsonValue; name: ...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.approveTransferRequest("requestId", {
  "decisionNote": "string",
  "transferNumber": "string",
  "transferNotes": "string",
  "lineApprovals": [
    {
      "itemId": "item_01J9XYZ",
      "approvedQty": 10,
      "notes": "string"
    }
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/transfer-requests/{requestId}/approve" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "decisionNote": "string",
  "transferNumber": "string",
  "transferNotes": "string",
  "lineApprovals": [
    {
      "itemId": "item_01J9XYZ",
      "approvedQty": 10,
      "notes": "string"
    }
  ]
}'
```

## POST /api/v1/inventory/transfer-requests/:requestId/reject

### Reject Transfer Request

- SDK Method: `sdk.inventory.rejectTransferRequest`
- Auth Mode: `organization`
- Required Permissions: `inventory:[approveTransfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `requestId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `decisionNote` | `string` | no | nullable |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { allowNegativeStock: boolean; id: string; name: string; sku: string; trackInventory: boolean; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; transferRequestId: string; itemId: string; requestedQty: number; approvedQty: null | number; notes: null | string; createdAt: string; updatedAt: string; }))[]; toLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; tr...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.rejectTransferRequest("requestId", {
  "decisionNote": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/transfer-requests/{requestId}/reject" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "decisionNote": "string"
}'
```

## POST /api/v1/inventory/transfer-requests/:requestId/cancel

### Cancel Transfer Request

- SDK Method: `sdk.inventory.cancelTransferRequest`
- Auth Mode: `organization`
- Required Permissions: `inventory:[transfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `requestId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { allowNegativeStock: boolean; id: string; name: string; sku: string; trackInventory: boolean; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; transferRequestId: string; itemId: string; requestedQty: number; approvedQty: null | number; notes: null | string; createdAt: string; updatedAt: string; }))[]; toLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; tr...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.cancelTransferRequest("requestId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/transfer-requests/{requestId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/inventory/transfers

### List Transfers

- SDK Method: `sdk.inventory.listTransfers`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CANCELLED" \| "DRAFT" \| "IN_TRANSIT" \| "PARTIALLY_DISPATCHED" \| "PARTIALLY_RECEIVED" \| "RECEIVED" \| "RECEIVED_WITH_VARIANCE"` | no | enum: CANCELLED, DRAFT, IN_TRANSIT, PARTIALLY_DISPATCHED, PARTIALLY_RECEIVED, RECEIVED, RECEIVED_WITH_VARIANCE |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `fromLocationId` | `string` | no | - |
| `toLocationId` | `string` | no | - |
| `transferRequestId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }; lines: ({ item: JsonValue; } & { id: J...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.listTransfers({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/transfers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/transfers

### Create Transfer

- SDK Method: `sdk.inventory.createTransfer`
- Auth Mode: `organization`
- Required Permissions: `inventory:[transfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `transferNumber` | `string` | no | - |
| `fromLocationId` | `string` | yes | - |
| `toLocationId` | `string` | yes | - |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `notes` | `string` | no | - |
| `packingNotes` | `string` | no | - |
| `reserveStock` | `boolean` | no | - |
| `lines` | `{ itemId: string; quantity: number; }[]` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |

#### Response Type

```ts
({ fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; stockTransferId: string; itemId: string; quantity: number; requestedQty: null | number; approvedQty: number; reservedQty: number; dispatchedQty: number; receivedQty: number; damagedOrLostQty: number; varianceReason: "DAMAGED_IN_TRANSIT" | "EXPIRED_ON_ARRIVAL" | "MISPICKED" | "NONE" | "OTHER" | "SHORT_SHIPPED"; varianceNotes: null | string; createdAt: string; updatedAt: s...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.createTransfer({
  "transferNumber": "string",
  "fromLocationId": "fromlocation_01J9XYZ",
  "toLocationId": "tolocation_01J9XYZ",
  "priority": "HIGH",
  "notes": "string",
  "lines": [
    {
      "itemId": "item_01J9XYZ",
      "quantity": 10
    }
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/transfers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "transferNumber": "string",
  "fromLocationId": "fromlocation_01J9XYZ",
  "toLocationId": "tolocation_01J9XYZ",
  "priority": "HIGH",
  "notes": "string",
  "lines": [
    {
      "itemId": "item_01J9XYZ",
      "quantity": 10
    }
  ]
}'
```

## GET /api/v1/inventory/transfers/:transferId

### Get Transfer

- SDK Method: `sdk.inventory.getTransfer`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transferId` | `string` |

#### Response Type

```ts
({ fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; stockTransferId: string; itemId: string; quantity: number; requestedQty: null | number; approvedQty: number; reservedQty: number; dispatchedQty: number; receivedQty: number; damagedOrLostQty: number; varianceReason: "DAMAGED_IN_TRANSIT" | "EXPIRED_ON_ARRIVAL" | "MISPICKED" | "NONE" | "OTHER" | "SHORT_SHIPPED"; varianceNotes: null | string; createdAt: string; updatedAt: s...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.getTransfer("transferId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/transfers/{transferId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/inventory/transfers/:transferId/packing-list

### Get Transfer Packing List

- SDK Method: `sdk.inventory.getTransferPackingList`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transferId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `generatedAt` | `string` | yes | - |
| `organization` | `{ id: string; name: string; }` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `transfer` | `{ id: string; transferNumber: string; status: string; priority: string; isStockReserved: boolean; notes: null \| string; packingNotes: nul...` | yes | - |
| `transfer.id` | `string` | yes | - |
| `transfer.transferNumber` | `string` | yes | - |
| `transfer.status` | `string` | yes | - |
| `transfer.priority` | `string` | yes | - |
| `transfer.isStockReserved` | `boolean` | yes | - |
| `transfer.notes` | `string` | yes | nullable |
| `transfer.packingNotes` | `string` | yes | nullable |
| `transfer.carrierName` | `string` | yes | nullable |
| `transfer.vehicleNumber` | `string` | yes | nullable |
| `transfer.trackingNumber` | `string` | yes | nullable |
| `transfer.sealNumber` | `string` | yes | nullable |
| `transfer.packageCount` | `number` | yes | nullable |
| `transfer.totalWeightKg` | `number` | yes | nullable |
| `transfer.createdAt` | `string` | yes | - |
| `transfer.reservedAt` | `string` | yes | nullable |
| `transfer.dispatchedAt` | `string` | yes | nullable |
| `transfer.receivedAt` | `string` | yes | nullable |
| `transfer.closedAt` | `string` | yes | nullable |
| `transfer.cancelledAt` | `string` | yes | nullable |
| `transferRequest` | `{ id: string; requestNumber: string; priority: string; neededByAt: null \| string; reason: null \| string; }` | yes | nullable |
| `transferRequest.id` | `string` | yes | - |
| `transferRequest.requestNumber` | `string` | yes | - |
| `transferRequest.priority` | `string` | yes | - |
| `transferRequest.neededByAt` | `string` | yes | nullable |
| `transferRequest.reason` | `string` | yes | nullable |
| `fromLocation` | `{ id: string; code: string; name: string; type: string; addressLine1: null \| string; addressLine2: null \| string; city: null \| string; st...` | yes | - |
| `fromLocation.id` | `string` | yes | - |
| `fromLocation.code` | `string` | yes | - |
| `fromLocation.name` | `string` | yes | - |
| `fromLocation.type` | `string` | yes | - |
| `fromLocation.addressLine1` | `string` | yes | nullable |
| `fromLocation.addressLine2` | `string` | yes | nullable |
| `fromLocation.city` | `string` | yes | nullable |
| `fromLocation.state` | `string` | yes | nullable |
| `fromLocation.postalCode` | `string` | yes | nullable |
| `fromLocation.country` | `string` | yes | nullable |
| `fromLocation.phone` | `string` | yes | nullable |
| `fromLocation.email` | `string` | yes | nullable |
| `toLocation` | `{ id: string; code: string; name: string; type: string; addressLine1: null \| string; addressLine2: null \| string; city: null \| string; st...` | yes | - |
| `toLocation.id` | `string` | yes | - |
| `toLocation.code` | `string` | yes | - |
| `toLocation.name` | `string` | yes | - |
| `toLocation.type` | `string` | yes | - |
| `toLocation.addressLine1` | `string` | yes | nullable |
| `toLocation.addressLine2` | `string` | yes | nullable |
| `toLocation.city` | `string` | yes | nullable |
| `toLocation.state` | `string` | yes | nullable |
| `toLocation.postalCode` | `string` | yes | nullable |
| `toLocation.country` | `string` | yes | nullable |
| `toLocation.phone` | `string` | yes | nullable |
| `toLocation.email` | `string` | yes | nullable |
| `totals` | `{ lineCount: number; totalRequestedQty: number; totalApprovedQty: number; totalReservedQty: number; totalDispatchedQty: number; totalRece...` | yes | - |
| `totals.lineCount` | `number` | yes | - |
| `totals.totalRequestedQty` | `number` | yes | - |
| `totals.totalApprovedQty` | `number` | yes | - |
| `totals.totalReservedQty` | `number` | yes | - |
| `totals.totalDispatchedQty` | `number` | yes | - |
| `totals.totalReceivedQty` | `number` | yes | - |
| `totals.totalDamagedOrLostQty` | `number` | yes | - |
| `totals.totalRemainingToDispatchQty` | `number` | yes | - |
| `totals.totalInTransitQty` | `number` | yes | - |
| `lines` | `({ lineNumber: number; lineId: string; itemId: string; sku: string; name: string; unitOfMeasure: string; requestedQty: null \| number; app...` | yes | - |
| `lines.lineNumber` | `number` | yes | - |
| `lines.lineId` | `string` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.unitOfMeasure` | `string` | yes | - |
| `lines.requestedQty` | `number` | yes | nullable |
| `lines.approvedQty` | `number` | yes | - |
| `lines.reservedQty` | `number` | yes | - |
| `lines.dispatchedQty` | `number` | yes | - |
| `lines.receivedQty` | `number` | yes | - |
| `lines.damagedOrLostQty` | `number` | yes | - |
| `lines.remainingToDispatchQty` | `number` | yes | - |
| `lines.inTransitQty` | `number` | yes | - |
| `lines.varianceReason` | `string` | yes | - |
| `lines.varianceNotes` | `string` | yes | nullable |
| `lines.lots` | `({ stockLotId: string; lotNumber: string; batchCode: null \| string; expiresAt: null \| string; quantity: number; source: "ALLOCATED" \| "SU...` | yes | - |
| `lines.lots.stockLotId` | `string` | yes | - |
| `lines.lots.lotNumber` | `string` | yes | - |
| `lines.lots.batchCode` | `string` | yes | nullable |
| `lines.lots.expiresAt` | `string` | yes | nullable |
| `lines.lots.quantity` | `number` | yes | - |
| `lines.lots.source` | `"ALLOCATED" \| "SUGGESTED"` | yes | enum: ALLOCATED, SUGGESTED |

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.getTransferPackingList("transferId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/transfers/{transferId}/packing-list" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/inventory/transfers/:transferId/packing-list/download

### Download Transfer Packing List

- SDK Method: `sdk.inventory.downloadTransferPackingList`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transferId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `format` | `"csv" \| "pdf"` | no | enum: csv, pdf |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.downloadTransferPackingList("transferId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/transfers/{transferId}/packing-list/download" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/transfers/:transferId/dispatch

### Dispatch Transfer

- SDK Method: `sdk.inventory.dispatchTransfer`
- Auth Mode: `organization`
- Required Permissions: `inventory:[transfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transferId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `lines` | `{ itemId: string; dispatchQty: number; lotAllocations?: { stockLotId: JsonValue; quantity: JsonValue; }[]; }[]` | no | - |
| `lines.itemId` | `string` | yes | - |
| `lines.dispatchQty` | `number` | yes | - |
| `lines.lotAllocations` | `{ stockLotId: JsonValue; quantity: JsonValue; }[]` | no | - |
| `lines.lotAllocations.stockLotId` | `JsonValue` | yes | - |
| `lines.lotAllocations.quantity` | `JsonValue` | yes | - |
| `closeRemainingReservation` | `boolean` | no | - |
| `carrierName` | `string` | no | nullable |
| `vehicleNumber` | `string` | no | nullable |
| `trackingNumber` | `string` | no | nullable |
| `sealNumber` | `string` | no | nullable |
| `packageCount` | `number` | no | nullable |
| `totalWeightKg` | `number` | no | nullable |
| `packingNotes` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; stockTransferId: string; itemId: string; quantity: number; requestedQty: null | number; approvedQty: number; reservedQty: number; dispatchedQty: number; receivedQty: number; damagedOrLostQty: number; varianceReason: "DAMAGED_IN_TRANSIT" | "EXPIRED_ON_ARRIVAL" | "MISPICKED" | "NONE" | "OTHER" | "SHORT_SHIPPED"; varianceNotes: null | string; createdAt: string; updatedAt: s...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.dispatchTransfer("transferId", {
  "lines": [
    {
      "itemId": "item_01J9XYZ",
      "dispatchQty": 10,
      "lotAllocations": [
        {}
      ]
    }
  ],
  "closeRemainingReservation": true,
  "carrierName": "Acme Operations",
  "vehicleNumber": "string",
  "trackingNumber": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/transfers/{transferId}/dispatch" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "lines": [
    {
      "itemId": "item_01J9XYZ",
      "dispatchQty": 10,
      "lotAllocations": [
        {}
      ]
    }
  ],
  "closeRemainingReservation": true,
  "carrierName": "Acme Operations",
  "vehicleNumber": "string",
  "trackingNumber": "string"
}'
```

## POST /api/v1/inventory/transfers/:transferId/receive

### Receive Transfer

- SDK Method: `sdk.inventory.receiveTransfer`
- Auth Mode: `organization`
- Required Permissions: `inventory:[transfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transferId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `lines` | `({ itemId: string; receivedGoodQty: number; damagedQty?: number; varianceReason?: "DAMAGED_IN_TRANSIT" \| "EXPIRED_ON_ARRIVAL" \| "MISPICKE...` | no | - |
| `lines.itemId` | `string` | yes | - |
| `lines.receivedGoodQty` | `number` | yes | - |
| `lines.damagedQty` | `number` | no | - |
| `lines.varianceReason` | `"DAMAGED_IN_TRANSIT" \| "EXPIRED_ON_ARRIVAL" \| "MISPICKED" \| "NONE" \| "OTHER" \| "SHORT_SHIPPED"` | no | enum: DAMAGED_IN_TRANSIT, EXPIRED_ON_ARRIVAL, MISPICKED, NONE, OTHER, SHORT_SHIPPED |
| `lines.varianceNotes` | `string` | no | nullable |
| `closeWithVariance` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; stockTransferId: string; itemId: string; quantity: number; requestedQty: null | number; approvedQty: number; reservedQty: number; dispatchedQty: number; receivedQty: number; damagedOrLostQty: number; varianceReason: "DAMAGED_IN_TRANSIT" | "EXPIRED_ON_ARRIVAL" | "MISPICKED" | "NONE" | "OTHER" | "SHORT_SHIPPED"; varianceNotes: null | string; createdAt: string; updatedAt: s...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.receiveTransfer("transferId", {
  "lines": "string",
  "closeWithVariance": true,
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/transfers/{transferId}/receive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "lines": "string",
  "closeWithVariance": true,
  "notes": "string"
}'
```

## POST /api/v1/inventory/transfers/:transferId/cancel

### Cancel Transfer

- SDK Method: `sdk.inventory.cancelTransfer`
- Auth Mode: `organization`
- Required Permissions: `inventory:[transfer]`
- Controller: `InventoryController` (`apps/api/src/locations/inventory.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transferId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Type

```ts
({ fromLocation: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; lines: ({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; } & ({ id: string; organizationId: string; stockTransferId: string; itemId: string; quantity: number; requestedQty: null | number; approvedQty: number; reservedQty: number; dispatchedQty: number; receivedQty: number; damagedOrLostQty: number; varianceReason: "DAMAGED_IN_TRANSIT" | "EXPIRED_ON_ARRIVAL" | "MISPICKED" | "NONE" | "OTHER" | "SHORT_SHIPPED"; varianceNotes: null | string; createdAt: string; updatedAt: s...
```

#### TypeScript SDK Example

```ts
const result = await sdk.inventory.cancelTransfer("transferId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/transfers/{transferId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```
