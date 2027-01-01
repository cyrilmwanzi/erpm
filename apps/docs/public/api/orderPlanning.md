# Custom Orders, Preorders & Capacity Planning API Reference

> Scace REST API namespace `sdk.orderPlanning` (Sales & Commerce) — 15 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.orderPlanning`
- HTML URL: https://docs.scace.io/api/orderPlanning
- Markdown URL: https://docs.scace.io/api/orderPlanning.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/order-planning/capacity-policies` | `sdk.orderPlanning.listCapacityPolicies` | organization |
| POST | `/api/v1/order-planning/capacity-policies` | `sdk.orderPlanning.upsertCapacityPolicy` | organization |
| POST | `/api/v1/order-planning/availability` | `sdk.orderPlanning.evaluateAvailability` | organization |
| GET | `/api/v1/order-planning/slots` | `sdk.orderPlanning.getAvailableSlots` | organization |
| POST | `/api/v1/order-planning/orders` | `sdk.orderPlanning.createPlannedOrder` | organization |
| POST | `/api/v1/order-planning/orders/:orderId/plan` | `sdk.orderPlanning.planExistingOrder` | organization |
| POST | `/api/v1/order-planning/orders/:orderId/reschedule` | `sdk.orderPlanning.rescheduleOrderSlot` | organization |
| POST | `/api/v1/order-planning/orders/:orderId/cancel` | `sdk.orderPlanning.cancelOrderPlanning` | organization |
| GET | `/api/v1/order-planning/orders/:orderId/tracking` | `sdk.orderPlanning.getOrderTrackingTimeline` | organization |
| GET | `/api/v1/order-planning/workload` | `sdk.orderPlanning.getWorkloadOverview` | organization |
| POST | `/api/v1/order-planning/workload/assign` | `sdk.orderPlanning.assignBalancedLoad` | organization |
| GET | `/api/v1/order-planning/orders/:orderId/preorder-workflow` | `sdk.orderPlanning.getPreorderWorkflowStatus` | organization |
| POST | `/api/v1/order-planning/orders/:orderId/restock-resume` | `sdk.orderPlanning.restockAndResumePreorder` | organization |
| POST | `/api/v1/order-planning/orders/:orderId/schedule-production` | `sdk.orderPlanning.schedulePreorderProduction` | organization |
| POST | `/api/v1/order-planning/orders/:orderId/complete-production` | `sdk.orderPlanning.completePreorderProduction` | organization |

## GET /api/v1/order-planning/capacity-policies

### List Capacity Policies

- SDK Method: `sdk.orderPlanning.listCapacityPolicies`
- Auth Mode: `organization`
- Required Permissions: `order:[read]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `workCenterId` | `string` | no | - |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | no | enum: CUSTOM, PREORDER, STANDARD |
| `isActive` | `"false" \| "true"` | no | enum: false, true |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ location: null \| { code: string; id: string; name: string; }; workCenter: null \| { code: string; id: string; name: string; }; }) & ({...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.listCapacityPolicies({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/order-planning/capacity-policies" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/order-planning/capacity-policies

### Upsert Capacity Policy

- SDK Method: `sdk.orderPlanning.upsertCapacityPolicy`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[configure]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | no | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `locationId` | `string` | no | nullable |
| `workCenterId` | `string` | no | nullable |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | no | nullable; enum: CUSTOM, PREORDER, STANDARD |
| `slotIntervalMinutes` | `number` | no | - |
| `maxOrdersPerSlot` | `number` | no | - |
| `maxUnitsPerSlot` | `number` | no | - |
| `maxProductionMinutesPerSlot` | `number` | no | - |
| `dailyProductionCapMinutes` | `number` | no | nullable |
| `minLeadTimeMinutes` | `number` | no | - |
| `cutoffLeadMinutes` | `number` | no | - |
| `maxStaffUtilizationPct` | `number` | no | - |
| `operatingHours` | `Record<string, { enabled?: boolean; startHour?: number; endHour?: number; }>` | no | nullable |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `locationId` | `string` | yes | nullable |
| `workCenterId` | `string` | yes | nullable |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | nullable; enum: CUSTOM, PREORDER, STANDARD |
| `slotIntervalMinutes` | `number` | yes | - |
| `maxOrdersPerSlot` | `number` | yes | - |
| `maxUnitsPerSlot` | `number` | yes | - |
| `maxProductionMinutesPerSlot` | `number` | yes | - |
| `dailyProductionCapMinutes` | `number` | yes | nullable |
| `minLeadTimeMinutes` | `number` | yes | - |
| `cutoffLeadMinutes` | `number` | yes | - |
| `maxStaffUtilizationPct` | `number` | yes | - |
| `operatingHours` | `JsonValue` | yes | - |
| `isActive` | `boolean` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.upsertCapacityPolicy({
  "id": "rec_01J9XYZ",
  "code": "string",
  "name": "Acme Operations",
  "locationId": "location_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/capacity-policies" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "id": "rec_01J9XYZ",
  "code": "string",
  "name": "Acme Operations",
  "locationId": "location_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ"
}'
```

## POST /api/v1/order-planning/availability

### Evaluate Availability

- SDK Method: `sdk.orderPlanning.evaluateAvailability`
- Auth Mode: `organization`
- Required Permissions: `order:[read]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | yes | - |
| `customerId` | `string` | no | nullable |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | no | enum: CUSTOM, PREORDER, STANDARD |
| `priceBookId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `currency` | `string` | no | - |
| `targetSlotStart` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; isCustom?: boolean; customizationSpecs?: null...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.isCustom` | `boolean` | no | - |
| `lines.customizationSpecs` | `Record<string, unknown>` | no | nullable |
| `lines.customNotes` | `string` | no | nullable |
| `lines.customBomId` | `string` | no | nullable |
| `lines.customRoutingId` | `string` | no | nullable |
| `lines.requestedDueAt` | `string` | no | nullable |
| `lines.requiredSkills` | `string[]` | no | - |
| `lines.estimatedMinutesOverride` | `number` | no | nullable |
| `lines.overrideUnitPriceCents` | `number` | no | nullable |
| `lines.addonSelections` | `{ addonOptionId?: JsonValue; addonGroupId?: JsonValue; groupCode?: JsonValue; optionCode?: JsonValue; quantity?: JsonValue; customNote?: ...` | no | - |
| `lines.addonSelections.addonOptionId` | `JsonValue` | no | - |
| `lines.addonSelections.addonGroupId` | `JsonValue` | no | - |
| `lines.addonSelections.groupCode` | `JsonValue` | no | - |
| `lines.addonSelections.optionCode` | `JsonValue` | no | - |
| `lines.addonSelections.quantity` | `JsonValue` | no | - |
| `lines.addonSelections.customNote` | `JsonValue` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `location` | `{ id: string; code: string; name: string; }` | yes | - |
| `location.id` | `string` | yes | - |
| `location.code` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `quote` | `{ currency: string; subtotalCents: number; addonsTotalCents: number; totalDiscountCents: number; totalCents: number; lines: { itemId: str...` | yes | - |
| `quote.currency` | `string` | yes | - |
| `quote.subtotalCents` | `number` | yes | - |
| `quote.addonsTotalCents` | `number` | yes | - |
| `quote.totalDiscountCents` | `number` | yes | - |
| `quote.totalCents` | `number` | yes | - |
| `quote.lines` | `{ itemId: string; sku: string; name: string; quantity: number; unitPriceCents: number; addonsTotalCents: number; selectedAddons: { addonG...` | yes | - |
| `quote.lines.itemId` | `string` | yes | - |
| `quote.lines.sku` | `string` | yes | - |
| `quote.lines.name` | `string` | yes | - |
| `quote.lines.quantity` | `number` | yes | - |
| `quote.lines.unitPriceCents` | `number` | yes | - |
| `quote.lines.addonsTotalCents` | `number` | yes | - |
| `quote.lines.selectedAddons` | `{ addonGroupId: string; addonOptionId: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: nu...` | yes | - |
| `quote.lines.selectedAddons.addonGroupId` | `string` | yes | - |
| `quote.lines.selectedAddons.addonOptionId` | `string` | yes | - |
| `quote.lines.selectedAddons.groupCode` | `string` | yes | - |
| `quote.lines.selectedAddons.groupName` | `string` | yes | - |
| `quote.lines.selectedAddons.optionCode` | `string` | yes | - |
| `quote.lines.selectedAddons.optionName` | `string` | yes | - |
| `quote.lines.selectedAddons.quantity` | `number` | yes | - |
| `quote.lines.selectedAddons.freeQuantity` | `number` | yes | - |
| `quote.lines.selectedAddons.billableQuantity` | `number` | yes | - |
| `quote.lines.selectedAddons.chargeScope` | `JsonValue` | yes | - |
| `quote.lines.selectedAddons.optionPriceDeltaCents` | `number` | yes | - |
| `quote.lines.selectedAddons.unitPriceDeltaCents` | `number` | yes | - |
| `quote.lines.selectedAddons.totalPriceDeltaCents` | `number` | yes | - |
| `quote.lines.selectedAddons.componentItemId` | `JsonValue` | yes | - |
| `quote.lines.selectedAddons.componentItemSku` | `JsonValue` | yes | - |
| `quote.lines.selectedAddons.componentItemName` | `JsonValue` | yes | - |
| `quote.lines.selectedAddons.componentPackId` | `JsonValue` | yes | - |
| `quote.lines.selectedAddons.componentBaseQtyPerUnit` | `number` | yes | - |
| `quote.lines.selectedAddons.totalComponentBaseQty` | `number` | yes | - |
| `quote.lines.selectedAddons.scrapBps` | `number` | yes | - |
| `quote.lines.selectedAddons.scrapAllowanceQty` | `number` | yes | - |
| `quote.lines.selectedAddons.totalRequiredBaseQty` | `number` | yes | - |
| `quote.lines.selectedAddons.operationSequence` | `JsonValue` | yes | - |
| `quote.lines.selectedAddons.productionInstructions` | `JsonValue` | yes | - |
| `quote.lines.discountCents` | `number` | yes | - |
| `quote.lines.finalLineTotalCents` | `number` | yes | - |
| `summary` | `{ totalRequestedBaseUnits: number; totalReservableFromStockUnits: number; totalProductionRequiredUnits: number; totalEstimatedProductionM...` | yes | - |
| `summary.totalRequestedBaseUnits` | `number` | yes | - |
| `summary.totalReservableFromStockUnits` | `number` | yes | - |
| `summary.totalProductionRequiredUnits` | `number` | yes | - |
| `summary.totalEstimatedProductionMinutes` | `number` | yes | - |
| `summary.hasProductionNeeded` | `boolean` | yes | - |
| `summary.allMaterialsReady` | `boolean` | yes | - |
| `summary.slotBlocked` | `boolean` | yes | - |
| `summary.overallStatus` | `string` | yes | - |
| `lines` | `({ lineIndex: number; itemId: string; sku: string; name: string; isCustom: boolean; quantity: number; unitsPerPack: number; requestedBase...` | yes | - |
| `lines.lineIndex` | `number` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.unitsPerPack` | `number` | yes | - |
| `lines.requestedBaseQty` | `number` | yes | - |
| `lines.finishedStockAvailableQty` | `number` | yes | - |
| `lines.finishedStockExpiredBlockedQty` | `number` | yes | - |
| `lines.reservableFromStockQty` | `number` | yes | - |
| `lines.productionRequiredQty` | `number` | yes | - |
| `lines.bomId` | `string` | yes | nullable |
| `lines.bomInheritedFromTemplate` | `boolean` | yes | - |
| `lines.routingId` | `string` | yes | nullable |
| `lines.routingInheritedFromTemplate` | `boolean` | yes | - |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.selectedAddons` | `({ addonGroupId: string; addonOptionId: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: n...` | yes | - |
| `lines.selectedAddons.addonGroupId` | `string` | yes | - |
| `lines.selectedAddons.addonOptionId` | `string` | yes | - |
| `lines.selectedAddons.groupCode` | `string` | yes | - |
| `lines.selectedAddons.groupName` | `string` | yes | - |
| `lines.selectedAddons.optionCode` | `string` | yes | - |
| `lines.selectedAddons.optionName` | `string` | yes | - |
| `lines.selectedAddons.quantity` | `number` | yes | - |
| `lines.selectedAddons.freeQuantity` | `number` | yes | - |
| `lines.selectedAddons.billableQuantity` | `number` | yes | - |
| `lines.selectedAddons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.selectedAddons.optionPriceDeltaCents` | `number` | yes | - |
| `lines.selectedAddons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.selectedAddons.totalPriceDeltaCents` | `number` | yes | - |
| `lines.selectedAddons.componentItemId` | `string` | yes | nullable |
| `lines.selectedAddons.componentItemSku` | `string` | yes | nullable |
| `lines.selectedAddons.componentItemName` | `string` | yes | nullable |
| `lines.selectedAddons.componentPackId` | `string` | yes | nullable |
| `lines.selectedAddons.componentBaseQtyPerUnit` | `number` | yes | - |
| `lines.selectedAddons.totalComponentBaseQty` | `number` | yes | - |
| `lines.selectedAddons.scrapBps` | `number` | yes | - |
| `lines.selectedAddons.scrapAllowanceQty` | `number` | yes | - |
| `lines.selectedAddons.totalRequiredBaseQty` | `number` | yes | - |
| `lines.selectedAddons.operationSequence` | `number` | yes | nullable |
| `lines.selectedAddons.productionInstructions` | `string` | yes | nullable |
| `lines.estimatedProductionMinutes` | `number` | yes | - |
| `lines.requiredSkills` | `string[]` | yes | - |
| `lines.readinessStatus` | `"CAPACITY_CONSTRAINED" \| "MAKE_TO_ORDER_READY" \| "MATERIAL_CONSTRAINED" \| "NEEDS_ENGINEERING_REVIEW" \| "READY_FROM_STOCK"` | yes | enum: CAPACITY_CONSTRAINED, MAKE_TO_ORDER_READY, MATERIAL_CONSTRAINED, NEEDS_ENGINEERING_REVIEW, READY_FROM_STOCK |
| `lines.materialReady` | `boolean` | yes | - |
| `lines.materialShortfalls` | `{ componentItemId: string; sku: string; name: string; requiredQty: number; availableQty: number; shortfallQty: number; }[]` | yes | - |
| `lines.materialShortfalls.componentItemId` | `string` | yes | - |
| `lines.materialShortfalls.sku` | `string` | yes | - |
| `lines.materialShortfalls.name` | `string` | yes | - |
| `lines.materialShortfalls.requiredQty` | `number` | yes | - |
| `lines.materialShortfalls.availableQty` | `number` | yes | - |
| `lines.materialShortfalls.shortfallQty` | `number` | yes | - |
| `targetSlot` | `{ slotStart: string; slotEnd: string; state: "CAPACITY_CONSTRAINED" \| "CUTOFF_PASSED" \| "FULL" \| "LIMITED" \| "OPEN"; policyId: null \| str...` | yes | nullable |
| `targetSlot.slotStart` | `string` | yes | - |
| `targetSlot.slotEnd` | `string` | yes | - |
| `targetSlot.state` | `"CAPACITY_CONSTRAINED" \| "CUTOFF_PASSED" \| "FULL" \| "LIMITED" \| "OPEN"` | yes | enum: CAPACITY_CONSTRAINED, CUTOFF_PASSED, FULL, LIMITED, OPEN |
| `targetSlot.policyId` | `string` | yes | nullable |
| `targetSlot.policyCode` | `string` | yes | - |
| `targetSlot.maxOrdersPerSlot` | `number` | yes | - |
| `targetSlot.usedOrders` | `number` | yes | - |
| `targetSlot.remainingOrders` | `number` | yes | - |
| `targetSlot.maxUnitsPerSlot` | `number` | yes | - |
| `targetSlot.usedUnits` | `number` | yes | - |
| `targetSlot.remainingUnits` | `number` | yes | - |
| `targetSlot.maxProductionMinutesPerSlot` | `number` | yes | - |
| `targetSlot.usedProductionMinutes` | `number` | yes | - |
| `targetSlot.remainingProductionMinutes` | `number` | yes | - |
| `targetSlot.qualifiedShiftCount` | `number` | yes | - |
| `targetSlot.availableStaffMinutes` | `number` | yes | - |
| `targetSlot.projectedUtilizationPct` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.evaluateAvailability({
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "orderType": "CUSTOM",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ],
  "lines": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/availability" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "orderType": "CUSTOM",
  "priceBookId": "pricebook_01J9XYZ",
  "promoCodes": [
    "string"
  ],
  "lines": "string"
}'
```

## GET /api/v1/order-planning/slots

### Get Available Slots

- SDK Method: `sdk.orderPlanning.getAvailableSlots`
- Auth Mode: `organization`
- Required Permissions: `order:[read]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | yes | - |
| `workCenterId` | `string` | no | - |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | no | enum: CUSTOM, PREORDER, STANDARD |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `requiredUnits` | `number` | no | - |
| `requiredProductionMinutes` | `number` | no | - |
| `requiredSkills` | `string \| string[]` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `location` | `{ id: string; code: string; name: string; }` | yes | - |
| `location.id` | `string` | yes | - |
| `location.code` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `policy` | `{ id: null \| string; code: string; name: string; slotIntervalMinutes: number; cutoffLeadMinutes: number; maxStaffUtilizationPct: number; }` | yes | - |
| `policy.id` | `string` | yes | nullable |
| `policy.code` | `string` | yes | - |
| `policy.name` | `string` | yes | - |
| `policy.slotIntervalMinutes` | `number` | yes | - |
| `policy.cutoffLeadMinutes` | `number` | yes | - |
| `policy.maxStaffUtilizationPct` | `number` | yes | - |
| `slots` | `({ slotStart: string; slotEnd: string; state: "CAPACITY_CONSTRAINED" \| "CUTOFF_PASSED" \| "FULL" \| "LIMITED" \| "OPEN"; policyId: null \| st...` | yes | - |
| `slots.slotStart` | `string` | yes | - |
| `slots.slotEnd` | `string` | yes | - |
| `slots.state` | `"CAPACITY_CONSTRAINED" \| "CUTOFF_PASSED" \| "FULL" \| "LIMITED" \| "OPEN"` | yes | enum: CAPACITY_CONSTRAINED, CUTOFF_PASSED, FULL, LIMITED, OPEN |
| `slots.policyId` | `string` | yes | nullable |
| `slots.policyCode` | `string` | yes | - |
| `slots.maxOrdersPerSlot` | `number` | yes | - |
| `slots.usedOrders` | `number` | yes | - |
| `slots.remainingOrders` | `number` | yes | - |
| `slots.maxUnitsPerSlot` | `number` | yes | - |
| `slots.usedUnits` | `number` | yes | - |
| `slots.remainingUnits` | `number` | yes | - |
| `slots.maxProductionMinutesPerSlot` | `number` | yes | - |
| `slots.usedProductionMinutes` | `number` | yes | - |
| `slots.remainingProductionMinutes` | `number` | yes | - |
| `slots.qualifiedShiftCount` | `number` | yes | - |
| `slots.availableStaffMinutes` | `number` | yes | - |
| `slots.projectedUtilizationPct` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.getAvailableSlots({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/order-planning/slots" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/order-planning/orders

### Create Planned Order

- SDK Method: `sdk.orderPlanning.createPlannedOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[create,confirm]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderNumber` | `string` | no | - |
| `locationId` | `string` | yes | - |
| `customerId` | `string` | no | nullable |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `priceBookId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `currency` | `string` | no | - |
| `taxCents` | `number` | no | - |
| `notes` | `string` | no | nullable |
| `scheduledTargetAt` | `string` | no | nullable |
| `slotWindowStart` | `string` | no | nullable |
| `slotWindowEnd` | `string` | no | nullable |
| `autoPlanProduction` | `boolean` | no | - |
| `createPrepJob` | `boolean` | no | - |
| `autoAssignOperators` | `boolean` | no | - |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `fulfillmentType` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | no | enum: DELIVERY, PICKUP, PREORDER |
| `deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | no | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `deliveryAddressLine1` | `string` | no | nullable |
| `deliveryAddressLine2` | `string` | no | nullable |
| `deliveryCity` | `string` | no | nullable |
| `deliveryState` | `string` | no | nullable |
| `deliveryPostalCode` | `string` | no | nullable |
| `deliveryCountry` | `string` | no | nullable |
| `deliveryInstructions` | `string` | no | nullable |
| `pickupInstructions` | `string` | no | nullable |
| `preparationNotes` | `string` | no | nullable |
| `depositRequiredCents` | `number` | no | - |
| `cashPaymentCents` | `number` | no | - |
| `requireDepositBeforeConfirm` | `boolean` | no | - |
| `overrideCapacity` | `boolean` | no | - |
| `overrideReason` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; isCustom?: boolean; customizationSpecs?: null...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.isCustom` | `boolean` | no | - |
| `lines.customizationSpecs` | `Record<string, unknown>` | no | nullable |
| `lines.customNotes` | `string` | no | nullable |
| `lines.customBomId` | `string` | no | nullable |
| `lines.customRoutingId` | `string` | no | nullable |
| `lines.requestedDueAt` | `string` | no | nullable |
| `lines.requiredSkills` | `string[]` | no | - |
| `lines.estimatedMinutesOverride` | `number` | no | nullable |
| `lines.overrideUnitPriceCents` | `number` | no | nullable |
| `lines.addonSelections` | `{ addonOptionId?: JsonValue; addonGroupId?: JsonValue; groupCode?: JsonValue; optionCode?: JsonValue; quantity?: JsonValue; customNote?: ...` | no | - |
| `lines.addonSelections.addonOptionId` | `JsonValue` | no | - |
| `lines.addonSelections.addonGroupId` | `JsonValue` | no | - |
| `lines.addonSelections.groupCode` | `JsonValue` | no | - |
| `lines.addonSelections.optionCode` | `JsonValue` | no | - |
| `lines.addonSelections.quantity` | `JsonValue` | no | - |
| `lines.addonSelections.customNote` | `JsonValue` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `order` | `{ id: string; orderNumber: string; channel: string; orderType: "CUSTOM" \| "PREORDER" \| "STANDARD"; planningStatus: "AWAITING_RESTOCK" \| "...` | yes | - |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.channel` | `string` | yes | - |
| `order.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `order.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `order.currency` | `string` | yes | - |
| `order.totalCents` | `number` | yes | - |
| `order.paidAmountCents` | `number` | yes | - |
| `order.depositRequiredCents` | `number` | yes | - |
| `order.scheduledTargetAt` | `string` | yes | nullable |
| `order.slotWindowStart` | `string` | yes | nullable |
| `order.slotWindowEnd` | `string` | yes | nullable |
| `order.location` | `{ id: string; code: string; name: string; }` | yes | - |
| `order.location.id` | `string` | yes | - |
| `order.location.code` | `string` | yes | - |
| `order.location.name` | `string` | yes | - |
| `order.customer` | `{ id: string; code: string; name: string; }` | yes | nullable |
| `order.customer.id` | `string` | yes | - |
| `order.customer.code` | `string` | yes | - |
| `order.customer.name` | `string` | yes | - |
| `lines` | `({ id: string; sku: string; name: string; isCustom: boolean; customizationSpecs: unknown; customNotes: null \| string; quantity: number; o...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.customizationSpecs` | `unknown` | yes | - |
| `lines.customNotes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.orderedBaseQty` | `number` | yes | - |
| `lines.reservedBaseQty` | `number` | yes | - |
| `lines.fulfilledBaseQty` | `number` | yes | - |
| `lines.productionRequiredBaseQty` | `number` | yes | - |
| `lines.estimatedProductionMinutes` | `number` | yes | - |
| `lines.requestedDueAt` | `string` | yes | nullable |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.addons` | `({ id: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; chargeScope: "FLAT_PER_LIN...` | yes | - |
| `lines.addons.id` | `string` | yes | - |
| `lines.addons.groupCode` | `string` | yes | - |
| `lines.addons.groupName` | `string` | yes | - |
| `lines.addons.optionCode` | `string` | yes | - |
| `lines.addons.optionName` | `string` | yes | - |
| `lines.addons.quantity` | `number` | yes | - |
| `lines.addons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.addons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.addons.totalPriceDeltaCents` | `number` | yes | - |
| `lines.addons.productionInstructions` | `string` | yes | nullable |
| `capacityReservations` | `({ id: string; status: "ACTIVE" \| "CONSUMED" \| "RELEASED"; slotStart: string; slotEnd: string; reservedOrders: number; reservedUnits: num...` | yes | - |
| `capacityReservations.id` | `string` | yes | - |
| `capacityReservations.status` | `"ACTIVE" \| "CONSUMED" \| "RELEASED"` | yes | enum: ACTIVE, CONSUMED, RELEASED |
| `capacityReservations.slotStart` | `string` | yes | - |
| `capacityReservations.slotEnd` | `string` | yes | - |
| `capacityReservations.reservedOrders` | `number` | yes | - |
| `capacityReservations.reservedUnits` | `number` | yes | - |
| `capacityReservations.reservedMinutes` | `number` | yes | - |
| `capacityReservations.overridden` | `boolean` | yes | - |
| `production` | `{ totalBatches: number; completedBatches: number; qcHoldBatches: number; overallProgressPct: number; batches: ({ id: string; batchNumber:...` | yes | - |
| `production.totalBatches` | `number` | yes | - |
| `production.completedBatches` | `number` | yes | - |
| `production.qcHoldBatches` | `number` | yes | - |
| `production.overallProgressPct` | `number` | yes | - |
| `production.batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `production.batches.id` | `string` | yes | - |
| `production.batches.batchNumber` | `string` | yes | - |
| `production.batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `production.batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `production.batches.plannedOutputQty` | `number` | yes | - |
| `production.batches.actualOutputQty` | `number` | yes | - |
| `production.batches.scheduledStartAt` | `string` | yes | nullable |
| `production.batches.scheduledEndAt` | `string` | yes | nullable |
| `production.batches.completedAt` | `string` | yes | nullable |
| `production.batches.qcReleasedAt` | `string` | yes | nullable |
| `production.batches.progressPct` | `number` | yes | - |
| `production.batches.operationsCount` | `number` | yes | - |
| `production.batches.completedOperationsCount` | `number` | yes | - |
| `fulfillment` | `{ id: string; fulfillmentNumber: string; type: "DELIVERY" \| "PICKUP" \| "PREORDER"; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "P...` | yes | nullable |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `fulfillment.deliveryStage` | `string` | yes | - |
| `fulfillment.trackingCode` | `string` | yes | nullable |
| `fulfillment.depositRequiredCents` | `number` | yes | - |
| `fulfillment.depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `fulfillment.readyAt` | `string` | yes | nullable |
| `fulfillment.deliveredAt` | `string` | yes | nullable |
| `fulfillment.completedAt` | `string` | yes | nullable |
| `fulfillment.staffJobs` | `({ id: string; jobNumber: string; title: string; status: "ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"; targetDueAt: null \| stri...` | yes | - |
| `fulfillment.staffJobs.id` | `string` | yes | - |
| `fulfillment.staffJobs.jobNumber` | `string` | yes | - |
| `fulfillment.staffJobs.title` | `string` | yes | - |
| `fulfillment.staffJobs.status` | `"ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"` | yes | enum: ASSIGNED, CANCELLED, COMPLETED, IN_PROGRESS |
| `fulfillment.staffJobs.targetDueAt` | `string` | yes | nullable |
| `fulfillment.staffJobs.assignedStaffName` | `string` | yes | nullable |
| `fulfillment.notificationsCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.createPlannedOrder({
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "orderType": "CUSTOM",
  "priceBookId": "pricebook_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/orders" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "orderNumber": "string",
  "locationId": "location_01J9XYZ",
  "customerId": "customer_01J9XYZ",
  "orderType": "CUSTOM",
  "priceBookId": "pricebook_01J9XYZ"
}'
```

## POST /api/v1/order-planning/orders/:orderId/plan

### Plan Existing Order

- SDK Method: `sdk.orderPlanning.planExistingOrder`
- Auth Mode: `organization`
- Required Permissions: `order:[update]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `slotWindowStart` | `string` | no | nullable |
| `slotWindowEnd` | `string` | no | nullable |
| `scheduledTargetAt` | `string` | no | nullable |
| `priority` | `"HIGH" \| "LOW" \| "NORMAL" \| "URGENT"` | no | enum: HIGH, LOW, NORMAL, URGENT |
| `autoAssignOperators` | `boolean` | no | - |
| `createPrepJob` | `boolean` | no | - |
| `reserveAvailableStock` | `boolean` | no | - |
| `overrideCapacity` | `boolean` | no | - |
| `overrideReason` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `order` | `{ id: string; orderNumber: string; channel: string; orderType: "CUSTOM" \| "PREORDER" \| "STANDARD"; planningStatus: "AWAITING_RESTOCK" \| "...` | yes | - |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.channel` | `string` | yes | - |
| `order.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `order.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `order.currency` | `string` | yes | - |
| `order.totalCents` | `number` | yes | - |
| `order.paidAmountCents` | `number` | yes | - |
| `order.depositRequiredCents` | `number` | yes | - |
| `order.scheduledTargetAt` | `string` | yes | nullable |
| `order.slotWindowStart` | `string` | yes | nullable |
| `order.slotWindowEnd` | `string` | yes | nullable |
| `order.location` | `{ id: string; code: string; name: string; }` | yes | - |
| `order.location.id` | `string` | yes | - |
| `order.location.code` | `string` | yes | - |
| `order.location.name` | `string` | yes | - |
| `order.customer` | `{ id: string; code: string; name: string; }` | yes | nullable |
| `order.customer.id` | `string` | yes | - |
| `order.customer.code` | `string` | yes | - |
| `order.customer.name` | `string` | yes | - |
| `lines` | `({ id: string; sku: string; name: string; isCustom: boolean; customizationSpecs: unknown; customNotes: null \| string; quantity: number; o...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.customizationSpecs` | `unknown` | yes | - |
| `lines.customNotes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.orderedBaseQty` | `number` | yes | - |
| `lines.reservedBaseQty` | `number` | yes | - |
| `lines.fulfilledBaseQty` | `number` | yes | - |
| `lines.productionRequiredBaseQty` | `number` | yes | - |
| `lines.estimatedProductionMinutes` | `number` | yes | - |
| `lines.requestedDueAt` | `string` | yes | nullable |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.addons` | `({ id: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; chargeScope: "FLAT_PER_LIN...` | yes | - |
| `lines.addons.id` | `string` | yes | - |
| `lines.addons.groupCode` | `string` | yes | - |
| `lines.addons.groupName` | `string` | yes | - |
| `lines.addons.optionCode` | `string` | yes | - |
| `lines.addons.optionName` | `string` | yes | - |
| `lines.addons.quantity` | `number` | yes | - |
| `lines.addons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.addons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.addons.totalPriceDeltaCents` | `number` | yes | - |
| `lines.addons.productionInstructions` | `string` | yes | nullable |
| `capacityReservations` | `({ id: string; status: "ACTIVE" \| "CONSUMED" \| "RELEASED"; slotStart: string; slotEnd: string; reservedOrders: number; reservedUnits: num...` | yes | - |
| `capacityReservations.id` | `string` | yes | - |
| `capacityReservations.status` | `"ACTIVE" \| "CONSUMED" \| "RELEASED"` | yes | enum: ACTIVE, CONSUMED, RELEASED |
| `capacityReservations.slotStart` | `string` | yes | - |
| `capacityReservations.slotEnd` | `string` | yes | - |
| `capacityReservations.reservedOrders` | `number` | yes | - |
| `capacityReservations.reservedUnits` | `number` | yes | - |
| `capacityReservations.reservedMinutes` | `number` | yes | - |
| `capacityReservations.overridden` | `boolean` | yes | - |
| `production` | `{ totalBatches: number; completedBatches: number; qcHoldBatches: number; overallProgressPct: number; batches: ({ id: string; batchNumber:...` | yes | - |
| `production.totalBatches` | `number` | yes | - |
| `production.completedBatches` | `number` | yes | - |
| `production.qcHoldBatches` | `number` | yes | - |
| `production.overallProgressPct` | `number` | yes | - |
| `production.batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `production.batches.id` | `string` | yes | - |
| `production.batches.batchNumber` | `string` | yes | - |
| `production.batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `production.batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `production.batches.plannedOutputQty` | `number` | yes | - |
| `production.batches.actualOutputQty` | `number` | yes | - |
| `production.batches.scheduledStartAt` | `string` | yes | nullable |
| `production.batches.scheduledEndAt` | `string` | yes | nullable |
| `production.batches.completedAt` | `string` | yes | nullable |
| `production.batches.qcReleasedAt` | `string` | yes | nullable |
| `production.batches.progressPct` | `number` | yes | - |
| `production.batches.operationsCount` | `number` | yes | - |
| `production.batches.completedOperationsCount` | `number` | yes | - |
| `fulfillment` | `{ id: string; fulfillmentNumber: string; type: "DELIVERY" \| "PICKUP" \| "PREORDER"; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "P...` | yes | nullable |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `fulfillment.deliveryStage` | `string` | yes | - |
| `fulfillment.trackingCode` | `string` | yes | nullable |
| `fulfillment.depositRequiredCents` | `number` | yes | - |
| `fulfillment.depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `fulfillment.readyAt` | `string` | yes | nullable |
| `fulfillment.deliveredAt` | `string` | yes | nullable |
| `fulfillment.completedAt` | `string` | yes | nullable |
| `fulfillment.staffJobs` | `({ id: string; jobNumber: string; title: string; status: "ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"; targetDueAt: null \| stri...` | yes | - |
| `fulfillment.staffJobs.id` | `string` | yes | - |
| `fulfillment.staffJobs.jobNumber` | `string` | yes | - |
| `fulfillment.staffJobs.title` | `string` | yes | - |
| `fulfillment.staffJobs.status` | `"ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"` | yes | enum: ASSIGNED, CANCELLED, COMPLETED, IN_PROGRESS |
| `fulfillment.staffJobs.targetDueAt` | `string` | yes | nullable |
| `fulfillment.staffJobs.assignedStaffName` | `string` | yes | nullable |
| `fulfillment.notificationsCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.planExistingOrder("orderId", {
  "slotWindowStart": "string",
  "slotWindowEnd": "string",
  "scheduledTargetAt": "2026-12-31T00:00:00.000Z",
  "priority": "HIGH",
  "autoAssignOperators": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/orders/{orderId}/plan" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "slotWindowStart": "string",
  "slotWindowEnd": "string",
  "scheduledTargetAt": "2026-12-31T00:00:00.000Z",
  "priority": "HIGH",
  "autoAssignOperators": true
}'
```

## POST /api/v1/order-planning/orders/:orderId/reschedule

### Reschedule Order Slot

- SDK Method: `sdk.orderPlanning.rescheduleOrderSlot`
- Auth Mode: `organization`
- Required Permissions: `order:[update]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `slotWindowStart` | `string` | yes | - |
| `slotWindowEnd` | `string` | no | nullable |
| `scheduledTargetAt` | `string` | no | nullable |
| `overrideCapacity` | `boolean` | no | - |
| `overrideReason` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `order` | `{ id: string; orderNumber: string; channel: string; orderType: "CUSTOM" \| "PREORDER" \| "STANDARD"; planningStatus: "AWAITING_RESTOCK" \| "...` | yes | - |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.channel` | `string` | yes | - |
| `order.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `order.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `order.currency` | `string` | yes | - |
| `order.totalCents` | `number` | yes | - |
| `order.paidAmountCents` | `number` | yes | - |
| `order.depositRequiredCents` | `number` | yes | - |
| `order.scheduledTargetAt` | `string` | yes | nullable |
| `order.slotWindowStart` | `string` | yes | nullable |
| `order.slotWindowEnd` | `string` | yes | nullable |
| `order.location` | `{ id: string; code: string; name: string; }` | yes | - |
| `order.location.id` | `string` | yes | - |
| `order.location.code` | `string` | yes | - |
| `order.location.name` | `string` | yes | - |
| `order.customer` | `{ id: string; code: string; name: string; }` | yes | nullable |
| `order.customer.id` | `string` | yes | - |
| `order.customer.code` | `string` | yes | - |
| `order.customer.name` | `string` | yes | - |
| `lines` | `({ id: string; sku: string; name: string; isCustom: boolean; customizationSpecs: unknown; customNotes: null \| string; quantity: number; o...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.customizationSpecs` | `unknown` | yes | - |
| `lines.customNotes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.orderedBaseQty` | `number` | yes | - |
| `lines.reservedBaseQty` | `number` | yes | - |
| `lines.fulfilledBaseQty` | `number` | yes | - |
| `lines.productionRequiredBaseQty` | `number` | yes | - |
| `lines.estimatedProductionMinutes` | `number` | yes | - |
| `lines.requestedDueAt` | `string` | yes | nullable |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.addons` | `({ id: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; chargeScope: "FLAT_PER_LIN...` | yes | - |
| `lines.addons.id` | `string` | yes | - |
| `lines.addons.groupCode` | `string` | yes | - |
| `lines.addons.groupName` | `string` | yes | - |
| `lines.addons.optionCode` | `string` | yes | - |
| `lines.addons.optionName` | `string` | yes | - |
| `lines.addons.quantity` | `number` | yes | - |
| `lines.addons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.addons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.addons.totalPriceDeltaCents` | `number` | yes | - |
| `lines.addons.productionInstructions` | `string` | yes | nullable |
| `capacityReservations` | `({ id: string; status: "ACTIVE" \| "CONSUMED" \| "RELEASED"; slotStart: string; slotEnd: string; reservedOrders: number; reservedUnits: num...` | yes | - |
| `capacityReservations.id` | `string` | yes | - |
| `capacityReservations.status` | `"ACTIVE" \| "CONSUMED" \| "RELEASED"` | yes | enum: ACTIVE, CONSUMED, RELEASED |
| `capacityReservations.slotStart` | `string` | yes | - |
| `capacityReservations.slotEnd` | `string` | yes | - |
| `capacityReservations.reservedOrders` | `number` | yes | - |
| `capacityReservations.reservedUnits` | `number` | yes | - |
| `capacityReservations.reservedMinutes` | `number` | yes | - |
| `capacityReservations.overridden` | `boolean` | yes | - |
| `production` | `{ totalBatches: number; completedBatches: number; qcHoldBatches: number; overallProgressPct: number; batches: ({ id: string; batchNumber:...` | yes | - |
| `production.totalBatches` | `number` | yes | - |
| `production.completedBatches` | `number` | yes | - |
| `production.qcHoldBatches` | `number` | yes | - |
| `production.overallProgressPct` | `number` | yes | - |
| `production.batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `production.batches.id` | `string` | yes | - |
| `production.batches.batchNumber` | `string` | yes | - |
| `production.batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `production.batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `production.batches.plannedOutputQty` | `number` | yes | - |
| `production.batches.actualOutputQty` | `number` | yes | - |
| `production.batches.scheduledStartAt` | `string` | yes | nullable |
| `production.batches.scheduledEndAt` | `string` | yes | nullable |
| `production.batches.completedAt` | `string` | yes | nullable |
| `production.batches.qcReleasedAt` | `string` | yes | nullable |
| `production.batches.progressPct` | `number` | yes | - |
| `production.batches.operationsCount` | `number` | yes | - |
| `production.batches.completedOperationsCount` | `number` | yes | - |
| `fulfillment` | `{ id: string; fulfillmentNumber: string; type: "DELIVERY" \| "PICKUP" \| "PREORDER"; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "P...` | yes | nullable |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `fulfillment.deliveryStage` | `string` | yes | - |
| `fulfillment.trackingCode` | `string` | yes | nullable |
| `fulfillment.depositRequiredCents` | `number` | yes | - |
| `fulfillment.depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `fulfillment.readyAt` | `string` | yes | nullable |
| `fulfillment.deliveredAt` | `string` | yes | nullable |
| `fulfillment.completedAt` | `string` | yes | nullable |
| `fulfillment.staffJobs` | `({ id: string; jobNumber: string; title: string; status: "ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"; targetDueAt: null \| stri...` | yes | - |
| `fulfillment.staffJobs.id` | `string` | yes | - |
| `fulfillment.staffJobs.jobNumber` | `string` | yes | - |
| `fulfillment.staffJobs.title` | `string` | yes | - |
| `fulfillment.staffJobs.status` | `"ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"` | yes | enum: ASSIGNED, CANCELLED, COMPLETED, IN_PROGRESS |
| `fulfillment.staffJobs.targetDueAt` | `string` | yes | nullable |
| `fulfillment.staffJobs.assignedStaffName` | `string` | yes | nullable |
| `fulfillment.notificationsCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.rescheduleOrderSlot("orderId", {
  "slotWindowStart": "string",
  "slotWindowEnd": "string",
  "scheduledTargetAt": "2026-12-31T00:00:00.000Z",
  "overrideCapacity": true,
  "overrideReason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/orders/{orderId}/reschedule" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "slotWindowStart": "string",
  "slotWindowEnd": "string",
  "scheduledTargetAt": "2026-12-31T00:00:00.000Z",
  "overrideCapacity": true,
  "overrideReason": "string"
}'
```

## POST /api/v1/order-planning/orders/:orderId/cancel

### Cancel Order Planning

- SDK Method: `sdk.orderPlanning.cancelOrderPlanning`
- Auth Mode: `organization`
- Required Permissions: `order:[cancel]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `order` | `{ id: string; orderNumber: string; channel: string; orderType: "CUSTOM" \| "PREORDER" \| "STANDARD"; planningStatus: "AWAITING_RESTOCK" \| "...` | yes | - |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.channel` | `string` | yes | - |
| `order.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `order.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `order.currency` | `string` | yes | - |
| `order.totalCents` | `number` | yes | - |
| `order.paidAmountCents` | `number` | yes | - |
| `order.depositRequiredCents` | `number` | yes | - |
| `order.scheduledTargetAt` | `string` | yes | nullable |
| `order.slotWindowStart` | `string` | yes | nullable |
| `order.slotWindowEnd` | `string` | yes | nullable |
| `order.location` | `{ id: string; code: string; name: string; }` | yes | - |
| `order.location.id` | `string` | yes | - |
| `order.location.code` | `string` | yes | - |
| `order.location.name` | `string` | yes | - |
| `order.customer` | `{ id: string; code: string; name: string; }` | yes | nullable |
| `order.customer.id` | `string` | yes | - |
| `order.customer.code` | `string` | yes | - |
| `order.customer.name` | `string` | yes | - |
| `lines` | `({ id: string; sku: string; name: string; isCustom: boolean; customizationSpecs: unknown; customNotes: null \| string; quantity: number; o...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.customizationSpecs` | `unknown` | yes | - |
| `lines.customNotes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.orderedBaseQty` | `number` | yes | - |
| `lines.reservedBaseQty` | `number` | yes | - |
| `lines.fulfilledBaseQty` | `number` | yes | - |
| `lines.productionRequiredBaseQty` | `number` | yes | - |
| `lines.estimatedProductionMinutes` | `number` | yes | - |
| `lines.requestedDueAt` | `string` | yes | nullable |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.addons` | `({ id: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; chargeScope: "FLAT_PER_LIN...` | yes | - |
| `lines.addons.id` | `string` | yes | - |
| `lines.addons.groupCode` | `string` | yes | - |
| `lines.addons.groupName` | `string` | yes | - |
| `lines.addons.optionCode` | `string` | yes | - |
| `lines.addons.optionName` | `string` | yes | - |
| `lines.addons.quantity` | `number` | yes | - |
| `lines.addons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.addons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.addons.totalPriceDeltaCents` | `number` | yes | - |
| `lines.addons.productionInstructions` | `string` | yes | nullable |
| `capacityReservations` | `({ id: string; status: "ACTIVE" \| "CONSUMED" \| "RELEASED"; slotStart: string; slotEnd: string; reservedOrders: number; reservedUnits: num...` | yes | - |
| `capacityReservations.id` | `string` | yes | - |
| `capacityReservations.status` | `"ACTIVE" \| "CONSUMED" \| "RELEASED"` | yes | enum: ACTIVE, CONSUMED, RELEASED |
| `capacityReservations.slotStart` | `string` | yes | - |
| `capacityReservations.slotEnd` | `string` | yes | - |
| `capacityReservations.reservedOrders` | `number` | yes | - |
| `capacityReservations.reservedUnits` | `number` | yes | - |
| `capacityReservations.reservedMinutes` | `number` | yes | - |
| `capacityReservations.overridden` | `boolean` | yes | - |
| `production` | `{ totalBatches: number; completedBatches: number; qcHoldBatches: number; overallProgressPct: number; batches: ({ id: string; batchNumber:...` | yes | - |
| `production.totalBatches` | `number` | yes | - |
| `production.completedBatches` | `number` | yes | - |
| `production.qcHoldBatches` | `number` | yes | - |
| `production.overallProgressPct` | `number` | yes | - |
| `production.batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `production.batches.id` | `string` | yes | - |
| `production.batches.batchNumber` | `string` | yes | - |
| `production.batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `production.batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `production.batches.plannedOutputQty` | `number` | yes | - |
| `production.batches.actualOutputQty` | `number` | yes | - |
| `production.batches.scheduledStartAt` | `string` | yes | nullable |
| `production.batches.scheduledEndAt` | `string` | yes | nullable |
| `production.batches.completedAt` | `string` | yes | nullable |
| `production.batches.qcReleasedAt` | `string` | yes | nullable |
| `production.batches.progressPct` | `number` | yes | - |
| `production.batches.operationsCount` | `number` | yes | - |
| `production.batches.completedOperationsCount` | `number` | yes | - |
| `fulfillment` | `{ id: string; fulfillmentNumber: string; type: "DELIVERY" \| "PICKUP" \| "PREORDER"; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "P...` | yes | nullable |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `fulfillment.deliveryStage` | `string` | yes | - |
| `fulfillment.trackingCode` | `string` | yes | nullable |
| `fulfillment.depositRequiredCents` | `number` | yes | - |
| `fulfillment.depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `fulfillment.readyAt` | `string` | yes | nullable |
| `fulfillment.deliveredAt` | `string` | yes | nullable |
| `fulfillment.completedAt` | `string` | yes | nullable |
| `fulfillment.staffJobs` | `({ id: string; jobNumber: string; title: string; status: "ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"; targetDueAt: null \| stri...` | yes | - |
| `fulfillment.staffJobs.id` | `string` | yes | - |
| `fulfillment.staffJobs.jobNumber` | `string` | yes | - |
| `fulfillment.staffJobs.title` | `string` | yes | - |
| `fulfillment.staffJobs.status` | `"ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"` | yes | enum: ASSIGNED, CANCELLED, COMPLETED, IN_PROGRESS |
| `fulfillment.staffJobs.targetDueAt` | `string` | yes | nullable |
| `fulfillment.staffJobs.assignedStaffName` | `string` | yes | nullable |
| `fulfillment.notificationsCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.cancelOrderPlanning("orderId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/orders/{orderId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/order-planning/orders/:orderId/tracking

### Get Order Tracking Timeline

- SDK Method: `sdk.orderPlanning.getOrderTrackingTimeline`
- Auth Mode: `organization`
- Required Permissions: `order:[read]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `order` | `{ id: string; orderNumber: string; channel: string; orderType: "CUSTOM" \| "PREORDER" \| "STANDARD"; planningStatus: "AWAITING_RESTOCK" \| "...` | yes | - |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.channel` | `string` | yes | - |
| `order.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `order.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `order.currency` | `string` | yes | - |
| `order.totalCents` | `number` | yes | - |
| `order.paidAmountCents` | `number` | yes | - |
| `order.depositRequiredCents` | `number` | yes | - |
| `order.scheduledTargetAt` | `string` | yes | nullable |
| `order.slotWindowStart` | `string` | yes | nullable |
| `order.slotWindowEnd` | `string` | yes | nullable |
| `order.location` | `{ id: string; code: string; name: string; }` | yes | - |
| `order.location.id` | `string` | yes | - |
| `order.location.code` | `string` | yes | - |
| `order.location.name` | `string` | yes | - |
| `order.customer` | `{ id: string; code: string; name: string; }` | yes | nullable |
| `order.customer.id` | `string` | yes | - |
| `order.customer.code` | `string` | yes | - |
| `order.customer.name` | `string` | yes | - |
| `lines` | `({ id: string; sku: string; name: string; isCustom: boolean; customizationSpecs: unknown; customNotes: null \| string; quantity: number; o...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.customizationSpecs` | `unknown` | yes | - |
| `lines.customNotes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.orderedBaseQty` | `number` | yes | - |
| `lines.reservedBaseQty` | `number` | yes | - |
| `lines.fulfilledBaseQty` | `number` | yes | - |
| `lines.productionRequiredBaseQty` | `number` | yes | - |
| `lines.estimatedProductionMinutes` | `number` | yes | - |
| `lines.requestedDueAt` | `string` | yes | nullable |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.addons` | `({ id: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; chargeScope: "FLAT_PER_LIN...` | yes | - |
| `lines.addons.id` | `string` | yes | - |
| `lines.addons.groupCode` | `string` | yes | - |
| `lines.addons.groupName` | `string` | yes | - |
| `lines.addons.optionCode` | `string` | yes | - |
| `lines.addons.optionName` | `string` | yes | - |
| `lines.addons.quantity` | `number` | yes | - |
| `lines.addons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.addons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.addons.totalPriceDeltaCents` | `number` | yes | - |
| `lines.addons.productionInstructions` | `string` | yes | nullable |
| `capacityReservations` | `({ id: string; status: "ACTIVE" \| "CONSUMED" \| "RELEASED"; slotStart: string; slotEnd: string; reservedOrders: number; reservedUnits: num...` | yes | - |
| `capacityReservations.id` | `string` | yes | - |
| `capacityReservations.status` | `"ACTIVE" \| "CONSUMED" \| "RELEASED"` | yes | enum: ACTIVE, CONSUMED, RELEASED |
| `capacityReservations.slotStart` | `string` | yes | - |
| `capacityReservations.slotEnd` | `string` | yes | - |
| `capacityReservations.reservedOrders` | `number` | yes | - |
| `capacityReservations.reservedUnits` | `number` | yes | - |
| `capacityReservations.reservedMinutes` | `number` | yes | - |
| `capacityReservations.overridden` | `boolean` | yes | - |
| `production` | `{ totalBatches: number; completedBatches: number; qcHoldBatches: number; overallProgressPct: number; batches: ({ id: string; batchNumber:...` | yes | - |
| `production.totalBatches` | `number` | yes | - |
| `production.completedBatches` | `number` | yes | - |
| `production.qcHoldBatches` | `number` | yes | - |
| `production.overallProgressPct` | `number` | yes | - |
| `production.batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `production.batches.id` | `string` | yes | - |
| `production.batches.batchNumber` | `string` | yes | - |
| `production.batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `production.batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `production.batches.plannedOutputQty` | `number` | yes | - |
| `production.batches.actualOutputQty` | `number` | yes | - |
| `production.batches.scheduledStartAt` | `string` | yes | nullable |
| `production.batches.scheduledEndAt` | `string` | yes | nullable |
| `production.batches.completedAt` | `string` | yes | nullable |
| `production.batches.qcReleasedAt` | `string` | yes | nullable |
| `production.batches.progressPct` | `number` | yes | - |
| `production.batches.operationsCount` | `number` | yes | - |
| `production.batches.completedOperationsCount` | `number` | yes | - |
| `fulfillment` | `{ id: string; fulfillmentNumber: string; type: "DELIVERY" \| "PICKUP" \| "PREORDER"; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "P...` | yes | nullable |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `fulfillment.deliveryStage` | `string` | yes | - |
| `fulfillment.trackingCode` | `string` | yes | nullable |
| `fulfillment.depositRequiredCents` | `number` | yes | - |
| `fulfillment.depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `fulfillment.readyAt` | `string` | yes | nullable |
| `fulfillment.deliveredAt` | `string` | yes | nullable |
| `fulfillment.completedAt` | `string` | yes | nullable |
| `fulfillment.staffJobs` | `({ id: string; jobNumber: string; title: string; status: "ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"; targetDueAt: null \| stri...` | yes | - |
| `fulfillment.staffJobs.id` | `string` | yes | - |
| `fulfillment.staffJobs.jobNumber` | `string` | yes | - |
| `fulfillment.staffJobs.title` | `string` | yes | - |
| `fulfillment.staffJobs.status` | `"ASSIGNED" \| "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS"` | yes | enum: ASSIGNED, CANCELLED, COMPLETED, IN_PROGRESS |
| `fulfillment.staffJobs.targetDueAt` | `string` | yes | nullable |
| `fulfillment.staffJobs.assignedStaffName` | `string` | yes | nullable |
| `fulfillment.notificationsCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.getOrderTrackingTimeline("orderId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/order-planning/orders/{orderId}/tracking" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/order-planning/workload

### Get Workload Overview

- SDK Method: `sdk.orderPlanning.getWorkloadOverview`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `workCenterId` | `string` | no | - |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `requiredSkills` | `string \| string[]` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `window` | `{ from: string; to: string; }` | yes | - |
| `window.from` | `string` | yes | - |
| `window.to` | `string` | yes | - |
| `maxStaffUtilizationPct` | `number` | yes | - |
| `staff` | `({ staffId: string; displayName: string; employeeCode: null \| string; skills: string[]; matchesRequiredSkills: boolean; shiftCount: numbe...` | yes | - |
| `staff.staffId` | `string` | yes | - |
| `staff.displayName` | `string` | yes | - |
| `staff.employeeCode` | `string` | yes | nullable |
| `staff.skills` | `string[]` | yes | - |
| `staff.matchesRequiredSkills` | `boolean` | yes | - |
| `staff.shiftCount` | `number` | yes | - |
| `staff.grossShiftMinutes` | `number` | yes | - |
| `staff.timeOffMinutes` | `number` | yes | - |
| `staff.netShiftMinutes` | `number` | yes | - |
| `staff.assignedWorkItemMinutes` | `number` | yes | - |
| `staff.assignedOperationMinutes` | `number` | yes | - |
| `staff.assignedJobCount` | `number` | yes | - |
| `staff.assignedJobEstimatedMinutes` | `number` | yes | - |
| `staff.totalAssignedMinutes` | `number` | yes | - |
| `staff.remainingMinutes` | `number` | yes | - |
| `staff.utilizationPct` | `number` | yes | - |
| `staff.overloaded` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.getWorkloadOverview({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/order-planning/workload" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/order-planning/workload/assign

### Assign Balanced Load

- SDK Method: `sdk.orderPlanning.assignBalancedLoad`
- Auth Mode: `organization`
- Required Permissions: `staffJob:[assign]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderId` | `string` | no | - |
| `workCenterId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `operationIds` | `string[]` | no | - |
| `staffJobIds` | `string[]` | no | - |
| `workItemIds` | `string[]` | no | - |
| `preferredStaffId` | `string` | no | nullable |
| `requiredSkills` | `string[]` | no | - |
| `maxUtilizationPct` | `number` | no | - |
| `overrideCapacity` | `boolean` | no | - |
| `overrideReason` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `assignedCount` | `number` | yes | - |
| `assignments` | `({ targetType: "ProductionOperation" \| "StaffJob" \| "WorkItem"; targetId: string; assignedStaffId: string; assignedStaffName: string; pro...` | yes | - |
| `assignments.targetType` | `"ProductionOperation" \| "StaffJob" \| "WorkItem"` | yes | enum: ProductionOperation, StaffJob, WorkItem |
| `assignments.targetId` | `string` | yes | - |
| `assignments.assignedStaffId` | `string` | yes | - |
| `assignments.assignedStaffName` | `string` | yes | - |
| `assignments.projectedUtilizationPct` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.assignBalancedLoad({
  "orderId": "order_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "operationIds": [
    "string"
  ],
  "staffJobIds": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/workload/assign" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "orderId": "order_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "operationIds": [
    "string"
  ],
  "staffJobIds": [
    "string"
  ]
}'
```

## GET /api/v1/order-planning/orders/:orderId/preorder-workflow

### Get Preorder Workflow Status

- SDK Method: `sdk.orderPlanning.getPreorderWorkflowStatus`
- Auth Mode: `organization`
- Required Permissions: `order:[read]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `orderId` | `string` | yes | - |
| `orderNumber` | `string` | yes | - |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `workflowId` | `string` | yes | - |
| `stage` | `"AWAITING_DEPOSIT" \| "AWAITING_RESTOCK" \| "CANCELLED" \| "INITIALIZING" \| "IN_PRODUCTION" \| "MANUAL_QUEUE" \| "MATERIALS_READY" \| "READY"` | yes | enum: AWAITING_DEPOSIT, AWAITING_RESTOCK, CANCELLED, INITIALIZING, IN_PRODUCTION, MANUAL_QUEUE, MATERIALS_READY, READY |
| `materialsReady` | `boolean` | yes | - |
| `shortfalls` | `{ componentItemId: string; sku: string; name: string; requiredQty: number; availableQty: number; shortfallQty: number; }[]` | yes | - |
| `shortfalls.componentItemId` | `string` | yes | - |
| `shortfalls.sku` | `string` | yes | - |
| `shortfalls.name` | `string` | yes | - |
| `shortfalls.requiredQty` | `number` | yes | - |
| `shortfalls.availableQty` | `number` | yes | - |
| `shortfalls.shortfallQty` | `number` | yes | - |
| `batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `batches.id` | `string` | yes | - |
| `batches.batchNumber` | `string` | yes | - |
| `batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `batches.plannedOutputQty` | `number` | yes | - |
| `batches.actualOutputQty` | `number` | yes | - |
| `workItems` | `({ id: string; itemNumber: string; title: string; status: string; assignedStaffId: null \| string; assignedStaffName: null \| string; staff...` | yes | - |
| `workItems.id` | `string` | yes | - |
| `workItems.itemNumber` | `string` | yes | - |
| `workItems.title` | `string` | yes | - |
| `workItems.status` | `string` | yes | - |
| `workItems.assignedStaffId` | `string` | yes | nullable |
| `workItems.assignedStaffName` | `string` | yes | nullable |
| `workItems.staffShiftId` | `string` | yes | nullable |
| `workItems.staffShiftNumber` | `string` | yes | nullable |
| `workItems.estimatedMinutes` | `number` | yes | - |
| `workItems.scheduledStartAt` | `string` | yes | nullable |
| `workItems.scheduledEndAt` | `string` | yes | nullable |
| `assignedShifts` | `({ id: string; shiftNumber: string; staffId: null \| string; staffName: null \| string; status: string; startAt: string; endAt: string; pla...` | yes | - |
| `assignedShifts.id` | `string` | yes | - |
| `assignedShifts.shiftNumber` | `string` | yes | - |
| `assignedShifts.staffId` | `string` | yes | nullable |
| `assignedShifts.staffName` | `string` | yes | nullable |
| `assignedShifts.status` | `string` | yes | - |
| `assignedShifts.startAt` | `string` | yes | - |
| `assignedShifts.endAt` | `string` | yes | - |
| `assignedShifts.plannedWorkMinutes` | `number` | yes | - |
| `temporalState` | `unknown` | yes | - |
| `workflowRun` | `{ workflowId: string; status: string; startedAt: null \| string; completedAt: null \| string; }` | yes | nullable |
| `workflowRun.workflowId` | `string` | yes | - |
| `workflowRun.status` | `string` | yes | - |
| `workflowRun.startedAt` | `string` | yes | nullable |
| `workflowRun.completedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.getPreorderWorkflowStatus("orderId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/order-planning/orders/{orderId}/preorder-workflow" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/order-planning/orders/:orderId/restock-resume

### Restock And Resume Preorder

- SDK Method: `sdk.orderPlanning.restockAndResumePreorder`
- Auth Mode: `organization`
- Required Permissions: `order:[update]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `adjustments` | `{ itemId: string; quantityDelta: number; reason?: string; }[]` | no | - |
| `adjustments.itemId` | `string` | yes | - |
| `adjustments.quantityDelta` | `number` | yes | - |
| `adjustments.reason` | `string` | no | - |
| `autoAssignOperators` | `boolean` | no | - |
| `autoCreateShifts` | `boolean` | no | - |
| `maxUtilizationPct` | `number` | no | - |
| `overrideCapacity` | `boolean` | no | - |
| `overrideReason` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `resumed` | `boolean` | yes | - |
| `materialsReady` | `boolean` | yes | - |
| `shortfalls` | `{ componentItemId: string; sku: string; name: string; requiredQty: number; availableQty: number; shortfallQty: number; }[]` | yes | - |
| `shortfalls.componentItemId` | `string` | yes | - |
| `shortfalls.sku` | `string` | yes | - |
| `shortfalls.name` | `string` | yes | - |
| `shortfalls.requiredQty` | `number` | yes | - |
| `shortfalls.availableQty` | `number` | yes | - |
| `shortfalls.shortfallQty` | `number` | yes | - |
| `overview` | `{ organizationId: string; orderId: string; orderNumber: string; orderType: "CUSTOM" \| "PREORDER" \| "STANDARD"; planningStatus: "AWAITING_...` | yes | - |
| `overview.organizationId` | `string` | yes | - |
| `overview.orderId` | `string` | yes | - |
| `overview.orderNumber` | `string` | yes | - |
| `overview.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `overview.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `overview.workflowId` | `string` | yes | - |
| `overview.stage` | `"AWAITING_DEPOSIT" \| "AWAITING_RESTOCK" \| "CANCELLED" \| "INITIALIZING" \| "IN_PRODUCTION" \| "MANUAL_QUEUE" \| "MATERIALS_READY" \| "READY"` | yes | enum: AWAITING_DEPOSIT, AWAITING_RESTOCK, CANCELLED, INITIALIZING, IN_PRODUCTION, MANUAL_QUEUE, MATERIALS_READY, READY |
| `overview.materialsReady` | `boolean` | yes | - |
| `overview.shortfalls` | `{ componentItemId: string; sku: string; name: string; requiredQty: number; availableQty: number; shortfallQty: number; }[]` | yes | - |
| `overview.shortfalls.componentItemId` | `string` | yes | - |
| `overview.shortfalls.sku` | `string` | yes | - |
| `overview.shortfalls.name` | `string` | yes | - |
| `overview.shortfalls.requiredQty` | `number` | yes | - |
| `overview.shortfalls.availableQty` | `number` | yes | - |
| `overview.shortfalls.shortfallQty` | `number` | yes | - |
| `overview.batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `overview.batches.id` | `string` | yes | - |
| `overview.batches.batchNumber` | `string` | yes | - |
| `overview.batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `overview.batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `overview.batches.plannedOutputQty` | `number` | yes | - |
| `overview.batches.actualOutputQty` | `number` | yes | - |
| `overview.workItems` | `({ id: string; itemNumber: string; title: string; status: string; assignedStaffId: null \| string; assignedStaffName: null \| string; staff...` | yes | - |
| `overview.workItems.id` | `string` | yes | - |
| `overview.workItems.itemNumber` | `string` | yes | - |
| `overview.workItems.title` | `string` | yes | - |
| `overview.workItems.status` | `string` | yes | - |
| `overview.workItems.assignedStaffId` | `string` | yes | nullable |
| `overview.workItems.assignedStaffName` | `string` | yes | nullable |
| `overview.workItems.staffShiftId` | `string` | yes | nullable |
| `overview.workItems.staffShiftNumber` | `string` | yes | nullable |
| `overview.workItems.estimatedMinutes` | `number` | yes | - |
| `overview.workItems.scheduledStartAt` | `string` | yes | nullable |
| `overview.workItems.scheduledEndAt` | `string` | yes | nullable |
| `overview.assignedShifts` | `({ id: string; shiftNumber: string; staffId: null \| string; staffName: null \| string; status: string; startAt: string; endAt: string; pla...` | yes | - |
| `overview.assignedShifts.id` | `string` | yes | - |
| `overview.assignedShifts.shiftNumber` | `string` | yes | - |
| `overview.assignedShifts.staffId` | `string` | yes | nullable |
| `overview.assignedShifts.staffName` | `string` | yes | nullable |
| `overview.assignedShifts.status` | `string` | yes | - |
| `overview.assignedShifts.startAt` | `string` | yes | - |
| `overview.assignedShifts.endAt` | `string` | yes | - |
| `overview.assignedShifts.plannedWorkMinutes` | `number` | yes | - |
| `overview.temporalState` | `unknown` | yes | - |
| `overview.workflowRun` | `{ workflowId: string; status: string; startedAt: null \| string; completedAt: null \| string; }` | yes | nullable |
| `overview.workflowRun.workflowId` | `string` | yes | - |
| `overview.workflowRun.status` | `string` | yes | - |
| `overview.workflowRun.startedAt` | `string` | yes | nullable |
| `overview.workflowRun.completedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.restockAndResumePreorder("orderId", {
  "locationId": "location_01J9XYZ",
  "adjustments": [
    {
      "itemId": "item_01J9XYZ",
      "quantityDelta": 10,
      "reason": "string"
    }
  ],
  "autoAssignOperators": true,
  "autoCreateShifts": true,
  "maxUtilizationPct": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/orders/{orderId}/restock-resume" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "adjustments": [
    {
      "itemId": "item_01J9XYZ",
      "quantityDelta": 10,
      "reason": "string"
    }
  ],
  "autoAssignOperators": true,
  "autoCreateShifts": true,
  "maxUtilizationPct": 1
}'
```

## POST /api/v1/order-planning/orders/:orderId/schedule-production

### Schedule Preorder Production

- SDK Method: `sdk.orderPlanning.schedulePreorderProduction`
- Auth Mode: `organization`
- Required Permissions: `production:[schedule]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `startAt` | `string` | no | nullable |
| `autoAssignOperators` | `boolean` | no | - |
| `autoCreateShifts` | `boolean` | no | - |
| `createPrepJob` | `boolean` | no | - |
| `requiredSkills` | `string[]` | no | - |
| `maxUtilizationPct` | `number` | no | - |
| `rebalance` | `boolean` | no | - |
| `overrideCapacity` | `boolean` | no | - |
| `overrideReason` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `overview` | `{ organizationId: string; orderId: string; orderNumber: string; orderType: "CUSTOM" \| "PREORDER" \| "STANDARD"; planningStatus: "AWAITING_...` | yes | - |
| `overview.organizationId` | `string` | yes | - |
| `overview.orderId` | `string` | yes | - |
| `overview.orderNumber` | `string` | yes | - |
| `overview.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `overview.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `overview.workflowId` | `string` | yes | - |
| `overview.stage` | `"AWAITING_DEPOSIT" \| "AWAITING_RESTOCK" \| "CANCELLED" \| "INITIALIZING" \| "IN_PRODUCTION" \| "MANUAL_QUEUE" \| "MATERIALS_READY" \| "READY"` | yes | enum: AWAITING_DEPOSIT, AWAITING_RESTOCK, CANCELLED, INITIALIZING, IN_PRODUCTION, MANUAL_QUEUE, MATERIALS_READY, READY |
| `overview.materialsReady` | `boolean` | yes | - |
| `overview.shortfalls` | `{ componentItemId: string; sku: string; name: string; requiredQty: number; availableQty: number; shortfallQty: number; }[]` | yes | - |
| `overview.shortfalls.componentItemId` | `string` | yes | - |
| `overview.shortfalls.sku` | `string` | yes | - |
| `overview.shortfalls.name` | `string` | yes | - |
| `overview.shortfalls.requiredQty` | `number` | yes | - |
| `overview.shortfalls.availableQty` | `number` | yes | - |
| `overview.shortfalls.shortfallQty` | `number` | yes | - |
| `overview.batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `overview.batches.id` | `string` | yes | - |
| `overview.batches.batchNumber` | `string` | yes | - |
| `overview.batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `overview.batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `overview.batches.plannedOutputQty` | `number` | yes | - |
| `overview.batches.actualOutputQty` | `number` | yes | - |
| `overview.workItems` | `({ id: string; itemNumber: string; title: string; status: string; assignedStaffId: null \| string; assignedStaffName: null \| string; staff...` | yes | - |
| `overview.workItems.id` | `string` | yes | - |
| `overview.workItems.itemNumber` | `string` | yes | - |
| `overview.workItems.title` | `string` | yes | - |
| `overview.workItems.status` | `string` | yes | - |
| `overview.workItems.assignedStaffId` | `string` | yes | nullable |
| `overview.workItems.assignedStaffName` | `string` | yes | nullable |
| `overview.workItems.staffShiftId` | `string` | yes | nullable |
| `overview.workItems.staffShiftNumber` | `string` | yes | nullable |
| `overview.workItems.estimatedMinutes` | `number` | yes | - |
| `overview.workItems.scheduledStartAt` | `string` | yes | nullable |
| `overview.workItems.scheduledEndAt` | `string` | yes | nullable |
| `overview.assignedShifts` | `({ id: string; shiftNumber: string; staffId: null \| string; staffName: null \| string; status: string; startAt: string; endAt: string; pla...` | yes | - |
| `overview.assignedShifts.id` | `string` | yes | - |
| `overview.assignedShifts.shiftNumber` | `string` | yes | - |
| `overview.assignedShifts.staffId` | `string` | yes | nullable |
| `overview.assignedShifts.staffName` | `string` | yes | nullable |
| `overview.assignedShifts.status` | `string` | yes | - |
| `overview.assignedShifts.startAt` | `string` | yes | - |
| `overview.assignedShifts.endAt` | `string` | yes | - |
| `overview.assignedShifts.plannedWorkMinutes` | `number` | yes | - |
| `overview.temporalState` | `unknown` | yes | - |
| `overview.workflowRun` | `{ workflowId: string; status: string; startedAt: null \| string; completedAt: null \| string; }` | yes | nullable |
| `overview.workflowRun.workflowId` | `string` | yes | - |
| `overview.workflowRun.status` | `string` | yes | - |
| `overview.workflowRun.startedAt` | `string` | yes | nullable |
| `overview.workflowRun.completedAt` | `string` | yes | nullable |
| `assignedTasks` | `({ workItemId: string; itemNumber: string; title: string; status: string; estimatedMinutes: number; scheduledStartAt: null \| string; sche...` | yes | - |
| `assignedTasks.workItemId` | `string` | yes | - |
| `assignedTasks.itemNumber` | `string` | yes | - |
| `assignedTasks.title` | `string` | yes | - |
| `assignedTasks.status` | `string` | yes | - |
| `assignedTasks.estimatedMinutes` | `number` | yes | - |
| `assignedTasks.scheduledStartAt` | `string` | yes | nullable |
| `assignedTasks.scheduledEndAt` | `string` | yes | nullable |
| `assignedTasks.productionBatchId` | `string` | yes | nullable |
| `assignedTasks.productionOperationId` | `string` | yes | nullable |
| `assignedTasks.assignedStaffId` | `string` | yes | nullable |
| `assignedTasks.assignedStaffName` | `string` | yes | nullable |
| `assignedTasks.staffShiftId` | `string` | yes | nullable |
| `assignedTasks.staffShiftNumber` | `string` | yes | nullable |
| `assignedTasks.shiftAutoCreated` | `boolean` | yes | - |
| `assignedTasks.projectedUtilizationPct` | `number` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.schedulePreorderProduction("orderId", {
  "startAt": "2026-12-31T00:00:00.000Z",
  "autoAssignOperators": true,
  "autoCreateShifts": true,
  "createPrepJob": true,
  "requiredSkills": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/orders/{orderId}/schedule-production" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "startAt": "2026-12-31T00:00:00.000Z",
  "autoAssignOperators": true,
  "autoCreateShifts": true,
  "createPrepJob": true,
  "requiredSkills": [
    "string"
  ]
}'
```

## POST /api/v1/order-planning/orders/:orderId/complete-production

### Complete Preorder Production

- SDK Method: `sdk.orderPlanning.completePreorderProduction`
- Auth Mode: `organization`
- Required Permissions: `production:[complete]`
- Controller: `OrderPlanningController` (`apps/api/src/order-planning/order-planning.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `actualOutputQty` | `number` | no | - |
| `waivePendingQcCheckpoints` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `orderId` | `string` | yes | - |
| `orderNumber` | `string` | yes | - |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `workflowId` | `string` | yes | - |
| `stage` | `"AWAITING_DEPOSIT" \| "AWAITING_RESTOCK" \| "CANCELLED" \| "INITIALIZING" \| "IN_PRODUCTION" \| "MANUAL_QUEUE" \| "MATERIALS_READY" \| "READY"` | yes | enum: AWAITING_DEPOSIT, AWAITING_RESTOCK, CANCELLED, INITIALIZING, IN_PRODUCTION, MANUAL_QUEUE, MATERIALS_READY, READY |
| `materialsReady` | `boolean` | yes | - |
| `shortfalls` | `{ componentItemId: string; sku: string; name: string; requiredQty: number; availableQty: number; shortfallQty: number; }[]` | yes | - |
| `shortfalls.componentItemId` | `string` | yes | - |
| `shortfalls.sku` | `string` | yes | - |
| `shortfalls.name` | `string` | yes | - |
| `shortfalls.requiredQty` | `number` | yes | - |
| `shortfalls.availableQty` | `number` | yes | - |
| `shortfalls.shortfallQty` | `number` | yes | - |
| `batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `batches.id` | `string` | yes | - |
| `batches.batchNumber` | `string` | yes | - |
| `batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `batches.plannedOutputQty` | `number` | yes | - |
| `batches.actualOutputQty` | `number` | yes | - |
| `workItems` | `({ id: string; itemNumber: string; title: string; status: string; assignedStaffId: null \| string; assignedStaffName: null \| string; staff...` | yes | - |
| `workItems.id` | `string` | yes | - |
| `workItems.itemNumber` | `string` | yes | - |
| `workItems.title` | `string` | yes | - |
| `workItems.status` | `string` | yes | - |
| `workItems.assignedStaffId` | `string` | yes | nullable |
| `workItems.assignedStaffName` | `string` | yes | nullable |
| `workItems.staffShiftId` | `string` | yes | nullable |
| `workItems.staffShiftNumber` | `string` | yes | nullable |
| `workItems.estimatedMinutes` | `number` | yes | - |
| `workItems.scheduledStartAt` | `string` | yes | nullable |
| `workItems.scheduledEndAt` | `string` | yes | nullable |
| `assignedShifts` | `({ id: string; shiftNumber: string; staffId: null \| string; staffName: null \| string; status: string; startAt: string; endAt: string; pla...` | yes | - |
| `assignedShifts.id` | `string` | yes | - |
| `assignedShifts.shiftNumber` | `string` | yes | - |
| `assignedShifts.staffId` | `string` | yes | nullable |
| `assignedShifts.staffName` | `string` | yes | nullable |
| `assignedShifts.status` | `string` | yes | - |
| `assignedShifts.startAt` | `string` | yes | - |
| `assignedShifts.endAt` | `string` | yes | - |
| `assignedShifts.plannedWorkMinutes` | `number` | yes | - |
| `temporalState` | `unknown` | yes | - |
| `workflowRun` | `{ workflowId: string; status: string; startedAt: null \| string; completedAt: null \| string; }` | yes | nullable |
| `workflowRun.workflowId` | `string` | yes | - |
| `workflowRun.status` | `string` | yes | - |
| `workflowRun.startedAt` | `string` | yes | nullable |
| `workflowRun.completedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.orderPlanning.completePreorderProduction("orderId", {
  "actualOutputQty": 10,
  "waivePendingQcCheckpoints": true,
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/order-planning/orders/{orderId}/complete-production" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "actualOutputQty": 10,
  "waivePendingQcCheckpoints": true,
  "notes": "string"
}'
```
