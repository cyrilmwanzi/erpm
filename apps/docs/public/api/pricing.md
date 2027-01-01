# Pricing Engine API Reference

> Scace REST API namespace `sdk.pricing` (Sales & Commerce) — 20 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.pricing`
- HTML URL: https://docs.scace.io/api/pricing
- Markdown URL: https://docs.scace.io/api/pricing.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/pricing/quote` | `sdk.pricing.calculateQuote` | organization |
| POST | `/api/v1/pricing/simulate` | `sdk.pricing.simulateQuote` | organization |
| GET | `/api/v1/pricing/items/:itemId/options` | `sdk.pricing.getItemPricingOptions` | organization |
| POST | `/api/v1/pricing/items/:itemId/packs` | `sdk.pricing.createItemPack` | organization |
| PATCH | `/api/v1/pricing/packs/:packId` | `sdk.pricing.updateItemPack` | organization |
| DELETE | `/api/v1/pricing/packs/:packId` | `sdk.pricing.deleteItemPack` | organization |
| GET | `/api/v1/pricing/items/:itemId/bundle` | `sdk.pricing.getBundleComponents` | organization |
| PUT | `/api/v1/pricing/items/:itemId/bundle` | `sdk.pricing.setBundleComponents` | organization |
| POST | `/api/v1/pricing/items/:itemId/service-plans` | `sdk.pricing.createServicePlan` | organization |
| PATCH | `/api/v1/pricing/service-plans/:planId` | `sdk.pricing.updateServicePlan` | organization |
| POST | `/api/v1/pricing/price-books` | `sdk.pricing.createPriceBook` | organization |
| GET | `/api/v1/pricing/price-books` | `sdk.pricing.listPriceBooks` | organization |
| GET | `/api/v1/pricing/price-books/:priceBookId` | `sdk.pricing.getPriceBook` | organization |
| PATCH | `/api/v1/pricing/price-books/:priceBookId` | `sdk.pricing.updatePriceBook` | organization |
| POST | `/api/v1/pricing/price-books/:priceBookId/rules` | `sdk.pricing.createPriceRule` | organization |
| PATCH | `/api/v1/pricing/rules/:ruleId` | `sdk.pricing.updatePriceRule` | organization |
| DELETE | `/api/v1/pricing/rules/:ruleId` | `sdk.pricing.deletePriceRule` | organization |
| POST | `/api/v1/pricing/discounts` | `sdk.pricing.createDiscountRule` | organization |
| GET | `/api/v1/pricing/discounts` | `sdk.pricing.listDiscountRules` | organization |
| PATCH | `/api/v1/pricing/discounts/:discountId` | `sdk.pricing.updateDiscountRule` | organization |

## POST /api/v1/pricing/quote

### Calculate Quote

- SDK Method: `sdk.pricing.calculateQuote`
- Auth Mode: `organization`
- Required Permissions: `pricing:[quote]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `direction` | `"PURCHASE" \| "SALES"` | no | enum: PURCHASE, SALES |
| `currency` | `string` | no | - |
| `priceBookId` | `string` | no | nullable |
| `customerSegment` | `string` | no | nullable |
| `externalAccountId` | `string` | no | nullable |
| `supplierId` | `string` | no | nullable |
| `channel` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `atDate` | `string` | no | nullable |
| `customContext` | `Record<string, unknown>` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; overrideUnitPriceCents?: null \| number; addon...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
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
| `direction` | `"PURCHASE" \| "SALES"` | yes | enum: PURCHASE, SALES |
| `currency` | `string` | yes | - |
| `evaluatedAt` | `string` | yes | - |
| `customerSegment` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `supplierId` | `string` | yes | nullable |
| `promoCodes` | `string[]` | yes | - |
| `lines` | `({ itemId: string; sku: string; name: string; type: string; variantKind: string; parentItemId: null \| string; pricingInheritedFromParent:...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.type` | `string` | yes | - |
| `lines.variantKind` | `string` | yes | - |
| `lines.parentItemId` | `string` | yes | nullable |
| `lines.pricingInheritedFromParent` | `boolean` | yes | - |
| `lines.variantAttributes` | `({ optionId: string; optionCode: string; optionName: string; optionValueId: string; valueCode: string; valueLabel: string; swatchHex: nul...` | yes | - |
| `lines.variantAttributes.optionId` | `string` | yes | - |
| `lines.variantAttributes.optionCode` | `string` | yes | - |
| `lines.variantAttributes.optionName` | `string` | yes | - |
| `lines.variantAttributes.optionValueId` | `string` | yes | - |
| `lines.variantAttributes.valueCode` | `string` | yes | - |
| `lines.variantAttributes.valueLabel` | `string` | yes | - |
| `lines.variantAttributes.swatchHex` | `string` | yes | nullable |
| `lines.packId` | `string` | yes | nullable |
| `lines.packCode` | `string` | yes | nullable |
| `lines.unitOfMeasure` | `string` | yes | - |
| `lines.unitsPerPack` | `number` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.totalBaseUnits` | `number` | yes | - |
| `lines.servicePlanId` | `string` | yes | nullable |
| `lines.servicePlanSummary` | `{ code: string; name: string; planType: string; billingCycle: string; includedUnits: number; unitLabel: string; setupFeeCents: number; ov...` | yes | nullable |
| `lines.servicePlanSummary.code` | `string` | yes | - |
| `lines.servicePlanSummary.name` | `string` | yes | - |
| `lines.servicePlanSummary.planType` | `string` | yes | - |
| `lines.servicePlanSummary.billingCycle` | `string` | yes | - |
| `lines.servicePlanSummary.includedUnits` | `number` | yes | - |
| `lines.servicePlanSummary.unitLabel` | `string` | yes | - |
| `lines.servicePlanSummary.setupFeeCents` | `number` | yes | - |
| `lines.servicePlanSummary.overageUnitPriceCents` | `number` | yes | nullable |
| `lines.bundleBreakdown` | `{ componentItemId: string; componentSku: string; componentName: string; quantityPerBundle: number; totalComponentQty: number; isOptional:...` | yes | - |
| `lines.bundleBreakdown.componentItemId` | `string` | yes | - |
| `lines.bundleBreakdown.componentSku` | `string` | yes | - |
| `lines.bundleBreakdown.componentName` | `string` | yes | - |
| `lines.bundleBreakdown.quantityPerBundle` | `number` | yes | - |
| `lines.bundleBreakdown.totalComponentQty` | `number` | yes | - |
| `lines.bundleBreakdown.isOptional` | `boolean` | yes | - |
| `lines.priceBookId` | `string` | yes | nullable |
| `lines.priceBookCode` | `string` | yes | nullable |
| `lines.priceRuleId` | `string` | yes | nullable |
| `lines.pricingModel` | `"FLAT" \| "GRADUATED" \| "PACKAGE" \| "VOLUME"` | yes | enum: FLAT, GRADUATED, PACKAGE, VOLUME |
| `lines.listUnitPriceCents` | `number` | yes | - |
| `lines.effectiveUnitPriceCents` | `number` | yes | - |
| `lines.baseSubtotalCents` | `number` | yes | - |
| `lines.tierSubtotalCents` | `number` | yes | - |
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
| `lines.setupFeeCents` | `number` | yes | - |
| `lines.customAdjustmentCents` | `number` | yes | - |
| `lines.marginFloorApplied` | `boolean` | yes | - |
| `lines.lineDiscountCents` | `number` | yes | - |
| `lines.finalLineTotalCents` | `number` | yes | - |
| `lines.bonusUnits` | `number` | yes | - |
| `lines.appliedTiers` | `({ tierId: null \| string; minQuantity: number; maxQuantity: null \| number; units: number; unitPriceCents: number; flatFeeCents: number; l...` | yes | - |
| `lines.appliedTiers.tierId` | `string` | yes | nullable |
| `lines.appliedTiers.minQuantity` | `number` | yes | - |
| `lines.appliedTiers.maxQuantity` | `number` | yes | nullable |
| `lines.appliedTiers.units` | `number` | yes | - |
| `lines.appliedTiers.unitPriceCents` | `number` | yes | - |
| `lines.appliedTiers.flatFeeCents` | `number` | yes | - |
| `lines.appliedTiers.lineAmountCents` | `number` | yes | - |
| `lines.appliedTiers.note` | `string` | no | - |
| `lines.appliedDiscounts` | `({ discountId: string; code: string; name: string; promoCode: null \| string; discountType: string; scope: "LINE_ITEM" \| "ORDER"; discount...` | yes | - |
| `lines.appliedDiscounts.discountId` | `string` | yes | - |
| `lines.appliedDiscounts.code` | `string` | yes | - |
| `lines.appliedDiscounts.name` | `string` | yes | - |
| `lines.appliedDiscounts.promoCode` | `string` | yes | nullable |
| `lines.appliedDiscounts.discountType` | `string` | yes | - |
| `lines.appliedDiscounts.scope` | `"LINE_ITEM" \| "ORDER"` | yes | enum: LINE_ITEM, ORDER |
| `lines.appliedDiscounts.discountCents` | `number` | yes | - |
| `lines.appliedDiscounts.bonusUnits` | `number` | yes | - |
| `orderDiscounts` | `({ discountId: string; code: string; name: string; promoCode: null \| string; discountType: string; scope: "LINE_ITEM" \| "ORDER"; discount...` | yes | - |
| `orderDiscounts.discountId` | `string` | yes | - |
| `orderDiscounts.code` | `string` | yes | - |
| `orderDiscounts.name` | `string` | yes | - |
| `orderDiscounts.promoCode` | `string` | yes | nullable |
| `orderDiscounts.discountType` | `string` | yes | - |
| `orderDiscounts.scope` | `"LINE_ITEM" \| "ORDER"` | yes | enum: LINE_ITEM, ORDER |
| `orderDiscounts.discountCents` | `number` | yes | - |
| `orderDiscounts.bonusUnits` | `number` | yes | - |
| `baseSubtotalCents` | `number` | yes | - |
| `addonsTotalCents` | `number` | yes | - |
| `subtotalAfterTiersCents` | `number` | yes | - |
| `lineDiscountTotalCents` | `number` | yes | - |
| `orderDiscountTotalCents` | `number` | yes | - |
| `totalDiscountCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `totalBonusUnits` | `number` | yes | - |
| `totalBaseUnits` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.calculateQuote({
  "direction": "PURCHASE",
  "currency": "KES",
  "priceBookId": "pricebook_01J9XYZ",
  "customerSegment": "string",
  "externalAccountId": "externalaccount_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/pricing/quote" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "direction": "PURCHASE",
  "currency": "KES",
  "priceBookId": "pricebook_01J9XYZ",
  "customerSegment": "string",
  "externalAccountId": "externalaccount_01J9XYZ"
}'
```

## POST /api/v1/pricing/simulate

### Simulate Quote

- SDK Method: `sdk.pricing.simulateQuote`
- Auth Mode: `organization`
- Required Permissions: `pricing:[quote]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Request Body

`unknown`

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `direction` | `"PURCHASE" \| "SALES"` | yes | enum: PURCHASE, SALES |
| `currency` | `string` | yes | - |
| `evaluatedAt` | `string` | yes | - |
| `customerSegment` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `supplierId` | `string` | yes | nullable |
| `promoCodes` | `string[]` | yes | - |
| `lines` | `({ itemId: string; sku: string; name: string; type: string; variantKind: string; parentItemId: null \| string; pricingInheritedFromParent:...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.type` | `string` | yes | - |
| `lines.variantKind` | `string` | yes | - |
| `lines.parentItemId` | `string` | yes | nullable |
| `lines.pricingInheritedFromParent` | `boolean` | yes | - |
| `lines.variantAttributes` | `({ optionId: string; optionCode: string; optionName: string; optionValueId: string; valueCode: string; valueLabel: string; swatchHex: nul...` | yes | - |
| `lines.variantAttributes.optionId` | `string` | yes | - |
| `lines.variantAttributes.optionCode` | `string` | yes | - |
| `lines.variantAttributes.optionName` | `string` | yes | - |
| `lines.variantAttributes.optionValueId` | `string` | yes | - |
| `lines.variantAttributes.valueCode` | `string` | yes | - |
| `lines.variantAttributes.valueLabel` | `string` | yes | - |
| `lines.variantAttributes.swatchHex` | `string` | yes | nullable |
| `lines.packId` | `string` | yes | nullable |
| `lines.packCode` | `string` | yes | nullable |
| `lines.unitOfMeasure` | `string` | yes | - |
| `lines.unitsPerPack` | `number` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.totalBaseUnits` | `number` | yes | - |
| `lines.servicePlanId` | `string` | yes | nullable |
| `lines.servicePlanSummary` | `{ code: string; name: string; planType: string; billingCycle: string; includedUnits: number; unitLabel: string; setupFeeCents: number; ov...` | yes | nullable |
| `lines.servicePlanSummary.code` | `string` | yes | - |
| `lines.servicePlanSummary.name` | `string` | yes | - |
| `lines.servicePlanSummary.planType` | `string` | yes | - |
| `lines.servicePlanSummary.billingCycle` | `string` | yes | - |
| `lines.servicePlanSummary.includedUnits` | `number` | yes | - |
| `lines.servicePlanSummary.unitLabel` | `string` | yes | - |
| `lines.servicePlanSummary.setupFeeCents` | `number` | yes | - |
| `lines.servicePlanSummary.overageUnitPriceCents` | `number` | yes | nullable |
| `lines.bundleBreakdown` | `{ componentItemId: string; componentSku: string; componentName: string; quantityPerBundle: number; totalComponentQty: number; isOptional:...` | yes | - |
| `lines.bundleBreakdown.componentItemId` | `string` | yes | - |
| `lines.bundleBreakdown.componentSku` | `string` | yes | - |
| `lines.bundleBreakdown.componentName` | `string` | yes | - |
| `lines.bundleBreakdown.quantityPerBundle` | `number` | yes | - |
| `lines.bundleBreakdown.totalComponentQty` | `number` | yes | - |
| `lines.bundleBreakdown.isOptional` | `boolean` | yes | - |
| `lines.priceBookId` | `string` | yes | nullable |
| `lines.priceBookCode` | `string` | yes | nullable |
| `lines.priceRuleId` | `string` | yes | nullable |
| `lines.pricingModel` | `"FLAT" \| "GRADUATED" \| "PACKAGE" \| "VOLUME"` | yes | enum: FLAT, GRADUATED, PACKAGE, VOLUME |
| `lines.listUnitPriceCents` | `number` | yes | - |
| `lines.effectiveUnitPriceCents` | `number` | yes | - |
| `lines.baseSubtotalCents` | `number` | yes | - |
| `lines.tierSubtotalCents` | `number` | yes | - |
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
| `lines.setupFeeCents` | `number` | yes | - |
| `lines.customAdjustmentCents` | `number` | yes | - |
| `lines.marginFloorApplied` | `boolean` | yes | - |
| `lines.lineDiscountCents` | `number` | yes | - |
| `lines.finalLineTotalCents` | `number` | yes | - |
| `lines.bonusUnits` | `number` | yes | - |
| `lines.appliedTiers` | `({ tierId: null \| string; minQuantity: number; maxQuantity: null \| number; units: number; unitPriceCents: number; flatFeeCents: number; l...` | yes | - |
| `lines.appliedTiers.tierId` | `string` | yes | nullable |
| `lines.appliedTiers.minQuantity` | `number` | yes | - |
| `lines.appliedTiers.maxQuantity` | `number` | yes | nullable |
| `lines.appliedTiers.units` | `number` | yes | - |
| `lines.appliedTiers.unitPriceCents` | `number` | yes | - |
| `lines.appliedTiers.flatFeeCents` | `number` | yes | - |
| `lines.appliedTiers.lineAmountCents` | `number` | yes | - |
| `lines.appliedTiers.note` | `string` | no | - |
| `lines.appliedDiscounts` | `({ discountId: string; code: string; name: string; promoCode: null \| string; discountType: string; scope: "LINE_ITEM" \| "ORDER"; discount...` | yes | - |
| `lines.appliedDiscounts.discountId` | `string` | yes | - |
| `lines.appliedDiscounts.code` | `string` | yes | - |
| `lines.appliedDiscounts.name` | `string` | yes | - |
| `lines.appliedDiscounts.promoCode` | `string` | yes | nullable |
| `lines.appliedDiscounts.discountType` | `string` | yes | - |
| `lines.appliedDiscounts.scope` | `"LINE_ITEM" \| "ORDER"` | yes | enum: LINE_ITEM, ORDER |
| `lines.appliedDiscounts.discountCents` | `number` | yes | - |
| `lines.appliedDiscounts.bonusUnits` | `number` | yes | - |
| `orderDiscounts` | `({ discountId: string; code: string; name: string; promoCode: null \| string; discountType: string; scope: "LINE_ITEM" \| "ORDER"; discount...` | yes | - |
| `orderDiscounts.discountId` | `string` | yes | - |
| `orderDiscounts.code` | `string` | yes | - |
| `orderDiscounts.name` | `string` | yes | - |
| `orderDiscounts.promoCode` | `string` | yes | nullable |
| `orderDiscounts.discountType` | `string` | yes | - |
| `orderDiscounts.scope` | `"LINE_ITEM" \| "ORDER"` | yes | enum: LINE_ITEM, ORDER |
| `orderDiscounts.discountCents` | `number` | yes | - |
| `orderDiscounts.bonusUnits` | `number` | yes | - |
| `baseSubtotalCents` | `number` | yes | - |
| `addonsTotalCents` | `number` | yes | - |
| `subtotalAfterTiersCents` | `number` | yes | - |
| `lineDiscountTotalCents` | `number` | yes | - |
| `orderDiscountTotalCents` | `number` | yes | - |
| `totalDiscountCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `totalBonusUnits` | `number` | yes | - |
| `totalBaseUnits` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.simulateQuote();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/pricing/simulate" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/pricing/items/:itemId/options

### Get Item Pricing Options

- SDK Method: `sdk.pricing.getItemPricingOptions`
- Auth Mode: `organization`
- Required Permissions: `pricing:[read]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `item` | `({ parentItem: null \| { id: string; organizationId: string; sku: string; name: string; description: null \| string; type: "CONSUMABLE" \| "...` | yes | - |
| `effectivePricing` | `{ inheritParentPricing: boolean; salePriceCents: number; costPriceCents: number; salePriceInherited: boolean; costPriceInherited: boolean; }` | yes | - |
| `effectivePricing.inheritParentPricing` | `boolean` | yes | - |
| `effectivePricing.salePriceCents` | `number` | yes | - |
| `effectivePricing.costPriceCents` | `number` | yes | - |
| `effectivePricing.salePriceInherited` | `boolean` | yes | - |
| `effectivePricing.costPriceInherited` | `boolean` | yes | - |
| `packs` | `({ id: string; organizationId: string; itemId: string; code: string; name: string; unitOfMeasure: string; unitId: null \| string; unitsPer...` | yes | - |
| `packs.id` | `string` | yes | - |
| `packs.organizationId` | `string` | yes | - |
| `packs.itemId` | `string` | yes | - |
| `packs.code` | `string` | yes | - |
| `packs.name` | `string` | yes | - |
| `packs.unitOfMeasure` | `string` | yes | - |
| `packs.unitId` | `string` | yes | nullable |
| `packs.unitsPerPack` | `number` | yes | - |
| `packs.conversionFactorDecimal` | `string \| number` | yes | - |
| `packs.allowDecimals` | `boolean` | yes | - |
| `packs.minOrderQtyDecimal` | `string \| number` | yes | nullable |
| `packs.stepQtyDecimal` | `string \| number` | yes | nullable |
| `packs.barcode` | `string` | yes | nullable |
| `packs.packSku` | `string` | yes | nullable |
| `packs.salePriceCents` | `number` | yes | nullable |
| `packs.costPriceCents` | `number` | yes | nullable |
| `packs.isSellable` | `boolean` | yes | - |
| `packs.isPurchasable` | `boolean` | yes | - |
| `packs.isProducible` | `boolean` | yes | - |
| `packs.isConsumable` | `boolean` | yes | - |
| `packs.isDefaultSalesPack` | `boolean` | yes | - |
| `packs.isDefaultPurchasePack` | `boolean` | yes | - |
| `packs.minOrderPacks` | `number` | yes | - |
| `packs.packStep` | `number` | yes | - |
| `packs.weightGrams` | `number` | yes | nullable |
| `packs.dimensionsJson` | `JsonValue` | yes | - |
| `packs.isActive` | `boolean` | yes | - |
| `packs.metadata` | `JsonValue` | yes | - |
| `packs.createdAt` | `string` | yes | - |
| `packs.updatedAt` | `string` | yes | - |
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
| `bundleComponents` | `(({ componentItem: { costPriceCents: number; id: string; name: string; salePriceCents: number; sku: string; type: "CONSUMABLE" \| "MERCH" ...` | yes | - |
| `servicePlans` | `({ id: string; organizationId: string; itemId: string; code: string; name: string; description: null \| string; planType: "HOUR_PACK" \| "M...` | yes | - |
| `servicePlans.id` | `string` | yes | - |
| `servicePlans.organizationId` | `string` | yes | - |
| `servicePlans.itemId` | `string` | yes | - |
| `servicePlans.code` | `string` | yes | - |
| `servicePlans.name` | `string` | yes | - |
| `servicePlans.description` | `string` | yes | nullable |
| `servicePlans.planType` | `"HOUR_PACK" \| "MILESTONE" \| "RETAINER" \| "SUBSCRIPTION"` | yes | enum: HOUR_PACK, MILESTONE, RETAINER, SUBSCRIPTION |
| `servicePlans.billingCycle` | `"ANNUAL" \| "MONTHLY" \| "ONE_TIME" \| "QUARTERLY" \| "WEEKLY"` | yes | enum: ANNUAL, MONTHLY, ONE_TIME, QUARTERLY, WEEKLY |
| `servicePlans.includedUnits` | `number` | yes | - |
| `servicePlans.unitLabel` | `string` | yes | - |
| `servicePlans.basePriceCents` | `number` | yes | - |
| `servicePlans.overageUnitPriceCents` | `number` | yes | nullable |
| `servicePlans.setupFeeCents` | `number` | yes | - |
| `servicePlans.rolloverEnabled` | `boolean` | yes | - |
| `servicePlans.maxRolloverUnits` | `number` | yes | nullable |
| `servicePlans.validityDays` | `number` | yes | nullable |
| `servicePlans.isActive` | `boolean` | yes | - |
| `servicePlans.metadata` | `JsonValue` | yes | - |
| `servicePlans.createdAt` | `string` | yes | - |
| `servicePlans.updatedAt` | `string` | yes | - |
| `priceRules` | `(({ priceBook: { code: string; currency: string; customerSegment: null \| string; direction: "PURCHASE" \| "SALES"; externalAccountId: null...` | yes | - |
| `inheritedPriceRules` | `(({ priceBook: { code: string; currency: string; customerSegment: null \| string; direction: "PURCHASE" \| "SALES"; externalAccountId: null...` | yes | - |
| `discountRules` | `({ id: string; organizationId: string; code: string; name: string; description: null \| string; promoCode: null \| string; discountType: "B...` | yes | - |
| `discountRules.id` | `string` | yes | - |
| `discountRules.organizationId` | `string` | yes | - |
| `discountRules.code` | `string` | yes | - |
| `discountRules.name` | `string` | yes | - |
| `discountRules.description` | `string` | yes | nullable |
| `discountRules.promoCode` | `string` | yes | nullable |
| `discountRules.discountType` | `"BUY_X_GET_Y" \| "FIXED_AMOUNT" \| "FIXED_PRICE" \| "PERCENTAGE"` | yes | enum: BUY_X_GET_Y, FIXED_AMOUNT, FIXED_PRICE, PERCENTAGE |
| `discountRules.scope` | `"LINE_ITEM" \| "ORDER"` | yes | enum: LINE_ITEM, ORDER |
| `discountRules.valueBps` | `number` | yes | nullable |
| `discountRules.amountCents` | `number` | yes | nullable |
| `discountRules.fixedPriceCents` | `number` | yes | nullable |
| `discountRules.buyQuantity` | `number` | yes | nullable |
| `discountRules.getQuantity` | `number` | yes | nullable |
| `discountRules.getDiscountBps` | `number` | yes | nullable |
| `discountRules.targetItemId` | `string` | yes | nullable |
| `discountRules.targetPackId` | `string` | yes | nullable |
| `discountRules.targetTags` | `string[]` | yes | - |
| `discountRules.customerSegments` | `string[]` | yes | - |
| `discountRules.externalAccountIds` | `string[]` | yes | - |
| `discountRules.minQuantity` | `number` | yes | nullable |
| `discountRules.minOrderSubtotalCents` | `number` | yes | nullable |
| `discountRules.maxDiscountCents` | `number` | yes | nullable |
| `discountRules.isStackable` | `boolean` | yes | - |
| `discountRules.priority` | `number` | yes | - |
| `discountRules.startsAt` | `string` | yes | nullable |
| `discountRules.endsAt` | `string` | yes | nullable |
| `discountRules.usageLimit` | `number` | yes | nullable |
| `discountRules.usageCount` | `number` | yes | - |
| `discountRules.isActive` | `boolean` | yes | - |
| `discountRules.conditions` | `JsonValue` | yes | - |
| `discountRules.createdByUserId` | `string` | yes | nullable |
| `discountRules.createdAt` | `string` | yes | - |
| `discountRules.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.getItemPricingOptions("itemId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/pricing/items/{itemId}/options" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/pricing/items/:itemId/packs

### Create Item Pack

- SDK Method: `sdk.pricing.createItemPack`
- Auth Mode: `organization`
- Required Permissions: `pricing:[create]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `unitOfMeasure` | `string` | yes | - |
| `unitsPerPack` | `number` | yes | - |
| `barcode` | `string` | no | nullable |
| `packSku` | `string` | no | nullable |
| `salePriceCents` | `number` | no | nullable |
| `costPriceCents` | `number` | no | nullable |
| `isSellable` | `boolean` | no | - |
| `isPurchasable` | `boolean` | no | - |
| `isDefaultSalesPack` | `boolean` | no | - |
| `isDefaultPurchasePack` | `boolean` | no | - |
| `minOrderPacks` | `number` | no | - |
| `packStep` | `number` | no | - |
| `weightGrams` | `number` | no | nullable |
| `dimensionsJson` | `Record<string, unknown>` | no | nullable |
| `isActive` | `boolean` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `unitOfMeasure` | `string` | yes | - |
| `unitId` | `string` | yes | nullable |
| `unitsPerPack` | `number` | yes | - |
| `conversionFactorDecimal` | `string \| number` | yes | - |
| `allowDecimals` | `boolean` | yes | - |
| `minOrderQtyDecimal` | `string \| number` | yes | nullable |
| `stepQtyDecimal` | `string \| number` | yes | nullable |
| `barcode` | `string` | yes | nullable |
| `packSku` | `string` | yes | nullable |
| `salePriceCents` | `number` | yes | nullable |
| `costPriceCents` | `number` | yes | nullable |
| `isSellable` | `boolean` | yes | - |
| `isPurchasable` | `boolean` | yes | - |
| `isProducible` | `boolean` | yes | - |
| `isConsumable` | `boolean` | yes | - |
| `isDefaultSalesPack` | `boolean` | yes | - |
| `isDefaultPurchasePack` | `boolean` | yes | - |
| `minOrderPacks` | `number` | yes | - |
| `packStep` | `number` | yes | - |
| `weightGrams` | `number` | yes | nullable |
| `dimensionsJson` | `JsonValue` | yes | - |
| `isActive` | `boolean` | yes | - |
| `metadata` | `JsonValue` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.createItemPack("itemId", {
  "code": "string",
  "name": "Acme Operations",
  "unitOfMeasure": "string",
  "unitsPerPack": 1,
  "barcode": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/pricing/items/{itemId}/packs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "unitOfMeasure": "string",
  "unitsPerPack": 1,
  "barcode": "string"
}'
```

## PATCH /api/v1/pricing/packs/:packId

### Update Item Pack

- SDK Method: `sdk.pricing.updateItemPack`
- Auth Mode: `organization`
- Required Permissions: `pricing:[update]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `packId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | no | - |
| `unitOfMeasure` | `string` | no | - |
| `unitsPerPack` | `number` | no | - |
| `barcode` | `string` | no | nullable |
| `packSku` | `string` | no | nullable |
| `salePriceCents` | `number` | no | nullable |
| `costPriceCents` | `number` | no | nullable |
| `isSellable` | `boolean` | no | - |
| `isPurchasable` | `boolean` | no | - |
| `isDefaultSalesPack` | `boolean` | no | - |
| `isDefaultPurchasePack` | `boolean` | no | - |
| `minOrderPacks` | `number` | no | - |
| `packStep` | `number` | no | - |
| `weightGrams` | `number` | no | nullable |
| `dimensionsJson` | `Record<string, unknown>` | no | nullable |
| `isActive` | `boolean` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `unitOfMeasure` | `string` | yes | - |
| `unitId` | `string` | yes | nullable |
| `unitsPerPack` | `number` | yes | - |
| `conversionFactorDecimal` | `string \| number` | yes | - |
| `allowDecimals` | `boolean` | yes | - |
| `minOrderQtyDecimal` | `string \| number` | yes | nullable |
| `stepQtyDecimal` | `string \| number` | yes | nullable |
| `barcode` | `string` | yes | nullable |
| `packSku` | `string` | yes | nullable |
| `salePriceCents` | `number` | yes | nullable |
| `costPriceCents` | `number` | yes | nullable |
| `isSellable` | `boolean` | yes | - |
| `isPurchasable` | `boolean` | yes | - |
| `isProducible` | `boolean` | yes | - |
| `isConsumable` | `boolean` | yes | - |
| `isDefaultSalesPack` | `boolean` | yes | - |
| `isDefaultPurchasePack` | `boolean` | yes | - |
| `minOrderPacks` | `number` | yes | - |
| `packStep` | `number` | yes | - |
| `weightGrams` | `number` | yes | nullable |
| `dimensionsJson` | `JsonValue` | yes | - |
| `isActive` | `boolean` | yes | - |
| `metadata` | `JsonValue` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.updateItemPack("packId", {
  "code": "string",
  "name": "Acme Operations",
  "unitOfMeasure": "string",
  "unitsPerPack": 1,
  "barcode": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/pricing/packs/{packId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "unitOfMeasure": "string",
  "unitsPerPack": 1,
  "barcode": "string"
}'
```

## DELETE /api/v1/pricing/packs/:packId

### Delete Item Pack

- SDK Method: `sdk.pricing.deleteItemPack`
- Auth Mode: `organization`
- Required Permissions: `pricing:[archive]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `packId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `packId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.deleteItemPack("packId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/pricing/packs/{packId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/pricing/items/:itemId/bundle

### Get Bundle Components

- SDK Method: `sdk.pricing.getBundleComponents`
- Auth Mode: `organization`
- Required Permissions: `pricing:[read]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `item` | `{ id: string; isBundle: boolean; name: string; sku: string; }` | yes | - |
| `item.id` | `string` | yes | - |
| `item.isBundle` | `boolean` | yes | - |
| `item.name` | `string` | yes | - |
| `item.sku` | `string` | yes | - |
| `components` | `(({ componentItem: { costPriceCents: number; id: string; name: string; salePriceCents: number; sku: string; type: "CONSUMABLE" \| "MERCH" ...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.getBundleComponents("itemId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/pricing/items/{itemId}/bundle" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/pricing/items/:itemId/bundle

### Set Bundle Components

- SDK Method: `sdk.pricing.setBundleComponents`
- Auth Mode: `organization`
- Required Permissions: `pricing:[update]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `components` | `({ componentItemId: string; componentPackId?: null \| string; quantity: number; priceAllocationBps?: null \| number; isOptional?: boolean; ...` | yes | - |
| `components.componentItemId` | `string` | yes | - |
| `components.componentPackId` | `string` | no | nullable |
| `components.quantity` | `number` | yes | - |
| `components.priceAllocationBps` | `number` | no | nullable |
| `components.isOptional` | `boolean` | no | - |
| `components.sortOrder` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `bundleItemId` | `string` | yes | - |
| `isBundle` | `boolean` | yes | - |
| `components` | `(({ componentItem: { id: string; name: string; salePriceCents: number; sku: string; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELL...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.setBundleComponents("itemId", {
  "components": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/pricing/items/{itemId}/bundle" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "components": "string"
}'
```

## POST /api/v1/pricing/items/:itemId/service-plans

### Create Service Plan

- SDK Method: `sdk.pricing.createServicePlan`
- Auth Mode: `organization`
- Required Permissions: `pricing:[create]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `planType` | `"HOUR_PACK" \| "MILESTONE" \| "RETAINER" \| "SUBSCRIPTION"` | no | enum: HOUR_PACK, MILESTONE, RETAINER, SUBSCRIPTION |
| `billingCycle` | `"ANNUAL" \| "MONTHLY" \| "ONE_TIME" \| "QUARTERLY" \| "WEEKLY"` | no | enum: ANNUAL, MONTHLY, ONE_TIME, QUARTERLY, WEEKLY |
| `includedUnits` | `number` | yes | - |
| `unitLabel` | `string` | no | - |
| `basePriceCents` | `number` | yes | - |
| `overageUnitPriceCents` | `number` | no | nullable |
| `setupFeeCents` | `number` | no | - |
| `rolloverEnabled` | `boolean` | no | - |
| `maxRolloverUnits` | `number` | no | nullable |
| `validityDays` | `number` | no | nullable |
| `isActive` | `boolean` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `planType` | `"HOUR_PACK" \| "MILESTONE" \| "RETAINER" \| "SUBSCRIPTION"` | yes | enum: HOUR_PACK, MILESTONE, RETAINER, SUBSCRIPTION |
| `billingCycle` | `"ANNUAL" \| "MONTHLY" \| "ONE_TIME" \| "QUARTERLY" \| "WEEKLY"` | yes | enum: ANNUAL, MONTHLY, ONE_TIME, QUARTERLY, WEEKLY |
| `includedUnits` | `number` | yes | - |
| `unitLabel` | `string` | yes | - |
| `basePriceCents` | `number` | yes | - |
| `overageUnitPriceCents` | `number` | yes | nullable |
| `setupFeeCents` | `number` | yes | - |
| `rolloverEnabled` | `boolean` | yes | - |
| `maxRolloverUnits` | `number` | yes | nullable |
| `validityDays` | `number` | yes | nullable |
| `isActive` | `boolean` | yes | - |
| `metadata` | `JsonValue` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.createServicePlan("itemId", {
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "planType": "HOUR_PACK",
  "billingCycle": "ANNUAL",
  "includedUnits": 1,
  "basePriceCents": 25000
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/pricing/items/{itemId}/service-plans" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "planType": "HOUR_PACK",
  "billingCycle": "ANNUAL",
  "includedUnits": 1,
  "basePriceCents": 25000
}'
```

## PATCH /api/v1/pricing/service-plans/:planId

### Update Service Plan

- SDK Method: `sdk.pricing.updateServicePlan`
- Auth Mode: `organization`
- Required Permissions: `pricing:[update]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `planId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `planType` | `"HOUR_PACK" \| "MILESTONE" \| "RETAINER" \| "SUBSCRIPTION"` | no | enum: HOUR_PACK, MILESTONE, RETAINER, SUBSCRIPTION |
| `billingCycle` | `"ANNUAL" \| "MONTHLY" \| "ONE_TIME" \| "QUARTERLY" \| "WEEKLY"` | no | enum: ANNUAL, MONTHLY, ONE_TIME, QUARTERLY, WEEKLY |
| `includedUnits` | `number` | no | - |
| `unitLabel` | `string` | no | - |
| `basePriceCents` | `number` | no | - |
| `overageUnitPriceCents` | `number` | no | nullable |
| `setupFeeCents` | `number` | no | - |
| `rolloverEnabled` | `boolean` | no | - |
| `maxRolloverUnits` | `number` | no | nullable |
| `validityDays` | `number` | no | nullable |
| `isActive` | `boolean` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `itemId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `planType` | `"HOUR_PACK" \| "MILESTONE" \| "RETAINER" \| "SUBSCRIPTION"` | yes | enum: HOUR_PACK, MILESTONE, RETAINER, SUBSCRIPTION |
| `billingCycle` | `"ANNUAL" \| "MONTHLY" \| "ONE_TIME" \| "QUARTERLY" \| "WEEKLY"` | yes | enum: ANNUAL, MONTHLY, ONE_TIME, QUARTERLY, WEEKLY |
| `includedUnits` | `number` | yes | - |
| `unitLabel` | `string` | yes | - |
| `basePriceCents` | `number` | yes | - |
| `overageUnitPriceCents` | `number` | yes | nullable |
| `setupFeeCents` | `number` | yes | - |
| `rolloverEnabled` | `boolean` | yes | - |
| `maxRolloverUnits` | `number` | yes | nullable |
| `validityDays` | `number` | yes | nullable |
| `isActive` | `boolean` | yes | - |
| `metadata` | `JsonValue` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.updateServicePlan("planId", {
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "planType": "HOUR_PACK",
  "billingCycle": "ANNUAL"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/pricing/service-plans/{planId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "planType": "HOUR_PACK",
  "billingCycle": "ANNUAL"
}'
```

## POST /api/v1/pricing/price-books

### Create Price Book

- SDK Method: `sdk.pricing.createPriceBook`
- Auth Mode: `organization`
- Required Permissions: `pricing:[create]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `direction` | `"PURCHASE" \| "SALES"` | no | enum: PURCHASE, SALES |
| `currency` | `string` | no | - |
| `priority` | `number` | no | - |
| `isDefault` | `boolean` | no | - |
| `isActive` | `boolean` | no | - |
| `customerSegment` | `string` | no | nullable |
| `externalAccountId` | `string` | no | nullable |
| `supplierId` | `string` | no | nullable |
| `startsAt` | `string` | no | nullable |
| `endsAt` | `string` | no | nullable |
| `customAttributes` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `direction` | `"PURCHASE" \| "SALES"` | yes | enum: PURCHASE, SALES |
| `currency` | `string` | yes | - |
| `priority` | `number` | yes | - |
| `isDefault` | `boolean` | yes | - |
| `isActive` | `boolean` | yes | - |
| `customerSegment` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `supplierId` | `string` | yes | nullable |
| `startsAt` | `string` | yes | nullable |
| `endsAt` | `string` | yes | nullable |
| `customAttributes` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.createPriceBook({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "direction": "PURCHASE",
  "currency": "KES"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/pricing/price-books" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "direction": "PURCHASE",
  "currency": "KES"
}'
```

## GET /api/v1/pricing/price-books

### List Price Books

- SDK Method: `sdk.pricing.listPriceBooks`
- Auth Mode: `organization`
- Required Permissions: `pricing:[read]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `direction` | `"PURCHASE" \| "SALES"` | no | enum: PURCHASE, SALES |
| `customerSegment` | `string` | no | - |
| `externalAccountId` | `string` | no | - |
| `supplierId` | `string` | no | - |
| `isActive` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ _count: { rules: number; }; } & ({ id: string; organizationId: string; code: string; name: string; description: null \| string; directi...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.listPriceBooks({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/pricing/price-books" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/pricing/price-books/:priceBookId

### Get Price Book

- SDK Method: `sdk.pricing.getPriceBook`
- Auth Mode: `organization`
- Required Permissions: `pricing:[read]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `priceBookId` | `string` |

#### Response Type

```ts
({ rules: (({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; pack: null | { code: JsonValue; id: JsonValue; name: JsonValue; unitsPerPack: JsonValue; }; servicePlan: null | { code: JsonValue; id: JsonValue; includedUnits: JsonValue; name: JsonValue; }; tiers: { id: JsonValue; organizationId: JsonValue; priceRuleId: JsonValue; minQuantity: JsonValue; maxQuantity: JsonValue; unitPriceCents: JsonValue; flatFeeCents: JsonValue; packageSize: JsonValue; packagePriceCents: JsonValue; discountBps: JsonValue; sortOrder: JsonValue; }[]; }) & ({ id: string; organizationId: st...
```

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.getPriceBook("priceBookId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/pricing/price-books/{priceBookId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/pricing/price-books/:priceBookId

### Update Price Book

- SDK Method: `sdk.pricing.updatePriceBook`
- Auth Mode: `organization`
- Required Permissions: `pricing:[update]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `priceBookId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `direction` | `"PURCHASE" \| "SALES"` | no | enum: PURCHASE, SALES |
| `currency` | `string` | no | - |
| `priority` | `number` | no | - |
| `isDefault` | `boolean` | no | - |
| `isActive` | `boolean` | no | - |
| `customerSegment` | `string` | no | nullable |
| `externalAccountId` | `string` | no | nullable |
| `supplierId` | `string` | no | nullable |
| `startsAt` | `string` | no | nullable |
| `endsAt` | `string` | no | nullable |
| `customAttributes` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `direction` | `"PURCHASE" \| "SALES"` | yes | enum: PURCHASE, SALES |
| `currency` | `string` | yes | - |
| `priority` | `number` | yes | - |
| `isDefault` | `boolean` | yes | - |
| `isActive` | `boolean` | yes | - |
| `customerSegment` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `supplierId` | `string` | yes | nullable |
| `startsAt` | `string` | yes | nullable |
| `endsAt` | `string` | yes | nullable |
| `customAttributes` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.updatePriceBook("priceBookId", {
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "direction": "PURCHASE",
  "currency": "KES"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/pricing/price-books/{priceBookId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "direction": "PURCHASE",
  "currency": "KES"
}'
```

## POST /api/v1/pricing/price-books/:priceBookId/rules

### Create Price Rule

- SDK Method: `sdk.pricing.createPriceRule`
- Auth Mode: `organization`
- Required Permissions: `pricing:[create]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `priceBookId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `packId` | `string` | no | nullable |
| `servicePlanId` | `string` | no | nullable |
| `name` | `string` | yes | - |
| `pricingModel` | `"FLAT" \| "GRADUATED" \| "PACKAGE" \| "VOLUME"` | no | enum: FLAT, GRADUATED, PACKAGE, VOLUME |
| `baseUnitPriceCents` | `number` | yes | - |
| `minMarginBps` | `number` | no | nullable |
| `minQuantity` | `number` | no | - |
| `maxQuantity` | `number` | no | nullable |
| `conditions` | `Record<string, unknown>` | no | nullable |
| `customAdjustment` | `Record<string, unknown>` | no | nullable |
| `priority` | `number` | no | - |
| `isActive` | `boolean` | no | - |
| `startsAt` | `string` | no | nullable |
| `endsAt` | `string` | no | nullable |
| `tiers` | `({ minQuantity: number; maxQuantity?: null \| number; unitPriceCents?: null \| number; flatFeeCents?: null \| number; packageSize?: null \| n...` | no | - |
| `tiers.minQuantity` | `number` | yes | - |
| `tiers.maxQuantity` | `number` | no | nullable |
| `tiers.unitPriceCents` | `number` | no | nullable |
| `tiers.flatFeeCents` | `number` | no | nullable |
| `tiers.packageSize` | `number` | no | nullable |
| `tiers.packagePriceCents` | `number` | no | nullable |
| `tiers.discountBps` | `number` | no | nullable |
| `tiers.sortOrder` | `number` | no | - |

#### Response Type

```ts
({ tiers: ({ id: string; organizationId: string; priceRuleId: string; minQuantity: number; maxQuantity: null | number; unitPriceCents: null | number; flatFeeCents: null | number; packageSize: null | number; packagePriceCents: null | number; discountBps: null | number; sortOrder: number; })[]; }) & ({ id: string; organizationId: string; priceBookId: string; itemId: string; packId: null | string; servicePlanId: null | string; name: string; pricingModel: "FLAT" | "GRADUATED" | "PACKAGE" | "VOLUME"; baseUnitPriceCents: number; minMarginBps: null | number; minQuantity: number; maxQuantity: null ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.createPriceRule("priceBookId", {
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "servicePlanId": "serviceplan_01J9XYZ",
  "name": "Acme Operations",
  "pricingModel": "FLAT",
  "baseUnitPriceCents": 25000
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/pricing/price-books/{priceBookId}/rules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "servicePlanId": "serviceplan_01J9XYZ",
  "name": "Acme Operations",
  "pricingModel": "FLAT",
  "baseUnitPriceCents": 25000
}'
```

## PATCH /api/v1/pricing/rules/:ruleId

### Update Price Rule

- SDK Method: `sdk.pricing.updatePriceRule`
- Auth Mode: `organization`
- Required Permissions: `pricing:[update]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `ruleId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `packId` | `string` | no | nullable |
| `servicePlanId` | `string` | no | nullable |
| `name` | `string` | no | - |
| `pricingModel` | `"FLAT" \| "GRADUATED" \| "PACKAGE" \| "VOLUME"` | no | enum: FLAT, GRADUATED, PACKAGE, VOLUME |
| `baseUnitPriceCents` | `number` | no | - |
| `minMarginBps` | `number` | no | nullable |
| `minQuantity` | `number` | no | - |
| `maxQuantity` | `number` | no | nullable |
| `conditions` | `Record<string, unknown>` | no | nullable |
| `customAdjustment` | `Record<string, unknown>` | no | nullable |
| `priority` | `number` | no | - |
| `isActive` | `boolean` | no | - |
| `startsAt` | `string` | no | nullable |
| `endsAt` | `string` | no | nullable |
| `tiers` | `({ minQuantity: number; maxQuantity?: null \| number; unitPriceCents?: null \| number; flatFeeCents?: null \| number; packageSize?: null \| n...` | no | - |
| `tiers.minQuantity` | `number` | yes | - |
| `tiers.maxQuantity` | `number` | no | nullable |
| `tiers.unitPriceCents` | `number` | no | nullable |
| `tiers.flatFeeCents` | `number` | no | nullable |
| `tiers.packageSize` | `number` | no | nullable |
| `tiers.packagePriceCents` | `number` | no | nullable |
| `tiers.discountBps` | `number` | no | nullable |
| `tiers.sortOrder` | `number` | no | - |

#### Response Type

```ts
({ tiers: ({ id: string; organizationId: string; priceRuleId: string; minQuantity: number; maxQuantity: null | number; unitPriceCents: null | number; flatFeeCents: null | number; packageSize: null | number; packagePriceCents: null | number; discountBps: null | number; sortOrder: number; })[]; }) & ({ id: string; organizationId: string; priceBookId: string; itemId: string; packId: null | string; servicePlanId: null | string; name: string; pricingModel: "FLAT" | "GRADUATED" | "PACKAGE" | "VOLUME"; baseUnitPriceCents: number; minMarginBps: null | number; minQuantity: number; maxQuantity: null ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.updatePriceRule("ruleId", {
  "packId": "pack_01J9XYZ",
  "servicePlanId": "serviceplan_01J9XYZ",
  "name": "Acme Operations",
  "pricingModel": "FLAT",
  "baseUnitPriceCents": 25000
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/pricing/rules/{ruleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "packId": "pack_01J9XYZ",
  "servicePlanId": "serviceplan_01J9XYZ",
  "name": "Acme Operations",
  "pricingModel": "FLAT",
  "baseUnitPriceCents": 25000
}'
```

## DELETE /api/v1/pricing/rules/:ruleId

### Delete Price Rule

- SDK Method: `sdk.pricing.deletePriceRule`
- Auth Mode: `organization`
- Required Permissions: `pricing:[archive]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `ruleId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `ruleId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.deletePriceRule("ruleId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/pricing/rules/{ruleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/pricing/discounts

### Create Discount Rule

- SDK Method: `sdk.pricing.createDiscountRule`
- Auth Mode: `organization`
- Required Permissions: `pricing:[create]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `promoCode` | `string` | no | nullable |
| `discountType` | `"BUY_X_GET_Y" \| "FIXED_AMOUNT" \| "FIXED_PRICE" \| "PERCENTAGE"` | yes | enum: BUY_X_GET_Y, FIXED_AMOUNT, FIXED_PRICE, PERCENTAGE |
| `scope` | `"LINE_ITEM" \| "ORDER"` | no | enum: LINE_ITEM, ORDER |
| `valueBps` | `number` | no | nullable |
| `amountCents` | `number` | no | nullable |
| `fixedPriceCents` | `number` | no | nullable |
| `buyQuantity` | `number` | no | nullable |
| `getQuantity` | `number` | no | nullable |
| `getDiscountBps` | `number` | no | nullable |
| `targetItemId` | `string` | no | nullable |
| `targetPackId` | `string` | no | nullable |
| `targetTags` | `string[]` | no | - |
| `customerSegments` | `string[]` | no | - |
| `externalAccountIds` | `string[]` | no | - |
| `minQuantity` | `number` | no | nullable |
| `minOrderSubtotalCents` | `number` | no | nullable |
| `maxDiscountCents` | `number` | no | nullable |
| `isStackable` | `boolean` | no | - |
| `priority` | `number` | no | - |
| `startsAt` | `string` | no | nullable |
| `endsAt` | `string` | no | nullable |
| `usageLimit` | `number` | no | nullable |
| `isActive` | `boolean` | no | - |
| `conditions` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `promoCode` | `string` | yes | nullable |
| `discountType` | `"BUY_X_GET_Y" \| "FIXED_AMOUNT" \| "FIXED_PRICE" \| "PERCENTAGE"` | yes | enum: BUY_X_GET_Y, FIXED_AMOUNT, FIXED_PRICE, PERCENTAGE |
| `scope` | `"LINE_ITEM" \| "ORDER"` | yes | enum: LINE_ITEM, ORDER |
| `valueBps` | `number` | yes | nullable |
| `amountCents` | `number` | yes | nullable |
| `fixedPriceCents` | `number` | yes | nullable |
| `buyQuantity` | `number` | yes | nullable |
| `getQuantity` | `number` | yes | nullable |
| `getDiscountBps` | `number` | yes | nullable |
| `targetItemId` | `string` | yes | nullable |
| `targetPackId` | `string` | yes | nullable |
| `targetTags` | `string[]` | yes | - |
| `customerSegments` | `string[]` | yes | - |
| `externalAccountIds` | `string[]` | yes | - |
| `minQuantity` | `number` | yes | nullable |
| `minOrderSubtotalCents` | `number` | yes | nullable |
| `maxDiscountCents` | `number` | yes | nullable |
| `isStackable` | `boolean` | yes | - |
| `priority` | `number` | yes | - |
| `startsAt` | `string` | yes | nullable |
| `endsAt` | `string` | yes | nullable |
| `usageLimit` | `number` | yes | nullable |
| `usageCount` | `number` | yes | - |
| `isActive` | `boolean` | yes | - |
| `conditions` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.createDiscountRule({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "promoCode": "string",
  "discountType": "BUY_X_GET_Y"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/pricing/discounts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "promoCode": "string",
  "discountType": "BUY_X_GET_Y"
}'
```

## GET /api/v1/pricing/discounts

### List Discount Rules

- SDK Method: `sdk.pricing.listDiscountRules`
- Auth Mode: `organization`
- Required Permissions: `pricing:[read]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isActive` | `string` | no | - |
| `promoCode` | `string` | no | - |
| `scope` | `"LINE_ITEM" \| "ORDER"` | no | enum: LINE_ITEM, ORDER |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; code: string; name: string; description: null \| string; promoCode: null \| string; discountType: "B...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.code` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.description` | `string` | yes | nullable |
| `items.promoCode` | `string` | yes | nullable |
| `items.discountType` | `"BUY_X_GET_Y" \| "FIXED_AMOUNT" \| "FIXED_PRICE" \| "PERCENTAGE"` | yes | enum: BUY_X_GET_Y, FIXED_AMOUNT, FIXED_PRICE, PERCENTAGE |
| `items.scope` | `"LINE_ITEM" \| "ORDER"` | yes | enum: LINE_ITEM, ORDER |
| `items.valueBps` | `number` | yes | nullable |
| `items.amountCents` | `number` | yes | nullable |
| `items.fixedPriceCents` | `number` | yes | nullable |
| `items.buyQuantity` | `number` | yes | nullable |
| `items.getQuantity` | `number` | yes | nullable |
| `items.getDiscountBps` | `number` | yes | nullable |
| `items.targetItemId` | `string` | yes | nullable |
| `items.targetPackId` | `string` | yes | nullable |
| `items.targetTags` | `string[]` | yes | - |
| `items.customerSegments` | `string[]` | yes | - |
| `items.externalAccountIds` | `string[]` | yes | - |
| `items.minQuantity` | `number` | yes | nullable |
| `items.minOrderSubtotalCents` | `number` | yes | nullable |
| `items.maxDiscountCents` | `number` | yes | nullable |
| `items.isStackable` | `boolean` | yes | - |
| `items.priority` | `number` | yes | - |
| `items.startsAt` | `string` | yes | nullable |
| `items.endsAt` | `string` | yes | nullable |
| `items.usageLimit` | `number` | yes | nullable |
| `items.usageCount` | `number` | yes | - |
| `items.isActive` | `boolean` | yes | - |
| `items.conditions` | `JsonValue` | yes | - |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.listDiscountRules({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/pricing/discounts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/pricing/discounts/:discountId

### Update Discount Rule

- SDK Method: `sdk.pricing.updateDiscountRule`
- Auth Mode: `organization`
- Required Permissions: `pricing:[update]`
- Controller: `PricingController` (`apps/api/src/pricing/pricing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `discountId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `promoCode` | `string` | no | nullable |
| `discountType` | `"BUY_X_GET_Y" \| "FIXED_AMOUNT" \| "FIXED_PRICE" \| "PERCENTAGE"` | no | enum: BUY_X_GET_Y, FIXED_AMOUNT, FIXED_PRICE, PERCENTAGE |
| `scope` | `"LINE_ITEM" \| "ORDER"` | no | enum: LINE_ITEM, ORDER |
| `valueBps` | `number` | no | nullable |
| `amountCents` | `number` | no | nullable |
| `fixedPriceCents` | `number` | no | nullable |
| `buyQuantity` | `number` | no | nullable |
| `getQuantity` | `number` | no | nullable |
| `getDiscountBps` | `number` | no | nullable |
| `targetItemId` | `string` | no | nullable |
| `targetPackId` | `string` | no | nullable |
| `targetTags` | `string[]` | no | - |
| `customerSegments` | `string[]` | no | - |
| `externalAccountIds` | `string[]` | no | - |
| `minQuantity` | `number` | no | nullable |
| `minOrderSubtotalCents` | `number` | no | nullable |
| `maxDiscountCents` | `number` | no | nullable |
| `isStackable` | `boolean` | no | - |
| `priority` | `number` | no | - |
| `startsAt` | `string` | no | nullable |
| `endsAt` | `string` | no | nullable |
| `usageLimit` | `number` | no | nullable |
| `isActive` | `boolean` | no | - |
| `conditions` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `promoCode` | `string` | yes | nullable |
| `discountType` | `"BUY_X_GET_Y" \| "FIXED_AMOUNT" \| "FIXED_PRICE" \| "PERCENTAGE"` | yes | enum: BUY_X_GET_Y, FIXED_AMOUNT, FIXED_PRICE, PERCENTAGE |
| `scope` | `"LINE_ITEM" \| "ORDER"` | yes | enum: LINE_ITEM, ORDER |
| `valueBps` | `number` | yes | nullable |
| `amountCents` | `number` | yes | nullable |
| `fixedPriceCents` | `number` | yes | nullable |
| `buyQuantity` | `number` | yes | nullable |
| `getQuantity` | `number` | yes | nullable |
| `getDiscountBps` | `number` | yes | nullable |
| `targetItemId` | `string` | yes | nullable |
| `targetPackId` | `string` | yes | nullable |
| `targetTags` | `string[]` | yes | - |
| `customerSegments` | `string[]` | yes | - |
| `externalAccountIds` | `string[]` | yes | - |
| `minQuantity` | `number` | yes | nullable |
| `minOrderSubtotalCents` | `number` | yes | nullable |
| `maxDiscountCents` | `number` | yes | nullable |
| `isStackable` | `boolean` | yes | - |
| `priority` | `number` | yes | - |
| `startsAt` | `string` | yes | nullable |
| `endsAt` | `string` | yes | nullable |
| `usageLimit` | `number` | yes | nullable |
| `usageCount` | `number` | yes | - |
| `isActive` | `boolean` | yes | - |
| `conditions` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.pricing.updateDiscountRule("discountId", {
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "promoCode": "string",
  "discountType": "BUY_X_GET_Y"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/pricing/discounts/{discountId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "promoCode": "string",
  "discountType": "BUY_X_GET_Y"
}'
```
