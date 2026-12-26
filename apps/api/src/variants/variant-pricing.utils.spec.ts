import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException } from "@nestjs/common";
import {
  buildTemplateDeltaLookup,
  computeDeltaAdjustedPriceCents,
  computeDeltaAdjustedWeightGrams,
  computeVariantPricingBreakdown,
  normalizeBarcode,
  resolveEffectiveVariantDeltas,
  validateSafeImageUrl,
} from "./variant-pricing.utils.js";

describe("variant-pricing.utils", () => {
  it("computes flat + percentage basis-point deltas with integer rounding", () => {
    // Base 10000 cents ($100), +500 cents flat, +1000 bps (+10%) => 11500
    assert.equal(computeDeltaAdjustedPriceCents(10_000, 500, 1_000), 11_500);
    // Negative discount delta clamps cleanly at 0
    assert.equal(computeDeltaAdjustedPriceCents(1_000, -5_000, 0), 0);
    assert.equal(computeDeltaAdjustedPriceCents(1_000, 0, -10_000), 0);
  });

  it("applies template override precedence over org option defaults (including explicit 0)", () => {
    const templateLookup = buildTemplateDeltaLookup([
      {
        optionId: "opt_size",
        allowedValues: [
          {
            optionValueId: "val_xl",
            priceDeltaCents: 0, // Explicitly waive org default premium
            priceDeltaBps: null, // Still inherit org default bps
            costDeltaCents: 300,
            costDeltaBps: null,
            weightDeltaGrams: 120,
          },
        ],
      },
    ]);

    const ov = templateLookup.get("opt_size:val_xl")!;
    const deltas = resolveEffectiveVariantDeltas([
      {
        optionId: "opt_size",
        optionValueId: "val_xl",
        orgPriceDeltaCents: 500,
        orgPriceDeltaBps: 500,
        orgCostDeltaCents: 200,
        orgCostDeltaBps: 0,
        orgWeightDeltaGrams: 50,
        templatePriceDeltaCents: ov.priceDeltaCents,
        templatePriceDeltaBps: ov.priceDeltaBps,
        templateCostDeltaCents: ov.costDeltaCents,
        templateCostDeltaBps: ov.costDeltaBps,
        templateWeightDeltaGrams: ov.weightDeltaGrams,
      },
    ]);

    assert.equal(deltas.saleFlatDeltaCents, 0);
    assert.equal(deltas.saleBpsDelta, 500);
    assert.equal(deltas.costFlatDeltaCents, 300);
    assert.equal(deltas.weightDeltaGrams, 120);
    assert.equal(deltas.attributeDeltas[0]?.source, "TEMPLATE_OVERRIDE");
  });

  it("computes pricing breakdown sources and out-of-sync detection", () => {
    const deltas = resolveEffectiveVariantDeltas([
      {
        optionId: "opt_size",
        optionValueId: "val_xl",
        orgPriceDeltaCents: 500,
        orgPriceDeltaBps: 0,
        orgCostDeltaCents: 200,
        orgCostDeltaBps: 0,
        orgWeightDeltaGrams: 80,
      },
    ]);

    const deltaCalc = computeVariantPricingBreakdown({
      templateBaseSaleCents: 2_000,
      templateBaseCostCents: 1_000,
      templateBaseWeightGrams: 400,
      variantSalePriceCents: 2_000, // stale stored price
      variantCostPriceCents: 1_200,
      inheritParentPricing: true,
      salePriceOverrideCents: null,
      costPriceOverrideCents: null,
      deltaTotals: deltas,
    });
    assert.equal(deltaCalc.salePriceSource, "DELTA_CALC");
    assert.equal(deltaCalc.calculatedSalePriceCents, 2_500);
    assert.equal(deltaCalc.calculatedWeightGrams, 480);
    assert.equal(deltaCalc.isOutOfSyncWithDeltas, true);

    const overridden = computeVariantPricingBreakdown({
      templateBaseSaleCents: 2_000,
      templateBaseCostCents: 1_000,
      variantSalePriceCents: 2_999,
      variantCostPriceCents: 1_200,
      inheritParentPricing: true,
      salePriceOverrideCents: 2_999,
      costPriceOverrideCents: null,
      deltaTotals: deltas,
    });
    assert.equal(overridden.salePriceSource, "OVERRIDE");
    assert.equal(overridden.salePriceCents, 2_999);
    assert.equal(overridden.isOutOfSyncWithDeltas, false);
  });

  it("handles weight adjustment safely", () => {
    assert.equal(computeDeltaAdjustedWeightGrams(500, 150), 650);
    assert.equal(computeDeltaAdjustedWeightGrams(100, -300), 0);
    assert.equal(computeDeltaAdjustedWeightGrams(null, 0), null);
    assert.equal(computeDeltaAdjustedWeightGrams(null, 200), 200);
  });

  it("validates image URLs and normalizes barcodes", () => {
    assert.equal(
      validateSafeImageUrl("https://cdn.example.com/sku-1.png"),
      "https://cdn.example.com/sku-1.png",
    );
    assert.equal(validateSafeImageUrl("/assets/shoe.png"), "/assets/shoe.png");
    assert.equal(validateSafeImageUrl("   "), null);
    assert.throws(() => validateSafeImageUrl("javascript:alert(1)"), BadRequestException);
    assert.throws(() => validateSafeImageUrl("data:image/svg+xml;base64,abc"), BadRequestException);

    assert.equal(normalizeBarcode("  6001234567890  "), "6001234567890");
    assert.equal(normalizeBarcode("   "), null);
  });
});
