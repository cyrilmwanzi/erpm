# Catalog Items API Reference

> Scace REST API namespace `sdk.items` (Catalog & Inventory) — 7 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.items`
- HTML URL: https://docs.scace.io/api/items
- Markdown URL: https://docs.scace.io/api/items.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/items` | `sdk.items.createItem` | organization |
| GET | `/api/v1/items` | `sdk.items.listItems` | organization |
| GET | `/api/v1/items/:itemId` | `sdk.items.getItem` | organization |
| PATCH | `/api/v1/items/:itemId` | `sdk.items.updateItem` | organization |
| POST | `/api/v1/items/:itemId/archive` | `sdk.items.archiveItem` | organization |
| POST | `/api/v1/items/:itemId/restore` | `sdk.items.restoreItem` | organization |
| GET | `/api/v1/items/:itemId/history` | `sdk.items.listItemHistory` | organization |

## POST /api/v1/items

### Create Item

- SDK Method: `sdk.items.createItem`
- Auth Mode: `organization`
- Required Permissions: `item:[create]`
- Controller: `ItemsController` (`apps/api/src/items/items.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `sku` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `status` | `"ACTIVE" \| "DRAFT"` | no | enum: ACTIVE, DRAFT |
| `unitOfMeasure` | `string` | no | - |
| `currency` | `string` | no | - |
| `salePriceCents` | `number` | no | - |
| `costPriceCents` | `number` | no | - |
| `trackInventory` | `boolean` | no | - |
| `allowNegativeStock` | `boolean` | no | - |
| `reorderPoint` | `number` | no | nullable |
| `targetStockQty` | `number` | no | nullable |
| `trackExpiry` | `boolean` | no | - |
| `shelfLifeDays` | `number` | no | nullable |
| `expiryWarningDays` | `number` | no | nullable |
| `expiryCriticalDays` | `number` | no | nullable |
| `lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | no | enum: FEFO, FIFO, MANUAL |
| `isBundle` | `boolean` | no | - |
| `visibleInPos` | `boolean` | no | - |
| `variantKind` | `"STANDARD" \| "TEMPLATE"` | no | enum: STANDARD, TEMPLATE |
| `tags` | `string[]` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |
| `reason` | `string` | no | - |
| `kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | no | enum: A, B, C, D, E |
| `kraItemClassCode` | `string` | no | nullable |
| `kraItemTypeCode` | `string` | no | nullable |
| `kraPackagingUnitCode` | `string` | no | nullable |
| `kraQuantityUnitCode` | `string` | no | nullable |
| `kraOriginNationCode` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `item` | `{ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL...` | yes | - |
| `item.id` | `string` | yes | - |
| `item.organizationId` | `string` | yes | - |
| `item.sku` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.description` | `string` | yes | nullable |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `item.unitOfMeasure` | `string` | yes | - |
| `item.baseUnitId` | `string` | yes | nullable |
| `item.defaultPurchaseUnitId` | `string` | yes | nullable |
| `item.defaultSalesUnitId` | `string` | yes | nullable |
| `item.defaultProductionUnitId` | `string` | yes | nullable |
| `item.currency` | `string` | yes | - |
| `item.salePriceCents` | `number` | yes | - |
| `item.costPriceCents` | `number` | yes | - |
| `item.trackInventory` | `boolean` | yes | - |
| `item.allowNegativeStock` | `boolean` | yes | - |
| `item.reorderPoint` | `number` | yes | nullable |
| `item.targetStockQty` | `number` | yes | nullable |
| `item.trackExpiry` | `boolean` | yes | - |
| `item.shelfLifeDays` | `number` | yes | nullable |
| `item.expiryWarningDays` | `number` | yes | nullable |
| `item.expiryCriticalDays` | `number` | yes | nullable |
| `item.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `item.isBundle` | `boolean` | yes | - |
| `item.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `item.parentItemId` | `string` | yes | nullable |
| `item.variantKey` | `string` | yes | nullable |
| `item.inheritParentPricing` | `boolean` | yes | - |
| `item.salePriceOverrideCents` | `number` | yes | nullable |
| `item.costPriceOverrideCents` | `number` | yes | nullable |
| `item.barcode` | `string` | yes | nullable |
| `item.imageUrl` | `string` | yes | nullable |
| `item.weightGrams` | `number` | yes | nullable |
| `item.lengthMm` | `number` | yes | nullable |
| `item.widthMm` | `number` | yes | nullable |
| `item.heightMm` | `number` | yes | nullable |
| `item.shippingClass` | `string` | yes | nullable |
| `item.visibleInPos` | `boolean` | yes | - |
| `item.visibleInB2b` | `boolean` | yes | - |
| `item.visibleOnline` | `boolean` | yes | - |
| `item.tags` | `string[]` | yes | - |
| `item.metadata` | `JsonValue` | yes | - |
| `item.version` | `number` | yes | - |
| `item.createdByUserId` | `string` | yes | nullable |
| `item.updatedByUserId` | `string` | yes | nullable |
| `item.archivedAt` | `string` | yes | nullable |
| `item.archivedByUserId` | `string` | yes | nullable |
| `item.createdAt` | `string` | yes | - |
| `item.updatedAt` | `string` | yes | - |
| `item.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `item.kraItemClassCode` | `string` | yes | nullable |
| `item.kraItemTypeCode` | `string` | yes | nullable |
| `item.kraPackagingUnitCode` | `string` | yes | nullable |
| `item.kraQuantityUnitCode` | `string` | yes | nullable |
| `item.kraOriginNationCode` | `string` | yes | nullable |
| `item.kraRegisteredItemCode` | `string` | yes | nullable |
| `item.kraLastSyncedAt` | `string` | yes | nullable |
| `item.kraLastSyncError` | `string` | yes | nullable |
| `revision` | `{ id: string; organizationId: string; itemId: string; version: number; action: "ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"; changes: ...` | yes | - |
| `revision.id` | `string` | yes | - |
| `revision.organizationId` | `string` | yes | - |
| `revision.itemId` | `string` | yes | - |
| `revision.version` | `number` | yes | - |
| `revision.action` | `"ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"` | yes | enum: ARCHIVED, CREATED, RESTORED, UPDATED |
| `revision.changes` | `JsonValue` | yes | - |
| `revision.reason` | `string` | yes | nullable |
| `revision.actorUserId` | `string` | yes | nullable |
| `revision.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.items.createItem({
  "sku": "ESP-250G",
  "name": "Acme Operations",
  "description": "string",
  "type": "CONSUMABLE",
  "status": "ACTIVE"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/items" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "sku": "ESP-250G",
  "name": "Acme Operations",
  "description": "string",
  "type": "CONSUMABLE",
  "status": "ACTIVE"
}'
```

## GET /api/v1/items

### List Items

- SDK Method: `sdk.items.listItems`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `ItemsController` (`apps/api/src/items/items.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | no | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | no | enum: ACTIVE, ARCHIVED, DRAFT |
| `variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | no | enum: STANDARD, TEMPLATE, VARIANT |
| `parentItemId` | `string` | no | - |
| `includeTemplates` | `"false" \| "true"` | no | enum: false, true |
| `trackInventory` | `"false" \| "true"` | no | enum: false, true |
| `tag` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ _count: { addonGroupBindings: number; variants: number; }; variantAttributes: ({ option: JsonValue; optionValue: JsonValue; } & { id: ...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.items.listItems({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/items" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/items/:itemId

### Get Item

- SDK Method: `sdk.items.getItem`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `ItemsController` (`apps/api/src/items/items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `sku` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `unitOfMeasure` | `string` | yes | - |
| `baseUnitId` | `string` | yes | nullable |
| `defaultPurchaseUnitId` | `string` | yes | nullable |
| `defaultSalesUnitId` | `string` | yes | nullable |
| `defaultProductionUnitId` | `string` | yes | nullable |
| `currency` | `string` | yes | - |
| `salePriceCents` | `number` | yes | - |
| `costPriceCents` | `number` | yes | - |
| `trackInventory` | `boolean` | yes | - |
| `allowNegativeStock` | `boolean` | yes | - |
| `reorderPoint` | `number` | yes | nullable |
| `targetStockQty` | `number` | yes | nullable |
| `trackExpiry` | `boolean` | yes | - |
| `shelfLifeDays` | `number` | yes | nullable |
| `expiryWarningDays` | `number` | yes | nullable |
| `expiryCriticalDays` | `number` | yes | nullable |
| `lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `isBundle` | `boolean` | yes | - |
| `variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `parentItemId` | `string` | yes | nullable |
| `variantKey` | `string` | yes | nullable |
| `inheritParentPricing` | `boolean` | yes | - |
| `salePriceOverrideCents` | `number` | yes | nullable |
| `costPriceOverrideCents` | `number` | yes | nullable |
| `barcode` | `string` | yes | nullable |
| `imageUrl` | `string` | yes | nullable |
| `weightGrams` | `number` | yes | nullable |
| `lengthMm` | `number` | yes | nullable |
| `widthMm` | `number` | yes | nullable |
| `heightMm` | `number` | yes | nullable |
| `shippingClass` | `string` | yes | nullable |
| `visibleInPos` | `boolean` | yes | - |
| `visibleInB2b` | `boolean` | yes | - |
| `visibleOnline` | `boolean` | yes | - |
| `tags` | `string[]` | yes | - |
| `metadata` | `JsonValue` | yes | - |
| `version` | `number` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `kraItemClassCode` | `string` | yes | nullable |
| `kraItemTypeCode` | `string` | yes | nullable |
| `kraPackagingUnitCode` | `string` | yes | nullable |
| `kraQuantityUnitCode` | `string` | yes | nullable |
| `kraOriginNationCode` | `string` | yes | nullable |
| `kraRegisteredItemCode` | `string` | yes | nullable |
| `kraLastSyncedAt` | `string` | yes | nullable |
| `kraLastSyncError` | `string` | yes | nullable |
| `parentItem` | `{ costPriceCents: number; id: string; name: string; salePriceCents: number; sku: string; variantKind: "STANDARD" \| "TEMPLATE" \| "VARIANT"; }` | yes | nullable |
| `parentItem.costPriceCents` | `number` | yes | - |
| `parentItem.id` | `string` | yes | - |
| `parentItem.name` | `string` | yes | - |
| `parentItem.salePriceCents` | `number` | yes | - |
| `parentItem.sku` | `string` | yes | - |
| `parentItem.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `variantAttributes` | `(({ option: { code: string; displayType: "COLOR" \| "SELECT" \| "SIZE" \| "TEXT"; id: string; name: string; }; optionValue: { code: string; ...` | yes | - |
| `addonGroups` | `({ id: string; code: string; name: string; description: null \| string; selectionMode: "MULTIPLE" \| "SINGLE"; minSelections: number; maxSe...` | yes | - |
| `addonGroups.id` | `string` | yes | - |
| `addonGroups.code` | `string` | yes | - |
| `addonGroups.name` | `string` | yes | - |
| `addonGroups.description` | `string` | yes | nullable |
| `addonGroups.selectionMode` | `"MULTIPLE" \| "SINGLE"` | yes | enum: MULTIPLE, SINGLE |
| `addonGroups.minSelections` | `number` | yes | - |
| `addonGroups.maxSelections` | `number` | yes | nullable |
| `addonGroups.isRequired` | `boolean` | yes | - |
| `addonGroups.includedFreeSelections` | `number` | yes | - |
| `addonGroups.sortOrder` | `number` | yes | - |
| `addonGroups.isEnabled` | `boolean` | yes | - |
| `addonGroups.inheritedFromTemplate` | `boolean` | yes | - |
| `addonGroups.hasItemBindingOverride` | `boolean` | yes | - |
| `addonGroups.options` | `({ id: string; addonGroupId: string; code: string; name: string; description: null \| string; priceDeltaCents: number; chargeScope: "FLAT_...` | yes | - |
| `addonGroups.options.id` | `string` | yes | - |
| `addonGroups.options.addonGroupId` | `string` | yes | - |
| `addonGroups.options.code` | `string` | yes | - |
| `addonGroups.options.name` | `string` | yes | - |
| `addonGroups.options.description` | `string` | yes | nullable |
| `addonGroups.options.priceDeltaCents` | `number` | yes | - |
| `addonGroups.options.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `addonGroups.options.maxQuantity` | `number` | yes | - |
| `addonGroups.options.componentItemId` | `string` | yes | nullable |
| `addonGroups.options.componentItem` | `{ id: JsonValue; sku: JsonValue; name: JsonValue; type: JsonValue; unitOfMeasure: JsonValue; trackInventory: JsonValue; }` | yes | nullable |
| `addonGroups.options.componentItem.id` | `JsonValue` | yes | - |
| `addonGroups.options.componentItem.sku` | `JsonValue` | yes | - |
| `addonGroups.options.componentItem.name` | `JsonValue` | yes | - |
| `addonGroups.options.componentItem.type` | `JsonValue` | yes | - |
| `addonGroups.options.componentItem.unitOfMeasure` | `JsonValue` | yes | - |
| `addonGroups.options.componentItem.trackInventory` | `JsonValue` | yes | - |
| `addonGroups.options.componentPackId` | `string` | yes | nullable |
| `addonGroups.options.componentPack` | `{ id: JsonValue; code: JsonValue; name: JsonValue; unitsPerPack: JsonValue; }` | yes | nullable |
| `addonGroups.options.componentPack.id` | `JsonValue` | yes | - |
| `addonGroups.options.componentPack.code` | `JsonValue` | yes | - |
| `addonGroups.options.componentPack.name` | `JsonValue` | yes | - |
| `addonGroups.options.componentPack.unitsPerPack` | `JsonValue` | yes | - |
| `addonGroups.options.componentQuantity` | `number` | yes | - |
| `addonGroups.options.unitsPerComponentPack` | `number` | yes | - |
| `addonGroups.options.componentBaseQtyPerSelection` | `number` | yes | - |
| `addonGroups.options.scrapBps` | `number` | yes | - |
| `addonGroups.options.operationSequence` | `number` | yes | nullable |
| `addonGroups.options.productionInstructions` | `string` | yes | nullable |
| `addonGroups.options.isDefault` | `boolean` | yes | - |
| `addonGroups.options.isEnabled` | `boolean` | yes | - |
| `addonGroups.options.sortOrder` | `number` | yes | - |
| `addonGroups.options.hasItemOverride` | `boolean` | yes | - |
| `effectiveEngineering` | `{ bom: null \| { id: string; code: string; name: string; version: number; yieldQty: number; sourceItemId: null \| string; inheritedFromTemp...` | yes | - |
| `effectiveEngineering.bom` | `{ id: string; code: string; name: string; version: number; yieldQty: number; sourceItemId: null \| string; inheritedFromTemplate: boolean;...` | yes | nullable |
| `effectiveEngineering.bom.id` | `string` | yes | - |
| `effectiveEngineering.bom.code` | `string` | yes | - |
| `effectiveEngineering.bom.name` | `string` | yes | - |
| `effectiveEngineering.bom.version` | `number` | yes | - |
| `effectiveEngineering.bom.yieldQty` | `number` | yes | - |
| `effectiveEngineering.bom.sourceItemId` | `string` | yes | nullable |
| `effectiveEngineering.bom.inheritedFromTemplate` | `boolean` | yes | - |
| `effectiveEngineering.bom.lineCount` | `number` | yes | - |
| `effectiveEngineering.routing` | `{ id: string; code: string; name: string; version: number; sourceItemId: null \| string; inheritedFromTemplate: boolean; operationCount: n...` | yes | nullable |
| `effectiveEngineering.routing.id` | `string` | yes | - |
| `effectiveEngineering.routing.code` | `string` | yes | - |
| `effectiveEngineering.routing.name` | `string` | yes | - |
| `effectiveEngineering.routing.version` | `number` | yes | - |
| `effectiveEngineering.routing.sourceItemId` | `string` | yes | nullable |
| `effectiveEngineering.routing.inheritedFromTemplate` | `boolean` | yes | - |
| `effectiveEngineering.routing.operationCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.items.getItem("itemId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/items/{itemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/items/:itemId

### Update Item

- SDK Method: `sdk.items.updateItem`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `ItemsController` (`apps/api/src/items/items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `sku` | `string` | no | - |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | no | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `status` | `"ACTIVE" \| "DRAFT"` | no | enum: ACTIVE, DRAFT |
| `unitOfMeasure` | `string` | no | - |
| `currency` | `string` | no | - |
| `salePriceCents` | `number` | no | - |
| `costPriceCents` | `number` | no | - |
| `trackInventory` | `boolean` | no | - |
| `allowNegativeStock` | `boolean` | no | - |
| `reorderPoint` | `number` | no | nullable |
| `targetStockQty` | `number` | no | nullable |
| `trackExpiry` | `boolean` | no | - |
| `shelfLifeDays` | `number` | no | nullable |
| `expiryWarningDays` | `number` | no | nullable |
| `expiryCriticalDays` | `number` | no | nullable |
| `lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | no | enum: FEFO, FIFO, MANUAL |
| `isBundle` | `boolean` | no | - |
| `visibleInPos` | `boolean` | no | - |
| `tags` | `string[]` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |
| `expectedVersion` | `number` | no | - |
| `reason` | `string` | no | - |
| `kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | no | enum: A, B, C, D, E |
| `kraItemClassCode` | `string` | no | nullable |
| `kraItemTypeCode` | `string` | no | nullable |
| `kraPackagingUnitCode` | `string` | no | nullable |
| `kraQuantityUnitCode` | `string` | no | nullable |
| `kraOriginNationCode` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `item` | `{ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL...` | yes | - |
| `item.id` | `string` | yes | - |
| `item.organizationId` | `string` | yes | - |
| `item.sku` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.description` | `string` | yes | nullable |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `item.unitOfMeasure` | `string` | yes | - |
| `item.baseUnitId` | `string` | yes | nullable |
| `item.defaultPurchaseUnitId` | `string` | yes | nullable |
| `item.defaultSalesUnitId` | `string` | yes | nullable |
| `item.defaultProductionUnitId` | `string` | yes | nullable |
| `item.currency` | `string` | yes | - |
| `item.salePriceCents` | `number` | yes | - |
| `item.costPriceCents` | `number` | yes | - |
| `item.trackInventory` | `boolean` | yes | - |
| `item.allowNegativeStock` | `boolean` | yes | - |
| `item.reorderPoint` | `number` | yes | nullable |
| `item.targetStockQty` | `number` | yes | nullable |
| `item.trackExpiry` | `boolean` | yes | - |
| `item.shelfLifeDays` | `number` | yes | nullable |
| `item.expiryWarningDays` | `number` | yes | nullable |
| `item.expiryCriticalDays` | `number` | yes | nullable |
| `item.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `item.isBundle` | `boolean` | yes | - |
| `item.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `item.parentItemId` | `string` | yes | nullable |
| `item.variantKey` | `string` | yes | nullable |
| `item.inheritParentPricing` | `boolean` | yes | - |
| `item.salePriceOverrideCents` | `number` | yes | nullable |
| `item.costPriceOverrideCents` | `number` | yes | nullable |
| `item.barcode` | `string` | yes | nullable |
| `item.imageUrl` | `string` | yes | nullable |
| `item.weightGrams` | `number` | yes | nullable |
| `item.lengthMm` | `number` | yes | nullable |
| `item.widthMm` | `number` | yes | nullable |
| `item.heightMm` | `number` | yes | nullable |
| `item.shippingClass` | `string` | yes | nullable |
| `item.visibleInPos` | `boolean` | yes | - |
| `item.visibleInB2b` | `boolean` | yes | - |
| `item.visibleOnline` | `boolean` | yes | - |
| `item.tags` | `string[]` | yes | - |
| `item.metadata` | `JsonValue` | yes | - |
| `item.version` | `number` | yes | - |
| `item.createdByUserId` | `string` | yes | nullable |
| `item.updatedByUserId` | `string` | yes | nullable |
| `item.archivedAt` | `string` | yes | nullable |
| `item.archivedByUserId` | `string` | yes | nullable |
| `item.createdAt` | `string` | yes | - |
| `item.updatedAt` | `string` | yes | - |
| `item.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `item.kraItemClassCode` | `string` | yes | nullable |
| `item.kraItemTypeCode` | `string` | yes | nullable |
| `item.kraPackagingUnitCode` | `string` | yes | nullable |
| `item.kraQuantityUnitCode` | `string` | yes | nullable |
| `item.kraOriginNationCode` | `string` | yes | nullable |
| `item.kraRegisteredItemCode` | `string` | yes | nullable |
| `item.kraLastSyncedAt` | `string` | yes | nullable |
| `item.kraLastSyncError` | `string` | yes | nullable |
| `revision` | `{ id: string; organizationId: string; itemId: string; version: number; action: "ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"; changes: ...` | yes | nullable |
| `revision.id` | `string` | yes | - |
| `revision.organizationId` | `string` | yes | - |
| `revision.itemId` | `string` | yes | - |
| `revision.version` | `number` | yes | - |
| `revision.action` | `"ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"` | yes | enum: ARCHIVED, CREATED, RESTORED, UPDATED |
| `revision.changes` | `JsonValue` | yes | - |
| `revision.reason` | `string` | yes | nullable |
| `revision.actorUserId` | `string` | yes | nullable |
| `revision.createdAt` | `string` | yes | - |
| `changed` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.items.updateItem("itemId", {
  "sku": "ESP-250G",
  "name": "Acme Operations",
  "description": "string",
  "type": "CONSUMABLE",
  "status": "ACTIVE"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/items/{itemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "sku": "ESP-250G",
  "name": "Acme Operations",
  "description": "string",
  "type": "CONSUMABLE",
  "status": "ACTIVE"
}'
```

## POST /api/v1/items/:itemId/archive

### Archive Item

- SDK Method: `sdk.items.archiveItem`
- Auth Mode: `organization`
- Required Permissions: `item:[archive]`
- Controller: `ItemsController` (`apps/api/src/items/items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `item` | `{ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL...` | yes | - |
| `item.id` | `string` | yes | - |
| `item.organizationId` | `string` | yes | - |
| `item.sku` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.description` | `string` | yes | nullable |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `item.unitOfMeasure` | `string` | yes | - |
| `item.baseUnitId` | `string` | yes | nullable |
| `item.defaultPurchaseUnitId` | `string` | yes | nullable |
| `item.defaultSalesUnitId` | `string` | yes | nullable |
| `item.defaultProductionUnitId` | `string` | yes | nullable |
| `item.currency` | `string` | yes | - |
| `item.salePriceCents` | `number` | yes | - |
| `item.costPriceCents` | `number` | yes | - |
| `item.trackInventory` | `boolean` | yes | - |
| `item.allowNegativeStock` | `boolean` | yes | - |
| `item.reorderPoint` | `number` | yes | nullable |
| `item.targetStockQty` | `number` | yes | nullable |
| `item.trackExpiry` | `boolean` | yes | - |
| `item.shelfLifeDays` | `number` | yes | nullable |
| `item.expiryWarningDays` | `number` | yes | nullable |
| `item.expiryCriticalDays` | `number` | yes | nullable |
| `item.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `item.isBundle` | `boolean` | yes | - |
| `item.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `item.parentItemId` | `string` | yes | nullable |
| `item.variantKey` | `string` | yes | nullable |
| `item.inheritParentPricing` | `boolean` | yes | - |
| `item.salePriceOverrideCents` | `number` | yes | nullable |
| `item.costPriceOverrideCents` | `number` | yes | nullable |
| `item.barcode` | `string` | yes | nullable |
| `item.imageUrl` | `string` | yes | nullable |
| `item.weightGrams` | `number` | yes | nullable |
| `item.lengthMm` | `number` | yes | nullable |
| `item.widthMm` | `number` | yes | nullable |
| `item.heightMm` | `number` | yes | nullable |
| `item.shippingClass` | `string` | yes | nullable |
| `item.visibleInPos` | `boolean` | yes | - |
| `item.visibleInB2b` | `boolean` | yes | - |
| `item.visibleOnline` | `boolean` | yes | - |
| `item.tags` | `string[]` | yes | - |
| `item.metadata` | `JsonValue` | yes | - |
| `item.version` | `number` | yes | - |
| `item.createdByUserId` | `string` | yes | nullable |
| `item.updatedByUserId` | `string` | yes | nullable |
| `item.archivedAt` | `string` | yes | nullable |
| `item.archivedByUserId` | `string` | yes | nullable |
| `item.createdAt` | `string` | yes | - |
| `item.updatedAt` | `string` | yes | - |
| `item.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `item.kraItemClassCode` | `string` | yes | nullable |
| `item.kraItemTypeCode` | `string` | yes | nullable |
| `item.kraPackagingUnitCode` | `string` | yes | nullable |
| `item.kraQuantityUnitCode` | `string` | yes | nullable |
| `item.kraOriginNationCode` | `string` | yes | nullable |
| `item.kraRegisteredItemCode` | `string` | yes | nullable |
| `item.kraLastSyncedAt` | `string` | yes | nullable |
| `item.kraLastSyncError` | `string` | yes | nullable |
| `revision` | `{ id: string; organizationId: string; itemId: string; version: number; action: "ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"; changes: ...` | yes | - |
| `revision.id` | `string` | yes | - |
| `revision.organizationId` | `string` | yes | - |
| `revision.itemId` | `string` | yes | - |
| `revision.version` | `number` | yes | - |
| `revision.action` | `"ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"` | yes | enum: ARCHIVED, CREATED, RESTORED, UPDATED |
| `revision.changes` | `JsonValue` | yes | - |
| `revision.reason` | `string` | yes | nullable |
| `revision.actorUserId` | `string` | yes | nullable |
| `revision.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.items.archiveItem("itemId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/items/{itemId}/archive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/items/:itemId/restore

### Restore Item

- SDK Method: `sdk.items.restoreItem`
- Auth Mode: `organization`
- Required Permissions: `item:[archive]`
- Controller: `ItemsController` (`apps/api/src/items/items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "DRAFT"` | no | enum: ACTIVE, DRAFT |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `item` | `{ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL...` | yes | - |
| `item.id` | `string` | yes | - |
| `item.organizationId` | `string` | yes | - |
| `item.sku` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.description` | `string` | yes | nullable |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `item.unitOfMeasure` | `string` | yes | - |
| `item.baseUnitId` | `string` | yes | nullable |
| `item.defaultPurchaseUnitId` | `string` | yes | nullable |
| `item.defaultSalesUnitId` | `string` | yes | nullable |
| `item.defaultProductionUnitId` | `string` | yes | nullable |
| `item.currency` | `string` | yes | - |
| `item.salePriceCents` | `number` | yes | - |
| `item.costPriceCents` | `number` | yes | - |
| `item.trackInventory` | `boolean` | yes | - |
| `item.allowNegativeStock` | `boolean` | yes | - |
| `item.reorderPoint` | `number` | yes | nullable |
| `item.targetStockQty` | `number` | yes | nullable |
| `item.trackExpiry` | `boolean` | yes | - |
| `item.shelfLifeDays` | `number` | yes | nullable |
| `item.expiryWarningDays` | `number` | yes | nullable |
| `item.expiryCriticalDays` | `number` | yes | nullable |
| `item.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `item.isBundle` | `boolean` | yes | - |
| `item.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `item.parentItemId` | `string` | yes | nullable |
| `item.variantKey` | `string` | yes | nullable |
| `item.inheritParentPricing` | `boolean` | yes | - |
| `item.salePriceOverrideCents` | `number` | yes | nullable |
| `item.costPriceOverrideCents` | `number` | yes | nullable |
| `item.barcode` | `string` | yes | nullable |
| `item.imageUrl` | `string` | yes | nullable |
| `item.weightGrams` | `number` | yes | nullable |
| `item.lengthMm` | `number` | yes | nullable |
| `item.widthMm` | `number` | yes | nullable |
| `item.heightMm` | `number` | yes | nullable |
| `item.shippingClass` | `string` | yes | nullable |
| `item.visibleInPos` | `boolean` | yes | - |
| `item.visibleInB2b` | `boolean` | yes | - |
| `item.visibleOnline` | `boolean` | yes | - |
| `item.tags` | `string[]` | yes | - |
| `item.metadata` | `JsonValue` | yes | - |
| `item.version` | `number` | yes | - |
| `item.createdByUserId` | `string` | yes | nullable |
| `item.updatedByUserId` | `string` | yes | nullable |
| `item.archivedAt` | `string` | yes | nullable |
| `item.archivedByUserId` | `string` | yes | nullable |
| `item.createdAt` | `string` | yes | - |
| `item.updatedAt` | `string` | yes | - |
| `item.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `item.kraItemClassCode` | `string` | yes | nullable |
| `item.kraItemTypeCode` | `string` | yes | nullable |
| `item.kraPackagingUnitCode` | `string` | yes | nullable |
| `item.kraQuantityUnitCode` | `string` | yes | nullable |
| `item.kraOriginNationCode` | `string` | yes | nullable |
| `item.kraRegisteredItemCode` | `string` | yes | nullable |
| `item.kraLastSyncedAt` | `string` | yes | nullable |
| `item.kraLastSyncError` | `string` | yes | nullable |
| `revision` | `{ id: string; organizationId: string; itemId: string; version: number; action: "ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"; changes: ...` | yes | - |
| `revision.id` | `string` | yes | - |
| `revision.organizationId` | `string` | yes | - |
| `revision.itemId` | `string` | yes | - |
| `revision.version` | `number` | yes | - |
| `revision.action` | `"ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"` | yes | enum: ARCHIVED, CREATED, RESTORED, UPDATED |
| `revision.changes` | `JsonValue` | yes | - |
| `revision.reason` | `string` | yes | nullable |
| `revision.actorUserId` | `string` | yes | nullable |
| `revision.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.items.restoreItem("itemId", {
  "status": "ACTIVE",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/items/{itemId}/restore" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ACTIVE",
  "reason": "string"
}'
```

## GET /api/v1/items/:itemId/history

### List Item History

- SDK Method: `sdk.items.listItemHistory`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `ItemsController` (`apps/api/src/items/items.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `item` | `{ id: string; name: string; sku: string; status: "ACTIVE" \| "ARCHIVED" \| "DRAFT"; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLAB...` | yes | - |
| `item.id` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.sku` | `string` | yes | - |
| `item.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.version` | `number` | yes | - |
| `revisions` | `({ id: string; organizationId: string; itemId: string; version: number; action: "ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"; changes:...` | yes | - |
| `revisions.id` | `string` | yes | - |
| `revisions.organizationId` | `string` | yes | - |
| `revisions.itemId` | `string` | yes | - |
| `revisions.version` | `number` | yes | - |
| `revisions.action` | `"ARCHIVED" \| "CREATED" \| "RESTORED" \| "UPDATED"` | yes | enum: ARCHIVED, CREATED, RESTORED, UPDATED |
| `revisions.changes` | `JsonValue` | yes | - |
| `revisions.reason` | `string` | yes | nullable |
| `revisions.actorUserId` | `string` | yes | nullable |
| `revisions.createdAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.items.listItemHistory("itemId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/items/{itemId}/history" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
