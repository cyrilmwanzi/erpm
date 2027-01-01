# Repack Orders API Reference

> Scace REST API namespace `sdk.repackOrders` (API Reference) — 2 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.repackOrders`
- HTML URL: https://docs.scace.io/api/repackOrders
- Markdown URL: https://docs.scace.io/api/repackOrders.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/repack-orders` | `sdk.repackOrders.listRepackOrders` | organization |
| POST | `/api/v1/repack-orders` | `sdk.repackOrders.createRepackOrder` | organization |

## GET /api/v1/repack-orders

### List Repack Orders

- SDK Method: `sdk.repackOrders.listRepackOrders`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `RepackOrdersController` (`apps/api/src/units/units.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `status` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `repackOrders` | `({ id: string; organizationId: string; repackNumber: string; locationId: string; status: "CANCELLED" \| "DRAFT" \| "POSTED"; sourceItemId: ...` | yes | - |
| `repackOrders.id` | `string` | yes | - |
| `repackOrders.organizationId` | `string` | yes | - |
| `repackOrders.repackNumber` | `string` | yes | - |
| `repackOrders.locationId` | `string` | yes | - |
| `repackOrders.status` | `"CANCELLED" \| "DRAFT" \| "POSTED"` | yes | enum: CANCELLED, DRAFT, POSTED |
| `repackOrders.sourceItemId` | `string` | yes | - |
| `repackOrders.sourcePackId` | `string` | yes | nullable |
| `repackOrders.sourceUnitId` | `string` | yes | nullable |
| `repackOrders.sourceLotId` | `string` | yes | nullable |
| `repackOrders.sourceUnitCostCents` | `number` | yes | - |
| `repackOrders.sourceTotalCostCents` | `number` | yes | - |
| `repackOrders.lossReasonCode` | `string` | yes | nullable |
| `repackOrders.lossCostCents` | `number` | yes | - |
| `repackOrders.notes` | `string` | yes | nullable |
| `repackOrders.postedAt` | `string` | yes | nullable |
| `repackOrders.postedByUserId` | `string` | yes | nullable |
| `repackOrders.cancelledAt` | `string` | yes | nullable |
| `repackOrders.cancelledByUserId` | `string` | yes | nullable |
| `repackOrders.createdByUserId` | `string` | yes | nullable |
| `repackOrders.createdAt` | `string` | yes | - |
| `repackOrders.updatedAt` | `string` | yes | - |
| `repackOrders.sourceQtyDecimal` | `string` | yes | - |
| `repackOrders.sourceBaseQtyDecimal` | `string` | yes | - |
| `repackOrders.lossBaseQtyDecimal` | `string` | yes | - |
| `repackOrders.lines` | `({ id: string; organizationId: string; repackOrderId: string; targetItemId: string; targetPackId: null \| string; targetUnitId: null \| str...` | yes | - |
| `repackOrders.lines.id` | `string` | yes | - |
| `repackOrders.lines.organizationId` | `string` | yes | - |
| `repackOrders.lines.repackOrderId` | `string` | yes | - |
| `repackOrders.lines.targetItemId` | `string` | yes | - |
| `repackOrders.lines.targetPackId` | `string` | yes | nullable |
| `repackOrders.lines.targetUnitId` | `string` | yes | nullable |
| `repackOrders.lines.targetLotId` | `string` | yes | nullable |
| `repackOrders.lines.targetLotNumber` | `string` | yes | nullable |
| `repackOrders.lines.allocatedCostCents` | `number` | yes | - |
| `repackOrders.lines.unitCostCents` | `number` | yes | - |
| `repackOrders.lines.createdAt` | `string` | yes | - |
| `repackOrders.lines.updatedAt` | `string` | yes | - |
| `repackOrders.lines.expectedQtyDecimal` | `string` | yes | - |
| `repackOrders.lines.actualQtyDecimal` | `string` | yes | - |
| `repackOrders.lines.conversionFactorDecimal` | `string` | yes | - |
| `repackOrders.lines.baseEquivalentDecimal` | `string` | yes | - |
| `repackOrders.lines.targetItem` | `{ id: string; name: string; sku: string; unitOfMeasure: string; }` | yes | - |
| `repackOrders.lines.targetItem.id` | `string` | yes | - |
| `repackOrders.lines.targetItem.name` | `string` | yes | - |
| `repackOrders.lines.targetItem.sku` | `string` | yes | - |
| `repackOrders.lines.targetItem.unitOfMeasure` | `string` | yes | - |
| `repackOrders.lines.targetLot` | `{ expiresAt: JsonValue; id: JsonValue; lotNumber: JsonValue; }` | yes | nullable |
| `repackOrders.lines.targetLot.expiresAt` | `JsonValue` | yes | - |
| `repackOrders.lines.targetLot.id` | `JsonValue` | yes | - |
| `repackOrders.lines.targetLot.lotNumber` | `JsonValue` | yes | - |
| `repackOrders.lines.targetPack` | `{ code: JsonValue; id: JsonValue; name: JsonValue; unitOfMeasure: JsonValue; }` | yes | nullable |
| `repackOrders.lines.targetPack.code` | `JsonValue` | yes | - |
| `repackOrders.lines.targetPack.id` | `JsonValue` | yes | - |
| `repackOrders.lines.targetPack.name` | `JsonValue` | yes | - |
| `repackOrders.lines.targetPack.unitOfMeasure` | `JsonValue` | yes | - |
| `repackOrders.lines.targetUnit` | `{ code: JsonValue; id: JsonValue; symbol: JsonValue; }` | yes | nullable |
| `repackOrders.lines.targetUnit.code` | `JsonValue` | yes | - |
| `repackOrders.lines.targetUnit.id` | `JsonValue` | yes | - |
| `repackOrders.lines.targetUnit.symbol` | `JsonValue` | yes | - |
| `repackOrders.location` | `{ code: string; id: string; name: string; }` | yes | - |
| `repackOrders.location.code` | `string` | yes | - |
| `repackOrders.location.id` | `string` | yes | - |
| `repackOrders.location.name` | `string` | yes | - |
| `repackOrders.sourceItem` | `{ id: string; name: string; sku: string; unitOfMeasure: string; }` | yes | - |
| `repackOrders.sourceItem.id` | `string` | yes | - |
| `repackOrders.sourceItem.name` | `string` | yes | - |
| `repackOrders.sourceItem.sku` | `string` | yes | - |
| `repackOrders.sourceItem.unitOfMeasure` | `string` | yes | - |
| `repackOrders.sourceLot` | `{ expiresAt: null \| string; id: string; lotNumber: string; }` | yes | nullable |
| `repackOrders.sourceLot.expiresAt` | `string` | yes | nullable |
| `repackOrders.sourceLot.id` | `string` | yes | - |
| `repackOrders.sourceLot.lotNumber` | `string` | yes | - |
| `repackOrders.sourcePack` | `{ code: string; id: string; name: string; unitOfMeasure: string; }` | yes | nullable |
| `repackOrders.sourcePack.code` | `string` | yes | - |
| `repackOrders.sourcePack.id` | `string` | yes | - |
| `repackOrders.sourcePack.name` | `string` | yes | - |
| `repackOrders.sourcePack.unitOfMeasure` | `string` | yes | - |
| `repackOrders.sourceUnit` | `{ code: string; id: string; symbol: string; }` | yes | nullable |
| `repackOrders.sourceUnit.code` | `string` | yes | - |
| `repackOrders.sourceUnit.id` | `string` | yes | - |
| `repackOrders.sourceUnit.symbol` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.repackOrders.listRepackOrders({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/repack-orders" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/repack-orders

### Create Repack Order

- SDK Method: `sdk.repackOrders.createRepackOrder`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `RepackOrdersController` (`apps/api/src/units/units.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | yes | - |
| `sourceItemId` | `string` | yes | - |
| `sourcePackId` | `string` | no | nullable |
| `sourceUnitId` | `string` | no | nullable |
| `sourceLotId` | `string` | no | nullable |
| `sourceQty` | `string \| number` | yes | - |
| `lossBaseQty` | `string \| number` | no | - |
| `lossReasonCode` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `lines` | `({ targetItemId: string; targetPackId?: null \| string; targetUnitId?: null \| string; targetLotNumber?: null \| string; expectedQty?: strin...` | yes | - |
| `lines.targetItemId` | `string` | yes | - |
| `lines.targetPackId` | `string` | no | nullable |
| `lines.targetUnitId` | `string` | no | nullable |
| `lines.targetLotNumber` | `string` | no | nullable |
| `lines.expectedQty` | `string \| number` | no | - |
| `lines.actualQty` | `string \| number` | yes | - |
| `lines.conversionFactor` | `string \| number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `repackOrder` | `{ id: string; organizationId: string; repackNumber: string; locationId: string; status: "CANCELLED" \| "DRAFT" \| "POSTED"; sourceItemId: s...` | yes | - |
| `repackOrder.id` | `string` | yes | - |
| `repackOrder.organizationId` | `string` | yes | - |
| `repackOrder.repackNumber` | `string` | yes | - |
| `repackOrder.locationId` | `string` | yes | - |
| `repackOrder.status` | `"CANCELLED" \| "DRAFT" \| "POSTED"` | yes | enum: CANCELLED, DRAFT, POSTED |
| `repackOrder.sourceItemId` | `string` | yes | - |
| `repackOrder.sourcePackId` | `string` | yes | nullable |
| `repackOrder.sourceUnitId` | `string` | yes | nullable |
| `repackOrder.sourceLotId` | `string` | yes | nullable |
| `repackOrder.sourceUnitCostCents` | `number` | yes | - |
| `repackOrder.sourceTotalCostCents` | `number` | yes | - |
| `repackOrder.lossReasonCode` | `string` | yes | nullable |
| `repackOrder.lossCostCents` | `number` | yes | - |
| `repackOrder.notes` | `string` | yes | nullable |
| `repackOrder.postedAt` | `string` | yes | nullable |
| `repackOrder.postedByUserId` | `string` | yes | nullable |
| `repackOrder.cancelledAt` | `string` | yes | nullable |
| `repackOrder.cancelledByUserId` | `string` | yes | nullable |
| `repackOrder.createdByUserId` | `string` | yes | nullable |
| `repackOrder.createdAt` | `string` | yes | - |
| `repackOrder.updatedAt` | `string` | yes | - |
| `repackOrder.sourceQtyDecimal` | `string` | yes | - |
| `repackOrder.sourceBaseQtyDecimal` | `string` | yes | - |
| `repackOrder.lossBaseQtyDecimal` | `string` | yes | - |
| `repackOrder.lines` | `({ id: string; organizationId: string; repackOrderId: string; targetItemId: string; targetPackId: null \| string; targetUnitId: null \| str...` | yes | - |
| `repackOrder.lines.id` | `string` | yes | - |
| `repackOrder.lines.organizationId` | `string` | yes | - |
| `repackOrder.lines.repackOrderId` | `string` | yes | - |
| `repackOrder.lines.targetItemId` | `string` | yes | - |
| `repackOrder.lines.targetPackId` | `string` | yes | nullable |
| `repackOrder.lines.targetUnitId` | `string` | yes | nullable |
| `repackOrder.lines.targetLotId` | `string` | yes | nullable |
| `repackOrder.lines.targetLotNumber` | `string` | yes | nullable |
| `repackOrder.lines.allocatedCostCents` | `number` | yes | - |
| `repackOrder.lines.unitCostCents` | `number` | yes | - |
| `repackOrder.lines.createdAt` | `string` | yes | - |
| `repackOrder.lines.updatedAt` | `string` | yes | - |
| `repackOrder.lines.expectedQtyDecimal` | `string` | yes | - |
| `repackOrder.lines.actualQtyDecimal` | `string` | yes | - |
| `repackOrder.lines.conversionFactorDecimal` | `string` | yes | - |
| `repackOrder.lines.baseEquivalentDecimal` | `string` | yes | - |
| `repackOrder.lines.targetItem` | `{ id: string; name: string; sku: string; unitOfMeasure: string; }` | yes | - |
| `repackOrder.lines.targetItem.id` | `string` | yes | - |
| `repackOrder.lines.targetItem.name` | `string` | yes | - |
| `repackOrder.lines.targetItem.sku` | `string` | yes | - |
| `repackOrder.lines.targetItem.unitOfMeasure` | `string` | yes | - |
| `repackOrder.lines.targetLot` | `{ expiresAt: JsonValue; id: string; lotNumber: string; }` | yes | nullable |
| `repackOrder.lines.targetLot.expiresAt` | `JsonValue` | yes | - |
| `repackOrder.lines.targetLot.id` | `string` | yes | - |
| `repackOrder.lines.targetLot.lotNumber` | `string` | yes | - |
| `repackOrder.location` | `{ code: string; id: string; name: string; }` | yes | - |
| `repackOrder.location.code` | `string` | yes | - |
| `repackOrder.location.id` | `string` | yes | - |
| `repackOrder.location.name` | `string` | yes | - |
| `repackOrder.sourceItem` | `{ id: string; name: string; sku: string; unitOfMeasure: string; }` | yes | - |
| `repackOrder.sourceItem.id` | `string` | yes | - |
| `repackOrder.sourceItem.name` | `string` | yes | - |
| `repackOrder.sourceItem.sku` | `string` | yes | - |
| `repackOrder.sourceItem.unitOfMeasure` | `string` | yes | - |
| `repackOrder.sourceLot` | `{ expiresAt: null \| string; id: string; lotNumber: string; }` | yes | nullable |
| `repackOrder.sourceLot.expiresAt` | `string` | yes | nullable |
| `repackOrder.sourceLot.id` | `string` | yes | - |
| `repackOrder.sourceLot.lotNumber` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.repackOrders.createRepackOrder({
  "locationId": "location_01J9XYZ",
  "sourceItemId": "sourceitem_01J9XYZ",
  "sourcePackId": "sourcepack_01J9XYZ",
  "sourceUnitId": "sourceunit_01J9XYZ",
  "sourceLotId": "sourcelot_01J9XYZ",
  "sourceQty": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/repack-orders" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "sourceItemId": "sourceitem_01J9XYZ",
  "sourcePackId": "sourcepack_01J9XYZ",
  "sourceUnitId": "sourceunit_01J9XYZ",
  "sourceLotId": "sourcelot_01J9XYZ",
  "sourceQty": "string"
}'
```
