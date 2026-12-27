import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeLineTotalCents,
  computeUnitPriceCents,
  findConversionFactor,
  hasFractionalPart,
  microToDecimalString,
  mulMicro,
  parseDecimalToMicro,
  SCALE_FACTOR,
} from "./units.math.js";

describe("units.math exact fixed-decimal conversion engine", () => {
  it("parses and formats decimals without floating-point drift", () => {
    const a = parseDecimalToMicro("0.1");
    const b = parseDecimalToMicro("0.2");
    assert.equal(microToDecimalString(a + b), "0.3");
    assert.equal(hasFractionalPart(parseDecimalToMicro("1.5")), true);
    assert.equal(hasFractionalPart(parseDecimalToMicro("12.000")), false);
  });

  it("resolves transitive and inverse unit conversions with cycle safety", () => {
    const edges = [
      { fromUnitId: "kg", toUnitId: "g", factorMicro: parseDecimalToMicro("1000"), isExact: true },
      { fromUnitId: "t", toUnitId: "kg", factorMicro: parseDecimalToMicro("1000"), isExact: true },
      { fromUnitId: "lb", toUnitId: "g", factorMicro: parseDecimalToMicro("453.59237"), isExact: false },
    ];
    const gToKg = findConversionFactor("g", "kg", edges);
    assert.ok(gToKg);
    assert.equal(microToDecimalString(mulMicro(parseDecimalToMicro("250"), gToKg.factorMicro), 3), "0.25");

    const tToG = findConversionFactor("t", "g", edges);
    assert.ok(tToG);
    assert.equal(microToDecimalString(tToG.factorMicro), "1000000");

    const unknown = findConversionFactor("kg", "L", edges);
    assert.equal(unknown, null);
  });

  it("applies price precedence: price book > item override > auto-calculated fallback", () => {
    const auto = computeUnitPriceCents({
      basePriceCents: 300,
      conversionFactorMicro: parseDecimalToMicro("1.5"),
    });
    assert.equal(auto.unitPriceCents, 450);
    assert.equal(auto.autoCalculatedPriceCents, 450);
    assert.equal(auto.priceSource, "AUTO_CALCULATED_FALLBACK");

    const override = computeUnitPriceCents({
      basePriceCents: 300,
      conversionFactorMicro: parseDecimalToMicro("6"),
      overridePriceCents: 1650,
    });
    assert.equal(override.unitPriceCents, 1650);
    assert.equal(override.autoCalculatedPriceCents, 1800);
    assert.equal(override.priceSource, "ITEM_UNIT_OVERRIDE");

    const book = computeUnitPriceCents({
      basePriceCents: 300,
      conversionFactorMicro: parseDecimalToMicro("6"),
      overridePriceCents: 1650,
      priceBookUnitPriceCents: 1500,
    });
    assert.equal(book.unitPriceCents, 1500);
    assert.equal(book.priceSource, "PRICE_BOOK_UNIT");
  });

  it("computes decimal line totals accurately", () => {
    assert.equal(computeLineTotalCents(450, parseDecimalToMicro("1.5")), 675);
    assert.equal(computeLineTotalCents(2000, parseDecimalToMicro("0.25")), 500);
    assert.equal(parseDecimalToMicro("1"), SCALE_FACTOR);
  });
});
