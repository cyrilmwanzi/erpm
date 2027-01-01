# Stock Expiry & FEFO API Reference

> Scace REST API namespace `sdk.expiry` (Catalog & Inventory) — 13 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.expiry`
- HTML URL: https://docs.scace.io/api/expiry
- Markdown URL: https://docs.scace.io/api/expiry.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/inventory/expiry/policy` | `sdk.expiry.getPolicy` | organization |
| PUT | `/api/v1/inventory/expiry/policy` | `sdk.expiry.updatePolicy` | organization |
| GET | `/api/v1/inventory/expiry/summary` | `sdk.expiry.getSummary` | organization |
| GET | `/api/v1/inventory/expiry/lots` | `sdk.expiry.listLots` | organization |
| POST | `/api/v1/inventory/expiry/scan` | `sdk.expiry.runScan` | organization |
| GET | `/api/v1/inventory/expiry/alerts` | `sdk.expiry.listAlerts` | organization |
| POST | `/api/v1/inventory/expiry/alerts/:alertId/acknowledge` | `sdk.expiry.acknowledgeAlert` | organization |
| POST | `/api/v1/inventory/expiry/alerts/:alertId/resolve` | `sdk.expiry.resolveAlert` | organization |
| POST | `/api/v1/inventory/expiry/alerts/:alertId/dismiss` | `sdk.expiry.dismissAlert` | organization |
| POST | `/api/v1/inventory/expiry/lots/:lotId/quarantine` | `sdk.expiry.quarantineLot` | organization |
| POST | `/api/v1/inventory/expiry/lots/:lotId/write-off` | `sdk.expiry.writeOffLot` | organization |
| GET | `/api/v1/inventory/expiry/write-offs` | `sdk.expiry.listWriteOffs` | organization |
| PATCH | `/api/v1/inventory/expiry/lots/:lotId/extend-expiry` | `sdk.expiry.extendLotExpiry` | organization |

## GET /api/v1/inventory/expiry/policy

### Get Policy

- SDK Method: `sdk.expiry.getPolicy`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `warningDays` | `number` | yes | - |
| `criticalDays` | `number` | yes | - |
| `enforcementMode` | `"BLOCK_EXPIRED" \| "WARN_ONLY"` | yes | enum: BLOCK_EXPIRED, WARN_ONLY |
| `autoQuarantineExpired` | `boolean` | yes | - |
| `autoQuarantineOnCriticalDays` | `number` | yes | nullable |
| `scanIntervalMinutes` | `number` | yes | - |
| `isScannerActive` | `boolean` | yes | - |
| `lastScannedAt` | `string` | yes | nullable |
| `lastScanSummary` | `JsonValue` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.getPolicy();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/expiry/policy" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/inventory/expiry/policy

### Update Policy

- SDK Method: `sdk.expiry.updatePolicy`
- Auth Mode: `organization`
- Required Permissions: `inventory:[manageExpiry]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `warningDays` | `number` | no | - |
| `criticalDays` | `number` | no | - |
| `enforcementMode` | `"BLOCK_EXPIRED" \| "WARN_ONLY"` | no | enum: BLOCK_EXPIRED, WARN_ONLY |
| `autoQuarantineExpired` | `boolean` | no | - |
| `autoQuarantineOnCriticalDays` | `number` | no | nullable |
| `scanIntervalMinutes` | `number` | no | - |
| `isScannerActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `warningDays` | `number` | yes | - |
| `criticalDays` | `number` | yes | - |
| `enforcementMode` | `"BLOCK_EXPIRED" \| "WARN_ONLY"` | yes | enum: BLOCK_EXPIRED, WARN_ONLY |
| `autoQuarantineExpired` | `boolean` | yes | - |
| `autoQuarantineOnCriticalDays` | `number` | yes | nullable |
| `scanIntervalMinutes` | `number` | yes | - |
| `isScannerActive` | `boolean` | yes | - |
| `lastScannedAt` | `string` | yes | nullable |
| `lastScanSummary` | `JsonValue` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.updatePolicy({
  "warningDays": 7,
  "criticalDays": 7,
  "enforcementMode": "BLOCK_EXPIRED",
  "autoQuarantineExpired": true,
  "autoQuarantineOnCriticalDays": 7
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/inventory/expiry/policy" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "warningDays": 7,
  "criticalDays": 7,
  "enforcementMode": "BLOCK_EXPIRED",
  "autoQuarantineExpired": true,
  "autoQuarantineOnCriticalDays": 7
}'
```

## GET /api/v1/inventory/expiry/summary

### Get Summary

- SDK Method: `sdk.expiry.getSummary`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `asOf` | `string` | yes | - |
| `policy` | `{ id: string; organizationId: string; warningDays: number; criticalDays: number; enforcementMode: "BLOCK_EXPIRED" \| "WARN_ONLY"; autoQuar...` | yes | - |
| `policy.id` | `string` | yes | - |
| `policy.organizationId` | `string` | yes | - |
| `policy.warningDays` | `number` | yes | - |
| `policy.criticalDays` | `number` | yes | - |
| `policy.enforcementMode` | `"BLOCK_EXPIRED" \| "WARN_ONLY"` | yes | enum: BLOCK_EXPIRED, WARN_ONLY |
| `policy.autoQuarantineExpired` | `boolean` | yes | - |
| `policy.autoQuarantineOnCriticalDays` | `number` | yes | nullable |
| `policy.scanIntervalMinutes` | `number` | yes | - |
| `policy.isScannerActive` | `boolean` | yes | - |
| `policy.lastScannedAt` | `string` | yes | nullable |
| `policy.lastScanSummary` | `JsonValue` | yes | - |
| `policy.createdAt` | `string` | yes | - |
| `policy.updatedAt` | `string` | yes | - |
| `openAlertCount` | `number` | yes | - |
| `totalActiveLots` | `number` | yes | - |
| `buckets` | `Record<"CRITICAL" \| "EXPIRED" \| "HEALTHY" \| "NO_EXPIRY" \| "WARNING", { lotCount: number; onHandQty: number; quarantinedQty: number; value...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.getSummary({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/expiry/summary" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/inventory/expiry/lots

### List Lots

- SDK Method: `sdk.expiry.listLots`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | no | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `origin` | `"ALL" \| "MANUAL" \| "PRODUCED" \| "PURCHASED"` | no | enum: ALL, MANUAL, PRODUCED, PURCHASED |
| `bucket` | `"CRITICAL" \| "EXPIRED" \| "HEALTHY" \| "NO_EXPIRY" \| "WARNING"` | no | enum: CRITICAL, EXPIRED, HEALTHY, NO_EXPIRY, WARNING |
| `includeZeroQty` | `"false" \| "true"` | no | enum: false, true |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `asOf` | `string` | yes | - |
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
| `items.origin` | `"MANUAL" \| "PRODUCED" \| "PURCHASED"` | yes | enum: MANUAL, PRODUCED, PURCHASED |
| `items.bucket` | `"CRITICAL" \| "EXPIRED" \| "HEALTHY" \| "NO_EXPIRY" \| "WARNING"` | yes | enum: CRITICAL, EXPIRED, HEALTHY, NO_EXPIRY, WARNING |
| `items.daysUntilExpiry` | `number` | yes | nullable |
| `items.effectiveWarningDays` | `number` | yes | - |
| `items.effectiveCriticalDays` | `number` | yes | - |
| `items.effectiveUnitCostCents` | `number` | yes | - |
| `items.valueAtRiskCents` | `number` | yes | - |
| `items.item` | `{ costPriceCents: number; expiryCriticalDays: null \| number; expiryWarningDays: null \| number; id: string; lotAllocationStrategy: "FEFO" ...` | yes | - |
| `items.item.costPriceCents` | `number` | yes | - |
| `items.item.expiryCriticalDays` | `number` | yes | nullable |
| `items.item.expiryWarningDays` | `number` | yes | nullable |
| `items.item.id` | `string` | yes | - |
| `items.item.lotAllocationStrategy` | `"FEFO" \| "FIFO" \| "MANUAL"` | yes | enum: FEFO, FIFO, MANUAL |
| `items.item.name` | `string` | yes | - |
| `items.item.shelfLifeDays` | `number` | yes | nullable |
| `items.item.sku` | `string` | yes | - |
| `items.item.trackExpiry` | `boolean` | yes | - |
| `items.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `items.item.unitOfMeasure` | `string` | yes | - |
| `items.location` | `{ code: string; id: string; name: string; }` | yes | - |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `items.producedFromBatches` | `{ batchNumber: string; id: string; }[]` | yes | - |
| `items.producedFromBatches.batchNumber` | `string` | yes | - |
| `items.producedFromBatches.id` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.listLots({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/expiry/lots" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/expiry/scan

### Run Scan

- SDK Method: `sdk.expiry.runScan`
- Auth Mode: `organization`
- Required Permissions: `inventory:[manageExpiry]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `trigger` | `"MANUAL" \| "SCHEDULED"` | yes | enum: MANUAL, SCHEDULED |
| `scannedAt` | `string` | yes | - |
| `lotsScanned` | `number` | yes | - |
| `expiredLotsCount` | `number` | yes | - |
| `criticalLotsCount` | `number` | yes | - |
| `warningLotsCount` | `number` | yes | - |
| `healthyLotsCount` | `number` | yes | - |
| `alertsCreated` | `number` | yes | - |
| `alertsUpdated` | `number` | yes | - |
| `alertsAutoResolved` | `number` | yes | - |
| `autoQuarantinedLotsCount` | `number` | yes | - |
| `autoQuarantinedQty` | `number` | yes | - |
| `outboxEventsEmitted` | `number` | yes | - |
| `valueAtRiskCents` | `{ expired: number; critical: number; warning: number; total: number; }` | yes | - |
| `valueAtRiskCents.expired` | `number` | yes | - |
| `valueAtRiskCents.critical` | `number` | yes | - |
| `valueAtRiskCents.warning` | `number` | yes | - |
| `valueAtRiskCents.total` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.runScan();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/expiry/scan" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/inventory/expiry/alerts

### List Alerts

- SDK Method: `sdk.expiry.listAlerts`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | no | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `severity` | `"CRITICAL" \| "EXPIRED" \| "WARNING"` | no | enum: CRITICAL, EXPIRED, WARNING |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `itemType` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | no | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `origin` | `"ALL" \| "MANUAL" \| "PRODUCED" \| "PURCHASED"` | no | enum: ALL, MANUAL, PRODUCED, PURCHASED |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; stockLotId: string; itemId: string; locationId: string; severity: "CRITICAL" \| "EXPIRED" \| "WARNIN...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.stockLotId` | `string` | yes | - |
| `items.itemId` | `string` | yes | - |
| `items.locationId` | `string` | yes | - |
| `items.severity` | `"CRITICAL" \| "EXPIRED" \| "WARNING"` | yes | enum: CRITICAL, EXPIRED, WARNING |
| `items.status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | yes | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `items.dedupeKey` | `string` | yes | - |
| `items.expiresAt` | `string` | yes | - |
| `items.daysUntilExpiry` | `number` | yes | - |
| `items.quantityAtRisk` | `number` | yes | - |
| `items.valueAtRiskCents` | `number` | yes | - |
| `items.outboxEventId` | `string` | yes | nullable |
| `items.acknowledgedAt` | `string` | yes | nullable |
| `items.acknowledgedByUserId` | `string` | yes | nullable |
| `items.resolvedAt` | `string` | yes | nullable |
| `items.resolvedByUserId` | `string` | yes | nullable |
| `items.resolutionNotes` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.origin` | `"MANUAL" \| "PRODUCED" \| "PURCHASED"` | yes | enum: MANUAL, PRODUCED, PURCHASED |
| `items.item` | `{ id: string; name: string; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"; unitOfMeasure: string; }` | yes | - |
| `items.item.id` | `string` | yes | - |
| `items.item.name` | `string` | yes | - |
| `items.item.sku` | `string` | yes | - |
| `items.item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `items.item.unitOfMeasure` | `string` | yes | - |
| `items.location` | `{ code: string; id: string; name: string; }` | yes | - |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `items.stockLot` | `{ batchCode: null \| string; expiresAt: null \| string; goodsReceiptLineId: null \| string; id: string; lotNumber: string; onHandQty: number...` | yes | - |
| `items.stockLot.batchCode` | `string` | yes | nullable |
| `items.stockLot.expiresAt` | `string` | yes | nullable |
| `items.stockLot.goodsReceiptLineId` | `string` | yes | nullable |
| `items.stockLot.id` | `string` | yes | - |
| `items.stockLot.lotNumber` | `string` | yes | - |
| `items.stockLot.onHandQty` | `number` | yes | - |
| `items.stockLot.producedFromBatches` | `{ batchNumber: string; id: string; }[]` | yes | - |
| `items.stockLot.producedFromBatches.batchNumber` | `string` | yes | - |
| `items.stockLot.producedFromBatches.id` | `string` | yes | - |
| `items.stockLot.quarantinedQty` | `number` | yes | - |
| `items.stockLot.supplierId` | `string` | yes | nullable |
| `items.stockLot.unitCostCents` | `number` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.listAlerts({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/expiry/alerts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/inventory/expiry/alerts/:alertId/acknowledge

### Acknowledge Alert

- SDK Method: `sdk.expiry.acknowledgeAlert`
- Auth Mode: `organization`
- Required Permissions: `inventory:[manageExpiry]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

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
| `stockLotId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `severity` | `"CRITICAL" \| "EXPIRED" \| "WARNING"` | yes | enum: CRITICAL, EXPIRED, WARNING |
| `status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | yes | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `dedupeKey` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |
| `daysUntilExpiry` | `number` | yes | - |
| `quantityAtRisk` | `number` | yes | - |
| `valueAtRiskCents` | `number` | yes | - |
| `outboxEventId` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `acknowledgedByUserId` | `string` | yes | nullable |
| `resolvedAt` | `string` | yes | nullable |
| `resolvedByUserId` | `string` | yes | nullable |
| `resolutionNotes` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.acknowledgeAlert("alertId", {
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/expiry/alerts/{alertId}/acknowledge" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "notes": "string"
}'
```

## POST /api/v1/inventory/expiry/alerts/:alertId/resolve

### Resolve Alert

- SDK Method: `sdk.expiry.resolveAlert`
- Auth Mode: `organization`
- Required Permissions: `inventory:[manageExpiry]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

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
| `stockLotId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `severity` | `"CRITICAL" \| "EXPIRED" \| "WARNING"` | yes | enum: CRITICAL, EXPIRED, WARNING |
| `status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | yes | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `dedupeKey` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |
| `daysUntilExpiry` | `number` | yes | - |
| `quantityAtRisk` | `number` | yes | - |
| `valueAtRiskCents` | `number` | yes | - |
| `outboxEventId` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `acknowledgedByUserId` | `string` | yes | nullable |
| `resolvedAt` | `string` | yes | nullable |
| `resolvedByUserId` | `string` | yes | nullable |
| `resolutionNotes` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.resolveAlert("alertId", {
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/expiry/alerts/{alertId}/resolve" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "notes": "string"
}'
```

## POST /api/v1/inventory/expiry/alerts/:alertId/dismiss

### Dismiss Alert

- SDK Method: `sdk.expiry.dismissAlert`
- Auth Mode: `organization`
- Required Permissions: `inventory:[manageExpiry]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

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
| `stockLotId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `severity` | `"CRITICAL" \| "EXPIRED" \| "WARNING"` | yes | enum: CRITICAL, EXPIRED, WARNING |
| `status` | `"ACKNOWLEDGED" \| "DISMISSED" \| "OPEN" \| "RESOLVED"` | yes | enum: ACKNOWLEDGED, DISMISSED, OPEN, RESOLVED |
| `dedupeKey` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |
| `daysUntilExpiry` | `number` | yes | - |
| `quantityAtRisk` | `number` | yes | - |
| `valueAtRiskCents` | `number` | yes | - |
| `outboxEventId` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `acknowledgedByUserId` | `string` | yes | nullable |
| `resolvedAt` | `string` | yes | nullable |
| `resolvedByUserId` | `string` | yes | nullable |
| `resolutionNotes` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.dismissAlert("alertId", {
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/expiry/alerts/{alertId}/dismiss" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "notes": "string"
}'
```

## POST /api/v1/inventory/expiry/lots/:lotId/quarantine

### Quarantine Lot

- SDK Method: `sdk.expiry.quarantineLot`
- Auth Mode: `organization`
- Required Permissions: `inventory:[manageExpiry]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `lotId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `quantity` | `number` | no | - |
| `reason` | `string` | no | - |
| `notes` | `string` | no | nullable |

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

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.quarantineLot("lotId", {
  "quantity": 10,
  "reason": "string",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/expiry/lots/{lotId}/quarantine" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "quantity": 10,
  "reason": "string",
  "notes": "string"
}'
```

## POST /api/v1/inventory/expiry/lots/:lotId/write-off

### Write Off Lot

- SDK Method: `sdk.expiry.writeOffLot`
- Auth Mode: `organization`
- Required Permissions: `inventory:[writeOff]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `lotId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `quantity` | `number` | yes | - |
| `source` | `"AUTO" \| "ON_HAND" \| "QUARANTINED"` | no | enum: AUTO, ON_HAND, QUARANTINED |
| `reason` | `string` | yes | - |
| `disposalMethod` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `writeOffNumber` | `string` | yes | - |
| `stockLotId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `stockMovementId` | `string` | yes | nullable |
| `quantity` | `number` | yes | - |
| `unitCostCents` | `number` | yes | - |
| `totalLossCents` | `number` | yes | - |
| `reason` | `string` | yes | - |
| `disposalMethod` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `writtenOffByUserId` | `string` | yes | nullable |
| `writtenOffAt` | `string` | yes | - |
| `createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.writeOffLot("lotId", {
  "quantity": 10,
  "source": "AUTO",
  "reason": "string",
  "disposalMethod": "string",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/inventory/expiry/lots/{lotId}/write-off" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "quantity": 10,
  "source": "AUTO",
  "reason": "string",
  "disposalMethod": "string",
  "notes": "string"
}'
```

## GET /api/v1/inventory/expiry/write-offs

### List Write Offs

- SDK Method: `sdk.expiry.listWriteOffs`
- Auth Mode: `organization`
- Required Permissions: `inventory:[read]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `itemId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; location: { code: string; id: string; name: string; }; stock...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.listWriteOffs({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/inventory/expiry/write-offs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/inventory/expiry/lots/:lotId/extend-expiry

### Extend Lot Expiry

- SDK Method: `sdk.expiry.extendLotExpiry`
- Auth Mode: `organization`
- Required Permissions: `inventory:[manageExpiry]`
- Billing Feature: `expiry`
- Controller: `ExpiryController` (`apps/api/src/expiry/expiry.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `lotId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `newExpiresAt` | `string` | yes | - |
| `reason` | `string` | yes | - |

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

#### TypeScript SDK Example

```ts
const result = await sdk.expiry.extendLotExpiry("lotId", {
  "newExpiresAt": "2026-12-31T00:00:00.000Z",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/inventory/expiry/lots/{lotId}/extend-expiry" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "newExpiresAt": "2026-12-31T00:00:00.000Z",
  "reason": "string"
}'
```
