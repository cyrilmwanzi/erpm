# Units API Reference

> Scace REST API namespace `sdk.units` (API Reference) — 13 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.units`
- HTML URL: https://docs.scace.io/api/units
- Markdown URL: https://docs.scace.io/api/units.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/units` | `sdk.units.listUnits` | organization |
| POST | `/api/v1/units` | `sdk.units.createUnit` | organization |
| PATCH | `/api/v1/units/:unitId` | `sdk.units.updateUnit` | organization |
| GET | `/api/v1/units/conversions` | `sdk.units.listConversions` | organization |
| POST | `/api/v1/units/conversions` | `sdk.units.upsertConversion` | organization |
| DELETE | `/api/v1/units/conversions/:conversionId` | `sdk.units.deleteConversion` | organization |
| POST | `/api/v1/units/convert` | `sdk.units.convertQuantity` | organization |
| POST | `/api/v1/units/resolve-price` | `sdk.units.resolveUnitPrice` | organization |
| GET | `/api/v1/units/barcode/:barcode` | `sdk.units.lookupBarcode` | organization |
| GET | `/api/v1/units/items/:itemId` | `sdk.units.getItemUnits` | organization |
| PUT | `/api/v1/units/items/:itemId/settings` | `sdk.units.updateItemUnitSettings` | organization |
| POST | `/api/v1/units/items/:itemId/packs` | `sdk.units.upsertItemUnitPack` | organization |
| DELETE | `/api/v1/units/items/:itemId/packs/:packId` | `sdk.units.deleteItemUnitPack` | organization |

## GET /api/v1/units

### List Units

- SDK Method: `sdk.units.listUnits`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `dimension` | `string` | no | - |
| `search` | `string` | no | - |
| `includeInactive` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `units` | `({ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"...` | yes | - |
| `units.id` | `string` | yes | - |
| `units.code` | `string` | yes | - |
| `units.name` | `string` | yes | - |
| `units.symbol` | `string` | yes | - |
| `units.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `units.allowDecimals` | `boolean` | yes | - |
| `units.decimalPlaces` | `number` | yes | - |
| `units.isBaseForDimension` | `boolean` | yes | - |
| `units.isSystem` | `boolean` | yes | - |
| `units.isActive` | `boolean` | yes | - |
| `units.notes` | `string` | yes | nullable |
| `units.createdAt` | `string` | yes | - |
| `units.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.listUnits({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/units" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/units

### Create Unit

- SDK Method: `sdk.units.createUnit`
- Auth Mode: `organization`
- Required Permissions: `item:[create]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `symbol` | `string` | yes | - |
| `dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `allowDecimals` | `boolean` | no | - |
| `decimalPlaces` | `number` | no | - |
| `isBaseForDimension` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `unit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | - |
| `unit.id` | `string` | yes | - |
| `unit.code` | `string` | yes | - |
| `unit.name` | `string` | yes | - |
| `unit.symbol` | `string` | yes | - |
| `unit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `unit.allowDecimals` | `boolean` | yes | - |
| `unit.decimalPlaces` | `number` | yes | - |
| `unit.isBaseForDimension` | `boolean` | yes | - |
| `unit.isSystem` | `boolean` | yes | - |
| `unit.isActive` | `boolean` | yes | - |
| `unit.notes` | `string` | yes | nullable |
| `unit.createdAt` | `string` | yes | - |
| `unit.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.createUnit({
  "code": "string",
  "name": "Acme Operations",
  "symbol": "string",
  "dimension": "AREA",
  "allowDecimals": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/units" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "symbol": "string",
  "dimension": "AREA",
  "allowDecimals": true
}'
```

## PATCH /api/v1/units/:unitId

### Update Unit

- SDK Method: `sdk.units.updateUnit`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `unitId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `symbol` | `string` | no | - |
| `dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | no | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `allowDecimals` | `boolean` | no | - |
| `decimalPlaces` | `number` | no | - |
| `isBaseForDimension` | `boolean` | no | - |
| `isActive` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `unit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | - |
| `unit.id` | `string` | yes | - |
| `unit.code` | `string` | yes | - |
| `unit.name` | `string` | yes | - |
| `unit.symbol` | `string` | yes | - |
| `unit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `unit.allowDecimals` | `boolean` | yes | - |
| `unit.decimalPlaces` | `number` | yes | - |
| `unit.isBaseForDimension` | `boolean` | yes | - |
| `unit.isSystem` | `boolean` | yes | - |
| `unit.isActive` | `boolean` | yes | - |
| `unit.notes` | `string` | yes | nullable |
| `unit.createdAt` | `string` | yes | - |
| `unit.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.updateUnit("unitId", {
  "name": "Acme Operations",
  "symbol": "string",
  "dimension": "AREA",
  "allowDecimals": true,
  "decimalPlaces": 1
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/units/{unitId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "symbol": "string",
  "dimension": "AREA",
  "allowDecimals": true,
  "decimalPlaces": 1
}'
```

## GET /api/v1/units/conversions

### List Conversions

- SDK Method: `sdk.units.listConversions`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `dimension` | `string` | no | - |
| `includeInactive` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `conversions` | `({ id: string; fromUnitId: string; toUnitId: string; fromUnit: { id: string; code: string; name: string; symbol: string; dimension: "AREA...` | yes | - |
| `conversions.id` | `string` | yes | - |
| `conversions.fromUnitId` | `string` | yes | - |
| `conversions.toUnitId` | `string` | yes | - |
| `conversions.fromUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | - |
| `conversions.fromUnit.id` | `string` | yes | - |
| `conversions.fromUnit.code` | `string` | yes | - |
| `conversions.fromUnit.name` | `string` | yes | - |
| `conversions.fromUnit.symbol` | `string` | yes | - |
| `conversions.fromUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `conversions.fromUnit.allowDecimals` | `boolean` | yes | - |
| `conversions.fromUnit.decimalPlaces` | `number` | yes | - |
| `conversions.fromUnit.isBaseForDimension` | `boolean` | yes | - |
| `conversions.fromUnit.isSystem` | `boolean` | yes | - |
| `conversions.fromUnit.isActive` | `boolean` | yes | - |
| `conversions.fromUnit.notes` | `string` | yes | nullable |
| `conversions.fromUnit.createdAt` | `string` | yes | - |
| `conversions.fromUnit.updatedAt` | `string` | yes | - |
| `conversions.toUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | - |
| `conversions.toUnit.id` | `string` | yes | - |
| `conversions.toUnit.code` | `string` | yes | - |
| `conversions.toUnit.name` | `string` | yes | - |
| `conversions.toUnit.symbol` | `string` | yes | - |
| `conversions.toUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `conversions.toUnit.allowDecimals` | `boolean` | yes | - |
| `conversions.toUnit.decimalPlaces` | `number` | yes | - |
| `conversions.toUnit.isBaseForDimension` | `boolean` | yes | - |
| `conversions.toUnit.isSystem` | `boolean` | yes | - |
| `conversions.toUnit.isActive` | `boolean` | yes | - |
| `conversions.toUnit.notes` | `string` | yes | nullable |
| `conversions.toUnit.createdAt` | `string` | yes | - |
| `conversions.toUnit.updatedAt` | `string` | yes | - |
| `conversions.factor` | `number` | yes | - |
| `conversions.factorDecimal` | `string` | yes | - |
| `conversions.isExact` | `boolean` | yes | - |
| `conversions.notes` | `string` | yes | nullable |
| `conversions.isActive` | `boolean` | yes | - |
| `conversions.createdAt` | `string` | yes | - |
| `conversions.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.listConversions({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/units/conversions" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/units/conversions

### Upsert Conversion

- SDK Method: `sdk.units.upsertConversion`
- Auth Mode: `organization`
- Required Permissions: `item:[create]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fromUnitId` | `string` | yes | - |
| `toUnitId` | `string` | yes | - |
| `factor` | `string \| number` | yes | - |
| `isExact` | `boolean` | no | - |
| `notes` | `string` | no | nullable |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `conversion` | `{ id: string; fromUnitId: string; toUnitId: string; fromUnit: { id: string; code: string; name: string; symbol: string; dimension: "AREA"...` | yes | - |
| `conversion.id` | `string` | yes | - |
| `conversion.fromUnitId` | `string` | yes | - |
| `conversion.toUnitId` | `string` | yes | - |
| `conversion.fromUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | - |
| `conversion.fromUnit.id` | `string` | yes | - |
| `conversion.fromUnit.code` | `string` | yes | - |
| `conversion.fromUnit.name` | `string` | yes | - |
| `conversion.fromUnit.symbol` | `string` | yes | - |
| `conversion.fromUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `conversion.fromUnit.allowDecimals` | `boolean` | yes | - |
| `conversion.fromUnit.decimalPlaces` | `number` | yes | - |
| `conversion.fromUnit.isBaseForDimension` | `boolean` | yes | - |
| `conversion.fromUnit.isSystem` | `boolean` | yes | - |
| `conversion.fromUnit.isActive` | `boolean` | yes | - |
| `conversion.fromUnit.notes` | `string` | yes | nullable |
| `conversion.fromUnit.createdAt` | `string` | yes | - |
| `conversion.fromUnit.updatedAt` | `string` | yes | - |
| `conversion.toUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | - |
| `conversion.toUnit.id` | `string` | yes | - |
| `conversion.toUnit.code` | `string` | yes | - |
| `conversion.toUnit.name` | `string` | yes | - |
| `conversion.toUnit.symbol` | `string` | yes | - |
| `conversion.toUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `conversion.toUnit.allowDecimals` | `boolean` | yes | - |
| `conversion.toUnit.decimalPlaces` | `number` | yes | - |
| `conversion.toUnit.isBaseForDimension` | `boolean` | yes | - |
| `conversion.toUnit.isSystem` | `boolean` | yes | - |
| `conversion.toUnit.isActive` | `boolean` | yes | - |
| `conversion.toUnit.notes` | `string` | yes | nullable |
| `conversion.toUnit.createdAt` | `string` | yes | - |
| `conversion.toUnit.updatedAt` | `string` | yes | - |
| `conversion.factor` | `number` | yes | - |
| `conversion.factorDecimal` | `string` | yes | - |
| `conversion.isExact` | `boolean` | yes | - |
| `conversion.notes` | `string` | yes | nullable |
| `conversion.isActive` | `boolean` | yes | - |
| `conversion.createdAt` | `string` | yes | - |
| `conversion.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.upsertConversion({
  "fromUnitId": "fromunit_01J9XYZ",
  "toUnitId": "tounit_01J9XYZ",
  "factor": "string",
  "isExact": true,
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/units/conversions" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "fromUnitId": "fromunit_01J9XYZ",
  "toUnitId": "tounit_01J9XYZ",
  "factor": "string",
  "isExact": true,
  "notes": "string"
}'
```

## DELETE /api/v1/units/conversions/:conversionId

### Delete Conversion

- SDK Method: `sdk.units.deleteConversion`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `conversionId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.deleteConversion("conversionId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/units/conversions/{conversionId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/units/convert

### Convert Quantity

- SDK Method: `sdk.units.convertQuantity`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `quantity` | `string \| number` | yes | - |
| `fromUnitId` | `string` | no | - |
| `fromUnitCode` | `string` | no | - |
| `toUnitId` | `string` | no | - |
| `toUnitCode` | `string` | no | - |
| `itemId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `inputQuantity` | `number` | yes | - |
| `inputQuantityDecimal` | `string` | yes | - |
| `fromUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | - |
| `fromUnit.id` | `string` | yes | - |
| `fromUnit.code` | `string` | yes | - |
| `fromUnit.name` | `string` | yes | - |
| `fromUnit.symbol` | `string` | yes | - |
| `fromUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `fromUnit.allowDecimals` | `boolean` | yes | - |
| `fromUnit.decimalPlaces` | `number` | yes | - |
| `fromUnit.isBaseForDimension` | `boolean` | yes | - |
| `fromUnit.isSystem` | `boolean` | yes | - |
| `fromUnit.isActive` | `boolean` | yes | - |
| `fromUnit.notes` | `string` | yes | nullable |
| `fromUnit.createdAt` | `string` | yes | - |
| `fromUnit.updatedAt` | `string` | yes | - |
| `toUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | - |
| `toUnit.id` | `string` | yes | - |
| `toUnit.code` | `string` | yes | - |
| `toUnit.name` | `string` | yes | - |
| `toUnit.symbol` | `string` | yes | - |
| `toUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `toUnit.allowDecimals` | `boolean` | yes | - |
| `toUnit.decimalPlaces` | `number` | yes | - |
| `toUnit.isBaseForDimension` | `boolean` | yes | - |
| `toUnit.isSystem` | `boolean` | yes | - |
| `toUnit.isActive` | `boolean` | yes | - |
| `toUnit.notes` | `string` | yes | nullable |
| `toUnit.createdAt` | `string` | yes | - |
| `toUnit.updatedAt` | `string` | yes | - |
| `factor` | `number` | yes | - |
| `factorDecimal` | `string` | yes | - |
| `resultQuantity` | `number` | yes | - |
| `resultQuantityDecimal` | `string` | yes | - |
| `exactResultDecimal` | `string` | yes | - |
| `isExact` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.convertQuantity({
  "quantity": "string",
  "fromUnitId": "fromunit_01J9XYZ",
  "fromUnitCode": "string",
  "toUnitId": "tounit_01J9XYZ",
  "toUnitCode": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/units/convert" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "quantity": "string",
  "fromUnitId": "fromunit_01J9XYZ",
  "fromUnitCode": "string",
  "toUnitId": "tounit_01J9XYZ",
  "toUnitCode": "string"
}'
```

## POST /api/v1/units/resolve-price

### Resolve Unit Price

- SDK Method: `sdk.units.resolveUnitPrice`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `packId` | `string` | no | nullable |
| `unitId` | `string` | no | nullable |
| `quantity` | `string \| number` | no | - |
| `priceBookId` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `packId` | `string` | yes | nullable |
| `unitId` | `string` | yes | nullable |
| `unitLabel` | `string` | yes | - |
| `conversionFactor` | `number` | yes | - |
| `conversionFactorDecimal` | `string` | yes | - |
| `quantityDecimal` | `string` | yes | - |
| `baseEquivalentQtyDecimal` | `string` | yes | - |
| `unitPriceCents` | `number` | yes | - |
| `autoCalculatedPriceCents` | `number` | yes | - |
| `priceSource` | `"AUTO_CALCULATED_FALLBACK" \| "ITEM_UNIT_OVERRIDE" \| "PRICE_BOOK_UNIT"` | yes | enum: AUTO_CALCULATED_FALLBACK, ITEM_UNIT_OVERRIDE, PRICE_BOOK_UNIT |
| `allowDecimals` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.resolveUnitPrice({
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "unitId": "unit_01J9XYZ",
  "quantity": "string",
  "priceBookId": "pricebook_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/units/resolve-price" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "unitId": "unit_01J9XYZ",
  "quantity": "string",
  "priceBookId": "pricebook_01J9XYZ"
}'
```

## GET /api/v1/units/barcode/:barcode

### Lookup Barcode

- SDK Method: `sdk.units.lookupBarcode`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `barcode` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `matchType` | `"PACK"` | yes | - |
| `itemId` | `string` | yes | - |
| `sku` | `string` | yes | - |
| `name` | `string` | yes | - |
| `packId` | `string` | yes | - |
| `unitId` | `string` | yes | nullable |
| `unitLabel` | `string` | yes | - |
| `conversionFactor` | `number` | yes | - |
| `conversionFactorDecimal` | `string` | yes | - |
| `allowDecimals` | `boolean` | yes | - |
| `unitPriceCents` | `number` | yes | - |
| `autoCalculatedPriceCents` | `number` | yes | - |
| `priceSource` | `"AUTO_CALCULATED_FALLBACK" \| "ITEM_UNIT_OVERRIDE" \| "PRICE_BOOK_UNIT"` | yes | enum: AUTO_CALCULATED_FALLBACK, ITEM_UNIT_OVERRIDE, PRICE_BOOK_UNIT |
| `} \| { matchType` | `"ITEM"` | yes | - |
| `itemId` | `string` | yes | - |
| `sku` | `string` | yes | - |
| `name` | `string` | yes | - |
| `packId` | `null` | yes | nullable |
| `unitId` | `string` | yes | nullable |
| `unitLabel` | `string` | yes | - |
| `conversionFactor` | `number` | yes | - |
| `conversionFactorDecimal` | `string` | yes | - |
| `allowDecimals` | `boolean` | yes | - |
| `unitPriceCents` | `number` | yes | - |
| `autoCalculatedPriceCents` | `number` | yes | - |
| `priceSource` | `"AUTO_CALCULATED_FALLBACK"` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.lookupBarcode("barcode");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/units/barcode/{barcode}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/units/items/:itemId

### Get Item Units

- SDK Method: `sdk.units.getItemUnits`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `sku` | `string` | yes | - |
| `name` | `string` | yes | - |
| `unitOfMeasure` | `string` | yes | - |
| `baseSalePriceCents` | `number` | yes | - |
| `baseCostPriceCents` | `number` | yes | - |
| `baseUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `baseUnit.id` | `string` | yes | - |
| `baseUnit.code` | `string` | yes | - |
| `baseUnit.name` | `string` | yes | - |
| `baseUnit.symbol` | `string` | yes | - |
| `baseUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `baseUnit.allowDecimals` | `boolean` | yes | - |
| `baseUnit.decimalPlaces` | `number` | yes | - |
| `baseUnit.isBaseForDimension` | `boolean` | yes | - |
| `baseUnit.isSystem` | `boolean` | yes | - |
| `baseUnit.isActive` | `boolean` | yes | - |
| `baseUnit.notes` | `string` | yes | nullable |
| `baseUnit.createdAt` | `string` | yes | - |
| `baseUnit.updatedAt` | `string` | yes | - |
| `defaultPurchaseUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultPurchaseUnit.id` | `string` | yes | - |
| `defaultPurchaseUnit.code` | `string` | yes | - |
| `defaultPurchaseUnit.name` | `string` | yes | - |
| `defaultPurchaseUnit.symbol` | `string` | yes | - |
| `defaultPurchaseUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultPurchaseUnit.allowDecimals` | `boolean` | yes | - |
| `defaultPurchaseUnit.decimalPlaces` | `number` | yes | - |
| `defaultPurchaseUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultPurchaseUnit.isSystem` | `boolean` | yes | - |
| `defaultPurchaseUnit.isActive` | `boolean` | yes | - |
| `defaultPurchaseUnit.notes` | `string` | yes | nullable |
| `defaultPurchaseUnit.createdAt` | `string` | yes | - |
| `defaultPurchaseUnit.updatedAt` | `string` | yes | - |
| `defaultSalesUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultSalesUnit.id` | `string` | yes | - |
| `defaultSalesUnit.code` | `string` | yes | - |
| `defaultSalesUnit.name` | `string` | yes | - |
| `defaultSalesUnit.symbol` | `string` | yes | - |
| `defaultSalesUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultSalesUnit.allowDecimals` | `boolean` | yes | - |
| `defaultSalesUnit.decimalPlaces` | `number` | yes | - |
| `defaultSalesUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultSalesUnit.isSystem` | `boolean` | yes | - |
| `defaultSalesUnit.isActive` | `boolean` | yes | - |
| `defaultSalesUnit.notes` | `string` | yes | nullable |
| `defaultSalesUnit.createdAt` | `string` | yes | - |
| `defaultSalesUnit.updatedAt` | `string` | yes | - |
| `defaultProductionUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultProductionUnit.id` | `string` | yes | - |
| `defaultProductionUnit.code` | `string` | yes | - |
| `defaultProductionUnit.name` | `string` | yes | - |
| `defaultProductionUnit.symbol` | `string` | yes | - |
| `defaultProductionUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultProductionUnit.allowDecimals` | `boolean` | yes | - |
| `defaultProductionUnit.decimalPlaces` | `number` | yes | - |
| `defaultProductionUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultProductionUnit.isSystem` | `boolean` | yes | - |
| `defaultProductionUnit.isActive` | `boolean` | yes | - |
| `defaultProductionUnit.notes` | `string` | yes | nullable |
| `defaultProductionUnit.createdAt` | `string` | yes | - |
| `defaultProductionUnit.updatedAt` | `string` | yes | - |
| `packs` | `({ id: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string; unit: null \| { id: string; code: string; name: s...` | yes | - |
| `packs.id` | `string` | yes | - |
| `packs.code` | `string` | yes | - |
| `packs.name` | `string` | yes | - |
| `packs.unitOfMeasure` | `string` | yes | - |
| `packs.unitId` | `string` | yes | nullable |
| `packs.unit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `packs.unit.id` | `string` | yes | - |
| `packs.unit.code` | `string` | yes | - |
| `packs.unit.name` | `string` | yes | - |
| `packs.unit.symbol` | `string` | yes | - |
| `packs.unit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `packs.unit.allowDecimals` | `boolean` | yes | - |
| `packs.unit.decimalPlaces` | `number` | yes | - |
| `packs.unit.isBaseForDimension` | `boolean` | yes | - |
| `packs.unit.isSystem` | `boolean` | yes | - |
| `packs.unit.isActive` | `boolean` | yes | - |
| `packs.unit.notes` | `string` | yes | nullable |
| `packs.unit.createdAt` | `string` | yes | - |
| `packs.unit.updatedAt` | `string` | yes | - |
| `packs.unitsPerPack` | `number` | yes | - |
| `packs.conversionFactor` | `number` | yes | - |
| `packs.conversionFactorDecimal` | `string` | yes | - |
| `packs.allowDecimals` | `boolean` | yes | - |
| `packs.minOrderQtyDecimal` | `string` | yes | nullable |
| `packs.stepQtyDecimal` | `string` | yes | nullable |
| `packs.barcode` | `string` | yes | nullable |
| `packs.packSku` | `string` | yes | nullable |
| `packs.salePriceCents` | `number` | yes | nullable |
| `packs.effectiveSalePriceCents` | `number` | yes | - |
| `packs.autoCalculatedSalePriceCents` | `number` | yes | - |
| `packs.salePriceSource` | `"AUTO_CALCULATED_FALLBACK" \| "ITEM_UNIT_OVERRIDE" \| "PRICE_BOOK_UNIT"` | yes | enum: AUTO_CALCULATED_FALLBACK, ITEM_UNIT_OVERRIDE, PRICE_BOOK_UNIT |
| `packs.costPriceCents` | `number` | yes | nullable |
| `packs.effectiveCostPriceCents` | `number` | yes | - |
| `packs.autoCalculatedCostPriceCents` | `number` | yes | - |
| `packs.isSellable` | `boolean` | yes | - |
| `packs.isPurchasable` | `boolean` | yes | - |
| `packs.isProducible` | `boolean` | yes | - |
| `packs.isConsumable` | `boolean` | yes | - |
| `packs.isDefaultSalesPack` | `boolean` | yes | - |
| `packs.isDefaultPurchasePack` | `boolean` | yes | - |
| `packs.isActive` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.getItemUnits("itemId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/units/items/{itemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/units/items/:itemId/settings

### Update Item Unit Settings

- SDK Method: `sdk.units.updateItemUnitSettings`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `baseUnitId` | `string` | no | nullable |
| `defaultPurchaseUnitId` | `string` | no | nullable |
| `defaultSalesUnitId` | `string` | no | nullable |
| `defaultProductionUnitId` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `sku` | `string` | yes | - |
| `name` | `string` | yes | - |
| `unitOfMeasure` | `string` | yes | - |
| `baseSalePriceCents` | `number` | yes | - |
| `baseCostPriceCents` | `number` | yes | - |
| `baseUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `baseUnit.id` | `string` | yes | - |
| `baseUnit.code` | `string` | yes | - |
| `baseUnit.name` | `string` | yes | - |
| `baseUnit.symbol` | `string` | yes | - |
| `baseUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `baseUnit.allowDecimals` | `boolean` | yes | - |
| `baseUnit.decimalPlaces` | `number` | yes | - |
| `baseUnit.isBaseForDimension` | `boolean` | yes | - |
| `baseUnit.isSystem` | `boolean` | yes | - |
| `baseUnit.isActive` | `boolean` | yes | - |
| `baseUnit.notes` | `string` | yes | nullable |
| `baseUnit.createdAt` | `string` | yes | - |
| `baseUnit.updatedAt` | `string` | yes | - |
| `defaultPurchaseUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultPurchaseUnit.id` | `string` | yes | - |
| `defaultPurchaseUnit.code` | `string` | yes | - |
| `defaultPurchaseUnit.name` | `string` | yes | - |
| `defaultPurchaseUnit.symbol` | `string` | yes | - |
| `defaultPurchaseUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultPurchaseUnit.allowDecimals` | `boolean` | yes | - |
| `defaultPurchaseUnit.decimalPlaces` | `number` | yes | - |
| `defaultPurchaseUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultPurchaseUnit.isSystem` | `boolean` | yes | - |
| `defaultPurchaseUnit.isActive` | `boolean` | yes | - |
| `defaultPurchaseUnit.notes` | `string` | yes | nullable |
| `defaultPurchaseUnit.createdAt` | `string` | yes | - |
| `defaultPurchaseUnit.updatedAt` | `string` | yes | - |
| `defaultSalesUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultSalesUnit.id` | `string` | yes | - |
| `defaultSalesUnit.code` | `string` | yes | - |
| `defaultSalesUnit.name` | `string` | yes | - |
| `defaultSalesUnit.symbol` | `string` | yes | - |
| `defaultSalesUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultSalesUnit.allowDecimals` | `boolean` | yes | - |
| `defaultSalesUnit.decimalPlaces` | `number` | yes | - |
| `defaultSalesUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultSalesUnit.isSystem` | `boolean` | yes | - |
| `defaultSalesUnit.isActive` | `boolean` | yes | - |
| `defaultSalesUnit.notes` | `string` | yes | nullable |
| `defaultSalesUnit.createdAt` | `string` | yes | - |
| `defaultSalesUnit.updatedAt` | `string` | yes | - |
| `defaultProductionUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultProductionUnit.id` | `string` | yes | - |
| `defaultProductionUnit.code` | `string` | yes | - |
| `defaultProductionUnit.name` | `string` | yes | - |
| `defaultProductionUnit.symbol` | `string` | yes | - |
| `defaultProductionUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultProductionUnit.allowDecimals` | `boolean` | yes | - |
| `defaultProductionUnit.decimalPlaces` | `number` | yes | - |
| `defaultProductionUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultProductionUnit.isSystem` | `boolean` | yes | - |
| `defaultProductionUnit.isActive` | `boolean` | yes | - |
| `defaultProductionUnit.notes` | `string` | yes | nullable |
| `defaultProductionUnit.createdAt` | `string` | yes | - |
| `defaultProductionUnit.updatedAt` | `string` | yes | - |
| `packs` | `({ id: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string; unit: null \| { id: string; code: string; name: s...` | yes | - |
| `packs.id` | `string` | yes | - |
| `packs.code` | `string` | yes | - |
| `packs.name` | `string` | yes | - |
| `packs.unitOfMeasure` | `string` | yes | - |
| `packs.unitId` | `string` | yes | nullable |
| `packs.unit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `packs.unit.id` | `string` | yes | - |
| `packs.unit.code` | `string` | yes | - |
| `packs.unit.name` | `string` | yes | - |
| `packs.unit.symbol` | `string` | yes | - |
| `packs.unit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `packs.unit.allowDecimals` | `boolean` | yes | - |
| `packs.unit.decimalPlaces` | `number` | yes | - |
| `packs.unit.isBaseForDimension` | `boolean` | yes | - |
| `packs.unit.isSystem` | `boolean` | yes | - |
| `packs.unit.isActive` | `boolean` | yes | - |
| `packs.unit.notes` | `string` | yes | nullable |
| `packs.unit.createdAt` | `string` | yes | - |
| `packs.unit.updatedAt` | `string` | yes | - |
| `packs.unitsPerPack` | `number` | yes | - |
| `packs.conversionFactor` | `number` | yes | - |
| `packs.conversionFactorDecimal` | `string` | yes | - |
| `packs.allowDecimals` | `boolean` | yes | - |
| `packs.minOrderQtyDecimal` | `string` | yes | nullable |
| `packs.stepQtyDecimal` | `string` | yes | nullable |
| `packs.barcode` | `string` | yes | nullable |
| `packs.packSku` | `string` | yes | nullable |
| `packs.salePriceCents` | `number` | yes | nullable |
| `packs.effectiveSalePriceCents` | `number` | yes | - |
| `packs.autoCalculatedSalePriceCents` | `number` | yes | - |
| `packs.salePriceSource` | `"AUTO_CALCULATED_FALLBACK" \| "ITEM_UNIT_OVERRIDE" \| "PRICE_BOOK_UNIT"` | yes | enum: AUTO_CALCULATED_FALLBACK, ITEM_UNIT_OVERRIDE, PRICE_BOOK_UNIT |
| `packs.costPriceCents` | `number` | yes | nullable |
| `packs.effectiveCostPriceCents` | `number` | yes | - |
| `packs.autoCalculatedCostPriceCents` | `number` | yes | - |
| `packs.isSellable` | `boolean` | yes | - |
| `packs.isPurchasable` | `boolean` | yes | - |
| `packs.isProducible` | `boolean` | yes | - |
| `packs.isConsumable` | `boolean` | yes | - |
| `packs.isDefaultSalesPack` | `boolean` | yes | - |
| `packs.isDefaultPurchasePack` | `boolean` | yes | - |
| `packs.isActive` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.updateItemUnitSettings("itemId", {
  "baseUnitId": "baseunit_01J9XYZ",
  "defaultPurchaseUnitId": "defaultpurchaseunit_01J9XYZ",
  "defaultSalesUnitId": "defaultsalesunit_01J9XYZ",
  "defaultProductionUnitId": "defaultproductionunit_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/units/items/{itemId}/settings" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "baseUnitId": "baseunit_01J9XYZ",
  "defaultPurchaseUnitId": "defaultpurchaseunit_01J9XYZ",
  "defaultSalesUnitId": "defaultsalesunit_01J9XYZ",
  "defaultProductionUnitId": "defaultproductionunit_01J9XYZ"
}'
```

## POST /api/v1/units/items/:itemId/packs

### Upsert Item Unit Pack

- SDK Method: `sdk.units.upsertItemUnitPack`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | no | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `unitId` | `string` | no | nullable |
| `unitOfMeasure` | `string` | no | - |
| `conversionFactor` | `string \| number` | yes | - |
| `allowDecimals` | `boolean` | no | - |
| `minOrderQty` | `string \| number` | no | nullable |
| `stepQty` | `string \| number` | no | nullable |
| `barcode` | `string` | no | nullable |
| `packSku` | `string` | no | nullable |
| `salePriceCents` | `number` | no | nullable |
| `costPriceCents` | `number` | no | nullable |
| `isSellable` | `boolean` | no | - |
| `isPurchasable` | `boolean` | no | - |
| `isProducible` | `boolean` | no | - |
| `isConsumable` | `boolean` | no | - |
| `isDefaultSalesPack` | `boolean` | no | - |
| `isDefaultPurchasePack` | `boolean` | no | - |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `sku` | `string` | yes | - |
| `name` | `string` | yes | - |
| `unitOfMeasure` | `string` | yes | - |
| `baseSalePriceCents` | `number` | yes | - |
| `baseCostPriceCents` | `number` | yes | - |
| `baseUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `baseUnit.id` | `string` | yes | - |
| `baseUnit.code` | `string` | yes | - |
| `baseUnit.name` | `string` | yes | - |
| `baseUnit.symbol` | `string` | yes | - |
| `baseUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `baseUnit.allowDecimals` | `boolean` | yes | - |
| `baseUnit.decimalPlaces` | `number` | yes | - |
| `baseUnit.isBaseForDimension` | `boolean` | yes | - |
| `baseUnit.isSystem` | `boolean` | yes | - |
| `baseUnit.isActive` | `boolean` | yes | - |
| `baseUnit.notes` | `string` | yes | nullable |
| `baseUnit.createdAt` | `string` | yes | - |
| `baseUnit.updatedAt` | `string` | yes | - |
| `defaultPurchaseUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultPurchaseUnit.id` | `string` | yes | - |
| `defaultPurchaseUnit.code` | `string` | yes | - |
| `defaultPurchaseUnit.name` | `string` | yes | - |
| `defaultPurchaseUnit.symbol` | `string` | yes | - |
| `defaultPurchaseUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultPurchaseUnit.allowDecimals` | `boolean` | yes | - |
| `defaultPurchaseUnit.decimalPlaces` | `number` | yes | - |
| `defaultPurchaseUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultPurchaseUnit.isSystem` | `boolean` | yes | - |
| `defaultPurchaseUnit.isActive` | `boolean` | yes | - |
| `defaultPurchaseUnit.notes` | `string` | yes | nullable |
| `defaultPurchaseUnit.createdAt` | `string` | yes | - |
| `defaultPurchaseUnit.updatedAt` | `string` | yes | - |
| `defaultSalesUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultSalesUnit.id` | `string` | yes | - |
| `defaultSalesUnit.code` | `string` | yes | - |
| `defaultSalesUnit.name` | `string` | yes | - |
| `defaultSalesUnit.symbol` | `string` | yes | - |
| `defaultSalesUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultSalesUnit.allowDecimals` | `boolean` | yes | - |
| `defaultSalesUnit.decimalPlaces` | `number` | yes | - |
| `defaultSalesUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultSalesUnit.isSystem` | `boolean` | yes | - |
| `defaultSalesUnit.isActive` | `boolean` | yes | - |
| `defaultSalesUnit.notes` | `string` | yes | nullable |
| `defaultSalesUnit.createdAt` | `string` | yes | - |
| `defaultSalesUnit.updatedAt` | `string` | yes | - |
| `defaultProductionUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultProductionUnit.id` | `string` | yes | - |
| `defaultProductionUnit.code` | `string` | yes | - |
| `defaultProductionUnit.name` | `string` | yes | - |
| `defaultProductionUnit.symbol` | `string` | yes | - |
| `defaultProductionUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultProductionUnit.allowDecimals` | `boolean` | yes | - |
| `defaultProductionUnit.decimalPlaces` | `number` | yes | - |
| `defaultProductionUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultProductionUnit.isSystem` | `boolean` | yes | - |
| `defaultProductionUnit.isActive` | `boolean` | yes | - |
| `defaultProductionUnit.notes` | `string` | yes | nullable |
| `defaultProductionUnit.createdAt` | `string` | yes | - |
| `defaultProductionUnit.updatedAt` | `string` | yes | - |
| `packs` | `({ id: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string; unit: null \| { id: string; code: string; name: s...` | yes | - |
| `packs.id` | `string` | yes | - |
| `packs.code` | `string` | yes | - |
| `packs.name` | `string` | yes | - |
| `packs.unitOfMeasure` | `string` | yes | - |
| `packs.unitId` | `string` | yes | nullable |
| `packs.unit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `packs.unit.id` | `string` | yes | - |
| `packs.unit.code` | `string` | yes | - |
| `packs.unit.name` | `string` | yes | - |
| `packs.unit.symbol` | `string` | yes | - |
| `packs.unit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `packs.unit.allowDecimals` | `boolean` | yes | - |
| `packs.unit.decimalPlaces` | `number` | yes | - |
| `packs.unit.isBaseForDimension` | `boolean` | yes | - |
| `packs.unit.isSystem` | `boolean` | yes | - |
| `packs.unit.isActive` | `boolean` | yes | - |
| `packs.unit.notes` | `string` | yes | nullable |
| `packs.unit.createdAt` | `string` | yes | - |
| `packs.unit.updatedAt` | `string` | yes | - |
| `packs.unitsPerPack` | `number` | yes | - |
| `packs.conversionFactor` | `number` | yes | - |
| `packs.conversionFactorDecimal` | `string` | yes | - |
| `packs.allowDecimals` | `boolean` | yes | - |
| `packs.minOrderQtyDecimal` | `string` | yes | nullable |
| `packs.stepQtyDecimal` | `string` | yes | nullable |
| `packs.barcode` | `string` | yes | nullable |
| `packs.packSku` | `string` | yes | nullable |
| `packs.salePriceCents` | `number` | yes | nullable |
| `packs.effectiveSalePriceCents` | `number` | yes | - |
| `packs.autoCalculatedSalePriceCents` | `number` | yes | - |
| `packs.salePriceSource` | `"AUTO_CALCULATED_FALLBACK" \| "ITEM_UNIT_OVERRIDE" \| "PRICE_BOOK_UNIT"` | yes | enum: AUTO_CALCULATED_FALLBACK, ITEM_UNIT_OVERRIDE, PRICE_BOOK_UNIT |
| `packs.costPriceCents` | `number` | yes | nullable |
| `packs.effectiveCostPriceCents` | `number` | yes | - |
| `packs.autoCalculatedCostPriceCents` | `number` | yes | - |
| `packs.isSellable` | `boolean` | yes | - |
| `packs.isPurchasable` | `boolean` | yes | - |
| `packs.isProducible` | `boolean` | yes | - |
| `packs.isConsumable` | `boolean` | yes | - |
| `packs.isDefaultSalesPack` | `boolean` | yes | - |
| `packs.isDefaultPurchasePack` | `boolean` | yes | - |
| `packs.isActive` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.upsertItemUnitPack("itemId", {
  "id": "rec_01J9XYZ",
  "code": "string",
  "name": "Acme Operations",
  "unitId": "unit_01J9XYZ",
  "unitOfMeasure": "string",
  "conversionFactor": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/units/items/{itemId}/packs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "id": "rec_01J9XYZ",
  "code": "string",
  "name": "Acme Operations",
  "unitId": "unit_01J9XYZ",
  "unitOfMeasure": "string",
  "conversionFactor": "string"
}'
```

## DELETE /api/v1/units/items/:itemId/packs/:packId

### Delete Item Unit Pack

- SDK Method: `sdk.units.deleteItemUnitPack`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `UnitsController` (`apps/api/src/units/units.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |
| `packId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `sku` | `string` | yes | - |
| `name` | `string` | yes | - |
| `unitOfMeasure` | `string` | yes | - |
| `baseSalePriceCents` | `number` | yes | - |
| `baseCostPriceCents` | `number` | yes | - |
| `baseUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `baseUnit.id` | `string` | yes | - |
| `baseUnit.code` | `string` | yes | - |
| `baseUnit.name` | `string` | yes | - |
| `baseUnit.symbol` | `string` | yes | - |
| `baseUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `baseUnit.allowDecimals` | `boolean` | yes | - |
| `baseUnit.decimalPlaces` | `number` | yes | - |
| `baseUnit.isBaseForDimension` | `boolean` | yes | - |
| `baseUnit.isSystem` | `boolean` | yes | - |
| `baseUnit.isActive` | `boolean` | yes | - |
| `baseUnit.notes` | `string` | yes | nullable |
| `baseUnit.createdAt` | `string` | yes | - |
| `baseUnit.updatedAt` | `string` | yes | - |
| `defaultPurchaseUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultPurchaseUnit.id` | `string` | yes | - |
| `defaultPurchaseUnit.code` | `string` | yes | - |
| `defaultPurchaseUnit.name` | `string` | yes | - |
| `defaultPurchaseUnit.symbol` | `string` | yes | - |
| `defaultPurchaseUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultPurchaseUnit.allowDecimals` | `boolean` | yes | - |
| `defaultPurchaseUnit.decimalPlaces` | `number` | yes | - |
| `defaultPurchaseUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultPurchaseUnit.isSystem` | `boolean` | yes | - |
| `defaultPurchaseUnit.isActive` | `boolean` | yes | - |
| `defaultPurchaseUnit.notes` | `string` | yes | nullable |
| `defaultPurchaseUnit.createdAt` | `string` | yes | - |
| `defaultPurchaseUnit.updatedAt` | `string` | yes | - |
| `defaultSalesUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultSalesUnit.id` | `string` | yes | - |
| `defaultSalesUnit.code` | `string` | yes | - |
| `defaultSalesUnit.name` | `string` | yes | - |
| `defaultSalesUnit.symbol` | `string` | yes | - |
| `defaultSalesUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultSalesUnit.allowDecimals` | `boolean` | yes | - |
| `defaultSalesUnit.decimalPlaces` | `number` | yes | - |
| `defaultSalesUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultSalesUnit.isSystem` | `boolean` | yes | - |
| `defaultSalesUnit.isActive` | `boolean` | yes | - |
| `defaultSalesUnit.notes` | `string` | yes | nullable |
| `defaultSalesUnit.createdAt` | `string` | yes | - |
| `defaultSalesUnit.updatedAt` | `string` | yes | - |
| `defaultProductionUnit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `defaultProductionUnit.id` | `string` | yes | - |
| `defaultProductionUnit.code` | `string` | yes | - |
| `defaultProductionUnit.name` | `string` | yes | - |
| `defaultProductionUnit.symbol` | `string` | yes | - |
| `defaultProductionUnit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `defaultProductionUnit.allowDecimals` | `boolean` | yes | - |
| `defaultProductionUnit.decimalPlaces` | `number` | yes | - |
| `defaultProductionUnit.isBaseForDimension` | `boolean` | yes | - |
| `defaultProductionUnit.isSystem` | `boolean` | yes | - |
| `defaultProductionUnit.isActive` | `boolean` | yes | - |
| `defaultProductionUnit.notes` | `string` | yes | nullable |
| `defaultProductionUnit.createdAt` | `string` | yes | - |
| `defaultProductionUnit.updatedAt` | `string` | yes | - |
| `packs` | `({ id: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string; unit: null \| { id: string; code: string; name: s...` | yes | - |
| `packs.id` | `string` | yes | - |
| `packs.code` | `string` | yes | - |
| `packs.name` | `string` | yes | - |
| `packs.unitOfMeasure` | `string` | yes | - |
| `packs.unitId` | `string` | yes | nullable |
| `packs.unit` | `{ id: string; code: string; name: string; symbol: string; dimension: "AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT";...` | yes | nullable |
| `packs.unit.id` | `string` | yes | - |
| `packs.unit.code` | `string` | yes | - |
| `packs.unit.name` | `string` | yes | - |
| `packs.unit.symbol` | `string` | yes | - |
| `packs.unit.dimension` | `"AREA" \| "COUNT" \| "LENGTH" \| "PACK" \| "TIME" \| "VOLUME" \| "WEIGHT"` | yes | enum: AREA, COUNT, LENGTH, PACK, TIME, VOLUME, WEIGHT |
| `packs.unit.allowDecimals` | `boolean` | yes | - |
| `packs.unit.decimalPlaces` | `number` | yes | - |
| `packs.unit.isBaseForDimension` | `boolean` | yes | - |
| `packs.unit.isSystem` | `boolean` | yes | - |
| `packs.unit.isActive` | `boolean` | yes | - |
| `packs.unit.notes` | `string` | yes | nullable |
| `packs.unit.createdAt` | `string` | yes | - |
| `packs.unit.updatedAt` | `string` | yes | - |
| `packs.unitsPerPack` | `number` | yes | - |
| `packs.conversionFactor` | `number` | yes | - |
| `packs.conversionFactorDecimal` | `string` | yes | - |
| `packs.allowDecimals` | `boolean` | yes | - |
| `packs.minOrderQtyDecimal` | `string` | yes | nullable |
| `packs.stepQtyDecimal` | `string` | yes | nullable |
| `packs.barcode` | `string` | yes | nullable |
| `packs.packSku` | `string` | yes | nullable |
| `packs.salePriceCents` | `number` | yes | nullable |
| `packs.effectiveSalePriceCents` | `number` | yes | - |
| `packs.autoCalculatedSalePriceCents` | `number` | yes | - |
| `packs.salePriceSource` | `"AUTO_CALCULATED_FALLBACK" \| "ITEM_UNIT_OVERRIDE" \| "PRICE_BOOK_UNIT"` | yes | enum: AUTO_CALCULATED_FALLBACK, ITEM_UNIT_OVERRIDE, PRICE_BOOK_UNIT |
| `packs.costPriceCents` | `number` | yes | nullable |
| `packs.effectiveCostPriceCents` | `number` | yes | - |
| `packs.autoCalculatedCostPriceCents` | `number` | yes | - |
| `packs.isSellable` | `boolean` | yes | - |
| `packs.isPurchasable` | `boolean` | yes | - |
| `packs.isProducible` | `boolean` | yes | - |
| `packs.isConsumable` | `boolean` | yes | - |
| `packs.isDefaultSalesPack` | `boolean` | yes | - |
| `packs.isDefaultPurchasePack` | `boolean` | yes | - |
| `packs.isActive` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.units.deleteItemUnitPack("itemId", "packId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/units/items/{itemId}/packs/{packId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
