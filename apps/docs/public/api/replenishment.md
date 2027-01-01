# Replenishment API Reference

> Scace REST API namespace `sdk.replenishment` (API Reference) — 21 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.replenishment`
- HTML URL: https://docs.scace.io/api/replenishment
- Markdown URL: https://docs.scace.io/api/replenishment.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/inventory/low-stock/policy` | `sdk.replenishment.getPolicy` | organization |
| PUT | `/api/v1/inventory/low-stock/policy` | `sdk.replenishment.updatePolicy` | organization |
| PATCH | `/api/v1/inventory/low-stock/overrides` | `sdk.replenishment.upsertOverride` | organization |
| GET | `/api/v1/inventory/low-stock/thresholds` | `sdk.replenishment.listThresholds` | organization |
| GET | `/api/v1/inventory/low-stock/summary` | `sdk.replenishment.getSummary` | organization |
| POST | `/api/v1/inventory/low-stock/scan` | `sdk.replenishment.runScan` | organization |
| GET | `/api/v1/inventory/low-stock/alerts` | `sdk.replenishment.listAlerts` | organization |
| POST | `/api/v1/inventory/low-stock/alerts/:alertId/acknowledge` | `sdk.replenishment.acknowledgeAlert` | organization |
| POST | `/api/v1/inventory/low-stock/alerts/:alertId/resolve` | `sdk.replenishment.resolveAlert` | organization |
| POST | `/api/v1/inventory/low-stock/alerts/:alertId/dismiss` | `sdk.replenishment.dismissAlert` | organization |
| GET | `/api/v1/inventory/replenishment-drafts` | `sdk.replenishment.listDrafts` | organization |
| POST | `/api/v1/inventory/replenishment-drafts` | `sdk.replenishment.createDraft` | organization |
| GET | `/api/v1/inventory/replenishment-drafts/:draftId` | `sdk.replenishment.getDraft` | organization |
| PATCH | `/api/v1/inventory/replenishment-drafts/:draftId` | `sdk.replenishment.updateDraft` | organization |
| DELETE | `/api/v1/inventory/replenishment-drafts/:draftId` | `sdk.replenishment.deleteDraft` | organization |
| POST | `/api/v1/inventory/replenishment-drafts/:draftId/populate-low-stock` | `sdk.replenishment.populateDraft` | organization |
| POST | `/api/v1/inventory/replenishment-drafts/:draftId/lines` | `sdk.replenishment.addDraftLine` | organization |
| PATCH | `/api/v1/inventory/replenishment-drafts/:draftId/lines/:lineId` | `sdk.replenishment.updateDraftLine` | organization |
| DELETE | `/api/v1/inventory/replenishment-drafts/:draftId/lines/:lineId` | `sdk.replenishment.deleteDraftLine` | organization |
| POST | `/api/v1/inventory/replenishment-drafts/:draftId/preview-pos` | `sdk.replenishment.previewPos` | organization |
| POST | `/api/v1/inventory/replenishment-drafts/:draftId/generate-pos` | `sdk.replenishment.generatePos` | organization |

## GET /api/v1/inventory/low-stock/policy

### Get Policy

- SDK Method: `sdk.replenishment.getPolicy`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `defaultReorderPoint` | `number` | yes | - |
| `defaultTargetStockQty` | `number` | yes | nullable |
| `scanIntervalMinutes` | `number` | yes | - |
| `isScannerActive` | `boolean` | yes | - |
| `lastScannedAt` | `string` | yes | nullable |
| `lastScanSummary` | `JsonValue` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.getPolicy();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/low-stock/policy" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/inventory/low-stock/policy

### Update Policy

- SDK Method: `sdk.replenishment.updatePolicy`
- Auth Mode: `organization`
- Required Permissions: `inventory:[adjust]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `defaultReorderPoint` | `number` | no | - |
| `defaultTargetStockQty` | `number` | no | nullable |
| `scanIntervalMinutes` | `number` | no | - |
| `isScannerActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `defaultReorderPoint` | `number` | yes | - |
| `defaultTargetStockQty` | `number` | yes | nullable |
| `scanIntervalMinutes` | `number` | yes | - |
| `isScannerActive` | `boolean` | yes | - |
| `lastScannedAt` | `string` | yes | nullable |
| `lastScanSummary` | `JsonValue` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.updatePolicy({
  "defaultReorderPoint": 1,
  "defaultTargetStockQty": 10,
  "scanIntervalMinutes": 1,
  "isScannerActive": true
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/inventory/low-stock/policy" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "defaultReorderPoint": 1,
  "defaultTargetStockQty": 10,
  "scanIntervalMinutes": 1,
  "isScannerActive": true
}'
```

## PATCH /api/v1/inventory/low-stock/overrides

### Upsert Override

- SDK Method: `sdk.replenishment.upsertOverride`
- Auth Mode: `organization`
- Required Permissions: `inventory:[adjust]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `reorderPointOverride` | `number` | no | nullable |
| `targetStockQtyOverride` | `number` | no | nullable |
| `lowStockAlertsEnabled` | `boolean` | no | - |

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
| `item` | `{ id: string; name: string; reorderPoint: null \| number; sku: string; targetStockQty: null \| number; trackInventory: boolean; }` | yes | - |
| `item.id` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.reorderPoint` | `number` | yes | nullable |
| `item.sku` | `string` | yes | - |
| `item.targetStockQty` | `number` | yes | nullable |
| `item.trackInventory` | `boolean` | yes | - |
| `location` | `{ code: string; id: string; name: string; }` | yes | - |
| `location.code` | `string` | yes | - |
| `location.id` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `resolved` | `{ onHandQty: number; reservedQty: number; availableQty: number; effectiveThreshold: number; effectiveTargetQty: null \| number; thresholdS...` | yes | - |
| `resolved.onHandQty` | `number` | yes | - |
| `resolved.reservedQty` | `number` | yes | - |
| `resolved.availableQty` | `number` | yes | - |
| `resolved.effectiveThreshold` | `number` | yes | - |
| `resolved.effectiveTargetQty` | `number` | yes | nullable |
| `resolved.thresholdSource` | `"ITEM" \| "LOCATION" \| "ORG_DEFAULT"` | yes | enum: ITEM, LOCATION, ORG_DEFAULT |
| `resolved.alertsEnabled` | `boolean` | yes | - |
| `resolved.isLowStock` | `boolean` | yes | - |
| `resolved.severity` | `"CRITICAL" \| "WARNING"` | yes | nullable; enum: CRITICAL, WARNING |
| `resolved.deficitQty` | `number` | yes | - |
| `resolved.suggestedOrderQty` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.upsertOverride({
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "reorderPointOverride": 1,
  "targetStockQtyOverride": 10,
  "lowStockAlertsEnabled": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/inventory/low-stock/overrides" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "reorderPointOverride": 1,
  "targetStockQtyOverride": 10,
  "lowStockAlertsEnabled": true
}'
```

## GET /api/v1/inventory/low-stock/thresholds

### List Thresholds

- SDK Method: `sdk.replenishment.listThresholds`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `lowStockOnly` | `"false" \| "true"` | no | enum: false, true |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `policy` | `{ id: string; organizationId: string; defaultReorderPoint: number; defaultTargetStockQty: null \| number; scanIntervalMinutes: number; isS...` | yes | - |
| `policy.id` | `string` | yes | - |
| `policy.organizationId` | `string` | yes | - |
| `policy.defaultReorderPoint` | `number` | yes | - |
| `policy.defaultTargetStockQty` | `number` | yes | nullable |
| `policy.scanIntervalMinutes` | `number` | yes | - |
| `policy.isScannerActive` | `boolean` | yes | - |
| `policy.lastScannedAt` | `string` | yes | nullable |
| `policy.lastScanSummary` | `JsonValue` | yes | - |
| `policy.createdAt` | `string` | yes | - |
| `policy.updatedAt` | `string` | yes | - |
| `items` | `({ onHandQty: number; reservedQty: number; availableQty: number; effectiveThreshold: number; effectiveTargetQty: null \| number; threshold...` | yes | - |
| `items.onHandQty` | `number` | yes | - |
| `items.reservedQty` | `number` | yes | - |
| `items.availableQty` | `number` | yes | - |
| `items.effectiveThreshold` | `number` | yes | - |
| `items.effectiveTargetQty` | `number` | yes | nullable |
| `items.thresholdSource` | `"ITEM" \| "LOCATION" \| "ORG_DEFAULT"` | yes | enum: ITEM, LOCATION, ORG_DEFAULT |
| `items.alertsEnabled` | `boolean` | yes | - |
| `items.isLowStock` | `boolean` | yes | - |
| `items.severity` | `"CRITICAL" \| "WARNING"` | yes | nullable; enum: CRITICAL, WARNING |
| `items.deficitQty` | `number` | yes | - |
| `items.suggestedOrderQty` | `number` | yes | - |
| `items.itemId` | `string` | yes | - |
| `items.sku` | `string` | yes | - |
| `items.itemName` | `string` | yes | - |
| `items.itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `items.unitOfMeasure` | `string` | yes | - |
| `items.itemReorderPoint` | `number` | yes | nullable |
| `items.itemTargetStockQty` | `number` | yes | nullable |
| `items.locationId` | `string` | yes | - |
| `items.locationCode` | `string` | yes | - |
| `items.locationName` | `string` | yes | - |
| `items.reorderPointOverride` | `number` | yes | nullable |
| `items.targetStockQtyOverride` | `number` | yes | nullable |
| `items.lowStockAlertsEnabled` | `boolean` | yes | - |
| `items.preferredSupplier` | `{ id: string; code: string; name: string; unitCostCents: number; currency: string; minOrderQty: number; }` | yes | nullable |
| `items.preferredSupplier.id` | `string` | yes | - |
| `items.preferredSupplier.code` | `string` | yes | - |
| `items.preferredSupplier.name` | `string` | yes | - |
| `items.preferredSupplier.unitCostCents` | `number` | yes | - |
| `items.preferredSupplier.currency` | `string` | yes | - |
| `items.preferredSupplier.minOrderQty` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.listThresholds({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/low-stock/thresholds" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/inventory/low-stock/summary

### Get Summary

- SDK Method: `sdk.replenishment.getSummary`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `policy` | `{ id: string; organizationId: string; defaultReorderPoint: number; defaultTargetStockQty: null \| number; scanIntervalMinutes: number; isS...` | yes | - |
| `policy.id` | `string` | yes | - |
| `policy.organizationId` | `string` | yes | - |
| `policy.defaultReorderPoint` | `number` | yes | - |
| `policy.defaultTargetStockQty` | `number` | yes | nullable |
| `policy.scanIntervalMinutes` | `number` | yes | - |
| `policy.isScannerActive` | `boolean` | yes | - |
| `policy.lastScannedAt` | `string` | yes | nullable |
| `policy.lastScanSummary` | `JsonValue` | yes | - |
| `policy.createdAt` | `string` | yes | - |
| `policy.updatedAt` | `string` | yes | - |
| `openAlertCount` | `number` | yes | - |
| `criticalCount` | `number` | yes | - |
| `warningCount` | `number` | yes | - |
| `activeDraftsCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.getSummary({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/low-stock/summary" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/low-stock/scan

### Run Scan

- SDK Method: `sdk.replenishment.runScan`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `trigger` | `"MANUAL" \| "SCHEDULED"` | yes | enum: MANUAL, SCHEDULED |
| `scannedAt` | `string` | yes | - |
| `pairsScanned` | `number` | yes | - |
| `lowStockCount` | `number` | yes | - |
| `criticalCount` | `number` | yes | - |
| `warningCount` | `number` | yes | - |
| `alertsCreated` | `number` | yes | - |
| `alertsUpdated` | `number` | yes | - |
| `alertsAutoResolved` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.runScan();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/low-stock/scan" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/inventory/low-stock/alerts

### List Alerts

- SDK Method: `sdk.replenishment.listAlerts`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | no | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `severity` | `"CRITICAL" \| "WARNING"` | no | enum: CRITICAL, WARNING |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | no | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; itemId: string; locationId: string; severity: "CRITICAL" \| "WARNING"; status: "ACKNOWLEDGED" \| "DI...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.itemId` | `string` | yes | - |
| `items.locationId` | `string` | yes | - |
| `items.severity` | `"CRITICAL" \| "WARNING"` | yes | enum: CRITICAL, WARNING |
| `items.status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | yes | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `items.dedupeKey` | `string` | yes | - |
| `items.onHandQty` | `number` | yes | - |
| `items.reservedQty` | `number` | yes | - |
| `items.availableQty` | `number` | yes | - |
| `items.effectiveThreshold` | `number` | yes | - |
| `items.effectiveTargetQty` | `number` | yes | nullable |
| `items.thresholdSource` | `"ITEM" \| "LOCATION" \| "ORG_DEFAULT"` | yes | enum: ITEM, LOCATION, ORG_DEFAULT |
| `items.suggestedOrderQty` | `number` | yes | - |
| `items.preferredSupplierId` | `string` | yes | nullable |
| `items.acknowledgedAt` | `string` | yes | nullable |
| `items.acknowledgedByUserId` | `string` | yes | nullable |
| `items.resolvedAt` | `string` | yes | nullable |
| `items.resolvedByUserId` | `string` | yes | nullable |
| `items.resolutionNotes` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.preferredSupplier` | `{ code: string; currency: string; id: string; name: string; }` | yes | nullable |
| `items.preferredSupplier.code` | `string` | yes | - |
| `items.preferredSupplier.currency` | `string` | yes | - |
| `items.preferredSupplier.id` | `string` | yes | - |
| `items.preferredSupplier.name` | `string` | yes | - |
| `items.item` | `{ costPriceCents: number; id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; ...` | yes | - |
| `items.item.costPriceCents` | `number` | yes | - |
| `items.item.id` | `string` | yes | - |
| `items.item.name` | `string` | yes | - |
| `items.item.sku` | `string` | yes | - |
| `items.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `items.item.unitOfMeasure` | `string` | yes | - |
| `items.location` | `{ code: string; id: string; name: string; }` | yes | - |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.listAlerts({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/low-stock/alerts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/low-stock/alerts/:alertId/acknowledge

### Acknowledge Alert

- SDK Method: `sdk.replenishment.acknowledgeAlert`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `alertId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `notes` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `severity` | `"CRITICAL" \| "WARNING"` | yes | enum: CRITICAL, WARNING |
| `status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | yes | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `dedupeKey` | `string` | yes | - |
| `onHandQty` | `number` | yes | - |
| `reservedQty` | `number` | yes | - |
| `availableQty` | `number` | yes | - |
| `effectiveThreshold` | `number` | yes | - |
| `effectiveTargetQty` | `number` | yes | nullable |
| `thresholdSource` | `"ITEM" \| "LOCATION" \| "ORG_DEFAULT"` | yes | enum: ITEM, LOCATION, ORG_DEFAULT |
| `suggestedOrderQty` | `number` | yes | - |
| `preferredSupplierId` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `acknowledgedByUserId` | `string` | yes | nullable |
| `resolvedAt` | `string` | yes | nullable |
| `resolvedByUserId` | `string` | yes | nullable |
| `resolutionNotes` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.acknowledgeAlert("alertId", {
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/low-stock/alerts/{alertId}/acknowledge" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "notes": "string"
}'
```

## POST /api/v1/inventory/low-stock/alerts/:alertId/resolve

### Resolve Alert

- SDK Method: `sdk.replenishment.resolveAlert`
- Auth Mode: `organization`
- Required Permissions: `inventory:[adjust]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `alertId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `notes` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `severity` | `"CRITICAL" \| "WARNING"` | yes | enum: CRITICAL, WARNING |
| `status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | yes | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `dedupeKey` | `string` | yes | - |
| `onHandQty` | `number` | yes | - |
| `reservedQty` | `number` | yes | - |
| `availableQty` | `number` | yes | - |
| `effectiveThreshold` | `number` | yes | - |
| `effectiveTargetQty` | `number` | yes | nullable |
| `thresholdSource` | `"ITEM" \| "LOCATION" \| "ORG_DEFAULT"` | yes | enum: ITEM, LOCATION, ORG_DEFAULT |
| `suggestedOrderQty` | `number` | yes | - |
| `preferredSupplierId` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `acknowledgedByUserId` | `string` | yes | nullable |
| `resolvedAt` | `string` | yes | nullable |
| `resolvedByUserId` | `string` | yes | nullable |
| `resolutionNotes` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.resolveAlert("alertId", {
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/low-stock/alerts/{alertId}/resolve" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "notes": "string"
}'
```

## POST /api/v1/inventory/low-stock/alerts/:alertId/dismiss

### Dismiss Alert

- SDK Method: `sdk.replenishment.dismissAlert`
- Auth Mode: `organization`
- Required Permissions: `inventory:[adjust]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `alertId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `notes` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `severity` | `"CRITICAL" \| "WARNING"` | yes | enum: CRITICAL, WARNING |
| `status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | yes | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `dedupeKey` | `string` | yes | - |
| `onHandQty` | `number` | yes | - |
| `reservedQty` | `number` | yes | - |
| `availableQty` | `number` | yes | - |
| `effectiveThreshold` | `number` | yes | - |
| `effectiveTargetQty` | `number` | yes | nullable |
| `thresholdSource` | `"ITEM" \| "LOCATION" \| "ORG_DEFAULT"` | yes | enum: ITEM, LOCATION, ORG_DEFAULT |
| `suggestedOrderQty` | `number` | yes | - |
| `preferredSupplierId` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `acknowledgedByUserId` | `string` | yes | nullable |
| `resolvedAt` | `string` | yes | nullable |
| `resolvedByUserId` | `string` | yes | nullable |
| `resolutionNotes` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.dismissAlert("alertId", {
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/low-stock/alerts/{alertId}/dismiss" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "notes": "string"
}'
```

## GET /api/v1/inventory/replenishment-drafts

### List Drafts

- SDK Method: `sdk.replenishment.listDrafts`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ARCHIVED" \| "CONVERTED" \| "DRAFT"` | no | enum: ARCHIVED, CONVERTED, DRAFT |
| `scope` | `"LOCATION" \| "ORGANIZATION"` | no | enum: LOCATION, ORGANIZATION |
| `locationId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; draftNumber: string; title: string; scope: "LOCATION" \| "ORGANIZATION"; locationId: null \| string;...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.draftNumber` | `string` | yes | - |
| `items.title` | `string` | yes | - |
| `items.scope` | `"LOCATION" \| "ORGANIZATION"` | yes | enum: LOCATION, ORGANIZATION |
| `items.locationId` | `string` | yes | nullable |
| `items.status` | `"ARCHIVED" \| "CONVERTED" \| "DRAFT"` | yes | enum: ARCHIVED, CONVERTED, DRAFT |
| `items.notes` | `string` | yes | nullable |
| `items.convertedAt` | `string` | yes | nullable |
| `items.convertedByUserId` | `string` | yes | nullable |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.updatedByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.lineCount` | `number` | yes | - |
| `items.totalUnits` | `number` | yes | - |
| `items.estimatedSubtotalCents` | `number` | yes | - |
| `items.unassignedSupplierCount` | `number` | yes | - |
| `items.generatedPoCount` | `number` | yes | - |
| `items._count` | `{ lines: number; }` | yes | - |
| `items._count.lines` | `number` | yes | - |
| `items.lines` | `({ generatedPurchaseOrderId: null \| string; orderQty: number; supplierId: null \| string; unitCostCents: number; })[]` | yes | - |
| `items.lines.generatedPurchaseOrderId` | `string` | yes | nullable |
| `items.lines.orderQty` | `number` | yes | - |
| `items.lines.supplierId` | `string` | yes | nullable |
| `items.lines.unitCostCents` | `number` | yes | - |
| `items.location` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.listDrafts({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/replenishment-drafts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/replenishment-drafts

### Create Draft

- SDK Method: `sdk.replenishment.createDraft`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `scope` | `"LOCATION" \| "ORGANIZATION"` | no | enum: LOCATION, ORGANIZATION |
| `locationId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `populateFromLowStock` | `boolean` | no | - |
| `lines` | `({ itemId: string; locationId: string; orderQty: number; supplierId?: null \| string; sourceAlertId?: null \| string; notes?: null \| string...` | no | - |
| `lines.itemId` | `string` | yes | - |
| `lines.locationId` | `string` | yes | - |
| `lines.orderQty` | `number` | yes | - |
| `lines.supplierId` | `string` | no | nullable |
| `lines.sourceAlertId` | `string` | no | nullable |
| `lines.notes` | `string` | no | nullable |

#### Response Type

```ts
({ lines: (({ generatedPurchaseOrder: null | { id: JsonValue; poNumber: JsonValue; status: JsonValue; totalCents: JsonValue; }; item: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; location: { code: string; id: string; name: string; }; supplier: null | { code: JsonValue; currency: JsonValue; id: JsonValue; name: JsonValue; }; }) & ({ id: string; organizationId: string; draftId: string; itemId: string; locationId: string; supplierId: null | string; supplierItemId: null | string; currentAvailableQty: number; effectiveThreshold: numb...
```

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.createDraft({
  "title": "string",
  "scope": "LOCATION",
  "locationId": "location_01J9XYZ",
  "notes": "string",
  "populateFromLowStock": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/replenishment-drafts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "scope": "LOCATION",
  "locationId": "location_01J9XYZ",
  "notes": "string",
  "populateFromLowStock": true
}'
```

## GET /api/v1/inventory/replenishment-drafts/:draftId

### Get Draft

- SDK Method: `sdk.replenishment.getDraft`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `draftId` | `string` |

#### Response Type

```ts
({ lines: (({ generatedPurchaseOrder: null | { id: JsonValue; poNumber: JsonValue; status: JsonValue; totalCents: JsonValue; }; item: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; location: { code: string; id: string; name: string; }; supplier: null | { code: JsonValue; currency: JsonValue; id: JsonValue; name: JsonValue; }; }) & ({ id: string; organizationId: string; draftId: string; itemId: string; locationId: string; supplierId: null | string; supplierItemId: null | string; currentAvailableQty: number; effectiveThreshold: numb...
```

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.getDraft("draftId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/replenishment-drafts/{draftId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/inventory/replenishment-drafts/:draftId

### Update Draft

- SDK Method: `sdk.replenishment.updateDraft`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `draftId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `locationId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `status` | `"ARCHIVED" \| "CONVERTED" \| "DRAFT"` | no | enum: ARCHIVED, CONVERTED, DRAFT |

#### Response Type

```ts
({ lines: (({ generatedPurchaseOrder: null | { id: JsonValue; poNumber: JsonValue; status: JsonValue; totalCents: JsonValue; }; item: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; location: { code: string; id: string; name: string; }; supplier: null | { code: JsonValue; currency: JsonValue; id: JsonValue; name: JsonValue; }; }) & ({ id: string; organizationId: string; draftId: string; itemId: string; locationId: string; supplierId: null | string; supplierItemId: null | string; currentAvailableQty: number; effectiveThreshold: numb...
```

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.updateDraft("draftId", {
  "title": "string",
  "locationId": "location_01J9XYZ",
  "notes": "string",
  "status": "ARCHIVED"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/inventory/replenishment-drafts/{draftId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "locationId": "location_01J9XYZ",
  "notes": "string",
  "status": "ARCHIVED"
}'
```

## DELETE /api/v1/inventory/replenishment-drafts/:draftId

### Delete Draft

- SDK Method: `sdk.replenishment.deleteDraft`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `draftId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.deleteDraft("draftId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/inventory/replenishment-drafts/{draftId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/replenishment-drafts/:draftId/populate-low-stock

### Populate Draft

- SDK Method: `sdk.replenishment.populateDraft`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `draftId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `addedOrUpdatedCount` | `number` | yes | - |
| `draft` | `({ lines: ({ generatedPurchaseOrder: JsonValue; item: { costPriceCents: JsonValue; id: JsonValue; name: JsonValue; sku: JsonValue; type: ...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.populateDraft("draftId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/replenishment-drafts/{draftId}/populate-low-stock" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/replenishment-drafts/:draftId/lines

### Add Draft Line

- SDK Method: `sdk.replenishment.addDraftLine`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `draftId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `orderQty` | `number` | no | - |
| `supplierId` | `string` | no | nullable |
| `sourceAlertId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ lines: (({ generatedPurchaseOrder: null | { id: JsonValue; poNumber: JsonValue; status: JsonValue; totalCents: JsonValue; }; item: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; location: { code: string; id: string; name: string; }; supplier: null | { code: JsonValue; currency: JsonValue; id: JsonValue; name: JsonValue; }; }) & ({ id: string; organizationId: string; draftId: string; itemId: string; locationId: string; supplierId: null | string; supplierItemId: null | string; currentAvailableQty: number; effectiveThreshold: numb...
```

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.addDraftLine("draftId", {
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "orderQty": 10,
  "supplierId": "supplier_01J9XYZ",
  "sourceAlertId": "sourcealert_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/replenishment-drafts/{draftId}/lines" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "orderQty": 10,
  "supplierId": "supplier_01J9XYZ",
  "sourceAlertId": "sourcealert_01J9XYZ"
}'
```

## PATCH /api/v1/inventory/replenishment-drafts/:draftId/lines/:lineId

### Update Draft Line

- SDK Method: `sdk.replenishment.updateDraftLine`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `draftId` | `string` |
| `lineId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderQty` | `number` | no | - |
| `supplierId` | `string` | no | nullable |
| `unitCostCents` | `number` | no | - |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ lines: (({ generatedPurchaseOrder: null | { id: JsonValue; poNumber: JsonValue; status: JsonValue; totalCents: JsonValue; }; item: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; location: { code: string; id: string; name: string; }; supplier: null | { code: JsonValue; currency: JsonValue; id: JsonValue; name: JsonValue; }; }) & ({ id: string; organizationId: string; draftId: string; itemId: string; locationId: string; supplierId: null | string; supplierItemId: null | string; currentAvailableQty: number; effectiveThreshold: numb...
```

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.updateDraftLine("draftId", "lineId", {
  "orderQty": 10,
  "supplierId": "supplier_01J9XYZ",
  "unitCostCents": 25000,
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/inventory/replenishment-drafts/{draftId}/lines/{lineId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "orderQty": 10,
  "supplierId": "supplier_01J9XYZ",
  "unitCostCents": 25000,
  "notes": "string"
}'
```

## DELETE /api/v1/inventory/replenishment-drafts/:draftId/lines/:lineId

### Delete Draft Line

- SDK Method: `sdk.replenishment.deleteDraftLine`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `draftId` | `string` |
| `lineId` | `string` |

#### Response Type

```ts
({ lines: (({ generatedPurchaseOrder: null | { id: JsonValue; poNumber: JsonValue; status: JsonValue; totalCents: JsonValue; }; item: { costPriceCents: number; id: string; name: string; sku: string; type: JsonValue; unitOfMeasure: string; }; location: { code: string; id: string; name: string; }; supplier: null | { code: JsonValue; currency: JsonValue; id: JsonValue; name: JsonValue; }; }) & ({ id: string; organizationId: string; draftId: string; itemId: string; locationId: string; supplierId: null | string; supplierItemId: null | string; currentAvailableQty: number; effectiveThreshold: numb...
```

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.deleteDraftLine("draftId", "lineId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/inventory/replenishment-drafts/{draftId}/lines/{lineId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/replenishment-drafts/:draftId/preview-pos

### Preview Pos

- SDK Method: `sdk.replenishment.previewPos`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `draftId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `defaultLocationId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `expectedAt` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `draftId` | `string` | yes | - |
| `draftNumber` | `string` | yes | - |
| `scope` | `"LOCATION" \| "ORGANIZATION"` | yes | enum: LOCATION, ORGANIZATION |
| `canGenerate` | `boolean` | yes | - |
| `supplierGroups` | `{ supplierId: string; supplierName: string; supplierCode: string; currency: string; destinationLocationId: string; destinationLocationNam...` | yes | - |
| `supplierGroups.supplierId` | `string` | yes | - |
| `supplierGroups.supplierName` | `string` | yes | - |
| `supplierGroups.supplierCode` | `string` | yes | - |
| `supplierGroups.currency` | `string` | yes | - |
| `supplierGroups.destinationLocationId` | `string` | yes | - |
| `supplierGroups.destinationLocationName` | `string` | yes | - |
| `supplierGroups.itemCount` | `number` | yes | - |
| `supplierGroups.totalUnits` | `number` | yes | - |
| `supplierGroups.estimatedSubtotalCents` | `number` | yes | - |
| `supplierGroups.items` | `{ itemId: string; sku: string; name: string; unitOfMeasure: string; totalOrderQty: number; unitCostCents: number; lineTotalCents: number;...` | yes | - |
| `supplierGroups.items.itemId` | `string` | yes | - |
| `supplierGroups.items.sku` | `string` | yes | - |
| `supplierGroups.items.name` | `string` | yes | - |
| `supplierGroups.items.unitOfMeasure` | `string` | yes | - |
| `supplierGroups.items.totalOrderQty` | `number` | yes | - |
| `supplierGroups.items.unitCostCents` | `number` | yes | - |
| `supplierGroups.items.lineTotalCents` | `number` | yes | - |
| `supplierGroups.items.locationBreakdown` | `{ locationId: JsonValue; locationName: JsonValue; orderQty: JsonValue; draftLineId: JsonValue; }[]` | yes | - |
| `supplierGroups.items.locationBreakdown.locationId` | `JsonValue` | yes | - |
| `supplierGroups.items.locationBreakdown.locationName` | `JsonValue` | yes | - |
| `supplierGroups.items.locationBreakdown.orderQty` | `JsonValue` | yes | - |
| `supplierGroups.items.locationBreakdown.draftLineId` | `JsonValue` | yes | - |
| `unassignedLines` | `{ lineId: string; itemId: string; sku: string; itemName: string; locationName: string; }[]` | yes | - |
| `unassignedLines.lineId` | `string` | yes | - |
| `unassignedLines.itemId` | `string` | yes | - |
| `unassignedLines.sku` | `string` | yes | - |
| `unassignedLines.itemName` | `string` | yes | - |
| `unassignedLines.locationName` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.previewPos("draftId", {
  "defaultLocationId": "defaultlocation_01J9XYZ",
  "notes": "string",
  "expectedAt": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/replenishment-drafts/{draftId}/preview-pos" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "defaultLocationId": "defaultlocation_01J9XYZ",
  "notes": "string",
  "expectedAt": "2026-12-31T00:00:00.000Z"
}'
```

## POST /api/v1/inventory/replenishment-drafts/:draftId/generate-pos

### Generate Pos

- SDK Method: `sdk.replenishment.generatePos`
- Auth Mode: `organization`
- Required Permissions: `purchaseOrder:[create]`
- Controller: `ReplenishmentController` (`apps/api/src/replenishment/replenishment.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `draftId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `defaultLocationId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `expectedAt` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `draftId` | `string` | yes | - |
| `draftNumber` | `string` | yes | - |
| `purchaseOrdersCreated` | `number` | yes | - |
| `purchaseOrders` | `(({ lines: ({ id: string; organizationId: string; purchaseOrderId: string; itemId: string; packId: JsonValue; unitsPerPack: number; unitI...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.replenishment.generatePos("draftId", {
  "defaultLocationId": "defaultlocation_01J9XYZ",
  "notes": "string",
  "expectedAt": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/replenishment-drafts/{draftId}/generate-pos" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "defaultLocationId": "defaultlocation_01J9XYZ",
  "notes": "string",
  "expectedAt": "2026-12-31T00:00:00.000Z"
}'
```
