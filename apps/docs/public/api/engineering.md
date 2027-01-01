# BOM & Work Centers API Reference

> Scace REST API namespace `sdk.engineering` (Supply Chain & Production) — 25 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.engineering`
- HTML URL: https://docs.scace.io/api/engineering
- Markdown URL: https://docs.scace.io/api/engineering.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/production/work-centers` | `sdk.engineering.createWorkCenter` | organization |
| GET | `/api/v1/production/work-centers` | `sdk.engineering.listWorkCenters` | organization |
| GET | `/api/v1/production/work-centers/:workCenterId` | `sdk.engineering.getWorkCenter` | organization |
| PATCH | `/api/v1/production/work-centers/:workCenterId` | `sdk.engineering.updateWorkCenter` | organization |
| POST | `/api/v1/production/boms` | `sdk.engineering.createBom` | organization |
| GET | `/api/v1/production/boms` | `sdk.engineering.listBoms` | organization |
| GET | `/api/v1/production/boms/:bomId` | `sdk.engineering.getBom` | organization |
| PATCH | `/api/v1/production/boms/:bomId` | `sdk.engineering.updateBom` | organization |
| POST | `/api/v1/production/boms/:bomId/activate` | `sdk.engineering.activateBom` | organization |
| POST | `/api/v1/production/boms/:bomId/clone-version` | `sdk.engineering.cloneBomVersion` | organization |
| GET | `/api/v1/production/boms/:bomId/explode` | `sdk.engineering.explodeBomGet` | organization |
| GET | `/api/v1/production/items/:itemId/effective-engineering` | `sdk.engineering.getEffectiveItemEngineering` | organization |
| POST | `/api/v1/production/items/:itemId/explode` | `sdk.engineering.explodeItemEngineering` | organization |
| POST | `/api/v1/production/boms/:bomId/explode` | `sdk.engineering.explodeBomPost` | organization |
| POST | `/api/v1/production/routings` | `sdk.engineering.createRouting` | organization |
| GET | `/api/v1/production/routings` | `sdk.engineering.listRoutings` | organization |
| GET | `/api/v1/production/routings/:routingId` | `sdk.engineering.getRouting` | organization |
| PATCH | `/api/v1/production/routings/:routingId` | `sdk.engineering.updateRouting` | organization |
| POST | `/api/v1/production/routings/:routingId/activate` | `sdk.engineering.activateRouting` | organization |
| POST | `/api/v1/production/workflow-profiles` | `sdk.engineering.createWorkflowProfile` | organization |
| GET | `/api/v1/production/workflow-profiles` | `sdk.engineering.listWorkflowProfiles` | organization |
| GET | `/api/v1/production/workflow-profiles/:profileId` | `sdk.engineering.getWorkflowProfile` | organization |
| PATCH | `/api/v1/production/workflow-profiles/:profileId` | `sdk.engineering.updateWorkflowProfile` | organization |
| DELETE | `/api/v1/production/workflow-profiles/:profileId` | `sdk.engineering.deleteWorkflowProfile` | organization |
| POST | `/api/v1/production/workflow-profiles/match` | `sdk.engineering.matchWorkflowProfile` | organization |

## POST /api/v1/production/work-centers

### Create Work Center

- SDK Method: `sdk.engineering.createWorkCenter`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `locationId` | `string` | yes | - |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "MAINTENANCE"` | no | enum: ACTIVE, ARCHIVED, MAINTENANCE |
| `dailyCapacityMinutes` | `number` | no | - |
| `hourlyLaborRateCents` | `number` | no | - |
| `hourlyMachineRateCents` | `number` | no | - |
| `overheadRateCents` | `number` | no | - |
| `overheadType` | `"FIXED_PER_HOUR" \| "PERCENT_OF_LABOR" \| "PER_UNIT"` | no | enum: FIXED_PER_HOUR, PERCENT_OF_LABOR, PER_UNIT |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ location: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; }) & ({ id: string; organizationId: string; locationId: string; code: string; name: string; description: null | string; status: "ACTIVE" | "ARCHIVED" | "DECOMMISSIONED" | "INACTIVE" | "MAINTENANCE"; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; overheadRateCents: number; overheadType: "FIXED_PER_HOUR" | "PERCENT_OF_LABOR" | "PER_UNIT"; isActive: boolean; metadata: JsonValue; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.createWorkCenter({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "locationId": "location_01J9XYZ",
  "status": "ACTIVE"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/work-centers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "locationId": "location_01J9XYZ",
  "status": "ACTIVE"
}'
```

## GET /api/v1/production/work-centers

### List Work Centers

- SDK Method: `sdk.engineering.listWorkCenters`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "MAINTENANCE"` | no | enum: ACTIVE, ARCHIVED, MAINTENANCE |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ location: { code: string; id: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; }; }) & ({ id: string; organizationId: string...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.listWorkCenters({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/work-centers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/work-centers/:workCenterId

### Get Work Center

- SDK Method: `sdk.engineering.getWorkCenter`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workCenterId` | `string` |

#### Response Type

```ts
({ location: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; }) & ({ id: string; organizationId: string; locationId: string; code: string; name: string; description: null | string; status: "ACTIVE" | "ARCHIVED" | "DECOMMISSIONED" | "INACTIVE" | "MAINTENANCE"; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; overheadRateCents: number; overheadType: "FIXED_PER_HOUR" | "PERCENT_OF_LABOR" | "PER_UNIT"; isActive: boolean; metadata: JsonValue; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.getWorkCenter("workCenterId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/work-centers/{workCenterId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/production/work-centers/:workCenterId

### Update Work Center

- SDK Method: `sdk.engineering.updateWorkCenter`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workCenterId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `locationId` | `string` | no | - |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "MAINTENANCE"` | no | enum: ACTIVE, ARCHIVED, MAINTENANCE |
| `dailyCapacityMinutes` | `number` | no | - |
| `hourlyLaborRateCents` | `number` | no | - |
| `hourlyMachineRateCents` | `number` | no | - |
| `overheadRateCents` | `number` | no | - |
| `overheadType` | `"FIXED_PER_HOUR" \| "PERCENT_OF_LABOR" \| "PER_UNIT"` | no | enum: FIXED_PER_HOUR, PERCENT_OF_LABOR, PER_UNIT |
| `isActive` | `boolean` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Type

```ts
({ location: { code: string; id: string; name: string; type: "RETAIL_STORE" | "WAREHOUSE"; }; }) & ({ id: string; organizationId: string; locationId: string; code: string; name: string; description: null | string; status: "ACTIVE" | "ARCHIVED" | "DECOMMISSIONED" | "INACTIVE" | "MAINTENANCE"; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; overheadRateCents: number; overheadType: "FIXED_PER_HOUR" | "PERCENT_OF_LABOR" | "PER_UNIT"; isActive: boolean; metadata: JsonValue; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.updateWorkCenter("workCenterId", {
  "name": "Acme Operations",
  "description": "string",
  "locationId": "location_01J9XYZ",
  "status": "ACTIVE",
  "dailyCapacityMinutes": 1
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/production/work-centers/{workCenterId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "locationId": "location_01J9XYZ",
  "status": "ACTIVE",
  "dailyCapacityMinutes": 1
}'
```

## POST /api/v1/production/boms

### Create Bom

- SDK Method: `sdk.engineering.createBom`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `itemId` | `string` | yes | - |
| `packId` | `string` | no | nullable |
| `version` | `number` | no | - |
| `yieldQty` | `number` | no | - |
| `isDefault` | `boolean` | no | - |
| `effectiveFrom` | `string` | no | nullable |
| `effectiveTo` | `string` | no | nullable |
| `standardOverheadCents` | `number` | no | - |
| `notes` | `string` | no | nullable |
| `activate` | `boolean` | no | - |
| `lines` | `({ lineNumber?: number; componentItemId: string; packId?: null \| string; unitId?: null \| string; quantity: number; quantityDecimal?: null...` | yes | - |
| `lines.lineNumber` | `number` | no | - |
| `lines.componentItemId` | `string` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.unitId` | `string` | no | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.quantityDecimal` | `string \| number` | no | nullable |
| `lines.scrapBps` | `number` | no | - |
| `lines.issueMethod` | `"BACKFLUSH" \| "MANUAL"` | no | enum: BACKFLUSH, MANUAL |
| `lines.subAssemblyStrategy` | `"ALWAYS_EXPLODE" \| "CONSUME_STOCK_ONLY" \| "CONSUME_STOCK_OR_EXPLODE"` | no | enum: ALWAYS_EXPLODE, CONSUME_STOCK_ONLY, CONSUME_STOCK_OR_EXPLODE |
| `lines.operationSequence` | `number` | no | nullable |
| `lines.isOptional` | `boolean` | no | - |
| `lines.notes` | `string` | no | nullable |

#### Response Type

```ts
({ item: { costPriceCents: number; id: string; name: string; sku: string; type: "CONSUMABLE" | "MERCH" | "RAW_MATERIAL" | "SELLABLE" | "SERVICE"; unitOfMeasure: string; }; lines: (({ componentItem: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; pack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitOfMeasure: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; bomId: string; lineNumber: number; componentItemId: string; packId: null | string; unitsPerPack: number; unitId: null | string; c...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.createBom({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/boms" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ"
}'
```

## GET /api/v1/production/boms

### List Boms

- SDK Method: `sdk.engineering.listBoms`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | no | - |
| `status` | `"ACTIVE" \| "DRAFT" \| "OBSOLETE"` | no | enum: ACTIVE, DRAFT, OBSOLETE |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ _count: { lines: number; productionBatches: number; }; item: { id: string; name: string; sku: string; unitOfMeasure: string; }; pack:...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.listBoms({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/boms" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/boms/:bomId

### Get Bom

- SDK Method: `sdk.engineering.getBom`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `bomId` | `string` |

#### Response Type

```ts
({ item: { costPriceCents: number; id: string; name: string; sku: string; type: "CONSUMABLE" | "MERCH" | "RAW_MATERIAL" | "SELLABLE" | "SERVICE"; unitOfMeasure: string; }; lines: (({ componentItem: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; pack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitOfMeasure: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; bomId: string; lineNumber: number; componentItemId: string; packId: null | string; unitsPerPack: number; unitId: null | string; c...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.getBom("bomId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/boms/{bomId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/production/boms/:bomId

### Update Bom

- SDK Method: `sdk.engineering.updateBom`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `bomId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `packId` | `string` | no | nullable |
| `yieldQty` | `number` | no | - |
| `isDefault` | `boolean` | no | - |
| `effectiveFrom` | `string` | no | nullable |
| `effectiveTo` | `string` | no | nullable |
| `standardOverheadCents` | `number` | no | - |
| `notes` | `string` | no | nullable |
| `lines` | `({ lineNumber?: number; componentItemId: string; packId?: null \| string; unitId?: null \| string; quantity: number; quantityDecimal?: null...` | no | - |
| `lines.lineNumber` | `number` | no | - |
| `lines.componentItemId` | `string` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.unitId` | `string` | no | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.quantityDecimal` | `string \| number` | no | nullable |
| `lines.scrapBps` | `number` | no | - |
| `lines.issueMethod` | `"BACKFLUSH" \| "MANUAL"` | no | enum: BACKFLUSH, MANUAL |
| `lines.subAssemblyStrategy` | `"ALWAYS_EXPLODE" \| "CONSUME_STOCK_ONLY" \| "CONSUME_STOCK_OR_EXPLODE"` | no | enum: ALWAYS_EXPLODE, CONSUME_STOCK_ONLY, CONSUME_STOCK_OR_EXPLODE |
| `lines.operationSequence` | `number` | no | nullable |
| `lines.isOptional` | `boolean` | no | - |
| `lines.notes` | `string` | no | nullable |

#### Response Type

```ts
({ item: { costPriceCents: number; id: string; name: string; sku: string; type: "CONSUMABLE" | "MERCH" | "RAW_MATERIAL" | "SELLABLE" | "SERVICE"; unitOfMeasure: string; }; lines: (({ componentItem: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; pack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitOfMeasure: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; bomId: string; lineNumber: number; componentItemId: string; packId: null | string; unitsPerPack: number; unitId: null | string; c...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.updateBom("bomId", {
  "name": "Acme Operations",
  "description": "string",
  "packId": "pack_01J9XYZ",
  "yieldQty": 10,
  "isDefault": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/production/boms/{bomId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "packId": "pack_01J9XYZ",
  "yieldQty": 10,
  "isDefault": true
}'
```

## POST /api/v1/production/boms/:bomId/activate

### Activate Bom

- SDK Method: `sdk.engineering.activateBom`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `bomId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `makeDefault` | `boolean` | no | - |

#### Response Type

```ts
({ item: { costPriceCents: number; id: string; name: string; sku: string; type: "CONSUMABLE" | "MERCH" | "RAW_MATERIAL" | "SELLABLE" | "SERVICE"; unitOfMeasure: string; }; lines: (({ componentItem: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; pack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitOfMeasure: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; bomId: string; lineNumber: number; componentItemId: string; packId: null | string; unitsPerPack: number; unitId: null | string; c...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.activateBom("bomId", {
  "makeDefault": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/boms/{bomId}/activate" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "makeDefault": true
}'
```

## POST /api/v1/production/boms/:bomId/clone-version

### Clone Bom Version

- SDK Method: `sdk.engineering.cloneBomVersion`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `bomId` | `string` |

#### Response Type

```ts
({ item: { costPriceCents: number; id: string; name: string; sku: string; type: "CONSUMABLE" | "MERCH" | "RAW_MATERIAL" | "SELLABLE" | "SERVICE"; unitOfMeasure: string; }; lines: (({ componentItem: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; pack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitOfMeasure: JsonValue; unitsPerPack: JsonValue; }; }) & ({ id: string; organizationId: string; bomId: string; lineNumber: number; componentItemId: string; packId: null | string; unitsPerPack: number; unitId: null | string; c...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.cloneBomVersion("bomId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/boms/{bomId}/clone-version" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/boms/:bomId/explode

### Explode Bom Get

- SDK Method: `sdk.engineering.explodeBomGet`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `bomId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `quantity` | `number` | no | - |
| `locationId` | `string` | no | - |
| `routingId` | `string` | no | - |
| `addonSelections` | `({ addonOptionId?: string; addonGroupId?: string; groupCode?: string; optionCode?: string; quantity?: number; customNote?: null \| string;...` | no | - |
| `addonSelections.addonOptionId` | `string` | no | - |
| `addonSelections.addonGroupId` | `string` | no | - |
| `addonSelections.groupCode` | `string` | no | - |
| `addonSelections.optionCode` | `string` | no | - |
| `addonSelections.quantity` | `number` | no | - |
| `addonSelections.customNote` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `bom` | `{ id: string; code: string; name: string; version: number; yieldQty: number; item: { costPriceCents: number; id: string; name: string; sk...` | yes | - |
| `bom.id` | `string` | yes | - |
| `bom.code` | `string` | yes | - |
| `bom.name` | `string` | yes | - |
| `bom.version` | `number` | yes | - |
| `bom.yieldQty` | `number` | yes | - |
| `bom.item` | `{ costPriceCents: number; id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; ...` | yes | - |
| `bom.item.costPriceCents` | `number` | yes | - |
| `bom.item.id` | `string` | yes | - |
| `bom.item.name` | `string` | yes | - |
| `bom.item.sku` | `string` | yes | - |
| `bom.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `bom.item.unitOfMeasure` | `string` | yes | - |
| `targetOutputQty` | `number` | yes | - |
| `requirements` | `({ level: number; bomId: string; bomCode: string; bomLineId: string; componentItemId: string; sku: string; name: string; itemType: "CONSU...` | yes | - |
| `requirements.level` | `number` | yes | - |
| `requirements.bomId` | `string` | yes | - |
| `requirements.bomCode` | `string` | yes | - |
| `requirements.bomLineId` | `string` | yes | - |
| `requirements.componentItemId` | `string` | yes | - |
| `requirements.sku` | `string` | yes | - |
| `requirements.name` | `string` | yes | - |
| `requirements.itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `requirements.unitOfMeasure` | `string` | yes | - |
| `requirements.packId` | `string` | yes | nullable |
| `requirements.unitsPerPack` | `number` | yes | - |
| `requirements.netRequiredBaseQty` | `number` | yes | - |
| `requirements.scrapAllowanceBaseQty` | `number` | yes | - |
| `requirements.grossRequiredBaseQty` | `number` | yes | - |
| `requirements.issueMethod` | `"BACKFLUSH" \| "MANUAL"` | yes | enum: BACKFLUSH, MANUAL |
| `requirements.subAssemblyStrategy` | `"ALWAYS_EXPLODE" \| "CONSUME_STOCK_ONLY" \| "CONSUME_STOCK_OR_EXPLODE" \| "MAKE_TO_STOCK"` | yes | enum: ALWAYS_EXPLODE, CONSUME_STOCK_ONLY, CONSUME_STOCK_OR_EXPLODE, MAKE_TO_STOCK |
| `requirements.operationSequence` | `number` | yes | nullable |
| `requirements.standardUnitCostCents` | `number` | yes | - |
| `requirements.standardTotalCostCents` | `number` | yes | - |
| `requirements.explodedSubAssembly` | `boolean` | yes | - |
| `requirements.parentItemId` | `string` | yes | - |
| `subAssemblies` | `({ level: number; itemId: string; sku: string; name: string; bomId: string; bomCode: string; bomVersion: number; requiredBaseQty: number;...` | yes | - |
| `subAssemblies.level` | `number` | yes | - |
| `subAssemblies.itemId` | `string` | yes | - |
| `subAssemblies.sku` | `string` | yes | - |
| `subAssemblies.name` | `string` | yes | - |
| `subAssemblies.bomId` | `string` | yes | - |
| `subAssemblies.bomCode` | `string` | yes | - |
| `subAssemblies.bomVersion` | `number` | yes | - |
| `subAssemblies.requiredBaseQty` | `number` | yes | - |
| `subAssemblies.strategy` | `"ALWAYS_EXPLODE" \| "CONSUME_STOCK_ONLY" \| "CONSUME_STOCK_OR_EXPLODE" \| "MAKE_TO_STOCK"` | yes | enum: ALWAYS_EXPLODE, CONSUME_STOCK_ONLY, CONSUME_STOCK_OR_EXPLODE, MAKE_TO_STOCK |
| `subAssemblies.onHandAvailableQty` | `number` | yes | - |
| `subAssemblies.explodeQty` | `number` | yes | - |
| `addonRequirements` | `({ componentItemId: string; sku: string; name: string; componentPackId: null \| string; netRequiredBaseQty: number; scrapAllowanceQty: num...` | yes | - |
| `addonRequirements.componentItemId` | `string` | yes | - |
| `addonRequirements.sku` | `string` | yes | - |
| `addonRequirements.name` | `string` | yes | - |
| `addonRequirements.componentPackId` | `string` | yes | nullable |
| `addonRequirements.netRequiredBaseQty` | `number` | yes | - |
| `addonRequirements.scrapAllowanceQty` | `number` | yes | - |
| `addonRequirements.grossRequiredBaseQty` | `number` | yes | - |
| `addonRequirements.operationSequence` | `number` | yes | nullable |
| `addonRequirements.sourceOptionCodes` | `string[]` | yes | - |
| `addonRequirements.standardUnitCostCents` | `number` | yes | - |
| `addonRequirements.standardTotalCostCents` | `number` | yes | - |
| `selectedAddons` | `({ addonGroupId: string; addonOptionId: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: n...` | yes | - |
| `selectedAddons.addonGroupId` | `string` | yes | - |
| `selectedAddons.addonOptionId` | `string` | yes | - |
| `selectedAddons.groupCode` | `string` | yes | - |
| `selectedAddons.groupName` | `string` | yes | - |
| `selectedAddons.optionCode` | `string` | yes | - |
| `selectedAddons.optionName` | `string` | yes | - |
| `selectedAddons.quantity` | `number` | yes | - |
| `selectedAddons.freeQuantity` | `number` | yes | - |
| `selectedAddons.billableQuantity` | `number` | yes | - |
| `selectedAddons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `selectedAddons.optionPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.unitPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.totalPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.componentItemId` | `string` | yes | nullable |
| `selectedAddons.componentItemSku` | `string` | yes | nullable |
| `selectedAddons.componentItemName` | `string` | yes | nullable |
| `selectedAddons.componentPackId` | `string` | yes | nullable |
| `selectedAddons.componentBaseQtyPerUnit` | `number` | yes | - |
| `selectedAddons.totalComponentBaseQty` | `number` | yes | - |
| `selectedAddons.scrapBps` | `number` | yes | - |
| `selectedAddons.scrapAllowanceQty` | `number` | yes | - |
| `selectedAddons.totalRequiredBaseQty` | `number` | yes | - |
| `selectedAddons.operationSequence` | `number` | yes | nullable |
| `selectedAddons.productionInstructions` | `string` | yes | nullable |
| `addonProductionInstructions` | `string` | yes | nullable |
| `addonsPriceDeltaCents` | `number` | yes | - |
| `routing` | `{ id: string; code: string; name: string; version: number; }` | yes | nullable |
| `routing.id` | `string` | yes | - |
| `routing.code` | `string` | yes | - |
| `routing.name` | `string` | yes | - |
| `routing.version` | `number` | yes | - |
| `routingInheritedFromTemplate` | `boolean` | yes | - |
| `standardCostEstimate` | `{ bomMaterialCostCents: number; addonMaterialCostCents: number; materialCostCents: number; laborCostCents: number; machineCostCents: numb...` | yes | - |
| `standardCostEstimate.bomMaterialCostCents` | `number` | yes | - |
| `standardCostEstimate.addonMaterialCostCents` | `number` | yes | - |
| `standardCostEstimate.materialCostCents` | `number` | yes | - |
| `standardCostEstimate.laborCostCents` | `number` | yes | - |
| `standardCostEstimate.machineCostCents` | `number` | yes | - |
| `standardCostEstimate.overheadCostCents` | `number` | yes | - |
| `standardCostEstimate.totalCostCents` | `number` | yes | - |
| `standardCostEstimate.unitCostCents` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.explodeBomGet("bomId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/boms/{bomId}/explode" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/items/:itemId/effective-engineering

### Get Effective Item Engineering

- SDK Method: `sdk.engineering.getEffectiveItemEngineering`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `item` | `{ id: string; name: string; parentItem: null \| { id: string; name: string; sku: string; }; parentItemId: null \| string; sku: string; type...` | yes | - |
| `item.id` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.parentItem` | `{ id: string; name: string; sku: string; }` | yes | nullable |
| `item.parentItem.id` | `string` | yes | - |
| `item.parentItem.name` | `string` | yes | - |
| `item.parentItem.sku` | `string` | yes | - |
| `item.parentItemId` | `string` | yes | nullable |
| `item.sku` | `string` | yes | - |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.variantAttributes` | `({ option: { code: string; id: string; name: string; }; optionValue: { code: string; id: string; label: string; swatchHex: JsonValue; }; ...` | yes | - |
| `item.variantAttributes.option` | `{ code: string; id: string; name: string; }` | yes | - |
| `item.variantAttributes.option.code` | `string` | yes | - |
| `item.variantAttributes.option.id` | `string` | yes | - |
| `item.variantAttributes.option.name` | `string` | yes | - |
| `item.variantAttributes.optionValue` | `{ code: string; id: string; label: string; swatchHex: JsonValue; }` | yes | - |
| `item.variantAttributes.optionValue.code` | `string` | yes | - |
| `item.variantAttributes.optionValue.id` | `string` | yes | - |
| `item.variantAttributes.optionValue.label` | `string` | yes | - |
| `item.variantAttributes.optionValue.swatchHex` | `JsonValue` | yes | - |
| `item.variantAttributes.} & { id` | `string` | yes | - |
| `item.variantAttributes.organizationId` | `string` | yes | - |
| `item.variantAttributes.variantItemId` | `string` | yes | - |
| `item.variantAttributes.optionId` | `string` | yes | - |
| `item.variantAttributes.optionValueId` | `string` | yes | - |
| `item.variantAttributes.createdAt` | `string` | yes | - |
| `item.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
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
const result = await sdk.engineering.getEffectiveItemEngineering("itemId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/items/{itemId}/effective-engineering" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/items/:itemId/explode

### Explode Item Engineering

- SDK Method: `sdk.engineering.explodeItemEngineering`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `quantity` | `number` | no | - |
| `locationId` | `string` | no | - |
| `bomId` | `string` | no | - |
| `routingId` | `string` | no | - |
| `addonSelections` | `({ addonOptionId?: string; addonGroupId?: string; groupCode?: string; optionCode?: string; quantity?: number; customNote?: null \| string;...` | no | - |
| `addonSelections.addonOptionId` | `string` | no | - |
| `addonSelections.addonGroupId` | `string` | no | - |
| `addonSelections.groupCode` | `string` | no | - |
| `addonSelections.optionCode` | `string` | no | - |
| `addonSelections.quantity` | `number` | no | - |
| `addonSelections.customNote` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `targetItem` | `{ id: string; name: string; parentItemId: null \| string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVI...` | yes | - |
| `targetItem.id` | `string` | yes | - |
| `targetItem.name` | `string` | yes | - |
| `targetItem.parentItemId` | `string` | yes | nullable |
| `targetItem.sku` | `string` | yes | - |
| `targetItem.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `targetItem.unitOfMeasure` | `string` | yes | - |
| `targetItem.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `bomInheritedFromTemplate` | `boolean` | yes | - |
| `routingInheritedFromTemplate` | `boolean` | yes | - |
| `bom` | `{ id: string; code: string; name: string; version: number; yieldQty: number; item: { costPriceCents: number; id: string; name: string; sk...` | yes | - |
| `bom.id` | `string` | yes | - |
| `bom.code` | `string` | yes | - |
| `bom.name` | `string` | yes | - |
| `bom.version` | `number` | yes | - |
| `bom.yieldQty` | `number` | yes | - |
| `bom.item` | `{ costPriceCents: number; id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; ...` | yes | - |
| `bom.item.costPriceCents` | `number` | yes | - |
| `bom.item.id` | `string` | yes | - |
| `bom.item.name` | `string` | yes | - |
| `bom.item.sku` | `string` | yes | - |
| `bom.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `bom.item.unitOfMeasure` | `string` | yes | - |
| `targetOutputQty` | `number` | yes | - |
| `requirements` | `({ level: number; bomId: string; bomCode: string; bomLineId: string; componentItemId: string; sku: string; name: string; itemType: "CONSU...` | yes | - |
| `requirements.level` | `number` | yes | - |
| `requirements.bomId` | `string` | yes | - |
| `requirements.bomCode` | `string` | yes | - |
| `requirements.bomLineId` | `string` | yes | - |
| `requirements.componentItemId` | `string` | yes | - |
| `requirements.sku` | `string` | yes | - |
| `requirements.name` | `string` | yes | - |
| `requirements.itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `requirements.unitOfMeasure` | `string` | yes | - |
| `requirements.packId` | `string` | yes | nullable |
| `requirements.unitsPerPack` | `number` | yes | - |
| `requirements.netRequiredBaseQty` | `number` | yes | - |
| `requirements.scrapAllowanceBaseQty` | `number` | yes | - |
| `requirements.grossRequiredBaseQty` | `number` | yes | - |
| `requirements.issueMethod` | `"BACKFLUSH" \| "MANUAL"` | yes | enum: BACKFLUSH, MANUAL |
| `requirements.subAssemblyStrategy` | `"ALWAYS_EXPLODE" \| "CONSUME_STOCK_ONLY" \| "CONSUME_STOCK_OR_EXPLODE" \| "MAKE_TO_STOCK"` | yes | enum: ALWAYS_EXPLODE, CONSUME_STOCK_ONLY, CONSUME_STOCK_OR_EXPLODE, MAKE_TO_STOCK |
| `requirements.operationSequence` | `number` | yes | nullable |
| `requirements.standardUnitCostCents` | `number` | yes | - |
| `requirements.standardTotalCostCents` | `number` | yes | - |
| `requirements.explodedSubAssembly` | `boolean` | yes | - |
| `requirements.parentItemId` | `string` | yes | - |
| `subAssemblies` | `({ level: number; itemId: string; sku: string; name: string; bomId: string; bomCode: string; bomVersion: number; requiredBaseQty: number;...` | yes | - |
| `subAssemblies.level` | `number` | yes | - |
| `subAssemblies.itemId` | `string` | yes | - |
| `subAssemblies.sku` | `string` | yes | - |
| `subAssemblies.name` | `string` | yes | - |
| `subAssemblies.bomId` | `string` | yes | - |
| `subAssemblies.bomCode` | `string` | yes | - |
| `subAssemblies.bomVersion` | `number` | yes | - |
| `subAssemblies.requiredBaseQty` | `number` | yes | - |
| `subAssemblies.strategy` | `"ALWAYS_EXPLODE" \| "CONSUME_STOCK_ONLY" \| "CONSUME_STOCK_OR_EXPLODE" \| "MAKE_TO_STOCK"` | yes | enum: ALWAYS_EXPLODE, CONSUME_STOCK_ONLY, CONSUME_STOCK_OR_EXPLODE, MAKE_TO_STOCK |
| `subAssemblies.onHandAvailableQty` | `number` | yes | - |
| `subAssemblies.explodeQty` | `number` | yes | - |
| `addonRequirements` | `({ componentItemId: string; sku: string; name: string; componentPackId: null \| string; netRequiredBaseQty: number; scrapAllowanceQty: num...` | yes | - |
| `addonRequirements.componentItemId` | `string` | yes | - |
| `addonRequirements.sku` | `string` | yes | - |
| `addonRequirements.name` | `string` | yes | - |
| `addonRequirements.componentPackId` | `string` | yes | nullable |
| `addonRequirements.netRequiredBaseQty` | `number` | yes | - |
| `addonRequirements.scrapAllowanceQty` | `number` | yes | - |
| `addonRequirements.grossRequiredBaseQty` | `number` | yes | - |
| `addonRequirements.operationSequence` | `number` | yes | nullable |
| `addonRequirements.sourceOptionCodes` | `string[]` | yes | - |
| `addonRequirements.standardUnitCostCents` | `number` | yes | - |
| `addonRequirements.standardTotalCostCents` | `number` | yes | - |
| `selectedAddons` | `({ addonGroupId: string; addonOptionId: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: n...` | yes | - |
| `selectedAddons.addonGroupId` | `string` | yes | - |
| `selectedAddons.addonOptionId` | `string` | yes | - |
| `selectedAddons.groupCode` | `string` | yes | - |
| `selectedAddons.groupName` | `string` | yes | - |
| `selectedAddons.optionCode` | `string` | yes | - |
| `selectedAddons.optionName` | `string` | yes | - |
| `selectedAddons.quantity` | `number` | yes | - |
| `selectedAddons.freeQuantity` | `number` | yes | - |
| `selectedAddons.billableQuantity` | `number` | yes | - |
| `selectedAddons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `selectedAddons.optionPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.unitPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.totalPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.componentItemId` | `string` | yes | nullable |
| `selectedAddons.componentItemSku` | `string` | yes | nullable |
| `selectedAddons.componentItemName` | `string` | yes | nullable |
| `selectedAddons.componentPackId` | `string` | yes | nullable |
| `selectedAddons.componentBaseQtyPerUnit` | `number` | yes | - |
| `selectedAddons.totalComponentBaseQty` | `number` | yes | - |
| `selectedAddons.scrapBps` | `number` | yes | - |
| `selectedAddons.scrapAllowanceQty` | `number` | yes | - |
| `selectedAddons.totalRequiredBaseQty` | `number` | yes | - |
| `selectedAddons.operationSequence` | `number` | yes | nullable |
| `selectedAddons.productionInstructions` | `string` | yes | nullable |
| `addonProductionInstructions` | `string` | yes | nullable |
| `addonsPriceDeltaCents` | `number` | yes | - |
| `routing` | `{ id: string; code: string; name: string; version: number; }` | yes | nullable |
| `routing.id` | `string` | yes | - |
| `routing.code` | `string` | yes | - |
| `routing.name` | `string` | yes | - |
| `routing.version` | `number` | yes | - |
| `standardCostEstimate` | `{ bomMaterialCostCents: number; addonMaterialCostCents: number; materialCostCents: number; laborCostCents: number; machineCostCents: numb...` | yes | - |
| `standardCostEstimate.bomMaterialCostCents` | `number` | yes | - |
| `standardCostEstimate.addonMaterialCostCents` | `number` | yes | - |
| `standardCostEstimate.materialCostCents` | `number` | yes | - |
| `standardCostEstimate.laborCostCents` | `number` | yes | - |
| `standardCostEstimate.machineCostCents` | `number` | yes | - |
| `standardCostEstimate.overheadCostCents` | `number` | yes | - |
| `standardCostEstimate.totalCostCents` | `number` | yes | - |
| `standardCostEstimate.unitCostCents` | `number` | yes | - |
| `} \| { targetItem` | `{ id: string; name: string; parentItemId: null \| string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVI...` | yes | - |
| `} \| { targetItem.id` | `string` | yes | - |
| `} \| { targetItem.name` | `string` | yes | - |
| `} \| { targetItem.parentItemId` | `string` | yes | nullable |
| `} \| { targetItem.sku` | `string` | yes | - |
| `} \| { targetItem.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `} \| { targetItem.unitOfMeasure` | `string` | yes | - |
| `} \| { targetItem.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `bom` | `null` | yes | nullable |
| `bomInheritedFromTemplate` | `boolean` | yes | - |
| `targetOutputQty` | `number` | yes | - |
| `requirements` | `never[]` | yes | - |
| `subAssemblies` | `never[]` | yes | - |
| `addonRequirements` | `({ componentItemId: string; sku: string; name: string; componentPackId: null \| string; netRequiredBaseQty: number; scrapAllowanceQty: num...` | yes | - |
| `addonRequirements.componentItemId` | `string` | yes | - |
| `addonRequirements.sku` | `string` | yes | - |
| `addonRequirements.name` | `string` | yes | - |
| `addonRequirements.componentPackId` | `string` | yes | nullable |
| `addonRequirements.netRequiredBaseQty` | `number` | yes | - |
| `addonRequirements.scrapAllowanceQty` | `number` | yes | - |
| `addonRequirements.grossRequiredBaseQty` | `number` | yes | - |
| `addonRequirements.operationSequence` | `number` | yes | nullable |
| `addonRequirements.sourceOptionCodes` | `string[]` | yes | - |
| `addonRequirements.standardUnitCostCents` | `number` | yes | - |
| `addonRequirements.standardTotalCostCents` | `number` | yes | - |
| `selectedAddons` | `({ addonGroupId: string; addonOptionId: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: n...` | yes | - |
| `selectedAddons.addonGroupId` | `string` | yes | - |
| `selectedAddons.addonOptionId` | `string` | yes | - |
| `selectedAddons.groupCode` | `string` | yes | - |
| `selectedAddons.groupName` | `string` | yes | - |
| `selectedAddons.optionCode` | `string` | yes | - |
| `selectedAddons.optionName` | `string` | yes | - |
| `selectedAddons.quantity` | `number` | yes | - |
| `selectedAddons.freeQuantity` | `number` | yes | - |
| `selectedAddons.billableQuantity` | `number` | yes | - |
| `selectedAddons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `selectedAddons.optionPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.unitPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.totalPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.componentItemId` | `string` | yes | nullable |
| `selectedAddons.componentItemSku` | `string` | yes | nullable |
| `selectedAddons.componentItemName` | `string` | yes | nullable |
| `selectedAddons.componentPackId` | `string` | yes | nullable |
| `selectedAddons.componentBaseQtyPerUnit` | `number` | yes | - |
| `selectedAddons.totalComponentBaseQty` | `number` | yes | - |
| `selectedAddons.scrapBps` | `number` | yes | - |
| `selectedAddons.scrapAllowanceQty` | `number` | yes | - |
| `selectedAddons.totalRequiredBaseQty` | `number` | yes | - |
| `selectedAddons.operationSequence` | `number` | yes | nullable |
| `selectedAddons.productionInstructions` | `string` | yes | nullable |
| `addonProductionInstructions` | `string` | yes | nullable |
| `addonsPriceDeltaCents` | `number` | yes | - |
| `routing` | `{ id: string; code: string; name: string; version: number; }` | yes | nullable |
| `routing.id` | `string` | yes | - |
| `routing.code` | `string` | yes | - |
| `routing.name` | `string` | yes | - |
| `routing.version` | `number` | yes | - |
| `routingInheritedFromTemplate` | `boolean` | yes | - |
| `standardCostEstimate` | `{ bomMaterialCostCents: number; addonMaterialCostCents: number; materialCostCents: number; laborCostCents: number; machineCostCents: numb...` | yes | - |
| `standardCostEstimate.bomMaterialCostCents` | `number` | yes | - |
| `standardCostEstimate.addonMaterialCostCents` | `number` | yes | - |
| `standardCostEstimate.materialCostCents` | `number` | yes | - |
| `standardCostEstimate.laborCostCents` | `number` | yes | - |
| `standardCostEstimate.machineCostCents` | `number` | yes | - |
| `standardCostEstimate.overheadCostCents` | `number` | yes | - |
| `standardCostEstimate.totalCostCents` | `number` | yes | - |
| `standardCostEstimate.unitCostCents` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.explodeItemEngineering("itemId", {
  "quantity": 10,
  "locationId": "location_01J9XYZ",
  "bomId": "bom_01J9XYZ",
  "routingId": "routing_01J9XYZ",
  "addonSelections": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/items/{itemId}/explode" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "quantity": 10,
  "locationId": "location_01J9XYZ",
  "bomId": "bom_01J9XYZ",
  "routingId": "routing_01J9XYZ",
  "addonSelections": "string"
}'
```

## POST /api/v1/production/boms/:bomId/explode

### Explode Bom Post

- SDK Method: `sdk.engineering.explodeBomPost`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `bomId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `quantity` | `number` | no | - |
| `locationId` | `string` | no | - |
| `routingId` | `string` | no | - |
| `addonSelections` | `({ addonOptionId?: string; addonGroupId?: string; groupCode?: string; optionCode?: string; quantity?: number; customNote?: null \| string;...` | no | - |
| `addonSelections.addonOptionId` | `string` | no | - |
| `addonSelections.addonGroupId` | `string` | no | - |
| `addonSelections.groupCode` | `string` | no | - |
| `addonSelections.optionCode` | `string` | no | - |
| `addonSelections.quantity` | `number` | no | - |
| `addonSelections.customNote` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `bom` | `{ id: string; code: string; name: string; version: number; yieldQty: number; item: { costPriceCents: number; id: string; name: string; sk...` | yes | - |
| `bom.id` | `string` | yes | - |
| `bom.code` | `string` | yes | - |
| `bom.name` | `string` | yes | - |
| `bom.version` | `number` | yes | - |
| `bom.yieldQty` | `number` | yes | - |
| `bom.item` | `{ costPriceCents: number; id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; ...` | yes | - |
| `bom.item.costPriceCents` | `number` | yes | - |
| `bom.item.id` | `string` | yes | - |
| `bom.item.name` | `string` | yes | - |
| `bom.item.sku` | `string` | yes | - |
| `bom.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `bom.item.unitOfMeasure` | `string` | yes | - |
| `targetOutputQty` | `number` | yes | - |
| `requirements` | `({ level: number; bomId: string; bomCode: string; bomLineId: string; componentItemId: string; sku: string; name: string; itemType: "CONSU...` | yes | - |
| `requirements.level` | `number` | yes | - |
| `requirements.bomId` | `string` | yes | - |
| `requirements.bomCode` | `string` | yes | - |
| `requirements.bomLineId` | `string` | yes | - |
| `requirements.componentItemId` | `string` | yes | - |
| `requirements.sku` | `string` | yes | - |
| `requirements.name` | `string` | yes | - |
| `requirements.itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `requirements.unitOfMeasure` | `string` | yes | - |
| `requirements.packId` | `string` | yes | nullable |
| `requirements.unitsPerPack` | `number` | yes | - |
| `requirements.netRequiredBaseQty` | `number` | yes | - |
| `requirements.scrapAllowanceBaseQty` | `number` | yes | - |
| `requirements.grossRequiredBaseQty` | `number` | yes | - |
| `requirements.issueMethod` | `"BACKFLUSH" \| "MANUAL"` | yes | enum: BACKFLUSH, MANUAL |
| `requirements.subAssemblyStrategy` | `"ALWAYS_EXPLODE" \| "CONSUME_STOCK_ONLY" \| "CONSUME_STOCK_OR_EXPLODE" \| "MAKE_TO_STOCK"` | yes | enum: ALWAYS_EXPLODE, CONSUME_STOCK_ONLY, CONSUME_STOCK_OR_EXPLODE, MAKE_TO_STOCK |
| `requirements.operationSequence` | `number` | yes | nullable |
| `requirements.standardUnitCostCents` | `number` | yes | - |
| `requirements.standardTotalCostCents` | `number` | yes | - |
| `requirements.explodedSubAssembly` | `boolean` | yes | - |
| `requirements.parentItemId` | `string` | yes | - |
| `subAssemblies` | `({ level: number; itemId: string; sku: string; name: string; bomId: string; bomCode: string; bomVersion: number; requiredBaseQty: number;...` | yes | - |
| `subAssemblies.level` | `number` | yes | - |
| `subAssemblies.itemId` | `string` | yes | - |
| `subAssemblies.sku` | `string` | yes | - |
| `subAssemblies.name` | `string` | yes | - |
| `subAssemblies.bomId` | `string` | yes | - |
| `subAssemblies.bomCode` | `string` | yes | - |
| `subAssemblies.bomVersion` | `number` | yes | - |
| `subAssemblies.requiredBaseQty` | `number` | yes | - |
| `subAssemblies.strategy` | `"ALWAYS_EXPLODE" \| "CONSUME_STOCK_ONLY" \| "CONSUME_STOCK_OR_EXPLODE" \| "MAKE_TO_STOCK"` | yes | enum: ALWAYS_EXPLODE, CONSUME_STOCK_ONLY, CONSUME_STOCK_OR_EXPLODE, MAKE_TO_STOCK |
| `subAssemblies.onHandAvailableQty` | `number` | yes | - |
| `subAssemblies.explodeQty` | `number` | yes | - |
| `addonRequirements` | `({ componentItemId: string; sku: string; name: string; componentPackId: null \| string; netRequiredBaseQty: number; scrapAllowanceQty: num...` | yes | - |
| `addonRequirements.componentItemId` | `string` | yes | - |
| `addonRequirements.sku` | `string` | yes | - |
| `addonRequirements.name` | `string` | yes | - |
| `addonRequirements.componentPackId` | `string` | yes | nullable |
| `addonRequirements.netRequiredBaseQty` | `number` | yes | - |
| `addonRequirements.scrapAllowanceQty` | `number` | yes | - |
| `addonRequirements.grossRequiredBaseQty` | `number` | yes | - |
| `addonRequirements.operationSequence` | `number` | yes | nullable |
| `addonRequirements.sourceOptionCodes` | `string[]` | yes | - |
| `addonRequirements.standardUnitCostCents` | `number` | yes | - |
| `addonRequirements.standardTotalCostCents` | `number` | yes | - |
| `selectedAddons` | `({ addonGroupId: string; addonOptionId: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: n...` | yes | - |
| `selectedAddons.addonGroupId` | `string` | yes | - |
| `selectedAddons.addonOptionId` | `string` | yes | - |
| `selectedAddons.groupCode` | `string` | yes | - |
| `selectedAddons.groupName` | `string` | yes | - |
| `selectedAddons.optionCode` | `string` | yes | - |
| `selectedAddons.optionName` | `string` | yes | - |
| `selectedAddons.quantity` | `number` | yes | - |
| `selectedAddons.freeQuantity` | `number` | yes | - |
| `selectedAddons.billableQuantity` | `number` | yes | - |
| `selectedAddons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `selectedAddons.optionPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.unitPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.totalPriceDeltaCents` | `number` | yes | - |
| `selectedAddons.componentItemId` | `string` | yes | nullable |
| `selectedAddons.componentItemSku` | `string` | yes | nullable |
| `selectedAddons.componentItemName` | `string` | yes | nullable |
| `selectedAddons.componentPackId` | `string` | yes | nullable |
| `selectedAddons.componentBaseQtyPerUnit` | `number` | yes | - |
| `selectedAddons.totalComponentBaseQty` | `number` | yes | - |
| `selectedAddons.scrapBps` | `number` | yes | - |
| `selectedAddons.scrapAllowanceQty` | `number` | yes | - |
| `selectedAddons.totalRequiredBaseQty` | `number` | yes | - |
| `selectedAddons.operationSequence` | `number` | yes | nullable |
| `selectedAddons.productionInstructions` | `string` | yes | nullable |
| `addonProductionInstructions` | `string` | yes | nullable |
| `addonsPriceDeltaCents` | `number` | yes | - |
| `routing` | `{ id: string; code: string; name: string; version: number; }` | yes | nullable |
| `routing.id` | `string` | yes | - |
| `routing.code` | `string` | yes | - |
| `routing.name` | `string` | yes | - |
| `routing.version` | `number` | yes | - |
| `routingInheritedFromTemplate` | `boolean` | yes | - |
| `standardCostEstimate` | `{ bomMaterialCostCents: number; addonMaterialCostCents: number; materialCostCents: number; laborCostCents: number; machineCostCents: numb...` | yes | - |
| `standardCostEstimate.bomMaterialCostCents` | `number` | yes | - |
| `standardCostEstimate.addonMaterialCostCents` | `number` | yes | - |
| `standardCostEstimate.materialCostCents` | `number` | yes | - |
| `standardCostEstimate.laborCostCents` | `number` | yes | - |
| `standardCostEstimate.machineCostCents` | `number` | yes | - |
| `standardCostEstimate.overheadCostCents` | `number` | yes | - |
| `standardCostEstimate.totalCostCents` | `number` | yes | - |
| `standardCostEstimate.unitCostCents` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.explodeBomPost("bomId", {
  "quantity": 10,
  "locationId": "location_01J9XYZ",
  "routingId": "routing_01J9XYZ",
  "addonSelections": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/boms/{bomId}/explode" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "quantity": 10,
  "locationId": "location_01J9XYZ",
  "routingId": "routing_01J9XYZ",
  "addonSelections": "string"
}'
```

## POST /api/v1/production/routings

### Create Routing

- SDK Method: `sdk.engineering.createRouting`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `itemId` | `string` | no | nullable |
| `version` | `number` | no | - |
| `isDefault` | `boolean` | no | - |
| `effectiveFrom` | `string` | no | nullable |
| `effectiveTo` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `activate` | `boolean` | no | - |
| `operations` | `({ sequence: number; operationCode: string; name: string; workCenterId: string; setupMinutes?: number; runMinutesPerUnit?: number; requir...` | yes | - |
| `operations.sequence` | `number` | yes | - |
| `operations.operationCode` | `string` | yes | - |
| `operations.name` | `string` | yes | - |
| `operations.workCenterId` | `string` | yes | - |
| `operations.setupMinutes` | `number` | no | - |
| `operations.runMinutesPerUnit` | `number` | no | - |
| `operations.requiresQcGate` | `boolean` | no | - |
| `operations.qcChecklistTemplate` | `Record<string, unknown>[] \| Record<string, unknown>` | no | nullable |
| `operations.instructions` | `string` | no | nullable |

#### Response Type

```ts
({ item: null | { id: string; name: string; sku: string; }; operations: ({ workCenter: { code: string; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; id: string; locationId: string; name: string; overheadRateCents: number; overheadType: JsonValue; status: JsonValue; }; } & ({ id: string; organizationId: string; routingId: string; workCenterId: string; sequence: number; operationCode: string; name: string; setupMinutes: number; runMinutesPerUnit: number; requiresQcGate: boolean; qcChecklistTemplate: JsonValue; instructions: null | string; createdA...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.createRouting({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "version": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/routings" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "version": 1
}'
```

## GET /api/v1/production/routings

### List Routings

- SDK Method: `sdk.engineering.listRoutings`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | no | - |
| `status` | `"ACTIVE" \| "DRAFT" \| "OBSOLETE"` | no | enum: ACTIVE, DRAFT, OBSOLETE |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ _count: { operations: number; productionBatches: number; }; item: null \| { id: string; name: string; sku: string; }; }) & ({ id: stri...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.listRoutings({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/routings" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/routings/:routingId

### Get Routing

- SDK Method: `sdk.engineering.getRouting`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `routingId` | `string` |

#### Response Type

```ts
({ item: null | { id: string; name: string; sku: string; }; operations: ({ workCenter: { code: string; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; id: string; locationId: string; name: string; overheadRateCents: number; overheadType: JsonValue; status: JsonValue; }; } & ({ id: string; organizationId: string; routingId: string; workCenterId: string; sequence: number; operationCode: string; name: string; setupMinutes: number; runMinutesPerUnit: number; requiresQcGate: boolean; qcChecklistTemplate: JsonValue; instructions: null | string; createdA...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.getRouting("routingId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/routings/{routingId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/production/routings/:routingId

### Update Routing

- SDK Method: `sdk.engineering.updateRouting`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `routingId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `itemId` | `string` | no | nullable |
| `isDefault` | `boolean` | no | - |
| `effectiveFrom` | `string` | no | nullable |
| `effectiveTo` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `operations` | `({ sequence: number; operationCode: string; name: string; workCenterId: string; setupMinutes?: number; runMinutesPerUnit?: number; requir...` | no | - |
| `operations.sequence` | `number` | yes | - |
| `operations.operationCode` | `string` | yes | - |
| `operations.name` | `string` | yes | - |
| `operations.workCenterId` | `string` | yes | - |
| `operations.setupMinutes` | `number` | no | - |
| `operations.runMinutesPerUnit` | `number` | no | - |
| `operations.requiresQcGate` | `boolean` | no | - |
| `operations.qcChecklistTemplate` | `Record<JsonValue, JsonValue>[] \| Record<string, unknown>` | no | nullable |
| `operations.instructions` | `string` | no | nullable |

#### Response Type

```ts
({ item: null | { id: string; name: string; sku: string; }; operations: ({ workCenter: { code: string; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; id: string; locationId: string; name: string; overheadRateCents: number; overheadType: JsonValue; status: JsonValue; }; } & ({ id: string; organizationId: string; routingId: string; workCenterId: string; sequence: number; operationCode: string; name: string; setupMinutes: number; runMinutesPerUnit: number; requiresQcGate: boolean; qcChecklistTemplate: JsonValue; instructions: null | string; createdA...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.updateRouting("routingId", {
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "isDefault": true,
  "effectiveFrom": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/production/routings/{routingId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "isDefault": true,
  "effectiveFrom": "string"
}'
```

## POST /api/v1/production/routings/:routingId/activate

### Activate Routing

- SDK Method: `sdk.engineering.activateRouting`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `routingId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `makeDefault` | `boolean` | no | - |

#### Response Type

```ts
({ item: null | { id: string; name: string; sku: string; }; operations: ({ workCenter: { code: string; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; id: string; locationId: string; name: string; overheadRateCents: number; overheadType: JsonValue; status: JsonValue; }; } & ({ id: string; organizationId: string; routingId: string; workCenterId: string; sequence: number; operationCode: string; name: string; setupMinutes: number; runMinutesPerUnit: number; requiresQcGate: boolean; qcChecklistTemplate: JsonValue; instructions: null | string; createdA...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.activateRouting("routingId", {
  "makeDefault": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/routings/{routingId}/activate" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "makeDefault": true
}'
```

## POST /api/v1/production/workflow-profiles

### Create Workflow Profile

- SDK Method: `sdk.engineering.createWorkflowProfile`
- Auth Mode: `organization`
- Required Permissions: `production:[create]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `itemId` | `string` | no | nullable |
| `version` | `number` | no | - |
| `isActive` | `boolean` | no | - |
| `isDefault` | `boolean` | no | - |
| `priority` | `number` | no | - |
| `matchCriteria` | `Record<string, unknown>` | no | nullable |
| `standardRoutingId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `operations` | `({ sequence: number; operationCode: string; name: string; workCenterId: string; setupMinutes?: number; runMinutesPerUnit?: number; requir...` | yes | - |
| `operations.sequence` | `number` | yes | - |
| `operations.operationCode` | `string` | yes | - |
| `operations.name` | `string` | yes | - |
| `operations.workCenterId` | `string` | yes | - |
| `operations.setupMinutes` | `number` | no | - |
| `operations.runMinutesPerUnit` | `number` | no | - |
| `operations.requiresQcGate` | `boolean` | no | - |
| `operations.qcChecklistTemplate` | `({ id: string; code: string; label: string; description?: JsonValue; itemType: JsonValue; required?: JsonValue \| boolean; unit?: JsonValu...` | no | nullable |
| `operations.instructions` | `string` | no | nullable |

#### Response Type

```ts
({ item: null | { id: string; name: string; sku: string; }; operations: ({ workCenter: { code: string; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; id: string; locationId: string; name: string; overheadRateCents: number; overheadType: JsonValue; status: JsonValue; }; } & ({ id: string; organizationId: string; profileId: string; workCenterId: string; sequence: number; operationCode: string; name: string; setupMinutes: number; runMinutesPerUnit: number; requiresQcGate: boolean; qcChecklistTemplate: JsonValue; instructions: null | string; createdA...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.createWorkflowProfile({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "version": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/workflow-profiles" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "version": 1
}'
```

## GET /api/v1/production/workflow-profiles

### List Workflow Profiles

- SDK Method: `sdk.engineering.listWorkflowProfiles`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | no | - |
| `isActive` | `"false" \| "true"` | no | enum: false, true |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ item: null \| { id: string; name: string; sku: string; }; operations: ({ workCenter: JsonValue; } & { id: JsonValue; organizationId: J...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.listWorkflowProfiles({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/workflow-profiles" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/production/workflow-profiles/:profileId

### Get Workflow Profile

- SDK Method: `sdk.engineering.getWorkflowProfile`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `profileId` | `string` |

#### Response Type

```ts
({ item: null | { id: string; name: string; sku: string; }; operations: ({ workCenter: { code: string; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; id: string; locationId: string; name: string; overheadRateCents: number; overheadType: JsonValue; status: JsonValue; }; } & ({ id: string; organizationId: string; profileId: string; workCenterId: string; sequence: number; operationCode: string; name: string; setupMinutes: number; runMinutesPerUnit: number; requiresQcGate: boolean; qcChecklistTemplate: JsonValue; instructions: null | string; createdA...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.getWorkflowProfile("profileId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/production/workflow-profiles/{profileId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/production/workflow-profiles/:profileId

### Update Workflow Profile

- SDK Method: `sdk.engineering.updateWorkflowProfile`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `profileId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `itemId` | `string` | no | nullable |
| `version` | `number` | no | - |
| `isActive` | `boolean` | no | - |
| `isDefault` | `boolean` | no | - |
| `priority` | `number` | no | - |
| `matchCriteria` | `Record<string, unknown>` | no | nullable |
| `standardRoutingId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `operations` | `({ sequence: number; operationCode: string; name: string; workCenterId: string; setupMinutes?: number; runMinutesPerUnit?: number; requir...` | no | - |
| `operations.sequence` | `number` | yes | - |
| `operations.operationCode` | `string` | yes | - |
| `operations.name` | `string` | yes | - |
| `operations.workCenterId` | `string` | yes | - |
| `operations.setupMinutes` | `number` | no | - |
| `operations.runMinutesPerUnit` | `number` | no | - |
| `operations.requiresQcGate` | `boolean` | no | - |
| `operations.qcChecklistTemplate` | `{ id: JsonValue; code: JsonValue; label: JsonValue; description?: JsonValue; itemType: JsonValue; required?: JsonValue; unit?: JsonValue;...` | no | nullable |
| `operations.qcChecklistTemplate.id` | `JsonValue` | yes | - |
| `operations.qcChecklistTemplate.code` | `JsonValue` | yes | - |
| `operations.qcChecklistTemplate.label` | `JsonValue` | yes | - |
| `operations.qcChecklistTemplate.description` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.itemType` | `JsonValue` | yes | - |
| `operations.qcChecklistTemplate.required` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.unit` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.targetValue` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.minValue` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.maxValue` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.requiredRole` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.passCriteria` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.}[] \| Record<string, unknown> \| { title` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.description` | `JsonValue` | no | - |
| `operations.qcChecklistTemplate.items` | `JsonValue[]` | yes | - |
| `operations.instructions` | `string` | no | nullable |

#### Response Type

```ts
({ item: null | { id: string; name: string; sku: string; }; operations: ({ workCenter: { code: string; dailyCapacityMinutes: number; hourlyLaborRateCents: number; hourlyMachineRateCents: number; id: string; locationId: string; name: string; overheadRateCents: number; overheadType: JsonValue; status: JsonValue; }; } & ({ id: string; organizationId: string; profileId: string; workCenterId: string; sequence: number; operationCode: string; name: string; setupMinutes: number; runMinutesPerUnit: number; requiresQcGate: boolean; qcChecklistTemplate: JsonValue; instructions: null | string; createdA...
```

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.updateWorkflowProfile("profileId", {
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "version": 1,
  "isActive": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/production/workflow-profiles/{profileId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "itemId": "item_01J9XYZ",
  "version": 1,
  "isActive": true
}'
```

## DELETE /api/v1/production/workflow-profiles/:profileId

### Delete Workflow Profile

- SDK Method: `sdk.engineering.deleteWorkflowProfile`
- Auth Mode: `organization`
- Required Permissions: `production:[update]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `profileId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `deactivated` | `boolean` | yes | - |
| `profile` | `({ item: null \| { id: string; name: string; sku: string; }; operations: ({ workCenter: JsonValue; } & { id: JsonValue; organizationId: Js...` | yes | - |
| `id` | `undefined` | no | - |
| `} \| { profile` | `undefined` | no | - |
| `deleted` | `boolean` | yes | - |
| `deactivated` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.deleteWorkflowProfile("profileId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/production/workflow-profiles/{profileId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/production/workflow-profiles/match

### Match Workflow Profile

- SDK Method: `sdk.engineering.matchWorkflowProfile`
- Auth Mode: `organization`
- Required Permissions: `production:[read]`
- Billing Feature: `production`
- Controller: `ProductionEngineeringController` (`apps/api/src/production/engineering.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `customizationSpecs` | `Record<string, unknown>` | no | - |
| `options` | `Record<string, unknown>` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `matched` | `boolean` | yes | - |
| `matchType` | `"RULE_MATCH"` | yes | - |
| `profile` | `({ item: null \| { id: string; name: string; sku: string; }; operations: ({ workCenter: JsonValue; } & { id: JsonValue; organizationId: Js...` | yes | - |
| `} \| { matched` | `boolean` | yes | - |
| `matchType` | `"ITEM_DEFAULT"` | yes | - |
| `profile` | `({ item: null \| { id: string; name: string; sku: string; }; operations: ({ workCenter: JsonValue; } & { id: JsonValue; organizationId: Js...` | yes | - |
| `} \| { matched` | `boolean` | yes | - |
| `matchType` | `"GLOBAL_DEFAULT"` | yes | - |
| `profile` | `({ item: null \| { id: string; name: string; sku: string; }; operations: ({ workCenter: JsonValue; } & { id: JsonValue; organizationId: Js...` | yes | - |
| `} \| { matched` | `boolean` | yes | - |
| `matchType` | `"NONE"` | yes | - |
| `profile` | `null` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.engineering.matchWorkflowProfile({
  "itemId": "item_01J9XYZ",
  "customizationSpecs": {},
  "options": {}
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/production/workflow-profiles/match" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "customizationSpecs": {},
  "options": {}
}'
```
