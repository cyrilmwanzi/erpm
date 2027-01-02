# Product Variants API Reference

> Scace REST API namespace `sdk.variants` (Catalog & Inventory) — 20 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.variants`
- HTML URL: https://docs.scace.io/api/variants
- Markdown URL: https://docs.scace.io/api/variants.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/variants/options` | `sdk.variants.createOption` | organization |
| GET | `/api/v1/variants/options` | `sdk.variants.listOptions` | organization |
| GET | `/api/v1/variants/options/:optionId` | `sdk.variants.getOption` | organization |
| PATCH | `/api/v1/variants/options/:optionId` | `sdk.variants.updateOption` | organization |
| POST | `/api/v1/variants/options/:optionId/values` | `sdk.variants.addOptionValues` | organization |
| POST | `/api/v1/variants/options/:optionId/values/reorder` | `sdk.variants.reorderOptionValues` | organization |
| PATCH | `/api/v1/variants/options/:optionId/values/:valueId` | `sdk.variants.updateOptionValue` | organization |
| POST | `/api/v1/variants/templates` | `sdk.variants.createTemplate` | organization |
| POST | `/api/v1/variants/templates/:itemId/promote` | `sdk.variants.promoteToTemplate` | organization |
| GET | `/api/v1/variants/templates` | `sdk.variants.listTemplates` | organization |
| GET | `/api/v1/variants/templates/:templateId` | `sdk.variants.getTemplate` | organization |
| PUT | `/api/v1/variants/templates/:templateId/options` | `sdk.variants.configureTemplateOptions` | organization |
| POST | `/api/v1/variants/templates/:templateId/matrix/preview` | `sdk.variants.previewMatrix` | organization |
| POST | `/api/v1/variants/templates/:templateId/matrix/generate` | `sdk.variants.generateMatrix` | organization |
| POST | `/api/v1/variants/templates/:templateId/variants` | `sdk.variants.createVariant` | organization |
| POST | `/api/v1/variants/templates/:templateId/variants/bulk-update` | `sdk.variants.bulkUpdateVariants` | organization |
| POST | `/api/v1/variants/templates/:templateId/recalculate-pricing` | `sdk.variants.recalculateTemplatePricing` | organization |
| POST | `/api/v1/variants/templates/:templateId/resolve` | `sdk.variants.resolveByAttributes` | organization |
| GET | `/api/v1/variants/:variantId` | `sdk.variants.getVariant` | organization |
| PATCH | `/api/v1/variants/:variantId` | `sdk.variants.updateVariant` | organization |

## POST /api/v1/variants/options

### Create Option

- SDK Method: `sdk.variants.createOption`
- Auth Mode: `organization`
- Required Permissions: `item:[create]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `displayType` | `"COLOR" \| "SELECT" \| "SIZE" \| "TEXT"` | no | enum: COLOR, SELECT, SIZE, TEXT |
| `sortOrder` | `number` | no | - |
| `isActive` | `boolean` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |
| `values` | `({ code: string; label: string; swatchHex?: null \| string; priceDeltaCents?: number; priceDeltaBps?: number; costDeltaCents?: number; cos...` | no | - |
| `values.code` | `string` | yes | - |
| `values.label` | `string` | yes | - |
| `values.swatchHex` | `string` | no | nullable |
| `values.priceDeltaCents` | `number` | no | - |
| `values.priceDeltaBps` | `number` | no | - |
| `values.costDeltaCents` | `number` | no | - |
| `values.costDeltaBps` | `number` | no | - |
| `values.weightDeltaGrams` | `number` | no | - |
| `values.sortOrder` | `number` | no | - |
| `values.isActive` | `boolean` | no | - |
| `values.metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ values: ({ id: string; organizationId: string; optionId: string; code: string; label: string; swatchHex: null | string; priceDeltaCents: number; priceDeltaBps: number; costDeltaCents: number; costDeltaBps: number; weightDeltaGrams: number; sortOrder: number; isActive: boolean; metadata: JsonValue; createdAt: string; updatedAt: string; })[]; }) & ({ id: string; organizationId: string; code: string; name: string; displayType: "COLOR" | "SELECT" | "SIZE" | "TEXT"; sortOrder: number; isActive: boolean; metadata: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; creat...
```

#### TypeScript SDK Example

```ts
const result = await sdk.variants.createOption({
  "code": "string",
  "name": "Acme Operations",
  "displayType": "COLOR",
  "sortOrder": 1,
  "isActive": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/options" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "displayType": "COLOR",
  "sortOrder": 1,
  "isActive": true
}'
```

## GET /api/v1/variants/options

### List Options

- SDK Method: `sdk.variants.listOptions`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `displayType` | `"COLOR" \| "SELECT" \| "SIZE" \| "TEXT"` | no | enum: COLOR, SELECT, SIZE, TEXT |
| `isActive` | `"false" \| "true"` | no | enum: false, true |
| `search` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `options` | `({ _count: { templateOptions: number; variantAttributes: number; }; values: ({ _count: JsonValue; } & { id: JsonValue; organizationId: Js...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.listOptions({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/variants/options" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/variants/options/:optionId

### Get Option

- SDK Method: `sdk.variants.getOption`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `optionId` | `string` |

#### Response Type

```ts
({ _count: { templateOptions: number; variantAttributes: number; }; values: ({ _count: { templateOptionValues: number; variantAttributes: number; }; } & ({ id: string; organizationId: string; optionId: string; code: string; label: string; swatchHex: null | string; priceDeltaCents: number; priceDeltaBps: number; costDeltaCents: number; costDeltaBps: number; weightDeltaGrams: number; sortOrder: number; isActive: boolean; metadata: JsonValue; createdAt: string; updatedAt: string; }))[]; }) & ({ id: string; organizationId: string; code: string; name: string; displayType: "COLOR" | "SELECT" | "S...
```

#### TypeScript SDK Example

```ts
const result = await sdk.variants.getOption("optionId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/variants/options/{optionId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/variants/options/:optionId

### Update Option

- SDK Method: `sdk.variants.updateOption`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `optionId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `displayType` | `"COLOR" \| "SELECT" \| "SIZE" \| "TEXT"` | no | enum: COLOR, SELECT, SIZE, TEXT |
| `sortOrder` | `number` | no | - |
| `isActive` | `boolean` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ values: ({ id: string; organizationId: string; optionId: string; code: string; label: string; swatchHex: null | string; priceDeltaCents: number; priceDeltaBps: number; costDeltaCents: number; costDeltaBps: number; weightDeltaGrams: number; sortOrder: number; isActive: boolean; metadata: JsonValue; createdAt: string; updatedAt: string; })[]; }) & ({ id: string; organizationId: string; code: string; name: string; displayType: "COLOR" | "SELECT" | "SIZE" | "TEXT"; sortOrder: number; isActive: boolean; metadata: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; creat...
```

#### TypeScript SDK Example

```ts
const result = await sdk.variants.updateOption("optionId", {
  "name": "Acme Operations",
  "displayType": "COLOR",
  "sortOrder": 1,
  "isActive": true,
  "metadata": {}
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/variants/options/{optionId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "displayType": "COLOR",
  "sortOrder": 1,
  "isActive": true,
  "metadata": {}
}'
```

## POST /api/v1/variants/options/:optionId/values

### Add Option Values

- SDK Method: `sdk.variants.addOptionValues`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `optionId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `values` | `({ code: string; label: string; swatchHex?: null \| string; priceDeltaCents?: number; priceDeltaBps?: number; costDeltaCents?: number; cos...` | yes | - |
| `values.code` | `string` | yes | - |
| `values.label` | `string` | yes | - |
| `values.swatchHex` | `string` | no | nullable |
| `values.priceDeltaCents` | `number` | no | - |
| `values.priceDeltaBps` | `number` | no | - |
| `values.costDeltaCents` | `number` | no | - |
| `values.costDeltaBps` | `number` | no | - |
| `values.weightDeltaGrams` | `number` | no | - |
| `values.sortOrder` | `number` | no | - |
| `values.isActive` | `boolean` | no | - |
| `values.metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ values: ({ id: string; organizationId: string; optionId: string; code: string; label: string; swatchHex: null | string; priceDeltaCents: number; priceDeltaBps: number; costDeltaCents: number; costDeltaBps: number; weightDeltaGrams: number; sortOrder: number; isActive: boolean; metadata: JsonValue; createdAt: string; updatedAt: string; })[]; }) & ({ id: string; organizationId: string; code: string; name: string; displayType: "COLOR" | "SELECT" | "SIZE" | "TEXT"; sortOrder: number; isActive: boolean; metadata: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; creat...
```

#### TypeScript SDK Example

```ts
const result = await sdk.variants.addOptionValues("optionId", {
  "values": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/options/{optionId}/values" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "values": "string"
}'
```

## POST /api/v1/variants/options/:optionId/values/reorder

### Reorder Option Values

- SDK Method: `sdk.variants.reorderOptionValues`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `optionId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderedValueIds` | `string[]` | yes | - |

#### Response Type

```ts
({ _count: { templateOptions: number; variantAttributes: number; }; values: ({ _count: { templateOptionValues: number; variantAttributes: number; }; } & ({ id: string; organizationId: string; optionId: string; code: string; label: string; swatchHex: null | string; priceDeltaCents: number; priceDeltaBps: number; costDeltaCents: number; costDeltaBps: number; weightDeltaGrams: number; sortOrder: number; isActive: boolean; metadata: JsonValue; createdAt: string; updatedAt: string; }))[]; }) & ({ id: string; organizationId: string; code: string; name: string; displayType: "COLOR" | "SELECT" | "S...
```

#### TypeScript SDK Example

```ts
const result = await sdk.variants.reorderOptionValues("optionId", {
  "orderedValueIds": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/options/{optionId}/values/reorder" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "orderedValueIds": [
    "string"
  ]
}'
```

## PATCH /api/v1/variants/options/:optionId/values/:valueId

### Update Option Value

- SDK Method: `sdk.variants.updateOptionValue`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `optionId` | `string` |
| `valueId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `label` | `string` | no | - |
| `swatchHex` | `string` | no | nullable |
| `priceDeltaCents` | `number` | no | - |
| `priceDeltaBps` | `number` | no | - |
| `costDeltaCents` | `number` | no | - |
| `costDeltaBps` | `number` | no | - |
| `weightDeltaGrams` | `number` | no | - |
| `sortOrder` | `number` | no | - |
| `isActive` | `boolean` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
{ _count: { templateOptionValues: number; variantAttributes: number; }; } & ({ id: string; organizationId: string; optionId: string; code: string; label: string; swatchHex: null | string; priceDeltaCents: number; priceDeltaBps: number; costDeltaCents: number; costDeltaBps: number; weightDeltaGrams: number; sortOrder: number; isActive: boolean; metadata: JsonValue; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.variants.updateOptionValue("optionId", "valueId", {
  "label": "string",
  "swatchHex": "string",
  "priceDeltaCents": 25000,
  "priceDeltaBps": 25000,
  "costDeltaCents": 25000
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/variants/options/{optionId}/values/{valueId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "label": "string",
  "swatchHex": "string",
  "priceDeltaCents": 25000,
  "priceDeltaBps": 25000,
  "costDeltaCents": 25000
}'
```

## POST /api/v1/variants/templates

### Create Template

- SDK Method: `sdk.variants.createTemplate`
- Auth Mode: `organization`
- Required Permissions: `item:[create]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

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
| `tags` | `string[]` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |
| `options` | `{ optionId: string; valueIds?: string[]; valueOverrides?: { optionValueId: JsonValue; priceDeltaCents?: JsonValue; priceDeltaBps?: JsonVa...` | no | - |
| `options.optionId` | `string` | yes | - |
| `options.valueIds` | `string[]` | no | - |
| `options.valueOverrides` | `{ optionValueId: JsonValue; priceDeltaCents?: JsonValue; priceDeltaBps?: JsonValue; costDeltaCents?: JsonValue; costDeltaBps?: JsonValue;...` | no | - |
| `options.valueOverrides.optionValueId` | `JsonValue` | yes | - |
| `options.valueOverrides.priceDeltaCents` | `JsonValue` | no | - |
| `options.valueOverrides.priceDeltaBps` | `JsonValue` | no | - |
| `options.valueOverrides.costDeltaCents` | `JsonValue` | no | - |
| `options.valueOverrides.costDeltaBps` | `JsonValue` | no | - |
| `options.valueOverrides.weightDeltaGrams` | `JsonValue` | no | - |
| `options.valueOverrides.sortOrder` | `JsonValue` | no | - |
| `options.sortOrder` | `number` | no | - |
| `autoGenerateMatrix` | `boolean` | no | - |
| `skuPattern` | `string` | no | - |
| `namePattern` | `string` | no | - |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `{ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL...` | yes | - |
| `template.id` | `string` | yes | - |
| `template.organizationId` | `string` | yes | - |
| `template.sku` | `string` | yes | - |
| `template.name` | `string` | yes | - |
| `template.description` | `string` | yes | nullable |
| `template.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `template.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `template.unitOfMeasure` | `string` | yes | - |
| `template.baseUnitId` | `string` | yes | nullable |
| `template.defaultPurchaseUnitId` | `string` | yes | nullable |
| `template.defaultSalesUnitId` | `string` | yes | nullable |
| `template.defaultProductionUnitId` | `string` | yes | nullable |
| `template.currency` | `string` | yes | - |
| `template.salePriceCents` | `number` | yes | - |
| `template.costPriceCents` | `number` | yes | - |
| `template.trackInventory` | `boolean` | yes | - |
| `template.allowNegativeStock` | `boolean` | yes | - |
| `template.reorderPoint` | `number` | yes | nullable |
| `template.targetStockQty` | `number` | yes | nullable |
| `template.trackExpiry` | `boolean` | yes | - |
| `template.shelfLifeDays` | `number` | yes | nullable |
| `template.expiryWarningDays` | `number` | yes | nullable |
| `template.expiryCriticalDays` | `number` | yes | nullable |
| `template.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `template.isBundle` | `boolean` | yes | - |
| `template.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `template.parentItemId` | `string` | yes | nullable |
| `template.variantKey` | `string` | yes | nullable |
| `template.inheritParentPricing` | `boolean` | yes | - |
| `template.salePriceOverrideCents` | `number` | yes | nullable |
| `template.costPriceOverrideCents` | `number` | yes | nullable |
| `template.barcode` | `string` | yes | nullable |
| `template.imageUrl` | `string` | yes | nullable |
| `template.weightGrams` | `number` | yes | nullable |
| `template.lengthMm` | `number` | yes | nullable |
| `template.widthMm` | `number` | yes | nullable |
| `template.heightMm` | `number` | yes | nullable |
| `template.shippingClass` | `string` | yes | nullable |
| `template.visibleInPos` | `boolean` | yes | - |
| `template.visibleInB2b` | `boolean` | yes | - |
| `template.visibleOnline` | `boolean` | yes | - |
| `template.tags` | `string[]` | yes | - |
| `template.metadata` | `JsonValue` | yes | - |
| `template.version` | `number` | yes | - |
| `template.createdByUserId` | `string` | yes | nullable |
| `template.updatedByUserId` | `string` | yes | nullable |
| `template.archivedAt` | `string` | yes | nullable |
| `template.archivedByUserId` | `string` | yes | nullable |
| `template.createdAt` | `string` | yes | - |
| `template.updatedAt` | `string` | yes | - |
| `template.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `template.kraItemClassCode` | `string` | yes | nullable |
| `template.kraItemTypeCode` | `string` | yes | nullable |
| `template.kraPackagingUnitCode` | `string` | yes | nullable |
| `template.kraQuantityUnitCode` | `string` | yes | nullable |
| `template.kraOriginNationCode` | `string` | yes | nullable |
| `template.kraRegisteredItemCode` | `string` | yes | nullable |
| `template.kraLastSyncedAt` | `string` | yes | nullable |
| `template.kraLastSyncError` | `string` | yes | nullable |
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
| `templateOptions` | `(({ allowedValues: ({ optionValue: JsonValue; } & { id: JsonValue; organizationId: JsonValue; templateOptionId: JsonValue; optionValueId:...` | yes | - |
| `generatedMatrix` | `{ organizationId: string; templateId: string; createdCount: number; existingSkippedCount: number; conflictSkippedCount: number; createdVa...` | yes | nullable |
| `generatedMatrix.organizationId` | `string` | yes | - |
| `generatedMatrix.templateId` | `string` | yes | - |
| `generatedMatrix.createdCount` | `number` | yes | - |
| `generatedMatrix.existingSkippedCount` | `number` | yes | - |
| `generatedMatrix.conflictSkippedCount` | `number` | yes | - |
| `generatedMatrix.createdVariants` | `({ variantAttributes: JsonValue[]; } & ({ id: string; organizationId: string; sku: string; name: string; description: JsonValue; type: Js...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.createTemplate({
  "sku": "ESP-250G",
  "name": "Acme Operations",
  "description": "string",
  "type": "CONSUMABLE",
  "status": "ACTIVE"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/templates" \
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

## POST /api/v1/variants/templates/:itemId/promote

### Promote To Template

- SDK Method: `sdk.variants.promoteToTemplate`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `options` | `{ optionId: string; valueIds?: string[]; valueOverrides?: { optionValueId: JsonValue; priceDeltaCents?: JsonValue; priceDeltaBps?: JsonVa...` | no | - |
| `options.optionId` | `string` | yes | - |
| `options.valueIds` | `string[]` | no | - |
| `options.valueOverrides` | `{ optionValueId: JsonValue; priceDeltaCents?: JsonValue; priceDeltaBps?: JsonValue; costDeltaCents?: JsonValue; costDeltaBps?: JsonValue;...` | no | - |
| `options.valueOverrides.optionValueId` | `JsonValue` | yes | - |
| `options.valueOverrides.priceDeltaCents` | `JsonValue` | no | - |
| `options.valueOverrides.priceDeltaBps` | `JsonValue` | no | - |
| `options.valueOverrides.costDeltaCents` | `JsonValue` | no | - |
| `options.valueOverrides.costDeltaBps` | `JsonValue` | no | - |
| `options.valueOverrides.weightDeltaGrams` | `JsonValue` | no | - |
| `options.valueOverrides.sortOrder` | `JsonValue` | no | - |
| `options.sortOrder` | `number` | no | - |
| `autoGenerateMatrix` | `boolean` | no | - |
| `skuPattern` | `string` | no | - |
| `namePattern` | `string` | no | - |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `{ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL...` | yes | - |
| `template.id` | `string` | yes | - |
| `template.organizationId` | `string` | yes | - |
| `template.sku` | `string` | yes | - |
| `template.name` | `string` | yes | - |
| `template.description` | `string` | yes | nullable |
| `template.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `template.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `template.unitOfMeasure` | `string` | yes | - |
| `template.baseUnitId` | `string` | yes | nullable |
| `template.defaultPurchaseUnitId` | `string` | yes | nullable |
| `template.defaultSalesUnitId` | `string` | yes | nullable |
| `template.defaultProductionUnitId` | `string` | yes | nullable |
| `template.currency` | `string` | yes | - |
| `template.salePriceCents` | `number` | yes | - |
| `template.costPriceCents` | `number` | yes | - |
| `template.trackInventory` | `boolean` | yes | - |
| `template.allowNegativeStock` | `boolean` | yes | - |
| `template.reorderPoint` | `number` | yes | nullable |
| `template.targetStockQty` | `number` | yes | nullable |
| `template.trackExpiry` | `boolean` | yes | - |
| `template.shelfLifeDays` | `number` | yes | nullable |
| `template.expiryWarningDays` | `number` | yes | nullable |
| `template.expiryCriticalDays` | `number` | yes | nullable |
| `template.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `template.isBundle` | `boolean` | yes | - |
| `template.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `template.parentItemId` | `string` | yes | nullable |
| `template.variantKey` | `string` | yes | nullable |
| `template.inheritParentPricing` | `boolean` | yes | - |
| `template.salePriceOverrideCents` | `number` | yes | nullable |
| `template.costPriceOverrideCents` | `number` | yes | nullable |
| `template.barcode` | `string` | yes | nullable |
| `template.imageUrl` | `string` | yes | nullable |
| `template.weightGrams` | `number` | yes | nullable |
| `template.lengthMm` | `number` | yes | nullable |
| `template.widthMm` | `number` | yes | nullable |
| `template.heightMm` | `number` | yes | nullable |
| `template.shippingClass` | `string` | yes | nullable |
| `template.visibleInPos` | `boolean` | yes | - |
| `template.visibleInB2b` | `boolean` | yes | - |
| `template.visibleOnline` | `boolean` | yes | - |
| `template.tags` | `string[]` | yes | - |
| `template.metadata` | `JsonValue` | yes | - |
| `template.version` | `number` | yes | - |
| `template.createdByUserId` | `string` | yes | nullable |
| `template.updatedByUserId` | `string` | yes | nullable |
| `template.archivedAt` | `string` | yes | nullable |
| `template.archivedByUserId` | `string` | yes | nullable |
| `template.createdAt` | `string` | yes | - |
| `template.updatedAt` | `string` | yes | - |
| `template.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `template.kraItemClassCode` | `string` | yes | nullable |
| `template.kraItemTypeCode` | `string` | yes | nullable |
| `template.kraPackagingUnitCode` | `string` | yes | nullable |
| `template.kraQuantityUnitCode` | `string` | yes | nullable |
| `template.kraOriginNationCode` | `string` | yes | nullable |
| `template.kraRegisteredItemCode` | `string` | yes | nullable |
| `template.kraLastSyncedAt` | `string` | yes | nullable |
| `template.kraLastSyncError` | `string` | yes | nullable |
| `templateOptions` | `(({ allowedValues: ({ optionValue: JsonValue; } & { id: JsonValue; organizationId: JsonValue; templateOptionId: JsonValue; optionValueId:...` | yes | - |
| `generatedMatrix` | `{ organizationId: string; templateId: string; createdCount: number; existingSkippedCount: number; conflictSkippedCount: number; createdVa...` | yes | nullable |
| `generatedMatrix.organizationId` | `string` | yes | - |
| `generatedMatrix.templateId` | `string` | yes | - |
| `generatedMatrix.createdCount` | `number` | yes | - |
| `generatedMatrix.existingSkippedCount` | `number` | yes | - |
| `generatedMatrix.conflictSkippedCount` | `number` | yes | - |
| `generatedMatrix.createdVariants` | `({ variantAttributes: JsonValue[]; } & ({ id: string; organizationId: string; sku: string; name: string; description: JsonValue; type: Js...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.promoteToTemplate("itemId", {
  "options": "string",
  "autoGenerateMatrix": true,
  "skuPattern": "ESP-250G",
  "namePattern": "Acme Operations",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/templates/{itemId}/promote" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "options": "string",
  "autoGenerateMatrix": true,
  "skuPattern": "ESP-250G",
  "namePattern": "Acme Operations",
  "reason": "string"
}'
```

## GET /api/v1/variants/templates

### List Templates

- SDK Method: `sdk.variants.listTemplates`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | no | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | no | enum: ACTIVE, ARCHIVED, DRAFT |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `templates` | `({ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIA...` | yes | - |
| `templates.id` | `string` | yes | - |
| `templates.organizationId` | `string` | yes | - |
| `templates.sku` | `string` | yes | - |
| `templates.name` | `string` | yes | - |
| `templates.description` | `string` | yes | nullable |
| `templates.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `templates.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `templates.unitOfMeasure` | `string` | yes | - |
| `templates.baseUnitId` | `string` | yes | nullable |
| `templates.defaultPurchaseUnitId` | `string` | yes | nullable |
| `templates.defaultSalesUnitId` | `string` | yes | nullable |
| `templates.defaultProductionUnitId` | `string` | yes | nullable |
| `templates.currency` | `string` | yes | - |
| `templates.salePriceCents` | `number` | yes | - |
| `templates.costPriceCents` | `number` | yes | - |
| `templates.trackInventory` | `boolean` | yes | - |
| `templates.allowNegativeStock` | `boolean` | yes | - |
| `templates.reorderPoint` | `number` | yes | nullable |
| `templates.targetStockQty` | `number` | yes | nullable |
| `templates.trackExpiry` | `boolean` | yes | - |
| `templates.shelfLifeDays` | `number` | yes | nullable |
| `templates.expiryWarningDays` | `number` | yes | nullable |
| `templates.expiryCriticalDays` | `number` | yes | nullable |
| `templates.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `templates.isBundle` | `boolean` | yes | - |
| `templates.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `templates.parentItemId` | `string` | yes | nullable |
| `templates.variantKey` | `string` | yes | nullable |
| `templates.inheritParentPricing` | `boolean` | yes | - |
| `templates.salePriceOverrideCents` | `number` | yes | nullable |
| `templates.costPriceOverrideCents` | `number` | yes | nullable |
| `templates.barcode` | `string` | yes | nullable |
| `templates.imageUrl` | `string` | yes | nullable |
| `templates.weightGrams` | `number` | yes | nullable |
| `templates.lengthMm` | `number` | yes | nullable |
| `templates.widthMm` | `number` | yes | nullable |
| `templates.heightMm` | `number` | yes | nullable |
| `templates.shippingClass` | `string` | yes | nullable |
| `templates.visibleInPos` | `boolean` | yes | - |
| `templates.visibleInB2b` | `boolean` | yes | - |
| `templates.visibleOnline` | `boolean` | yes | - |
| `templates.tags` | `string[]` | yes | - |
| `templates.metadata` | `JsonValue` | yes | - |
| `templates.version` | `number` | yes | - |
| `templates.createdByUserId` | `string` | yes | nullable |
| `templates.updatedByUserId` | `string` | yes | nullable |
| `templates.archivedAt` | `string` | yes | nullable |
| `templates.archivedByUserId` | `string` | yes | nullable |
| `templates.createdAt` | `string` | yes | - |
| `templates.updatedAt` | `string` | yes | - |
| `templates.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `templates.kraItemClassCode` | `string` | yes | nullable |
| `templates.kraItemTypeCode` | `string` | yes | nullable |
| `templates.kraPackagingUnitCode` | `string` | yes | nullable |
| `templates.kraQuantityUnitCode` | `string` | yes | nullable |
| `templates.kraOriginNationCode` | `string` | yes | nullable |
| `templates.kraRegisteredItemCode` | `string` | yes | nullable |
| `templates.kraLastSyncedAt` | `string` | yes | nullable |
| `templates.kraLastSyncError` | `string` | yes | nullable |
| `templates.variantCount` | `number` | yes | - |
| `templates.activeVariantCount` | `number` | yes | - |
| `templates.stockSummary` | `{ totalOnHandQty: number; totalReservedQty: number; totalAvailableQty: number; }` | yes | - |
| `templates.stockSummary.totalOnHandQty` | `number` | yes | - |
| `templates.stockSummary.totalReservedQty` | `number` | yes | - |
| `templates.stockSummary.totalAvailableQty` | `number` | yes | - |
| `templates.templateOptions` | `({ allowedValues: JsonValue[]; option: { code: JsonValue; displayType: JsonValue; id: JsonValue; name: JsonValue; }; } & { id: string; or...` | yes | - |
| `templates.templateOptions.allowedValues` | `JsonValue[]` | yes | - |
| `templates.templateOptions.option` | `{ code: JsonValue; displayType: JsonValue; id: JsonValue; name: JsonValue; }` | yes | - |
| `templates.templateOptions.option.code` | `JsonValue` | yes | - |
| `templates.templateOptions.option.displayType` | `JsonValue` | yes | - |
| `templates.templateOptions.option.id` | `JsonValue` | yes | - |
| `templates.templateOptions.option.name` | `JsonValue` | yes | - |
| `templates.templateOptions.} & { id` | `string` | yes | - |
| `templates.templateOptions.organizationId` | `string` | yes | - |
| `templates.templateOptions.templateItemId` | `string` | yes | - |
| `templates.templateOptions.optionId` | `string` | yes | - |
| `templates.templateOptions.sortOrder` | `number` | yes | - |
| `templates.templateOptions.createdAt` | `string` | yes | - |
| `templates.templateOptions.updatedAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.listTemplates({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/variants/templates" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/variants/templates/:templateId

### Get Template

- SDK Method: `sdk.variants.getTemplate`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `templateId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `template` | `{ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL...` | yes | - |
| `template.id` | `string` | yes | - |
| `template.organizationId` | `string` | yes | - |
| `template.sku` | `string` | yes | - |
| `template.name` | `string` | yes | - |
| `template.description` | `string` | yes | nullable |
| `template.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `template.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `template.unitOfMeasure` | `string` | yes | - |
| `template.baseUnitId` | `string` | yes | nullable |
| `template.defaultPurchaseUnitId` | `string` | yes | nullable |
| `template.defaultSalesUnitId` | `string` | yes | nullable |
| `template.defaultProductionUnitId` | `string` | yes | nullable |
| `template.currency` | `string` | yes | - |
| `template.salePriceCents` | `number` | yes | - |
| `template.costPriceCents` | `number` | yes | - |
| `template.trackInventory` | `boolean` | yes | - |
| `template.allowNegativeStock` | `boolean` | yes | - |
| `template.reorderPoint` | `number` | yes | nullable |
| `template.targetStockQty` | `number` | yes | nullable |
| `template.trackExpiry` | `boolean` | yes | - |
| `template.shelfLifeDays` | `number` | yes | nullable |
| `template.expiryWarningDays` | `number` | yes | nullable |
| `template.expiryCriticalDays` | `number` | yes | nullable |
| `template.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `template.isBundle` | `boolean` | yes | - |
| `template.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `template.parentItemId` | `string` | yes | nullable |
| `template.variantKey` | `string` | yes | nullable |
| `template.inheritParentPricing` | `boolean` | yes | - |
| `template.salePriceOverrideCents` | `number` | yes | nullable |
| `template.costPriceOverrideCents` | `number` | yes | nullable |
| `template.barcode` | `string` | yes | nullable |
| `template.imageUrl` | `string` | yes | nullable |
| `template.weightGrams` | `number` | yes | nullable |
| `template.lengthMm` | `number` | yes | nullable |
| `template.widthMm` | `number` | yes | nullable |
| `template.heightMm` | `number` | yes | nullable |
| `template.shippingClass` | `string` | yes | nullable |
| `template.visibleInPos` | `boolean` | yes | - |
| `template.visibleInB2b` | `boolean` | yes | - |
| `template.visibleOnline` | `boolean` | yes | - |
| `template.tags` | `string[]` | yes | - |
| `template.metadata` | `JsonValue` | yes | - |
| `template.version` | `number` | yes | - |
| `template.createdByUserId` | `string` | yes | nullable |
| `template.updatedByUserId` | `string` | yes | nullable |
| `template.archivedAt` | `string` | yes | nullable |
| `template.archivedByUserId` | `string` | yes | nullable |
| `template.createdAt` | `string` | yes | - |
| `template.updatedAt` | `string` | yes | - |
| `template.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `template.kraItemClassCode` | `string` | yes | nullable |
| `template.kraItemTypeCode` | `string` | yes | nullable |
| `template.kraPackagingUnitCode` | `string` | yes | nullable |
| `template.kraQuantityUnitCode` | `string` | yes | nullable |
| `template.kraOriginNationCode` | `string` | yes | nullable |
| `template.kraRegisteredItemCode` | `string` | yes | nullable |
| `template.kraLastSyncedAt` | `string` | yes | nullable |
| `template.kraLastSyncError` | `string` | yes | nullable |
| `template.addonGroups` | `({ id: string; code: string; name: string; description: null \| string; selectionMode: "MULTIPLE" \| "SINGLE"; minSelections: number; maxSe...` | yes | - |
| `template.addonGroups.id` | `string` | yes | - |
| `template.addonGroups.code` | `string` | yes | - |
| `template.addonGroups.name` | `string` | yes | - |
| `template.addonGroups.description` | `string` | yes | nullable |
| `template.addonGroups.selectionMode` | `"MULTIPLE" \| "SINGLE"` | yes | enum: MULTIPLE, SINGLE |
| `template.addonGroups.minSelections` | `number` | yes | - |
| `template.addonGroups.maxSelections` | `number` | yes | nullable |
| `template.addonGroups.isRequired` | `boolean` | yes | - |
| `template.addonGroups.includedFreeSelections` | `number` | yes | - |
| `template.addonGroups.sortOrder` | `number` | yes | - |
| `template.addonGroups.isEnabled` | `boolean` | yes | - |
| `template.addonGroups.inheritedFromTemplate` | `boolean` | yes | - |
| `template.addonGroups.hasItemBindingOverride` | `boolean` | yes | - |
| `template.addonGroups.options` | `{ id: string; addonGroupId: string; code: string; name: string; description: JsonValue; priceDeltaCents: number; chargeScope: JsonValue; ...` | yes | - |
| `template.addonGroups.options.id` | `string` | yes | - |
| `template.addonGroups.options.addonGroupId` | `string` | yes | - |
| `template.addonGroups.options.code` | `string` | yes | - |
| `template.addonGroups.options.name` | `string` | yes | - |
| `template.addonGroups.options.description` | `JsonValue` | yes | - |
| `template.addonGroups.options.priceDeltaCents` | `number` | yes | - |
| `template.addonGroups.options.chargeScope` | `JsonValue` | yes | - |
| `template.addonGroups.options.maxQuantity` | `number` | yes | - |
| `template.addonGroups.options.componentItemId` | `JsonValue` | yes | - |
| `template.addonGroups.options.componentItem` | `JsonValue` | yes | - |
| `template.addonGroups.options.componentPackId` | `JsonValue` | yes | - |
| `template.addonGroups.options.componentPack` | `JsonValue` | yes | - |
| `template.addonGroups.options.componentQuantity` | `number` | yes | - |
| `template.addonGroups.options.unitsPerComponentPack` | `number` | yes | - |
| `template.addonGroups.options.componentBaseQtyPerSelection` | `number` | yes | - |
| `template.addonGroups.options.scrapBps` | `number` | yes | - |
| `template.addonGroups.options.operationSequence` | `JsonValue` | yes | - |
| `template.addonGroups.options.productionInstructions` | `JsonValue` | yes | - |
| `template.addonGroups.options.isDefault` | `boolean` | yes | - |
| `template.addonGroups.options.isEnabled` | `boolean` | yes | - |
| `template.addonGroups.options.sortOrder` | `number` | yes | - |
| `template.addonGroups.options.hasItemOverride` | `boolean` | yes | - |
| `template.effectiveEngineering` | `{ bom: null \| { id: string; code: string; name: string; version: number; yieldQty: number; sourceItemId: null \| string; inheritedFromTemp...` | yes | - |
| `template.effectiveEngineering.bom` | `{ id: string; code: string; name: string; version: number; yieldQty: number; sourceItemId: null \| string; inheritedFromTemplate: boolean;...` | yes | nullable |
| `template.effectiveEngineering.bom.id` | `string` | yes | - |
| `template.effectiveEngineering.bom.code` | `string` | yes | - |
| `template.effectiveEngineering.bom.name` | `string` | yes | - |
| `template.effectiveEngineering.bom.version` | `number` | yes | - |
| `template.effectiveEngineering.bom.yieldQty` | `number` | yes | - |
| `template.effectiveEngineering.bom.sourceItemId` | `string` | yes | nullable |
| `template.effectiveEngineering.bom.inheritedFromTemplate` | `boolean` | yes | - |
| `template.effectiveEngineering.bom.lineCount` | `number` | yes | - |
| `template.effectiveEngineering.routing` | `{ id: string; code: string; name: string; version: number; sourceItemId: null \| string; inheritedFromTemplate: boolean; operationCount: n...` | yes | nullable |
| `template.effectiveEngineering.routing.id` | `string` | yes | - |
| `template.effectiveEngineering.routing.code` | `string` | yes | - |
| `template.effectiveEngineering.routing.name` | `string` | yes | - |
| `template.effectiveEngineering.routing.version` | `number` | yes | - |
| `template.effectiveEngineering.routing.sourceItemId` | `string` | yes | nullable |
| `template.effectiveEngineering.routing.inheritedFromTemplate` | `boolean` | yes | - |
| `template.effectiveEngineering.routing.operationCount` | `number` | yes | - |
| `template.templatePriceBookRules` | `({ id: string; priceBookId: string; priceBookCode: string; priceBookName: string; direction: "PURCHASE" \| "SALES"; currency: string; name...` | yes | - |
| `template.templatePriceBookRules.id` | `string` | yes | - |
| `template.templatePriceBookRules.priceBookId` | `string` | yes | - |
| `template.templatePriceBookRules.priceBookCode` | `string` | yes | - |
| `template.templatePriceBookRules.priceBookName` | `string` | yes | - |
| `template.templatePriceBookRules.direction` | `"PURCHASE" \| "SALES"` | yes | enum: PURCHASE, SALES |
| `template.templatePriceBookRules.currency` | `string` | yes | - |
| `template.templatePriceBookRules.name` | `string` | yes | - |
| `template.templatePriceBookRules.pricingModel` | `"FLAT" \| "GRADUATED" \| "PACKAGE" \| "VOLUME"` | yes | enum: FLAT, GRADUATED, PACKAGE, VOLUME |
| `template.templatePriceBookRules.baseUnitPriceCents` | `number` | yes | - |
| `template.templatePriceBookRules.minQuantity` | `number` | yes | - |
| `template.templatePriceBookRules.maxQuantity` | `number` | yes | nullable |
| `template.templatePriceBookRules.priority` | `number` | yes | - |
| `template.templatePriceBookRules.isActive` | `boolean` | yes | - |
| `template.outOfSyncDeltaCount` | `number` | yes | - |
| `template.variants` | `({ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIA...` | yes | - |
| `template.variants.id` | `string` | yes | - |
| `template.variants.organizationId` | `string` | yes | - |
| `template.variants.sku` | `string` | yes | - |
| `template.variants.name` | `string` | yes | - |
| `template.variants.description` | `string` | yes | nullable |
| `template.variants.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `template.variants.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `template.variants.unitOfMeasure` | `string` | yes | - |
| `template.variants.baseUnitId` | `string` | yes | nullable |
| `template.variants.defaultPurchaseUnitId` | `string` | yes | nullable |
| `template.variants.defaultSalesUnitId` | `string` | yes | nullable |
| `template.variants.defaultProductionUnitId` | `string` | yes | nullable |
| `template.variants.currency` | `string` | yes | - |
| `template.variants.salePriceCents` | `number` | yes | - |
| `template.variants.costPriceCents` | `number` | yes | - |
| `template.variants.trackInventory` | `boolean` | yes | - |
| `template.variants.allowNegativeStock` | `boolean` | yes | - |
| `template.variants.reorderPoint` | `number` | yes | nullable |
| `template.variants.targetStockQty` | `number` | yes | nullable |
| `template.variants.trackExpiry` | `boolean` | yes | - |
| `template.variants.shelfLifeDays` | `number` | yes | nullable |
| `template.variants.expiryWarningDays` | `number` | yes | nullable |
| `template.variants.expiryCriticalDays` | `number` | yes | nullable |
| `template.variants.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `template.variants.isBundle` | `boolean` | yes | - |
| `template.variants.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `template.variants.parentItemId` | `string` | yes | nullable |
| `template.variants.variantKey` | `string` | yes | nullable |
| `template.variants.inheritParentPricing` | `boolean` | yes | - |
| `template.variants.salePriceOverrideCents` | `number` | yes | nullable |
| `template.variants.costPriceOverrideCents` | `number` | yes | nullable |
| `template.variants.barcode` | `string` | yes | nullable |
| `template.variants.imageUrl` | `string` | yes | nullable |
| `template.variants.weightGrams` | `number` | yes | nullable |
| `template.variants.lengthMm` | `number` | yes | nullable |
| `template.variants.widthMm` | `number` | yes | nullable |
| `template.variants.heightMm` | `number` | yes | nullable |
| `template.variants.shippingClass` | `string` | yes | nullable |
| `template.variants.visibleInPos` | `boolean` | yes | - |
| `template.variants.visibleInB2b` | `boolean` | yes | - |
| `template.variants.visibleOnline` | `boolean` | yes | - |
| `template.variants.tags` | `string[]` | yes | - |
| `template.variants.metadata` | `JsonValue` | yes | - |
| `template.variants.version` | `number` | yes | - |
| `template.variants.createdByUserId` | `string` | yes | nullable |
| `template.variants.updatedByUserId` | `string` | yes | nullable |
| `template.variants.archivedAt` | `string` | yes | nullable |
| `template.variants.archivedByUserId` | `string` | yes | nullable |
| `template.variants.createdAt` | `string` | yes | - |
| `template.variants.updatedAt` | `string` | yes | - |
| `template.variants.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `template.variants.kraItemClassCode` | `string` | yes | nullable |
| `template.variants.kraItemTypeCode` | `string` | yes | nullable |
| `template.variants.kraPackagingUnitCode` | `string` | yes | nullable |
| `template.variants.kraQuantityUnitCode` | `string` | yes | nullable |
| `template.variants.kraOriginNationCode` | `string` | yes | nullable |
| `template.variants.kraRegisteredItemCode` | `string` | yes | nullable |
| `template.variants.kraLastSyncedAt` | `string` | yes | nullable |
| `template.variants.kraLastSyncError` | `string` | yes | nullable |
| `template.variants.effectivePricing` | `{ inheritParentPricing: boolean; templateBaseSaleCents: number; templateBaseCostCents: number; templateBaseWeightGrams: null \| number; sa...` | yes | - |
| `template.variants.effectivePricing.inheritParentPricing` | `boolean` | yes | - |
| `template.variants.effectivePricing.templateBaseSaleCents` | `number` | yes | - |
| `template.variants.effectivePricing.templateBaseCostCents` | `number` | yes | - |
| `template.variants.effectivePricing.templateBaseWeightGrams` | `number` | yes | nullable |
| `template.variants.effectivePricing.saleFlatDeltaCents` | `number` | yes | - |
| `template.variants.effectivePricing.saleBpsDelta` | `number` | yes | - |
| `template.variants.effectivePricing.costFlatDeltaCents` | `number` | yes | - |
| `template.variants.effectivePricing.costBpsDelta` | `number` | yes | - |
| `template.variants.effectivePricing.weightDeltaGrams` | `number` | yes | - |
| `template.variants.effectivePricing.calculatedSalePriceCents` | `number` | yes | - |
| `template.variants.effectivePricing.calculatedCostPriceCents` | `number` | yes | - |
| `template.variants.effectivePricing.calculatedWeightGrams` | `number` | yes | nullable |
| `template.variants.effectivePricing.salePriceCents` | `number` | yes | - |
| `template.variants.effectivePricing.costPriceCents` | `number` | yes | - |
| `template.variants.effectivePricing.salePriceSource` | `"CUSTOM" \| "DELTA_CALC" \| "INHERITED" \| "OVERRIDE"` | yes | enum: CUSTOM, DELTA_CALC, INHERITED, OVERRIDE |
| `template.variants.effectivePricing.costPriceSource` | `"CUSTOM" \| "DELTA_CALC" \| "INHERITED" \| "OVERRIDE"` | yes | enum: CUSTOM, DELTA_CALC, INHERITED, OVERRIDE |
| `template.variants.effectivePricing.salePriceInherited` | `boolean` | yes | - |
| `template.variants.effectivePricing.costPriceInherited` | `boolean` | yes | - |
| `template.variants.effectivePricing.isOutOfSyncWithDeltas` | `boolean` | yes | - |
| `template.variants.effectivePricing.attributeDeltas` | `{ optionId: JsonValue; optionValueId: JsonValue; optionCode?: JsonValue; optionName?: JsonValue; valueCode?: JsonValue; valueLabel?: Json...` | yes | - |
| `template.variants.priceBookRuleCount` | `number` | yes | - |
| `template.variants.priceBookRules` | `{ id: string; priceBookId: string; priceBookCode: string; priceBookName: string; direction: JsonValue; currency: string; customerSegment:...` | yes | - |
| `template.variants.priceBookRules.id` | `string` | yes | - |
| `template.variants.priceBookRules.priceBookId` | `string` | yes | - |
| `template.variants.priceBookRules.priceBookCode` | `string` | yes | - |
| `template.variants.priceBookRules.priceBookName` | `string` | yes | - |
| `template.variants.priceBookRules.direction` | `JsonValue` | yes | - |
| `template.variants.priceBookRules.currency` | `string` | yes | - |
| `template.variants.priceBookRules.customerSegment` | `JsonValue` | yes | - |
| `template.variants.priceBookRules.name` | `string` | yes | - |
| `template.variants.priceBookRules.pricingModel` | `JsonValue` | yes | - |
| `template.variants.priceBookRules.baseUnitPriceCents` | `number` | yes | - |
| `template.variants.priceBookRules.minQuantity` | `number` | yes | - |
| `template.variants.priceBookRules.maxQuantity` | `JsonValue` | yes | - |
| `template.variants.priceBookRules.priority` | `number` | yes | - |
| `template.variants.priceBookRules.isActive` | `boolean` | yes | - |
| `template.variants.stockSummary` | `{ onHandQty: number; reservedQty: number; availableQty: number; }` | yes | - |
| `template.variants.stockSummary.onHandQty` | `number` | yes | - |
| `template.variants.stockSummary.reservedQty` | `number` | yes | - |
| `template.variants.stockSummary.availableQty` | `number` | yes | - |
| `template.variants.packs` | `({ id: string; organizationId: string; itemId: string; code: string; name: string; unitOfMeasure: string; unitId: JsonValue; unitsPerPack...` | yes | - |
| `template.variants.packs.id` | `string` | yes | - |
| `template.variants.packs.organizationId` | `string` | yes | - |
| `template.variants.packs.itemId` | `string` | yes | - |
| `template.variants.packs.code` | `string` | yes | - |
| `template.variants.packs.name` | `string` | yes | - |
| `template.variants.packs.unitOfMeasure` | `string` | yes | - |
| `template.variants.packs.unitId` | `JsonValue` | yes | - |
| `template.variants.packs.unitsPerPack` | `number` | yes | - |
| `template.variants.packs.conversionFactorDecimal` | `string \| number` | yes | - |
| `template.variants.packs.allowDecimals` | `boolean` | yes | - |
| `template.variants.packs.minOrderQtyDecimal` | `JsonValue` | yes | - |
| `template.variants.packs.stepQtyDecimal` | `JsonValue` | yes | - |
| `template.variants.packs.barcode` | `JsonValue` | yes | - |
| `template.variants.packs.packSku` | `JsonValue` | yes | - |
| `template.variants.packs.salePriceCents` | `JsonValue` | yes | - |
| `template.variants.packs.costPriceCents` | `JsonValue` | yes | - |
| `template.variants.packs.isSellable` | `boolean` | yes | - |
| `template.variants.packs.isPurchasable` | `boolean` | yes | - |
| `template.variants.packs.isProducible` | `boolean` | yes | - |
| `template.variants.packs.isConsumable` | `boolean` | yes | - |
| `template.variants.packs.isDefaultSalesPack` | `boolean` | yes | - |
| `template.variants.packs.isDefaultPurchasePack` | `boolean` | yes | - |
| `template.variants.packs.minOrderPacks` | `number` | yes | - |
| `template.variants.packs.packStep` | `number` | yes | - |
| `template.variants.packs.weightGrams` | `JsonValue` | yes | - |
| `template.variants.packs.dimensionsJson` | `JsonValue \| boolean` | yes | - |
| `template.variants.packs.isActive` | `boolean` | yes | - |
| `template.variants.packs.metadata` | `JsonValue \| boolean` | yes | - |
| `template.variants.packs.createdAt` | `string` | yes | - |
| `template.variants.packs.updatedAt` | `string` | yes | - |
| `template.variants.stockBalances` | `({ location: JsonValue; } & { id: JsonValue; organizationId: JsonValue; itemId: JsonValue; locationId: JsonValue; onHandQty: JsonValue; r...` | yes | - |
| `template.variants.stockBalances.location` | `JsonValue` | yes | - |
| `template.variants.stockBalances.} & { id` | `JsonValue` | yes | - |
| `template.variants.stockBalances.organizationId` | `JsonValue` | yes | - |
| `template.variants.stockBalances.itemId` | `JsonValue` | yes | - |
| `template.variants.stockBalances.locationId` | `JsonValue` | yes | - |
| `template.variants.stockBalances.onHandQty` | `JsonValue` | yes | - |
| `template.variants.stockBalances.reservedQty` | `JsonValue` | yes | - |
| `template.variants.stockBalances.onHandQtyDecimal` | `JsonValue` | yes | - |
| `template.variants.stockBalances.reservedQtyDecimal` | `JsonValue` | yes | - |
| `template.variants.stockBalances.reorderPointOverride` | `JsonValue` | yes | - |
| `template.variants.stockBalances.targetStockQtyOverride` | `JsonValue` | yes | - |
| `template.variants.stockBalances.lowStockAlertsEnabled` | `JsonValue` | yes | - |
| `template.variants.stockBalances.updatedAt` | `JsonValue` | yes | - |
| `template.variants.variantAttributes` | `({ option: JsonValue; optionValue: JsonValue; } & { id: JsonValue; organizationId: JsonValue; variantItemId: JsonValue; optionId: JsonVal...` | yes | - |
| `template.variants.variantAttributes.option` | `JsonValue` | yes | - |
| `template.variants.variantAttributes.optionValue` | `JsonValue` | yes | - |
| `template.variants.variantAttributes.} & { id` | `JsonValue` | yes | - |
| `template.variants.variantAttributes.organizationId` | `JsonValue` | yes | - |
| `template.variants.variantAttributes.variantItemId` | `JsonValue` | yes | - |
| `template.variants.variantAttributes.optionId` | `JsonValue` | yes | - |
| `template.variants.variantAttributes.optionValueId` | `JsonValue` | yes | - |
| `template.variants.variantAttributes.createdAt` | `JsonValue` | yes | - |
| `template.stockSummary` | `{ totalOnHandQty: number; totalReservedQty: number; totalAvailableQty: number; }` | yes | - |
| `template.stockSummary.totalOnHandQty` | `number` | yes | - |
| `template.stockSummary.totalReservedQty` | `number` | yes | - |
| `template.stockSummary.totalAvailableQty` | `number` | yes | - |
| `template.packs` | `({ id: string; organizationId: string; itemId: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string; unitsPer...` | yes | - |
| `template.packs.id` | `string` | yes | - |
| `template.packs.organizationId` | `string` | yes | - |
| `template.packs.itemId` | `string` | yes | - |
| `template.packs.code` | `string` | yes | - |
| `template.packs.name` | `string` | yes | - |
| `template.packs.unitOfMeasure` | `string` | yes | - |
| `template.packs.unitId` | `string` | yes | nullable |
| `template.packs.unitsPerPack` | `number` | yes | - |
| `template.packs.conversionFactorDecimal` | `string \| number` | yes | - |
| `template.packs.allowDecimals` | `boolean` | yes | - |
| `template.packs.minOrderQtyDecimal` | `string \| number` | yes | nullable |
| `template.packs.stepQtyDecimal` | `string \| number` | yes | nullable |
| `template.packs.barcode` | `string` | yes | nullable |
| `template.packs.packSku` | `string` | yes | nullable |
| `template.packs.salePriceCents` | `number` | yes | nullable |
| `template.packs.costPriceCents` | `number` | yes | nullable |
| `template.packs.isSellable` | `boolean` | yes | - |
| `template.packs.isPurchasable` | `boolean` | yes | - |
| `template.packs.isProducible` | `boolean` | yes | - |
| `template.packs.isConsumable` | `boolean` | yes | - |
| `template.packs.isDefaultSalesPack` | `boolean` | yes | - |
| `template.packs.isDefaultPurchasePack` | `boolean` | yes | - |
| `template.packs.minOrderPacks` | `number` | yes | - |
| `template.packs.packStep` | `number` | yes | - |
| `template.packs.weightGrams` | `number` | yes | nullable |
| `template.packs.dimensionsJson` | `JsonValue` | yes | - |
| `template.packs.isActive` | `boolean` | yes | - |
| `template.packs.metadata` | `JsonValue` | yes | - |
| `template.packs.createdAt` | `string` | yes | - |
| `template.packs.updatedAt` | `string` | yes | - |
| `template.templateOptions` | `(({ allowedValues: JsonValue[]; option: { id: string; organizationId: string; code: string; name: string; displayType: JsonValue; sortOrd...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.getTemplate("templateId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/variants/templates/{templateId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/variants/templates/:templateId/options

### Configure Template Options

- SDK Method: `sdk.variants.configureTemplateOptions`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `templateId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `options` | `{ optionId: string; valueIds?: string[]; valueOverrides?: { optionValueId: string; priceDeltaCents?: JsonValue; priceDeltaBps?: JsonValue...` | yes | - |
| `options.optionId` | `string` | yes | - |
| `options.valueIds` | `string[]` | no | - |
| `options.valueOverrides` | `{ optionValueId: string; priceDeltaCents?: JsonValue; priceDeltaBps?: JsonValue; costDeltaCents?: JsonValue; costDeltaBps?: JsonValue; we...` | no | - |
| `options.valueOverrides.optionValueId` | `string` | yes | - |
| `options.valueOverrides.priceDeltaCents` | `JsonValue` | no | - |
| `options.valueOverrides.priceDeltaBps` | `JsonValue` | no | - |
| `options.valueOverrides.costDeltaCents` | `JsonValue` | no | - |
| `options.valueOverrides.costDeltaBps` | `JsonValue` | no | - |
| `options.valueOverrides.weightDeltaGrams` | `JsonValue` | no | - |
| `options.valueOverrides.sortOrder` | `JsonValue` | no | - |
| `options.sortOrder` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `templateId` | `string` | yes | - |
| `templateOptions` | `(({ allowedValues: ({ optionValue: JsonValue; } & { id: JsonValue; organizationId: JsonValue; templateOptionId: JsonValue; optionValueId:...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.configureTemplateOptions("templateId", {
  "options": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/variants/templates/{templateId}/options" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "options": "string"
}'
```

## POST /api/v1/variants/templates/:templateId/matrix/preview

### Preview Matrix

- SDK Method: `sdk.variants.previewMatrix`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `templateId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `selections` | `{ optionId: string; valueIds?: string[]; }[]` | no | - |
| `selections.optionId` | `string` | yes | - |
| `selections.valueIds` | `string[]` | no | - |
| `skuPattern` | `string` | no | - |
| `namePattern` | `string` | no | - |
| `maxCombinations` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `templateId` | `string` | yes | - |
| `templateSku` | `string` | yes | - |
| `templateName` | `string` | yes | - |
| `summary` | `{ totalCombinations: number; toCreateCount: number; existingCount: number; conflictCount: number; }` | yes | - |
| `summary.totalCombinations` | `number` | yes | - |
| `summary.toCreateCount` | `number` | yes | - |
| `summary.existingCount` | `number` | yes | - |
| `summary.conflictCount` | `number` | yes | - |
| `entries` | `({ variantKey: string; attributes: ({ optionId: string; optionCode: string; optionName: string; optionValueId: string; valueCode: string;...` | yes | - |
| `entries.variantKey` | `string` | yes | - |
| `entries.attributes` | `({ optionId: string; optionCode: string; optionName: string; optionValueId: string; valueCode: string; valueLabel: string; swatchHex: nul...` | yes | - |
| `entries.attributes.optionId` | `string` | yes | - |
| `entries.attributes.optionCode` | `string` | yes | - |
| `entries.attributes.optionName` | `string` | yes | - |
| `entries.attributes.optionValueId` | `string` | yes | - |
| `entries.attributes.valueCode` | `string` | yes | - |
| `entries.attributes.valueLabel` | `string` | yes | - |
| `entries.attributes.swatchHex` | `string` | yes | nullable |
| `entries.attributes.orgPriceDeltaCents` | `number` | no | - |
| `entries.attributes.orgPriceDeltaBps` | `number` | no | - |
| `entries.attributes.orgCostDeltaCents` | `number` | no | - |
| `entries.attributes.orgCostDeltaBps` | `number` | no | - |
| `entries.attributes.orgWeightDeltaGrams` | `number` | no | - |
| `entries.attributes.templatePriceDeltaCents` | `number` | no | nullable |
| `entries.attributes.templatePriceDeltaBps` | `number` | no | nullable |
| `entries.attributes.templateCostDeltaCents` | `number` | no | nullable |
| `entries.attributes.templateCostDeltaBps` | `number` | no | nullable |
| `entries.attributes.templateWeightDeltaGrams` | `number` | no | nullable |
| `entries.suggestedSku` | `string` | yes | - |
| `entries.suggestedName` | `string` | yes | - |
| `entries.suggestedSalePriceCents` | `number` | yes | - |
| `entries.suggestedCostPriceCents` | `number` | yes | - |
| `entries.suggestedWeightGrams` | `number` | yes | nullable |
| `entries.saleFlatDeltaCents` | `number` | yes | - |
| `entries.saleBpsDelta` | `number` | yes | - |
| `entries.costFlatDeltaCents` | `number` | yes | - |
| `entries.costBpsDelta` | `number` | yes | - |
| `entries.weightDeltaGrams` | `number` | yes | - |
| `entries.status` | `"CONFLICT" \| "CREATE" \| "EXISTING"` | yes | enum: CONFLICT, CREATE, EXISTING |
| `entries.existingItemId` | `string` | no | - |
| `entries.existingSku` | `string` | no | - |
| `entries.conflictReason` | `string` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.previewMatrix("templateId", {
  "selections": [
    {
      "optionId": "option_01J9XYZ",
      "valueIds": [
        {}
      ]
    }
  ],
  "skuPattern": "ESP-250G",
  "namePattern": "Acme Operations",
  "maxCombinations": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/templates/{templateId}/matrix/preview" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "selections": [
    {
      "optionId": "option_01J9XYZ",
      "valueIds": [
        {}
      ]
    }
  ],
  "skuPattern": "ESP-250G",
  "namePattern": "Acme Operations",
  "maxCombinations": 1
}'
```

## POST /api/v1/variants/templates/:templateId/matrix/generate

### Generate Matrix

- SDK Method: `sdk.variants.generateMatrix`
- Auth Mode: `organization`
- Required Permissions: `item:[create]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `templateId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `selections` | `{ optionId: string; valueIds?: string[]; }[]` | no | - |
| `selections.optionId` | `string` | yes | - |
| `selections.valueIds` | `string[]` | no | - |
| `skuPattern` | `string` | no | - |
| `namePattern` | `string` | no | - |
| `maxCombinations` | `number` | no | - |
| `skipConflicts` | `boolean` | no | - |
| `defaultStatus` | `"ACTIVE" \| "DRAFT"` | no | enum: ACTIVE, DRAFT |
| `defaultTrackInventory` | `boolean` | no | - |
| `defaultAllowNegativeStock` | `boolean` | no | - |
| `defaultReorderPoint` | `number` | no | nullable |
| `defaultVisibleInPos` | `boolean` | no | - |
| `defaultVisibleInB2b` | `boolean` | no | - |
| `defaultVisibleOnline` | `boolean` | no | - |
| `overridesByVariantKey` | `Record<string, { sku?: string; name?: string; status?: "ACTIVE" \| "DRAFT"; inheritParentPricing?: boolean; salePriceOverrideCents?: null ...` | no | - |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `templateId` | `string` | yes | - |
| `createdCount` | `number` | yes | - |
| `existingSkippedCount` | `number` | yes | - |
| `conflictSkippedCount` | `number` | yes | - |
| `createdVariants` | `({ variantAttributes: ({ option: JsonValue; optionValue: JsonValue; } & { id: JsonValue; organizationId: JsonValue; variantItemId: JsonVa...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.generateMatrix("templateId", {
  "selections": [
    {
      "optionId": "option_01J9XYZ",
      "valueIds": [
        {}
      ]
    }
  ],
  "skuPattern": "ESP-250G",
  "namePattern": "Acme Operations",
  "maxCombinations": 1,
  "skipConflicts": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/templates/{templateId}/matrix/generate" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "selections": [
    {
      "optionId": "option_01J9XYZ",
      "valueIds": [
        {}
      ]
    }
  ],
  "skuPattern": "ESP-250G",
  "namePattern": "Acme Operations",
  "maxCombinations": 1,
  "skipConflicts": true
}'
```

## POST /api/v1/variants/templates/:templateId/variants

### Create Variant

- SDK Method: `sdk.variants.createVariant`
- Auth Mode: `organization`
- Required Permissions: `item:[create]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `templateId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `sku` | `string` | no | - |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `status` | `"ACTIVE" \| "DRAFT"` | no | enum: ACTIVE, DRAFT |
| `inheritParentPricing` | `boolean` | no | - |
| `salePriceOverrideCents` | `number` | no | nullable |
| `costPriceOverrideCents` | `number` | no | nullable |
| `barcode` | `string` | no | nullable |
| `imageUrl` | `string` | no | nullable |
| `weightGrams` | `number` | no | nullable |
| `lengthMm` | `number` | no | nullable |
| `widthMm` | `number` | no | nullable |
| `heightMm` | `number` | no | nullable |
| `shippingClass` | `string` | no | nullable |
| `visibleInPos` | `boolean` | no | - |
| `visibleInB2b` | `boolean` | no | - |
| `visibleOnline` | `boolean` | no | - |
| `trackInventory` | `boolean` | no | - |
| `allowNegativeStock` | `boolean` | no | - |
| `reorderPoint` | `number` | no | nullable |
| `tags` | `string[]` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |
| `attributes` | `{ optionId?: string; optionCode?: string; optionValueId?: string; valueCode?: string; }[]` | yes | - |
| `attributes.optionId` | `string` | no | - |
| `attributes.optionCode` | `string` | no | - |
| `attributes.optionValueId` | `string` | no | - |
| `attributes.valueCode` | `string` | no | - |
| `reason` | `string` | no | - |

#### Response Type

```ts
{ variantAttributes: ({ option: { code: string; displayType: JsonValue; id: string; name: string; }; optionValue: { code: string; id: string; label: string; swatchHex: JsonValue; }; } & { id: string; organizationId: string; variantItemId: string; optionId: string; optionValueId: string; createdAt: string; })[]; } & ({ id: string; organizationId: string; sku: string; name: string; description: null | string; type: "CONSUMABLE" | "MERCH" | "RAW_MATERIAL" | "SELLABLE" | "SERVICE"; status: "ACTIVE" | "ARCHIVED" | "DRAFT"; unitOfMeasure: string; baseUnitId: null | string; defaultPurchaseUnitId: ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.variants.createVariant("templateId", {
  "sku": "ESP-250G",
  "name": "Acme Operations",
  "description": "string",
  "status": "ACTIVE",
  "inheritParentPricing": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/templates/{templateId}/variants" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "sku": "ESP-250G",
  "name": "Acme Operations",
  "description": "string",
  "status": "ACTIVE",
  "inheritParentPricing": true
}'
```

## POST /api/v1/variants/templates/:templateId/variants/bulk-update

### Bulk Update Variants

- SDK Method: `sdk.variants.bulkUpdateVariants`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `templateId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `variantIds` | `string[]` | yes | - |
| `status` | `"ACTIVE" \| "DRAFT"` | no | enum: ACTIVE, DRAFT |
| `inheritParentPricing` | `boolean` | no | - |
| `salePriceOverrideCents` | `number` | no | nullable |
| `costPriceOverrideCents` | `number` | no | nullable |
| `salePriceAdjustmentMode` | `"FLAT_DELTA" \| "PERCENT_DELTA" \| "RESET_TO_DELTA_CALC" \| "SET_FIXED"` | no | enum: FLAT_DELTA, PERCENT_DELTA, RESET_TO_DELTA_CALC, SET_FIXED |
| `salePriceAdjustmentValue` | `number` | no | - |
| `costPriceAdjustmentMode` | `"FLAT_DELTA" \| "PERCENT_DELTA" \| "RESET_TO_DELTA_CALC" \| "SET_FIXED"` | no | enum: FLAT_DELTA, PERCENT_DELTA, RESET_TO_DELTA_CALC, SET_FIXED |
| `costPriceAdjustmentValue` | `number` | no | - |
| `shippingClass` | `string` | no | nullable |
| `weightGrams` | `number` | no | nullable |
| `visibleInPos` | `boolean` | no | - |
| `visibleInB2b` | `boolean` | no | - |
| `visibleOnline` | `boolean` | no | - |
| `allowNegativeStock` | `boolean` | no | - |
| `reorderPoint` | `number` | no | nullable |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `templateId` | `string` | yes | - |
| `updatedCount` | `number` | yes | - |
| `variants` | `({ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIA...` | yes | - |
| `variants.id` | `string` | yes | - |
| `variants.organizationId` | `string` | yes | - |
| `variants.sku` | `string` | yes | - |
| `variants.name` | `string` | yes | - |
| `variants.description` | `string` | yes | nullable |
| `variants.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `variants.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `variants.unitOfMeasure` | `string` | yes | - |
| `variants.baseUnitId` | `string` | yes | nullable |
| `variants.defaultPurchaseUnitId` | `string` | yes | nullable |
| `variants.defaultSalesUnitId` | `string` | yes | nullable |
| `variants.defaultProductionUnitId` | `string` | yes | nullable |
| `variants.currency` | `string` | yes | - |
| `variants.salePriceCents` | `number` | yes | - |
| `variants.costPriceCents` | `number` | yes | - |
| `variants.trackInventory` | `boolean` | yes | - |
| `variants.allowNegativeStock` | `boolean` | yes | - |
| `variants.reorderPoint` | `number` | yes | nullable |
| `variants.targetStockQty` | `number` | yes | nullable |
| `variants.trackExpiry` | `boolean` | yes | - |
| `variants.shelfLifeDays` | `number` | yes | nullable |
| `variants.expiryWarningDays` | `number` | yes | nullable |
| `variants.expiryCriticalDays` | `number` | yes | nullable |
| `variants.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `variants.isBundle` | `boolean` | yes | - |
| `variants.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `variants.parentItemId` | `string` | yes | nullable |
| `variants.variantKey` | `string` | yes | nullable |
| `variants.inheritParentPricing` | `boolean` | yes | - |
| `variants.salePriceOverrideCents` | `number` | yes | nullable |
| `variants.costPriceOverrideCents` | `number` | yes | nullable |
| `variants.barcode` | `string` | yes | nullable |
| `variants.imageUrl` | `string` | yes | nullable |
| `variants.weightGrams` | `number` | yes | nullable |
| `variants.lengthMm` | `number` | yes | nullable |
| `variants.widthMm` | `number` | yes | nullable |
| `variants.heightMm` | `number` | yes | nullable |
| `variants.shippingClass` | `string` | yes | nullable |
| `variants.visibleInPos` | `boolean` | yes | - |
| `variants.visibleInB2b` | `boolean` | yes | - |
| `variants.visibleOnline` | `boolean` | yes | - |
| `variants.tags` | `string[]` | yes | - |
| `variants.metadata` | `JsonValue` | yes | - |
| `variants.version` | `number` | yes | - |
| `variants.createdByUserId` | `string` | yes | nullable |
| `variants.updatedByUserId` | `string` | yes | nullable |
| `variants.archivedAt` | `string` | yes | nullable |
| `variants.archivedByUserId` | `string` | yes | nullable |
| `variants.createdAt` | `string` | yes | - |
| `variants.updatedAt` | `string` | yes | - |
| `variants.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `variants.kraItemClassCode` | `string` | yes | nullable |
| `variants.kraItemTypeCode` | `string` | yes | nullable |
| `variants.kraPackagingUnitCode` | `string` | yes | nullable |
| `variants.kraQuantityUnitCode` | `string` | yes | nullable |
| `variants.kraOriginNationCode` | `string` | yes | nullable |
| `variants.kraRegisteredItemCode` | `string` | yes | nullable |
| `variants.kraLastSyncedAt` | `string` | yes | nullable |
| `variants.kraLastSyncError` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.bulkUpdateVariants("templateId", {
  "variantIds": [
    "string"
  ],
  "status": "ACTIVE",
  "inheritParentPricing": true,
  "salePriceOverrideCents": 25000,
  "costPriceOverrideCents": 25000
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/templates/{templateId}/variants/bulk-update" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "variantIds": [
    "string"
  ],
  "status": "ACTIVE",
  "inheritParentPricing": true,
  "salePriceOverrideCents": 25000,
  "costPriceOverrideCents": 25000
}'
```

## POST /api/v1/variants/templates/:templateId/recalculate-pricing

### Recalculate Template Pricing

- SDK Method: `sdk.variants.recalculateTemplatePricing`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `templateId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `dryRun` | `boolean` | no | - |
| `includeOverrides` | `boolean` | no | - |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `templateId` | `string` | yes | - |
| `dryRun` | `boolean` | yes | - |
| `includeOverrides` | `boolean` | yes | - |
| `totalVariants` | `number` | yes | - |
| `affectedCount` | `number` | yes | - |
| `appliedCount` | `number` | yes | - |
| `changes` | `({ variantId: string; sku: string; name: string; hadOverride: boolean; previousSalePriceCents: number; nextSalePriceCents: number; previo...` | yes | - |
| `changes.variantId` | `string` | yes | - |
| `changes.sku` | `string` | yes | - |
| `changes.name` | `string` | yes | - |
| `changes.hadOverride` | `boolean` | yes | - |
| `changes.previousSalePriceCents` | `number` | yes | - |
| `changes.nextSalePriceCents` | `number` | yes | - |
| `changes.previousCostPriceCents` | `number` | yes | - |
| `changes.nextCostPriceCents` | `number` | yes | - |
| `changes.previousWeightGrams` | `number` | yes | nullable |
| `changes.nextWeightGrams` | `number` | yes | nullable |
| `changes.saleFlatDeltaCents` | `number` | yes | - |
| `changes.saleBpsDelta` | `number` | yes | - |
| `changes.changed` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.recalculateTemplatePricing("templateId", {
  "dryRun": true,
  "includeOverrides": true,
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/templates/{templateId}/recalculate-pricing" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "dryRun": true,
  "includeOverrides": true,
  "reason": "string"
}'
```

## POST /api/v1/variants/templates/:templateId/resolve

### Resolve By Attributes

- SDK Method: `sdk.variants.resolveByAttributes`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `templateId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `attributes` | `{ optionId?: string; optionCode?: string; optionValueId?: string; valueCode?: string; }[]` | yes | - |
| `attributes.optionId` | `string` | no | - |
| `attributes.optionCode` | `string` | no | - |
| `attributes.optionValueId` | `string` | no | - |
| `attributes.valueCode` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `template` | `{ id: string; sku: string; name: string; }` | yes | - |
| `template.id` | `string` | yes | - |
| `template.sku` | `string` | yes | - |
| `template.name` | `string` | yes | - |
| `variant` | `{ id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL...` | yes | - |
| `variant.id` | `string` | yes | - |
| `variant.organizationId` | `string` | yes | - |
| `variant.sku` | `string` | yes | - |
| `variant.name` | `string` | yes | - |
| `variant.description` | `string` | yes | nullable |
| `variant.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `variant.status` | `"ACTIVE" \| "ARCHIVED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, DRAFT |
| `variant.unitOfMeasure` | `string` | yes | - |
| `variant.baseUnitId` | `string` | yes | nullable |
| `variant.defaultPurchaseUnitId` | `string` | yes | nullable |
| `variant.defaultSalesUnitId` | `string` | yes | nullable |
| `variant.defaultProductionUnitId` | `string` | yes | nullable |
| `variant.currency` | `string` | yes | - |
| `variant.salePriceCents` | `number` | yes | - |
| `variant.costPriceCents` | `number` | yes | - |
| `variant.trackInventory` | `boolean` | yes | - |
| `variant.allowNegativeStock` | `boolean` | yes | - |
| `variant.reorderPoint` | `number` | yes | nullable |
| `variant.targetStockQty` | `number` | yes | nullable |
| `variant.trackExpiry` | `boolean` | yes | - |
| `variant.shelfLifeDays` | `number` | yes | nullable |
| `variant.expiryWarningDays` | `number` | yes | nullable |
| `variant.expiryCriticalDays` | `number` | yes | nullable |
| `variant.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `variant.isBundle` | `boolean` | yes | - |
| `variant.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `variant.parentItemId` | `string` | yes | nullable |
| `variant.variantKey` | `string` | yes | nullable |
| `variant.inheritParentPricing` | `boolean` | yes | - |
| `variant.salePriceOverrideCents` | `number` | yes | nullable |
| `variant.costPriceOverrideCents` | `number` | yes | nullable |
| `variant.barcode` | `string` | yes | nullable |
| `variant.imageUrl` | `string` | yes | nullable |
| `variant.weightGrams` | `number` | yes | nullable |
| `variant.lengthMm` | `number` | yes | nullable |
| `variant.widthMm` | `number` | yes | nullable |
| `variant.heightMm` | `number` | yes | nullable |
| `variant.shippingClass` | `string` | yes | nullable |
| `variant.visibleInPos` | `boolean` | yes | - |
| `variant.visibleInB2b` | `boolean` | yes | - |
| `variant.visibleOnline` | `boolean` | yes | - |
| `variant.tags` | `string[]` | yes | - |
| `variant.metadata` | `JsonValue` | yes | - |
| `variant.version` | `number` | yes | - |
| `variant.createdByUserId` | `string` | yes | nullable |
| `variant.updatedByUserId` | `string` | yes | nullable |
| `variant.archivedAt` | `string` | yes | nullable |
| `variant.archivedByUserId` | `string` | yes | nullable |
| `variant.createdAt` | `string` | yes | - |
| `variant.updatedAt` | `string` | yes | - |
| `variant.kraTaxCode` | `"A" \| "B" \| "C" \| "D" \| "E"` | yes | enum: A, B, C, D, E |
| `variant.kraItemClassCode` | `string` | yes | nullable |
| `variant.kraItemTypeCode` | `string` | yes | nullable |
| `variant.kraPackagingUnitCode` | `string` | yes | nullable |
| `variant.kraQuantityUnitCode` | `string` | yes | nullable |
| `variant.kraOriginNationCode` | `string` | yes | nullable |
| `variant.kraRegisteredItemCode` | `string` | yes | nullable |
| `variant.kraLastSyncedAt` | `string` | yes | nullable |
| `variant.kraLastSyncError` | `string` | yes | nullable |
| `variant.addonGroups` | `({ id: string; code: string; name: string; description: null \| string; selectionMode: "MULTIPLE" \| "SINGLE"; minSelections: number; maxSe...` | yes | - |
| `variant.addonGroups.id` | `string` | yes | - |
| `variant.addonGroups.code` | `string` | yes | - |
| `variant.addonGroups.name` | `string` | yes | - |
| `variant.addonGroups.description` | `string` | yes | nullable |
| `variant.addonGroups.selectionMode` | `"MULTIPLE" \| "SINGLE"` | yes | enum: MULTIPLE, SINGLE |
| `variant.addonGroups.minSelections` | `number` | yes | - |
| `variant.addonGroups.maxSelections` | `number` | yes | nullable |
| `variant.addonGroups.isRequired` | `boolean` | yes | - |
| `variant.addonGroups.includedFreeSelections` | `number` | yes | - |
| `variant.addonGroups.sortOrder` | `number` | yes | - |
| `variant.addonGroups.isEnabled` | `boolean` | yes | - |
| `variant.addonGroups.inheritedFromTemplate` | `boolean` | yes | - |
| `variant.addonGroups.hasItemBindingOverride` | `boolean` | yes | - |
| `variant.addonGroups.options` | `{ id: string; addonGroupId: string; code: string; name: string; description: JsonValue; priceDeltaCents: number; chargeScope: JsonValue; ...` | yes | - |
| `variant.addonGroups.options.id` | `string` | yes | - |
| `variant.addonGroups.options.addonGroupId` | `string` | yes | - |
| `variant.addonGroups.options.code` | `string` | yes | - |
| `variant.addonGroups.options.name` | `string` | yes | - |
| `variant.addonGroups.options.description` | `JsonValue` | yes | - |
| `variant.addonGroups.options.priceDeltaCents` | `number` | yes | - |
| `variant.addonGroups.options.chargeScope` | `JsonValue` | yes | - |
| `variant.addonGroups.options.maxQuantity` | `number` | yes | - |
| `variant.addonGroups.options.componentItemId` | `JsonValue` | yes | - |
| `variant.addonGroups.options.componentItem` | `JsonValue` | yes | - |
| `variant.addonGroups.options.componentPackId` | `JsonValue` | yes | - |
| `variant.addonGroups.options.componentPack` | `JsonValue` | yes | - |
| `variant.addonGroups.options.componentQuantity` | `number` | yes | - |
| `variant.addonGroups.options.unitsPerComponentPack` | `number` | yes | - |
| `variant.addonGroups.options.componentBaseQtyPerSelection` | `number` | yes | - |
| `variant.addonGroups.options.scrapBps` | `number` | yes | - |
| `variant.addonGroups.options.operationSequence` | `JsonValue` | yes | - |
| `variant.addonGroups.options.productionInstructions` | `JsonValue` | yes | - |
| `variant.addonGroups.options.isDefault` | `boolean` | yes | - |
| `variant.addonGroups.options.isEnabled` | `boolean` | yes | - |
| `variant.addonGroups.options.sortOrder` | `number` | yes | - |
| `variant.addonGroups.options.hasItemOverride` | `boolean` | yes | - |
| `variant.effectiveEngineering` | `{ bom: null \| { id: string; code: string; name: string; version: number; yieldQty: number; sourceItemId: null \| string; inheritedFromTemp...` | yes | - |
| `variant.effectiveEngineering.bom` | `{ id: string; code: string; name: string; version: number; yieldQty: number; sourceItemId: null \| string; inheritedFromTemplate: boolean;...` | yes | nullable |
| `variant.effectiveEngineering.bom.id` | `string` | yes | - |
| `variant.effectiveEngineering.bom.code` | `string` | yes | - |
| `variant.effectiveEngineering.bom.name` | `string` | yes | - |
| `variant.effectiveEngineering.bom.version` | `number` | yes | - |
| `variant.effectiveEngineering.bom.yieldQty` | `number` | yes | - |
| `variant.effectiveEngineering.bom.sourceItemId` | `string` | yes | nullable |
| `variant.effectiveEngineering.bom.inheritedFromTemplate` | `boolean` | yes | - |
| `variant.effectiveEngineering.bom.lineCount` | `number` | yes | - |
| `variant.effectiveEngineering.routing` | `{ id: string; code: string; name: string; version: number; sourceItemId: null \| string; inheritedFromTemplate: boolean; operationCount: n...` | yes | nullable |
| `variant.effectiveEngineering.routing.id` | `string` | yes | - |
| `variant.effectiveEngineering.routing.code` | `string` | yes | - |
| `variant.effectiveEngineering.routing.name` | `string` | yes | - |
| `variant.effectiveEngineering.routing.version` | `number` | yes | - |
| `variant.effectiveEngineering.routing.sourceItemId` | `string` | yes | nullable |
| `variant.effectiveEngineering.routing.inheritedFromTemplate` | `boolean` | yes | - |
| `variant.effectiveEngineering.routing.operationCount` | `number` | yes | - |
| `variant.effectivePricing` | `{ inheritParentPricing: boolean; templateBaseSaleCents: number; templateBaseCostCents: number; templateBaseWeightGrams: null \| number; sa...` | yes | - |
| `variant.effectivePricing.inheritParentPricing` | `boolean` | yes | - |
| `variant.effectivePricing.templateBaseSaleCents` | `number` | yes | - |
| `variant.effectivePricing.templateBaseCostCents` | `number` | yes | - |
| `variant.effectivePricing.templateBaseWeightGrams` | `number` | yes | nullable |
| `variant.effectivePricing.saleFlatDeltaCents` | `number` | yes | - |
| `variant.effectivePricing.saleBpsDelta` | `number` | yes | - |
| `variant.effectivePricing.costFlatDeltaCents` | `number` | yes | - |
| `variant.effectivePricing.costBpsDelta` | `number` | yes | - |
| `variant.effectivePricing.weightDeltaGrams` | `number` | yes | - |
| `variant.effectivePricing.calculatedSalePriceCents` | `number` | yes | - |
| `variant.effectivePricing.calculatedCostPriceCents` | `number` | yes | - |
| `variant.effectivePricing.calculatedWeightGrams` | `number` | yes | nullable |
| `variant.effectivePricing.salePriceCents` | `number` | yes | - |
| `variant.effectivePricing.costPriceCents` | `number` | yes | - |
| `variant.effectivePricing.salePriceSource` | `"CUSTOM" \| "DELTA_CALC" \| "INHERITED" \| "OVERRIDE"` | yes | enum: CUSTOM, DELTA_CALC, INHERITED, OVERRIDE |
| `variant.effectivePricing.costPriceSource` | `"CUSTOM" \| "DELTA_CALC" \| "INHERITED" \| "OVERRIDE"` | yes | enum: CUSTOM, DELTA_CALC, INHERITED, OVERRIDE |
| `variant.effectivePricing.salePriceInherited` | `boolean` | yes | - |
| `variant.effectivePricing.costPriceInherited` | `boolean` | yes | - |
| `variant.effectivePricing.isOutOfSyncWithDeltas` | `boolean` | yes | - |
| `variant.effectivePricing.attributeDeltas` | `({ optionId: string; optionValueId: string; optionCode?: string; optionName?: string; valueCode?: string; valueLabel?: string; swatchHex?...` | yes | - |
| `variant.effectivePricing.attributeDeltas.optionId` | `string` | yes | - |
| `variant.effectivePricing.attributeDeltas.optionValueId` | `string` | yes | - |
| `variant.effectivePricing.attributeDeltas.optionCode` | `string` | no | - |
| `variant.effectivePricing.attributeDeltas.optionName` | `string` | no | - |
| `variant.effectivePricing.attributeDeltas.valueCode` | `string` | no | - |
| `variant.effectivePricing.attributeDeltas.valueLabel` | `string` | no | - |
| `variant.effectivePricing.attributeDeltas.swatchHex` | `string` | no | nullable |
| `variant.effectivePricing.attributeDeltas.priceDeltaCents` | `number` | yes | - |
| `variant.effectivePricing.attributeDeltas.priceDeltaBps` | `number` | yes | - |
| `variant.effectivePricing.attributeDeltas.costDeltaCents` | `number` | yes | - |
| `variant.effectivePricing.attributeDeltas.costDeltaBps` | `number` | yes | - |
| `variant.effectivePricing.attributeDeltas.weightDeltaGrams` | `number` | yes | - |
| `variant.effectivePricing.attributeDeltas.source` | `"NONE" \| "OPTION_DEFAULT" \| "TEMPLATE_OVERRIDE"` | yes | enum: NONE, OPTION_DEFAULT, TEMPLATE_OVERRIDE |
| `variant.packs` | `({ id: string; organizationId: string; itemId: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string; unitsPer...` | yes | - |
| `variant.packs.id` | `string` | yes | - |
| `variant.packs.organizationId` | `string` | yes | - |
| `variant.packs.itemId` | `string` | yes | - |
| `variant.packs.code` | `string` | yes | - |
| `variant.packs.name` | `string` | yes | - |
| `variant.packs.unitOfMeasure` | `string` | yes | - |
| `variant.packs.unitId` | `string` | yes | nullable |
| `variant.packs.unitsPerPack` | `number` | yes | - |
| `variant.packs.conversionFactorDecimal` | `string \| number` | yes | - |
| `variant.packs.allowDecimals` | `boolean` | yes | - |
| `variant.packs.minOrderQtyDecimal` | `string \| number` | yes | nullable |
| `variant.packs.stepQtyDecimal` | `string \| number` | yes | nullable |
| `variant.packs.barcode` | `string` | yes | nullable |
| `variant.packs.packSku` | `string` | yes | nullable |
| `variant.packs.salePriceCents` | `number` | yes | nullable |
| `variant.packs.costPriceCents` | `number` | yes | nullable |
| `variant.packs.isSellable` | `boolean` | yes | - |
| `variant.packs.isPurchasable` | `boolean` | yes | - |
| `variant.packs.isProducible` | `boolean` | yes | - |
| `variant.packs.isConsumable` | `boolean` | yes | - |
| `variant.packs.isDefaultSalesPack` | `boolean` | yes | - |
| `variant.packs.isDefaultPurchasePack` | `boolean` | yes | - |
| `variant.packs.minOrderPacks` | `number` | yes | - |
| `variant.packs.packStep` | `number` | yes | - |
| `variant.packs.weightGrams` | `number` | yes | nullable |
| `variant.packs.dimensionsJson` | `JsonValue` | yes | - |
| `variant.packs.isActive` | `boolean` | yes | - |
| `variant.packs.metadata` | `JsonValue` | yes | - |
| `variant.packs.createdAt` | `string` | yes | - |
| `variant.packs.updatedAt` | `string` | yes | - |
| `variant.stockBalances` | `({ location: { code: string; id: string; name: string; type: JsonValue; }; } & ({ id: string; organizationId: string; itemId: string; loc...` | yes | - |
| `variant.variantAttributes` | `({ option: { code: string; displayType: JsonValue; id: string; name: string; }; optionValue: { code: string; id: string; label: string; s...` | yes | - |
| `variant.variantAttributes.option` | `{ code: string; displayType: JsonValue; id: string; name: string; }` | yes | - |
| `variant.variantAttributes.option.code` | `string` | yes | - |
| `variant.variantAttributes.option.displayType` | `JsonValue` | yes | - |
| `variant.variantAttributes.option.id` | `string` | yes | - |
| `variant.variantAttributes.option.name` | `string` | yes | - |
| `variant.variantAttributes.optionValue` | `{ code: string; id: string; label: string; swatchHex: JsonValue; }` | yes | - |
| `variant.variantAttributes.optionValue.code` | `string` | yes | - |
| `variant.variantAttributes.optionValue.id` | `string` | yes | - |
| `variant.variantAttributes.optionValue.label` | `string` | yes | - |
| `variant.variantAttributes.optionValue.swatchHex` | `JsonValue` | yes | - |
| `variant.variantAttributes.} & { id` | `string` | yes | - |
| `variant.variantAttributes.organizationId` | `string` | yes | - |
| `variant.variantAttributes.variantItemId` | `string` | yes | - |
| `variant.variantAttributes.optionId` | `string` | yes | - |
| `variant.variantAttributes.optionValueId` | `string` | yes | - |
| `variant.variantAttributes.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.resolveByAttributes("templateId", {
  "attributes": [
    {
      "optionId": "option_01J9XYZ",
      "optionCode": "string",
      "optionValueId": "optionvalue_01J9XYZ",
      "valueCode": "string"
    }
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/variants/templates/{templateId}/resolve" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "attributes": [
    {
      "optionId": "option_01J9XYZ",
      "optionCode": "string",
      "optionValueId": "optionvalue_01J9XYZ",
      "valueCode": "string"
    }
  ]
}'
```

## GET /api/v1/variants/:variantId

### Get Variant

- SDK Method: `sdk.variants.getVariant`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `variantId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `variant` | `({ packs: ({ id: string; organizationId: string; itemId: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string...` | yes | - |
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
| `effectivePricing` | `{ inheritParentPricing: boolean; templateBaseSaleCents: number; templateBaseCostCents: number; templateBaseWeightGrams: null \| number; sa...` | yes | - |
| `effectivePricing.inheritParentPricing` | `boolean` | yes | - |
| `effectivePricing.templateBaseSaleCents` | `number` | yes | - |
| `effectivePricing.templateBaseCostCents` | `number` | yes | - |
| `effectivePricing.templateBaseWeightGrams` | `number` | yes | nullable |
| `effectivePricing.saleFlatDeltaCents` | `number` | yes | - |
| `effectivePricing.saleBpsDelta` | `number` | yes | - |
| `effectivePricing.costFlatDeltaCents` | `number` | yes | - |
| `effectivePricing.costBpsDelta` | `number` | yes | - |
| `effectivePricing.weightDeltaGrams` | `number` | yes | - |
| `effectivePricing.calculatedSalePriceCents` | `number` | yes | - |
| `effectivePricing.calculatedCostPriceCents` | `number` | yes | - |
| `effectivePricing.calculatedWeightGrams` | `number` | yes | nullable |
| `effectivePricing.salePriceCents` | `number` | yes | - |
| `effectivePricing.costPriceCents` | `number` | yes | - |
| `effectivePricing.salePriceSource` | `"CUSTOM" \| "DELTA_CALC" \| "INHERITED" \| "OVERRIDE"` | yes | enum: CUSTOM, DELTA_CALC, INHERITED, OVERRIDE |
| `effectivePricing.costPriceSource` | `"CUSTOM" \| "DELTA_CALC" \| "INHERITED" \| "OVERRIDE"` | yes | enum: CUSTOM, DELTA_CALC, INHERITED, OVERRIDE |
| `effectivePricing.salePriceInherited` | `boolean` | yes | - |
| `effectivePricing.costPriceInherited` | `boolean` | yes | - |
| `effectivePricing.isOutOfSyncWithDeltas` | `boolean` | yes | - |
| `effectivePricing.attributeDeltas` | `({ optionId: string; optionValueId: string; optionCode?: string; optionName?: string; valueCode?: string; valueLabel?: string; swatchHex?...` | yes | - |
| `effectivePricing.attributeDeltas.optionId` | `string` | yes | - |
| `effectivePricing.attributeDeltas.optionValueId` | `string` | yes | - |
| `effectivePricing.attributeDeltas.optionCode` | `string` | no | - |
| `effectivePricing.attributeDeltas.optionName` | `string` | no | - |
| `effectivePricing.attributeDeltas.valueCode` | `string` | no | - |
| `effectivePricing.attributeDeltas.valueLabel` | `string` | no | - |
| `effectivePricing.attributeDeltas.swatchHex` | `string` | no | nullable |
| `effectivePricing.attributeDeltas.priceDeltaCents` | `number` | yes | - |
| `effectivePricing.attributeDeltas.priceDeltaBps` | `number` | yes | - |
| `effectivePricing.attributeDeltas.costDeltaCents` | `number` | yes | - |
| `effectivePricing.attributeDeltas.costDeltaBps` | `number` | yes | - |
| `effectivePricing.attributeDeltas.weightDeltaGrams` | `number` | yes | - |
| `effectivePricing.attributeDeltas.source` | `"NONE" \| "OPTION_DEFAULT" \| "TEMPLATE_OVERRIDE"` | yes | enum: NONE, OPTION_DEFAULT, TEMPLATE_OVERRIDE |
| `priceBookRules` | `(({ priceBook: { code: string; currency: string; customerSegment: null \| string; direction: "PURCHASE" \| "SALES"; id: string; name: strin...` | yes | - |
| `inheritedPacks` | `({ id: string; organizationId: string; itemId: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string; unitsPer...` | yes | - |
| `inheritedPacks.id` | `string` | yes | - |
| `inheritedPacks.organizationId` | `string` | yes | - |
| `inheritedPacks.itemId` | `string` | yes | - |
| `inheritedPacks.code` | `string` | yes | - |
| `inheritedPacks.name` | `string` | yes | - |
| `inheritedPacks.unitOfMeasure` | `string` | yes | - |
| `inheritedPacks.unitId` | `string` | yes | nullable |
| `inheritedPacks.unitsPerPack` | `number` | yes | - |
| `inheritedPacks.conversionFactorDecimal` | `string \| number` | yes | - |
| `inheritedPacks.allowDecimals` | `boolean` | yes | - |
| `inheritedPacks.minOrderQtyDecimal` | `string \| number` | yes | nullable |
| `inheritedPacks.stepQtyDecimal` | `string \| number` | yes | nullable |
| `inheritedPacks.barcode` | `string` | yes | nullable |
| `inheritedPacks.packSku` | `string` | yes | nullable |
| `inheritedPacks.salePriceCents` | `number` | yes | nullable |
| `inheritedPacks.costPriceCents` | `number` | yes | nullable |
| `inheritedPacks.isSellable` | `boolean` | yes | - |
| `inheritedPacks.isPurchasable` | `boolean` | yes | - |
| `inheritedPacks.isProducible` | `boolean` | yes | - |
| `inheritedPacks.isConsumable` | `boolean` | yes | - |
| `inheritedPacks.isDefaultSalesPack` | `boolean` | yes | - |
| `inheritedPacks.isDefaultPurchasePack` | `boolean` | yes | - |
| `inheritedPacks.minOrderPacks` | `number` | yes | - |
| `inheritedPacks.packStep` | `number` | yes | - |
| `inheritedPacks.weightGrams` | `number` | yes | nullable |
| `inheritedPacks.dimensionsJson` | `JsonValue` | yes | - |
| `inheritedPacks.isActive` | `boolean` | yes | - |
| `inheritedPacks.metadata` | `JsonValue` | yes | - |
| `inheritedPacks.createdAt` | `string` | yes | - |
| `inheritedPacks.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.variants.getVariant("variantId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/variants/{variantId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/variants/:variantId

### Update Variant

- SDK Method: `sdk.variants.updateVariant`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `VariantsController` (`apps/api/src/variants/variants.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `variantId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `sku` | `string` | no | - |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `status` | `"ACTIVE" \| "DRAFT"` | no | enum: ACTIVE, DRAFT |
| `inheritParentPricing` | `boolean` | no | - |
| `salePriceOverrideCents` | `number` | no | nullable |
| `costPriceOverrideCents` | `number` | no | nullable |
| `barcode` | `string` | no | nullable |
| `imageUrl` | `string` | no | nullable |
| `weightGrams` | `number` | no | nullable |
| `lengthMm` | `number` | no | nullable |
| `widthMm` | `number` | no | nullable |
| `heightMm` | `number` | no | nullable |
| `shippingClass` | `string` | no | nullable |
| `visibleInPos` | `boolean` | no | - |
| `visibleInB2b` | `boolean` | no | - |
| `visibleOnline` | `boolean` | no | - |
| `trackInventory` | `boolean` | no | - |
| `allowNegativeStock` | `boolean` | no | - |
| `reorderPoint` | `number` | no | nullable |
| `tags` | `string[]` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |
| `expectedVersion` | `number` | no | - |
| `reason` | `string` | no | - |

#### Response Type

```ts
{ variantAttributes: ({ option: { code: string; displayType: JsonValue; id: string; name: string; }; optionValue: { code: string; costDeltaBps: number; costDeltaCents: number; id: string; label: string; priceDeltaBps: number; priceDeltaCents: number; swatchHex: JsonValue; weightDeltaGrams: number; }; } & { id: string; organizationId: string; variantItemId: string; optionId: string; optionValueId: string; createdAt: string; })[]; } & ({ id: string; organizationId: string; sku: string; name: string; description: null | string; type: "CONSUMABLE" | "MERCH" | "RAW_MATERIAL" | "SELLABLE" | "SERV...
```

#### TypeScript SDK Example

```ts
const result = await sdk.variants.updateVariant("variantId", {
  "sku": "ESP-250G",
  "name": "Acme Operations",
  "description": "string",
  "status": "ACTIVE",
  "inheritParentPricing": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/variants/{variantId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "sku": "ESP-250G",
  "name": "Acme Operations",
  "description": "string",
  "status": "ACTIVE",
  "inheritParentPricing": true
}'
```
