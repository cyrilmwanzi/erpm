# Goods Receiving API Reference

> Scace REST API namespace `sdk.deliveries` (Supply Chain & Production) — 13 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.deliveries`
- HTML URL: https://docs.scace.io/api/deliveries
- Markdown URL: https://docs.scace.io/api/deliveries.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/deliveries` | `sdk.deliveries.listDeliveries` | organization |
| GET | `/api/v1/deliveries/quarantine` | `sdk.deliveries.listQuarantineHolds` | organization |
| POST | `/api/v1/deliveries/quarantine/:holdId/resolve` | `sdk.deliveries.resolveQuarantineHold` | organization |
| GET | `/api/v1/deliveries/claims` | `sdk.deliveries.listSupplierClaims` | organization |
| PATCH | `/api/v1/deliveries/claims/:claimId` | `sdk.deliveries.updateSupplierClaim` | organization |
| GET | `/api/v1/deliveries/:deliveryId` | `sdk.deliveries.getDelivery` | organization |
| POST | `/api/v1/deliveries/:deliveryId/qc` | `sdk.deliveries.submitQcInspection` | organization |
| POST | `/api/v1/deliveries/:deliveryId/accept` | `sdk.deliveries.acceptDelivery` | organization |
| GET | `/api/v1/deliveries/:deliveryId/files` | `sdk.deliveries.listDeliveryFiles` | organization |
| POST | `/api/v1/deliveries/:deliveryId/files` | `sdk.deliveries.addDeliveryFile` | organization |
| POST | `/api/v1/deliveries/:deliveryId/lines/:lineId/files` | `sdk.deliveries.addDeliveryLineFile` | organization |
| DELETE | `/api/v1/deliveries/:deliveryId/files/:attachmentId` | `sdk.deliveries.removeDeliveryFile` | organization |
| POST | `/api/v1/deliveries/:deliveryId/cancel` | `sdk.deliveries.cancelDelivery` | organization |

## GET /api/v1/deliveries

### List Deliveries

- SDK Method: `sdk.deliveries.listDeliveries`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[read]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `purchaseOrderId` | `string` | no | - |
| `supplierId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `status` | `"ACCEPTED" \| "CANCELLED" \| "PARTIALLY_ACCEPTED" \| "PENDING_QC" \| "QC_COMPLETED" \| "QC_IN_PROGRESS" \| "REJECTED"` | no | enum: ACCEPTED, CANCELLED, PARTIALLY_ACCEPTED, PENDING_QC, QC_COMPLETED, QC_IN_PROGRESS, REJECTED |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ documentAttachments: ({ storedObject: JsonValue; } & { id: JsonValue; organizationId: JsonValue; storedObjectId: JsonValue; documentT...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.listDeliveries({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/deliveries" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/deliveries/quarantine

### List Quarantine Holds

- SDK Method: `sdk.deliveries.listQuarantineHolds`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[read]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CLAIMED" \| "OPEN" \| "RELEASED_TO_STOCK" \| "RETURNED_TO_SUPPLIER" \| "SCRAPPED"` | no | enum: CLAIMED, OPEN, RELEASED_TO_STOCK, RETURNED_TO_SUPPLIER, SCRAPPED |
| `itemId` | `string` | no | - |
| `goodsReceiptId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; goodsReceiptId: string; goodsReceiptLineId: string; itemId: string; locationId: string; stockLotId...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.goodsReceiptId` | `string` | yes | - |
| `items.goodsReceiptLineId` | `string` | yes | - |
| `items.itemId` | `string` | yes | - |
| `items.locationId` | `string` | yes | - |
| `items.stockLotId` | `string` | yes | nullable |
| `items.quantityBase` | `number` | yes | - |
| `items.resolvedBaseQty` | `number` | yes | - |
| `items.status` | `"CLAIMED" \| "OPEN" \| "RELEASED_TO_STOCK" \| "RETURNED_TO_SUPPLIER" \| "SCRAPPED"` | yes | enum: CLAIMED, OPEN, RELEASED_TO_STOCK, RETURNED_TO_SUPPLIER, SCRAPPED |
| `items.reasonCode` | `string` | yes | nullable |
| `items.notes` | `string` | yes | nullable |
| `items.resolutionNotes` | `string` | yes | nullable |
| `items.resolvedByUserId` | `string` | yes | nullable |
| `items.resolvedAt` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.remainingBaseQty` | `number` | yes | - |
| `items.goodsReceipt` | `{ id: string; purchaseOrderId: string; receiptNumber: string; }` | yes | - |
| `items.goodsReceipt.id` | `string` | yes | - |
| `items.goodsReceipt.purchaseOrderId` | `string` | yes | - |
| `items.goodsReceipt.receiptNumber` | `string` | yes | - |
| `items.item` | `{ id: string; name: string; sku: string; unitOfMeasure: string; }` | yes | - |
| `items.item.id` | `string` | yes | - |
| `items.item.name` | `string` | yes | - |
| `items.item.sku` | `string` | yes | - |
| `items.item.unitOfMeasure` | `string` | yes | - |
| `items.location` | `{ code: string; id: string; name: string; }` | yes | - |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `items.stockLot` | `{ batchCode: null \| string; expiresAt: null \| string; id: string; lotNumber: string; }` | yes | nullable |
| `items.stockLot.batchCode` | `string` | yes | nullable |
| `items.stockLot.expiresAt` | `string` | yes | nullable |
| `items.stockLot.id` | `string` | yes | - |
| `items.stockLot.lotNumber` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.listQuarantineHolds({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/deliveries/quarantine" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/deliveries/quarantine/:holdId/resolve

### Resolve Quarantine Hold

- SDK Method: `sdk.deliveries.resolveQuarantineHold`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[accept]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `holdId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `resolution` | `"RELEASE_TO_STOCK" \| "RETURN_TO_SUPPLIER" \| "SCRAP" \| "SUPPLIER_CLAIM"` | yes | enum: RELEASE_TO_STOCK, RETURN_TO_SUPPLIER, SCRAP, SUPPLIER_CLAIM |
| `packQty` | `number` | no | - |
| `looseBaseQty` | `number` | no | - |
| `baseQty` | `number` | no | - |
| `claimType` | `"CREDIT" \| "REPLACEMENT" \| "RETURN"` | no | enum: CREDIT, REPLACEMENT, RETURN |
| `resolutionNotes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `quarantineHold` | `{ id: string; organizationId: string; goodsReceiptId: string; goodsReceiptLineId: string; itemId: string; locationId: string; stockLotId:...` | yes | - |
| `quarantineHold.id` | `string` | yes | - |
| `quarantineHold.organizationId` | `string` | yes | - |
| `quarantineHold.goodsReceiptId` | `string` | yes | - |
| `quarantineHold.goodsReceiptLineId` | `string` | yes | - |
| `quarantineHold.itemId` | `string` | yes | - |
| `quarantineHold.locationId` | `string` | yes | - |
| `quarantineHold.stockLotId` | `string` | yes | nullable |
| `quarantineHold.quantityBase` | `number` | yes | - |
| `quarantineHold.resolvedBaseQty` | `number` | yes | - |
| `quarantineHold.status` | `"CLAIMED" \| "OPEN" \| "RELEASED_TO_STOCK" \| "RETURNED_TO_SUPPLIER" \| "SCRAPPED"` | yes | enum: CLAIMED, OPEN, RELEASED_TO_STOCK, RETURNED_TO_SUPPLIER, SCRAPPED |
| `quarantineHold.reasonCode` | `string` | yes | nullable |
| `quarantineHold.notes` | `string` | yes | nullable |
| `quarantineHold.resolutionNotes` | `string` | yes | nullable |
| `quarantineHold.resolvedByUserId` | `string` | yes | nullable |
| `quarantineHold.resolvedAt` | `string` | yes | nullable |
| `quarantineHold.createdAt` | `string` | yes | - |
| `quarantineHold.updatedAt` | `string` | yes | - |
| `quarantineHold.remainingBaseQty` | `number` | yes | - |
| `purchaseOrder` | `{ id: string; organizationId: string; poNumber: string; supplierId: string; locationId: string; status: "CANCELLED" \| "DRAFT" \| "PARTIALL...` | yes | - |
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
const result = await sdk.deliveries.resolveQuarantineHold("holdId", {
  "resolution": "RELEASE_TO_STOCK",
  "packQty": 10,
  "looseBaseQty": 10,
  "baseQty": 10,
  "claimType": "CREDIT"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/deliveries/quarantine/{holdId}/resolve" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "resolution": "RELEASE_TO_STOCK",
  "packQty": 10,
  "looseBaseQty": 10,
  "baseQty": 10,
  "claimType": "CREDIT"
}'
```

## GET /api/v1/deliveries/claims

### List Supplier Claims

- SDK Method: `sdk.deliveries.listSupplierClaims`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[read]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CLOSED" \| "CREDITED" \| "OPEN" \| "REPLACED" \| "SUBMITTED"` | no | enum: CLOSED, CREDITED, OPEN, REPLACED, SUBMITTED |
| `supplierId` | `string` | no | - |
| `purchaseOrderId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; purchaseOrder: { id: string; poNumber: string; status: "CANC...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.listSupplierClaims({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/deliveries/claims" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/deliveries/claims/:claimId

### Update Supplier Claim

- SDK Method: `sdk.deliveries.updateSupplierClaim`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[update]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `claimId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CLOSED" \| "CREDITED" \| "OPEN" \| "REPLACED" \| "SUBMITTED"` | yes | enum: CLOSED, CREDITED, OPEN, REPLACED, SUBMITTED |
| `claimAmountCents` | `number` | no | - |
| `resolutionNotes` | `string` | no | nullable |

#### Response Type

```ts
{ item: { id: string; name: string; sku: string; }; purchaseOrder: { id: string; poNumber: string; }; supplier: { code: string; id: string; name: string; }; } & ({ id: string; organizationId: string; claimNumber: string; supplierId: string; purchaseOrderId: string; goodsReceiptId: null | string; goodsReceiptLineId: null | string; itemId: string; claimType: "CREDIT" | "REPLACEMENT" | "RETURN"; status: "CLOSED" | "CREDITED" | "OPEN" | "REPLACED" | "SUBMITTED"; rejectedBaseQty: number; claimAmountCents: number; currency: string; reasonCode: null | string; notes: null | string; resolutionNotes:...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.updateSupplierClaim("claimId", {
  "status": "CLOSED",
  "claimAmountCents": 25000,
  "resolutionNotes": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/deliveries/claims/{claimId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "CLOSED",
  "claimAmountCents": 25000,
  "resolutionNotes": "string"
}'
```

## GET /api/v1/deliveries/:deliveryId

### Get Delivery

- SDK Method: `sdk.deliveries.getDelivery`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[read]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deliveryId` | `string` |

#### Response Type

```ts
({ documentAttachments: ({ storedObject: { createdAt: string; entityId: JsonValue; entityType: JsonValue; id: string; mimeType: string; originalName: string; sizeBytes: number; status: JsonValue; }; } & ({ id: string; organizationId: string; storedObjectId: string; documentType: "BILL_OF_LADING" | "COA" | "INSPECTION_REPORT" | "OTHER" | "PACKING_SLIP" | "POD_PHOTO" | "POD_SIGNATURE" | "QC_PHOTO" | "SAFETY_DATA_SHEET" | "SHIPPING_LABEL" | "SUPPLIER_INVOICE" | "WAYBILL"; caption: null | string; goodsReceiptId: null | string; goodsReceiptLineId: null | string; stockLotId: null | string; produc...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.getDelivery("deliveryId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/deliveries/{deliveryId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/deliveries/:deliveryId/qc

### Submit Qc Inspection

- SDK Method: `sdk.deliveries.submitQcInspection`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[qc]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deliveryId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `qcNotes` | `string` | no | nullable |
| `attachments` | `({ storedObjectId: string; documentType?: "BILL_OF_LADING" \| "COA" \| "INSPECTION_REPORT" \| "OTHER" \| "PACKING_SLIP" \| "POD_PHOTO" \| "POD_...` | no | - |
| `attachments.storedObjectId` | `string` | yes | - |
| `attachments.documentType` | `"BILL_OF_LADING" \| "COA" \| "INSPECTION_REPORT" \| "OTHER" \| "PACKING_SLIP" \| "POD_PHOTO" \| "POD_SIGNATURE" \| "QC_PHOTO" \| "SAFETY_DATA_SHE...` | no | enum: BILL_OF_LADING, COA, INSPECTION_REPORT, OTHER, PACKING_SLIP, POD_PHOTO, POD_SIGNATURE, QC_PHOTO, SAFETY_DATA_SHEET, SHIPPING_LABEL, SUPPLIER_INVOICE, WAYBILL |
| `attachments.caption` | `string` | no | nullable |
| `lines` | `({ deliveryLineId: string; accepted?: { packQty?: number; looseBaseQty?: number; baseQty?: number; }; acceptedBaseQty?: number; rejected?...` | yes | - |
| `lines.deliveryLineId` | `string` | yes | - |
| `lines.accepted` | `{ packQty?: number; looseBaseQty?: number; baseQty?: number; }` | no | - |
| `lines.accepted.packQty` | `number` | no | - |
| `lines.accepted.looseBaseQty` | `number` | no | - |
| `lines.accepted.baseQty` | `number` | no | - |
| `lines.acceptedBaseQty` | `number` | no | - |
| `lines.rejected` | `{ packQty?: number; looseBaseQty?: number; baseQty?: number; }` | no | - |
| `lines.rejected.packQty` | `number` | no | - |
| `lines.rejected.looseBaseQty` | `number` | no | - |
| `lines.rejected.baseQty` | `number` | no | - |
| `lines.rejectedBaseQty` | `number` | no | - |
| `lines.quarantined` | `{ packQty?: number; looseBaseQty?: number; baseQty?: number; }` | no | - |
| `lines.quarantined.packQty` | `number` | no | - |
| `lines.quarantined.looseBaseQty` | `number` | no | - |
| `lines.quarantined.baseQty` | `number` | no | - |
| `lines.quarantinedBaseQty` | `number` | no | - |
| `lines.rejectionDisposition` | `"QUARANTINE" \| "REOPEN_PO" \| "SCRAP" \| "SUPPLIER_CLAIM"` | no | enum: QUARANTINE, REOPEN_PO, SCRAP, SUPPLIER_CLAIM |
| `lines.defectReasonCode` | `string` | no | nullable |
| `lines.qcNotes` | `string` | no | nullable |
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
const result = await sdk.deliveries.submitQcInspection("deliveryId", {
  "qcNotes": "string",
  "attachments": "string",
  "lines": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/deliveries/{deliveryId}/qc" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "qcNotes": "string",
  "attachments": "string",
  "lines": "string"
}'
```

## POST /api/v1/deliveries/:deliveryId/accept

### Accept Delivery

- SDK Method: `sdk.deliveries.acceptDelivery`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[accept]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deliveryId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `acceptanceNotes` | `string` | no | nullable |
| `defaultClaimType` | `"CREDIT" \| "REPLACEMENT" \| "RETURN"` | no | enum: CREDIT, REPLACEMENT, RETURN |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `delivery` | `({ documentAttachments: ({ storedObject: { createdAt: JsonValue; entityId: JsonValue; entityType: JsonValue; id: JsonValue; mimeType: Jso...` | yes | - |
| `purchaseOrder` | `{ id: string; organizationId: string; poNumber: string; supplierId: string; locationId: string; status: "CANCELLED" \| "DRAFT" \| "PARTIALL...` | yes | - |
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
const result = await sdk.deliveries.acceptDelivery("deliveryId", {
  "locationId": "location_01J9XYZ",
  "acceptanceNotes": "string",
  "defaultClaimType": "CREDIT"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/deliveries/{deliveryId}/accept" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "acceptanceNotes": "string",
  "defaultClaimType": "CREDIT"
}'
```

## GET /api/v1/deliveries/:deliveryId/files

### List Delivery Files

- SDK Method: `sdk.deliveries.listDeliveryFiles`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[read]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deliveryId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `goodsReceiptId` | `string` | yes | - |
| `receiptNumber` | `string` | yes | - |
| `items` | `(({ goodsReceiptLine: null \| { id: string; itemId: string; lotNumber: JsonValue; supplierBatchNumber: JsonValue; }; storedObject: { creat...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.listDeliveryFiles("deliveryId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/deliveries/{deliveryId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/deliveries/:deliveryId/files

### Add Delivery File

- SDK Method: `sdk.deliveries.addDeliveryFile`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[receive]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deliveryId` | `string` |

#### Request Body

`unknown`

#### Response Type

```ts
({ storedObject: { createdAt: string; entityId: null | string; entityType: "CUSTOMER" | "DELIVERY_PROOF" | "GOODS_RECEIPT" | "GOODS_RECEIPT_LINE" | "ITEM" | "ORDER" | "ORGANIZATION" | "PAYMENT_RECEIPT" | "PRODUCTION_BATCH" | "PRODUCTION_OPERATION" | "PRODUCTION_QC_CHECKPOINT" | "PURCHASE_ORDER" | "REPORT_RUN" | "SALES_INVOICE" | "STOCK_LOT" | "SUPPLIER" | "THIRD_PARTY_SHIPMENT" | "VENDOR_BILL"; id: string; mimeType: string; originalName: string; sizeBytes: number; status: "DELETED" | "PENDING" | "READY"; }; }) & ({ id: string; organizationId: string; storedObjectId: string; documentType: "B...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.addDeliveryFile("deliveryId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/deliveries/{deliveryId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/deliveries/:deliveryId/lines/:lineId/files

### Add Delivery Line File

- SDK Method: `sdk.deliveries.addDeliveryLineFile`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[receive]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deliveryId` | `string` |
| `lineId` | `string` |

#### Request Body

`unknown`

#### Response Type

```ts
({ storedObject: { createdAt: string; entityId: null | string; entityType: "CUSTOMER" | "DELIVERY_PROOF" | "GOODS_RECEIPT" | "GOODS_RECEIPT_LINE" | "ITEM" | "ORDER" | "ORGANIZATION" | "PAYMENT_RECEIPT" | "PRODUCTION_BATCH" | "PRODUCTION_OPERATION" | "PRODUCTION_QC_CHECKPOINT" | "PURCHASE_ORDER" | "REPORT_RUN" | "SALES_INVOICE" | "STOCK_LOT" | "SUPPLIER" | "THIRD_PARTY_SHIPMENT" | "VENDOR_BILL"; id: string; mimeType: string; originalName: string; sizeBytes: number; status: "DELETED" | "PENDING" | "READY"; }; }) & ({ id: string; organizationId: string; storedObjectId: string; documentType: "B...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.addDeliveryLineFile("deliveryId", "lineId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/deliveries/{deliveryId}/lines/{lineId}/files" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/deliveries/:deliveryId/files/:attachmentId

### Remove Delivery File

- SDK Method: `sdk.deliveries.removeDeliveryFile`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[update]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deliveryId` | `string` |
| `attachmentId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.removeDeliveryFile("deliveryId", "attachmentId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/deliveries/{deliveryId}/files/{attachmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/deliveries/:deliveryId/cancel

### Cancel Delivery

- SDK Method: `sdk.deliveries.cancelDelivery`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[receive]`
- Controller: `DeliveriesController` (`apps/api/src/procurement/deliveries.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `deliveryId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Type

```ts
({ documentAttachments: ({ storedObject: { createdAt: string; entityId: JsonValue; entityType: JsonValue; id: string; mimeType: string; originalName: string; sizeBytes: number; status: JsonValue; }; } & ({ id: string; organizationId: string; storedObjectId: string; documentType: "BILL_OF_LADING" | "COA" | "INSPECTION_REPORT" | "OTHER" | "PACKING_SLIP" | "POD_PHOTO" | "POD_SIGNATURE" | "QC_PHOTO" | "SAFETY_DATA_SHEET" | "SHIPPING_LABEL" | "SUPPLIER_INVOICE" | "WAYBILL"; caption: null | string; goodsReceiptId: null | string; goodsReceiptLineId: null | string; stockLotId: null | string; produc...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveries.cancelDelivery("deliveryId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/deliveries/{deliveryId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```
