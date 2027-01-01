# Addons API Reference

> Scace REST API namespace `sdk.addons` (API Reference) — 12 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.addons`
- HTML URL: https://docs.scace.io/api/addons
- Markdown URL: https://docs.scace.io/api/addons.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/addons/groups` | `sdk.addons.createGroup` | organization |
| GET | `/api/v1/addons/groups` | `sdk.addons.listGroups` | organization |
| GET | `/api/v1/addons/groups/:groupId` | `sdk.addons.getGroup` | organization |
| PATCH | `/api/v1/addons/groups/:groupId` | `sdk.addons.updateGroup` | organization |
| DELETE | `/api/v1/addons/groups/:groupId` | `sdk.addons.deleteGroup` | organization |
| POST | `/api/v1/addons/groups/:groupId/options` | `sdk.addons.addOption` | organization |
| PATCH | `/api/v1/addons/groups/:groupId/options/:optionId` | `sdk.addons.updateOption` | organization |
| DELETE | `/api/v1/addons/groups/:groupId/options/:optionId` | `sdk.addons.deleteOption` | organization |
| GET | `/api/v1/addons/items/:itemId` | `sdk.addons.getItemAddons` | organization |
| PUT | `/api/v1/addons/items/:itemId` | `sdk.addons.setItemAddonGroups` | organization |
| PUT | `/api/v1/addons/items/:itemId/groups/:groupId` | `sdk.addons.upsertItemAddonGroup` | organization |
| DELETE | `/api/v1/addons/items/:itemId/groups/:groupId` | `sdk.addons.removeItemAddonGroup` | organization |

## POST /api/v1/addons/groups

### Create Group

- SDK Method: `sdk.addons.createGroup`
- Auth Mode: `organization`
- Required Permissions: `item:[create]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `selectionMode` | `"MULTIPLE" \| "SINGLE"` | no | enum: MULTIPLE, SINGLE |
| `minSelections` | `number` | no | - |
| `maxSelections` | `number` | no | nullable |
| `isRequired` | `boolean` | no | - |
| `isActive` | `boolean` | no | - |
| `sortOrder` | `number` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |
| `options` | `({ code: string; name: string; description?: null \| string; priceDeltaCents?: number; chargeScope?: "FLAT_PER_LINE" \| "PER_UNIT"; maxQuan...` | no | - |
| `options.code` | `string` | yes | - |
| `options.name` | `string` | yes | - |
| `options.description` | `string` | no | nullable |
| `options.priceDeltaCents` | `number` | no | - |
| `options.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | no | enum: FLAT_PER_LINE, PER_UNIT |
| `options.maxQuantity` | `number` | no | - |
| `options.componentItemId` | `string` | no | nullable |
| `options.componentPackId` | `string` | no | nullable |
| `options.componentQuantity` | `number` | no | - |
| `options.scrapBps` | `number` | no | - |
| `options.operationSequence` | `number` | no | nullable |
| `options.productionInstructions` | `string` | no | nullable |
| `options.isDefault` | `boolean` | no | - |
| `options.isActive` | `boolean` | no | - |
| `options.sortOrder` | `number` | no | - |
| `options.metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ _count: { itemBindings: number; }; options: (({ componentItem: null | { id: JsonValue; name: JsonValue; sku: JsonValue; trackInventory: JsonValue; type: JsonValue; unitOfMeasure: JsonValue; variantKind: JsonValue; }; componentPack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; addonGroupId: string; code: string; name: string; description: null | string; priceDeltaCents: number; chargeScope: "FLAT_PER_LINE" | "PER_UNIT"; maxQuantity: number; componentItemId: null | string; componentPackId: null | string; c...
```

#### TypeScript SDK Example

```ts
const result = await sdk.addons.createGroup({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "selectionMode": "MULTIPLE",
  "minSelections": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/addons/groups" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "selectionMode": "MULTIPLE",
  "minSelections": 1
}'
```

## GET /api/v1/addons/groups

### List Groups

- SDK Method: `sdk.addons.listGroups`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isActive` | `"false" \| "true"` | no | enum: false, true |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `groups` | `({ _count: { itemBindings: number; }; options: ({ componentItem: JsonValue; componentPack: JsonValue; } & { id: JsonValue; organizationId...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.addons.listGroups({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/addons/groups" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/addons/groups/:groupId

### Get Group

- SDK Method: `sdk.addons.getGroup`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `groupId` | `string` |

#### Response Type

```ts
({ _count: { itemBindings: number; }; options: (({ componentItem: null | { id: JsonValue; name: JsonValue; sku: JsonValue; trackInventory: JsonValue; type: JsonValue; unitOfMeasure: JsonValue; variantKind: JsonValue; }; componentPack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; addonGroupId: string; code: string; name: string; description: null | string; priceDeltaCents: number; chargeScope: "FLAT_PER_LINE" | "PER_UNIT"; maxQuantity: number; componentItemId: null | string; componentPackId: null | string; c...
```

#### TypeScript SDK Example

```ts
const result = await sdk.addons.getGroup("groupId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/addons/groups/{groupId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/addons/groups/:groupId

### Update Group

- SDK Method: `sdk.addons.updateGroup`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `groupId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `selectionMode` | `"MULTIPLE" \| "SINGLE"` | no | enum: MULTIPLE, SINGLE |
| `minSelections` | `number` | no | - |
| `maxSelections` | `number` | no | nullable |
| `isRequired` | `boolean` | no | - |
| `isActive` | `boolean` | no | - |
| `sortOrder` | `number` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ _count: { itemBindings: number; }; options: (({ componentItem: null | { id: JsonValue; name: JsonValue; sku: JsonValue; trackInventory: JsonValue; type: JsonValue; unitOfMeasure: JsonValue; variantKind: JsonValue; }; componentPack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; addonGroupId: string; code: string; name: string; description: null | string; priceDeltaCents: number; chargeScope: "FLAT_PER_LINE" | "PER_UNIT"; maxQuantity: number; componentItemId: null | string; componentPackId: null | string; c...
```

#### TypeScript SDK Example

```ts
const result = await sdk.addons.updateGroup("groupId", {
  "name": "Acme Operations",
  "description": "string",
  "selectionMode": "MULTIPLE",
  "minSelections": 1,
  "maxSelections": 1
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/addons/groups/{groupId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "selectionMode": "MULTIPLE",
  "minSelections": 1,
  "maxSelections": 1
}'
```

## DELETE /api/v1/addons/groups/:groupId

### Delete Group

- SDK Method: `sdk.addons.deleteGroup`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `groupId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `success` | `boolean` | yes | - |
| `deletedGroupId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.addons.deleteGroup("groupId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/addons/groups/{groupId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/addons/groups/:groupId/options

### Add Option

- SDK Method: `sdk.addons.addOption`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `groupId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `priceDeltaCents` | `number` | no | - |
| `chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | no | enum: FLAT_PER_LINE, PER_UNIT |
| `maxQuantity` | `number` | no | - |
| `componentItemId` | `string` | no | nullable |
| `componentPackId` | `string` | no | nullable |
| `componentQuantity` | `number` | no | - |
| `scrapBps` | `number` | no | - |
| `operationSequence` | `number` | no | nullable |
| `productionInstructions` | `string` | no | nullable |
| `isDefault` | `boolean` | no | - |
| `isActive` | `boolean` | no | - |
| `sortOrder` | `number` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ componentItem: null | { id: string; name: string; sku: string; trackInventory: boolean; type: "CONSUMABLE" | "MERCH" | "RAW_MATERIAL" | "SELLABLE" | "SERVICE"; unitOfMeasure: string; variantKind: "STANDARD" | "TEMPLATE" | "VARIANT"; }; componentPack: null | { code: string; id: string; name: string; unitsPerPack: number; }; }) & ({ id: string; organizationId: string; addonGroupId: string; code: string; name: string; description: null | string; priceDeltaCents: number; chargeScope: "FLAT_PER_LINE" | "PER_UNIT"; maxQuantity: number; componentItemId: null | string; componentPackId: null | st...
```

#### TypeScript SDK Example

```ts
const result = await sdk.addons.addOption("groupId", {
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "priceDeltaCents": 25000,
  "chargeScope": "FLAT_PER_LINE"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/addons/groups/{groupId}/options" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "priceDeltaCents": 25000,
  "chargeScope": "FLAT_PER_LINE"
}'
```

## PATCH /api/v1/addons/groups/:groupId/options/:optionId

### Update Option

- SDK Method: `sdk.addons.updateOption`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `groupId` | `string` |
| `optionId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `priceDeltaCents` | `number` | no | - |
| `chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | no | enum: FLAT_PER_LINE, PER_UNIT |
| `maxQuantity` | `number` | no | - |
| `componentItemId` | `string` | no | nullable |
| `componentPackId` | `string` | no | nullable |
| `componentQuantity` | `number` | no | - |
| `scrapBps` | `number` | no | - |
| `operationSequence` | `number` | no | nullable |
| `productionInstructions` | `string` | no | nullable |
| `isDefault` | `boolean` | no | - |
| `isActive` | `boolean` | no | - |
| `sortOrder` | `number` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ componentItem: null | { id: string; name: string; sku: string; trackInventory: boolean; type: "CONSUMABLE" | "MERCH" | "RAW_MATERIAL" | "SELLABLE" | "SERVICE"; unitOfMeasure: string; variantKind: "STANDARD" | "TEMPLATE" | "VARIANT"; }; componentPack: null | { code: string; id: string; name: string; unitsPerPack: number; }; }) & ({ id: string; organizationId: string; addonGroupId: string; code: string; name: string; description: null | string; priceDeltaCents: number; chargeScope: "FLAT_PER_LINE" | "PER_UNIT"; maxQuantity: number; componentItemId: null | string; componentPackId: null | st...
```

#### TypeScript SDK Example

```ts
const result = await sdk.addons.updateOption("groupId", "optionId", {
  "name": "Acme Operations",
  "description": "string",
  "priceDeltaCents": 25000,
  "chargeScope": "FLAT_PER_LINE",
  "maxQuantity": 10
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/addons/groups/{groupId}/options/{optionId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "priceDeltaCents": 25000,
  "chargeScope": "FLAT_PER_LINE",
  "maxQuantity": 10
}'
```

## DELETE /api/v1/addons/groups/:groupId/options/:optionId

### Delete Option

- SDK Method: `sdk.addons.deleteOption`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `groupId` | `string` |
| `optionId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `deactivated` | `boolean` | yes | - |
| `option` | `{ id: string; organizationId: string; addonGroupId: string; code: string; name: string; description: null \| string; priceDeltaCents: numb...` | yes | - |
| `option.id` | `string` | yes | - |
| `option.organizationId` | `string` | yes | - |
| `option.addonGroupId` | `string` | yes | - |
| `option.code` | `string` | yes | - |
| `option.name` | `string` | yes | - |
| `option.description` | `string` | yes | nullable |
| `option.priceDeltaCents` | `number` | yes | - |
| `option.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `option.maxQuantity` | `number` | yes | - |
| `option.componentItemId` | `string` | yes | nullable |
| `option.componentPackId` | `string` | yes | nullable |
| `option.componentQuantity` | `number` | yes | - |
| `option.scrapBps` | `number` | yes | - |
| `option.operationSequence` | `number` | yes | nullable |
| `option.productionInstructions` | `string` | yes | nullable |
| `option.isDefault` | `boolean` | yes | - |
| `option.isActive` | `boolean` | yes | - |
| `option.sortOrder` | `number` | yes | - |
| `option.metadata` | `JsonValue` | yes | - |
| `option.createdAt` | `string` | yes | - |
| `option.updatedAt` | `string` | yes | - |
| `optionId` | `undefined` | no | - |
| `} \| { option` | `undefined` | no | - |
| `deleted` | `boolean` | yes | - |
| `deactivated` | `boolean` | yes | - |
| `optionId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.addons.deleteOption("groupId", "optionId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/addons/groups/{groupId}/options/{optionId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/addons/items/:itemId

### Get Item Addons

- SDK Method: `sdk.addons.getItemAddons`
- Auth Mode: `organization`
- Required Permissions: `item:[read]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `includeDisabled` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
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

#### TypeScript SDK Example

```ts
const result = await sdk.addons.getItemAddons("itemId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/addons/items/{itemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/addons/items/:itemId

### Set Item Addon Groups

- SDK Method: `sdk.addons.setItemAddonGroups`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `groups` | `({ isEnabled?: boolean; isRequiredOverride?: null \| boolean; selectionModeOverride?: null \| "MULTIPLE" \| "SINGLE"; minSelectionsOverride?...` | yes | - |
| `groups.isEnabled` | `boolean` | no | - |
| `groups.isRequiredOverride` | `boolean` | no | nullable |
| `groups.selectionModeOverride` | `"MULTIPLE" \| "SINGLE"` | no | nullable; enum: MULTIPLE, SINGLE |
| `groups.minSelectionsOverride` | `number` | no | nullable |
| `groups.maxSelectionsOverride` | `number` | no | nullable |
| `groups.includedFreeSelections` | `number` | no | - |
| `groups.sortOrder` | `number` | no | - |
| `groups.metadata` | `Record<string, unknown>` | no | nullable |
| `groups.optionOverrides` | `({ addonOptionId: string; isEnabled?: JsonValue \| boolean; isDefaultOverride?: JsonValue \| boolean; priceDeltaCentsOverride?: JsonValue; ...` | no | - |
| `groups.optionOverrides.addonOptionId` | `string` | yes | - |
| `groups.optionOverrides.isEnabled` | `JsonValue \| boolean` | no | - |
| `groups.optionOverrides.isDefaultOverride` | `JsonValue \| boolean` | no | - |
| `groups.optionOverrides.priceDeltaCentsOverride` | `JsonValue` | no | - |
| `groups.optionOverrides.chargeScopeOverride` | `JsonValue` | no | - |
| `groups.optionOverrides.maxQuantityOverride` | `JsonValue` | no | - |
| `groups.optionOverrides.componentQuantityOverride` | `JsonValue` | no | - |
| `groups.optionOverrides.productionInstructionsOverride` | `JsonValue` | no | - |
| `groups.optionOverrides.sortOrderOverride` | `JsonValue` | no | - |
| `groups.addonGroupId` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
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

#### TypeScript SDK Example

```ts
const result = await sdk.addons.setItemAddonGroups("itemId", {
  "groups": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/addons/items/{itemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "groups": "string"
}'
```

## PUT /api/v1/addons/items/:itemId/groups/:groupId

### Upsert Item Addon Group

- SDK Method: `sdk.addons.upsertItemAddonGroup`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |
| `groupId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isEnabled` | `boolean` | no | - |
| `isRequiredOverride` | `boolean` | no | nullable |
| `selectionModeOverride` | `"MULTIPLE" \| "SINGLE"` | no | nullable; enum: MULTIPLE, SINGLE |
| `minSelectionsOverride` | `number` | no | nullable |
| `maxSelectionsOverride` | `number` | no | nullable |
| `includedFreeSelections` | `number` | no | - |
| `sortOrder` | `number` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |
| `optionOverrides` | `({ addonOptionId: string; isEnabled?: boolean; isDefaultOverride?: null \| boolean; priceDeltaCentsOverride?: null \| number; chargeScopeOv...` | no | - |
| `optionOverrides.addonOptionId` | `string` | yes | - |
| `optionOverrides.isEnabled` | `boolean` | no | - |
| `optionOverrides.isDefaultOverride` | `boolean` | no | nullable |
| `optionOverrides.priceDeltaCentsOverride` | `number` | no | nullable |
| `optionOverrides.chargeScopeOverride` | `"FLAT_PER_LINE" \| "PER_UNIT"` | no | nullable; enum: FLAT_PER_LINE, PER_UNIT |
| `optionOverrides.maxQuantityOverride` | `number` | no | nullable |
| `optionOverrides.componentQuantityOverride` | `number` | no | nullable |
| `optionOverrides.productionInstructionsOverride` | `string` | no | nullable |
| `optionOverrides.sortOrderOverride` | `number` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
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

#### TypeScript SDK Example

```ts
const result = await sdk.addons.upsertItemAddonGroup("itemId", "groupId", {
  "isEnabled": true,
  "isRequiredOverride": true,
  "selectionModeOverride": "MULTIPLE",
  "minSelectionsOverride": 1,
  "maxSelectionsOverride": 1
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/addons/items/{itemId}/groups/{groupId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "isEnabled": true,
  "isRequiredOverride": true,
  "selectionModeOverride": "MULTIPLE",
  "minSelectionsOverride": 1,
  "maxSelectionsOverride": 1
}'
```

## DELETE /api/v1/addons/items/:itemId/groups/:groupId

### Remove Item Addon Group

- SDK Method: `sdk.addons.removeItemAddonGroup`
- Auth Mode: `organization`
- Required Permissions: `item:[update]`
- Controller: `AddonsController` (`apps/api/src/addons/addons.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |
| `groupId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `removed` | `boolean` | yes | - |
| `itemId` | `string` | yes | - |
| `addonGroupId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.addons.removeItemAddonGroup("itemId", "groupId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/addons/items/{itemId}/groups/{groupId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
